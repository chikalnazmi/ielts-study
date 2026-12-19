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

// Catatan Mentor (Dependency Injection Ganda & Service Layer):
// GrammarNoteService menerima dua dependensi dari luar: `*gorm.DB` (untuk bicara ke PostgreSQL)
// dan `*ai.Manager` (untuk memilih Gemini atau ChatGPT secara dinamis tanpa hardcode vendor).
// Dengan pola ini, layer Handler hanya mengurus HTTP & JSON, sedangkan aturan bisnis dan transaksi DB
// tetap rapi di satu tempat.

// CheckGrammarRuleInput menampung payload untuk mengecek penjelasan rumus grammar versi user (Step 1).
type CheckGrammarRuleInput struct {
	Topic           string `json:"topic"`
	UserExplanation string `json:"user_explanation"`
}

// CheckGrammarRuleResponse adalah hasil evaluasi AI atas pemahaman rumus grammar user.
type CheckGrammarRuleResponse struct {
	IsAccurate    bool     `json:"is_accurate"`
	FeedbackID    string   `json:"feedback_id"`
	MissingPoints []string `json:"missing_points"`
	AIProvider    string   `json:"ai_provider"`
}

// CheckGrammarSentenceInput menampung payload untuk mengecek kalimat latihan buatan user (Step 2).
type CheckGrammarSentenceInput struct {
	Topic           string `json:"topic"`
	RuleExplanation string `json:"rule_explanation"`
	Sentence        string `json:"sentence"`
}

// CheckGrammarSentenceResponse adalah hasil evaluasi No-Spoiler AI atas kalimat buatan user.
type CheckGrammarSentenceResponse struct {
	IsCorrect  bool   `json:"is_correct"`
	ContextOK  bool   `json:"context_ok"`
	GrammarOK  bool   `json:"grammar_ok"`
	HintID     string `json:"hint_id"`
	AIProvider string `json:"ai_provider"`
}

// CreateGrammarNoteInput adalah payload untuk menyimpan catatan grammar baru beserta kalimat awalnya.
type CreateGrammarNoteInput struct {
	NoteDate        string   `json:"note_date"`
	Topic           string   `json:"topic"`
	Source          string   `json:"source"`
	UserExplanation string   `json:"user_explanation"`
	AIRuleFeedback  string   `json:"ai_rule_feedback"`
	AIProvider      string   `json:"ai_provider"`
	Sentences       []string `json:"sentences"`
}

// AddGrammarSentenceInput menampung kalimat latihan tambahan yang ingin ditambahkan ke catatan tersimpan.
type AddGrammarSentenceInput struct {
	Sentence string `json:"sentence"`
}

// GrammarNoteListResponse menggabungkan daftar catatan grammar dan ringkasan jumlah catatan per tanggal
// untuk ditampilkan di komponen kalender bulanan.
type GrammarNoteListResponse struct {
	Notes        []models.GrammarNote `json:"notes"`
	CountsByDate map[string]int64     `json:"counts_by_date"`
}

// GrammarNoteService mengelola Active Recall catatan grammar, validasi AI, serta bacaan referensi kurikulum A1.
type GrammarNoteService struct {
	db        *gorm.DB
	aiManager *ai.Manager
}

// NewGrammarNoteService membuat instance GrammarNoteService dengan Dependency Injection.
func NewGrammarNoteService(db *gorm.DB, aiManager *ai.Manager) *GrammarNoteService {
	return &GrammarNoteService{
		db:        db,
		aiManager: aiManager,
	}
}

// CheckRule memvalidasi topik & penjelasan user lalu mengirimkannya ke provider AI aktif (Gemini/OpenAI).
func (s *GrammarNoteService) CheckRule(ctx context.Context, providerName string, input CheckGrammarRuleInput) (*CheckGrammarRuleResponse, error) {
	topic := strings.TrimSpace(input.Topic)
	explanation := strings.TrimSpace(input.UserExplanation)
	if topic == "" || explanation == "" {
		return nil, fmt.Errorf("%w: topik dan penjelasan rumus wajib diisi", ErrInvalidInput)
	}
	if s.aiManager == nil {
		return nil, errors.New("manajer AI belum diinisialisasi")
	}

	provider, err := s.aiManager.GetProvider(providerName)
	if err != nil {
		// Kembalikan error *ai.ProviderError apa adanya agar handler bisa membacanya via errors.As.
		return nil, err
	}

	res, err := provider.CheckGrammarRule(ctx, topic, explanation)
	if err != nil {
		return nil, err
	}

	missing := res.MissingPoints
	if missing == nil {
		missing = []string{}
	}

	return &CheckGrammarRuleResponse{
		IsAccurate:    res.IsAccurate,
		FeedbackID:    res.FeedbackID,
		MissingPoints: missing,
		AIProvider:    provider.Name(),
	}, nil
}

