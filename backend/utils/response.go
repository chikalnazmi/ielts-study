package utils

import "github.com/gin-gonic/gin"

// Catatan Mentor:
// Di Go modern, tipe `any` adalah alias untuk `interface{}` — artinya wadah fleksibel
// yang bisa menerima tipe struct/slice/map apa saja (mirip `unknown` / generic data di TypeScript).
// Dengan membungkus seluruh balasan JSON lewat helper ini, frontend Next.js selalu mendapat
// bentuk amplop (envelope) yang seragam: `{"data": ...}` saat sukses atau `{"error": ...}` saat gagal.

// SuccessResponse adalah format amplop standar untuk response API yang berhasil.
type SuccessResponse struct {
	Data any `json:"data"`
	Meta any `json:"meta,omitempty"`
}

// ErrorDetail menyimpan kode error terstruktur dan pesan yang mudah dibaca manusia.
type ErrorDetail struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

// ErrorResponse adalah format amplop standar untuk response API yang gagal.
type ErrorResponse struct {
	Error ErrorDetail `json:"error"`
}

// JSONSuccess mengirim response JSON sukses tanpa metadata tambahan.
func JSONSuccess(c *gin.Context, statusCode int, data any) {
	c.JSON(statusCode, SuccessResponse{Data: data})
}

// JSONSuccessWithMeta mengirim response JSON sukses beserta metadata (misalnya total/filter).
func JSONSuccessWithMeta(c *gin.Context, statusCode int, data any, meta any) {
	c.JSON(statusCode, SuccessResponse{
		Data: data,
		Meta: meta,
	})
}

// JSONError mengirim response JSON error dengan kode error singkat dan pesan penjelasan.
func JSONError(c *gin.Context, statusCode int, code string, message string) {
	c.JSON(statusCode, ErrorResponse{
		Error: ErrorDetail{
			Code:    code,
			Message: message,
		},
	})
}
