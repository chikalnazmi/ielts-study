package services

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"english-rw-backend/models"
	"english-rw-backend/services/ai"
	"gorm.io/gorm"
)

// Catatan Mentor (Daily Cache + On-Demand AI Generation):
// Kenapa `GET /daily-quiz` tidak langsung memanggil AI ketika sesi belum ada?
// Karena saat user baru sekadar membuka tab Referensi untuk membaca materi, kita TIDAK ingin
// menghabiskan kuota API AI secara diam-diam (0 AI calls saat baca!).
// AI baru dipanggil saat user benar-benar menekan tombol "Buat 10 Soal Baru Hari Ini" (`POST .../generate`),
// lalu hasilnya disimpan di PostgreSQL Neon agar buka-tutup halaman di hari yang sama tetap instan.

// DailyQuizGetResponse membungkus sesi kuis aktif hari ini (atau nil jika belum di-generate).
type DailyQuizGetResponse struct {
	Session *models.GrammarDailyQuizSession `json:"session"`
}

// GenerateDailyQuizInput menampung parameter pembuatan sesi/ronde baru Kuis Harian AI.
type GenerateDailyQuizInput struct {
	Date          string `json:"date"`
	ForceNewRound bool   `json:"force_new_round"`
}

// AnswerDailyQuizInput memakai pointer `*int` agar pilihan indeks `0` (Opsi A) bisa dibedakan
// dari field JSON yang lupa dikirim (`nil`).
type AnswerDailyQuizInput struct {
	SelectedIndex *int `json:"selected_index"`
}

// AnswerDailyQuizResponse mengembalikan butir soal yang sudah dikoreksi beserta progres skor sesi.
type AnswerDailyQuizResponse struct {
	Question       models.GrammarDailyQuizQuestion `json:"question"`
	SessionID      uint                            `json:"session_id"`
	Score          int                             `json:"score"`
	AnsweredCount  int                             `json:"answered_count"`
	TotalQuestions int                             `json:"total_questions"`
	IsCompleted    bool                            `json:"is_completed"`
}

// SaveQuizToErrorInput menampung tanggal opsional saat menyimpan soal salah ke Error Insights.
type SaveQuizToErrorInput struct {
	LogDate string `json:"log_date"`
}

// SaveQuizToErrorResponse mengembalikan status penyimpanan 1-klik ke tabel error_insights.
type SaveQuizToErrorResponse struct {
	Question     models.GrammarDailyQuizQuestion `json:"question"`
	ErrorInsight *models.ErrorInsight            `json:"error_insight,omitempty"`
	AlreadySaved bool                            `json:"already_saved"`
}

// DailyQuizService mengelola siklus Kuis Harian 10 Soal per topik referensi grammar & per user.
type DailyQuizService struct {
	db        *gorm.DB
	aiManager *ai.Manager
}

// NewDailyQuizService menyuntikkan koneksi GORM dan AI Manager ke DailyQuizService.
func NewDailyQuizService(db *gorm.DB, aiManager *ai.Manager) *DailyQuizService {
	return &DailyQuizService{
		db:        db,
		aiManager: aiManager,
	}
}

// GetTodaySession memeriksa apakah user sudah memiliki sesi kuis untuk (topic slug, date) tanpa memanggil AI.
func (s *DailyQuizService) GetTodaySession(ctx context.Context, userID uint, slug, rawDate string) (*DailyQuizGetResponse, error) {
	if s.db == nil {
		return nil, errors.New("koneksi database belum tersedia")
	}
	if userID == 0 {
		return nil, ErrUnauthorized
	}

	quizDate, err := resolveQuizDate(rawDate)
	if err != nil {
		return nil, err
	}

	topic, err := s.findPublishedTopicBySlug(ctx, slug, false)
	if err != nil {
		return nil, err
	}

	var session models.GrammarDailyQuizSession
	err = s.db.WithContext(ctx).
		Where("user_id = ? AND topic_id = ? AND quiz_date = ?", userID, topic.ID, quizDate).
		Preload("Questions", func(db *gorm.DB) *gorm.DB {
			return db.Order("sort_order ASC, id ASC")
		}).
		Order("round_number DESC, id DESC").
		First(&session).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return &DailyQuizGetResponse{Session: nil}, nil
		}
		return nil, fmt.Errorf("gagal memeriksa sesi kuis harian: %w", err)
	}

	normalizeQuizSessionSlices(&session)
	return &DailyQuizGetResponse{Session: &session}, nil
}

