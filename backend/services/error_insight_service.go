package services

import (
	"context"
	"errors"
	"fmt"
	"math"
	"net/http"
	"strings"
	"time"

	"english-rw-backend/models"
	"english-rw-backend/services/ai"
	"gorm.io/gorm"
)

// Catatan Mentor (Strict In-Memory OCR & Partial Update):
// 1. `MaxOCRImageBytes` membatasi ukuran gambar screenshot hanya 5MB di RAM.
//    Validasi dilakukan lewat `http.DetectContentType` (magic-byte sniffing) agar kita
//    membaca identitas asli isi biner file, bukan sekadar percaya ekstensi `.png` atau `.jpg`.
// 2. Untuk `PATCH /api/errors/:id`, kita memakai field pointer (`*string`, `*bool`) + `map[string]any`.
//    Kenapa? Jika pakai struct biasa, GORM menganggap `false` atau string kosong `""` sebagai zero-value
//    dan bisa melewatkannya. Dengan pointer + map, kita tahu persis field mana yang benar-benar dikirim user!

// MaxOCRImageBytes adalah batas maksimal ukuran gambar screenshot di memori (5 MB).
const MaxOCRImageBytes = 5 * 1024 * 1024

// AnalyzeErrorInput menampung data gambar in-memory (opsional) atau teks manual soal Estudyme.
type AnalyzeErrorInput struct {
	ImageBytes          []byte `json:"-"`
	ManualQuestion      string `json:"question_text"`
	ManualWrongAnswer   string `json:"user_wrong_answer"`
	ManualCorrectAnswer string `json:"correct_answer"`
}

// AnalyzeErrorResponse adalah hasil bedah soal Estudyme yang dikirim ke frontend sebelum disimpan.
type AnalyzeErrorResponse struct {
	SourceType          string `json:"source_type"`
	QuestionText        string `json:"question_text"`
	UserWrongAnswer     string `json:"user_wrong_answer"`
	CorrectAnswer       string `json:"correct_answer"`
	Category            string `json:"category"`
	AIExplanation       string `json:"ai_explanation"`
	TargetPattern       string `json:"target_pattern"`
	PracticeInstruction string `json:"practice_instruction"`
	AIPredictedReason   string `json:"ai_predicted_reason"`
	AIProvider          string `json:"ai_provider"`
}

// CheckErrorSentenceInput menampung payload pengecekan kalimat ulang (No-Spoiler + Single Source of Truth).
type CheckErrorSentenceInput struct {
	Category            string `json:"category"`
	AIExplanation       string `json:"ai_explanation"`
	TargetPattern       string `json:"target_pattern"`
	PracticeInstruction string `json:"practice_instruction"`
	Sentence            string `json:"sentence"`
}

// CreateErrorInsightInput menampung seluruh teks hasil analisis + refleksi user untuk disimpan ke DB.
type CreateErrorInsightInput struct {
	LogDate             string   `json:"log_date"`
	SourceType          string   `json:"source_type"`
	Category            string   `json:"category"`
	QuestionText        string   `json:"question_text"`
	UserWrongAnswer     string   `json:"user_wrong_answer"`
	CorrectAnswer       string   `json:"correct_answer"`
	AIExplanation       string   `json:"ai_explanation"`
	TargetPattern       string   `json:"target_pattern"`
	PracticeInstruction string   `json:"practice_instruction"`
	AIPredictedReason   string   `json:"ai_predicted_reason"`
	IsReasonAccurate    bool     `json:"is_reason_accurate"`
	UserActualReason    string   `json:"user_actual_reason"`
	PersonalTakeaway    string   `json:"personal_takeaway"`
	AIProvider          string   `json:"ai_provider"`
	Sentences           []string `json:"sentences"`
}

// UpdateErrorInsightInput memakai pointer agar handler PATCH hanya memperbarui field yang dikirim client.
type UpdateErrorInsightInput struct {
	Category            *string `json:"category"`
	QuestionText        *string `json:"question_text"`
	UserWrongAnswer     *string `json:"user_wrong_answer"`
	CorrectAnswer       *string `json:"correct_answer"`
	AIExplanation       *string `json:"ai_explanation"`
	TargetPattern       *string `json:"target_pattern"`
	PracticeInstruction *string `json:"practice_instruction"`
	AIPredictedReason   *string `json:"ai_predicted_reason"`
	IsReasonAccurate    *bool   `json:"is_reason_accurate"`
	UserActualReason    *string `json:"user_actual_reason"`
	PersonalTakeaway    *string `json:"personal_takeaway"`
}

