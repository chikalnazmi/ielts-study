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

// Catatan Mentor (`ILIKE` Aman & Evaluasi 2 Aspek Konteks + Grammar):
// 1. PostgreSQL mendukung `ILIKE` untuk pencarian tanpa membedakan huruf besar/kecil.
//    Supaya pencarian karakter khusus seperti `%` atau `_` tidak berubah menjadi wildcard SQL liar,
//    kita membungkus input dengan `escapeILIKEPattern()` lalu tetap mengirimnya lewat
//    *parameterized query* (`?`) agar kebal terhadap SQL Injection.
// 2. Untuk latihan kalimat kosakata, AI mengevaluasi 2 hal terpisah (`context_ok` dan `grammar_ok`),
//    lalu service memastikan `IsCorrect` hanya `true` jika keduanya terpenuhi tanpa membocorkan jawaban.

// CheckVocabMeaningInput menampung kosakata dan arti versi user untuk dicek ke AI (Step 1).
type CheckVocabMeaningInput struct {
	Word        string `json:"word"`
	UserMeaning string `json:"user_meaning"`
}

// CheckVocabMeaningResponse adalah hasil evaluasi arti kosakata plus kelas kata dan fonetik.
type CheckVocabMeaningResponse struct {
	IsAccurate   bool   `json:"is_accurate"`
	PartOfSpeech string `json:"part_of_speech"`
	Phonetic     string `json:"phonetic"`
	FeedbackID   string `json:"feedback_id"`
	AIProvider   string `json:"ai_provider"`
}

// CheckVocabSentenceInput menampung kata, arti user, dan kalimat buatan user untuk dicek (Step 2).
type CheckVocabSentenceInput struct {
	Word        string `json:"word"`
	UserMeaning string `json:"user_meaning"`
	Sentence    string `json:"sentence"`
}

// CreateVocabNoteInput adalah payload penyimpanan kosakata baru beserta kalimat lulusnya ke DB.
type CreateVocabNoteInput struct {
	NoteDate          string   `json:"note_date"`
	Word              string   `json:"word"`
	PartOfSpeech      string   `json:"part_of_speech"`
	Phonetic          string   `json:"phonetic"`
	UserMeaning       string   `json:"user_meaning"`
	AIMeaningFeedback string   `json:"ai_meaning_feedback"`
	AIProvider        string   `json:"ai_provider"`
	Sentences         []string `json:"sentences"`
}

// AddVocabSentenceInput menampung kalimat tambahan untuk kartu kosakata yang sudah tersimpan.
type AddVocabSentenceInput struct {
	Sentence string `json:"sentence"`
}

// VocabNoteListResponse menggabungkan bank kosakata terfilter dan rekap jumlah per tanggal kalender.
type VocabNoteListResponse struct {
	Notes        []models.VocabNote `json:"notes"`
	CountsByDate map[string]int64   `json:"counts_by_date"`
}

// VocabNoteService mengelola Active Recall kosakata Estudyme, cek arti AI, dan kalimat konteks No-Spoiler.
type VocabNoteService struct {
	db        *gorm.DB
	aiManager *ai.Manager
}

// NewVocabNoteService membuat instance VocabNoteService dengan Dependency Injection.
func NewVocabNoteService(db *gorm.DB, aiManager *ai.Manager) *VocabNoteService {
	return &VocabNoteService{
		db:        db,
		aiManager: aiManager,
	}
}

