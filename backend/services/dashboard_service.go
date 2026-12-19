package services

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"english-rw-backend/models"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// Sentinel error agar Handler dapat membedakan kesalahan input user (400),
// data tidak ditemukan (404), dan gangguan internal database (500).
var (
	ErrInvalidInput = errors.New("input tidak valid")
	ErrNotFound     = errors.New("data tidak ditemukan")
)

// UpdateTargetInput menampung perubahan target harian dari frontend.
type UpdateTargetInput struct {
	EstudymePackets int `json:"estudyme_packets"`
	StimulerMinutes int `json:"stimuler_minutes"`
	GrammarNotes    int `json:"grammar_notes"`
	VocabWords      int `json:"vocab_words"`
}

// PeriodMetrics menyimpan 5 metrik utama belajar pada rentang tanggal tertentu.
type PeriodMetrics struct {
	EstudymePackets int64 `json:"estudyme_packets"`
	StimulerMinutes int64 `json:"stimuler_minutes"`
	GrammarNotes    int64 `json:"grammar_notes"`
	VocabWords      int64 `json:"vocab_words"`
	ErrorInsights   int64 `json:"error_insights"`
}

// DashboardSummaryResponse adalah payload lengkap untuk GET /api/dashboard/summary.
type DashboardSummaryResponse struct {
	Range         string             `json:"range"`
	ReferenceDate string             `json:"reference_date"`
	StartDate     string             `json:"start_date"`
	EndDate       string             `json:"end_date"`
	Metrics       PeriodMetrics      `json:"metrics"`
	TodayDate     string             `json:"today_date"`
	TodayMetrics  PeriodMetrics      `json:"today_metrics"`
	DailyTargets  models.DailyTarget `json:"daily_targets"`
}

// AppendProgressItemInput merepresentasikan 1 baris aktivitas fleksibel yang dikirim user.
type AppendProgressItemInput struct {
	Count        int    `json:"count"`
	Unit         string `json:"unit"`
	ActivityName string `json:"activity_name"`
}

// AppendProgressInput adalah payload untuk POST /api/progress/append.
type AppendProgressInput struct {
	LogDate string                    `json:"log_date"`
	Items   []AppendProgressItemInput `json:"items"`
	Notes   string                    `json:"notes"`
}

// DashboardService mengelola seluruh logika statistik dashboard, target harian, dan progress harian.
type DashboardService struct {
	db *gorm.DB
}

// NewDashboardService membuat instance DashboardService dengan Dependency Injection *gorm.DB.
func NewDashboardService(db *gorm.DB) *DashboardService {
	return &DashboardService{db: db}
}

// GetOrCreateTargets mengambil target harian milik userID, atau membuat 1 record default jika belum ada.
func (s *DashboardService) GetOrCreateTargets(ctx context.Context, userID uint) (*models.DailyTarget, error) {
	if s.db == nil {
		return nil, errors.New("koneksi database belum tersedia")
	}
	if userID == 0 {
		return nil, ErrUnauthorized
	}

	var target models.DailyTarget
	err := s.db.WithContext(ctx).Where("user_id = ?", userID).First(&target).Error
	if err == nil {
		return &target, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, fmt.Errorf("gagal membaca daily targets: %w", err)
	}

	// Buat 1 record default saat user pertama kali masuk.
	defaultTarget := models.DailyTarget{
		UserID:          userID,
		EstudymePackets: 3,
		StimulerMinutes: 15,
		GrammarNotes:    1,
		VocabWords:      3,
	}
	if err := s.db.WithContext(ctx).Create(&defaultTarget).Error; err != nil {
		return nil, fmt.Errorf("gagal membuat target harian default: %w", err)
	}
	return &defaultTarget, nil
}