// AddErrorSentenceInput menampung 1 kalimat latihan tambahan pada kartu refleksi yang sudah tersimpan.
type AddErrorSentenceInput struct {
	Sentence            string `json:"sentence"`
	TargetPattern       string `json:"target_pattern"`
	PracticeInstruction string `json:"practice_instruction"`
	VerifyWithAI        bool   `json:"verify_with_ai"`
}

// TrendDayPoint merepresentasikan 1 batang pada Grafik Batang Aktivitas 7 Hari Terakhir.
type TrendDayPoint struct {
	Date  string `json:"date"`
	Count int64  `json:"count"`
}

// CategoryBreakdownItem merepresentasikan 1 baris pada Peta Fokus Kategori beserta persentasenya.
type CategoryBreakdownItem struct {
	Category   string  `json:"category"`
	Count      int64   `json:"count"`
	Percentage float64 `json:"percentage"`
}

// ErrorInsightListResponse menyatukan daftar refleksi, rekap kalender, tren 7 hari, dan peta kategori.
type ErrorInsightListResponse struct {
	Items             []models.ErrorInsight   `json:"items"`
	CountsByDate      map[string]int64        `json:"counts_by_date"`
	Trend7Days        []TrendDayPoint         `json:"trend_7_days"`
	CategoryBreakdown []CategoryBreakdownItem `json:"category_breakdown"`
}

// ErrorInsightService mengelola OCR in-memory, refleksi kesalahan belajar, grafik tren, dan kalender.
type ErrorInsightService struct {
	db        *gorm.DB
	aiManager *ai.Manager
}

// NewErrorInsightService membuat instance ErrorInsightService dengan Dependency Injection.
func NewErrorInsightService(db *gorm.DB, aiManager *ai.Manager) *ErrorInsightService {
	return &ErrorInsightService{
		db:        db,
		aiManager: aiManager,
	}
}

// ValidateOCRImageBytes memastikan gambar di memori <= 5MB dan format binary-nya PNG, JPEG, atau WebP.
func ValidateOCRImageBytes(imageBytes []byte) (string, error) {
	if len(imageBytes) == 0 {
		return "", fmt.Errorf("%w: file gambar screenshot kosong", ErrInvalidInput)
	}
	if len(imageBytes) > MaxOCRImageBytes {
		return "", fmt.Errorf("%w: ukuran gambar screenshot maksimal 5MB", ErrInvalidInput)
	}

	detectedMime := http.DetectContentType(imageBytes)
	switch detectedMime {
	case "image/png", "image/jpeg", "image/webp":
		return detectedMime, nil
	default:
		return "", fmt.Errorf("%w: format gambar harus PNG, JPEG, atau WebP (terdeteksi: %s)", ErrInvalidInput, detectedMime)
	}
}

