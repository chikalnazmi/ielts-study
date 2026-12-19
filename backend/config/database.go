package config

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

// ConnectDB membuka koneksi GORM ke PostgreSQL Neon dan memverifikasinya dengan Ping.
// Pola multi-return (*gorm.DB, error) adalah cara idiomatis Golang untuk error handling:
// pemanggil wajib memeriksa `if err != nil` sebelum memakai pointer *gorm.DB.
func ConnectDB(dsn string) (*gorm.DB, error) {
	if strings.TrimSpace(dsn) == "" {
		return nil, errors.New("DATABASE_URL belum diatur")
	}

	// PreferSimpleProtocol: true menonaktifkan implicit prepared statement di pgx.
	// Ini penting untuk Neon pooler (PgBouncer transaction mode) agar tidak bentrok antar koneksi.
	dialector := postgres.New(postgres.Config{
		DSN:                  dsn,
		PreferSimpleProtocol: true,
	})

	db, err := gorm.Open(dialector, &gorm.Config{})
	if err != nil {
		return nil, fmt.Errorf("gagal membuka koneksi GORM: %w", err)
	}

	// Ambil *sql.DB di balik GORM untuk mengatur connection pool dan PingContext.
	sqlDB, err := db.DB()
	if err != nil {
		return nil, fmt.Errorf("gagal mengakses sql.DB dari GORM: %w", err)
	}

	sqlDB.SetMaxIdleConns(2)
	sqlDB.SetMaxOpenConns(10)
	sqlDB.SetConnMaxLifetime(30 * time.Minute)
	sqlDB.SetConnMaxIdleTime(5 * time.Minute)

	// Gunakan context dengan batas waktu 5 detik agar aplikasi tidak hang jika jaringan lambat.
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if err := sqlDB.PingContext(ctx); err != nil {
		return nil, fmt.Errorf("ping ke PostgreSQL Neon gagal: %w", err)
	}

	return db, nil
}
