package models

// Catatan Mentor:
// Di Golang, teks di dalam backtick seperti `json:"status"` disebut STRUCT TAG.
// Tag ini memberi tahu encoder JSON nama field saat struct diubah ke JSON (camelCase/snake_case).
// Opsi `omitempty` membuat field tidak dikirim ke JSON jika nilainya kosong ("" atau 0).
// Pada tahap berikutnya, struct model tabel database juga akan memakai tag `gorm:"..."` di folder ini.

// DatabaseHealth merepresentasikan status koneksi ke PostgreSQL Neon.
type DatabaseHealth struct {
	Status    string `json:"status"`
	LatencyMs int64  `json:"latency_ms,omitempty"`
	Error     string `json:"error,omitempty"`
}

// HealthResponse adalah bentuk payload JSON untuk endpoint GET /api/health.
type HealthResponse struct {
	Status    string         `json:"status"`
	Service   string         `json:"service"`
	Timestamp string         `json:"timestamp"`
	Database  DatabaseHealth `json:"database"`
}
