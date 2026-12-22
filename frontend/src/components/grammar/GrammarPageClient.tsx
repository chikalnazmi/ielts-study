"use client";
import Sheet from "../Sheet";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  PenLine,
  RefreshCw,
} from "lucide-react";
import MonthCalendar from "@/components/MonthCalendar";
import ActiveRecallForm from "@/components/grammar/ActiveRecallForm";
import GrammarNoteArchiveCard from "@/components/grammar/GrammarNoteArchiveCard";
import EmptyState from "@/components/ui/EmptyState";
import { CardListSkeleton, PageSkeleton } from "@/components/ui/PageSkeleton";
import { apiFetch, formatIndonesianDate, getLocalDateString } from "@/lib/api";
import { getCached, invalidateCachePrefix, setCached } from "@/lib/cache";
import { GrammarNote, GrammarNoteListResponse } from "@/types/grammar";

// Lazy-load tab Referensi (plus Kuis Harian AI) agar halaman Catatan Grammar lebih ringan saat pertama dibuka
const CurriculumReferenceTab = dynamic(
  () => import("@/components/grammar/CurriculumReferenceTab"),
  {
    loading: () => <PageSkeleton />,
  },
);

type GrammarTab = "notes" | "reference";

export default function GrammarPageClient() {
  const [entryOpen, setEntryOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<GrammarTab>("reference");

  // State Catatan Grammar & Kalender
  const [notes, setNotes] = useState<GrammarNote[]>([]);
  const [countsByDate, setCountsByDate] = useState<Record<string, number>>({});
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [loadingNotes, setLoadingNotes] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const fetchNotes = useCallback(
    async (dateFilter: string | null, skipCache = false) => {
      const cacheKey = `grammar:notes:${dateFilter ?? "all"}`;
      if (!skipCache) {
        const hit = getCached<GrammarNoteListResponse>(cacheKey);
        if (hit) {
          setNotes(hit.notes ?? []);
          setCountsByDate(hit.counts_by_date ?? {});
          setLoadingNotes(false);
          setFetchError(null);
          return;
        }
      }

      setLoadingNotes(true);
      setFetchError(null);
      try {
        const qs = dateFilter ? `?date=${encodeURIComponent(dateFilter)}` : "";
        const data = await apiFetch<GrammarNoteListResponse>(
          `/api/grammar-notes${qs}`,
        );
        setCached(cacheKey, data);
        setNotes(data.notes ?? []);
        setCountsByDate(data.counts_by_date ?? {});
      } catch (err) {
        setFetchError(
          err instanceof Error
            ? err.message
            : "Gagal mengambil daftar catatan grammar dari backend.",
        );
      } finally {
        setLoadingNotes(false);
      }
    },
    [],
  );

  useEffect(() => {
    let active = true;
    const cacheKey = `grammar:notes:${selectedDate ?? "all"}`;
    const hit = getCached<GrammarNoteListResponse>(cacheKey);
    if (hit) {
      Promise.resolve().then(() => {
        if (!active) return;
        setNotes(hit.notes ?? []);
        setCountsByDate(hit.counts_by_date ?? {});
        setLoadingNotes(false);
        setFetchError(null);
      });
      return () => {
        active = false;
      };
    }

    (async () => {
      try {
        const qs = selectedDate
          ? `?date=${encodeURIComponent(selectedDate)}`
          : "";
        const data = await apiFetch<GrammarNoteListResponse>(
          `/api/grammar-notes${qs}`,
        );
        if (!active) return;
        setCached(cacheKey, data);
        setNotes(data.notes ?? []);
        setCountsByDate(data.counts_by_date ?? {});
        setFetchError(null);
      } catch (err) {
        if (!active) return;
        setFetchError(
          err instanceof Error
            ? err.message
            : "Gagal mengambil daftar catatan grammar dari backend.",
        );
      } finally {
        if (active) setLoadingNotes(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [selectedDate]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const handleNoteSaved = async (savedDate: string) => {
    invalidateCachePrefix("grammar:notes:");
    invalidateCachePrefix("dashboard:");
    setToastMessage(
      `Catatan grammar untuk ${formatIndonesianDate(savedDate)} berhasil disimpan!`,
    );
    if (selectedDate !== null && selectedDate !== savedDate) {
      setSelectedDate(savedDate);
      return;
    }
    await fetchNotes(selectedDate, true);
  };

  const handleNoteUpdated = async () => {
    invalidateCachePrefix("grammar:notes:");
    await fetchNotes(selectedDate, true);
  };

  const handleNoteDeleted = async () => {
    invalidateCachePrefix("grammar:notes:");
    invalidateCachePrefix("dashboard:");
    setToastMessage("Catatan grammar berhasil dihapus.");
    await fetchNotes(selectedDate, true);
  };

  const totalAllNotes = Object.values(countsByDate).reduce(
    (acc, val) => acc + val,
    0,
  );

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header Halaman + Tab Switcher */}
      <header className="flex flex-col gap-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-6">
        <div>
          <span className="inline-flex items-center rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200">
            Active Recall Grammar
          </span>
          <h1 className="font-serif text-3xl font-medium tracking-tight text-slate-900">
            Grammar
          </h1>
          <p className="mt-1 text-[15px] text-slate-600">
            Pelajari pola, lalu catat dengan bahasamu sendiri.
          </p>
        </div>

        {/* 2 Tab Bersih */}
        <div
          role="tablist"
          aria-label="Mode Halaman Grammar"
          className="grid grid-cols-1 gap-2 border-t border-slate-100 pt-4 sm:flex sm:flex-wrap"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "reference"}
            onClick={() => setActiveTab("reference")}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-[15px] font-semibold transition-colors ${
              activeTab === "reference"
                ? "bg-indigo-600 text-white shadow-xs"
                : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
            }`}
          >
            <BookOpen className="h-4 w-4" />
            <span>Materi A1</span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                activeTab === "reference"
                  ? "bg-white/20 text-white"
                  : "bg-slate-200 text-slate-700"
              }`}
            >
              8 Topik
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "notes"}
            onClick={() => setActiveTab("notes")}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-[15px] font-semibold transition-colors ${
              activeTab === "notes"
                ? "bg-indigo-600 text-white shadow-xs"
                : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
            }`}
          >
            <PenLine className="h-4 w-4" />
            <span>Catatan saya</span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                activeTab === "notes"
                  ? "bg-white/20 text-white"
                  : "bg-slate-200 text-slate-700"
              }`}
            >
              {totalAllNotes}
            </span>
          </button>
        </div>
      </header>

      {/* Toast Sukses */}
      {toastMessage && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900 shadow-xs"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* TAB 1: CATATAN ESTUDYME (ACTIVE RECALL + KALENDER + ARSIP) */}
      {activeTab === "notes" ? (
        <div className="space-y-5 sm:space-y-6">
          <button className="ej-action" onClick={() => setEntryOpen(true)}>
            Tambah catatan
          </button>
          {entryOpen && (
            <Sheet title="Catatan grammar" close={() => setEntryOpen(false)}>
              <ActiveRecallForm
                defaultDate={selectedDate ?? getLocalDateString()}
                onSaved={async (d) => {
                  await handleNoteSaved(d);
                  setEntryOpen(false);
                }}
              />
            </Sheet>
          )}

          <section className="space-y-4">
            <MonthCalendar
              accentColor="indigo"
              title="Kalender Grammar"
              countsByDate={countsByDate}
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
            />
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/90 bg-white px-4 py-3 shadow-xs">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {selectedDate
                      ? `Catatan Tanggal ${formatIndonesianDate(selectedDate)}`
                      : "Semua Catatan Grammar"}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Menampilkan {notes.length} catatan tersimpan
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {selectedDate && (
                    <button
                      type="button"
                      data-compact
                      onClick={() => setSelectedDate(null)}
                      className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                      Lihat Semua
                    </button>
                  )}
                  <button
                    type="button"
                    data-compact
                    onClick={() => void fetchNotes(selectedDate, true)}
                    aria-label="Muat ulang catatan grammar"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {fetchError && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
                  <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-rose-600" />
                  <span>{fetchError}</span>
                </div>
              )}

              {loadingNotes ? (
                <CardListSkeleton count={2} />
              ) : notes.length === 0 ? (
                <EmptyState
                  icon={<PenLine className="h-6 w-6" />}
                  title={
                    selectedDate
                      ? `Belum ada catatan grammar pada ${formatIndonesianDate(
                          selectedDate,
                        )}`
                      : "Belum ada catatan grammar yang tersimpan"
                  }
                  description="Mulai catat 1 topik dari Estudyme di form Active Recall di atas agar langsung tercatat di kalender ini."
                />
              ) : (
                <div className="space-y-4">
                  {notes.map((note) => (
                    <GrammarNoteArchiveCard
                      key={note.id}
                      note={note}
                      onNoteUpdated={handleNoteUpdated}
                      onNoteDeleted={handleNoteDeleted}
                    />
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      ) : (
        /* TAB 2: REFERENSI KURIKULUM OXFORD/PAUZAN (A1) */
        <CurriculumReferenceTab onSaved={handleNoteSaved} />
      )}
    </div>
  );
}
