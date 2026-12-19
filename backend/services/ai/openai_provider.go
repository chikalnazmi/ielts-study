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

// OpenAIProvider mengimplementasikan kontrak AIProvider memakai OpenAI Chat Completions API.
type OpenAIProvider struct {
	apiKey     string
	model      string
	timeout    time.Duration
	httpClient *http.Client
}

// NewOpenAIProvider membuat adapter OpenAI baru.
func NewOpenAIProvider(apiKey, model string, timeout time.Duration) *OpenAIProvider {
	if strings.TrimSpace(model) == "" {
		model = "gpt-4o-mini"
	}
	if timeout <= 0 {
		timeout = 35 * time.Second
	}
	return &OpenAIProvider{
		apiKey:     strings.TrimSpace(apiKey),
		model:      strings.TrimSpace(model),
		timeout:    timeout,
		httpClient: &http.Client{Timeout: timeout},
	}
}

func (o *OpenAIProvider) Name() string {
	return "openai"
}

func (o *OpenAIProvider) IsConfigured() bool {
	return o.apiKey != ""
}

func (o *OpenAIProvider) CheckGrammarRule(ctx context.Context, topic, userExplanation string) (*GrammarRuleCheckResult, error) {
	sys, usr := buildGrammarRulePrompts(topic, userExplanation)
	raw, err := o.generateJSON(ctx, sys, usr, nil, "")
	if err != nil {
		return nil, err
	}
	return parseJSONResponse[GrammarRuleCheckResult](raw)
}

func (o *OpenAIProvider) CheckGuidedSentence(ctx context.Context, mode, targetPattern, practiceInstruction, sentence string) (*GuidedSentenceCheckResult, error) {
	sys, usr := buildGuidedSentencePrompts(mode, targetPattern, practiceInstruction, sentence)
	raw, err := o.generateJSON(ctx, sys, usr, nil, "")
	if err != nil {
		return nil, err
	}
	return parseJSONResponse[GuidedSentenceCheckResult](raw)
}

func (o *OpenAIProvider) AnalyzeEstudymeError(ctx context.Context, imageBytes []byte, mimeType, manualQuestion, manualWrong, manualRight string) (*EstudymeErrorAnalysis, error) {
	sys, usr := buildEstudymeErrorPrompts(len(imageBytes) > 0, manualQuestion, manualWrong, manualRight)
	raw, err := o.generateJSON(ctx, sys, usr, imageBytes, mimeType)
	if err != nil {
		return nil, err
	}
	return parseJSONResponse[EstudymeErrorAnalysis](raw)
}

func (o *OpenAIProvider) CheckVocabMeaning(ctx context.Context, word, userMeaning string) (*VocabMeaningCheckResult, error) {
	sys, usr := buildVocabMeaningPrompts(word, userMeaning)
	raw, err := o.generateJSON(ctx, sys, usr, nil, "")
	if err != nil {
		return nil, err
	}
	return parseJSONResponse[VocabMeaningCheckResult](raw)
}

// GenerateGrammarDailyQuiz menyusun 10 soal pilihan ganda harian memakai OpenAI Chat Completions (JSON mode).
func (o *OpenAIProvider) GenerateGrammarDailyQuiz(
	ctx context.Context,
	topicTitle, cefrLevel, patternFormula, summary, commonTraps string,
	recentPrompts []string,
	count int,
) ([]GeneratedQuizQuestion, error) {
	if count <= 0 {
		count = 10
	}
	sys, usr := buildGrammarDailyQuizPrompts(topicTitle, cefrLevel, patternFormula, summary, commonTraps, recentPrompts, count)

	quizTimeout := o.timeout
	if quizTimeout < 70*time.Second {
		quizTimeout = 70 * time.Second
	}

	var lastErr error
	for attempt := 0; attempt < 2; attempt++ {
		if ctx.Err() != nil {
			break
		}
		attemptCtx, cancel := context.WithTimeout(ctx, quizTimeout)
		raw, err := o.generateJSON(attemptCtx, sys, usr, nil, "")
		cancel()
		if err != nil {
			lastErr = err
			continue
		}

		questions, parseErr := parseQuizQuestionsJSON(raw, count)
		if parseErr != nil {
			lastErr = &ProviderError{
				Code:       "AI_QUIZ_PARSE_ERROR",
				Message:    fmt.Sprintf("Format 10 soal dari OpenAI belum lengkap (%v). Silakan klik coba lagi.", parseErr),
				HTTPStatus: http.StatusBadGateway,
			}
			continue
		}
		return questions, nil
	}

	return nil, lastErr
}

