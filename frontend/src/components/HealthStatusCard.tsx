"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Database,
  RefreshCw,
  Server,
  XCircle,
} from "lucide-react";

interface DatabaseHealth {
  status: "connected" | "disconnected";
  latency_ms?: number;
  error?: string;
}

interface HealthResponse {
  status: "ok" | "degraded";
  service: string;
  timestamp: string;
  database: DatabaseHealth;
}

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";

export default function HealthStatusCard() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [lastChecked, setLastChecked] = useState<string>("");

  const checkHealth = useCallback(async () => {
    setLoading(true);
    setFetchError(null);

    try {
      const response = await fetch(`${API_BASE_URL}/api/health`, {
        method: "GET",
        cache: "no-store",
      });

      const data: HealthResponse = await response.json();
      setHealth(data);
      setLastChecked(
        new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    } catch {
      setHealth(null);
      setFetchError(
        "Tidak dapat terhubung ke backend Golang. Pastikan server berjalan di port 8080 (go run main.go)."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void checkHealth();
    }, 0);
    return () => window.clearTimeout(id);
  }, [checkHealth]);

  const apiOnline = health !== null;
  const dbConnected = health?.database?.status === "connected";

  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              System Health Check
            </h2>
            <p className="font-mono text-xs text-slate-500">
              GET {API_BASE_URL}/api/health
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void checkHealth()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw
            className={`h-4 w-4 ${loading ? "animate-spin text-indigo-600" : ""}`}
          />
          <span>{loading ? "Checking..." : "Refresh"}</span>
        </button>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {/* Golang API Status */}
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-700">
              <Server className="h-4 w-4 text-slate-500" />
              <span>Golang Gin API</span>
            </div>

            {loading && !health && !fetchError ? (
              <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                Checking
              </span>
            ) : apiOnline ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {health.status === "ok" ? "Online" : "Degraded"}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
                <XCircle className="h-3.5 w-3.5" />
                Offline
              </span>
            )}
          </div>

          <p className="mt-2.5 text-[15px] text-slate-600">
            {apiOnline
              ? `Service "${health.service}" merespons normal.`
              : "Menunggu respons dari server Gin."}
          </p>
        </div>

        {/* Neon PostgreSQL Status */}
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-700">
              <Database className="h-4 w-4 text-slate-500" />
              <span>Neon PostgreSQL</span>
            </div>

            {loading && !health && !fetchError ? (
              <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                Checking
              </span>
            ) : dbConnected ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Connected
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
                <XCircle className="h-3.5 w-3.5" />
                Disconnected
              </span>
            )}
          </div>

          <p className="mt-2.5 text-[15px] text-slate-600">
            {dbConnected
              ? `Ping berhasil (${health?.database?.latency_ms ?? 0} ms).`
              : health?.database?.error ||
                "Belum ada koneksi aktif ke database Neon."}
          </p>
        </div>
      </div>

      {fetchError && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50/80 px-4 py-3 text-sm text-rose-800">
          {fetchError}
        </div>
      )}

      {lastChecked && (
        <p className="mt-4 text-xs text-slate-400">
          Terakhir diperiksa pukul {lastChecked}
        </p>
      )}
    </section>
  );
}
