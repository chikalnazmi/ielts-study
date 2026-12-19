package handlers

import (
	"errors"
	"net/http"
	"strconv"
	"strings"

	"english-rw-backend/middleware"
	"english-rw-backend/services"
	"english-rw-backend/utils"
	"github.com/gin-gonic/gin"
)

// VerifyPinInput menampung PIN yang dikirim user (tetap disediakan untuk kompatibilitas).
type VerifyPinInput struct {
	Pin string `json:"pin"`
}

// VerifyPinResponse memberi tahu frontend apakah backend mewajibkan PIN dan apakah PIN valid.
type VerifyPinResponse struct {
	PinRequired   bool `json:"pin_required"`
	Authenticated bool `json:"authenticated"`
}

// AuthHandler menangani Login, Registrasi, Profil User Aktif, serta Manajemen User oleh Admin.
type AuthHandler struct {
	authService *services.AuthService
	expectedPin string
}

// NewAuthHandler membuat AuthHandler dengan AuthService dan PIN opsional dari Config.
func NewAuthHandler(authService *services.AuthService, expectedPin string) *AuthHandler {
	return &AuthHandler{
		authService: authService,
		expectedPin: strings.TrimSpace(expectedPin),
	}
}

// Register menangani POST /api/auth/register (cukup nama, username, password).
func (h *AuthHandler) Register(c *gin.Context) {
	var input services.RegisterInput
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_JSON", "Format data pendaftaran tidak valid.")
		return
	}

	res, err := h.authService.Register(c.Request.Context(), input)
	if err != nil {
		respondAuthError(c, err, "REGISTER_FAILED")
		return
	}

	utils.JSONSuccess(c, http.StatusCreated, res)
}

// Login menangani POST /api/auth/login (cukup username & password).
func (h *AuthHandler) Login(c *gin.Context) {
	var input services.LoginInput
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_JSON", "Format data login tidak valid.")
		return
	}

	res, err := h.authService.Login(c.Request.Context(), input)
	if err != nil {
		respondAuthError(c, err, "LOGIN_FAILED")
		return
	}

	utils.JSONSuccess(c, http.StatusOK, res)
}

// Me menangani GET /api/auth/me untuk mengecek user yang sedang login.
func (h *AuthHandler) Me(c *gin.Context) {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		utils.JSONError(c, http.StatusUnauthorized, "AUTH_REQUIRED", "Silakan login terlebih dahulu.")
		return
	}
	utils.JSONSuccess(c, http.StatusOK, user)
}

// AdminListUsers menangani GET /api/admin/users (khusus admin).
func (h *AuthHandler) AdminListUsers(c *gin.Context) {
	users, err := h.authService.ListUsersWithStats(c.Request.Context())
	if err != nil {
		respondAuthError(c, err, "ADMIN_USER_LIST_FAILED")
		return
	}
	utils.JSONSuccess(c, http.StatusOK, users)
}

// AdminCreateUser menangani POST /api/admin/users (khusus admin).
func (h *AuthHandler) AdminCreateUser(c *gin.Context) {
	var input services.AdminCreateUserInput
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_JSON", "Format JSON tambah user tidak valid.")
		return
	}

	user, err := h.authService.AdminCreateUser(c.Request.Context(), input)
	if err != nil {
		respondAuthError(c, err, "ADMIN_USER_CREATE_FAILED")
		return
	}
	utils.JSONSuccess(c, http.StatusCreated, user)
}

// AdminUpdateUser menangani PATCH /api/admin/users/:id (khusus admin — ubah nama/role/reset password).
func (h *AuthHandler) AdminUpdateUser(c *gin.Context) {
	parsedID, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || parsedID == 0 {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_USER_ID", "ID user harus berupa angka positif.")
		return
	}

	var input services.AdminUpdateUserInput
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_JSON", "Format JSON pembaruan user tidak valid.")
		return
	}

	actorID := middleware.GetUserID(c)
	updated, err := h.authService.AdminUpdateUser(c.Request.Context(), actorID, uint(parsedID), input)
	if err != nil {
		respondAuthError(c, err, "ADMIN_USER_UPDATE_FAILED")
		return
	}
	utils.JSONSuccess(c, http.StatusOK, updated)
}

// AdminDeleteUser menangani DELETE /api/admin/users/:id (khusus admin).
func (h *AuthHandler) AdminDeleteUser(c *gin.Context) {
	parsedID, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || parsedID == 0 {
		utils.JSONError(c, http.StatusBadRequest, "INVALID_USER_ID", "ID user harus berupa angka positif.")
		return
	}

	actorID := middleware.GetUserID(c)
	if err := h.authService.AdminDeleteUser(c.Request.Context(), actorID, uint(parsedID)); err != nil {
		respondAuthError(c, err, "ADMIN_USER_DELETE_FAILED")
		return
	}
	utils.JSONSuccess(c, http.StatusOK, gin.H{"deleted_id": uint(parsedID)})
}

// VerifyPin menangani POST /api/auth/verify-pin.
func (h *AuthHandler) VerifyPin(c *gin.Context) {
	if h.expectedPin == "" {
		utils.JSONSuccess(c, http.StatusOK, VerifyPinResponse{
			PinRequired:   false,
			Authenticated: true,
		})
		return
	}

	var input VerifyPinInput
	_ = c.ShouldBindJSON(&input)

	candidate := strings.TrimSpace(input.Pin)
	if candidate == "" {
		candidate = strings.TrimSpace(c.GetHeader("X-App-Pin"))
	}

	if !middleware.ConstantTimePinMatch(candidate, h.expectedPin) {
		utils.JSONError(c, http.StatusUnauthorized, "INVALID_PIN", "PIN akses tidak sesuai. Silakan coba lagi.")
		return
	}

	utils.JSONSuccess(c, http.StatusOK, VerifyPinResponse{
		PinRequired:   true,
		Authenticated: true,
	})
}

func respondAuthError(c *gin.Context, err error, fallbackCode string) {
	switch {
	case errors.Is(err, services.ErrUnauthorized):
		utils.JSONError(c, http.StatusUnauthorized, "INVALID_CREDENTIALS", err.Error())
	case errors.Is(err, services.ErrConflict):
		utils.JSONError(c, http.StatusConflict, "USERNAME_TAKEN", err.Error())
	case errors.Is(err, services.ErrForbidden):
		utils.JSONError(c, http.StatusForbidden, "FORBIDDEN", err.Error())
	case errors.Is(err, services.ErrInvalidInput):
		utils.JSONError(c, http.StatusBadRequest, "INVALID_INPUT", err.Error())
	case errors.Is(err, services.ErrNotFound):
		utils.JSONError(c, http.StatusNotFound, "NOT_FOUND", err.Error())
	default:
		utils.JSONError(c, http.StatusInternalServerError, fallbackCode, err.Error())
	}
}
