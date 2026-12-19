"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import MonthCalendar from "@/components/MonthCalendar";
import CategoryFocusChart from "@/components/errors/CategoryFocusChart";
import ErrorInsightCard from "@/components/errors/ErrorInsightCard";
import ErrorTrendChart from "@/components/errors/ErrorTrendChart";
import EmptyState from "@/components/ui/EmptyState";
import { CardListSkeleton } from "@/components/ui/PageSkeleton";
import {
  apiFetch,
  formatIndonesianDate,
  getLocalDateString,
} from "@/lib/api";
import { getCached, invalidateCachePrefix, setCached } from "@/lib/cache";
import {
  CategoryBreakdownItem,
  ErrorInsight,
  ErrorInsightListResponse,
  TrendDayPoint,
} from "@/types/errors";

// Lazy-load form analisa soal (1000+ baris) hanya ketika user membuka tombol Bedah Soal Baru
const ErrorAnalyzeForm = dynamic(
  () => import("@/components/errors/ErrorAnalyzeForm"),
  {
    loading: () => (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="skeleton h-5 w-48" />
        <div className="skeleton mt-3 h-28 w-full" />
      </div>
    ),
  }
);

export default function ErrorsPageClient() {
  const [items, setItems] = useState<ErrorInsight[]>([]);
  const [countsByDate, setCountsByDate] = useState<Record<string, number>>({});
  const [trend7Days, setTrend7Days] = useState<TrendDayPoint[]>([]);
  const [categoryBreakdown, setCategoryBreakdown] = useState<
    CategoryBreakdownItem[]
  >([]);

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState<boolean>(false);
  const [formDefaultDate, setFormDefaultDate] = useState<string>(() =>
    getLocalDateString()
  );

  const [loading, setLoading] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const applyData = useCallback((data: ErrorInsightListResponse) => {
    setItems(data.items ?? []);
    setCountsByDate(data.counts_by_date ?? {});
    setTrend7Days(data.trend_7_days ?? []);
    setCategoryBreakdown(data.category_breakdown ?? []);
  }, []);

  const fetchInsights = useCallback(
    async (
      dateFilter: string | null,
      categoryFilter: string | null,
      skipCache = false
    ) => {
      const today = getLocalDateString();
      const params = new URLSearchParams();
      params.set("today", today);
      if (dateFilter) params.set("date", dateFilter);
      if (categoryFilter) params.set("category", categoryFilter);
      const cacheKey = `errors:${params.toString()}`;

      if (!skipCache) {
        const hit = getCached<ErrorInsightListResponse>(cacheKey);
        if (hit) {
          applyData(hit);
          setLoading(false);
          setFetchError(null);
          return;
        }
      }

      setLoading(true);
      setFetchError(null);
      try {
        const data = await apiFetch<ErrorInsightListResponse>(
          `/api/errors?${params.toString()}`
        );
        setCached(cacheKey, data);
        applyData(data);
      } catch (err) {
        setFetchError(
          err instanceof Error
            ? err.message
            : "Gagal mengambil data Error Insights dari backend."
        );
      } finally {
        setLoading(false);
      }
    },
    [applyData]
  );

  useEffect(() => {
    let active = true;
    const today = getLocalDateString();
    const params = new URLSearchParams();
    params.set("today", today);
    if (selectedDate) params.set("date", selectedDate);
    if (selectedCategory) params.set("category", selectedCategory);
    const cacheKey = `errors:${params.toString()}`;

    const hit = getCached<ErrorInsightListResponse>(cacheKey);
    if (hit) {
      Promise.resolve().then(() => {
        if (!active) return;
        applyData(hit);
        setLoading(false);
        setFetchError(null);
      });
      return () => {
        active = false;
      };
    }

    (async () => {
      try {
        const data = await apiFetch<ErrorInsightListResponse>(
          `/api/errors?${params.toString()}`
        );
        if (!active) return;
        setCached(cacheKey, data);
        applyData(data);
        setFetchError(null);
      } catch (err) {
        if (!active) return;
        setFetchError(
          err instanceof Error
            ? err.message
            : "Gagal mengambil data Error Insights dari backend."
        );
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [applyData, selectedDate, selectedCategory]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const handleOpenNewForm = (dateOverride?: string) => {
    setFormDefaultDate(dateOverride || selectedDate || getLocalDateString());
    setFormOpen(true);
  };

  const handleSaved = async (savedDate: string) => {
    invalidateCachePrefix("errors:");
    invalidateCachePrefix("dashboard:");
    setToastMessage(
      `Refleksi pola belajar untuk ${formatIndonesianDate(savedDate)} berhasil disimpan!`
    );
    if (selectedDate !== null && selectedDate !== savedDate) {
      setSelectedDate(savedDate);
      return;
    }
    await fetchInsights(selectedDate, selectedCategory, true);
  };

  const handleUpdated = async () => {
    invalidateCachePrefix("errors:");
    await fetchInsights(selectedDate, selectedCategory, true);
  };

  const handleDeleted = async () => {
    invalidateCachePrefix("errors:");
    invalidateCachePrefix("dashboard:");
    setToastMessage("Catatan refleksi berhasil dihapus.");
    await fetchInsights(selectedDate, selectedCategory, true);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header Tenang Anti-Beban */}
      <header className="flex flex-col gap-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Peta Pola Belajar &amp; Refleksi</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Error Insights
          </h1>
          <p className="mt-1 text-[15px] text-slate-600">
            Bedah soal Estudyme dengan OCR in-memory, pahami alasan di balik
            pilihanmu, dan latih ulang polanya tanpa beban.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            formOpen ? setFormOpen(false) : handleOpenNewForm()
          }
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-[15px] font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700"
        >
          <Plus className="h-4.5 w-4.5" />
          <span>{formOpen ? "Tutup Form" : "Bedah Soal Baru"}</span>
        </button>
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

      {/* Bagian Atas — 2 Grafik Visual Responsif (7 + 5 kolom) */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6">
        <div className="lg:col-span-7">
          <ErrorTrendChart
            data={trend7Days}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
          />
        </div>
        <div className="lg:col-span-5">
          <CategoryFocusChart
            items={categoryBreakdown}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
          />
        </div>
      </section>

      {/* Collapsible Form Bedah Soal Baru (Lazy-loaded saat dibuka) */}
      {formOpen && (
        <ErrorAnalyzeForm
          isOpen={formOpen}
          onClose={() => setFormOpen(false)}
          defaultDate={formDefaultDate}
          onSaved={handleSaved}
        />
      )}

      {/* Area Jelajah Kalender + Daftar Refleksi */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6">
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-6">
            <MonthCalendar
              accentColor="sky"
              title="Kalender Refleksi"
              countsByDate={countsByDate}
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
            />
          </div>
        </div>

        <div className="space-y-4 lg:col-span-7">
          {/* Header Filter Daftar Refleksi */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white px-4 py-3.5 shadow-xs">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {selectedDate
                  ? `Refleksi Tanggal ${formatIndonesianDate(selectedDate)}`
                  : "Semua Catatan Refleksi"}
                {selectedCategory ? ` • ${selectedCategory}` : ""}
              </h2>
              <p className="text-xs text-slate-500">
                Menampilkan {items.length} pola yang sudah dipelajari
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-compact
                onClick={() =>
                  handleOpenNewForm(selectedDate ?? getLocalDateString())
                }
                className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>
                  {selectedDate ? "Catat di Tanggal Ini" : "Bedah Soal"}
                </span>
              </button>

              {(selectedDate || selectedCategory) && (
                <button
                  type="button"
                  data-compact
                  onClick={() => {
                    setSelectedDate(null);
                    setSelectedCategory(null);
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Lihat Semua
                </button>
              )}

              <button
                type="button"
                data-compact
                onClick={() =>
                  void fetchInsights(selectedDate, selectedCategory, true)
                }
                aria-label="Muat ulang catatan refleksi"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>
          </div>

          {fetchError && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-600" />
              <span>{fetchError}</span>
            </div>
          )}

          {loading ? (
            <CardListSkeleton count={2} />
          ) : items.length === 0 ? (
            <EmptyState
              icon={<ClipboardCheck className="h-6 w-6" />}
              title={
                selectedDate || selectedCategory
                  ? "Belum ada catatan refleksi pada filter ini"
                  : "Belum ada catatan refleksi yang tersimpan"
              }
              description="Klik tombol Bedah Soal Baru untuk membedah soal dari screenshot Estudyme atau teks secara ringan."
              action={
                <button
                  type="button"
                  onClick={() => handleOpenNewForm()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  <Plus className="h-4 w-4" />
                  <span>Bedah Soal Baru</span>
                </button>
              }
            />
          ) : (
            <div className="space-y-4">
              {items.map((insight) => (
                <ErrorInsightCard
                  key={insight.id}
                  insight={insight}
                  onUpdated={handleUpdated}
                  onDeleted={handleDeleted}
                />
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
