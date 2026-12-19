package services

import (
	"context"
	"errors"
	"testing"

	"english-rw-backend/config"
	"english-rw-backend/services/ai"
)

func TestValidateGrammarDateAndMonth(t *testing.T) {
	dateStr, err := validateGrammarDate(" 2026-12-18 ")
	if err != nil || dateStr != "2026-12-18" {
		t.Fatalf("expected valid date 2026-12-18, got %q, err=%v", dateStr, err)
	}

	if _, err := validateGrammarDate("2026-13-01"); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for invalid month in date, got %v", err)
	}
	if _, err := validateGrammarDate("18-12-2026"); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for DD-MM-YYYY format, got %v", err)
	}

	// Uji bulan kabisat Februari 2024 dan bulan Desember 2026
	startFeb, endFeb, err := validateGrammarMonth("2024-02")
	if err != nil || startFeb != "2024-02-01" || endFeb != "2024-02-29" {
		t.Fatalf("expected 2024-02-01..2024-02-29, got %s..%s, err=%v", startFeb, endFeb, err)
	}

	startDec, endDec, err := validateGrammarMonth("2026-12")
	if err != nil || startDec != "2026-12-01" || endDec != "2026-12-31" {
		t.Fatalf("expected 2026-12-01..2026-12-31, got %s..%s, err=%v", startDec, endDec, err)
	}

	if _, _, err := validateGrammarMonth("2026-00"); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for invalid month 2026-00, got %v", err)
	}
}

func TestGrammarNoteService_CheckValidationAndProviderError(t *testing.T) {
	emptyAI := ai.NewManager(&config.Config{})
	svc := NewGrammarNoteService(nil, emptyAI)
	ctx := context.Background()

	// 1. Input kosong harus mengembalikan ErrInvalidInput sebelum memanggil AI
	if _, err := svc.CheckRule(ctx, "gemini", CheckGrammarRuleInput{
		Topic:           "   ",
		UserExplanation: "Subject + V1",
	}); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for empty topic, got %v", err)
	}

	if _, err := svc.CheckSentence(ctx, "gemini", CheckGrammarSentenceInput{
		Topic:    "Present Simple",
		Sentence: "",
	}); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for empty sentence, got %v", err)
	}

	// 2. API key kosong harus mengembalikan *ai.ProviderError ramah (bukan panic/500)
	_, err := svc.CheckRule(ctx, "gemini", CheckGrammarRuleInput{
		Topic:           "Present Simple",
		UserExplanation: "Untuk rutinitas dan fakta umum menggunakan V1 atau V1+s/es.",
	})
	var provErr *ai.ProviderError
	if !errors.As(err, &provErr) {
		t.Fatalf("expected *ai.ProviderError when API key missing, got %T (%v)", err, err)
	}
	if provErr.Code != "AI_PROVIDER_NOT_CONFIGURED" {
		t.Fatalf("expected AI_PROVIDER_NOT_CONFIGURED, got %s", provErr.Code)
	}

	_, err = svc.CheckSentence(ctx, "openai", CheckGrammarSentenceInput{
		Topic:           "Present Simple",
		RuleExplanation: "Untuk rutinitas harian",
		Sentence:        "She goes to work every morning.",
	})
	var openaiErr *ai.ProviderError
	if !errors.As(err, &openaiErr) {
		t.Fatalf("expected *ai.ProviderError when OpenAI key missing, got %T (%v)", err, err)
	}
	if openaiErr.Code != "AI_PROVIDER_NOT_CONFIGURED" {
		t.Fatalf("expected AI_PROVIDER_NOT_CONFIGURED, got %s", openaiErr.Code)
	}
}