// UpdateTargets memperbarui target belajar harian milik userID. Nilai 0 diizinkan (misalnya untuk Mode Hectic).
func (s *DashboardService) UpdateTargets(ctx context.Context, userID uint, input UpdateTargetInput) (*models.DailyTarget, error) {
	if input.EstudymePackets < 0 || input.StimulerMinutes < 0 || input.GrammarNotes < 0 || input.VocabWords < 0 {
		return nil, fmt.Errorf("%w: angka target harian tidak boleh negatif", ErrInvalidInput)
	}
	if input.EstudymePackets > 10000 || input.StimulerMinutes > 10000 || input.GrammarNotes > 10000 || input.VocabWords > 10000 {
		return nil, fmt.Errorf("%w: angka target terlalu besar", ErrInvalidInput)
	}

	target, err := s.GetOrCreateTargets(ctx, userID)
	if err != nil {
		return nil, err
	}

	now := time.Now()
	// Catatan Mentor (Zero Value di GORM):
	// Saat Mode Hectic mengatur `grammar_notes: 0`, angka `0` adalah zero-value untuk int di Go.
	// Memakai `Updates(map[string]any{...})` memaksa GORM tetap menyimpan angka `0` ke PostgreSQL.
	updates := map[string]any{
		"estudyme_packets": input.EstudymePackets,
		"stimuler_minutes": input.StimulerMinutes,
		"grammar_notes":    input.GrammarNotes,
		"vocab_words":      input.VocabWords,
		"updated_at":       now,
	}
	if err := s.db.WithContext(ctx).Model(target).Updates(updates).Error; err != nil {
		return nil, fmt.Errorf("gagal memperbarui target harian: %w", err)
	}

	target.EstudymePackets = input.EstudymePackets
	target.StimulerMinutes = input.StimulerMinutes
	target.GrammarNotes = input.GrammarNotes
	target.VocabWords = input.VocabWords
	target.UpdatedAt = now
	return target, nil
}

// GetSummary menghitung akumulasi statistik periode yang diminta sekaligus metrik hari ini dan target harian milik userID.
func (s *DashboardService) GetSummary(ctx context.Context, userID uint, rangeParam, dateParam, todayParam string) (*DashboardSummaryResponse, error) {
	if s.db == nil {
		return nil, errors.New("koneksi database belum tersedia")
	}
	if userID == 0 {
		return nil, ErrUnauthorized
	}

	refDateStr := strings.TrimSpace(dateParam)
	if refDateStr == "" {
		refDateStr = time.Now().Format("2006-01-02")
	}
	refDate, err := time.Parse("2006-01-02", refDateStr)
	if err != nil {
		return nil, fmt.Errorf("%w: format tanggal harus YYYY-MM-DD", ErrInvalidInput)
	}

	todayStr := strings.TrimSpace(todayParam)
	if todayStr == "" {
		todayStr = refDateStr
	}
	if _, err := time.Parse("2006-01-02", todayStr); err != nil {
		return nil, fmt.Errorf("%w: format parameter today harus YYYY-MM-DD", ErrInvalidInput)
	}

	startDate, endDate, normalizedRange, err := computeDateRange(rangeParam, refDate)
	if err != nil {
		return nil, err
	}

	metrics, err := s.aggregateMetrics(ctx, userID, startDate, endDate)
	if err != nil {
		return nil, err
	}

	// Jika rentang yang sedang dibuka persis sama dengan hari ini, tidak perlu query ulang.
	todayMetrics := metrics
	if startDate != todayStr || endDate != todayStr {
		todayMetrics, err = s.aggregateMetrics(ctx, userID, todayStr, todayStr)
		if err != nil {
			return nil, err
		}
	}

	targets, err := s.GetOrCreateTargets(ctx, userID)
	if err != nil {
		return nil, err
	}

	return &DashboardSummaryResponse{
		Range:         normalizedRange,
		ReferenceDate: refDateStr,
		StartDate:     startDate,
		EndDate:       endDate,
		Metrics:       metrics,
		TodayDate:     todayStr,
		TodayMetrics:  todayMetrics,
		DailyTargets:  *targets,
	}, nil
}

// ListProgressLogs mengambil seluruh catatan progress harian milik userID, urut tanggal terbaru.
func (s *DashboardService) ListProgressLogs(ctx context.Context, userID uint) ([]models.DailyProgressLog, error) {
	if s.db == nil {
		return nil, errors.New("koneksi database belum tersedia")
	}
	if userID == 0 {
		return nil, ErrUnauthorized
	}

	logs := make([]models.DailyProgressLog, 0)
	err := s.db.WithContext(ctx).
		Where("user_id = ?", userID).
		Order("log_date DESC, id DESC").
		Preload("Items", func(db *gorm.DB) *gorm.DB {
			return db.Order("id ASC")
		}).
		Find(&logs).Error
	if err != nil {
		return nil, fmt.Errorf("gagal mengambil riwayat progress: %w", err)
	}
	for i := range logs {
		if logs[i].Items == nil {
			logs[i].Items = []models.DailyProgressItem{}
		}
	}
	return logs, nil
}

