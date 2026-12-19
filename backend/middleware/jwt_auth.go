package middleware

import (
	"net/http"
	"strings"

	"english-rw-backend/models"
	"english-rw-backend/services"
	"english-rw-backend/utils"
	"github.com/gin-gonic/gin"
)

// Catatan Mentor (Gin Context Storage `c.Set` & `c.Get`):
// Saat middleware berhasil memvalidasi token `Authorization: Bearer <token>`,
// kita menaruh objek `*models.User` ke dalam `gin.Context` menggunakan `c.Set`.
// Dengan begitu, semua Handler di belakangnya cukup memanggil `middleware.GetUserID(c)`
// untuk mengunci query database hanya ke milik user yang sedang login!

const (
	ctxUserKey   = "auth_user"
	ctxUserIDKey = "auth_user_id"
)

// JWTAuthMiddleware memverifikasi header Authorization: Bearer <token> dan menyimpan user aktif ke Gin context.
func JWTAuthMiddleware(authService *services.AuthService) gin.HandlerFunc {
	return func(c *gin.Context) {
		if c.Request.Method == http.MethodOptions {
			c.Next()
			return
		}

		authHeader := strings.TrimSpace(c.GetHeader("Authorization"))
		if authHeader == "" || !strings.HasPrefix(strings.ToLower(authHeader), "bearer ") {
			utils.JSONError(c, http.StatusUnauthorized, "AUTH_REQUIRED", "Silakan login terlebih dahulu.")
			c.Abort()
			return
		}

		rawToken := strings.TrimSpace(authHeader[7:])
		user, err := authService.VerifyToken(c.Request.Context(), rawToken)
		if err != nil {
			utils.JSONError(c, http.StatusUnauthorized, "INVALID_TOKEN", "Sesi login telah berakhir atau tidak valid. Silakan login kembali.")
			c.Abort()
			return
		}

		c.Set(ctxUserKey, user)
		c.Set(ctxUserIDKey, user.ID)
		c.Next()
	}
}

// AdminOnlyMiddleware memastikan hanya user ber-role "admin" (seperti chikalnazmi) yang bisa mengakses endpoint.
func AdminOnlyMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		user := GetCurrentUser(c)
		if user == nil || user.Role != "admin" {
			utils.JSONError(c, http.StatusForbidden, "ADMIN_ONLY", "Fitur ini hanya dapat diakses oleh Admin.")
			c.Abort()
			return
		}
		c.Next()
	}
}

// GetUserID mengambil ID user yang sedang login dari Gin context.
func GetUserID(c *gin.Context) uint {
	if val, exists := c.Get(ctxUserIDKey); exists {
		if id, ok := val.(uint); ok {
			return id
		}
	}
	return 0
}

// GetCurrentUser mengambil struct *models.User yang sedang login dari Gin context.
func GetCurrentUser(c *gin.Context) *models.User {
	if val, exists := c.Get(ctxUserKey); exists {
		if u, ok := val.(*models.User); ok {
			return u
		}
	}
	return nil
}
