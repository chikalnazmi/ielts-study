package main

import (
	"fmt"
	"log"
	"time"

	"english-rw-backend/config"
	"english-rw-backend/models"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// topicSeed menyatukan satu topik grammar beserta seluruh contoh, kesalahan umum, dan latihan.
type topicSeed struct {
	CategorySlug   string
	Topic          models.GrammarTopic
	Examples       []models.GrammarExample
	CommonMistakes []models.GrammarCommonMistake
	Questions      []models.GrammarPracticeQuestion
}

func main() {
	cfg := config.Load()
	if cfg.DatabaseDirectURL == "" {
		log.Fatal("[FATAL] DATABASE_URL_UNPOOLED maupun DATABASE_URL belum diatur")
	}

	db, err := config.ConnectDB(cfg.DatabaseDirectURL)
	if err != nil {
		log.Fatalf("[FATAL] Gagal terhubung ke PostgreSQL Neon: %v", err)
	}

	sqlDB, err := db.DB()
	if err == nil {
		defer sqlDB.Close()
	}

	categories := a1Categories()
	topics := append(a1TopicsPart1(), a1TopicsPart2()...)

	// Catatan Mentor (Database Transaction):
	// Seluruh proses seeder dibungkus dalam satu transaksi (`db.Transaction`).
	// Jika ada 1 saja topik atau soal yang gagal disimpan, semua perubahan otomatis dibatalkan (rollback)
	// sehingga database tidak pernah berada dalam kondisi "setengah jadi".
	err = db.Transaction(func(tx *gorm.DB) error {
		categoryIDBySlug := make(map[string]uint, len(categories))

		for _, cat := range categories {
			// Upsert berbasis `slug`: jika belum ada -> INSERT; jika sudah ada -> UPDATE kolom tertentu.
			if err := tx.Clauses(clause.OnConflict{
				Columns:   []clause.Column{{Name: "slug"}},
				DoUpdates: clause.AssignmentColumns([]string{"name", "description", "sort_order", "updated_at"}),
			}).Create(&cat).Error; err != nil {
				return fmt.Errorf("gagal upsert kategori %s: %w", cat.Slug, err)
			}

			var savedCat models.GrammarCategory
			if err := tx.Where("slug = ?", cat.Slug).First(&savedCat).Error; err != nil {
				return fmt.Errorf("gagal membaca ID kategori %s: %w", cat.Slug, err)
			}
			categoryIDBySlug[savedCat.Slug] = savedCat.ID
		}

		for _, item := range topics {
			catID, ok := categoryIDBySlug[item.CategorySlug]
			if !ok {
				return fmt.Errorf("kategori %q untuk topik %q tidak ditemukan", item.CategorySlug, item.Topic.Slug)
			}

			topic := item.Topic
			now := time.Now()
			// Pakai map[string]any agar nilai boolean `false` tidak tertimpa tag `default:true` milik GORM.
			topicValues := map[string]any{
				"category_id":            catID,
				"slug":                   topic.Slug,
				"title":                  topic.Title,
				"cefr_level":             topic.CEFRLevel,
				"cefr_is_estimated":      topic.CEFRIsEstimated,
				"source_type":            topic.SourceType,
				"source_book":            topic.SourceBook,
				"source_unit":            topic.SourceUnit,
				"source_pages":           topic.SourcePages,
				"secondary_source_book":  topic.SecondarySourceBook,
				"secondary_source_unit":  topic.SecondarySourceUnit,
				"secondary_source_pages": topic.SecondarySourcePages,
				"learning_order":         topic.LearningOrder,
				"simple_explanation":     topic.SimpleExplanation,
				"usage_function":         topic.UsageFunction,
				"core_pattern":           topic.CorePattern,
				"recognition_guide":      topic.RecognitionGuide,
				"confusable_comparison":  topic.ConfusableComparison,
				"ielts_reading_tip":      topic.IELTSReadingTip,
				"ielts_writing_tip":      topic.IELTSWritingTip,
				"is_published":           topic.IsPublished,
				"created_at":             now,
				"updated_at":             now,
			}

			if err := tx.Model(&models.GrammarTopic{}).Clauses(clause.OnConflict{
				Columns: []clause.Column{{Name: "slug"}},
				DoUpdates: clause.AssignmentColumns([]string{
					"category_id",
					"title",
					"cefr_level",
					"cefr_is_estimated",
					"source_type",
					"source_book",
					"source_unit",
					"source_pages",
					"secondary_source_book",
					"secondary_source_unit",
					"secondary_source_pages",
					"learning_order",
					"simple_explanation",
					"usage_function",
					"core_pattern",
					"recognition_guide",
					"confusable_comparison",
					"ielts_reading_tip",
					"ielts_writing_tip",
					"is_published",
					"updated_at",
				}),
			}).Create(topicValues).Error; err != nil {
				return fmt.Errorf("gagal upsert topik %s: %w", topic.Slug, err)
			}

			var savedTopic models.GrammarTopic
			if err := tx.Where("slug = ?", topic.Slug).First(&savedTopic).Error; err != nil {
				return fmt.Errorf("gagal mengambil ID topik %s: %w", topic.Slug, err)
			}

			// Upsert contoh kalimat berdasarkan composite unique key (topic_id, sort_order).
			// Catatan Mentor (Zero Value Go): Di struct Go, nilai `false` dianggap zero-value sehingga
			// GORM bisa menggantinya dengan tag `default:true`. Pakai map[string]any agar `false` tersimpan persis.
			for _, ex := range item.Examples {
				exValues := map[string]any{
					"topic_id":          savedTopic.ID,
					"is_correct":        ex.IsCorrect,
					"sentence_en":       ex.SentenceEN,
					"translation_id":    ex.TranslationID,
					"pattern_highlight": ex.PatternHighlight,
					"error_reason":      ex.ErrorReason,
					"sort_order":        ex.SortOrder,
					"created_at":        now,
					"updated_at":        now,
				}
				if err := tx.Model(&models.GrammarExample{}).Clauses(clause.OnConflict{
					Columns: []clause.Column{{Name: "topic_id"}, {Name: "sort_order"}},
					DoUpdates: clause.AssignmentColumns([]string{
						"is_correct",
						"sentence_en",
						"translation_id",
						"pattern_highlight",
						"error_reason",
						"updated_at",
					}),
				}).Create(exValues).Error; err != nil {
					return fmt.Errorf("gagal upsert contoh #%d untuk %s: %w", ex.SortOrder, topic.Slug, err)
				}
			}

			// Upsert common mistakes berdasarkan composite unique key (topic_id, sort_order).
			for _, mistake := range item.CommonMistakes {
				mistake.TopicID = savedTopic.ID
				if err := tx.Clauses(clause.OnConflict{
					Columns: []clause.Column{{Name: "topic_id"}, {Name: "sort_order"}},
					DoUpdates: clause.AssignmentColumns([]string{
						"title",
						"wrong_pattern",
						"right_pattern",
						"explanation_id",
						"updated_at",
					}),
				}).Create(&mistake).Error; err != nil {
					return fmt.Errorf("gagal upsert common mistake #%d untuk %s: %w", mistake.SortOrder, topic.Slug, err)
				}
			}

			// Upsert mini practice questions berdasarkan composite unique key (topic_id, sort_order).
			for _, q := range item.Questions {
				q.TopicID = savedTopic.ID
				if err := tx.Clauses(clause.OnConflict{
					Columns: []clause.Column{{Name: "topic_id"}, {Name: "sort_order"}},
					DoUpdates: clause.AssignmentColumns([]string{
						"question_type",
						"prompt",
						"options_json",
						"correct_answer",
						"explanation_id",
						"updated_at",
					}),
				}).Create(&q).Error; err != nil {
					return fmt.Errorf("gagal upsert latihan #%d untuk %s: %w", q.SortOrder, topic.Slug, err)
				}
			}
		}

		// PENTING: Tabel `user_grammar_progress` sengaja TIDAK disentuh sama sekali oleh seeder
		// agar riwayat belajar dan catatan pribadi user tetap aman saat seeder dijalankan ulang.
		return nil
	})
	if err != nil {
		log.Fatalf("[FATAL] Seeder gagal dan di-rollback: %v", err)
	}

	printSummary(db)
}

func printSummary(db *gorm.DB) {
	var catCount, topicCount, exCount, exCorrectCount, exIncorrectCount, mistakeCount, qCount, progressCount int64
	db.Model(&models.GrammarCategory{}).Count(&catCount)
	db.Model(&models.GrammarTopic{}).Count(&topicCount)
	db.Model(&models.GrammarExample{}).Count(&exCount)
	db.Model(&models.GrammarExample{}).Where("is_correct = ?", true).Count(&exCorrectCount)
	db.Model(&models.GrammarExample{}).Where("is_correct = ?", false).Count(&exIncorrectCount)
	db.Model(&models.GrammarCommonMistake{}).Count(&mistakeCount)
	db.Model(&models.GrammarPracticeQuestion{}).Count(&qCount)
	db.Model(&models.UserGrammarProgress{}).Count(&progressCount)

	log.Println("====================================================")
	log.Println("[DONE] Seeder Tahap 2B (8 Topik Grammar A1) Sukses")
	log.Printf("  grammar_categories         : %d", catCount)
	log.Printf("  grammar_topics             : %d", topicCount)
	log.Printf("  grammar_examples           : %d (%d benar, %d salah)", exCount, exCorrectCount, exIncorrectCount)
	log.Printf("  grammar_common_mistakes    : %d", mistakeCount)
	log.Printf("  grammar_practice_questions : %d", qCount)
	log.Printf("  user_grammar_progress      : %d (tidak tersentuh)", progressCount)
	log.Println("----------------------------------------------------")

	var seededTopics []models.GrammarTopic
	db.Order("learning_order ASC").Find(&seededTopics)
	for _, t := range seededTopics {
		var tEx, tMis, tQ int64
		db.Model(&models.GrammarExample{}).Where("topic_id = ?", t.ID).Count(&tEx)
		db.Model(&models.GrammarCommonMistake{}).Where("topic_id = ?", t.ID).Count(&tMis)
		db.Model(&models.GrammarPracticeQuestion{}).Where("topic_id = ?", t.ID).Count(&tQ)
		log.Printf("  #%d [%s] %s (%s) -> ex:%d, err:%d, quiz:%d",
			t.LearningOrder, t.CEFRLevel, t.Slug, t.SourceType, tEx, tMis, tQ)
	}
	log.Println("====================================================")
}
