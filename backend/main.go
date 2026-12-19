package main

import (
	"log"

	"english-rw-backend/config"
	"english-rw-backend/routes"
	"english-rw-backend/services"
)

func main() {
	// 1. Muat konfigurasi environment (.env / ../.env.local).
	cfg := config.Load()

	// 2. Hubungkan GORM ke PostgreSQL Neon.
	// Jika koneksi gagal saat startup, server tetap hidup agar /api/health
	// bisa melaporkan status "disconnected" dengan rapi (tanpa mencetak DSN rahasia).
	db, err := config.ConnectDB(cfg.DatabaseURL)
	if err != nil {
		log.Printf("[WARN] Koneksi PostgreSQL Neon belum aktif: %v", err)
	} else {
		log.Println("[INFO] Terhubung ke PostgreSQL Neon")
		// Pastikan tabel users & akun admin default chikalnazmi siap saat server menyala.
		if admin, seedErr := services.EnsureDefaultAdmin(db); seedErr != nil {
			log.Printf("[WARN] Gagal memastikan akun admin default: %v", seedErr)
		} else {
			log.Printf("[INFO] Akun admin siap: @%s (id=%d)", admin.Username, admin.ID)
		}
	}

	// 3. Siapkan router Gin beserta middleware CORS, JWT auth, dan endpoint.
	router := routes.SetupRouter(cfg, db)

	// 4. Jalankan HTTP server pada port konfigurasi.
	log.Printf("[INFO] Server Golang berjalan di http://localhost:%s", cfg.Port)
	if err := router.Run(":" + cfg.Port); err != nil {
		log.Fatalf("[FATAL] Gagal menjalankan server: %v", err)
	}
}
