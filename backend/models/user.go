package models

import "time"

// Catatan Mentor (Keamanan Struct Tag `json:"-"` pada Password):
// Field `PasswordHash` dan `TokenVersion` diberi tag `json:"-"` agar Go TIDAK PERNAH
// menyertakan hash password ke dalam balasan JSON API apa pun, sekalipun struct `User`
// langsung dikirim ke frontend.

// User menyimpan akun pengguna untuk isolasi catatan belajar masing-masing user & manajemen admin.
type User struct {
	ID           uint      `gorm:"primaryKey" json:"id"`
	Name         string    `gorm:"size:120;not null" json:"name"`
	Username     string    `gorm:"size:60;uniqueIndex;not null" json:"username"`
	PasswordHash string    `gorm:"type:text;not null" json:"-"`
	Role         string    `gorm:"size:20;not null;default:'user';index" json:"role"` // "admin" atau "user"
	TokenVersion int       `gorm:"not null;default:1" json:"-"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}
