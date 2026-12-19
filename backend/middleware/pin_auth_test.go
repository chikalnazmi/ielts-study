package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
)

func setupPinTestRouter(expectedPin string) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	api := r.Group("/api")
	api.Use(PinAuthMiddleware(expectedPin))
	{
		api.GET("/health", func(c *gin.Context) {
			c.JSON(http.StatusOK, gin.H{"status": "ok"})
		})
		api.POST("/auth/verify-pin", func(c *gin.Context) {
			c.JSON(http.StatusOK, gin.H{"ok": true})
		})
		api.GET("/targets", func(c *gin.Context) {
			c.JSON(http.StatusOK, gin.H{"data": "protected"})
		})
	}
	return r
}

func TestPinAuthMiddleware_EmptyPinDevMode(t *testing.T) {
	r := setupPinTestRouter("")

	req := httptest.NewRequest(http.MethodGet, "/api/targets", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 when APP_ACCESS_PIN is empty, got %d", w.Code)
	}
}

func TestPinAuthMiddleware_WithPin(t *testing.T) {
	r := setupPinTestRouter("123456")

	// 1. /api/health wajib selalu terbuka tanpa PIN
	reqHealth := httptest.NewRequest(http.MethodGet, "/api/health", nil)
	wHealth := httptest.NewRecorder()
	r.ServeHTTP(wHealth, reqHealth)
	if wHealth.Code != http.StatusOK {
		t.Fatalf("expected /api/health to return 200, got %d", wHealth.Code)
	}

	// 2. /api/auth/verify-pin wajib bisa diakses tanpa diblokir middleware
	reqVerify := httptest.NewRequest(http.MethodPost, "/api/auth/verify-pin", nil)
	wVerify := httptest.NewRecorder()
	r.ServeHTTP(wVerify, reqVerify)
	if wVerify.Code != http.StatusOK {
		t.Fatalf("expected /api/auth/verify-pin to pass middleware, got %d", wVerify.Code)
	}

	// 3. Protected endpoint tanpa header X-App-Pin -> 401
	reqNoPin := httptest.NewRequest(http.MethodGet, "/api/targets", nil)
	wNoPin := httptest.NewRecorder()
	r.ServeHTTP(wNoPin, reqNoPin)
	if wNoPin.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 without X-App-Pin, got %d", wNoPin.Code)
	}

	// 4. Protected endpoint dengan PIN salah -> 401
	reqWrongPin := httptest.NewRequest(http.MethodGet, "/api/targets", nil)
	reqWrongPin.Header.Set("X-App-Pin", "000000")
	wWrongPin := httptest.NewRecorder()
	r.ServeHTTP(wWrongPin, reqWrongPin)
	if wWrongPin.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 with wrong X-App-Pin, got %d", wWrongPin.Code)
	}

	// 5. Protected endpoint dengan PIN benar -> 200
	reqValidPin := httptest.NewRequest(http.MethodGet, "/api/targets", nil)
	reqValidPin.Header.Set("X-App-Pin", "123456")
	wValidPin := httptest.NewRecorder()
	r.ServeHTTP(wValidPin, reqValidPin)
	if wValidPin.Code != http.StatusOK {
		t.Fatalf("expected 200 with valid X-App-Pin, got %d", wValidPin.Code)
	}
}
