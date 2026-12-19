package handlers

import (
	"io"
	"net/http"
	"strconv"

	"english-rw-backend/middleware"
	"english-rw-backend/services"
	"english-rw-backend/utils"
	"github.com/gin-gonic/gin"
)

// DailyQuizHandler menangani HTTP endpoint Kuis Harian 10 Soal AI pada Referensi Grammar.
type DailyQuizHandler struct {
	service *services.DailyQuizService
}

// NewDailyQuizHandler menyuntikkan DailyQuizService ke DailyQuizHandler.
func NewDailyQuizHandler(service *services.DailyQuizService) *DailyQuizHandler {
	return &DailyQuizHandler{service: service}
}

// GetDailyQuiz menangani GET /api/grammar-ref/topics/:slug/daily-quiz?date=YYYY-MM-DD (0 AI call).
func (h *DailyQuizHandler) GetDailyQuiz(c *gin.Context) {
	slug := c.Param("slug")
	dateParam := c.Query("date")
	userID := middleware.GetUserID(c)

	resp, err := h.service.GetTodaySession(c.Request.Context(), userID, slug, dateParam)
	if err != nil {
		respondGrammarError(c, err, "DAILY_QUIZ_FETCH_FAILED")
		return
	}

	utils.JSONSuccess(c, http.StatusOK, resp)
}

// GenerateDailyQuiz menangani POST /api/grammar-ref/topics/:slug/daily-quiz/generate.
func (h *DailyQuizHandler) GenerateDailyQuiz(c *gin.Context) {
	slug := c.Param("slug")
	userID := middleware.GetUserID(c)
	providerName := c.GetHeader("X-AI-Provider")

	var input services.GenerateDailyQuizInput
	if err := c.ShouldBindJSON(&input); err != nil && err != io.EOF {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_JSON", "Format JSON permintaan generate kuis harian tidak valid.")
		return
	}

	resp, err := h.service.GenerateSession(c.Request.Context(), userID, providerName, slug, input)
	if err != nil {
		respondGrammarError(c, err, "DAILY_QUIZ_GENERATE_FAILED")
		return
	}

	utils.JSONSuccess(c, http.StatusCreated, resp)
}

// AnswerQuestion menangani POST /api/grammar-ref/daily-quiz/questions/:questionId/answer.
func (h *DailyQuizHandler) AnswerQuestion(c *gin.Context) {
	parsedID, err := strconv.ParseUint(c.Param("questionId"), 10, 64)
	if err != nil || parsedID == 0 {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_QUESTION_ID", "ID soal kuis harian harus berupa angka positif.")
		return
	}

	var input services.AnswerDailyQuizInput
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_JSON", "Format JSON jawaban kuis tidak valid.")
		return
	}

	userID := middleware.GetUserID(c)
	resp, err := h.service.AnswerQuestion(c.Request.Context(), userID, uint(parsedID), input)
	if err != nil {
		respondGrammarError(c, err, "DAILY_QUIZ_ANSWER_FAILED")
		return
	}

	utils.JSONSuccess(c, http.StatusOK, resp)
}

// SaveToError menangani POST /api/grammar-ref/daily-quiz/questions/:questionId/save-to-error.
func (h *DailyQuizHandler) SaveToError(c *gin.Context) {
	parsedID, err := strconv.ParseUint(c.Param("questionId"), 10, 64)
	if err != nil || parsedID == 0 {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_QUESTION_ID", "ID soal kuis harian harus berupa angka positif.")
		return
	}

	var input services.SaveQuizToErrorInput
	if err := c.ShouldBindJSON(&input); err != nil && err != io.EOF {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_JSON", "Format JSON penyimpanan Error Insights tidak valid.")
		return
	}

	userID := middleware.GetUserID(c)
	resp, err := h.service.SaveQuestionToErrorInsight(c.Request.Context(), userID, uint(parsedID), input)
	if err != nil {
		respondGrammarError(c, err, "DAILY_QUIZ_SAVE_ERROR_FAILED")
		return
	}

	status := http.StatusCreated
	if resp.AlreadySaved {
		status = http.StatusOK
	}
	utils.JSONSuccess(c, status, resp)
}