// GenerateSession menyusun 10 soal baru dari AI (anti-duplikat terhadap 25 soal terakhir) dan menyimpannya ke Neon.
func (s *DailyQuizService) GenerateSession(
	ctx context.Context,
	userID uint,
	providerName, slug string,
	input GenerateDailyQuizInput,
) (*DailyQuizGetResponse, error) {
	if s.db == nil {
		return nil, errors.New("koneksi database belum tersedia")
	}
	if userID == 0 {
		return nil, ErrUnauthorized
	}
	if s.aiManager == nil {
		return nil, errors.New("manajer AI belum terinisialisasi")
	}

	quizDate, err := resolveQuizDate(input.Date)
	if err != nil {
		return nil, err
	}

	topic, err := s.findPublishedTopicBySlug(ctx, slug, true)
	if err != nil {
		return nil, err
	}

	// Cek apakah sudah ada sesi hari ini untuk user & topik tersebut.
	var latestToday models.GrammarDailyQuizSession
	latestErr := s.db.WithContext(ctx).
		Where("user_id = ? AND topic_id = ? AND quiz_date = ?", userID, topic.ID, quizDate).
		Preload("Questions", func(db *gorm.DB) *gorm.DB {
			return db.Order("sort_order ASC, id ASC")
		}).
		Order("round_number DESC, id DESC").
		First(&latestToday).Error
	if latestErr != nil && !errors.Is(latestErr, gorm.ErrRecordNotFound) {
		return nil, fmt.Errorf("gagal memeriksa ronde kuis hari ini: %w", latestErr)
	}

	hasToday := latestErr == nil
	if hasToday && !input.ForceNewRound {
		normalizeQuizSessionSlices(&latestToday)
		return &DailyQuizGetResponse{Session: &latestToday}, nil
	}

	nextRound := 1
	if hasToday {
		nextRound = latestToday.RoundNumber + 1
	}

	provider, err := s.aiManager.GetProvider(providerName)
	if err != nil {
		return nil, err
	}

	// Kumpulkan hingga 25 prompt_text terakhir milik user pada topik ini + soal latihan dasar statis
	// agar AI tidak mengulang kalimat soal yang pernah dikerjakan.
	recentPrompts, err := s.collectRecentPrompts(ctx, userID, topic, 25)
	if err != nil {
		return nil, err
	}

	summary := strings.TrimSpace(topic.SimpleExplanation)
	if strings.TrimSpace(topic.UsageFunction) != "" {
		summary += "\nFungsi Penggunaan: " + strings.TrimSpace(topic.UsageFunction)
	}

	commonTraps := buildCommonTrapsContext(topic)

	const targetQuestionCount = 10
	generated, err := provider.GenerateGrammarDailyQuiz(
		ctx,
		topic.Title,
		topic.CEFRLevel,
		topic.CorePattern,
		summary,
		commonTraps,
		recentPrompts,
		targetQuestionCount,
	)
	if err != nil {
		return nil, err
	}

	var createdSession models.GrammarDailyQuizSession
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		createdSession = models.GrammarDailyQuizSession{
			UserID:         userID,
			TopicID:        topic.ID,
			QuizDate:       quizDate,
			RoundNumber:    nextRound,
			AIProvider:     provider.Name(),
			Score:          0,
			TotalQuestions: len(generated),
			IsCompleted:    false,
		}
		if err := tx.Create(&createdSession).Error; err != nil {
			return fmt.Errorf("gagal menyimpan sesi kuis harian: %w", err)
		}

		questions := make([]models.GrammarDailyQuizQuestion, 0, len(generated))
		for idx, item := range generated {
			questions = append(questions, models.GrammarDailyQuizQuestion{
				SessionID:           createdSession.ID,
				SortOrder:           idx + 1,
				QuestionType:        item.QuestionType,
				PromptText:          item.PromptText,
				OptionsJSON:         models.StringList(item.Options),
				CorrectIndex:        item.CorrectIndex,
				ExplanationID:       item.ExplanationID,
				SavedToErrorInsight: false,
			})
		}
		if err := tx.Create(&questions).Error; err != nil {
			return fmt.Errorf("gagal menyimpan daftar soal kuis harian: %w", err)
		}

		createdSession.Questions = questions
		return nil
	})
	if err != nil {
		return nil, err
	}

	normalizeQuizSessionSlices(&createdSession)
	return &DailyQuizGetResponse{Session: &createdSession}, nil
}

