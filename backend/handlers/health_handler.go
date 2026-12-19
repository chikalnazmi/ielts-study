package handlers

import (
	"net/http"

	"english-rw-backend/services"
	"github.com/gin-gonic/gin"
)

// HealthHandler bertugas menerima HTTP request dan memanggil HealthService.
type HealthHandler struct {
	service *services.HealthService
}

// NewHealthHandler menyuntikkan (inject) HealthService ke dalam HealthHandler.
func NewHealthHandler(service *services.HealthService) *HealthHandler {
	return &HealthHandler{service: service}
}

// GetHealth menangani endpoint GET /api/health.
// Parameter `c *gin.Context` adalah objek pusat dari Gin yang membawa seluruh data request
// (header, query, body, context pembatalan) sekaligus metode untuk mengirim response JSON.
func (h *HealthHandler) GetHealth(c *gin.Context) {
	result := h.service.CheckHealth(c.Request.Context())

	statusCode := http.StatusOK
	if result.Status != "ok" {
		statusCode = http.StatusServiceUnavailable
	}

	c.JSON(statusCode, result)
}
