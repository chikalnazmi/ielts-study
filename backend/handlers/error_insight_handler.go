package handlers

import (
	"errors"
	"io"
	"net/http"
	"strconv"
	"strings"

	"english-rw-backend/middleware"
	"english-rw-backend/services"
	"english-rw-backend/utils"
	"github.com/gin-gonic/gin"
)

// Catatan Mentor (Streaming Multipart Reader untuk 100% In-Memory OCR):
// Mengapa kita memakai `c.Request.MultipartReader()` alih-alih `c.FormFile()` atau `c.SaveUploadedFile()`?
// Karena `ParseMultipartForm` bawaan HTTP bisa menyimpan file sementara ke folder temp di disk OS (`os.TempDir()`),
// apalagi jika ukuran payload melewati batas memori default.
// Dengan `MultipartReader()`, kita membaca tiap bagian (`part`) langsung sebagai aliran byte di RAM
// memakai `io.ReadAll(io.LimitReader(...))`, mengirim slice byte ke AI, lalu langsung membuangnya tanpa
// menyentuh harddisk maupun database!

// ErrorInsightHandler menangani HTTP request untuk bedah soal OCR in-memory, grafik pola, & catatan refleksi.
type ErrorInsightHandler struct {
	service *services.ErrorInsightService
}

// NewErrorInsightHandler menyuntikkan ErrorInsightService ke ErrorInsightHandler.
func NewErrorInsightHandler(service *services.ErrorInsightService) *ErrorInsightHandler {
	return &ErrorInsightHandler{service: service}
}

// Analyze menangani POST /api/errors/analyze (multipart/form-data OCR in-memory ATAU application/json teks).
func (h *ErrorInsightHandler) Analyze(c *gin.Context) {
	// Batas total body HTTP 6MB (5MB gambar + ruang aman boundary & field teks).
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 6<<20)

	var input services.AnalyzeErrorInput
	contentType := strings.ToLower(c.GetHeader("Content-Type"))

	if strings.HasPrefix(contentType, "multipart/form-data") {
		mr, err := c.Request.MultipartReader()
		if err != nil {
			utils.JSONError(c, http.StatusBadRequest, "INVALID_MULTIPART", "Format unggahan multipart tidak valid.")
			return
		}

		for {
			part, err := mr.NextPart()
			if errors.Is(err, io.EOF) {
				break
			}
			if err != nil {
				var maxErr *http.MaxBytesError
				if errors.As(err, &maxErr) {
					utils.JSONError(c, http.StatusBadRequest, "IMAGE_TOO_LARGE", "Ukuran unggahan melebihi batas maksimal 5MB.")
					return
				}
				utils.JSONError(c, http.StatusBadRequest, "INVALID_MULTIPART_PART", "Gagal membaca aliran data screenshot di memori.")
				return
			}

			fieldName := part.FormName()
			switch fieldName {
			case "image":
				data, readErr := io.ReadAll(io.LimitReader(part, services.MaxOCRImageBytes+1))
				_ = part.Close()
				if readErr != nil {
					var maxErr *http.MaxBytesError
					if errors.As(readErr, &maxErr) {
						utils.JSONError(c, http.StatusBadRequest, "IMAGE_TOO_LARGE", "Ukuran gambar screenshot maksimal 5MB.")
						return
					}
					utils.JSONError(c, http.StatusBadRequest, "IMAGE_READ_FAILED", "Gagal membaca gambar screenshot di memori.")
					return
				}
				if len(data) > services.MaxOCRImageBytes {
					utils.JSONError(c, http.StatusBadRequest, "IMAGE_TOO_LARGE", "Ukuran gambar screenshot maksimal 5MB.")
					return
				}
				if len(data) > 0 {
					input.ImageBytes = data
				}
			case "question_text":
				textBytes, readErr := io.ReadAll(io.LimitReader(part, 64<<10))
				_ = part.Close()
				if readErr == nil {
					input.ManualQuestion = string(textBytes)
				}
			case "user_wrong_answer":
				textBytes, readErr := io.ReadAll(io.LimitReader(part, 16<<10))
				_ = part.Close()
				if readErr == nil {
					input.ManualWrongAnswer = string(textBytes)
				}
			case "correct_answer":
				textBytes, readErr := io.ReadAll(io.LimitReader(part, 16<<10))
				_ = part.Close()
				if readErr == nil {
					input.ManualCorrectAnswer = string(textBytes)
				}
			default:
				_ = part.Close()
			}
		}
	} else {
		if err := c.ShouldBindJSON(&input); err != nil {
			utils.JSONError(c, http.StatusBadRequest, "INVALID_JSON", "Format JSON bedah soal tidak valid.")
			return
		}
	}

	providerName := c.GetHeader("X-AI-Provider")
	result, err := h.service.AnalyzeError(c.Request.Context(), providerName, input)
	if err != nil {
		respondGrammarError(c, err, "ERROR_ANALYZE_FAILED")
		return
	}

	utils.JSONSuccess(c, http.StatusOK, result)
}

