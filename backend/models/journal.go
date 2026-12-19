package models

import "time"

// Catatan Mentor (Tanggal String YYYY-MM-DD & Multi-User Isolation):
// 1. Seluruh kolom tanggal pada English Journal Hub memakai `varchar(10)` dengan format `YYYY-MM-DD`
//    (berdasarkan zona waktu lokal user di browser) agar terhindar dari pergeseran jam UTC.
// 2. Setiap tabel catatan memiliki `UserID` ber-index (serta composite unique index `(user_id, log_date)`
//    pada `DailyProgressLog`) agar data latihan antar teman tidak pernah tercampur.

// DailyTarget menyimpan target belajar harian per user (1 baris per user_id).
type DailyTarget struct {
	ID              uint      `gorm:"primaryKey" json:"id"`
	UserID          uint      `gorm:"not null;uniqueIndex" json:"user_id"`
	EstudymePackets int       `gorm:"not null;default:3" json:"estudyme_packets"`
	StimulerMinutes int       `gorm:"not null;default:15" json:"stimuler_minutes"`
	GrammarNotes    int       `gorm:"not null;default:1" json:"grammar_notes"`
	VocabWords      int       `gorm:"not null;default:3" json:"vocab_words"`
	UpdatedAt       time.Time `json:"updated_at"`
}

// DailyProgressLog adalah induk catatan aktivitas harian per user & per tanggal.
// Kita sengaja TIDAK memakai `,omitempty` pada field relasi slice seperti `Items` dan `Sentences`
// agar JSON selalu mengirim `[]` saat kosong dan tidak menyebabkan `undefined` di frontend.
type DailyProgressLog struct {
	ID        uint                `gorm:"primaryKey" json:"id"`
	UserID    uint                `gorm:"not null;uniqueIndex:idx_progress_user_date,priority:1;index" json:"user_id"`
	LogDate   string              `gorm:"size:10;uniqueIndex:idx_progress_user_date,priority:2;not null" json:"log_date"`
	Notes     string              `gorm:"type:text" json:"notes"`
	Items     []DailyProgressItem `gorm:"foreignKey:ProgressLogID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;" json:"items"`
	CreatedAt time.Time           `json:"created_at"`
	UpdatedAt time.Time           `json:"updated_at"`
}

// DailyProgressItem menyimpan rincian baris input fleksibel (misal: 2 paket Estudyme Part 5, 15 menit Stimuler).
type DailyProgressItem struct {
	ID            uint      `gorm:"primaryKey" json:"id"`
	ProgressLogID uint      `gorm:"not null;index" json:"progress_log_id"`
	Count         int       `gorm:"not null" json:"count"`
	Unit          string    `gorm:"size:20;not null" json:"unit"` // "paket" atau "menit"
	ActivityName  string    `gorm:"type:text;not null" json:"activity_name"`
	CreatedAt     time.Time `json:"created_at"`
}

// GrammarNote menyimpan catatan hasil belajar Grammar aktif (Active Recall) per user & tanggal.
type GrammarNote struct {
	ID              uint                  `gorm:"primaryKey" json:"id"`
	UserID          uint                  `gorm:"not null;index:idx_grammar_user_date,priority:1;index" json:"user_id"`
	NoteDate        string                `gorm:"size:10;index:idx_grammar_user_date,priority:2;index;not null" json:"note_date"`
	Topic           string                `gorm:"size:200;not null" json:"topic"`
	Source          string                `gorm:"size:120" json:"source"`
	UserExplanation string                `gorm:"type:text;not null" json:"user_explanation"`
	AIRuleFeedback  string                `gorm:"column:ai_rule_feedback;type:text" json:"ai_rule_feedback"`
	AIProvider      string                `gorm:"column:ai_provider;size:30" json:"ai_provider"`
	Sentences       []GrammarNoteSentence `gorm:"foreignKey:GrammarNoteID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;" json:"sentences"`
	CreatedAt       time.Time             `json:"created_at"`
	UpdatedAt       time.Time             `json:"updated_at"`
}

// GrammarNoteSentence menyimpan daftar kalimat latihan buatan user untuk satu GrammarNote (multi-kalimat).
type GrammarNoteSentence struct {
	ID            uint      `gorm:"primaryKey" json:"id"`
	GrammarNoteID uint      `gorm:"not null;index" json:"grammar_note_id"`
	Sentence      string    `gorm:"type:text;not null" json:"sentence"`
	CreatedAt     time.Time `json:"created_at"`
}