// AnalyzeError membedah soal dari screenshot in-memory atau copy-paste teks memakai provider AI pilihan user.
func (s *ErrorInsightService) AnalyzeError(ctx context.Context, providerName string, input AnalyzeErrorInput) (*AnalyzeErrorResponse, error) {
	manualQuestion := strings.TrimSpace(input.ManualQuestion)
	manualWrong := strings.TrimSpace(input.ManualWrongAnswer)
	manualRight := strings.TrimSpace(input.ManualCorrectAnswer)

	sourceType := "text"
	mimeType := ""

	if len(input.ImageBytes) > 0 {
		detected, err := ValidateOCRImageBytes(input.ImageBytes)
		if err != nil {
			return nil, err
		}
		mimeType = detected
		sourceType = "screenshot_ocr"
	} else if manualQuestion == "" {
		return nil, fmt.Errorf("%w: unggah screenshot soal atau isi teks soal terlebih dahulu", ErrInvalidInput)
	}

	if s.aiManager == nil {
		return nil, errors.New("manajer AI belum diinisialisasi")
	}

	provider, err := s.aiManager.GetProvider(providerName)
	if err != nil {
		return nil, err
	}

	res, err := provider.AnalyzeEstudymeError(ctx, input.ImageBytes, mimeType, manualQuestion, manualWrong, manualRight)
	if err != nil {
		return nil, err
	}

	category := strings.TrimSpace(res.Category)
	if category == "" {
		category = "Lainnya"
	}

	questionText := strings.TrimSpace(res.QuestionText)
	if questionText == "" && manualQuestion != "" {
		questionText = manualQuestion
	}

	userWrong := strings.TrimSpace(res.UserWrongAnswer)
	if userWrong == "" && manualWrong != "" {
		userWrong = manualWrong
	}

	correctAns := strings.TrimSpace(res.CorrectAnswer)
	if correctAns == "" && manualRight != "" {
		correctAns = manualRight
	}

	targetPattern := strings.TrimSpace(res.TargetPattern)
	if targetPattern == "" {
		if correctAns != "" {
			targetPattern = fmt.Sprintf("%s (%s)", correctAns, category)
		} else {
			targetPattern = category
		}
	}

	practiceInstruction := strings.TrimSpace(res.PracticeInstruction)
	if practiceInstruction == "" {
		practiceInstruction = fmt.Sprintf(
			"Buat 1 kalimat bahasa Inggris baru menggunakan pola %q. Kamu bebas memakai topik sehari-hari, kerja, atau kuliah.",
			targetPattern,
		)
	}

	return &AnalyzeErrorResponse{
		SourceType:          sourceType,
		QuestionText:        questionText,
		UserWrongAnswer:     userWrong,
		CorrectAnswer:       correctAns,
		Category:            category,
		AIExplanation:       strings.TrimSpace(res.ExplanationID),
		TargetPattern:       targetPattern,
		PracticeInstruction: practiceInstruction,
		AIPredictedReason:   strings.TrimSpace(res.PredictedReasonID),
		AIProvider:          provider.Name(),
	}, nil
}

// resolvePracticeMission menyusun Single Source of Truth (target_pattern & practice_instruction)
// termasuk fallback ramah untuk catatan lama yang dibuat sebelum kolom misi latihan ditambahkan.
func resolvePracticeMission(category, explanation, targetPattern, practiceInstruction string) (string, string) {
	tp := strings.TrimSpace(targetPattern)
	if tp == "" {
		tp = strings.TrimSpace(category)
	}
	if tp == "" {
		tp = "Grammar & Vocabulary Pattern"
	}

	pi := strings.TrimSpace(practiceInstruction)
	if pi == "" {
		if exp := strings.TrimSpace(explanation); exp != "" {
			pi = fmt.Sprintf(
				"Buat kalimat bahasa Inggris dengan menerapkan inti pelajaran berikut (%s): %s. Kamu bebas memilih cerita sehari-hari, kerja, atau kuliah.",
				tp,
				exp,
			)
		} else {
			pi = fmt.Sprintf(
				"Buat kalimat bahasa Inggris yang menerapkan pola %s. Kamu bebas memilih cerita sehari-hari, kerja, atau kuliah.",
				tp,
			)
		}
	}

	return tp, pi
}

// CheckSentence memeriksa kalimat ulang user berdasarkan target_pattern & practice_instruction (No-Spoiler).
func (s *ErrorInsightService) CheckSentence(ctx context.Context, providerName string, input CheckErrorSentenceInput) (*CheckGrammarSentenceResponse, error) {
	sentence := strings.TrimSpace(input.Sentence)
	if sentence == "" {
		return nil, fmt.Errorf("%w: contoh kalimat latihan wajib diisi", ErrInvalidInput)
	}
	if s.aiManager == nil {
		return nil, errors.New("manajer AI belum diinisialisasi")
	}

	targetPattern, practiceInstruction := resolvePracticeMission(
		input.Category,
		input.AIExplanation,
		input.TargetPattern,
		input.PracticeInstruction,
	)

	provider, err := s.aiManager.GetProvider(providerName)
	if err != nil {
		return nil, err
	}

	res, err := provider.CheckGuidedSentence(ctx, "error_insight", targetPattern, practiceInstruction, sentence)
	if err != nil {
		return nil, err
	}

	isCorrect := res.IsCorrect && res.ContextOK && res.GrammarOK

	return &CheckGrammarSentenceResponse{
		IsCorrect:  isCorrect,
		ContextOK:  res.ContextOK,
		GrammarOK:  res.GrammarOK,
		HintID:     res.HintID,
		AIProvider: provider.Name(),
	}, nil
}