// AppendProgress menambahkan baris aktivitas dan/atau catatan milik userID ke tanggal tertentu tanpa menimpa data lama.
func (s *DashboardService) AppendProgress(ctx context.Context, userID uint, input AppendProgressInput) (*models.DailyProgressLog, error) {
	if s.db == nil {
		return nil, errors.New("koneksi database belum tersedia")
	}
	if userID == 0 {
		return nil, ErrUnauthorized
	}

	logDate := strings.TrimSpace(input.LogDate)
	if _, err := time.Parse("2006-01-02", logDate); err != nil {
		return nil, fmt.Errorf("%w: log_date harus berformat YYYY-MM-DD", ErrInvalidInput)
	}

	trimmedNotes := strings.TrimSpace(input.Notes)
	cleanedItems := make([]models.DailyProgressItem, 0, len(input.Items))

	for i, item := range input.Items {
		unit := strings.ToLower(strings.TrimSpace(item.Unit))
		activity := strings.TrimSpace(item.ActivityName)
		if item.Count <= 0 {
			return nil, fmt.Errorf("%w: jumlah pada baris #%d harus lebih dari 0", ErrInvalidInput, i+1)
		}
		if unit != "paket" && unit != "menit" {
			return nil, fmt.Errorf("%w: satuan pada baris #%d harus 'paket' atau 'menit'", ErrInvalidInput, i+1)
		}
		if activity == "" {
			return nil, fmt.Errorf("%w: nama paket/aktivitas pada baris #%d tidak boleh kosong", ErrInvalidInput, i+1)
		}
		cleanedItems = append(cleanedItems, models.DailyProgressItem{
			Count:        item.Count,
			Unit:         unit,
			ActivityName: activity,
		})
	}

	if len(cleanedItems) == 0 && trimmedNotes == "" {
		return nil, fmt.Errorf("%w: isi minimal 1 baris aktivitas atau catatan harian", ErrInvalidInput)
	}

	var result models.DailyProgressLog

	// Catatan Mentor (Transaction + Row Locking):
	// Menggunakan `db.Transaction` memastikan pembuatan induk (jika tanggal baru) dan penambahan
	// baris item berjalan atomik. `clause.Locking{Strength: "UPDATE"}` mencegah race condition
	// jika user menekan Simpan dua kali dengan cepat di tanggal yang sama.
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var logRecord models.DailyProgressLog
		findErr := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("user_id = ? AND log_date = ?", userID, logDate).
			First(&logRecord).Error

		if errors.Is(findErr, gorm.ErrRecordNotFound) {
			logRecord = models.DailyProgressLog{
				UserID:  userID,
				LogDate: logDate,
				Notes:   trimmedNotes,
			}
			if err := tx.Create(&logRecord).Error; err != nil {
				return fmt.Errorf("gagal membuat log tanggal baru: %w", err)
			}
		} else if findErr != nil {
			return fmt.Errorf("gagal mencari log tanggal %s: %w", logDate, findErr)
		} else if trimmedNotes != "" {
			// Tanggal sudah ada -> GABUNGKAN catatan baru ke catatan lama (tidak menimpa!).
			mergedNotes := trimmedNotes
			if existing := strings.TrimSpace(logRecord.Notes); existing != "" {
				mergedNotes = existing + "\n" + trimmedNotes
			}
			if err := tx.Model(&logRecord).Updates(map[string]any{
				"notes":      mergedNotes,
				"updated_at": time.Now(),
			}).Error; err != nil {
				return fmt.Errorf("gagal memperbarui catatan harian: %w", err)
			}
		}

		if len(cleanedItems) > 0 {
			for i := range cleanedItems {
				cleanedItems[i].ProgressLogID = logRecord.ID
			}
			if err := tx.Create(&cleanedItems).Error; err != nil {
				return fmt.Errorf("gagal menambahkan item progress: %w", err)
			}
		}

		return tx.Preload("Items", func(db *gorm.DB) *gorm.DB {
			return db.Order("id ASC")
		}).First(&result, logRecord.ID).Error
	})
	if err != nil {
		return nil, err
	}

	if result.Items == nil {
		result.Items = []models.DailyProgressItem{}
	}
	return &result, nil
}

