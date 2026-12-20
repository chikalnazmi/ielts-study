"use client";

import Image from "next/image";
import { Fragment, useCallback, useEffect, useState } from "react";
import { AlertCircle, Loader2, LockKeyhole, Unlock } from "lucide-react";
import {
  ApiError,
  apiFetch,
  BACKEND_AWAKE_EVENT,
  clearStoredAppPin,
  getStoredAppPin,
  setStoredAppPin,
  UNAUTHORIZED_EVENT,
  VerifyPinResponse,
} from "@/lib/api";
import { useAIProvider } from "@/context/AIProviderContext";

export default function PinGate({ children }: { children: React.ReactNode }) {
  const { refreshStatus } = useAIProvider();

  const [locked, setLocked] = useState<boolean>(false);
  const [pinInput, setPinInput] = useState<string>("");
  const [verifying, setVerifying] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [unlockEpoch, setUnlockEpoch] = useState<number>(0);

  const checkSessionPin = useCallback(async () => {
    const storedPin = getStoredAppPin();
    try {
      const res = await apiFetch<VerifyPinResponse>("/api/auth/verify-pin", {
        method: "POST",
        body: JSON.stringify({ pin: storedPin }),
      });

      if (res.authenticated) {
        setLocked(false);
        setErrorMsg(null);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearStoredAppPin();
        setLocked(true);
      }
      // Jika error jaringan / Render sedang cold-start, biarkan ColdStartBanner menangani
      // lalu re-verify otomatis saat BACKEND_AWAKE_EVENT berbunyi.
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void checkSessionPin();
    }, 0);
    return () => window.clearTimeout(id);
  }, [checkSessionPin]);

  useEffect(() => {
    const onUnauthorized = () => {
      clearStoredAppPin();
      setLocked(true);
      setErrorMsg("Masukkan PIN akses pribadi untuk melanjutkan.");
    };

    const onBackendAwake = () => {
      void checkSessionPin();
    };

    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    window.addEventListener(BACKEND_AWAKE_EVENT, onBackendAwake);
    return () => {
      window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
      window.removeEventListener(BACKEND_AWAKE_EVENT, onBackendAwake);
    };
  }, [checkSessionPin]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = pinInput.trim();
    if (!candidate) {
      setErrorMsg("Masukkan PIN terlebih dahulu.");
      return;
    }

    setVerifying(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<VerifyPinResponse>("/api/auth/verify-pin", {
        method: "POST",
        body: JSON.stringify({ pin: candidate }),
      });

      if (res.authenticated) {
        setStoredAppPin(candidate);
        setPinInput("");
        setLocked(false);
        // Naikkan unlockEpoch agar halaman & komponen me-fetch ulang data memakai PIN baru
        setUnlockEpoch((prev) => prev + 1);
        void refreshStatus();
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "PIN tidak sesuai. Coba lagi."
      );
    } finally {
      setVerifying(false);
    }
  };

  if (locked) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-4 py-8">
        <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
          <div className="flex flex-col items-center text-center">
            <Image
              src="/logo.jpg"
              alt="English Journal Hub Logo"
              width={56}
              height={56}
              priority
              className="h-14 w-14 rounded-2xl object-cover shadow-sm"
            />
            <h1 className="mt-4 text-xl font-bold tracking-tight text-slate-900">
              English Journal Hub
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Masukkan PIN pribadi untuk membuka catatan belajarmu.
            </p>
          </div>

          <form onSubmit={handleUnlock} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="app-access-pin-input"
                className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-slate-700"
              >
                <LockKeyhole className="h-4 w-4 text-indigo-600" />
                <span>PIN Akses</span>
              </label>
              <input
                id="app-access-pin-input"
                type="password"
                inputMode="numeric"
                autoComplete="current-password"
                autoFocus
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="••••••"
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-center text-[18px] font-semibold tracking-[0.3em] text-slate-900 placeholder:tracking-widest placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={verifying}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-[15px] font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:opacity-60"
            >
              {verifying ? (
                <Loader2 className="h-4.5 w-4.5 animate-spin" />
              ) : (
                <Unlock className="h-4.5 w-4.5" />
              )}
              <span>
                {verifying ? "Memverifikasi..." : "🔓 Buka Journal Hub"}
              </span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  return <Fragment key={unlockEpoch}>{children}</Fragment>;
}