// CheckSentence mengecek kalimat latihan user dengan mode "grammar_note" dan aturan ketat No-Spoiler.
func (s *GrammarNoteService) CheckSentence(ctx context.Context, providerName string, input CheckGrammarSentenceInput) (*CheckGrammarSentenceResponse, error) {
	topic := strings.TrimSpace(input.Topic)
	ruleExplanation := strings.TrimSpace(input.RuleExplanation)
	sentence := strings.TrimSpace(input.Sentence)
	if topic == "" || sentence == "" {
		return nil, fmt.Errorf("%w: topik dan contoh kalimat wajib diisi", ErrInvalidInput)
	}
	if ruleExplanation == "" {
		ruleExplanation = "Gunakan pola grammar yang tepat sesuai topik: " + topic
	}
	if s.aiManager == nil {
		return nil, errors.New("manajer AI belum diinisialisasi")
	}

	provider, err := s.aiManager.GetProvider(providerName)
	if err != nil {
		return nil, err
	}

	res, err := provider.CheckGuidedSentence(ctx, "grammar_note", topic, ruleExplanation, sentence)
	if err != nil {
		return nil, err
	}

	return &CheckGrammarSentenceResponse{
		IsCorrect:  res.IsCorrect,
		ContextOK:  res.ContextOK,
		GrammarOK:  res.GrammarOK,
		HintID:     res.HintID,
		AIProvider: provider.Name(),
	}, nil
}

// CreateNote menyimpan catatan grammar milik userID dan seluruh kalimat lulus awal secara atomik.
func (s *GrammarNoteService) CreateNote(ctx context.Context, userID uint, input CreateGrammarNoteInput) (*models.GrammarNote, error) {
	if s.db == nil {
		return nil, errors.New("koneksi database belum tersedia")
	}
	if userID == 0 {
		return nil, ErrUnauthorized
	}

	noteDate, err := validateGrammarDate(input.NoteDate)
	if err != nil {
		return nil, err
	}

	topic := strings.TrimSpace(input.Topic)
	source := strings.TrimSpace(input.Source)
	userExplanation := strings.TrimSpace(input.UserExplanation)
	aiRuleFeedback := strings.TrimSpace(input.AIRuleFeedback)
	aiProvider := strings.TrimSpace(input.AIProvider)

	if topic == "" || userExplanation == "" {
		return nil, fmt.Errorf("%w: topik grammar dan penjelasan rumus wajib diisi", ErrInvalidInput)
	}

	cleanedSentences := make([]string, 0, len(input.Sentences))
	for _, raw := range input.Sentences {
		if trimmed := strings.TrimSpace(raw); trimmed != "" {
			cleanedSentences = append(cleanedSentences, trimmed)
		}
	}

	var created models.GrammarNote
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		note := models.GrammarNote{
			UserID:          userID,
			NoteDate:        noteDate,
			Topic:           topic,
			Source:          source,
			UserExplanation: userExplanation,
			AIRuleFeedback:  aiRuleFeedback,
			AIProvider:      aiProvider,
		}
		if err := tx.Create(&note).Error; err != nil {
			return fmt.Errorf("gagal menyimpan catatan grammar: %w", err)
		}

		if len(cleanedSentences) > 0 {
			sentenceRows := make([]models.GrammarNoteSentence, 0, len(cleanedSentences))
			for _, sentenceText := range cleanedSentences {
				sentenceRows = append(sentenceRows, models.GrammarNoteSentence{
					GrammarNoteID: note.ID,
					Sentence:      sentenceText,
				})
			}
			if err := tx.Create(&sentenceRows).Error; err != nil {
				return fmt.Errorf("gagal menyimpan kalimat latihan grammar: %w", err)
			}
		}

		// Preload dengan closure custom Order agar daftar kalimat selalu urut dari kalimat #1, #2, dst.
		if err := tx.
			Preload("Sentences", func(db *gorm.DB) *gorm.DB {
				return db.Order("id ASC")
			}).
			First(&created, note.ID).Error; err != nil {
			return fmt.Errorf("gagal memuat ulang catatan grammar: %w", err)
		}
		return nil
	})
	if err != nil {
		return nil, err
	}

	if created.Sentences == nil {
		created.Sentences = []models.GrammarNoteSentence{}
	}
	return &created, nil
}