type openAIMessage struct {
	Role    string `json:"role"`
	Content any    `json:"content"`
}

type openAIContentPart struct {
	Type     string          `json:"type"`
	Text     string          `json:"text,omitempty"`
	ImageURL *openAIImageURL `json:"image_url,omitempty"`
}

type openAIImageURL struct {
	URL string `json:"url"`
}

type openAIResponseFormat struct {
	Type string `json:"type"`
}

type openAIRequestBody struct {
	Model          string               `json:"model"`
	Messages       []openAIMessage      `json:"messages"`
	ResponseFormat openAIResponseFormat `json:"response_format"`
	Temperature    float64              `json:"temperature"`
}

type openAIResponseBody struct {
	Choices []struct {
		Message struct {
			Content string `json:"content"`
		} `json:"message"`
	} `json:"choices"`
	Error *struct {
		Message string `json:"message"`
		Type    string `json:"type"`
	} `json:"error"`
}

func (o *OpenAIProvider) generateJSON(ctx context.Context, systemPrompt, userPrompt string, imageBytes []byte, mimeType string) (string, error) {
	reqCtx := ctx
	if _, hasDeadline := ctx.Deadline(); !hasDeadline {
		var cancel context.CancelFunc
		reqCtx, cancel = context.WithTimeout(ctx, o.timeout)
		defer cancel()
	}

	var userContent any = userPrompt
	if len(imageBytes) > 0 {
		if strings.TrimSpace(mimeType) == "" {
			mimeType = "image/png"
		}
		dataURL := fmt.Sprintf("data:%s;base64,%s", mimeType, base64.StdEncoding.EncodeToString(imageBytes))
		userContent = []openAIContentPart{
			{Type: "text", Text: userPrompt},
			{Type: "image_url", ImageURL: &openAIImageURL{URL: dataURL}},
		}
	}

	payload := openAIRequestBody{
		Model: o.model,
		Messages: []openAIMessage{
			{Role: "system", Content: systemPrompt},
			{Role: "user", Content: userContent},
		},
		ResponseFormat: openAIResponseFormat{Type: "json_object"},
		Temperature:    0.2,
	}

	bodyBytes, err := json.Marshal(payload)
	if err != nil {
		return "", fmt.Errorf("gagal menyusun payload OpenAI: %w", err)
	}

	req, err := http.NewRequestWithContext(reqCtx, http.MethodPost, "https://api.openai.com/v1/chat/completions", bytes.NewReader(bodyBytes))
	if err != nil {
		return "", fmt.Errorf("gagal membuat HTTP request OpenAI: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+o.apiKey)

	client := o.httpClient
	if deadline, ok := reqCtx.Deadline(); ok && time.Until(deadline) > o.timeout {
		client = &http.Client{Timeout: time.Until(deadline) + 2*time.Second}
	}

	resp, err := client.Do(req)
	if err != nil {
		return "", &ProviderError{
			Code:       "AI_REQUEST_FAILED",
			Message:    "Gagal menghubungi layanan ChatGPT (OpenAI). Periksa koneksi internet atau coba lagi sesaat.",
			HTTPStatus: http.StatusBadGateway,
		}
	}
	defer resp.Body.Close()

	respBytes, err := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
	if err != nil {
		return "", fmt.Errorf("gagal membaca respons OpenAI: %w", err)
	}

	var parsed openAIResponseBody
	if err := json.Unmarshal(respBytes, &parsed); err != nil {
		return "", &ProviderError{
			Code:       "AI_INVALID_RESPONSE",
			Message:    "Format respons dari OpenAI tidak dapat dibaca.",
			HTTPStatus: http.StatusBadGateway,
		}
	}

	if resp.StatusCode >= 400 || parsed.Error != nil {
		msg := "Layanan OpenAI mengembalikan error."
		if parsed.Error != nil && parsed.Error.Message != "" {
			msg = fmt.Sprintf("OpenAI error (%d): %s", resp.StatusCode, parsed.Error.Message)
		}
		return "", &ProviderError{
			Code:       "AI_PROVIDER_ERROR",
			Message:    msg,
			HTTPStatus: http.StatusBadGateway,
		}
	}

	if len(parsed.Choices) == 0 || strings.TrimSpace(parsed.Choices[0].Message.Content) == "" {
		return "", &ProviderError{
			Code:       "AI_EMPTY_RESPONSE",
			Message:    "OpenAI tidak mengembalikan konten jawaban.",
			HTTPStatus: http.StatusBadGateway,
		}
	}

	return parsed.Choices[0].Message.Content, nil
}