// escapeILIKEPattern melindungi karakter wildcard PostgreSQL (`\`, `%`, `_`) saat melakukan pencarian ILIKE.
func escapeILIKEPattern(raw string) string {
	replacer := strings.NewReplacer(
		`\`, `\\`,
		`%`, `\%`,
		`_`, `\_`,
	)
	return replacer.Replace(raw)
}

// CheckMeaning memeriksa ketepatan arti kosakata versi user ke provider AI pilihan (Gemini/ChatGPT).
func (s *VocabNoteService) CheckMeaning(ctx context.Context, providerName string, input CheckVocabMeaningInput) (*CheckVocabMeaningResponse, error) {
	word := strings.TrimSpace(input.Word)
	userMeaning := strings.TrimSpace(input.UserMeaning)
	if word == "" || userMeaning == "" {
		return nil, fmt.Errorf("%w: kosakata dan arti menurutmu wajib diisi", ErrInvalidInput)
	}
	if s.aiManager == nil {
		return nil, errors.New("manajer AI belum diinisialisasi")
	}

	provider, err := s.aiManager.GetProvider(providerName)
	if err != nil {
		return nil, err
	}

	res, err := provider.CheckVocabMeaning(ctx, word, userMeaning)
	if err != nil {
		return nil, err
	}

	return &CheckVocabMeaningResponse{
		IsAccurate:   res.IsAccurate,
		PartOfSpeech: strings.TrimSpace(res.PartOfSpeech),
		Phonetic:     strings.TrimSpace(res.Phonetic),
		FeedbackID:   strings.TrimSpace(res.FeedbackID),
		AIProvider:   provider.Name(),
	}, nil
}

// CheckSentence memeriksa 2 aspek terpisah (context_ok dan grammar_ok) pada kalimat buatan user (No-Spoiler).
func (s *VocabNoteService) CheckSentence(ctx context.Context, providerName string, input CheckVocabSentenceInput) (*CheckGrammarSentenceResponse, error) {
	word := strings.TrimSpace(input.Word)
	userMeaning := strings.TrimSpace(input.UserMeaning)
	sentence := strings.TrimSpace(input.Sentence)
	if word == "" || sentence == "" {
		return nil, fmt.Errorf("%w: kosakata dan contoh kalimat wajib diisi", ErrInvalidInput)
	}
	if s.aiManager == nil {
		return nil, errors.New("manajer AI belum diinisialisasi")
	}

	var contextRule string
	if userMeaning != "" {
		contextRule = fmt.Sprintf("Wajib menggunakan kata %q secara tepat sesuai makna/konteks: %s", word, userMeaning)
	} else {
		contextRule = fmt.Sprintf("Wajib menggunakan kata %q secara alami dan tepat secara makna.", word)
	}

	provider, err := s.aiManager.GetProvider(providerName)
	if err != nil {
		return nil, err
	}

	res, err := provider.CheckGuidedSentence(ctx, "vocab", word, contextRule, sentence)
	if err != nil {
		return nil, err
	}

	// Pastikan lulus hanya bila kedua aspek (konteks makna DAN tata bahasa) benar-benar tepat.
	isCorrect := res.IsCorrect && res.ContextOK && res.GrammarOK

	return &CheckGrammarSentenceResponse{
		IsCorrect:  isCorrect,
		ContextOK:  res.ContextOK,
		GrammarOK:  res.GrammarOK,
		HintID:     strings.TrimSpace(res.HintID),
		AIProvider: provider.Name(),
	}, nil
}

// CreateNote menyimpan kosakata mandiri milik userID beserta kalimat latihan lulus awal dalam 1 transaksi database.
func (s *VocabNoteService) CreateNote(ctx context.Context, userID uint, input CreateVocabNoteInput) (*models.VocabNote, error) {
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

	word := strings.TrimSpace(input.Word)
	pos := strings.TrimSpace(input.PartOfSpeech)
	phonetic := strings.TrimSpace(input.Phonetic)
	userMeaning := strings.TrimSpace(input.UserMeaning)
	aiFeedback := strings.TrimSpace(input.AIMeaningFeedback)
	aiProvider := strings.TrimSpace(input.AIProvider)

	if word == "" || userMeaning == "" {
		return nil, fmt.Errorf("%w: kosakata dan artinya wajib diisi", ErrInvalidInput)
	}

	cleanedSentences := make([]string, 0, len(input.Sentences))
	for _, raw := range input.Sentences {
		if trimmed := strings.TrimSpace(raw); trimmed != "" {
			cleanedSentences = append(cleanedSentences, trimmed)
		}
	}

	var created models.VocabNote
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		note := models.VocabNote{
			UserID:            userID,
			NoteDate:          noteDate,
			Word:              word,
			PartOfSpeech:      pos,
			Phonetic:          phonetic,
			UserMeaning:       userMeaning,
			AIMeaningFeedback: aiFeedback,
			AIProvider:        aiProvider,
		}
		if err := tx.Create(&note).Error; err != nil {
			return fmt.Errorf("gagal menyimpan catatan kosakata: %w", err)
		}

		if len(cleanedSentences) > 0 {
			rows := make([]models.VocabNoteSentence, 0, len(cleanedSentences))
			for _, sentenceText := range cleanedSentences {
				rows = append(rows, models.VocabNoteSentence{
					VocabNoteID: note.ID,
					Sentence:    sentenceText,
				})
			}
			if err := tx.Create(&rows).Error; err != nil {
				return fmt.Errorf("gagal menyimpan kalimat latihan kosakata: %w", err)
			}
		}

		if err := tx.
			Preload("Sentences", func(db *gorm.DB) *gorm.DB {
				return db.Order("id ASC")
			}).
			First(&created, note.ID).Error; err != nil {
			return fmt.Errorf("gagal memuat ulang catatan kosakata: %w", err)
		}
		return nil
	})
	if err != nil {
		return nil, err
	}

	if created.Sentences == nil {
		created.Sentences = []models.VocabNoteSentence{}
	}
	return &created, nil
}

// ListNotes mengambil daftar kosakata milik userID (dengan filter opsional date, month, dan ?q= pencarian) plus counts_by_date.
func (s *VocabNoteService) ListNotes(ctx context.Context, userID uint, dateFilter, monthFilter, searchQuery string) (*VocabNoteListResponse, error) {
	if s.db == nil {
		return nil, errors.New("koneksi database belum tersedia")
	}
	if userID == 0 {
		return nil, ErrUnauthorized
	}

	query := s.db.WithContext(ctx).Model(&models.VocabNote{}).Where("user_id = ?", userID)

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

	if trimmedQ := strings.TrimSpace(searchQuery); trimmedQ != "" {
		likePattern := "%" + escapeILIKEPattern(trimmedQ) + "%"
		query = query.Where("(word ILIKE ? OR user_meaning ILIKE ?)", likePattern, likePattern)
	}

	notes := make([]models.VocabNote, 0)
	if err := query.
		Preload("Sentences", func(db *gorm.DB) *gorm.DB {
			return db.Order("id ASC")
		}).
		Order("note_date DESC, id DESC").
		Find(&notes).Error; err != nil {
		return nil, fmt.Errorf("gagal mengambil daftar kosakata: %w", err)
	}

	for i := range notes {
		if notes[i].Sentences == nil {
			notes[i].Sentences = []models.VocabNoteSentence{}
		}
	}

	type dateCountRow struct {
		NoteDate string
		Total    int64
	}
	var countRows []dateCountRow
	if err := s.db.WithContext(ctx).
		Model(&models.VocabNote{}).
		Where("user_id = ?", userID).
		Select("note_date, COUNT(*) AS total").
		Group("note_date").
		Scan(&countRows).Error; err != nil {
		return nil, fmt.Errorf("gagal menghitung rekap kalender kosakata: %w", err)
	}

	countsByDate := make(map[string]int64, len(countRows))
	for _, r := range countRows {
		countsByDate[r.NoteDate] = r.Total
	}

	return &VocabNoteListResponse{
		Notes:        notes,
		CountsByDate: countsByDate,
	}, nil
}

// AddSentence menambahkan kalimat latihan baru ke catatan kosakata milik userID.
func (s *VocabNoteService) AddSentence(ctx context.Context, userID, noteID uint, sentence string) (*models.VocabNoteSentence, error) {
	if s.db == nil {
		return nil, errors.New("koneksi database belum tersedia")
	}
	if userID == 0 {
		return nil, ErrUnauthorized
	}
	if noteID == 0 {
		return nil, fmt.Errorf("%w: id catatan kosakata tidak valid", ErrInvalidInput)
	}

	trimmed := strings.TrimSpace(sentence)
	if trimmed == "" {
		return nil, fmt.Errorf("%w: kalimat latihan tidak boleh kosong", ErrInvalidInput)
	}

	var created models.VocabNoteSentence
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var existing models.VocabNote
		if err := tx.Select("id").Where("id = ? AND user_id = ?", noteID, userID).First(&existing).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return fmt.Errorf("%w: catatan kosakata tidak ditemukan", ErrNotFound)
			}
			return fmt.Errorf("gagal memeriksa catatan kosakata: %w", err)
		}

		created = models.VocabNoteSentence{
			VocabNoteID: noteID,
			Sentence:    trimmed,
		}
		if err := tx.Create(&created).Error; err != nil {
			return fmt.Errorf("gagal menambahkan kalimat latihan kosakata: %w", err)
		}

		if err := tx.Model(&models.VocabNote{}).
			Where("id = ? AND user_id = ?", noteID, userID).
			Update("updated_at", time.Now()).Error; err != nil {
			return fmt.Errorf("gagal memperbarui waktu catatan kosakata: %w", err)
		}
		return nil
	})
	if err != nil {
		return nil, err
	}

	return &created, nil
}

// DeleteNote menghapus catatan kosakata milik userID beserta seluruh kalimat latihannya secara atomik.
func (s *VocabNoteService) DeleteNote(ctx context.Context, userID, noteID uint) error {
	if s.db == nil {
		return errors.New("koneksi database belum tersedia")
	}
	if userID == 0 {
		return ErrUnauthorized
	}
	if noteID == 0 {
		return fmt.Errorf("%w: id catatan kosakata tidak valid", ErrInvalidInput)
	}

	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var existing models.VocabNote
		if err := tx.Select("id").Where("id = ? AND user_id = ?", noteID, userID).First(&existing).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return fmt.Errorf("%w: catatan kosakata tidak ditemukan", ErrNotFound)
			}
			return fmt.Errorf("gagal memeriksa catatan kosakata: %w", err)
		}

		if err := tx.Where("vocab_note_id = ?", noteID).Delete(&models.VocabNoteSentence{}).Error; err != nil {
			return fmt.Errorf("gagal menghapus kalimat catatan kosakata: %w", err)
		}

		if err := tx.Where("id = ? AND user_id = ?", noteID, userID).Delete(&models.VocabNote{}).Error; err != nil {
			return fmt.Errorf("gagal menghapus catatan kosakata: %w", err)
		}
		return nil
	})
}
