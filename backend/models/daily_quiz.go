package models

import "time"

// Catatan Mentor (Pointer *int dan *bool untuk Nilai Nullable di GORM):
// Pada Go, tipe `int` biasa memiliki nilai bawaan (zero value) `0`, dan `bool` memiliki nilai bawaan `false`.
// Padahal pada soal pilihan ganda berindeks `0..3`, angka `0` artinya "memilih opsi A", BUKAN "belum menjawab"!
// Karena itu, `UserSelectedIndex` memakai pointer `*int` dan `IsCorrect` memakai pointer `*bool`:
// - Saat soal belum dijawab -> nilainya `nil` (tersimpan sebagai `NULL` di PostgreSQL, `null` di JSON).
// - Saat user memilih opsi A -> nilainya menunjuk ke angka `0` (`0` di PostgreSQL & JSON).

// GrammarDailyQuizSession menyimpan 1 sesi/ronde kuis harian berisi 10 soal AI per user, topik, dan tanggal.
type GrammarDailyQuizSession struct {
	ID      uint         `gorm:"primaryKey" json:"id"`
	UserID  uint         `gorm:"not null;index:idx_daily_quiz_user_topic_date,priority:1;index" json:"user_id"`
	TopicID uint         `gorm:"not null;index:idx_daily_quiz_user_topic_date,priority:2;index" json:"topic_id"`
	Topic   GrammarTopic `gorm:"foreignKey:TopicID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;" json:"-"`

	QuizDate       string `gorm:"size:10;not null;index:idx_daily_quiz_user_topic_date,priority:3;index" json:"quiz_date"`
	RoundNumber    int    `gorm:"not null;default:1" json:"round_number"`
	AIProvider     string `gorm:"column:ai_provider;size:30" json:"ai_provider"`
	Score          int    `gorm:"not null;default:0" json:"score"`
	TotalQuestions int    `gorm:"not null;default:10" json:"total_questions"`
	IsCompleted    bool   `gorm:"not null;default:false" json:"is_completed"`

	// Sengaja tanpa `,omitempty` agar JSON selalu mengirim array `[]` (bukan undefined) di frontend.
	Questions []GrammarDailyQuizQuestion `gorm:"foreignKey:SessionID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;" json:"questions"`
	CreatedAt time.Time                  `json:"created_at"`
	UpdatedAt time.Time                  `json:"updated_at"`
}

// GrammarDailyQuizQuestion menyimpan rincian tiap butir soal (1..10), jawaban user, serta status integrasi Error Insights.
type GrammarDailyQuizQuestion struct {
	ID                  uint       `gorm:"primaryKey" json:"id"`
	SessionID           uint       `gorm:"not null;index" json:"session_id"`
	SortOrder           int        `gorm:"not null;default:1" json:"sort_order"`
	QuestionType        string     `gorm:"size:30;not null;default:'fill_blank'" json:"question_type"`
	PromptText          string     `gorm:"type:text;not null" json:"prompt_text"`
	OptionsJSON         StringList `gorm:"column:options_json;type:jsonb;not null;default:'[]'" json:"options_json"`
	CorrectIndex        int        `gorm:"not null" json:"correct_index"`
	ExplanationID       string     `gorm:"column:explanation_id;type:text;not null" json:"explanation_id"`
	UserSelectedIndex   *int       `json:"user_selected_index"`
	IsCorrect           *bool      `json:"is_correct"`
	SavedToErrorInsight bool       `gorm:"not null;default:false" json:"saved_to_error_insight"`
	CreatedAt           time.Time  `json:"created_at"`
	UpdatedAt           time.Time  `json:"updated_at"`
}
