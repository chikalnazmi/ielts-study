package main

import (
	"log"

	"english-rw-backend/config"
	"english-rw-backend/models"
	"english-rw-backend/services"
)

// Catatan Mentor:
// Entrypoint migrasi dipisahkan ke `cmd/migrate/main.go` memakai koneksi direct Neon (`DATABASE_URL_UNPOOLED`).
// Untuk upgrade multi-user, kita terlebih dahulu memastikan tabel `users` dan akun admin `chikalnazmi` tersedia,
// lalu melakukan backfill `user_id` pada data lama ke akun `chikalnazmi` sebelum menerapkan constraint NOT NULL
// dan composite unique index `(user_id, log_date)`.

func main() {
	cfg := config.Load()

	if cfg.DatabaseDirectURL == "" {
		log.Fatal("[FATAL] DATABASE_URL_UNPOOLED maupun DATABASE_URL belum diatur")
	}

	if cfg.DatabaseDirectURL != cfg.DatabaseURL {
		log.Println("[INFO] Menggunakan DATABASE_URL_UNPOOLED (direct connection) untuk migrasi")
	} else {
		log.Println("[INFO] DATABASE_URL_UNPOOLED tidak diset, menggunakan DATABASE_URL")
	}

	db, err := config.ConnectDB(cfg.DatabaseDirectURL)
	if err != nil {
		log.Fatalf("[FATAL] Gagal terhubung ke PostgreSQL Neon: %v", err)
	}

	sqlDB, err := db.DB()
	if err == nil {
		defer sqlDB.Close()
	}

	log.Println("[INFO] Memastikan tabel users dan akun admin default @chikalnazmi...")
	adminUser, err := services.EnsureDefaultAdmin(db)
	if err != nil {
		log.Fatalf("[FATAL] Gagal menyiapkan admin default: %v", err)
	}
	log.Printf("[OK] Admin default aktif: @%s (id=%d, role=%s)", adminUser.Username, adminUser.ID, adminUser.Role)

	log.Println("[INFO] Menyiapkan backfill user_id pada data belajar yang sudah ada...")
	if err := services.BackfillExistingDataToUser(db, adminUser.ID); err != nil {
		log.Fatalf("[FATAL] Backfill user_id gagal: %v", err)
	}

	log.Println("[INFO] Menjalankan AutoMigrate untuk seluruh 19 tabel...")

	modelsToMigrate := []any{
		&models.User{},
		&models.StudyState{},
		&models.GrammarCategory{},
		&models.GrammarTopic{},
		&models.GrammarExample{},
		&models.GrammarCommonMistake{},
		&models.GrammarPracticeQuestion{},
		&models.UserGrammarProgress{},
		&models.GrammarDailyQuizSession{},
		&models.GrammarDailyQuizQuestion{},
		&models.DailyTarget{},
		&models.DailyProgressLog{},
		&models.DailyProgressItem{},
		&models.GrammarNote{},
		&models.GrammarNoteSentence{},
		&models.ErrorInsight{},
		&models.ErrorInsightSentence{},
		&models.VocabNote{},
		&models.VocabNoteSentence{},
	}

	if err := db.AutoMigrate(modelsToMigrate...); err != nil {
		log.Fatalf("[FATAL] AutoMigrate gagal: %v", err)
	}

	tableNames := []string{
		"users",
		"study_states",
		"grammar_categories",
		"grammar_topics",
		"grammar_examples",
		"grammar_common_mistakes",
		"grammar_practice_questions",
		"user_grammar_progress",
		"grammar_daily_quiz_sessions",
		"grammar_daily_quiz_questions",
		"daily_targets",
		"daily_progress_logs",
		"daily_progress_items",
		"grammar_notes",
		"grammar_note_sentences",
		"error_insights",
		"error_insight_sentences",
		"vocab_notes",
		"vocab_note_sentences",
	}

	for i, model := range modelsToMigrate {
		if !db.Migrator().HasTable(model) {
			log.Fatalf("[FATAL] Tabel %s tidak ditemukan setelah AutoMigrate", tableNames[i])
		}
		log.Printf("[OK] Tabel terverifikasi: %s", tableNames[i])
	}

	log.Println("[DONE] Migrasi selesai dengan sukses (19 tabel aktif & terisolasi per user).")
}
