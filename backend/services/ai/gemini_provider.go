package ai

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

// GeminiProvider mengimplementasikan kontrak AIProvider memakai Google AI Studio REST API.
type GeminiProvider struct {
	apiKey     string
	model      string
	timeout    time.Duration
	httpClient *http.Client
}

// NewGeminiProvider membuat adapter Gemini baru.
func NewGeminiProvider(apiKey, model string, timeout time.Duration) *GeminiProvider {
	cleanedModel := strings.TrimPrefix(strings.TrimSpace(model), "models/")
	if cleanedModel == "" {
		cleanedModel = "gemini-3.5-flash-lite"
	}
	if timeout <= 0 {
		timeout = 35 * time.Second
	}
	return &GeminiProvider{
		apiKey:     strings.TrimSpace(apiKey),
		model:      cleanedModel,
		timeout:    timeout,
		httpClient: &http.Client{Timeout: timeout},
	}
}

func (g *GeminiProvider) Name() string {
	return "gemini"
}

func (g *GeminiProvider) IsConfigured() bool {
	return g.apiKey != ""
}

func (g *GeminiProvider) CheckGrammarRule(ctx context.Context, topic, userExplanation string) (*GrammarRuleCheckResult, error) {
	sys, usr := buildGrammarRulePrompts(topic, userExplanation)
	raw, err := g.generateJSON(ctx, sys, usr, nil, "")
	if err != nil {
		return nil, err
	}
	return parseJSONResponse[GrammarRuleCheckResult](raw)
}

func (g *GeminiProvider) CheckGuidedSentence(ctx context.Context, mode, targetPattern, practiceInstruction, sentence string) (*GuidedSentenceCheckResult, error) {
	sys, usr := buildGuidedSentencePrompts(mode, targetPattern, practiceInstruction, sentence)
	raw, err := g.generateJSON(ctx, sys, usr, nil, "")
	if err != nil {
		return nil, err
	}
	return parseJSONResponse[GuidedSentenceCheckResult](raw)
}

func (g *GeminiProvider) AnalyzeEstudymeError(ctx context.Context, imageBytes []byte, mimeType, manualQuestion, manualWrong, manualRight string) (*EstudymeErrorAnalysis, error) {
	sys, usr := buildEstudymeErrorPrompts(len(imageBytes) > 0, manualQuestion, manualWrong, manualRight)
	raw, err := g.generateJSON(ctx, sys, usr, imageBytes, mimeType)
	if err != nil {
		return nil, err
	}
	return parseJSONResponse[EstudymeErrorAnalysis](raw)
}

func (g *GeminiProvider) CheckVocabMeaning(ctx context.Context, word, userMeaning string) (*VocabMeaningCheckResult, error) {
	sys, usr := buildVocabMeaningPrompts(word, userMeaning)
	raw, err := g.generateJSON(ctx, sys, usr, nil, "")
	if err != nil {
		return nil, err
	}
	return parseJSONResponse[VocabMeaningCheckResult](raw)
}

// GenerateGrammarDailyQuiz menyusun 10 soal pilihan ganda harian memakai Gemini dengan mekanisme
// retry & fallback model otomatis jika terjadi gangguan jaringan sementara, rate-limit, atau JSON kurang lengkap.
func (g *GeminiProvider) GenerateGrammarDailyQuiz(
	ctx context.Context,
	topicTitle, cefrLevel, patternFormula, summary, commonTraps string,
	recentPrompts []string,
	count int,
) ([]GeneratedQuizQuestion, error) {
	if count <= 0 {
		count = 10
	}
	sys, usr := buildGrammarDailyQuizPrompts(topicTitle, cefrLevel, patternFormula, summary, commonTraps, recentPrompts, count)

	quizTimeout := g.timeout
	if quizTimeout < 70*time.Second {
		quizTimeout = 70 * time.Second
	}

	// Susun urutan percobaan: coba model utama 2x, lalu fallback ke model cadangan jika masih gagal.
	candidates := []string{g.model, g.model}
	for _, fb := range []string{"gemini-2.5-flash-lite", "gemini-2.0-flash"} {
		if !strings.EqualFold(fb, g.model) {
			candidates = append(candidates, fb)
			break
		}
	}

	var lastErr error
	for attemptIdx, candidateModel := range candidates {
		if ctx.Err() != nil {
			break
		}
		if attemptIdx > 0 {
			select {
			case <-ctx.Done():
				return nil, ctx.Err()
			case <-time.After(time.Duration(attemptIdx) * 600 * time.Millisecond):
			}
		}

		attemptCtx, cancel := context.WithTimeout(ctx, quizTimeout)
		raw, err := g.generateJSONWithModel(attemptCtx, candidateModel, sys, usr, nil, "")
		cancel()
		if err != nil {
			lastErr = err
			continue
		}

		questions, parseErr := parseQuizQuestionsJSON(raw, count)
		if parseErr != nil {
			lastErr = &ProviderError{
				Code:       "AI_QUIZ_PARSE_ERROR",
				Message:    fmt.Sprintf("Format 10 soal dari Gemini belum lengkap (%v). Silakan klik coba lagi.", parseErr),
				HTTPStatus: http.StatusBadGateway,
			}
			continue
		}
		return questions, nil
	}

	if lastErr != nil {
		return nil, lastErr
	}
	return nil, &ProviderError{
		Code:       "AI_QUIZ_GENERATION_FAILED",
		Message:    "Gagal menyusun soal kuis harian dari Gemini AI.",
		HTTPStatus: http.StatusBadGateway,
	}
}