// CreateInsight menyimpan catatan refleksi teks milik userID beserta daftar kalimat latihannya secara atomik.
func (s *ErrorInsightService) CreateInsight(ctx context.Context, userID uint, input CreateErrorInsightInput) (*models.ErrorInsight, error) {
	if s.db == nil {
		return nil, errors.New("koneksi database belum tersedia")
	}
	if userID == 0 {
		return nil, ErrUnauthorized
	}

	logDate, err := validateGrammarDate(input.LogDate)
	if err != nil {
		return nil, err
	}

	sourceType := strings.TrimSpace(input.SourceType)
	if sourceType == "" {
		sourceType = "text"
	}
	if sourceType != "screenshot_ocr" && sourceType != "text" {
		return nil, fmt.Errorf("%w: source_type harus 'screenshot_ocr' atau 'text'", ErrInvalidInput)
	}

	category := strings.TrimSpace(input.Category)
	if category == "" {
		category = "Lainnya"
	}

	questionText := strings.TrimSpace(input.QuestionText)
	if questionText == "" {
		return nil, fmt.Errorf("%w: teks soal wajib diisi", ErrInvalidInput)
	}

	userWrong := strings.TrimSpace(input.UserWrongAnswer)
	correctAns := strings.TrimSpace(input.CorrectAnswer)
	aiExplanation := strings.TrimSpace(input.AIExplanation)
	targetPattern := strings.TrimSpace(input.TargetPattern)
	practiceInstruction := strings.TrimSpace(input.PracticeInstruction)
	aiPredicted := strings.TrimSpace(input.AIPredictedReason)
	userActual := strings.TrimSpace(input.UserActualReason)
	takeaway := strings.TrimSpace(input.PersonalTakeaway)
	aiProvider := strings.TrimSpace(input.AIProvider)

	cleanedSentences := make([]string, 0, len(input.Sentences))
	for _, raw := range input.Sentences {
		if trimmed := strings.TrimSpace(raw); trimmed != "" {
			cleanedSentences = append(cleanedSentences, trimmed)
		}
	}

	var created models.ErrorInsight
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		// Gunakan map atau Create lalu perbarui eksplisit? Pada ErrorInsight, `is_reason_accurate`
		// memiliki `default:false` sehingga GORM bool `false` maupun `true` aman saat Create.
		insight := models.ErrorInsight{
			UserID:              userID,
			LogDate:             logDate,
			SourceType:          sourceType,
			Category:            category,
			QuestionText:        questionText,
			UserWrongAnswer:     userWrong,
			CorrectAnswer:       correctAns,
			AIExplanation:       aiExplanation,
			TargetPattern:       targetPattern,
			PracticeInstruction: practiceInstruction,
			AIPredictedReason:   aiPredicted,
			IsReasonAccurate:    input.IsReasonAccurate,
			UserActualReason:    userActual,
			PersonalTakeaway:    takeaway,
			AIProvider:          aiProvider,
		}
		if err := tx.Create(&insight).Error; err != nil {
			return fmt.Errorf("gagal menyimpan catatan refleksi: %w", err)
		}

		if len(cleanedSentences) > 0 {
			rows := make([]models.ErrorInsightSentence, 0, len(cleanedSentences))
			for _, sentenceText := range cleanedSentences {
				rows = append(rows, models.ErrorInsightSentence{
					ErrorInsightID: insight.ID,
					Sentence:       sentenceText,
				})
			}
			if err := tx.Create(&rows).Error; err != nil {
				return fmt.Errorf("gagal menyimpan kalimat latihan refleksi: %w", err)
			}
		}

		if err := tx.
			Preload("Sentences", func(db *gorm.DB) *gorm.DB {
				return db.Order("id ASC")
			}).
			First(&created, insight.ID).Error; err != nil {
			return fmt.Errorf("gagal memuat ulang catatan refleksi: %w", err)
		}
		return nil
	})
	if err != nil {
		return nil, err
	}

	if created.Sentences == nil {
		created.Sentences = []models.ErrorInsightSentence{}
	}
	return &created, nil
}

