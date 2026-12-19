package middleware

import (
	"crypto/subtle"
	"net/http"
	"strings"

	"english-rw-backend/utils"
	"github.com/gin-gonic/gin"
)

// Catatan Mentor (Gin Middleware & Constant-Time Comparison):
// 1. Di Gin, middleware bekerja seperti "penjaga gerbang" sebelum request menyentuh Handler.
//    - Jika syarat terpenuhi, kita memanggil `c.Next()` agar request diteruskan ke endpoint tujuan.
//    - Jika ditolak, kita mengirim JSON error lalu WAJIB memanggil `c.Abort()` supaya Gin berhenti
//      dan tidak mengeksekusi handler di belakangnya.
// 2. Kita membandingkan PIN memakai `subtle.ConstantTimeCompare` (bukan operator `==` biasa)
//    agar waktu eksekusinya selalu konstan dan aman dari *timing attack*.

// PinAuthMiddleware mewajibkan header X-App-Pin pada seluruh rute /api/* apabila APP_ACCESS_PIN terisi.
// Jika APP_ACCESS_PIN kosong (misalnya saat dev lokal), pengecekan dilewati agar tetap praktis.
func PinAuthMiddleware(expectedPin string) gin.HandlerFunc {
	requiredPin := strings.TrimSpace(expectedPin)

	return func(c *gin.Context) {
		// Selalu izinkan request preflight CORS dari browser.
		if c.Request.Method == http.MethodOptions {
			c.Next()
			return
		}

		// Mode dev lokal tanpa PIN: langsung loloskan seluruh request.
		if requiredPin == "" {
			c.Next()
			return
		}

		// Kecualikan endpoint publik /api/health dan /api/auth/verify-pin.
		reqPath := c.Request.URL.Path
		if (c.Request.Method == http.MethodGet || c.Request.Method == http.MethodHead) && reqPath == "/api/health" {
			c.Next()
			return
		}
		if c.Request.Method == http.MethodPost && reqPath == "/api/auth/verify-pin" {
			c.Next()
			return
		}

		providedPin := strings.TrimSpace(c.GetHeader("X-App-Pin"))
		if !ConstantTimePinMatch(providedPin, requiredPin) {
			utils.JSONError(c, http.StatusUnauthorized, "PIN_REQUIRED", "Akses memerlukan PIN pribadi yang valid.")
			c.Abort()
			return
		}

		c.Next()
	}
}

// ConstantTimePinMatch membandingkan dua PIN dengan waktu konstan agar tahan terhadap timing attack.
func ConstantTimePinMatch(provided, expected string) bool {
	if expected == "" {
		return true
	}
	if len(provided) != len(expected) {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(provided), []byte(expected)) == 1
}