// ListNotes mengambil daftar catatan grammar milik userID sekaligus counts_by_date kalender user tersebut.
func (s *GrammarNoteService) ListNotes(ctx context.Context, userID uint, dateFilter, monthFilter string) (*GrammarNoteListResponse, error) {
	if s.db == nil {
		return nil, errors.New("koneksi database belum tersedia")
	}
	if userID == 0 {
		return nil, ErrUnauthorized
	}

	query := s.db.WithContext(ctx).Model(&models.GrammarNote{}).Where("user_id = ?", userID)

	if trimmedDate := strings.TrimSpace(dateFilter); trimmedDate != "" {
		validDate, err := validateGrammarDate(trimmedDate)
		if err != nil {
			return nil, err
		}
		query = query.Where("note_date = ?", validDate)
	}

	if trimmedMonth := strings.TrimSpace(monthFilter); trimmedMonth != "" {
		startMonth, endMonth, err := validateGrammarMonth(trimmedMonth)
		if err != nil {
			return nil, err
		}
		query = query.Where("note_date >= ? AND note_date <= ?", startMonth, endMonth)
	}

	notes := make([]models.GrammarNote, 0)
	if err := query.
		Preload("Sentences", func(db *gorm.DB) *gorm.DB {
			return db.Order("id ASC")
		}).
		Order("note_date DESC, id DESC").
		Find(&notes).Error; err != nil {
		return nil, fmt.Errorf("gagal mengambil daftar catatan grammar: %w", err)
	}

	for i := range notes {
		if notes[i].Sentences == nil {
			notes[i].Sentences = []models.GrammarNoteSentence{}
		}
	}

	// Hitung agregasi jumlah catatan per tanggal dari seluruh tabel grammar_notes
	// sehingga berpindah bulan di kalender tidak perlu request berulang.
	type dateCountRow struct {
		NoteDate string
		Total    int64
	}
	var countRows []dateCountRow
	if err := s.db.WithContext(ctx).
		Model(&models.GrammarNote{}).
		Where("user_id = ?", userID).
		Select("note_date, COUNT(*) AS total").
		Group("note_date").
		Scan(&countRows).Error; err != nil {
		return nil, fmt.Errorf("gagal menghitung rekap kalender grammar: %w", err)
	}

	countsByDate := make(map[string]int64, len(countRows))
	for _, row := range countRows {
		countsByDate[row.NoteDate] = row.Total
	}

	return &GrammarNoteListResponse{
		Notes:        notes,
		CountsByDate: countsByDate,
	}, nil
}

// AddSentence menambahkan 1 kalimat latihan baru ke catatan grammar milik userID.
func (s *GrammarNoteService) AddSentence(ctx context.Context, userID, noteID uint, sentence string) (*models.GrammarNoteSentence, error) {
	if s.db == nil {
		return nil, errors.New("koneksi database belum tersedia")
	}
	if userID == 0 {
		return nil, ErrUnauthorized
	}
	if noteID == 0 {
		return nil, fmt.Errorf("%w: id catatan grammar tidak valid", ErrInvalidInput)
	}

	trimmed := strings.TrimSpace(sentence)
	if trimmed == "" {
		return nil, fmt.Errorf("%w: kalimat latihan tidak boleh kosong", ErrInvalidInput)
	}

	var created models.GrammarNoteSentence
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var existing models.GrammarNote
		if err := tx.Select("id").Where("id = ? AND user_id = ?", noteID, userID).First(&existing).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return fmt.Errorf("%w: catatan grammar tidak ditemukan", ErrNotFound)
			}
			return fmt.Errorf("gagal memeriksa catatan grammar: %w", err)
		}

		created = models.GrammarNoteSentence{
			GrammarNoteID: noteID,
			Sentence:      trimmed,
		}
		if err := tx.Create(&created).Error; err != nil {
			return fmt.Errorf("gagal menambahkan kalimat latihan: %w", err)
		}

		if err := tx.Model(&models.GrammarNote{}).
			Where("id = ? AND user_id = ?", noteID, userID).
			Update("updated_at", time.Now()).Error; err != nil {
			return fmt.Errorf("gagal memperbarui waktu catatan grammar: %w", err)
		}
		return nil
	})
	if err != nil {
		return nil, err
	}

	return &created, nil
}

