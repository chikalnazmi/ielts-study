package services

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"

	"english-rw-backend/models"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

// Catatan Mentor (Bcrypt Hashing + Signed JWT HS256 Standar Library):
// 1. Password TIDAK PERNAH disimpan mentah (plain text). `bcrypt.GenerateFromPassword` menambahkan
//    random salt otomatis sehingga dua user dengan password sama tetap punya hash berbeda.
// 2. Untuk sesi login lintas domain (misal Vercel -> Render) yang tahan di Safari iPhone maupun Chrome HP,
//    kita membuat token JWT (`header.payload.signature`) bertanda tangan HMAC-SHA256 (`HS256`) memakai
//    standard library Go, lalu memverifikasi `TokenVersion` user di DB agar reset password langsung mencabut sesi lama.

var (
	ErrUnauthorized = errors.New("username atau password salah")
	ErrConflict     = errors.New("username sudah terdaftar")
	ErrForbidden    = errors.New("akses khusus admin")
)

var validUsernameRegex = regexp.MustCompile(`^[a-z0-9_.-]{3,40}$`)

const (
	DefaultAdminUsername = "chikalnazmi"
	DefaultAdminPassword = "123456"
	DefaultAdminName     = "Chikal Nazmi"
	tokenTTL             = 30 * 24 * time.Hour
)

// RegisterInput menampung data pendaftaran user baru yang simpel (nama, username, password).
type RegisterInput struct {
	Name     string `json:"name"`
	Username string `json:"username"`
	Password string `json:"password"`
}

// LoginInput menampung kredensial login.
type LoginInput struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

// AuthSessionResponse dikembalikan saat login atau daftar berhasil.
type AuthSessionResponse struct {
	Token string      `json:"token"`
	User  models.User `json:"user"`
}

// AdminCreateUserInput menampung pembuatan user baru langsung dari panel Admin.
type AdminCreateUserInput struct {
	Name     string `json:"name"`
	Username string `json:"username"`
	Password string `json:"password"`
	Role     string `json:"role"`
}

// AdminUpdateUserInput menampung pembaruan nama, role, atau reset password oleh Admin.
type AdminUpdateUserInput struct {
	Name     *string `json:"name"`
	Role     *string `json:"role"`
	Password *string `json:"password"`
}

// UserWithStats menampilkan profil user beserta ringkasan jumlah aktivitas belajarnya di panel Admin.
type UserWithStats struct {
	ID            uint      `json:"id"`
	Name          string    `json:"name"`
	Username      string    `json:"username"`
	Role          string    `json:"role"`
	ProgressDays  int64     `json:"progress_days"`
	GrammarNotes  int64     `json:"grammar_notes"`
	ErrorInsights int64     `json:"error_insights"`
	VocabNotes    int64     `json:"vocab_notes"`
	CreatedAt     time.Time `json:"created_at"`
}

type jwtClaims struct {
	Sub      uint   `json:"sub"`
	Username string `json:"username"`
	Role     string `json:"role"`
	Ver      int    `json:"ver"`
	Exp      int64  `json:"exp"`
}

// AuthService mengelola registrasi, login, token JWT HS256, seeding admin, serta manajemen user.
type AuthService struct {
	db        *gorm.DB
	jwtSecret []byte
}

// NewAuthService membuat instance AuthService.
func NewAuthService(db *gorm.DB, jwtSecret string) *AuthService {
	secret := strings.TrimSpace(jwtSecret)
	if secret == "" {
		secret = "english-journal-hub-local-dev-secret"
	}
	return &AuthService{
		db:        db,
		jwtSecret: []byte(secret),
	}
}

// EnsureDefaultAdmin memastikan tabel `users` dan akun admin `chikalnazmi` (pass: `123456`) tersedia secara idempotent.
func EnsureDefaultAdmin(db *gorm.DB) (*models.User, error) {
	if db == nil {
		return nil, errors.New("koneksi database belum tersedia")
	}

	if err := db.AutoMigrate(&models.User{}); err != nil {
		return nil, fmt.Errorf("gagal migrasi tabel users: %w", err)
	}

	var existing models.User
	err := db.Where("LOWER(username) = ?", DefaultAdminUsername).First(&existing).Error
	if err == nil {
		if existing.Role != "admin" {
			_ = db.Model(&existing).Update("role", "admin").Error
			existing.Role = "admin"
		}
		return &existing, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, fmt.Errorf("gagal mengecek akun admin default: %w", err)
	}

	hashed, err := bcrypt.GenerateFromPassword([]byte(DefaultAdminPassword), bcrypt.DefaultCost)
	if err != nil {
		return nil, fmt.Errorf("gagal mengenkripsi password admin default: %w", err)
	}

	admin := models.User{
		Name:         DefaultAdminName,
		Username:     DefaultAdminUsername,
		PasswordHash: string(hashed),
		Role:         "admin",
		TokenVersion: 1,
	}
	if err := db.Create(&admin).Error; err != nil {
		return nil, fmt.Errorf("gagal membuat akun admin default: %w", err)
	}
	return &admin, nil
}