// ListInsights mengambil daftar refleksi milik userID sekaligus rekap kalender, tren 7 hari, dan peta kategori user tersebut.
func (s *ErrorInsightService) ListInsights(ctx context.Context, userID uint, dateFilter, categoryFilter, monthFilter, todayParam string) (*ErrorInsightListResponse, error) {
	if s.db == nil {
		return nil, errors.New("koneksi database belum tersedia")
	}
	if userID == 0 {
		return nil, ErrUnauthorized
	}

	refToday := time.Now()
	if trimmedToday := strings.TrimSpace(todayParam); trimmedToday != "" {
		validToday, err := validateGrammarDate(trimmedToday)
		if err != nil {
			return nil, err
		}
		parsed, _ := time.Parse("2006-01-02", validToday)
		refToday = parsed
	}

	query := s.db.WithContext(ctx).Model(&models.ErrorInsight{}).Where("user_id = ?", userID)

	if trimmedDate := strings.TrimSpace(dateFilter); trimmedDate != "" {
		validDate, err := validateGrammarDate(trimmedDate)
		if err != nil {
			return nil, err
		}
		query = query.Where("log_date = ?", validDate)
	}

	if trimmedMonth := strings.TrimSpace(monthFilter); trimmedMonth != "" {
		startMonth, endMonth, err := validateGrammarMonth(trimmedMonth)
		if err != nil {
			return nil, err
		}
		query = query.Where("log_date >= ? AND log_date <= ?", startMonth, endMonth)
	}

	if trimmedCat := strings.TrimSpace(categoryFilter); trimmedCat != "" {
		query = query.Where("category = ?", trimmedCat)
	}

	items := make([]models.ErrorInsight, 0)
	if err := query.
		Preload("Sentences", func(db *gorm.DB) *gorm.DB {
			return db.Order("id ASC")
		}).
		Order("log_date DESC, id DESC").
		Find(&items).Error; err != nil {
		return nil, fmt.Errorf("gagal mengambil daftar refleksi belajar: %w", err)
	}

	for i := range items {
		if items[i].Sentences == nil {
			items[i].Sentences = []models.ErrorInsightSentence{}
		}
	}

	// 1. Agregasi jumlah refleksi per tanggal (untuk MonthCalendar + Trend 7 Hari)
	type dateCountRow struct {
		LogDate string
		Total   int64
	}
	var dateRows []dateCountRow
	if err := s.db.WithContext(ctx).
		Model(&models.ErrorInsight{}).
		Where("user_id = ?", userID).
		Select("log_date, COUNT(*) AS total").
		Group("log_date").
		Scan(&dateRows).Error; err != nil {
		return nil, fmt.Errorf("gagal menghitung rekap kalender refleksi: %w", err)
	}

	countsByDate := make(map[string]int64, len(dateRows))
	for _, r := range dateRows {
		countsByDate[r.LogDate] = r.Total
	}

	// 2. Hitung tren 7 hari terakhir (dari H-6 hingga hari ini)
	trend7Days := make([]TrendDayPoint, 0, 7)
	for i := 6; i >= 0; i-- {
		d := refToday.AddDate(0, 0, -i).Format("2006-01-02")
		trend7Days = append(trend7Days, TrendDayPoint{
			Date:  d,
			Count: countsByDate[d],
		})
	}

	// 3. Hitung Peta Fokus Kategori (diurutkan terbanyak)
	type catRow struct {
		Category string
		Total    int64
	}
	var catRows []catRow
	if err := s.db.WithContext(ctx).
		Model(&models.ErrorInsight{}).
		Where("user_id = ?", userID).
		Select("category, COUNT(*) AS total").
		Group("category").
		Order("total DESC, category ASC").
		Scan(&catRows).Error; err != nil {
		return nil, fmt.Errorf("gagal menghitung peta fokus kategori: %w", err)
	}

	var grandTotal int64
	for _, r := range catRows {
		grandTotal += r.Total
	}

	breakdown := make([]CategoryBreakdownItem, 0, len(catRows))
	for _, r := range catRows {
		var pct float64
		if grandTotal > 0 {
			pct = math.Round((float64(r.Total)/float64(grandTotal))*1000) / 10
		}
		catName := strings.TrimSpace(r.Category)
		if catName == "" {
			catName = "Lainnya"
		}
		breakdown = append(breakdown, CategoryBreakdownItem{
			Category:   catName,
			Count:      r.Total,
			Percentage: pct,
		})
	}

	return &ErrorInsightListResponse{
		Items:             items,
		CountsByDate:      countsByDate,
		Trend7Days:        trend7Days,
		CategoryBreakdown: breakdown,
	}, nil
}

