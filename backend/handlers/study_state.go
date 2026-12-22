package handlers

import (
	"encoding/json"
	"net/http"
	"slices"
	"time"

	"english-rw-backend/middleware"
	"english-rw-backend/models"
	"english-rw-backend/utils"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type round struct {
	Pos      int   `json:"pos"`
	Score    int   `json:"score"`
	Variant  int   `json:"variant"`
	Mistakes []int `json:"mistakes"`
}
type checkpoint struct {
	Minutes int           `json:"minutes"`
	Done    []int         `json:"done"`
	Topic   int           `json:"topic"`
	Rounds  map[int]round `json:"rounds"`
	Count   int           `json:"count"`
	Changed int64         `json:"changed"`
}
type reminder struct {
	Date    string `json:"date"`
	Level   int    `json:"level"`
	Changed int64  `json:"changed"`
}
type snapshot struct {
	Days    map[string]checkpoint `json:"days"`
	Grammar map[uint]reminder     `json:"grammar"`
	Vocab   map[uint]reminder     `json:"vocab"`
	Reviews map[uint]reminder     `json:"reviews"`
}

func validDate(s string) bool {
	_, err := time.Parse("2006-01-02", s)
	return err == nil
}
func (s snapshot) valid() bool {
	if s.Days == nil || s.Reviews == nil {
		return false
	}
	for day, d := range s.Days {
		if !validDate(day) || (d.Minutes != 2 && d.Minutes != 5 && d.Minutes != 15) || d.Count < 0 || d.Topic < 0 || d.Topic >= 8 || d.Done == nil || len(d.Done) > 5 || d.Rounds == nil || d.Changed < 0 {
			return false
		}
		for i, v := range d.Done {
			if v < 0 || v >= 5 || slices.Contains(d.Done[:i], v) {
				return false
			}
		}
		for k, r := range d.Rounds {
			if k < 0 || k >= 8 || r.Pos < 0 || r.Pos > 10 || r.Variant < 0 || r.Score < 0 || r.Score > r.Pos || r.Mistakes == nil || len(r.Mistakes) != r.Pos-r.Score {
				return false
			}
			for i, v := range r.Mistakes {
				if v < 0 || v >= r.Pos || slices.Contains(r.Mistakes[:i], v) {
					return false
				}
			}
		}
	}
	for _, items := range []map[uint]reminder{s.Reviews, s.Vocab, s.Grammar} {
		for id, r := range items {
			if id == 0 || !validDate(r.Date) || r.Level < 0 || r.Level > 5 || r.Changed < 0 {
				return false
			}
		}
	}
	return true
}

// Merge only within the same attempt. A new session or quiz variation intentionally resets progress.
func (s *snapshot) merge(in snapshot) {
	for day, d := range in.Days {
		old, ok := s.Days[day]
		if !ok {
			s.Days[day] = d
			continue
		}
		if d.Count > old.Count {
			old.Count = d.Count
			old.Done = d.Done
		} else if d.Count == old.Count {
			for _, i := range d.Done {
				if !slices.Contains(old.Done, i) {
					old.Done = append(old.Done, i)
				}
			}
		}
		for topic, r := range d.Rounds {
			prev, exists := old.Rounds[topic]
			if !exists || r.Variant > prev.Variant || (r.Variant == prev.Variant && r.Pos > prev.Pos) {
				old.Rounds[topic] = r
			}
		}
		if d.Changed > old.Changed {
			old.Minutes = d.Minutes
			old.Topic = d.Topic
			old.Changed = d.Changed
		}
		s.Days[day] = old
	}
	if s.Grammar == nil {
		s.Grammar = make(map[uint]reminder)
	}
	for id, r := range in.Grammar {
		if old, ok := s.Grammar[id]; !ok || r.Changed > old.Changed {
			s.Grammar[id] = r
		}
	}
	if s.Vocab == nil {
		s.Vocab = make(map[uint]reminder)
	}
	for id, r := range in.Vocab {
		if old, ok := s.Vocab[id]; !ok || r.Changed > old.Changed {
			s.Vocab[id] = r
		}
	}
	for id, r := range in.Reviews {
		if old, ok := s.Reviews[id]; !ok || r.Changed > old.Changed {
			s.Reviews[id] = r
		}
	}
}

func SyncStudy(db *gorm.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		uid := middleware.GetUserID(c)
		var input struct {
			UserID uint `json:"userId"`
			snapshot
		}
		c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 2<<20)
		if c.ShouldBindJSON(&input) != nil || uid == 0 || input.UserID != uid || !input.valid() {
			utils.JSONError(c, 400, "INVALID_STATE", "Data sesi tidak valid.")
			return
		}
		var current snapshot
		err := db.WithContext(c.Request.Context()).Transaction(func(tx *gorm.DB) error {
			row := models.StudyState{UserID: uid, Payload: `{"days":{},"reviews":{}}`}
			if err := tx.Clauses(clause.OnConflict{DoNothing: true}).Create(&row).Error; err != nil {
				return err
			}
			if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&row, "user_id = ?", uid).Error; err != nil {
				return err
			}
			if err := json.Unmarshal([]byte(row.Payload), &current); err != nil {
				return err
			}
			before, err := json.Marshal(current)
			if err != nil {
				return err
			}
			current.merge(input.snapshot)
			after, err := json.Marshal(current)
			if err != nil {
				return err
			}
			if string(before) == string(after) {
				return nil
			}
			return tx.Model(&row).Update("payload", string(after)).Error
		})
		if err != nil {
			utils.JSONError(c, 503, "SYNC_FAILED", "Progres belum bisa disinkronkan.")
			return
		}
		utils.JSONSuccess(c, 200, current)
	}
}