// BackfillExistingDataToUser menyiapkan kolom user_id pada data lama dan mengaitkannya ke pemilik awal (admin chikalnazmi)
// sebelum constraint NOT NULL / composite index diterapkan oleh AutoMigrate.
func BackfillExistingDataToUser(db *gorm.DB, defaultUserID uint) error {
	if db == nil || defaultUserID == 0 {
		return nil
	}

	tables := []string{
		"daily_targets",
		"daily_progress_logs",
		"grammar_notes",
		"error_insights",
		"vocab_notes",
	}

	for _, tbl := range tables {
		if !db.Migrator().HasTable(tbl) {
			continue
		}
		// Tambahkan kolom user_id nullable sementara jika tabel sudah ada dari versi single-user sebelumnya.
		if err := db.Exec(fmt.Sprintf(`ALTER TABLE %s ADD COLUMN IF NOT EXISTS user_id bigint`, tbl)).Error; err != nil {
			return fmt.Errorf("gagal menyiapkan kolom user_id pada %s: %w", tbl, err)
		}
		if err := db.Exec(fmt.Sprintf(`UPDATE %s SET user_id = ? WHERE user_id IS NULL OR user_id = 0`, tbl), defaultUserID).Error; err != nil {
			return fmt.Errorf("gagal backfill user_id pada %s: %w", tbl, err)
		}
	}

	// Hapus index unik lama single-column `log_date` pada daily_progress_logs agar bisa diganti composite `(user_id, log_date)`.
	if db.Migrator().HasTable("daily_progress_logs") {
		_ = db.Exec(`DROP INDEX IF EXISTS idx_daily_progress_logs_log_date`).Error
		_ = db.Exec(`ALTER TABLE daily_progress_logs DROP CONSTRAINT IF EXISTS uni_daily_progress_logs_log_date`).Error
	}

	return nil
}

// Register mendaftarkan user baru (role "user") lalu langsung mengembalikan sesi token aktif.
func (s *AuthService) Register(ctx context.Context, input RegisterInput) (*AuthSessionResponse, error) {
	if s.db == nil {
		return nil, errors.New("koneksi database belum tersedia")
	}

	name, username, password, err := validateUserCredentials(input.Name, input.Username, input.Password)
	if err != nil {
		return nil, err
	}

	var count int64
	if err := s.db.WithContext(ctx).
		Model(&models.User{}).
		Where("LOWER(username) = ?", username).
		Count(&count).Error; err != nil {
		return nil, fmt.Errorf("gagal memeriksa ketersediaan username: %w", err)
	}
	if count > 0 {
		return nil, fmt.Errorf("%w: username %q sudah dipakai, pilih username lain", ErrConflict, username)
	}

	hashed, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return nil, fmt.Errorf("gagal mengamankan password: %w", err)
	}

	user := models.User{
		Name:         name,
		Username:     username,
		PasswordHash: string(hashed),
		Role:         "user",
		TokenVersion: 1,
	}
	if err := s.db.WithContext(ctx).Create(&user).Error; err != nil {
		return nil, fmt.Errorf("gagal membuat akun baru: %w", err)
	}

	token, err := s.SignToken(&user)
	if err != nil {
		return nil, err
	}

	return &AuthSessionResponse{
		Token: token,
		User:  user,
	}, nil
}

// Login memverifikasi username & password menggunakan bcrypt lalu menerbitkan token sesi.
func (s *AuthService) Login(ctx context.Context, input LoginInput) (*AuthSessionResponse, error) {
	if s.db == nil {
		return nil, errors.New("koneksi database belum tersedia")
	}

	username := strings.ToLower(strings.TrimSpace(input.Username))
	password := input.Password
	if username == "" || strings.TrimSpace(password) == "" {
		return nil, fmt.Errorf("%w: username dan password wajib diisi", ErrInvalidInput)
	}

	var user models.User
	err := s.db.WithContext(ctx).Where("LOWER(username) = ?", username).First(&user).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrUnauthorized
		}
		return nil, fmt.Errorf("gagal mencari akun user: %w", err)
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(password)); err != nil {
		return nil, ErrUnauthorized
	}

	token, err := s.SignToken(&user)
	if err != nil {
		return nil, err
	}

	return &AuthSessionResponse{
		Token: token,
		User:  user,
	}, nil
}

