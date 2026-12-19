package handlers

import (
	"net/http"

	"english-rw-backend/services/ai"
	"english-rw-backend/utils"
	"github.com/gin-gonic/gin"
)

// AIHandler menangani endpoint status & utilitas Multi-AI.
type AIHandler struct {
	manager *ai.Manager
}

// NewAIHandler menyuntikkan ai.Manager ke AIHandler.
func NewAIHandler(manager *ai.Manager) *AIHandler {
	return &AIHandler{manager: manager}
}

// GetStatus menangani GET /api/ai/status untuk memberi tahu frontend provider mana saja yang siap dipakai.
func (h *AIHandler) GetStatus(c *gin.Context) {
	utils.JSONSuccess(c, http.StatusOK, h.manager.Status())
}