// AnswerQuestion menyimpan pilihan jawaban user untuk 1 butir soal lalu menghitung ulang skor & status selesai sesi.
func (s *DailyQuizService) AnswerQuestion(
	ctx context.Context,
	userID, questionID uint,
	input AnswerDailyQuizInput,
) (*AnswerDailyQuizResponse, error) {
	if s.db == nil {
		return nil, errors.New("koneksi database belum tersedia")
	}
	if userID == 0 {
		return nil, ErrUnauthorized
	}
	if questionID == 0 {
		return nil, fmt.Errorf("%w: ID soal kuis tidak valid", ErrInvalidInput)
	}
	if input.SelectedIndex == nil || *input.SelectedIndex < 0 || *input.SelectedIndex > 3 {
		return nil, fmt.Errorf("%w: selected_index harus bernilai antara 0 sampai 3", ErrInvalidInput)
	}

	chosen := *input.SelectedIndex
	var out AnswerDailyQuizResponse

	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var question models.GrammarDailyQuizQuestion
		if err := tx.First(&question, questionID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return fmt.Errorf("%w: soal kuis tidak ditemukan", ErrNotFound)
			}
			return fmt.Errorf("gagal membaca soal kuis: %w", err)
		}

		var session models.GrammarDailyQuizSession
		if err := tx.Where("id = ? AND user_id = ?", question.SessionID, userID).First(&session).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return fmt.Errorf("%w: sesi kuis tidak ditemukan untuk akun ini", ErrNotFound)
			}
			return fmt.Errorf("gagal memverifikasi kepemilikan sesi kuis: %w", err)
		}

		isRight := chosen == question.CorrectIndex
		now := time.Now()
		if err := tx.Model(&models.GrammarDailyQuizQuestion{}).
			Where("id = ?", question.ID).
			Updates(map[string]any{
				"user_selected_index": chosen,
				"is_correct":          isRight,
				"updated_at":          now,
			}).Error; err != nil {
			return fmt.Errorf("gagal menyimpan jawaban soal: %w", err)
		}

		question.UserSelectedIndex = &chosen
		question.IsCorrect = &isRight
		question.UpdatedAt = now
		if question.OptionsJSON == nil {
			question.OptionsJSON = models.StringList{}
		}

		var allQuestions []models.GrammarDailyQuizQuestion
		if err := tx.Select("id, user_selected_index, is_correct").
			Where("session_id = ?", session.ID).
			Find(&allQuestions).Error; err != nil {
			return fmt.Errorf("gagal menghitung ulang skor sesi: %w", err)
		}

		score := 0
		answeredCount := 0
		for _, q := range allQuestions {
			if q.UserSelectedIndex != nil {
				answeredCount++
			}
			if q.IsCorrect != nil && *q.IsCorrect {
				score++
			}
		}

		total := session.TotalQuestions
		if total <= 0 {
			total = len(allQuestions)
		}
		isCompleted := total > 0 && answeredCount >= total

		if err := tx.Model(&models.GrammarDailyQuizSession{}).
			Where("id = ? AND user_id = ?", session.ID, userID).
			Updates(map[string]any{
				"score":        score,
				"is_completed": isCompleted,
				"updated_at":   now,
			}).Error; err != nil {
			return fmt.Errorf("gagal memperbarui skor sesi kuis: %w", err)
		}

		out = AnswerDailyQuizResponse{
			Question:       question,
			SessionID:      session.ID,
			Score:          score,
			AnsweredCount:  answeredCount,
			TotalQuestions: total,
			IsCompleted:    isCompleted,
		}
		return nil
	})
	if err != nil {
		return nil, err
	}

	return &out, nil
}

