package services

import (
	"errors"
	"testing"

	"english-rw-backend/models"
)

func TestAuthService_SignAndParseToken(t *testing.T) {
	svc := NewAuthService(nil, "test-jwt-secret-key")
	user := &models.User{
		ID:           7,
		Name:         "Chikal Nazmi",
		Username:     "chikalnazmi",
		Role:         "admin",
		TokenVersion: 2,
	}

	token, err := svc.SignToken(user)
	if err != nil {
		t.Fatalf("SignToken failed: %v", err)
	}

	claims, err := svc.ParseTokenClaims(token)
	if err != nil {
		t.Fatalf("ParseTokenClaims failed: %v", err)
	}
	if claims.Sub != 7 || claims.Username != "chikalnazmi" || claims.Role != "admin" || claims.Ver != 2 {
		t.Fatalf("unexpected claims: %+v", claims)
	}

	// Token dengan secret berbeda wajib ditolak
	otherSvc := NewAuthService(nil, "wrong-secret")
	if _, err := otherSvc.ParseTokenClaims(token); !errors.Is(err, ErrUnauthorized) {
		t.Fatalf("expected ErrUnauthorized for tampered secret, got %v", err)
	}
}

func TestValidateUserCredentials(t *testing.T) {
	name, username, pass, err := validateUserCredentials(" Budi Santoso ", " Budi_01 ", "123456")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if name != "Budi Santoso" || username != "budi_01" || pass != "123456" {
		t.Fatalf("unexpected normalized values: %q %q %q", name, username, pass)
	}

	// Spasi di tengah username harus ditolak
	if _, _, _, err := validateUserCredentials("Budi", "budi santoso", "123456"); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for username with space, got %v", err)
	}

	// Password terlalu pendek (<4)
	if _, _, _, err := validateUserCredentials("Budi", "budi", "123"); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for short password, got %v", err)
	}
}