// AddSentence menambahkan 1 kalimat latihan baru ke kartu refleksi milik userID.
// Jika input.VerifyWithAI bernilai true, kalimat akan divalidasi dulu memakai target_pattern & practice_instruction.
func (s *ErrorInsightService) AddSentence(ctx context.Context, userID uint, providerName string, insightID uint, input AddErrorSentenceInput) (*models.ErrorInsightSentence, error) {
	if s.db == nil {
		return nil, errors.New("koneksi database belum tersedia")
	}
	if userID == 0 {
		return nil, ErrUnauthorized
	}
	if insightID == 0 {
		return nil, fmt.Errorf("%w: id catatan refleksi tidak valid", ErrInvalidInput)
	}

	trimmed := strings.TrimSpace(input.Sentence)
	if trimmed == "" {
		return nil, fmt.Errorf("%w: kalimat latihan tidak boleh kosong", ErrInvalidInput)
	}

	var existing models.ErrorInsight
	if err := s.db.WithContext(ctx).
		Select("id", "category", "ai_explanation", "target_pattern", "practice_instruction").
		Where("id = ? AND user_id = ?", insightID, userID).
		First(&existing).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, fmt.Errorf("%w: catatan refleksi tidak ditemukan", ErrNotFound)
		}
		return nil, fmt.Errorf("gagal memeriksa catatan refleksi: %w", err)
	}

	if input.VerifyWithAI {
		tp := strings.TrimSpace(input.TargetPattern)
		if tp == "" {
			tp = existing.TargetPattern
		}
		pi := strings.TrimSpace(input.PracticeInstruction)
		if pi == "" {
			pi = existing.PracticeInstruction
		}
		checkRes, err := s.CheckSentence(ctx, providerName, CheckErrorSentenceInput{
			Category:            existing.Category,
			AIExplanation:       existing.AIExplanation,
			TargetPattern:       tp,
			PracticeInstruction: pi,
			Sentence:            trimmed,
		})
		if err != nil {
			return nil, err
		}
		if !checkRes.IsCorrect {
			return nil, fmt.Errorf("%w: %s", ErrInvalidInput, checkRes.HintID)
		}
	}

	var created models.ErrorInsightSentence
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		created = models.ErrorInsightSentence{
			ErrorInsightID: insightID,
			Sentence:       trimmed,
		}
		if err := tx.Create(&created).Error; err != nil {
			return fmt.Errorf("gagal menambahkan kalimat latihan: %w", err)
		}

		if err := tx.Model(&models.ErrorInsight{}).
			Where("id = ?", insightID).
			Update("updated_at", time.Now()).Error; err != nil {
			return fmt.Errorf("gagal memperbarui waktu catatan refleksi: %w", err)
		}
		return nil
	})
	if err != nil {
		return nil, err
	}

	return &created, nil
}

