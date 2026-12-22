package routes

import (
	"strings"
	"time"

	"english-rw-backend/config"
	"english-rw-backend/handlers"
	"english-rw-backend/middleware"
	"english-rw-backend/services"
	"english-rw-backend/services/ai"
	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// SetupRouter merangkai middleware CORS, autentikasi JWT multi-user, Dependency Injection,
// dan seluruh route API agar aplikasi siap dijalankan oleh main.go.
func SetupRouter(cfg *config.Config, db *gorm.DB) *gin.Engine {
	router := gin.Default()

	// Mendukung beberapa origin jika dipisahkan koma di FRONTEND_URL.
	allowedOrigins := parseOrigins(cfg.FrontendURL)

	// Middleware CORS mengizinkan browser di Next.js mengirim Authorization Bearer token & X-AI-Provider.
	router.Use(cors.New(cors.Config{
		AllowOrigins:     allowedOrigins,
		AllowMethods:     []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Accept", "Authorization", "X-App-Pin", "X-AI-Provider"},
		ExposeHeaders:    []string{"Content-Length"},
		AllowCredentials: true,
		MaxAge:           12 * time.Hour,
	}))

	// Dependency Injection berantai: DB/Config -> Service/Manager -> Handler
	healthService := services.NewHealthService(db)
	healthHandler := handlers.NewHealthHandler(healthService)

	aiManager := ai.NewManager(cfg)
	aiHandler := handlers.NewAIHandler(aiManager)

	authService := services.NewAuthService(db, cfg.JWTSecret)
	authHandler := handlers.NewAuthHandler(authService, cfg.AppAccessPin)

	dashboardService := services.NewDashboardService(db)
	dashboardHandler := handlers.NewDashboardHandler(dashboardService)

	grammarNoteService := services.NewGrammarNoteService(db, aiManager)
	grammarNoteHandler := handlers.NewGrammarNoteHandler(grammarNoteService)

	dailyQuizService := services.NewDailyQuizService(db, aiManager)
	dailyQuizHandler := handlers.NewDailyQuizHandler(dailyQuizService)

	errorInsightService := services.NewErrorInsightService(db, aiManager)
	errorInsightHandler := handlers.NewErrorInsightHandler(errorInsightService)

	vocabNoteService := services.NewVocabNoteService(db, aiManager)
	vocabNoteHandler := handlers.NewVocabNoteHandler(vocabNoteService)

	api := router.Group("/api")
	{
		// Endpoint Publik (tidak memerlukan login)
		api.GET("/health", healthHandler.GetHealth)
		api.GET("/ai/status", aiHandler.GetStatus)
		api.POST("/auth/verify-pin", authHandler.VerifyPin)
		api.POST("/auth/register", authHandler.Register)
		api.POST("/auth/login", authHandler.Login)

		// Endpoint Terproteksi Login (setiap user terisolasi berdasarkan user_id dari JWT)
		protected := api.Group("")
		protected.Use(middleware.JWTAuthMiddleware(authService))
		{
			protected.GET("/auth/me", authHandler.Me)
			protected.POST("/study/sync", handlers.SyncStudy(db))

			// Dashboard, Target Harian, & Catatan Progress Fleksibel
			protected.GET("/targets", dashboardHandler.GetTargets)
			protected.PUT("/targets", dashboardHandler.UpdateTargets)
			protected.GET("/dashboard/summary", dashboardHandler.GetSummary)
			protected.GET("/progress", dashboardHandler.ListProgress)
			protected.POST("/progress/append", dashboardHandler.AppendProgress)
			protected.DELETE("/progress/items/:itemId", dashboardHandler.DeleteProgressItem)

			// Grammar Notes Active Recall & Referensi Kurikulum A1
			protected.POST("/grammar-notes/check-rule", grammarNoteHandler.CheckRule)
			protected.POST("/grammar-notes/check-sentence", grammarNoteHandler.CheckSentence)
			protected.POST("/grammar-notes", grammarNoteHandler.CreateNote)
			protected.GET("/grammar-notes", grammarNoteHandler.ListNotes)
			protected.POST("/grammar-notes/:id/sentences", grammarNoteHandler.AddSentence)
			protected.DELETE("/grammar-notes/:id", grammarNoteHandler.DeleteNote)

			protected.GET("/grammar-ref/topics", grammarNoteHandler.ListReferenceTopics)
			protected.GET("/grammar-ref/topics/:slug", grammarNoteHandler.GetReferenceTopic)
			protected.GET("/grammar-ref/topics/:slug/daily-quiz", dailyQuizHandler.GetDailyQuiz)
			protected.POST("/grammar-ref/topics/:slug/daily-quiz/generate", dailyQuizHandler.GenerateDailyQuiz)
			protected.POST("/grammar-ref/daily-quiz/questions/:questionId/answer", dailyQuizHandler.AnswerQuestion)
			protected.POST("/grammar-ref/daily-quiz/questions/:questionId/save-to-error", dailyQuizHandler.SaveToError)

			// Error Insights — OCR In-Memory, Grafik Pola, & Refleksi
			protected.POST("/errors/analyze", errorInsightHandler.Analyze)
			protected.POST("/errors/check-sentence", errorInsightHandler.CheckSentence)
			protected.POST("/errors", errorInsightHandler.Create)
			protected.GET("/errors", errorInsightHandler.List)
			protected.POST("/errors/:id/sentences", errorInsightHandler.AddSentence)
			protected.PATCH("/errors/:id", errorInsightHandler.Update)
			protected.DELETE("/errors/:id", errorInsightHandler.Delete)

			// Vocab Notes — Active Recall Kosakata Estudyme
			protected.POST("/vocab-notes/check-meaning", vocabNoteHandler.CheckMeaning)
			protected.POST("/vocab-notes/check-sentence", vocabNoteHandler.CheckSentence)
			protected.POST("/vocab-notes", vocabNoteHandler.CreateNote)
			protected.GET("/vocab-notes", vocabNoteHandler.ListNotes)
			protected.POST("/vocab-notes/:id/sentences", vocabNoteHandler.AddSentence)
			protected.DELETE("/vocab-notes/:id", vocabNoteHandler.DeleteNote)

			// Endpoint Khusus Admin (misal akun chikalnazmi untuk kelola user)
			admin := protected.Group("/admin")
			admin.Use(middleware.AdminOnlyMiddleware())
			{
				admin.GET("/users", authHandler.AdminListUsers)
				admin.POST("/users", authHandler.AdminCreateUser)
				admin.PATCH("/users/:id", authHandler.AdminUpdateUser)
				admin.DELETE("/users/:id", authHandler.AdminDeleteUser)
			}
		}
	}

	return router
}

func parseOrigins(raw string) []string {
	parts := strings.Split(raw, ",")
	origins := make([]string, 0, len(parts))
	for _, part := range parts {
		if trimmed := strings.TrimSpace(part); trimmed != "" {
			origins = append(origins, trimmed)
		}
	}
	if len(origins) == 0 {
		return []string{"http://localhost:3000"}
	}
	return origins
}