// SaveQuestionToErrorInsight menyalin soal kuis yang dijawab salah menjadi catatan baru di tabel error_insights (1-klik).
func (s *DailyQuizService) SaveQuestionToErrorInsight(
	ctx context.Context,
	userID, questionID uint,
	input SaveQuizToErrorInput,
) (*SaveQuizToErrorResponse, error) {
	if s.db == nil {
		return nil, errors.New("koneksi database belum tersedia")
	}
	if userID == 0 {
		return nil, ErrUnauthorized
	}
	if questionID == 0 {
		return nil, fmt.Errorf("%w: ID soal kuis tidak valid", ErrInvalidInput)
	}

	var out SaveQuizToErrorResponse
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var question models.GrammarDailyQuizQuestion
		if err := tx.First(&question, questionID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return fmt.Errorf("%w: soal kuis tidak ditemukan", ErrNotFound)
			}
			return fmt.Errorf("gagal membaca soal kuis: %w", err)
		}

		var session models.GrammarDailyQuizSession
		if err := tx.Where("id = ? AND user_id = ?", question.SessionID, userID).First(&session).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return fmt.Errorf("%w: sesi kuis tidak ditemukan untuk akun ini", ErrNotFound)
			}
			return fmt.Errorf("gagal memverifikasi sesi kuis: %w", err)
		}

		if question.UserSelectedIndex == nil {
			return fmt.Errorf("%w: jawab soal terlebih dahulu sebelum menyimpannya ke Error Insights", ErrInvalidInput)
		}
		if *question.UserSelectedIndex == question.CorrectIndex {
			return fmt.Errorf("%w: hanya soal yang dijawab kurang tepat yang perlu disimpan ke Error Insights", ErrInvalidInput)
		}

		// Idempotent: jika sudah pernah disimpan, jangan buat duplikat di error_insights.
		if question.SavedToErrorInsight {
			if question.OptionsJSON == nil {
				question.OptionsJSON = models.StringList{}
			}
			out = SaveQuizToErrorResponse{
				Question:     question,
				AlreadySaved: true,
			}
			return nil
		}

		var topic models.GrammarTopic
		if err := tx.Preload("Category").First(&topic, session.TopicID).Error; err != nil {
			return fmt.Errorf("gagal memuat topik referensi untuk Error Insights: %w", err)
		}

		logDate := session.QuizDate
		if strings.TrimSpace(input.LogDate) != "" {
			validatedDate, err := validateGrammarDate(input.LogDate)
			if err != nil {
				return err
			}
			logDate = validatedDate
		}

		wrongText := optionAt(question.OptionsJSON, *question.UserSelectedIndex)
		rightText := optionAt(question.OptionsJSON, question.CorrectIndex)
		concisePattern := extractConcisePattern(topic.Title, topic.CorePattern)
		practiceInstruction := fmt.Sprintf(
			"Buat kalimat bahasa Inggris yang menerapkan pola %s (%s). Kamu bebas memilih skenario sehari-hari, kuliah, atau pekerjaan.",
			topic.Title,
			concisePattern,
		)

		// Hanya teks soal; daftar pilihan A–D tidak ikut disimpan (pilihan awal & jawaban tepat sudah tampil terpisah).
		questionOnly := strings.TrimSpace(question.PromptText)

		insight := models.ErrorInsight{
			UserID:              userID,
			LogDate:             logDate,
			SourceType:          "text",
			Category:            mapTopicToErrorCategory(&topic),
			QuestionText:        questionOnly,
			UserWrongAnswer:     wrongText,
			CorrectAnswer:       rightText,
			AIExplanation:       question.ExplanationID,
			TargetPattern:       concisePattern,
			PracticeInstruction: practiceInstruction,
			AIPredictedReason: fmt.Sprintf(
				"Dari Kuis Harian topik %s (%s, Ronde %d): memilih %q padahal jawaban yang sesuai struktur adalah %q.",
				topic.Title,
				topic.CEFRLevel,
				session.RoundNumber,
				wrongText,
				rightText,
			),
			IsReasonAccurate: true,
			PersonalTakeaway: fmt.Sprintf(
				"Review pola %s dari Kuis Harian Grammar (%s).",
				topic.Title,
				concisePattern,
			),
			AIProvider: session.AIProvider,
			Sentences:  []models.ErrorInsightSentence{},
		}

		if err := tx.Create(&insight).Error; err != nil {
			return fmt.Errorf("gagal menyimpan soal ke Error Insights: %w", err)
		}

		now := time.Now()
		if err := tx.Model(&models.GrammarDailyQuizQuestion{}).
			Where("id = ?", question.ID).
			Updates(map[string]any{
				"saved_to_error_insight": true,
				"updated_at":             now,
			}).Error; err != nil {
			return fmt.Errorf("gagal memperbarui status simpan soal kuis: %w", err)
		}

		question.SavedToErrorInsight = true
		question.UpdatedAt = now
		if question.OptionsJSON == nil {
			question.OptionsJSON = models.StringList{}
		}
		insight.Sentences = []models.ErrorInsightSentence{}

		out = SaveQuizToErrorResponse{
			Question:     question,
			ErrorInsight: &insight,
			AlreadySaved: false,
		}
		return nil
	})
	if err != nil {
		return nil, err
	}

	return &out, nil
}