// VerifyToken memvalidasi tanda tangan HMAC-SHA256, masa berlaku token, serta kecocokan akun di database.
func (s *AuthService) VerifyToken(ctx context.Context, rawToken string) (*models.User, error) {
	claims, err := s.ParseTokenClaims(rawToken)
	if err != nil {
		return nil, err
	}
	if s.db == nil {
		return nil, errors.New("koneksi database belum tersedia")
	}

	var user models.User
	if err := s.db.WithContext(ctx).First(&user, claims.Sub).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrUnauthorized
		}
		return nil, fmt.Errorf("gagal memuat sesi user: %w", err)
	}

	if user.TokenVersion != claims.Ver {
		return nil, ErrUnauthorized
	}
	return &user, nil
}

// SignToken menerbitkan string JWT HS256 tanpa library eksternal.
func (s *AuthService) SignToken(user *models.User) (string, error) {
	if user == nil || user.ID == 0 {
		return "", errors.New("data user tidak valid untuk pembuatan token")
	}

	headerJSON := `{"alg":"HS256","typ":"JWT"}`
	claims := jwtClaims{
		Sub:      user.ID,
		Username: user.Username,
		Role:     user.Role,
		Ver:      user.TokenVersion,
		Exp:      time.Now().Add(tokenTTL).Unix(),
	}
	claimsBytes, err := json.Marshal(claims)
	if err != nil {
		return "", fmt.Errorf("gagal menyusun payload token: %w", err)
	}

	headerSeg := base64.RawURLEncoding.EncodeToString([]byte(headerJSON))
	claimsSeg := base64.RawURLEncoding.EncodeToString(claimsBytes)
	signingInput := headerSeg + "." + claimsSeg

	mac := hmac.New(sha256.New, s.jwtSecret)
	_, _ = mac.Write([]byte(signingInput))
	sigSeg := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))

	return signingInput + "." + sigSeg, nil
}

// ParseTokenClaims memverifikasi tanda tangan HS256 & waktu kedaluwarsa secara in-memory.
func (s *AuthService) ParseTokenClaims(rawToken string) (*jwtClaims, error) {
	trimmed := strings.TrimSpace(rawToken)
	parts := strings.Split(trimmed, ".")
	if len(parts) != 3 {
		return nil, ErrUnauthorized
	}

	signingInput := parts[0] + "." + parts[1]
	providedSig, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil {
		return nil, ErrUnauthorized
	}

	mac := hmac.New(sha256.New, s.jwtSecret)
	_, _ = mac.Write([]byte(signingInput))
	expectedSig := mac.Sum(nil)

	if !hmac.Equal(providedSig, expectedSig) {
		return nil, ErrUnauthorized
	}

	claimsBytes, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return nil, ErrUnauthorized
	}

	var claims jwtClaims
	if err := json.Unmarshal(claimsBytes, &claims); err != nil {
		return nil, ErrUnauthorized
	}

	if claims.Sub == 0 || time.Now().Unix() > claims.Exp {
		return nil, ErrUnauthorized
	}
	return &claims, nil
}

// ListUsersWithStats mengambil seluruh user beserta ringkasan aktivitasnya untuk halaman Admin.
func (s *AuthService) ListUsersWithStats(ctx context.Context) ([]UserWithStats, error) {
	if s.db == nil {
		return nil, errors.New("koneksi database belum tersedia")
	}

	var users []models.User
	if err := s.db.WithContext(ctx).Order("id ASC").Find(&users).Error; err != nil {
		return nil, fmt.Errorf("gagal mengambil daftar user: %w", err)
	}

	progressCounts := s.countByUser(ctx, &models.DailyProgressLog{})
	grammarCounts := s.countByUser(ctx, &models.GrammarNote{})
	errorCounts := s.countByUser(ctx, &models.ErrorInsight{})
	vocabCounts := s.countByUser(ctx, &models.VocabNote{})

	out := make([]UserWithStats, 0, len(users))
	for _, u := range users {
		out = append(out, UserWithStats{
			ID:            u.ID,
			Name:          u.Name,
			Username:      u.Username,
			Role:          u.Role,
			ProgressDays:  progressCounts[u.ID],
			GrammarNotes:  grammarCounts[u.ID],
			ErrorInsights: errorCounts[u.ID],
			VocabNotes:    vocabCounts[u.ID],
			CreatedAt:     u.CreatedAt,
		})
	}
	return out, nil
}

