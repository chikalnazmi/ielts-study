export type AIProviderName = "gemini" | "openai";

export interface AIStatusResponse {
  gemini_ready: boolean;
  openai_ready: boolean;
  default_provider: AIProviderName;
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080"
).replace(/\/+$/, "");

const AI_PROVIDER_STORAGE_KEY = "english_journal_ai_provider";
const APP_PIN_STORAGE_KEY = "english_journal_app_pin";
const AUTH_TOKEN_STORAGE_KEY = "english_journal_auth_token";

export const UNAUTHORIZED_EVENT = "english-journal:unauthorized";
export const BACKEND_AWAKE_EVENT = "english-journal:backend-awake";

export interface VerifyPinResponse {
  pin_required: boolean;
  authenticated: boolean;
}

export function getStoredAIProvider(): AIProviderName {
  if (typeof window === "undefined") {
    return "gemini";
  }
  const saved = window.localStorage.getItem(AI_PROVIDER_STORAGE_KEY);
  return saved === "openai" ? "openai" : "gemini";
}

export function setStoredAIProvider(provider: AIProviderName): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(AI_PROVIDER_STORAGE_KEY, provider);
}

export function getStoredAppPin(): string {
  if (typeof window === "undefined") {
    return "";
  }
  return window.localStorage.getItem(APP_PIN_STORAGE_KEY) || "";
}

export function setStoredAppPin(pin: string): void {
  if (typeof window === "undefined") {
    return;
  }
  const trimmed = pin.trim();
  if (trimmed === "") {
    window.localStorage.removeItem(APP_PIN_STORAGE_KEY);
    return;
  }
  window.localStorage.setItem(APP_PIN_STORAGE_KEY, trimmed);
}

export function clearStoredAppPin(): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.removeItem(APP_PIN_STORAGE_KEY);
}

export function getStoredAuthToken(): string {
  if (typeof window === "undefined") {
    return "";
  }
  return window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY) || "";
}

export function setStoredAuthToken(token: string): void {
  if (typeof window === "undefined") {
    return;
  }
  const trimmed = token.trim();
  if (trimmed === "") {
    window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    return;
  }
  window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, trimmed);
}

export function clearStoredAuthToken(): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
}

interface ApiFetchOptions extends RequestInit {
  providerOverride?: AIProviderName;
}

/**
 * Wrapper fetch ke backend Golang yang otomatis menyisipkan header `X-AI-Provider`
 * dan membuka amplop standar `{ data }` / `{ error }` dari `utils/response.go`.
 */
export async function apiFetch<T>(
  path: string,
  options: ApiFetchOptions = {}
): Promise<T> {
  const { providerOverride, headers: customHeaders, body, ...rest } = options;
  const headers = new Headers(customHeaders);

  const activeProvider = providerOverride ?? getStoredAIProvider();
  headers.set("X-AI-Provider", activeProvider);

  const storedPin = getStoredAppPin();
  if (storedPin && !headers.has("X-App-Pin")) {
    headers.set("X-App-Pin", storedPin);
  }

  const storedToken = getStoredAuthToken();
  if (storedToken && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${storedToken}`);
  }

  const isFormData =
    typeof FormData !== "undefined" && body instanceof FormData;
  if (body !== undefined && !isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
    ...rest,
    headers,
    body,
    cache: rest.cache ?? "no-store",
  });

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    if (!response.ok) {
      throw new ApiError(
        response.status,
        "HTTP_ERROR",
        `Permintaan gagal dengan status ${response.status}.`
      );
    }
  }

  if (!response.ok) {
    if (
      response.status === 401 &&
      !normalizedPath.startsWith("/api/auth/login") &&
      !normalizedPath.startsWith("/api/auth/register") &&
      !normalizedPath.startsWith("/api/auth/verify-pin") &&
      typeof window !== "undefined"
    ) {
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
    }

    const errObj =
      payload &&
      typeof payload === "object" &&
      "error" in payload &&
      payload.error &&
      typeof payload.error === "object"
        ? (payload.error as { code?: string; message?: string })
        : null;

    throw new ApiError(
      response.status,
      errObj?.code || "API_ERROR",
      errObj?.message || `Permintaan gagal (${response.status}).`
    );
  }

  if (payload && typeof payload === "object" && "data" in payload) {
    return (payload as { data: T }).data;
  }

  return payload as T;
}

/**
 * Mengembalikan tanggal zona waktu lokal browser dalam format `YYYY-MM-DD`.
 * Sengaja tidak memakai `toISOString()` (UTC) agar jam 00:00–06:59 WIB tidak bergeser ke hari kemarin.
 */
export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const INDONESIAN_MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

const INDONESIAN_MONTHS_FULL = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

export function formatIndonesianDate(dateStr: string): string {
  if (!dateStr) return "Tanggal tidak tersedia";
  const parts = dateStr.split("-");
  if (parts.length !== 3) {
    return dateStr;
  }
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (
    Number.isNaN(year) ||
    Number.isNaN(day) ||
    monthIdx < 0 ||
    monthIdx > 11
  ) {
    return dateStr;
  }
  return `${day} ${INDONESIAN_MONTHS_SHORT[monthIdx]} ${year}`;
}

export function formatIndonesianMonthYear(
  year: number,
  monthIndex: number
): string {
  const safeIdx = ((monthIndex % 12) + 12) % 12;
  return `${INDONESIAN_MONTHS_FULL[safeIdx]} ${year}`;
}
