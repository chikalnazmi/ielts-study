package handlers

import (
	"net/http"
	"strconv"
	"strings"

	"english-rw-backend/middleware"
	"english-rw-backend/services"
	"english-rw-backend/utils"
	"github.com/gin-gonic/gin"
)

// Catatan Mentor (Konsistensi Layer Handler):
// Handler kosakata (`VocabNoteHandler`) meneruskan request HTTP langsung ke `VocabNoteService`,
// lalu memakai ulang `respondGrammarError` di package yang sama agar mapping `*ai.ProviderError`,
// `ErrInvalidInput` (400), dan `ErrNotFound` (404) tetap seragam di seluruh aplikasi.

// VocabNoteHandler menangani HTTP request untuk Active Recall kosakata mandiri dari Estudyme.
type VocabNoteHandler struct {
	service *services.VocabNoteService
}

// NewVocabNoteHandler menyuntikkan VocabNoteService ke VocabNoteHandler.
func NewVocabNoteHandler(service *services.VocabNoteService) *VocabNoteHandler {
	return &VocabNoteHandler{service: service}
}

// CheckMeaning menangani POST /api/vocab-notes/check-meaning.
func (h *VocabNoteHandler) CheckMeaning(c *gin.Context) {
	var input services.CheckVocabMeaningInput
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_JSON", "Format JSON pengecekan arti kosakata tidak valid.")
		return
	}

	providerName := c.GetHeader("X-AI-Provider")
	result, err := h.service.CheckMeaning(c.Request.Context(), providerName, input)
	if err != nil {
		respondGrammarError(c, err, "VOCAB_MEANING_CHECK_FAILED")
		return
	}

	utils.JSONSuccess(c, http.StatusOK, result)
}

// CheckSentence menangani POST /api/vocab-notes/check-sentence (mode No-Spoiler Konteks + Grammar).
func (h *VocabNoteHandler) CheckSentence(c *gin.Context) {
	var input services.CheckVocabSentenceInput
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_JSON", "Format JSON pengecekan kalimat kosakata tidak valid.")
		return
	}

	providerName := c.GetHeader("X-AI-Provider")
	result, err := h.service.CheckSentence(c.Request.Context(), providerName, input)
	if err != nil {
		respondGrammarError(c, err, "VOCAB_SENTENCE_CHECK_FAILED")
		return
	}

	utils.JSONSuccess(c, http.StatusOK, result)
}

// CreateNote menangani POST /api/vocab-notes.
func (h *VocabNoteHandler) CreateNote(c *gin.Context) {
	var input services.CreateVocabNoteInput
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_JSON", "Format JSON catatan kosakata tidak valid.")
		return
	}

	if strings.TrimSpace(input.AIProvider) == "" && strings.TrimSpace(input.AIMeaningFeedback) != "" {
		input.AIProvider = strings.TrimSpace(c.GetHeader("X-AI-Provider"))
	}

	userID := middleware.GetUserID(c)
	created, err := h.service.CreateNote(c.Request.Context(), userID, input)
	if err != nil {
		respondGrammarError(c, err, "VOCAB_NOTE_CREATE_FAILED")
		return
	}

	utils.JSONSuccess(c, http.StatusCreated, created)
}

// ListNotes menangani GET /api/vocab-notes?date=YYYY-MM-DD&month=YYYY-MM&q=.
func (h *VocabNoteHandler) ListNotes(c *gin.Context) {
	dateFilter := c.Query("date")
	monthFilter := c.Query("month")
	searchQuery := c.Query("q")

	userID := middleware.GetUserID(c)
	resp, err := h.service.ListNotes(c.Request.Context(), userID, dateFilter, monthFilter, searchQuery)
	if err != nil {
		respondGrammarError(c, err, "VOCAB_NOTE_LIST_FAILED")
		return
	}

	utils.JSONSuccess(c, http.StatusOK, resp)
}

// AddSentence menangani POST /api/vocab-notes/:id/sentences.
func (h *VocabNoteHandler) AddSentence(c *gin.Context) {
	parsedID, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || parsedID == 0 {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_VOCAB_ID", "ID catatan kosakata harus berupa angka positif.")
		return
	}

	var input services.AddVocabSentenceInput
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_JSON", "Format JSON kalimat tambahan tidak valid.")
		return
	}

	userID := middleware.GetUserID(c)
	created, err := h.service.AddSentence(c.Request.Context(), userID, uint(parsedID), input.Sentence)
	if err != nil {
		respondGrammarError(c, err, "VOCAB_SENTENCE_ADD_FAILED")
		return
	}

	utils.JSONSuccess(c, http.StatusCreated, created)
}

// DeleteNote menangani DELETE /api/vocab-notes/:id.
func (h *VocabNoteHandler) DeleteNote(c *gin.Context) {
	parsedID, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || parsedID == 0 {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_VOCAB_ID", "ID catatan kosakata harus berupa angka positif.")
		return
	}

	userID := middleware.GetUserID(c)
	if err := h.service.DeleteNote(c.Request.Context(), userID, uint(parsedID)); err != nil {
		respondGrammarError(c, err, "VOCAB_NOTE_DELETE_FAILED")
		return
	}

	utils.JSONSuccess(c, http.StatusOK, gin.H{"deleted_id": uint(parsedID)})
}