func (s *DailyQuizService) findPublishedTopicBySlug(ctx context.Context, slug string, withQuizContext bool) (*models.GrammarTopic, error) {
	trimmed := strings.TrimSpace(slug)
	if trimmed == "" {
		return nil, fmt.Errorf("%w: slug topik referensi wajib diisi", ErrInvalidInput)
	}

	query := s.db.WithContext(ctx).Where("slug = ? AND is_published = ?", trimmed, true)
	if withQuizContext {
		query = query.
			Preload("Category").
			Preload("CommonMistakes", func(db *gorm.DB) *gorm.DB {
				return db.Order("sort_order ASC, id ASC")
			}).
			Preload("Questions", func(db *gorm.DB) *gorm.DB {
				return db.Order("sort_order ASC, id ASC")
			})
	}

	var topic models.GrammarTopic
	if err := query.First(&topic).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, fmt.Errorf("%w: topik referensi %q tidak ditemukan", ErrNotFound, trimmed)
		}
		return nil, fmt.Errorf("gagal mengambil topik referensi: %w", err)
	}
	return &topic, nil
}

func (s *DailyQuizService) collectRecentPrompts(
	ctx context.Context,
	userID uint,
	topic *models.GrammarTopic,
	limit int,
) ([]string, error) {
	if limit <= 0 {
		limit = 25
	}

	var prevPrompts []string
	err := s.db.WithContext(ctx).
		Table("grammar_daily_quiz_questions AS q").
		Select("q.prompt_text").
		Joins("JOIN grammar_daily_quiz_sessions AS s ON s.id = q.session_id").
		Where("s.user_id = ? AND s.topic_id = ?", userID, topic.ID).
		Order("q.id DESC").
		Limit(limit).
		Pluck("q.prompt_text", &prevPrompts).Error
	if err != nil {
		return nil, fmt.Errorf("gagal membaca riwayat soal anti-duplikat: %w", err)
	}

	seen := make(map[string]struct{}, limit+len(topic.Questions))
	out := make([]string, 0, limit)
	for _, p := range prevPrompts {
		clean := strings.TrimSpace(p)
		if clean == "" {
			continue
		}
		if _, exists := seen[clean]; !exists {
			seen[clean] = struct{}{}
			out = append(out, clean)
			if len(out) >= limit {
				return out, nil
			}
		}
	}

	// Tambahkan juga soal latihan dasar statis agar AI tidak menduplikasi soal seeder.
	for _, sq := range topic.Questions {
		clean := strings.TrimSpace(sq.Prompt)
		if clean == "" {
			continue
		}
		if _, exists := seen[clean]; !exists {
			seen[clean] = struct{}{}
			out = append(out, clean)
			if len(out) >= limit {
				break
			}
		}
	}

	return out, nil
}

