"use client";
import LearningProgress from "./LearningProgress";
import Sheet from "../Sheet";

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
import FlexibleProgressForm from "./FlexibleProgressForm";
import ProgressHistoryList from "./ProgressHistoryList";
import StudyStatsGrid, { RANGE_OPTIONS } from "./StudyStatsGrid";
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
  const [open, setOpen] = useState(false);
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

  const [revision, setRevision] = useState(0);
  const [logsFailed, setLogsFailed] = useState(false);
  const [today, setToday] = useState(() => getLocalDateString());

  useEffect(() => {
    function checkDate() {
      const date = getLocalDateString();
      if (date === today) return;
      invalidateCachePrefix("dashboard:");
      setToday(date);
      refresh();
    }
    const midnight = new Date();
    midnight.setHours(24, 0, 0, 0);
    const timer = window.setTimeout(checkDate, midnight.getTime() - Date.now() + 100);
    window.addEventListener("focus", checkDate);
    document.addEventListener("visibilitychange", checkDate);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", checkDate);
      document.removeEventListener("visibilitychange", checkDate);
    };
  }, [today]);

  function refresh() {
    setLoadingSummary(true);
    setLoadingLogs(true);
    setLoadError(null);
    setLogsFailed(false);
    setRevision(value => value + 1);
  }

  useEffect(() => {
    let active = true;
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
          `/api/dashboard/summary?range=${range}&date=${today}&today=${today}`,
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
            : "Gagal memuat ringkasan statistik dari server.",
        );
      } finally {
        if (active) setLoadingSummary(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [range, revision, today]);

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
        if (active) setLogsFailed(true);
      } finally {
        if (active) setLoadingLogs(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [revision]);

  const handleSaveTarget = async (payload: UpdateTargetPayload) => {
    await apiFetch<DailyTarget>("/api/targets", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    invalidateCachePrefix("dashboard:summary:");
    refresh();
    showToast("Target diperbarui.");
  };

  const handleAppendProgress = async (payload: AppendProgressPayload) => {
    await apiFetch<DailyProgressLog>("/api/progress/append", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    invalidateCachePrefix("dashboard:");
    refresh();
    showToast("Aktivitas tersimpan.");
  };

  const handleDeleteItem = async (itemId: number) => {
    await apiFetch<{ deleted_id: number }>(`/api/progress/items/${itemId}`, {
      method: "DELETE",
    });
    invalidateCachePrefix("dashboard:");
    refresh();
    showToast("Aktivitas dihapus.");
  };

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
          <h1 className="font-serif text-3xl font-medium tracking-tight text-slate-900">
            Progress
          </h1>
          <p className="mt-1 text-[15px] text-slate-600">
            Target dan riwayat belajarmu.
          </p>
        </div>

        <button
          type="button"
          disabled={!summary || !!loadError || loadingSummary}
          onClick={() => setIsTargetModalOpen(true)}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 self-start rounded-xl border border-slate-200 bg-[#FFFEFA] px-4 py-2 text-sm font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 sm:self-auto"
        >
          <Settings2 className="h-4 w-4 text-indigo-600" />
          <span>Atur target</span>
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
          <p role="alert">{loadError}</p>
          <div className="mt-2 flex flex-wrap gap-4">
            <button className="underline" onClick={refresh}>Coba lagi</button>
            {RANGE_OPTIONS.filter(option => option.id !== range).map(option => (
              <button className="underline" key={option.id} onClick={() => {
                setRange(option.id);
                refresh();
              }}>{option.label}</button>
            ))}
          </div>
        </div>
      )}

      {/* 1. Banner Status / Peringatan Target Hari Ini */}
      {!loadingLogs && !logsFailed && <LearningProgress logs={logs} today={today} />}
      {loadingSummary && <p role="status">Memuat statistik…</p>}
      {summary && !loadingSummary && !loadError && <>
      <TargetStatusBanner
        onRecord={() => setOpen(true)}
        todayMetrics={todayMetrics}
        targets={activeTargets}
        onOpenTargetModal={() => setIsTargetModalOpen(true)}
      />

      {/* 2. Card Statistik Pembelajaranku */}
      <StudyStatsGrid
        range={range}
        onRangeChange={next => { if (next !== range) { setLoadingSummary(true); setRange(next); } }}
        startDate={summary?.start_date ?? today}
        endDate={summary?.end_date ?? today}
        metrics={activeMetrics}
        targets={activeTargets}
        loading={loadingSummary}
      />
      </>}

      <button className="ej-action" onClick={() => setOpen(true)}>
        Catat aktivitas
      </button>
      {open && (
        <Sheet title="Catat aktivitas" close={() => setOpen(false)}>
          <FlexibleProgressForm
            onSubmit={async (payload) => {
              await handleAppendProgress(payload);
              setOpen(false);
            }}
          />
        </Sheet>
      )}
      <div>
        {logsFailed ? <p role="alert">Riwayat gagal dimuat. <button className="underline" onClick={refresh}>Coba lagi</button></p> : <ProgressHistoryList
          logs={logs}
          loading={loadingLogs}
          onDeleteItem={handleDeleteItem}
        />}
      </div>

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
