package services

import (
	"context"
	"errors"
	"testing"

	"english-rw-backend/config"
	"english-rw-backend/services/ai"
)

func TestValidateOCRImageBytes(t *testing.T) {
	// PNG header (magic bytes)
	pngBytes := []byte{0x89, 'P', 'N', 'G', 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d}
	mime, err := ValidateOCRImageBytes(pngBytes)
	if err != nil || mime != "image/png" {
		t.Fatalf("expected image/png, got %q, err=%v", mime, err)
	}

	// JPEG header (magic bytes)
	jpegBytes := []byte{0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 'J', 'F', 'I', 'F', 0x00}
	mime, err = ValidateOCRImageBytes(jpegBytes)
	if err != nil || mime != "image/jpeg" {
		t.Fatalf("expected image/jpeg, got %q, err=%v", mime, err)
	}

	// WebP header (RIFF....WEBP)
	webpBytes := []byte{'R', 'I', 'F', 'F', 0x24, 0x00, 0x00, 0x00, 'W', 'E', 'B', 'P', 'V', 'P', '8', ' '}
	mime, err = ValidateOCRImageBytes(webpBytes)
	if err != nil || mime != "image/webp" {
		t.Fatalf("expected image/webp, got %q, err=%v", mime, err)
	}

	// Bukan gambar (PDF palsu) harus ditolak dengan ErrInvalidInput
	if _, err := ValidateOCRImageBytes([]byte("%PDF-1.4\n%fake")); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for non-image bytes, got %v", err)
	}

	// Melebihi 5MB harus ditolak dengan ErrInvalidInput
	tooLarge := make([]byte, MaxOCRImageBytes+1)
	copy(tooLarge, pngBytes)
	if _, err := ValidateOCRImageBytes(tooLarge); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for >5MB image, got %v", err)
	}
}

func TestErrorInsightService_AnalyzeAndCheckValidation(t *testing.T) {
	emptyAI := ai.NewManager(&config.Config{})
	svc := NewErrorInsightService(nil, emptyAI)
	ctx := context.Background()

	// 1. Tanpa gambar dan tanpa teks soal -> ErrInvalidInput
	if _, err := svc.AnalyzeError(ctx, "gemini", AnalyzeErrorInput{}); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput when both image and text missing, got %v", err)
	}

	// 2. Gambar PNG valid di memori saat API key kosong -> *ai.ProviderError (bukan crash/disk touch)
	pngBytes := []byte{0x89, 'P', 'N', 'G', 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d}
	_, err := svc.AnalyzeError(ctx, "gemini", AnalyzeErrorInput{ImageBytes: pngBytes})
	var provErr *ai.ProviderError
	if !errors.As(err, &provErr) {
		t.Fatalf("expected *ai.ProviderError, got %T (%v)", err, err)
	}
	if provErr.Code != "AI_PROVIDER_NOT_CONFIGURED" {
		t.Fatalf("expected AI_PROVIDER_NOT_CONFIGURED, got %s", provErr.Code)
	}

	// 3. CheckSentence kalimat kosong -> ErrInvalidInput
	if _, err := svc.CheckSentence(ctx, "gemini", CheckErrorSentenceInput{
		Category: "Prepositions",
		Sentence: "   ",
	}); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for empty sentence, got %v", err)
	}

	// 4. resolvePracticeMission mempertahankan target_pattern & practice_instruction sebagai Single Source of Truth
	tp, pi := resolvePracticeMission(
		"Vocabulary",
		"Watch is slow dipakai untuk jam terlambat.",
		"[Jam/Waktu] + is + slow (Adjective)",
		"Buat kalimat memakai kata 'slow' untuk jam yang terlambat dengan skenario bebas.",
	)
	if tp != "[Jam/Waktu] + is + slow (Adjective)" || pi != "Buat kalimat memakai kata 'slow' untuk jam yang terlambat dengan skenario bebas." {
		t.Fatalf("unexpected resolved mission: tp=%q pi=%q", tp, pi)
	}

	// Fallback aman untuk catatan lama yang belum memiliki target_pattern / practice_instruction
	fbTp, fbPi := resolvePracticeMission("Passive Voice", "Gunakan was/were + V3.", "", "")
	if fbTp != "Passive Voice" || fbPi == "" {
		t.Fatalf("expected non-empty fallback mission, got tp=%q pi=%q", fbTp, fbPi)
	}
}
