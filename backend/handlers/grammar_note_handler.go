package handlers

import (
	"errors"
	"net/http"
	"strconv"
	"strings"

	"english-rw-backend/middleware"
	"english-rw-backend/services"
	"english-rw-backend/services/ai"
	"english-rw-backend/utils"
	"github.com/gin-gonic/gin"
)

// Catatan Mentor (`errors.As` vs `errors.Is` di Go):
// - `errors.Is(err, services.ErrNotFound)` mencocokkan nilai error statis (sentinel error).
// - `errors.As(err, &provErr)` mengekstrak *struct error* konkret (`*ai.ProviderError`)
//   dari rantai error agar kita bisa membaca field di dalamnya seperti `provErr.HTTPStatus` dan `provErr.Code`.

// GrammarNoteHandler menangani HTTP request untuk Active Recall Grammar Notes dan Referensi Kurikulum A1.
type GrammarNoteHandler struct {
	service *services.GrammarNoteService
}

// NewGrammarNoteHandler menyuntikkan GrammarNoteService ke GrammarNoteHandler.
func NewGrammarNoteHandler(service *services.GrammarNoteService) *GrammarNoteHandler {
	return &GrammarNoteHandler{service: service}
}

// CheckRule menangani POST /api/grammar-notes/check-rule.
func (h *GrammarNoteHandler) CheckRule(c *gin.Context) {
	var input services.CheckGrammarRuleInput
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_JSON", "Format JSON pengecekan rumus grammar tidak valid.")
		return
	}

	providerName := c.GetHeader("X-AI-Provider")
	result, err := h.service.CheckRule(c.Request.Context(), providerName, input)
	if err != nil {
		respondGrammarError(c, err, "GRAMMAR_RULE_CHECK_FAILED")
		return
	}

	utils.JSONSuccess(c, http.StatusOK, result)
}

// CheckSentence menangani POST /api/grammar-notes/check-sentence (mode No-Spoiler).
func (h *GrammarNoteHandler) CheckSentence(c *gin.Context) {
	var input services.CheckGrammarSentenceInput
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_JSON", "Format JSON pengecekan kalimat latihan tidak valid.")
		return
	}

	providerName := c.GetHeader("X-AI-Provider")
	result, err := h.service.CheckSentence(c.Request.Context(), providerName, input)
	if err != nil {
		respondGrammarError(c, err, "GRAMMAR_SENTENCE_CHECK_FAILED")
		return
	}

	utils.JSONSuccess(c, http.StatusOK, result)
}

// CreateNote menangani POST /api/grammar-notes.
func (h *GrammarNoteHandler) CreateNote(c *gin.Context) {
	var input services.CreateGrammarNoteInput
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_JSON", "Format JSON catatan grammar tidak valid.")
		return
	}

	// Hanya catat nama provider dari header jika memang ada feedback AI yang tersimpan.
	if strings.TrimSpace(input.AIProvider) == "" && strings.TrimSpace(input.AIRuleFeedback) != "" {
		input.AIProvider = strings.TrimSpace(c.GetHeader("X-AI-Provider"))
	}

	userID := middleware.GetUserID(c)
	created, err := h.service.CreateNote(c.Request.Context(), userID, input)
	if err != nil {
		respondGrammarError(c, err, "GRAMMAR_NOTE_CREATE_FAILED")
		return
	}

	utils.JSONSuccess(c, http.StatusCreated, created)
}

// ListNotes menangani GET /api/grammar-notes?date=YYYY-MM-DD&month=YYYY-MM.
func (h *GrammarNoteHandler) ListNotes(c *gin.Context) {
	dateFilter := c.Query("date")
	monthFilter := c.Query("month")

	userID := middleware.GetUserID(c)
	resp, err := h.service.ListNotes(c.Request.Context(), userID, dateFilter, monthFilter)
	if err != nil {
		respondGrammarError(c, err, "GRAMMAR_NOTE_LIST_FAILED")
		return
	}

	utils.JSONSuccess(c, http.StatusOK, resp)
}

// AddSentence menangani POST /api/grammar-notes/:id/sentences.
func (h *GrammarNoteHandler) AddSentence(c *gin.Context) {
	idParam := c.Param("id")
	parsedID, err := strconv.ParseUint(idParam, 10, 64)
	if err != nil || parsedID == 0 {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_NOTE_ID", "ID catatan grammar harus berupa angka positif.")
		return
	}

	var input services.AddGrammarSentenceInput
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_JSON", "Format JSON kalimat tambahan tidak valid.")
		return
	}

	userID := middleware.GetUserID(c)
	created, err := h.service.AddSentence(c.Request.Context(), userID, uint(parsedID), input.Sentence)
	if err != nil {
		respondGrammarError(c, err, "GRAMMAR_SENTENCE_ADD_FAILED")
		return
	}

	utils.JSONSuccess(c, http.StatusCreated, created)
}

// DeleteNote menangani DELETE /api/grammar-notes/:id.
func (h *GrammarNoteHandler) DeleteNote(c *gin.Context) {
	idParam := c.Param("id")
	parsedID, err := strconv.ParseUint(idParam, 10, 64)
	if err != nil || parsedID == 0 {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_NOTE_ID", "ID catatan grammar harus berupa angka positif.")
		return
	}

	userID := middleware.GetUserID(c)
	if err := h.service.DeleteNote(c.Request.Context(), userID, uint(parsedID)); err != nil {
		respondGrammarError(c, err, "GRAMMAR_NOTE_DELETE_FAILED")
		return
	}

	utils.JSONSuccess(c, http.StatusOK, gin.H{"deleted_id": uint(parsedID)})
}

// ListReferenceTopics menangani GET /api/grammar-ref/topics (read-only kurikulum A1).
func (h *GrammarNoteHandler) ListReferenceTopics(c *gin.Context) {
	topics, err := h.service.ListReferenceTopics(c.Request.Context())
	if err != nil {
		respondGrammarError(c, err, "GRAMMAR_REF_LIST_FAILED")
		return
	}

	utils.JSONSuccess(c, http.StatusOK, topics)
}

// GetReferenceTopic menangani GET /api/grammar-ref/topics/:slug (read-only detail topik A1).
func (h *GrammarNoteHandler) GetReferenceTopic(c *gin.Context) {
	slug := c.Param("slug")
	topic, err := h.service.GetReferenceTopicBySlug(c.Request.Context(), slug)
	if err != nil {
		respondGrammarError(c, err, "GRAMMAR_REF_DETAIL_FAILED")
		return
	}

	utils.JSONSuccess(c, http.StatusOK, topic)
}

func respondGrammarError(c *gin.Context, err error, fallbackCode string) {
	var provErr *ai.ProviderError
	if errors.As(err, &provErr) {
		utils.JSONError(c, provErr.HTTPStatus, provErr.Code, provErr.Message)
		return
	}
	if errors.Is(err, services.ErrInvalidInput) {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_INPUT", err.Error())
		return
	}
	if errors.Is(err, services.ErrNotFound) {
		utils.JSONError(c, http.StatusNotFound, "NOT_FOUND", err.Error())
		return
	}
	utils.JSONError(c, http.StatusInternalServerError, fallbackCode, err.Error())
}