// UpdateInsight memperbarui sebagian field refleksi belajar milik userID menggunakan pointer + map[string]any.
func (s *ErrorInsightService) UpdateInsight(ctx context.Context, userID, insightID uint, input UpdateErrorInsightInput) (*models.ErrorInsight, error) {
	if s.db == nil {
		return nil, errors.New("koneksi database belum tersedia")
	}
	if userID == 0 {
		return nil, ErrUnauthorized
	}
	if insightID == 0 {
		return nil, fmt.Errorf("%w: id catatan refleksi tidak valid", ErrInvalidInput)
	}

	updates := map[string]any{}

	if input.Category != nil {
		cat := strings.TrimSpace(*input.Category)
		if cat == "" {
			cat = "Lainnya"
		}
		updates["category"] = cat
	}
	if input.QuestionText != nil {
		q := strings.TrimSpace(*input.QuestionText)
		if q == "" {
			return nil, fmt.Errorf("%w: teks soal tidak boleh kosong", ErrInvalidInput)
		}
		updates["question_text"] = q
	}
	if input.UserWrongAnswer != nil {
		updates["user_wrong_answer"] = strings.TrimSpace(*input.UserWrongAnswer)
	}
	if input.CorrectAnswer != nil {
		updates["correct_answer"] = strings.TrimSpace(*input.CorrectAnswer)
	}
	if input.AIExplanation != nil {
		updates["ai_explanation"] = strings.TrimSpace(*input.AIExplanation)
	}
	if input.TargetPattern != nil {
		updates["target_pattern"] = strings.TrimSpace(*input.TargetPattern)
	}
	if input.PracticeInstruction != nil {
		updates["practice_instruction"] = strings.TrimSpace(*input.PracticeInstruction)
	}
	if input.AIPredictedReason != nil {
		updates["ai_predicted_reason"] = strings.TrimSpace(*input.AIPredictedReason)
	}
	if input.IsReasonAccurate != nil {
		updates["is_reason_accurate"] = *input.IsReasonAccurate
	}
	if input.UserActualReason != nil {
		updates["user_actual_reason"] = strings.TrimSpace(*input.UserActualReason)
	}
	if input.PersonalTakeaway != nil {
		updates["personal_takeaway"] = strings.TrimSpace(*input.PersonalTakeaway)
	}

	var updated models.ErrorInsight
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var existing models.ErrorInsight
		if err := tx.Select("id").Where("id = ? AND user_id = ?", insightID, userID).First(&existing).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return fmt.Errorf("%w: catatan refleksi tidak ditemukan", ErrNotFound)
			}
			return fmt.Errorf("gagal memeriksa catatan refleksi: %w", err)
		}

		if len(updates) > 0 {
			updates["updated_at"] = time.Now()
			if err := tx.Model(&models.ErrorInsight{}).
				Where("id = ? AND user_id = ?", insightID, userID).
				Updates(updates).Error; err != nil {
				return fmt.Errorf("gagal memperbarui catatan refleksi: %w", err)
			}
		}

		if err := tx.
			Preload("Sentences", func(db *gorm.DB) *gorm.DB {
				return db.Order("id ASC")
			}).
			Where("id = ? AND user_id = ?", insightID, userID).
			First(&updated).Error; err != nil {
			return fmt.Errorf("gagal memuat ulang catatan refleksi: %w", err)
		}
		return nil
	})
	if err != nil {
		return nil, err
	}

	if updated.Sentences == nil {
		updated.Sentences = []models.ErrorInsightSentence{}
	}
	return &updated, nil
}

// DeleteInsight menghapus catatan refleksi milik userID beserta kalimat latihannya secara atomik.
func (s *ErrorInsightService) DeleteInsight(ctx context.Context, userID, insightID uint) error {
	if s.db == nil {
		return errors.New("koneksi database belum tersedia")
	}
	if userID == 0 {
		return ErrUnauthorized
	}
	if insightID == 0 {
		return fmt.Errorf("%w: id catatan refleksi tidak valid", ErrInvalidInput)
	}

	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var existing models.ErrorInsight
		if err := tx.Select("id").Where("id = ? AND user_id = ?", insightID, userID).First(&existing).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return fmt.Errorf("%w: catatan refleksi tidak ditemukan", ErrNotFound)
			}
			return fmt.Errorf("gagal memeriksa catatan refleksi: %w", err)
		}

		if err := tx.Where("error_insight_id = ?", insightID).Delete(&models.ErrorInsightSentence{}).Error; err != nil {
			return fmt.Errorf("gagal menghapus kalimat catatan refleksi: %w", err)
		}

		if err := tx.Where("id = ? AND user_id = ?", insightID, userID).Delete(&models.ErrorInsight{}).Error; err != nil {
			return fmt.Errorf("gagal menghapus catatan refleksi: %w", err)
		}
		return nil
	})
}