type geminiPart struct {
	Text       string            `json:"text,omitempty"`
	InlineData *geminiInlineData `json:"inlineData,omitempty"`
}

type geminiInlineData struct {
	MimeType string `json:"mimeType"`
	Data     string `json:"data"`
}

type geminiContent struct {
	Parts []geminiPart `json:"parts"`
}

type geminiRequestBody struct {
	SystemInstruction *geminiContent         `json:"systemInstruction,omitempty"`
	Contents          []geminiContent        `json:"contents"`
	GenerationConfig  geminiGenerationConfig `json:"generationConfig"`
}

// Catatan Mentor: Pada model Gemini 3.5/3.6+, parameter sampling seperti
// temperature, top_p, dan top_k sudah deprecated sehingga tidak disertakan.
type geminiGenerationConfig struct {
	ResponseMimeType string `json:"responseMimeType"`
}

type geminiResponseBody struct {
	Candidates []struct {
		Content struct {
			Parts []struct {
				Text string `json:"text"`
			} `json:"parts"`
		} `json:"content"`
	} `json:"candidates"`
	Error *struct {
		Code    int    `json:"code"`
		Message string `json:"message"`
	} `json:"error"`
}

func (g *GeminiProvider) generateJSON(ctx context.Context, systemPrompt, userPrompt string, imageBytes []byte, mimeType string) (string, error) {
	return g.generateJSONWithModel(ctx, g.model, systemPrompt, userPrompt, imageBytes, mimeType)
}

func (g *GeminiProvider) generateJSONWithModel(ctx context.Context, modelName, systemPrompt, userPrompt string, imageBytes []byte, mimeType string) (string, error) {
	reqCtx := ctx
	if _, hasDeadline := ctx.Deadline(); !hasDeadline {
		var cancel context.CancelFunc
		reqCtx, cancel = context.WithTimeout(ctx, g.timeout)
		defer cancel()
	}

	activeModel := strings.TrimPrefix(strings.TrimSpace(modelName), "models/")
	if activeModel == "" {
		activeModel = g.model
	}

	parts := []geminiPart{{Text: userPrompt}}
	if len(imageBytes) > 0 {
		if strings.TrimSpace(mimeType) == "" {
			mimeType = "image/png"
		}
		// Gambar diproses 100% di memori lewat base64 tanpa pernah ditulis ke disk atau DB.
		parts = append(parts, geminiPart{
			InlineData: &geminiInlineData{
				MimeType: mimeType,
				Data:     base64.StdEncoding.EncodeToString(imageBytes),
			},
		})
	}

	payload := geminiRequestBody{
		SystemInstruction: &geminiContent{
			Parts: []geminiPart{{Text: systemPrompt}},
		},
		Contents: []geminiContent{{Parts: parts}},
		GenerationConfig: geminiGenerationConfig{
			ResponseMimeType: "application/json",
		},
	}

	bodyBytes, err := json.Marshal(payload)
	if err != nil {
		return "", fmt.Errorf("gagal menyusun payload Gemini: %w", err)
	}

	endpoint := fmt.Sprintf("https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent", activeModel)
	req, err := http.NewRequestWithContext(reqCtx, http.MethodPost, endpoint, bytes.NewReader(bodyBytes))
	if err != nil {
		return "", fmt.Errorf("gagal membuat HTTP request Gemini: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	// API key dikirim melalui HTTP header agar tidak pernah muncul di URL log.
	req.Header.Set("x-goog-api-key", g.apiKey)

	// Gunakan HTTP client tanpa batas timeout kaku jika reqCtx memiliki deadline lebih panjang (misal Kuis 10 Soal).
	client := g.httpClient
	if deadline, ok := reqCtx.Deadline(); ok && time.Until(deadline) > g.timeout {
		client = &http.Client{Timeout: time.Until(deadline) + 2*time.Second}
	}

	resp, err := client.Do(req)
	if err != nil {
		return "", &ProviderError{
			Code:       "AI_REQUEST_FAILED",
			Message:    "Gagal menghubungi layanan Gemini AI. Periksa koneksi internet atau coba lagi sesaat.",
			HTTPStatus: http.StatusBadGateway,
		}
	}
	defer resp.Body.Close()

	respBytes, err := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
	if err != nil {
		return "", fmt.Errorf("gagal membaca respons Gemini: %w", err)
	}

	var parsed geminiResponseBody
	if err := json.Unmarshal(respBytes, &parsed); err != nil {
		return "", &ProviderError{
			Code:       "AI_INVALID_RESPONSE",
			Message:    "Format respons dari Gemini AI tidak dapat dibaca.",
			HTTPStatus: http.StatusBadGateway,
		}
	}

	if resp.StatusCode >= 400 || parsed.Error != nil {
		msg := "Layanan Gemini AI mengembalikan error."
		if parsed.Error != nil && parsed.Error.Message != "" {
			msg = fmt.Sprintf("Gemini AI error (%d): %s", resp.StatusCode, parsed.Error.Message)
		}
		return "", &ProviderError{
			Code:       "AI_PROVIDER_ERROR",
			Message:    msg,
			HTTPStatus: http.StatusBadGateway,
		}
	}

	if len(parsed.Candidates) == 0 || len(parsed.Candidates[0].Content.Parts) == 0 {
		return "", &ProviderError{
			Code:       "AI_EMPTY_RESPONSE",
			Message:    "Gemini AI tidak mengembalikan konten jawaban.",
			HTTPStatus: http.StatusBadGateway,
		}
	}

	return parsed.Candidates[0].Content.Parts[0].Text, nil
}