// CheckSentence menangani POST /api/errors/check-sentence (mode No-Spoiler).
func (h *ErrorInsightHandler) CheckSentence(c *gin.Context) {
	var input services.CheckErrorSentenceInput
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_JSON", "Format JSON pengecekan kalimat tidak valid.")
		return
	}

	providerName := c.GetHeader("X-AI-Provider")
	result, err := h.service.CheckSentence(c.Request.Context(), providerName, input)
	if err != nil {
		respondGrammarError(c, err, "ERROR_SENTENCE_CHECK_FAILED")
		return
	}

	utils.JSONSuccess(c, http.StatusOK, result)
}

// Create menangani POST /api/errors (menyimpan refleksi teks tanpa file gambar).
func (h *ErrorInsightHandler) Create(c *gin.Context) {
	var input services.CreateErrorInsightInput
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_JSON", "Format JSON catatan refleksi tidak valid.")
		return
	}

	if strings.TrimSpace(input.AIProvider) == "" && strings.TrimSpace(input.AIExplanation) != "" {
		input.AIProvider = strings.TrimSpace(c.GetHeader("X-AI-Provider"))
	}

	userID := middleware.GetUserID(c)
	created, err := h.service.CreateInsight(c.Request.Context(), userID, input)
	if err != nil {
		respondGrammarError(c, err, "ERROR_INSIGHT_CREATE_FAILED")
		return
	}

	utils.JSONSuccess(c, http.StatusCreated, created)
}

// List menangani GET /api/errors?date=YYYY-MM-DD&category=&month=YYYY-MM&today=YYYY-MM-DD.
func (h *ErrorInsightHandler) List(c *gin.Context) {
	dateFilter := c.Query("date")
	categoryFilter := c.Query("category")
	monthFilter := c.Query("month")
	todayParam := c.Query("today")

	userID := middleware.GetUserID(c)
	resp, err := h.service.ListInsights(c.Request.Context(), userID, dateFilter, categoryFilter, monthFilter, todayParam)
	if err != nil {
		respondGrammarError(c, err, "ERROR_INSIGHT_LIST_FAILED")
		return
	}

	utils.JSONSuccess(c, http.StatusOK, resp)
}

// AddSentence menangani POST /api/errors/:id/sentences.
func (h *ErrorInsightHandler) AddSentence(c *gin.Context) {
	parsedID, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || parsedID == 0 {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_INSIGHT_ID", "ID catatan refleksi harus berupa angka positif.")
		return
	}

	var input services.AddErrorSentenceInput
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_JSON", "Format JSON kalimat tambahan tidak valid.")
		return
	}

	userID := middleware.GetUserID(c)
	providerName := c.GetHeader("X-AI-Provider")
	created, err := h.service.AddSentence(c.Request.Context(), userID, providerName, uint(parsedID), input)
	if err != nil {
		respondGrammarError(c, err, "ERROR_SENTENCE_ADD_FAILED")
		return
	}

	utils.JSONSuccess(c, http.StatusCreated, created)
}

// Update menangani PATCH /api/errors/:id.
func (h *ErrorInsightHandler) Update(c *gin.Context) {
	parsedID, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || parsedID == 0 {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_INSIGHT_ID", "ID catatan refleksi harus berupa angka positif.")
		return
	}

	var input services.UpdateErrorInsightInput
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_JSON", "Format JSON pembaruan refleksi tidak valid.")
		return
	}

	userID := middleware.GetUserID(c)
	updated, err := h.service.UpdateInsight(c.Request.Context(), userID, uint(parsedID), input)
	if err != nil {
		respondGrammarError(c, err, "ERROR_INSIGHT_UPDATE_FAILED")
		return
	}

	utils.JSONSuccess(c, http.StatusOK, updated)
}

// Delete menangani DELETE /api/errors/:id.
func (h *ErrorInsightHandler) Delete(c *gin.Context) {
	parsedID, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || parsedID == 0 {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_INSIGHT_ID", "ID catatan refleksi harus berupa angka positif.")
		return
	}

	userID := middleware.GetUserID(c)
	if err := h.service.DeleteInsight(c.Request.Context(), userID, uint(parsedID)); err != nil {
		respondGrammarError(c, err, "ERROR_INSIGHT_DELETE_FAILED")
		return
	}

	utils.JSONSuccess(c, http.StatusOK, gin.H{"deleted_id": uint(parsedID)})
}