func resolveQuizDate(raw string) (string, error) {
	if strings.TrimSpace(raw) == "" {
		return time.Now().Format("2006-01-02"), nil
	}
	return validateGrammarDate(raw)
}

func normalizeQuizSessionSlices(session *models.GrammarDailyQuizSession) {
	if session == nil {
		return
	}
	if session.Questions == nil {
		session.Questions = []models.GrammarDailyQuizQuestion{}
		return
	}
	for i := range session.Questions {
		if session.Questions[i].OptionsJSON == nil {
			session.Questions[i].OptionsJSON = models.StringList{}
		}
	}
}

func buildCommonTrapsContext(topic *models.GrammarTopic) string {
	var parts []string
	for _, m := range topic.CommonMistakes {
		parts = append(parts, fmt.Sprintf("- %s (Salah: %s -> Tepat: %s)", m.Title, m.WrongPattern, m.RightPattern))
	}
	if strings.TrimSpace(topic.ConfusableComparison) != "" {
		parts = append(parts, "Perbandingan pola mirip: "+strings.TrimSpace(topic.ConfusableComparison))
	}
	return strings.Join(parts, "\n")
}

func optionAt(opts models.StringList, idx int) string {
	if idx >= 0 && idx < len(opts) {
		return opts[idx]
	}
	return ""
}

func extractConcisePattern(title, corePattern string) string {
	for _, line := range strings.Split(corePattern, "\n") {
		clean := strings.TrimSpace(line)
		if clean != "" {
			if len(clean) > 140 {
				return clean[:140]
			}
			return clean
		}
	}
	return strings.TrimSpace(title)
}

func mapTopicToErrorCategory(topic *models.GrammarTopic) string {
	combined := strings.ToLower(topic.Title + " " + topic.Slug + " " + topic.Category.Name)
	switch {
	case strings.Contains(combined, "article") || strings.Contains(combined, "determiner") || strings.Contains(combined, "quantifier") || strings.Contains(combined, "noun"):
		return "Articles & Determiners"
	case strings.Contains(combined, "preposition"):
		return "Prepositions"
	case strings.Contains(combined, "tense") || strings.Contains(combined, "present") || strings.Contains(combined, "past") || strings.Contains(combined, "future"):
		return "Tenses"
	case strings.Contains(combined, "passive"):
		return "Passive Voice"
	case strings.Contains(combined, "connector") || strings.Contains(combined, "conjunction"):
		return "Connectors"
	case strings.Contains(combined, "clause") || strings.Contains(combined, "sentence") || strings.Contains(combined, "word order"):
		return "Clauses"
	case strings.Contains(combined, "agreement"):
		return "Subject-Verb Agreement"
	default:
		return "Lainnya"
	}
}
