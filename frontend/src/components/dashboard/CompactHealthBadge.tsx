"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { API_BASE_URL, BACKEND_AWAKE_EVENT } from "@/lib/api";

interface HealthPayload {
  status: "ok" | "degraded";
  database?: {
    status: "connected" | "disconnected";
    latency_ms?: number;
  };
}

export default function CompactHealthBadge() {
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [checking, setChecking] = useState(true);

  const check = useCallback(async () => {
    setChecking(true);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 65_000);
    try {
      const res = await fetch(`${API_BASE_URL}/api/health`, {
        signal: controller.signal,
        cache: "no-store",
      });
      const json: HealthPayload = await res.json();
      setHealth(json);
    } catch {
      setHealth(null);
    } finally {
      window.clearTimeout(timer);
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const run = async () => {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 65_000);
      try {
        const res = await fetch(`${API_BASE_URL}/api/health`, {
          signal: controller.signal,
          cache: "no-store",
        });
        const json: HealthPayload = await res.json();
        if (active) setHealth(json);
      } catch {
        if (active) setHealth(null);
      } finally {
        window.clearTimeout(timer);
        if (active) setChecking(false);
      }
    };
    void run();
    const onAwake = () => {
      void run();
    };
    window.addEventListener(BACKEND_AWAKE_EVENT, onAwake);
    return () => {
      active = false;
      window.removeEventListener(BACKEND_AWAKE_EVENT, onAwake);
    };
  }, []);

  const apiOk = health !== null;
  const dbOk = health?.database?.status === "connected";
  const allOk = apiOk && dbOk;

  return (
    <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-4 text-xs text-slate-500">
      <span>English Journal Hub · Active Recall &amp; Daily Learning Log</span>

      <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 shadow-2xs">
        <span
          className={`h-2 w-2 rounded-full ${
            checking
              ? "bg-slate-300"
              : allOk
                ? "bg-emerald-500"
                : apiOk
                  ? "bg-amber-500"
                  : "bg-rose-500"
          }`}
        />
        <span className="font-medium text-slate-700">
          {checking && !health
            ? "Mengecek koneksi..."
            : allOk
              ? `API Online · Neon DB (${health?.database?.latency_ms ?? 0} ms)`
              : apiOk
                ? "API Online · DB Terputus"
                : "Backend Offline"}
        </span>
        <button
          type="button"
          onClick={() => void check()}
          disabled={checking}
          aria-label="Refresh status koneksi"
          className="rounded-md p-0.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${checking ? "animate-spin text-indigo-600" : ""}`}
          />
        </button>
      </div>
    </footer>
  );
}
