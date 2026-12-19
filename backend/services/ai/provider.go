package ai

import (
	"context"
	"fmt"
	"net/http"
	"strings"

	"english-rw-backend/config"
)

// Catatan Mentor (Go Interface & Provider-Independent Pattern):
// `AIProvider` adalah kontrak perilaku. Baik GeminiProvider maupun OpenAIProvider
// mengimplementasikan 4 method yang sama persis. Karena itu, layer Handler/Service
// tidak perlu tahu apakah di belakang layar sedang memakai Gemini atau ChatGPT.

// GrammarRuleCheckResult adalah hasil validasi AI atas penjelasan aturan grammar versi user.
type GrammarRuleCheckResult struct {
	IsAccurate    bool     `json:"is_accurate"`
	FeedbackID    string   `json:"feedback_id"`
	MissingPoints []string `json:"missing_points"`
}

// GuidedSentenceCheckResult adalah hasil pengecekan kalimat latihan (mode No-Spoiler).
type GuidedSentenceCheckResult struct {
	IsCorrect bool   `json:"is_correct"`
	ContextOK bool   `json:"context_ok"`
	GrammarOK bool   `json:"grammar_ok"`
	HintID    string `json:"hint_id"`
}

// EstudymeErrorAnalysis adalah hasil bedah soal salah Estudyme (dari OCR screenshot atau teks).
type EstudymeErrorAnalysis struct {
	QuestionText        string `json:"question_text"`
	UserWrongAnswer     string `json:"user_wrong_answer"`
	CorrectAnswer       string `json:"correct_answer"`
	Category            string `json:"category"`
	ExplanationID       string `json:"explanation_id"`
	PredictedReasonID   string `json:"predicted_reason_id"`
	TargetPattern       string `json:"target_pattern"`
	PracticeInstruction string `json:"practice_instruction"`
}

// VocabMeaningCheckResult adalah hasil validasi arti kosakata input mandiri user.
type VocabMeaningCheckResult struct {
	IsAccurate   bool   `json:"is_accurate"`
	PartOfSpeech string `json:"part_of_speech"`
	Phonetic     string `json:"phonetic"`
	FeedbackID   string `json:"feedback_id"`
}

// GeneratedQuizQuestion merepresentasikan 1 butir soal pilihan ganda hasil generator Kuis Harian AI.
type GeneratedQuizQuestion struct {
	QuestionType  string   `json:"question_type"`
	PromptText    string   `json:"prompt_text"`
	Options       []string `json:"options"`
	OptionsAlt    []string `json:"options_json,omitempty"`
	CorrectIndex  int      `json:"correct_index"`
	ExplanationID string   `json:"explanation_id"`
}

// AIStatus memberi tahu frontend provider mana saja yang API key-nya sudah aktif di backend.
type AIStatus struct {
	GeminiReady     bool   `json:"gemini_ready"`
	OpenAIReady     bool   `json:"openai_ready"`
	DefaultProvider string `json:"default_provider"`
}

// ProviderError adalah error terstruktur yang aman dikirim sebagai JSON ramah ke frontend.
type ProviderError struct {
	Code       string
	Message    string
	HTTPStatus int
}

func (e *ProviderError) Error() string {
	return e.Message
}

// AIProvider mendefinisikan kontrak method yang wajib dipenuhi setiap vendor AI.
type AIProvider interface {
	Name() string
	CheckGrammarRule(ctx context.Context, topic, userExplanation string) (*GrammarRuleCheckResult, error)
	CheckGuidedSentence(ctx context.Context, mode, targetPattern, practiceInstruction, sentence string) (*GuidedSentenceCheckResult, error)
	AnalyzeEstudymeError(ctx context.Context, imageBytes []byte, mimeType, manualQuestion, manualWrong, manualRight string) (*EstudymeErrorAnalysis, error)
	CheckVocabMeaning(ctx context.Context, word, userMeaning string) (*VocabMeaningCheckResult, error)
	GenerateGrammarDailyQuiz(ctx context.Context, topicTitle, cefrLevel, patternFormula, summary, commonTraps string, recentPrompts []string, count int) ([]GeneratedQuizQuestion, error)
}

// Manager berperan sebagai Factory/Resolver untuk memilih provider aktif berdasarkan header X-AI-Provider.
type Manager struct {
	gemini *GeminiProvider
	openai *OpenAIProvider
}

// NewManager membuat Manager dengan menginisialisasi adapter Gemini dan OpenAI dari Config.
func NewManager(cfg *config.Config) *Manager {
	return &Manager{
		gemini: NewGeminiProvider(cfg.GeminiAPIKey, cfg.GeminiModel, cfg.AITimeout),
		openai: NewOpenAIProvider(cfg.OpenAIAPIKey, cfg.OpenAIModel, cfg.AITimeout),
	}
}

// Status mengembalikan status kesiapan API key Gemini dan OpenAI tanpa membocorkan nilai key-nya.
func (m *Manager) Status() AIStatus {
	return AIStatus{
		GeminiReady:     m.gemini != nil && m.gemini.IsConfigured(),
		OpenAIReady:     m.openai != nil && m.openai.IsConfigured(),
		DefaultProvider: "gemini",
	}
}

// GetProvider memilih provider dari nama header `X-AI-Provider` (`gemini` atau `openai`, default `gemini`).
// Jika provider dipilih tetapi API key kosong, fungsi mengembalikan *ProviderError yang ramah (bukan panic).
func (m *Manager) GetProvider(name string) (AIProvider, error) {
	normalized := strings.ToLower(strings.TrimSpace(name))
	if normalized == "" {
		normalized = "gemini"
	}

	switch normalized {
	case "gemini":
		if m.gemini == nil || !m.gemini.IsConfigured() {
			return nil, &ProviderError{
				Code:       "AI_PROVIDER_NOT_CONFIGURED",
				Message:    "Provider Gemini dipilih, tetapi GEMINI_API_KEY belum diisi di file .env backend.",
				HTTPStatus: http.StatusBadRequest,
			}
		}
		return m.gemini, nil
	case "openai":
		if m.openai == nil || !m.openai.IsConfigured() {
			return nil, &ProviderError{
				Code:       "AI_PROVIDER_NOT_CONFIGURED",
				Message:    "Provider ChatGPT (OpenAI) dipilih, tetapi OPENAI_API_KEY belum diisi di file .env backend.",
				HTTPStatus: http.StatusBadRequest,
			}
		}
		return m.openai, nil
	default:
		return nil, &ProviderError{
			Code:       "UNSUPPORTED_AI_PROVIDER",
			Message:    fmt.Sprintf("Provider AI %q tidak dikenali. Gunakan 'gemini' atau 'openai'.", name),
			HTTPStatus: http.StatusBadRequest,
		}
	}
}
