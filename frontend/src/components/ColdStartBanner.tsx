"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Cloud, Loader2, RefreshCw } from "lucide-react";
import { API_BASE_URL, BACKEND_AWAKE_EVENT } from "@/lib/api";

type WakeState = "idle" | "waking" | "awake" | "timeout";

const SLOW_THRESHOLD_MS = 3_000;
const HEALTH_TIMEOUT_MS = 65_000;

export default function ColdStartBanner() {
  const [wakeState, setWakeState] = useState<WakeState>("idle");
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const wakeShownRef = useRef<boolean>(false);

  const pingBackend = useCallback(async () => {
    setWakeState("idle");
    setElapsedSeconds(0);
    wakeShownRef.current = false;

    const controller = new AbortController();
    const startedAt = Date.now();

    // Tampilkan banner halus hanya jika respons melewati 3 detik (ciri Render Free Tier cold start)
    const slowTimer = window.setTimeout(() => {
      wakeShownRef.current = true;
      setWakeState("waking");
    }, SLOW_THRESHOLD_MS);

    const ticker = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);

    const timeoutTimer = window.setTimeout(() => {
      controller.abort();
    }, HEALTH_TIMEOUT_MS);

    try {
      const response = await fetch(`${API_BASE_URL}/api/health`, {
        signal: controller.signal,
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      if (wakeShownRef.current) {
        setWakeState("awake");
        window.dispatchEvent(new CustomEvent(BACKEND_AWAKE_EVENT));
        window.setTimeout(() => {
          setWakeState("idle");
        }, 2500);
      } else {
        setWakeState("idle");
      }
    } catch {
      if (wakeShownRef.current) {
        setWakeState("timeout");
      }
    } finally {
      window.clearTimeout(slowTimer);
      window.clearInterval(ticker);
      window.clearTimeout(timeoutTimer);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void pingBackend();
    }, 0);
    return () => window.clearTimeout(id);
  }, [pingBackend]);

  if (wakeState === "idle") {
    return null;
  }

  if (wakeState === "awake") {
    return (
      <div
        role="status"
        className="mb-4 flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 shadow-xs"
      >
        <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-600" />
        <span>✅ Server backend sudah aktif dan siap digunakan!</span>
      </div>
    );
  }

  if (wakeState === "timeout") {
    return (
      <div
        role="status"
        className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950 shadow-xs"
      >
        <div className="flex items-start gap-2.5">
          <Cloud className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-600" />
          <span>
            Server backend membutuhkan waktu lebih lama untuk merespons. Coba
            bangunkan sekali lagi.
          </span>
        </div>
        <button
          type="button"
          onClick={() => void pingBackend()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Coba Bangunkan Lagi</span>
        </button>
      </div>
    );
  }

  return (
    <div
      role="status"
      className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50/90 px-4 py-3 text-sm text-sky-950 shadow-xs"
    >
      <div className="flex items-center gap-2.5">
        <Loader2 className="h-4.5 w-4.5 shrink-0 animate-spin text-sky-600" />
        <span>
          ⏳ Sedang membangunkan server backend (Render Free Tier, ±30–60
          detik)...
        </span>
      </div>
      <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold tabular-nums text-sky-700">
        {elapsedSeconds} dtk
      </span>
    </div>
  );
}
