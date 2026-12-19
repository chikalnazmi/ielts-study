package models

import (
	"database/sql/driver"
	"encoding/json"
	"fmt"
	"time"
)

// Catatan Mentor:
// PostgreSQL mendukung kolom JSONB untuk menyimpan array teks seperti pilihan jawaban ["A", "B", "C"].
// Agar Go bisa menyimpan []string ke kolom JSONB dan membacanya kembali dengan rapi (tanpa berubah
// menjadi teks Base64 seperti []byte biasa), kita membuat tipe kustom `StringList` yang memenuhi
// dua kontrak interface standar Go: `driver.Valuer` (saat menulis ke DB) dan `sql.Scanner` (saat membaca dari DB).

// StringList merepresentasikan slice string yang disimpan sebagai JSONB di PostgreSQL.
type StringList []string

// Value mengubah StringList menjadi JSON string agar bisa disimpan ke kolom JSONB PostgreSQL.
func (s StringList) Value() (driver.Value, error) {
	if s == nil {
		return "[]", nil
	}
	bytes, err := json.Marshal(s)
	if err != nil {
		return nil, err
	}
	return string(bytes), nil
}

// Scan membaca data JSONB mentah dari PostgreSQL lalu menguraikannya ke slice StringList.
func (s *StringList) Scan(value any) error {
	if value == nil {
		*s = StringList{}
		return nil
	}

	var raw []byte
	switch v := value.(type) {
	case []byte:
		raw = v
	case string:
		raw = []byte(v)
	default:
		return fmt.Errorf("tipe data tidak didukung untuk StringList: %T", value)
	}

	if len(raw) == 0 {
		*s = StringList{}
		return nil
	}

	return json.Unmarshal(raw, s)
}

