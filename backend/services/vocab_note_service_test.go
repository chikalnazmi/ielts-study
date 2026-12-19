package services

import (
	"context"
	"errors"
	"testing"

	"english-rw-backend/config"
	"english-rw-backend/services/ai"
)

func TestEscapeILIKEPattern(t *testing.T) {
	got := escapeILIKEPattern(`100%_real\word`)
	want := `100\%\_real\\word`
	if got != want {
		t.Fatalf("expected %q, got %q", want, got)
	}
}

func TestVocabNoteService_ValidationAndProviderError(t *testing.T) {
	emptyAI := ai.NewManager(&config.Config{})
	svc := NewVocabNoteService(nil, emptyAI)
	ctx := context.Background()

	// 1. Input kosong -> ErrInvalidInput
	if _, err := svc.CheckMeaning(ctx, "gemini", CheckVocabMeaningInput{
		Word:        "",
		UserMeaning: "mengurangi dampak",
	}); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for empty word, got %v", err)
	}

	if _, err := svc.CheckSentence(ctx, "gemini", CheckVocabSentenceInput{
		Word:     "mitigate",
		Sentence: "   ",
	}); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for empty sentence, got %v", err)
	}

	// 2. API key kosong -> *ai.ProviderError ramah
	_, err := svc.CheckMeaning(ctx, "gemini", CheckVocabMeaningInput{
		Word:        "mitigate",
		UserMeaning: "mengurangi dampak buruk",
	})
	var provErr *ai.ProviderError
	if !errors.As(err, &provErr) {
		t.Fatalf("expected *ai.ProviderError when API key missing, got %T (%v)", err, err)
	}
	if provErr.Code != "AI_PROVIDER_NOT_CONFIGURED" {
		t.Fatalf("expected AI_PROVIDER_NOT_CONFIGURED, got %s", provErr.Code)
	}

	_, err = svc.CheckSentence(ctx, "openai", CheckVocabSentenceInput{
		Word:        "mitigate",
		UserMeaning: "mengurangi dampak buruk",
		Sentence:    "Trees help mitigate urban heat.",
	})
	var openaiErr *ai.ProviderError
	if !errors.As(err, &openaiErr) {
		t.Fatalf("expected *ai.ProviderError when OpenAI key missing, got %T (%v)", err, err)
	}
	if openaiErr.Code != "AI_PROVIDER_NOT_CONFIGURED" {
		t.Fatalf("expected AI_PROVIDER_NOT_CONFIGURED, got %s", openaiErr.Code)
	}
}
