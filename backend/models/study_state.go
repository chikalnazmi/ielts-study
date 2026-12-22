package models

// StudyState stores only session checkpoints and review dates. Journals stay in daily_progress_logs.
type StudyState struct {
	UserID  uint   `gorm:"primaryKey;autoIncrement:false"`
	Payload string `gorm:"type:jsonb;not null"`
}
