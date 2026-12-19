package handlers

import (
	"errors"
	"net/http"
	"strconv"

	"english-rw-backend/middleware"
	"english-rw-backend/services"
	"english-rw-backend/utils"
	"github.com/gin-gonic/gin"
)

// DashboardHandler menangani HTTP request untuk Target Harian, Summary Dashboard, dan Progress Harian.
type DashboardHandler struct {
	service *services.DashboardService
}

// NewDashboardHandler menyuntikkan DashboardService ke DashboardHandler.
func NewDashboardHandler(service *services.DashboardService) *DashboardHandler {
	return &DashboardHandler{service: service}
}

// GetTargets menangani GET /api/targets.
func (h *DashboardHandler) GetTargets(c *gin.Context) {
	userID := middleware.GetUserID(c)
	target, err := h.service.GetOrCreateTargets(c.Request.Context(), userID)
	if err != nil {
		utils.JSONError(c, http.StatusInternalServerError, "TARGET_FETCH_FAILED", err.Error())
		return
	}
	utils.JSONSuccess(c, http.StatusOK, target)
}

// UpdateTargets menangani PUT /api/targets.
func (h *DashboardHandler) UpdateTargets(c *gin.Context) {
	var input services.UpdateTargetInput
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_JSON", "Format JSON target harian tidak valid.")
		return
	}

	userID := middleware.GetUserID(c)
	updated, err := h.service.UpdateTargets(c.Request.Context(), userID, input)
	if err != nil {
		if errors.Is(err, services.ErrInvalidInput) {
			utils.JSONError(c, http.StatusBadRequest, "INVALID_TARGET_INPUT", err.Error())
			return
		}
		utils.JSONError(c, http.StatusInternalServerError, "TARGET_UPDATE_FAILED", err.Error())
		return
	}

	utils.JSONSuccess(c, http.StatusOK, updated)
}

// GetSummary menangani GET /api/dashboard/summary?range=daily|weekly|monthly&date=YYYY-MM-DD.
func (h *DashboardHandler) GetSummary(c *gin.Context) {
	rangeParam := c.Query("range")
	dateParam := c.Query("date")
	todayParam := c.Query("today")

	userID := middleware.GetUserID(c)
	summary, err := h.service.GetSummary(c.Request.Context(), userID, rangeParam, dateParam, todayParam)
	if err != nil {
		if errors.Is(err, services.ErrInvalidInput) {
			utils.JSONError(c, http.StatusBadRequest, "INVALID_QUERY_PARAM", err.Error())
			return
		}
		utils.JSONError(c, http.StatusInternalServerError, "SUMMARY_FETCH_FAILED", err.Error())
		return
	}

	utils.JSONSuccess(c, http.StatusOK, summary)
}

// ListProgress menangani GET /api/progress.
func (h *DashboardHandler) ListProgress(c *gin.Context) {
	userID := middleware.GetUserID(c)
	logs, err := h.service.ListProgressLogs(c.Request.Context(), userID)
	if err != nil {
		utils.JSONError(c, http.StatusInternalServerError, "PROGRESS_FETCH_FAILED", err.Error())
		return
	}
	utils.JSONSuccess(c, http.StatusOK, logs)
}

// AppendProgress menangani POST /api/progress/append dengan logika akumulasi (append, bukan overwrite).
func (h *DashboardHandler) AppendProgress(c *gin.Context) {
	var input services.AppendProgressInput
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_JSON", "Format JSON catatan progress tidak valid.")
		return
	}

	userID := middleware.GetUserID(c)
	saved, err := h.service.AppendProgress(c.Request.Context(), userID, input)
	if err != nil {
		if errors.Is(err, services.ErrInvalidInput) {
			utils.JSONError(c, http.StatusBadRequest, "INVALID_PROGRESS_INPUT", err.Error())
			return
		}
		utils.JSONError(c, http.StatusInternalServerError, "PROGRESS_SAVE_FAILED", err.Error())
		return
	}

	utils.JSONSuccess(c, http.StatusOK, saved)
}

// DeleteProgressItem menangani DELETE /api/progress/items/:itemId.
func (h *DashboardHandler) DeleteProgressItem(c *gin.Context) {
	rawID := c.Param("itemId")
	itemID, err := strconv.ParseUint(rawID, 10, 64)
	if err != nil || itemID == 0 {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_ITEM_ID", "ID item progress tidak valid.")
		return
	}

	userID := middleware.GetUserID(c)
	if err := h.service.DeleteProgressItem(c.Request.Context(), userID, uint(itemID)); err != nil {
		if errors.Is(err, services.ErrNotFound) {
			utils.JSONError(c, http.StatusNotFound, "ITEM_NOT_FOUND", err.Error())
			return
		}
		utils.JSONError(c, http.StatusInternalServerError, "ITEM_DELETE_FAILED", err.Error())
		return
	}

	utils.JSONSuccess(c, http.StatusOK, gin.H{"deleted_id": itemID})
}
