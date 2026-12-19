package services

import (
	"errors"
	"testing"
	"time"
)

func TestComputeDateRange(t *testing.T) {
	tests := []struct {
		name      string
		rangeType string
		ref       string
		wantStart string
		wantEnd   string
		wantRange string
		wantErr   bool
	}{
		{
			name:      "default daily",
			rangeType: "",
			ref:       "2026-12-18",
			wantStart: "2026-12-18",
			wantEnd:   "2026-12-18",
			wantRange: "daily",
		},
		{
			name:      "weekly from Friday Dec 18 2026",
			rangeType: "weekly",
			ref:       "2026-12-18",
			wantStart: "2026-12-14",
			wantEnd:   "2026-12-20",
			wantRange: "weekly",
		},
		{
			name:      "weekly from Monday",
			rangeType: "weekly",
			ref:       "2026-12-14",
			wantStart: "2026-12-14",
			wantEnd:   "2026-12-20",
			wantRange: "weekly",
		},
		{
			name:      "weekly from Sunday",
			rangeType: "weekly",
			ref:       "2026-12-20",
			wantStart: "2026-12-14",
			wantEnd:   "2026-12-20",
			wantRange: "weekly",
		},
		{
			name:      "monthly December",
			rangeType: "monthly",
			ref:       "2026-12-18",
			wantStart: "2026-12-01",
			wantEnd:   "2026-12-31",
			wantRange: "monthly",
		},
		{
			name:      "monthly February non-leap",
			rangeType: "monthly",
			ref:       "2026-02-10",
			wantStart: "2026-02-01",
			wantEnd:   "2026-02-28",
			wantRange: "monthly",
		},
		{
			name:      "invalid range",
			rangeType: "yearly",
			ref:       "2026-12-18",
			wantErr:   true,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			refDate, err := time.Parse("2006-01-02", tc.ref)
			if err != nil {
				t.Fatalf("failed parse test date: %v", err)
			}

			gotStart, gotEnd, gotRange, err := computeDateRange(tc.rangeType, refDate)
			if tc.wantErr {
				if !errors.Is(err, ErrInvalidInput) {
					t.Fatalf("expected ErrInvalidInput, got %v", err)
				}
				return
			}
			if err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			if gotStart != tc.wantStart || gotEnd != tc.wantEnd || gotRange != tc.wantRange {
				t.Fatalf("got (%s, %s, %s), want (%s, %s, %s)",
					gotStart, gotEnd, gotRange, tc.wantStart, tc.wantEnd, tc.wantRange)
			}
		})
	}
}
