"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Settings2 } from "lucide-react";
import { apiFetch, getLocalDateString } from "@/lib/api";
import { getCached, invalidateCachePrefix, setCached } from "@/lib/cache";
import {
  AppendProgressPayload,
  DailyProgressLog,
  DailyTarget,
  DashboardSummary,
  PeriodRange,
  UpdateTargetPayload,
} from "@/types/dashboard";
import CompactHealthBadge from "./CompactHealthBadge";
import FlexibleProgressForm from "./FlexibleProgressForm";
import ProgressHistoryList from "./ProgressHistoryList";
import StudyStatsGrid from "./StudyStatsGrid";
import TargetStatusBanner from "./TargetStatusBanner";

// Lazy-load modal agar tidak memperberat bundle awal halaman Dashboard
const TargetSettingsModal = dynamic(() => import("./TargetSettingsModal"), {
  ssr: false,
});

const FALLBACK_TARGET: DailyTarget = {
  id: 0,
  estudyme_packets: 3,
  stimuler_minutes: 15,
  grammar_notes: 1,
  vocab_words: 3,
  updated_at: "",
};

export default function DashboardClient() {
  const [range, setRange] = useState<PeriodRange>("daily");
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [logs, setLogs] = useState<DailyProgressLog[]>([]);
  const [loadingSummary, setLoadingSummary] = useState<boolean>(true);
  const [loadingLogs, setLoadingLogs] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isTargetModalOpen, setIsTargetModalOpen] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const fetchSummary = useCallback(
    async (targetRange: PeriodRange, skipCache = false) => {
      const today = getLocalDateString();
      const cacheKey = `dashboard:summary:${targetRange}:${today}`;
      if (!skipCache) {
        const hit = getCached<DashboardSummary>(cacheKey);
        if (hit) {
          setSummary(hit);
          setLoadingSummary(false);
          setLoadError(null);
          return;
        }
      }

      setLoadingSummary(true);
      try {
        const data = await apiFetch<DashboardSummary>(
          `/api/dashboard/summary?range=${targetRange}&date=${today}&today=${today}`
        );
        setCached(cacheKey, data);
        setSummary(data);
        setLoadError(null);
      } catch (err) {
        setLoadError(
          err instanceof Error
            ? err.message
            : "Gagal memuat ringkasan statistik dari server."
        );
      } finally {
        setLoadingSummary(false);
      }
    },
    []
  );

  const fetchLogs = useCallback(async (skipCache = false) => {
    const cacheKey = "dashboard:logs";
    if (!skipCache) {
      const hit = getCached<DailyProgressLog[]>(cacheKey);
      if (hit) {
        setLogs(hit);
        setLoadingLogs(false);
        return;
      }
    }

    setLoadingLogs(true);
    try {
      const data = await apiFetch<DailyProgressLog[]>("/api/progress");
      const list = data ?? [];
      setCached(cacheKey, list);
      setLogs(list);
    } catch {
      // Error utama sudah ditangani oleh loadError bila backend mati
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const today = getLocalDateString();
    const cacheKey = `dashboard:summary:${range}:${today}`;
    const hit = getCached<DashboardSummary>(cacheKey);
    if (hit) {
      Promise.resolve().then(() => {
        if (!active) return;
        setSummary(hit);
        setLoadingSummary(false);
        setLoadError(null);
      });
      return () => {
        active = false;
      };
    }

    (async () => {
      try {
        const data = await apiFetch<DashboardSummary>(
          `/api/dashboard/summary?range=${range}&date=${today}&today=${today}`
        );
        if (!active) return;
        setCached(cacheKey, data);
        setSummary(data);
        setLoadError(null);
      } catch (err) {
        if (!active) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : "Gagal memuat ringkasan statistik dari server."
        );
      } finally {
        if (active) setLoadingSummary(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [range]);

  useEffect(() => {
    let active = true;
    const hit = getCached<DailyProgressLog[]>("dashboard:logs");
    if (hit) {
      Promise.resolve().then(() => {
        if (!active) return;
        setLogs(hit);
        setLoadingLogs(false);
      });
      return () => {
        active = false;
      };
    }

    (async () => {
      try {
        const data = await apiFetch<DailyProgressLog[]>("/api/progress");
        if (!active) return;
        const list = data ?? [];
        setCached("dashboard:logs", list);
        setLogs(list);
      } catch {
        // Error utama ditangani oleh summary
      } finally {
        if (active) setLoadingLogs(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const handleSaveTarget = async (payload: UpdateTargetPayload) => {
    await apiFetch<DailyTarget>("/api/targets", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    invalidateCachePrefix("dashboard:summary:");
    await fetchSummary(range, true);
    showToast("Target belajar harian berhasil diperbarui.");
  };

  const handleAppendProgress = async (payload: AppendProgressPayload) => {
    await apiFetch<DailyProgressLog>("/api/progress/append", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    invalidateCachePrefix("dashboard:");
    await Promise.all([fetchSummary(range, true), fetchLogs(true)]);
    showToast("Progress berhasil ditambahkan ke jurnal tanggal tersebut!");
  };

  const handleDeleteItem = async (itemId: number) => {
    await apiFetch<{ deleted_id: number }>(`/api/progress/items/${itemId}`, {
      method: "DELETE",
    });
    invalidateCachePrefix("dashboard:");
    await Promise.all([fetchSummary(range, true), fetchLogs(true)]);
    showToast("Item aktivitas dihapus.");
  };

  const today = getLocalDateString();
  const activeTargets = summary?.daily_targets ?? FALLBACK_TARGET;
  const activeMetrics = summary?.metrics ?? {
    estudyme_packets: 0,
    stimuler_minutes: 0,
    grammar_notes: 0,
    vocab_words: 0,
    error_insights: 0,
  };
  const todayMetrics = summary?.today_metrics ?? activeMetrics;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header Utama */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200">
            English Journal Hub
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Dashboard Belajar Harian
          </h1>
          <p className="mt-1 text-[15px] text-slate-600 sm:text-[16px]">
            Pantau target Estudyme &amp; Stimuler, lalu catat progres belajarmu
            tiap hari.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsTargetModalOpen(true)}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 sm:self-auto"
        >
          <Settings2 className="h-4 w-4 text-indigo-600" />
          <span>Atur Target</span>
        </button>
      </header>

      {/* Toast Sukses */}
      {toastMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 shadow-xs"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{toastMessage}</span>
        </div>
      )}

      {loadError && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {loadError}
        </div>
      )}

      {/* 1. Banner Status / Peringatan Target Hari Ini */}
      <TargetStatusBanner
        todayMetrics={todayMetrics}
        targets={activeTargets}
        onOpenTargetModal={() => setIsTargetModalOpen(true)}
      />

      {/* 2. Card Statistik Pembelajaranku */}
      <StudyStatsGrid
        range={range}
        onRangeChange={setRange}
        startDate={summary?.start_date ?? today}
        endDate={summary?.end_date ?? today}
        metrics={activeMetrics}
        targets={activeTargets}
        loading={loadingSummary}
      />

      {/* 3. Form Input Fleksibel (Kiri) & Riwayat Progress (Kanan) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start lg:gap-6">
        <div className="lg:col-span-6">
          <FlexibleProgressForm onSubmit={handleAppendProgress} />
        </div>
        <div className="lg:col-span-6">
          <ProgressHistoryList
            logs={logs}
            loading={loadingLogs}
            onDeleteItem={handleDeleteItem}
          />
        </div>
      </div>

      {/* 4. Status Koneksi Ringkas di Footer */}
      <CompactHealthBadge />

      {/* Modal Edit Target (Lazy-loaded hanya saat dibuka) */}
      {isTargetModalOpen && (
        <TargetSettingsModal
          isOpen={isTargetModalOpen}
          initialTargets={activeTargets}
          onClose={() => setIsTargetModalOpen(false)}
          onSave={handleSaveTarget}
        />
      )}
    </div>
  );
}