// ErrorInsight menyimpan bedah soal salah dari Estudyme (hasil OCR in-memory atau copy-paste teks) per user.
// Sengaja TIDAK memiliki kolom gambar/bytea agar database tetap ringan dan hemat storage.
type ErrorInsight struct {
	ID                  uint                   `gorm:"primaryKey" json:"id"`
	UserID              uint                   `gorm:"not null;index:idx_error_user_date,priority:1;index" json:"user_id"`
	LogDate             string                 `gorm:"size:10;index:idx_error_user_date,priority:2;index;not null" json:"log_date"`
	SourceType          string                 `gorm:"size:30;not null" json:"source_type"` // "screenshot_ocr" atau "text"
	Category            string                 `gorm:"size:60;index;not null" json:"category"`
	QuestionText        string                 `gorm:"type:text;not null" json:"question_text"`
	UserWrongAnswer     string                 `gorm:"type:text" json:"user_wrong_answer"`
	CorrectAnswer       string                 `gorm:"type:text" json:"correct_answer"`
	AIExplanation       string                 `gorm:"column:ai_explanation;type:text" json:"ai_explanation"`
	TargetPattern       string                 `gorm:"type:text" json:"target_pattern"`
	PracticeInstruction string                 `gorm:"type:text" json:"practice_instruction"`
	AIPredictedReason   string                 `gorm:"column:ai_predicted_reason;type:text" json:"ai_predicted_reason"`
	IsReasonAccurate    bool                   `gorm:"not null;default:false" json:"is_reason_accurate"`
	UserActualReason    string                 `gorm:"type:text" json:"user_actual_reason"`
	PersonalTakeaway    string                 `gorm:"type:text" json:"personal_takeaway"`
	AIProvider          string                 `gorm:"column:ai_provider;size:30" json:"ai_provider"`
	Sentences           []ErrorInsightSentence `gorm:"foreignKey:ErrorInsightID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;" json:"sentences"`
	CreatedAt           time.Time              `json:"created_at"`
	UpdatedAt           time.Time              `json:"updated_at"`
}

// ErrorInsightSentence menyimpan kalimat latihan perbaikan buatan user untuk satu ErrorInsight.
type ErrorInsightSentence struct {
	ID             uint      `gorm:"primaryKey" json:"id"`
	ErrorInsightID uint      `gorm:"not null;index" json:"error_insight_id"`
	Sentence       string    `gorm:"type:text;not null" json:"sentence"`
	CreatedAt      time.Time `json:"created_at"`
}

// VocabNote menyimpan input mandiri kosakata dari Estudyme beserta evaluasi AI dan kalimat latihan per user.
type VocabNote struct {
	ID                uint                `gorm:"primaryKey" json:"id"`
	UserID            uint                `gorm:"not null;index:idx_vocab_user_date,priority:1;index" json:"user_id"`
	NoteDate          string              `gorm:"size:10;index:idx_vocab_user_date,priority:2;index;not null" json:"note_date"`
	Word              string              `gorm:"size:120;index;not null" json:"word"`
	PartOfSpeech      string              `gorm:"size:40" json:"part_of_speech"`
	Phonetic          string              `gorm:"size:80" json:"phonetic"`
	UserMeaning       string              `gorm:"type:text;not null" json:"user_meaning"`
	AIMeaningFeedback string              `gorm:"column:ai_meaning_feedback;type:text" json:"ai_meaning_feedback"`
	AIProvider        string              `gorm:"column:ai_provider;size:30" json:"ai_provider"`
	Sentences         []VocabNoteSentence `gorm:"foreignKey:VocabNoteID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;" json:"sentences"`
	CreatedAt         time.Time           `json:"created_at"`
	UpdatedAt         time.Time           `json:"updated_at"`
}

// VocabNoteSentence menyimpan kalimat latihan konteks untuk satu VocabNote.
type VocabNoteSentence struct {
	ID          uint      `gorm:"primaryKey" json:"id"`
	VocabNoteID uint      `gorm:"not null;index" json:"vocab_note_id"`
	Sentence    string    `gorm:"type:text;not null" json:"sentence"`
	CreatedAt   time.Time `json:"created_at"`
}
