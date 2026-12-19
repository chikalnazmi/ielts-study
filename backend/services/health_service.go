package services

import (
	"context"
	"time"

	"english-rw-backend/models"
	"gorm.io/gorm"
)

// HealthService menangani logika pengecekan kesehatan server dan database.
// Pemisahan layer Service membuat logika bisnis terpisah dari detail HTTP Gin di Handler.
type HealthService struct {
	db *gorm.DB // Pointer ke instance GORM; nil berarti koneksi awal belum berhasil.
}

// NewHealthService adalah constructor berbasis Dependency Injection untuk HealthService.
func NewHealthService(db *gorm.DB) *HealthService {
	return &HealthService{db: db}
}

// CheckHealth melakukan ping ke PostgreSQL Neon dan mengembalikan ringkasan status.
func (s *HealthService) CheckHealth(ctx context.Context) models.HealthResponse {
	now := time.Now().UTC().Format(time.RFC3339)

	if s.db == nil {
		return models.HealthResponse{
			Status:    "degraded",
			Service:   "english-rw-backend",
			Timestamp: now,
			Database: models.DatabaseHealth{
				Status: "disconnected",
				Error:  "koneksi database belum terinisialisasi",
			},
		}
	}

	sqlDB, err := s.db.DB()
	if err != nil {
		return models.HealthResponse{
			Status:    "degraded",
			Service:   "english-rw-backend",
			Timestamp: now,
			Database: models.DatabaseHealth{
				Status: "disconnected",
				Error:  err.Error(),
			},
		}
	}

	pingCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	start := time.Now()
	if err := sqlDB.PingContext(pingCtx); err != nil {
		return models.HealthResponse{
			Status:    "degraded",
			Service:   "english-rw-backend",
			Timestamp: now,
			Database: models.DatabaseHealth{
				Status: "disconnected",
				Error:  err.Error(),
			},
		}
	}

	latency := time.Since(start).Milliseconds()
	return models.HealthResponse{
		Status:    "ok",
		Service:   "english-rw-backend",
		Timestamp: now,
		Database: models.DatabaseHealth{
			Status:    "connected",
			LatencyMs: latency,
		},
	}
}