// DeleteProgressItem menghapus 1 item aktivitas milik userID (dan membersihkan induk log bila sudah kosong tanpa catatan).
func (s *DashboardService) DeleteProgressItem(ctx context.Context, userID, itemID uint) error {
	if s.db == nil {
		return errors.New("koneksi database belum tersedia")
	}
	if userID == 0 {
		return ErrUnauthorized
	}

	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var item models.DailyProgressItem
		if err := tx.
			Joins("JOIN daily_progress_logs ON daily_progress_logs.id = daily_progress_items.progress_log_id").
			Where("daily_progress_items.id = ? AND daily_progress_logs.user_id = ?", itemID, userID).
			First(&item).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return fmt.Errorf("%w: item progress #%d tidak ditemukan", ErrNotFound, itemID)
			}
			return fmt.Errorf("gagal membaca item progress: %w", err)
		}

		if err := tx.Delete(&item).Error; err != nil {
			return fmt.Errorf("gagal menghapus item progress: %w", err)
		}

		var remainingCount int64
		if err := tx.Model(&models.DailyProgressItem{}).
			Where("progress_log_id = ?", item.ProgressLogID).
			Count(&remainingCount).Error; err != nil {
			return fmt.Errorf("gagal menghitung sisa item: %w", err)
		}

		if remainingCount == 0 {
			var parent models.DailyProgressLog
			if err := tx.First(&parent, item.ProgressLogID).Error; err == nil {
				if strings.TrimSpace(parent.Notes) == "" {
					_ = tx.Delete(&parent).Error
				}
			}
		}

		return nil
	})
}

func (s *DashboardService) aggregateMetrics(ctx context.Context, userID uint, startDate, endDate string) (PeriodMetrics, error) {
	var metrics PeriodMetrics

	type unitSumRow struct {
		Unit  string
		Total int64
	}
	var rows []unitSumRow
	if err := s.db.WithContext(ctx).
		Table("daily_progress_items").
		Select("daily_progress_items.unit, COALESCE(SUM(daily_progress_items.count), 0) AS total").
		Joins("JOIN daily_progress_logs ON daily_progress_logs.id = daily_progress_items.progress_log_id").
		Where("daily_progress_logs.user_id = ? AND daily_progress_logs.log_date >= ? AND daily_progress_logs.log_date <= ?", userID, startDate, endDate).
		Group("daily_progress_items.unit").
		Scan(&rows).Error; err != nil {
		return metrics, fmt.Errorf("gagal menjumlahkan daily progress items: %w", err)
	}

	for _, r := range rows {
		switch r.Unit {
		case "paket":
			metrics.EstudymePackets += r.Total
		case "menit":
			metrics.StimulerMinutes += r.Total
		}
	}

	if err := s.db.WithContext(ctx).
		Model(&models.GrammarNote{}).
		Where("user_id = ? AND note_date >= ? AND note_date <= ?", userID, startDate, endDate).
		Count(&metrics.GrammarNotes).Error; err != nil {
		return metrics, fmt.Errorf("gagal menghitung grammar_notes: %w", err)
	}

	if err := s.db.WithContext(ctx).
		Model(&models.VocabNote{}).
		Where("user_id = ? AND note_date >= ? AND note_date <= ?", userID, startDate, endDate).
		Count(&metrics.VocabWords).Error; err != nil {
		return metrics, fmt.Errorf("gagal menghitung vocab_notes: %w", err)
	}

	if err := s.db.WithContext(ctx).
		Model(&models.ErrorInsight{}).
		Where("user_id = ? AND log_date >= ? AND log_date <= ?", userID, startDate, endDate).
		Count(&metrics.ErrorInsights).Error; err != nil {
		return metrics, fmt.Errorf("gagal menghitung error_insights: %w", err)
	}

	return metrics, nil
}

// computeDateRange menghitung batas tanggal awal & akhir (YYYY-MM-DD) untuk range daily, weekly (Senin–Minggu), dan monthly.
func computeDateRange(rangeType string, refDate time.Time) (string, string, string, error) {
	normalized := strings.ToLower(strings.TrimSpace(rangeType))
	if normalized == "" {
		normalized = "daily"
	}

	switch normalized {
	case "daily":
		d := refDate.Format("2006-01-02")
		return d, d, "daily", nil
	case "weekly":
		// Konversi Minggu=0..Sabtu=6 menjadi offset dari Senin (Senin=0, ..., Minggu=6).
		offsetToMonday := (int(refDate.Weekday()) + 6) % 7
		monday := refDate.AddDate(0, 0, -offsetToMonday)
		sunday := monday.AddDate(0, 0, 6)
		return monday.Format("2006-01-02"), sunday.Format("2006-01-02"), "weekly", nil
	case "monthly":
		first := time.Date(refDate.Year(), refDate.Month(), 1, 0, 0, 0, 0, time.UTC)
		last := first.AddDate(0, 1, -1)
		return first.Format("2006-01-02"), last.Format("2006-01-02"), "monthly", nil
	default:
		return "", "", "", fmt.Errorf("%w: parameter range harus 'daily', 'weekly', atau 'monthly'", ErrInvalidInput)
	}
}
