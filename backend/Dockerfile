# Stage 1: Builder (mengompilasi binary statis Golang)
FROM golang:1.27-alpine AS builder

WORKDIR /src

# Pasang ca-certificates & tzdata agar proses build & HTTPS bersih
RUN apk add --no-cache ca-certificates tzdata

# Salin go.mod & go.sum lebih dulu supaya layer cache dependensi lebih cepat saat rebuild
COPY go.mod go.sum ./
RUN go mod download

# Salin seluruh kode sumber backend
COPY . .

# Kompilasi binary utama server dan tool migrasi secara statis (tanpa CGO)
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /app/server ./main.go
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /app/migrate ./cmd/migrate

# Stage 2: Runtime (image Alpine sangat ringan & aman)
FROM alpine:3.21

WORKDIR /app

# Wajib: ca-certificates untuk koneksi TLS ke Neon PostgreSQL, Gemini API, dan OpenAI API
RUN apk add --no-cache ca-certificates tzdata \
    && adduser -D -H -u 10001 appuser

COPY --from=builder /app/server /app/server
COPY --from=builder /app/migrate /app/migrate

USER appuser

# Standar Render: membaca PORT dari environment variable (default 8080)
ENV GIN_MODE=release
ENV PORT=8080

EXPOSE 8080

CMD ["/app/server"]
