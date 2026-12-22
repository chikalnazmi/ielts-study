package handlers

import (
	"encoding/json"
	"slices"
	"testing"
)

func TestSyncLegacyAndConcurrent(t *testing.T) {
	var input struct {
		UserID uint `json:"userId"`
		snapshot
	}
	err := json.Unmarshal([]byte(`{"userId":5,"days":{"2026-12-22":{"minutes":5,"topic":5,"done":[0],"rounds":{"1":{"pos":2,"score":1,"variant":0,"mistakes":[0]}},"count":0}},"reviews":{"6":{"date":"2026-12-23","level":1}}}`), &input)
	if err != nil || !input.valid() || input.UserID != 5 {
		t.Fatal("legacy input rejected", err)
	}
	d := "2026-12-22"
	current := snapshot{Days: map[string]checkpoint{}, Reviews: map[uint]reminder{}}
	current.merge(input.snapshot)
	newer := snapshot{Days: map[string]checkpoint{d: {15, []int{2}, 3, map[int]round{}, 0, 100}}, Reviews: map[uint]reminder{6: {"2026-12-25", 2, 100}}}
	current.merge(newer)
	current.merge(input.snapshot)
	got := current.Days[d]
	if !slices.Equal(got.Done, []int{0, 2}) || got.Minutes != 15 || got.Rounds[1].Pos != 2 || current.Reviews[6].Level != 2 {
		t.Fatalf("lost progress: %+v", current)
	}
	restart := checkpoint{2, []int{}, 3, map[int]round{1: {0, 0, 1, []int{}}}, 1, 110}
	newer.Days[d] = restart
	current.merge(newer)
	current.merge(input.snapshot)
	if len(current.Days[d].Done) != 0 || current.Days[d].Rounds[1].Pos != 0 {
		t.Fatal("old device undid reset")
	}
	restart.Topic = 8
	newer.Days[d] = restart
	if newer.valid() {
		t.Fatal("invalid topic accepted")
	}
}

func TestVocabScheduleIsIndependent(t *testing.T) {
	state := snapshot{Days: map[string]checkpoint{}, Reviews: map[uint]reminder{7: {"2026-12-30", 2, 80}}}
	state.merge(snapshot{Vocab: map[uint]reminder{7: {"2026-12-22", 0, 100}}})
	state.merge(snapshot{Vocab: map[uint]reminder{7: {"2026-12-28", 3, 90}}})
	state.merge(snapshot{})
	if !state.valid() || state.Reviews[7].Level != 2 || state.Vocab[7].Changed != 100 {
		t.Fatal("vocab overwritten", state)
	}
	state.Vocab[7] = reminder{"bad", 6, 0}
	if state.valid() {
		t.Fatal("invalid vocabulary accepted")
	}
}

func TestGrammarReviewMerge(t *testing.T) {
	s := snapshot{Days: map[string]checkpoint{}, Reviews: map[uint]reminder{}, Vocab: map[uint]reminder{1: {"2026-12-30", 2, 20}}}
	s.merge(snapshot{Grammar: map[uint]reminder{1: {"2026-12-22", 0, 50}}})
	s.merge(snapshot{Grammar: map[uint]reminder{1: {"2026-12-29", 3, 25}}})
	if !s.valid() || s.Grammar[1].Level != 0 || s.Vocab[1].Level != 2 {
		t.Fatal("schedule conflict")
	}
	s.Grammar[1] = reminder{"2026-12-22", -1, 60}
	if s.valid() {
		t.Fatal("invalid grammar level accepted")
	}
}