// DeleteNote menghapus catatan grammar milik userID beserta seluruh kalimat latihannya secara atomik.
func (s *GrammarNoteService) DeleteNote(ctx context.Context, userID, noteID uint) error {
	if s.db == nil {
		return errors.New("koneksi database belum tersedia")
	}
	if userID == 0 {
		return ErrUnauthorized
	}
	if noteID == 0 {
		return fmt.Errorf("%w: id catatan grammar tidak valid", ErrInvalidInput)
	}

	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var existing models.GrammarNote
		if err := tx.Select("id").Where("id = ? AND user_id = ?", noteID, userID).First(&existing).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return fmt.Errorf("%w: catatan grammar tidak ditemukan", ErrNotFound)
			}
			return fmt.Errorf("gagal memeriksa catatan grammar: %w", err)
		}

		if err := tx.Where("grammar_note_id = ?", noteID).Delete(&models.GrammarNoteSentence{}).Error; err != nil {
			return fmt.Errorf("gagal menghapus kalimat catatan grammar: %w", err)
		}

		if err := tx.Where("id = ? AND user_id = ?", noteID, userID).Delete(&models.GrammarNote{}).Error; err != nil {
			return fmt.Errorf("gagal menghapus catatan grammar: %w", err)
		}
		return nil
	})
}

// ListReferenceTopics membaca daftar topik kurikulum Oxford/Pauzan A1 yang sudah di-seed di Neon (read-only).
func (s *GrammarNoteService) ListReferenceTopics(ctx context.Context) ([]models.GrammarTopic, error) {
	if s.db == nil {
		return nil, errors.New("koneksi database belum tersedia")
	}

	topics := make([]models.GrammarTopic, 0)
	if err := s.db.WithContext(ctx).
		Where("is_published = ?", true).
		Preload("Category").
		Order("learning_order ASC, id ASC").
		Find(&topics).Error; err != nil {
		return nil, fmt.Errorf("gagal mengambil daftar topik referensi grammar: %w", err)
	}

	return topics, nil
}

// GetReferenceTopicBySlug membaca detail lengkap 1 topik kurikulum beserta contoh, common mistakes, dan soal latihan.
func (s *GrammarNoteService) GetReferenceTopicBySlug(ctx context.Context, slug string) (*models.GrammarTopic, error) {
	if s.db == nil {
		return nil, errors.New("koneksi database belum tersedia")
	}

	trimmed := strings.TrimSpace(slug)
	if trimmed == "" {
		return nil, fmt.Errorf("%w: slug topik referensi wajib diisi", ErrInvalidInput)
	}

	var topic models.GrammarTopic
	err := s.db.WithContext(ctx).
		Where("slug = ? AND is_published = ?", trimmed, true).
		Preload("Category").
		Preload("Examples", func(db *gorm.DB) *gorm.DB {
			return db.Order("sort_order ASC, id ASC")
		}).
		Preload("CommonMistakes", func(db *gorm.DB) *gorm.DB {
			return db.Order("sort_order ASC, id ASC")
		}).
		Preload("Questions", func(db *gorm.DB) *gorm.DB {
			return db.Order("sort_order ASC, id ASC")
		}).
		First(&topic).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, fmt.Errorf("%w: topik referensi %q tidak ditemukan", ErrNotFound, trimmed)
		}
		return nil, fmt.Errorf("gagal mengambil detail topik referensi: %w", err)
	}

	if topic.Examples == nil {
		topic.Examples = []models.GrammarExample{}
	}
	if topic.CommonMistakes == nil {
		topic.CommonMistakes = []models.GrammarCommonMistake{}
	}
	if topic.Questions == nil {
		topic.Questions = []models.GrammarPracticeQuestion{}
	}

	return &topic, nil
}

// validateGrammarDate memastikan string tanggal berformat persis YYYY-MM-DD (panjang 10 karakter).
func validateGrammarDate(raw string) (string, error) {
	trimmed := strings.TrimSpace(raw)
	if len(trimmed) != 10 {
		return "", fmt.Errorf("%w: format tanggal harus YYYY-MM-DD", ErrInvalidInput)
	}
	if _, err := time.Parse("2006-01-02", trimmed); err != nil {
		return "", fmt.Errorf("%w: tanggal tidak valid, gunakan format YYYY-MM-DD", ErrInvalidInput)
	}
	return trimmed, nil
}

// validateGrammarMonth memastikan string bulan berformat persis YYYY-MM lalu mengembalikan batas awal & akhir bulan.
func validateGrammarMonth(raw string) (string, string, error) {
	trimmed := strings.TrimSpace(raw)
	if len(trimmed) != 7 {
		return "", "", fmt.Errorf("%w: format bulan harus YYYY-MM", ErrInvalidInput)
	}
	first, err := time.Parse("2006-01", trimmed)
	if err != nil {
		return "", "", fmt.Errorf("%w: bulan tidak valid, gunakan format YYYY-MM", ErrInvalidInput)
	}
	last := first.AddDate(0, 1, -1)
	return first.Format("2006-01-02"), last.Format("2006-01-02"), nil
}
