package ai

import (
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"

	"english-rw-backend/config"
)

func TestManagerGetProviderAndStatus(t *testing.T) {
	mgrNoKeys := NewManager(&config.Config{})

	status := mgrNoKeys.Status()
	if status.GeminiReady || status.OpenAIReady || status.DefaultProvider != "gemini" {
		t.Fatalf("unexpected status without keys: %+v", status)
	}

	// Default header kosong -> memilih Gemini, tapi mengembalikan ProviderError ramah jika key kosong.
	_, err := mgrNoKeys.GetProvider("")
	var provErr *ProviderError
	if !errors.As(err, &provErr) || provErr.Code != "AI_PROVIDER_NOT_CONFIGURED" {
		t.Fatalf("expected AI_PROVIDER_NOT_CONFIGURED for empty gemini key, got: %v", err)
	}

	// Memilih OpenAI saat OPENAI_API_KEY kosong tidak boleh panic dan harus mengembalikan error ramah.
	_, err = mgrNoKeys.GetProvider("openai")
	if !errors.As(err, &provErr) || provErr.Code != "AI_PROVIDER_NOT_CONFIGURED" {
		t.Fatalf("expected AI_PROVIDER_NOT_CONFIGURED for empty openai key, got: %v", err)
	}

	// Nama provider tidak dikenal.
	_, err = mgrNoKeys.GetProvider("unknown")
	if !errors.As(err, &provErr) || provErr.Code != "UNSUPPORTED_AI_PROVIDER" {
		t.Fatalf("expected UNSUPPORTED_AI_PROVIDER, got: %v", err)
	}

	// Dengan kedua key terisi, resolver harus mengembalikan provider yang sesuai.
	mgrWithKeys := NewManager(&config.Config{
		GeminiAPIKey: "test-gemini-key",
		OpenAIAPIKey: "test-openai-key",
	})

	statusReady := mgrWithKeys.Status()
	if !statusReady.GeminiReady || !statusReady.OpenAIReady {
		t.Fatalf("expected both providers ready, got: %+v", statusReady)
	}

	p1, err := mgrWithKeys.GetProvider("")
	if err != nil || p1.Name() != "gemini" {
		t.Fatalf("expected default gemini provider, got p=%v err=%v", p1, err)
	}

	p2, err := mgrWithKeys.GetProvider("OpenAI")
	if err != nil || p2.Name() != "openai" {
		t.Fatalf("expected openai provider, got p=%v err=%v", p2, err)
	}
}

func TestCleanJSONText(t *testing.T) {
	input := "```json\n{\"is_correct\": true}\n```"
	got := cleanJSONText(input)
	want := `{"is_correct": true}`
	if got != want {
		t.Fatalf("cleanJSONText mismatch: got %q, want %q", got, want)
	}
}

func TestGeminiProviderDefaultModelAndNoDeprecatedSamplingParams(t *testing.T) {
	gp := NewGeminiProvider("test-key", "", 10*time.Second)
	if gp.model != "gemini-3.5-flash-lite" {
		t.Fatalf("expected default model gemini-3.5-flash-lite, got %q", gp.model)
	}

	gpWithPrefix := NewGeminiProvider("test-key", "models/gemini-3.5-flash-lite", 10*time.Second)
	if gpWithPrefix.model != "gemini-3.5-flash-lite" {
		t.Fatalf("expected stripped model gemini-3.5-flash-lite, got %q", gpWithPrefix.model)
	}

	payload := geminiRequestBody{
		Contents: []geminiContent{{Parts: []geminiPart{{Text: "hello"}}}},
		GenerationConfig: geminiGenerationConfig{
			ResponseMimeType: "application/json",
		},
	}
	raw, err := json.Marshal(payload)
	if err != nil {
		t.Fatalf("marshal failed: %v", err)
	}
	jsonStr := string(raw)
	for _, forbidden := range []string{"temperature", "top_p", "topP", "top_k", "topK"} {
		if strings.Contains(jsonStr, forbidden) {
			t.Fatalf("deprecated sampling field %q should not be present in Gemini request JSON: %s", forbidden, jsonStr)
		}
	}
}

func TestParseQuizQuestionsJSONSupportsObjectAndArray(t *testing.T) {
	objectJSON := "```json\n" + `{
		"questions": [
			{
				"question_type": "fill_blank",
				"prompt_text": "She ____ to the office every Monday.",
				"options": ["walk", "walks", "walking", "walked"],
				"correct_index": 1,
				"explanation_id": "Subjek tunggal She dalam Present Simple membutuhkan akhiran -s (walks)."
			},
			{
				"question_type": "unknown_custom",
				"prompt_text": "Identify the noun in: 'Books help students.'",
				"options_json": ["Books", "help", "quickly", "in"],
				"correct_index": 0,
				"explanation_id": "'Books' adalah kata benda jamak yang berfungsi sebagai subjek."
			}
		]
	}` + "\n```"

	parsedObj, err := parseQuizQuestionsJSON(objectJSON, 2)
	if err != nil {
		t.Fatalf("expected object JSON to parse cleanly, got err: %v", err)
	}
	if len(parsedObj) != 2 || parsedObj[0].CorrectIndex != 1 || parsedObj[1].QuestionType != "fill_blank" {
		t.Fatalf("unexpected parsed object items: %+v", parsedObj)
	}

	arrayJSON := `[
		{
			"question_type": "sentence_choice",
			"prompt_text": "Which sentence is grammatically complete?",
			"options": ["Because it rained.", "Although tired.", "The server restarted.", "During the meeting."],
			"correct_index": 2,
			"explanation_id": "Hanya opsi C yang memiliki Subject + Verb utuh (independent clause)."
		}
	]`
	parsedArr, err := parseQuizQuestionsJSON(arrayJSON, 1)
	if err != nil || len(parsedArr) != 1 || parsedArr[0].QuestionType != "sentence_choice" {
		t.Fatalf("expected array JSON to parse cleanly, got items=%+v err=%v", parsedArr, err)
	}

	if _, err := parseQuizQuestionsJSON(arrayJSON, 3); err == nil {
		t.Fatalf("expected error when returned valid question count is less than expectedCount")
	}
}
