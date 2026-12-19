package config

import (
	"crypto/sha256"
	"encoding/hex"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/joho/godotenv"
)

// Config menyimpan seluruh konfigurasi aplikasi dari environment variable.
type Config struct {
	Port              string
	DatabaseURL       string
	DatabaseDirectURL string
	GeminiAPIKey      string
	OpenAIAPIKey      string
	GeminiModel       string
	OpenAIModel       string
	AITimeout         time.Duration
	FrontendURL       string
	AppAccessPin      string
	JWTSecret         string
}

// Load membaca file .env secara berurutan lalu mengembalikan pointer *Config.
// Pointer (*Config) dipakai agar kita membagikan 1 instance alamat memori yang sama
// tanpa menyalin ulang seluruh struct saat diteruskan ke layer routes/services.
func Load() *Config {
	// godotenv.Load tidak menimpa variabel yang sudah ter-load sebelumnya.
	// Jadi backend/.env diprioritaskan, lalu fallback ke ../.env.local (hasil `neon init`).
	envFiles := []string{".env", ".env.local", "../.env", "../.env.local"}
	for _, file := range envFiles {
		_ = godotenv.Load(file) // Error diabaikan sengaja karena tidak semua file wajib ada.
	}

	dbURL := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	// Neon menyediakan 2 jenis koneksi:
	// - Pooled (DATABASE_URL): lewat PgBouncer, cepat & hemat untuk API runtime.
	// - Direct/Unpooled (DATABASE_URL_UNPOOLED): jalur langsung, lebih aman untuk migrasi tabel (DDL).
	// Jika DATABASE_URL_UNPOOLED kosong, otomatis fallback ke DATABASE_URL.
	dbDirectURL := strings.TrimSpace(os.Getenv("DATABASE_URL_UNPOOLED"))
	if dbDirectURL == "" {
		dbDirectURL = dbURL
	}

	aiTimeout := 35 * time.Second
	if rawTimeout := strings.TrimSpace(os.Getenv("AI_TIMEOUT_SECONDS")); rawTimeout != "" {
		if secs, err := strconv.Atoi(rawTimeout); err == nil && secs > 0 {
			aiTimeout = time.Duration(secs) * time.Second
		}
	}

	jwtSecret := strings.TrimSpace(os.Getenv("JWT_SECRET"))
	if jwtSecret == "" {
		// Fallback deterministik berbasis rahasia backend agar user tidak ter-logout
		// setiap kali container Render Free Tier bangun dari cold-start.
		seed := dbURL + "|english-journal-hub-jwt-v1"
		sum := sha256.Sum256([]byte(seed))
		jwtSecret = hex.EncodeToString(sum[:])
	}

	return &Config{
		Port:              getEnv("PORT", "8080"),
		DatabaseURL:       dbURL,
		DatabaseDirectURL: dbDirectURL,
		GeminiAPIKey:      strings.TrimSpace(os.Getenv("GEMINI_API_KEY")),
		OpenAIAPIKey:      strings.TrimSpace(os.Getenv("OPENAI_API_KEY")),
		GeminiModel:       getEnv("GEMINI_MODEL", "gemini-3.5-flash-lite"),
		OpenAIModel:       getEnv("OPENAI_MODEL", "gpt-4o-mini"),
		AITimeout:         aiTimeout,
		FrontendURL:       getEnv("FRONTEND_URL", "http://localhost:3000"),
		AppAccessPin:      strings.TrimSpace(os.Getenv("APP_ACCESS_PIN")),
		JWTSecret:         jwtSecret,
	}
}

// getEnv mengambil nilai env variable atau mengembalikan nilai default jika kosong.
func getEnv(key, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	return fallback
}