// GrammarCategory mengelompokkan topik grammar (misal: Tenses & Time, Clauses & Connectors).
type GrammarCategory struct {
	ID          uint      `gorm:"primaryKey" json:"id"`
	Slug        string    `gorm:"size:80;uniqueIndex;not null" json:"slug"`
	Name        string    `gorm:"size:120;not null" json:"name"`
	Description string    `gorm:"type:text" json:"description"`
	SortOrder   int       `gorm:"not null;default:0" json:"sort_order"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

// GrammarTopic menyimpan 1 unit pembelajaran grammar terstruktur (pendekatan Pattern Recognition & Chunking).
type GrammarTopic struct {
	ID         uint `gorm:"primaryKey" json:"id"`
	CategoryID uint `gorm:"not null;index" json:"category_id"`
	// OnDelete:RESTRICT mencegah kategori dihapus jika masih ada topik di dalamnya.
	Category GrammarCategory `gorm:"foreignKey:CategoryID;constraint:OnUpdate:CASCADE,OnDelete:RESTRICT;" json:"category,omitempty"`

	Slug  string `gorm:"size:120;uniqueIndex;not null" json:"slug"`
	Title string `gorm:"size:200;not null" json:"title"`

	// Composite index (cefr_level, learning_order) mempercepat filter level A1–B2 yang langsung terurut.
	CEFRLevel       string `gorm:"column:cefr_level;size:4;not null;index:idx_topics_cefr_order,priority:1" json:"cefr_level"`
	CEFRIsEstimated bool   `gorm:"column:cefr_is_estimated;not null;default:true" json:"cefr_is_estimated"`

	SourceType           string `gorm:"size:30;not null;index" json:"source_type"`
	SourceBook           string `gorm:"size:200" json:"source_book"`
	SourceUnit           string `gorm:"size:120" json:"source_unit"`
	SourcePages          string `gorm:"size:80" json:"source_pages"`
	SecondarySourceBook  string `gorm:"size:200" json:"secondary_source_book,omitempty"`
	SecondarySourceUnit  string `gorm:"size:120" json:"secondary_source_unit,omitempty"`
	SecondarySourcePages string `gorm:"size:80" json:"secondary_source_pages,omitempty"`

	LearningOrder        int       `gorm:"not null;default:0;index:idx_topics_cefr_order,priority:2;index" json:"learning_order"`
	SimpleExplanation    string    `gorm:"type:text;not null" json:"simple_explanation"`
	UsageFunction        string    `gorm:"type:text;not null" json:"usage_function"`
	CorePattern          string    `gorm:"type:text;not null" json:"core_pattern"`
	RecognitionGuide     string    `gorm:"type:text;not null" json:"recognition_guide"`
	ConfusableComparison string    `gorm:"type:text" json:"confusable_comparison,omitempty"`
	IELTSReadingTip      string    `gorm:"column:ielts_reading_tip;type:text" json:"ielts_reading_tip,omitempty"`
	IELTSWritingTip      string    `gorm:"column:ielts_writing_tip;type:text" json:"ielts_writing_tip,omitempty"`
	IsPublished          bool      `gorm:"not null;default:true;index" json:"is_published"`
	CreatedAt            time.Time `json:"created_at"`
	UpdatedAt            time.Time `json:"updated_at"`

	// OnDelete:CASCADE membuat contoh, common mistakes, soal, dan progress ikut terhapus jika topik dihapus.
	Examples       []GrammarExample          `gorm:"foreignKey:TopicID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;" json:"examples,omitempty"`
	CommonMistakes []GrammarCommonMistake    `gorm:"foreignKey:TopicID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;" json:"common_mistakes,omitempty"`
	Questions      []GrammarPracticeQuestion `gorm:"foreignKey:TopicID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;" json:"questions,omitempty"`
	Progress       *UserGrammarProgress      `gorm:"foreignKey:TopicID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;" json:"progress,omitempty"`
}

// GrammarExample menyimpan contoh kalimat benar (is_correct=true) maupun salah (is_correct=false).
type GrammarExample struct {
	ID uint `gorm:"primaryKey" json:"id"`
	// Composite uniqueIndex (topic_id, sort_order) memastikan seeder tidak pernah menggandakan baris saat dijalankan ulang.
	TopicID          uint      `gorm:"not null;uniqueIndex:idx_example_topic_order,priority:1" json:"topic_id"`
	IsCorrect        bool      `gorm:"not null;default:true" json:"is_correct"`
	SentenceEN       string    `gorm:"column:sentence_en;type:text;not null" json:"sentence_en"`
	TranslationID    string    `gorm:"column:translation_id;type:text" json:"translation_id,omitempty"`
	PatternHighlight string    `gorm:"size:160" json:"pattern_highlight,omitempty"`
	ErrorReason      string    `gorm:"type:text" json:"error_reason,omitempty"`
	SortOrder        int       `gorm:"not null;default:1;uniqueIndex:idx_example_topic_order,priority:2" json:"sort_order"`
	CreatedAt        time.Time `json:"created_at"`
	UpdatedAt        time.Time `json:"updated_at"`
}

// GrammarCommonMistake menyimpan jebakan/kesalahan umum beserta pola perbaikannya.
type GrammarCommonMistake struct {
	ID            uint      `gorm:"primaryKey" json:"id"`
	TopicID       uint      `gorm:"not null;uniqueIndex:idx_mistake_topic_order,priority:1" json:"topic_id"`
	Title         string    `gorm:"size:180;not null" json:"title"`
	WrongPattern  string    `gorm:"type:text;not null" json:"wrong_pattern"`
	RightPattern  string    `gorm:"type:text;not null" json:"right_pattern"`
	ExplanationID string    `gorm:"column:explanation_id;type:text;not null" json:"explanation_id"`
	SortOrder     int       `gorm:"not null;default:1;uniqueIndex:idx_mistake_topic_order,priority:2" json:"sort_order"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

// GrammarPracticeQuestion menyimpan soal latihan singkat (Mini Practice) dan pembahasannya.
type GrammarPracticeQuestion struct {
	ID            uint       `gorm:"primaryKey" json:"id"`
	TopicID       uint       `gorm:"not null;uniqueIndex:idx_question_topic_order,priority:1" json:"topic_id"`
	QuestionType  string     `gorm:"size:30;not null;default:'mcq'" json:"question_type"`
	Prompt        string     `gorm:"type:text;not null" json:"prompt"`
	Options       StringList `gorm:"column:options_json;type:jsonb;not null;default:'[]'" json:"options"`
	CorrectAnswer string     `gorm:"size:200;not null" json:"correct_answer,omitempty"`
	ExplanationID string     `gorm:"column:explanation_id;type:text;not null" json:"explanation_id"`
	SortOrder     int        `gorm:"not null;default:1;uniqueIndex:idx_question_topic_order,priority:2" json:"sort_order"`
	CreatedAt     time.Time  `json:"created_at"`
	UpdatedAt     time.Time  `json:"updated_at"`
}

// UserGrammarProgress melacak status belajar pengguna secara terpisah dari konten materi.
// Pointer `*time.Time` dipakai agar waktu yang belum terjadi (misal belum selesai) tersimpan sebagai SQL NULL (nil),
// bukan tanggal bawaan Go `0001-01-01`.
type UserGrammarProgress struct {
	ID            uint       `gorm:"primaryKey" json:"id"`
	TopicID       uint       `gorm:"not null;uniqueIndex" json:"topic_id"`
	Status        string     `gorm:"size:24;not null;default:'not_started';index" json:"status"`
	MasteryScore  int        `gorm:"not null;default:0" json:"mastery_score"`
	PersonalNotes string     `gorm:"type:text" json:"personal_notes,omitempty"`
	LastStudiedAt *time.Time `json:"last_studied_at,omitempty"`
	CompletedAt   *time.Time `json:"completed_at,omitempty"`
	CreatedAt     time.Time  `json:"created_at"`
	UpdatedAt     time.Time  `json:"updated_at"`
}

// TableName menentukan nama tabel eksplisit agar GORM tidak memakai bentuk jamak "user_grammar_progresses".
func (UserGrammarProgress) TableName() string {
	return "user_grammar_progress"
}