func (s *AuthService) countByUser(ctx context.Context, model any) map[uint]int64 {
	type row struct {
		UserID uint
		Total  int64
	}
	var rows []row
	_ = s.db.WithContext(ctx).
		Model(model).
		Select("user_id, COUNT(*) AS total").
		Group("user_id").
		Scan(&rows).Error

	res := make(map[uint]int64, len(rows))
	for _, r := range rows {
		res[r.UserID] = r.Total
	}
	return res
}

// AdminCreateUser memungkinkan admin menambahkan akun teman secara langsung.
func (s *AuthService) AdminCreateUser(ctx context.Context, input AdminCreateUserInput) (*models.User, error) {
	if s.db == nil {
		return nil, errors.New("koneksi database belum tersedia")
	}

	name, username, password, err := validateUserCredentials(input.Name, input.Username, input.Password)
	if err != nil {
		return nil, err
	}

	role := strings.ToLower(strings.TrimSpace(input.Role))
	if role == "" {
		role = "user"
	}
	if role != "user" && role != "admin" {
		return nil, fmt.Errorf("%w: role harus 'user' atau 'admin'", ErrInvalidInput)
	}

	var count int64
	if err := s.db.WithContext(ctx).
		Model(&models.User{}).
		Where("LOWER(username) = ?", username).
		Count(&count).Error; err != nil {
		return nil, fmt.Errorf("gagal memeriksa username: %w", err)
	}
	if count > 0 {
		return nil, fmt.Errorf("%w: username %q sudah dipakai", ErrConflict, username)
	}

	hashed, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return nil, fmt.Errorf("gagal mengamankan password: %w", err)
	}

	user := models.User{
		Name:         name,
		Username:     username,
		PasswordHash: string(hashed),
		Role:         role,
		TokenVersion: 1,
	}
	if err := s.db.WithContext(ctx).Create(&user).Error; err != nil {
		return nil, fmt.Errorf("gagal membuat user baru: %w", err)
	}
	return &user, nil
}

// AdminUpdateUser memungkinkan admin mengubah nama, role, atau mereset password user.
func (s *AuthService) AdminUpdateUser(ctx context.Context, actorID, targetID uint, input AdminUpdateUserInput) (*models.User, error) {
	if s.db == nil {
		return nil, errors.New("koneksi database belum tersedia")
	}
	if targetID == 0 {
		return nil, fmt.Errorf("%w: ID user tidak valid", ErrInvalidInput)
	}

	var user models.User
	if err := s.db.WithContext(ctx).First(&user, targetID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, fmt.Errorf("%w: user tidak ditemukan", ErrNotFound)
		}
		return nil, fmt.Errorf("gagal mencari user: %w", err)
	}

	updates := map[string]any{}

	if input.Name != nil {
		trimmedName := strings.TrimSpace(*input.Name)
		if trimmedName == "" || len(trimmedName) > 120 {
			return nil, fmt.Errorf("%w: nama harus diisi (maks 120 karakter)", ErrInvalidInput)
		}
		updates["name"] = trimmedName
	}

	if input.Role != nil {
		role := strings.ToLower(strings.TrimSpace(*input.Role))
		if role != "user" && role != "admin" {
			return nil, fmt.Errorf("%w: role harus 'user' atau 'admin'", ErrInvalidInput)
		}
		if actorID == targetID && role != "admin" {
			return nil, fmt.Errorf("%w: tidak dapat mencabut akses admin dari akunmu sendiri", ErrInvalidInput)
		}
		updates["role"] = role
	}

	if input.Password != nil && strings.TrimSpace(*input.Password) != "" {
		rawPass := *input.Password
		if len(rawPass) < 4 {
			return nil, fmt.Errorf("%w: password minimal 4 karakter", ErrInvalidInput)
		}
		hashed, err := bcrypt.GenerateFromPassword([]byte(rawPass), bcrypt.DefaultCost)
		if err != nil {
			return nil, fmt.Errorf("gagal mengenkripsi password baru: %w", err)
		}
		updates["password_hash"] = string(hashed)
		updates["token_version"] = user.TokenVersion + 1
	}

	if len(updates) > 0 {
		updates["updated_at"] = time.Now()
		if err := s.db.WithContext(ctx).Model(&models.User{}).Where("id = ?", targetID).Updates(updates).Error; err != nil {
			return nil, fmt.Errorf("gagal memperbarui user: %w", err)
		}
		if err := s.db.WithContext(ctx).First(&user, targetID).Error; err != nil {
			return nil, fmt.Errorf("gagal memuat ulang data user: %w", err)
		}
	}

	return &user, nil
}

// AdminDeleteUser menghapus akun user beserta seluruh catatan belajar miliknya secara terisolasi.
func (s *AuthService) AdminDeleteUser(ctx context.Context, actorID, targetID uint) error {
	if s.db == nil {
		return errors.New("koneksi database belum tersedia")
	}
	if targetID == 0 {
		return fmt.Errorf("%w: ID user tidak valid", ErrInvalidInput)
	}
	if actorID == targetID {
		return fmt.Errorf("%w: kamu tidak bisa menghapus akun admin yang sedang kamu gunakan", ErrInvalidInput)
	}

	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var target models.User
		if err := tx.First(&target, targetID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return fmt.Errorf("%w: user tidak ditemukan", ErrNotFound)
			}
			return fmt.Errorf("gagal memeriksa user: %w", err)
		}

		// Hapus item/kalimat anak terlebih dahulu lalu tabel induk catatan milik user tersebut
		if err := tx.Exec(`DELETE FROM daily_progress_items WHERE progress_log_id IN (SELECT id FROM daily_progress_logs WHERE user_id = ?)`, targetID).Error; err != nil {
			return err
		}
		if err := tx.Where("user_id = ?", targetID).Delete(&models.DailyProgressLog{}).Error; err != nil {
			return err
		}

		if err := tx.Exec(`DELETE FROM grammar_note_sentences WHERE grammar_note_id IN (SELECT id FROM grammar_notes WHERE user_id = ?)`, targetID).Error; err != nil {
			return err
		}
		if err := tx.Where("user_id = ?", targetID).Delete(&models.GrammarNote{}).Error; err != nil {
			return err
		}

		if err := tx.Exec(`DELETE FROM error_insight_sentences WHERE error_insight_id IN (SELECT id FROM error_insights WHERE user_id = ?)`, targetID).Error; err != nil {
			return err
		}
		if err := tx.Where("user_id = ?", targetID).Delete(&models.ErrorInsight{}).Error; err != nil {
			return err
		}

		if err := tx.Exec(`DELETE FROM vocab_note_sentences WHERE vocab_note_id IN (SELECT id FROM vocab_notes WHERE user_id = ?)`, targetID).Error; err != nil {
			return err
		}
		if err := tx.Where("user_id = ?", targetID).Delete(&models.VocabNote{}).Error; err != nil {
			return err
		}

		if err := tx.Exec(`DELETE FROM grammar_daily_quiz_questions WHERE session_id IN (SELECT id FROM grammar_daily_quiz_sessions WHERE user_id = ?)`, targetID).Error; err != nil {
			return err
		}
		if err := tx.Where("user_id = ?", targetID).Delete(&models.GrammarDailyQuizSession{}).Error; err != nil {
			return err
		}

		if err := tx.Where("user_id = ?", targetID).Delete(&models.DailyTarget{}).Error; err != nil {
			return err
		}

		return tx.Delete(&models.User{}, targetID).Error
	})
}

func validateUserCredentials(rawName, rawUsername, rawPassword string) (string, string, string, error) {
	name := strings.TrimSpace(rawName)
	username := strings.ToLower(strings.TrimSpace(rawUsername))
	password := rawPassword

	if name == "" || len(name) > 120 {
		return "", "", "", fmt.Errorf("%w: nama panggilan wajib diisi (maks 120 karakter)", ErrInvalidInput)
	}
	if !validUsernameRegex.MatchString(username) {
		return "", "", "", fmt.Errorf("%w: username harus 3–40 karakter (huruf kecil, angka, titik, garis bawah, atau strip tanpa spasi)", ErrInvalidInput)
	}
	if len(strings.TrimSpace(password)) < 4 {
		return "", "", "", fmt.Errorf("%w: password minimal 4 karakter", ErrInvalidInput)
	}
	return name, username, password, nil
}
