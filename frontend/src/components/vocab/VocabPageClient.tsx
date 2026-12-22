"use client";
import WordPractice from "./WordPractice";
import { useAuth } from "@/context/AuthContext";
import { useStudySync } from "@/lib/useStudySync";
import { nextReview, readWordReview } from "@/lib/vocabReview";
import Sheet from "../Sheet";

import { useCallback, useEffect, useReducer, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import MonthCalendar from "@/components/MonthCalendar";
import EmptyState from "@/components/ui/EmptyState";
import { CardListSkeleton } from "@/components/ui/PageSkeleton";
import VocabActiveRecallForm from "@/components/vocab/VocabActiveRecallForm";
import VocabNoteCard from "@/components/vocab/VocabNoteCard";
import { apiFetch, formatIndonesianDate, getLocalDateString } from "@/lib/api";
import { getCached, invalidateCachePrefix, setCached } from "@/lib/cache";
import { VocabNote, VocabNoteListResponse } from "@/types/vocab";

export default function VocabPageClient() {
  const { user } = useAuth();
  return user ? <Vocabulary key={user.id} uid={user.id} /> : null;
}

function Vocabulary({ uid }: { uid: number }) {
  const { status } = useStudySync(uid);
  const [, refreshProgress] = useReducer((n: number) => n + 1, 0);
  const [storageError, setStorageError] = useState("");
  const [sentenceTarget, setSentenceTarget] = useState<number | null>(null);
  const [entryOpen, setEntryOpen] = useState(false);
  const [notes, setNotes] = useState<VocabNote[]>([]);
  const [countsByDate, setCountsByDate] = useState<Record<string, number>>({});
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  // Pencarian dengan debounce ringan 250ms agar backend tidak dibanjiri request setiap ketikan
  const [searchInput, setSearchInput] = useState<string>("");
  const [debouncedQuery, setDebouncedQuery] = useState<string>("");

  // Mode Kuis: Global Hide All + Override per kartu
  const [hideAllMeanings, setHideAllMeanings] = useState<boolean>(false);
  const [meaningOverrides, setMeaningOverrides] = useState<
    Record<number, boolean>
  >({});

  const [loading, setLoading] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const fetchNotes = useCallback(
    async (dateFilter: string | null, qFilter: string, skipCache = false) => {
      const params = new URLSearchParams();
      if (dateFilter) params.set("date", dateFilter);
      if (qFilter) params.set("q", qFilter);
      const cacheKey = `vocab:${params.toString() || "all"}`;

      if (!skipCache) {
        const hit = getCached<VocabNoteListResponse>(cacheKey);
        if (hit) {
          setNotes(hit.notes ?? []);
          setCountsByDate(hit.counts_by_date ?? {});
          setLoading(false);
          setFetchError(null);
          return;
        }
      }

      setLoading(true);
      setFetchError(null);
      try {
        const qs = params.toString() ? `?${params.toString()}` : "";
        const data = await apiFetch<VocabNoteListResponse>(
          `/api/vocab-notes${qs}`,
        );
        setCached(cacheKey, data);
        setNotes(data.notes ?? []);
        setCountsByDate(data.counts_by_date ?? {});
      } catch (err) {
        setFetchError(
          err instanceof Error
            ? err.message
            : "Gagal mengambil bank kosakata dari backend.",
        );
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (selectedDate) params.set("date", selectedDate);
    if (debouncedQuery) params.set("q", debouncedQuery);
    const cacheKey = `vocab:${params.toString() || "all"}`;

    const hit = getCached<VocabNoteListResponse>(cacheKey);
    if (hit) {
      Promise.resolve().then(() => {
        if (!active) return;
        setNotes(hit.notes ?? []);
        setCountsByDate(hit.counts_by_date ?? {});
        setLoading(false);
        setFetchError(null);
      });
      return () => {
        active = false;
      };
    }

    (async () => {
      try {
        const qs = params.toString() ? `?${params.toString()}` : "";
        const data = await apiFetch<VocabNoteListResponse>(
          `/api/vocab-notes${qs}`,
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
            : "Gagal mengambil bank kosakata dari backend.",
        );
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [selectedDate, debouncedQuery]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const handleSaved = async (savedDate: string) => {
    invalidateCachePrefix("vocab:");
    invalidateCachePrefix("dashboard:");
    setToastMessage(
      `Kosakata untuk ${formatIndonesianDate(savedDate)} berhasil disimpan!`,
    );
    if (selectedDate !== null && selectedDate !== savedDate) {
      setSelectedDate(savedDate);
      return;
    }
    await fetchNotes(selectedDate, debouncedQuery, true);
  };

  const handleUpdated = async () => {
    invalidateCachePrefix("vocab:");
    await fetchNotes(selectedDate, debouncedQuery, true);
  };

  const handleDeleted = async () => {
    invalidateCachePrefix("vocab:");
    invalidateCachePrefix("dashboard:");
    setToastMessage("Catatan kosakata berhasil dihapus.");
    await fetchNotes(selectedDate, debouncedQuery, true);
  };

  const handleToggleGlobalQuiz = () => {
    setHideAllMeanings((prev) => !prev);
    setMeaningOverrides({});
  };

  const handleToggleCardMeaning = (noteId: number) => {
    setMeaningOverrides((prev) => {
      const current = prev[noteId] ?? hideAllMeanings;
      return { ...prev, [noteId]: !current };
    });
  };

  const progress = new Map(notes.map(n => [n.id, readWordReview(uid, n.id)]));
  function rate(note: VocabNote, remembered: boolean) {
    const previous = readWordReview(uid, note.id);
    const review = nextReview(previous, remembered, getLocalDateString(), Date.now());
    try {
      localStorage.setItem("ej-vocab:" + uid + ":" + note.id,
        [review.date, review.level, review.changed].join("|"));
      refreshProgress();
      setStorageError("");
      window.dispatchEvent(new Event("ej-study-change"));
    } catch {
      setStorageError("Jadwal belum tersimpan. Periksa izin penyimpanan browser.");
    }
  }

  const totalAllVocab = Object.values(countsByDate).reduce(
    (sum, val) => sum + val,
    0,
  );

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header Halaman */}
      <header className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200">
            <BookOpen className="h-3.5 w-3.5" />
            <span>Active recall</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Vocabulary
          </h1>
          <p className="mt-1 text-[15px] text-slate-600">
            Kata yang kamu kumpulkan untuk diingat dan dipakai lagi.
          </p>
        </div>

        <div className="self-start rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-2.5 text-center sm:self-center">
          <span className="block text-xs font-medium text-indigo-700">
            Total kata
          </span>
          <span className="text-2xl font-bold tabular-nums text-indigo-950">
            {totalAllVocab}
          </span>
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

      {/* Form Active Recall Vocab (2 Tahap) */}
      <button className="ej-action" onClick={() => setEntryOpen(true)}>
        Tambah kata
      </button>
      {!loading && !fetchError && (
        <WordPractice notes={notes} progress={progress} rate={rate}
          filtered={!!selectedDate || !!debouncedQuery}
          status={status} error={storageError} practiceSentence={setSentenceTarget} />
      )}
      {entryOpen && (
        <Sheet title="Tambah kata" close={() => setEntryOpen(false)}>
          <VocabActiveRecallForm
            defaultDate={selectedDate ?? getLocalDateString()}
            onSaved={async (d) => {
              await handleSaved(d);
              setEntryOpen(false);
            }}
          />
        </Sheet>
      )}

      {/* Area Bank Kosakata + Kalender */}
      <section className="space-y-4">
        <MonthCalendar
          accentColor="indigo"
          title="Kalender Kosakata"
          countsByDate={countsByDate}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
        />
        <div className="space-y-4">
          {/* Toolbar Search + Global Hide Meanings */}
          <div className="space-y-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Cari kosakata atau artinya..."
                  aria-label="Cari kosakata atau arti"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/70 py-2.5 pl-10 pr-9 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                {searchInput && (
                  <button
                    type="button"
                    data-compact
                    onClick={() => setSearchInput("")}
                    aria-label="Hapus pencarian"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleToggleGlobalQuiz}
                className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                  hideAllMeanings
                    ? "border-indigo-600 bg-indigo-600 text-white shadow-xs"
                    : "border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100"
                }`}
              >
                {hideAllMeanings ? (
                  <>
                    <Eye className="h-4 w-4" />
                    <span>Tampilkan Semua</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="h-4 w-4" />
                    <span>Mode Kuis Arti</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
              <div>
                <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                  {selectedDate
                    ? `Kosakata Tanggal ${formatIndonesianDate(selectedDate)}`
                    : "Semua Kosakata Tersimpan"}
                  {debouncedQuery ? ` • Pencarian "${debouncedQuery}"` : ""}
                </h2>
                <p className="text-xs text-slate-500">
                  Menampilkan {notes.length} kosakata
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
                  onClick={() =>
                    void fetchNotes(selectedDate, debouncedQuery, true)
                  }
                  aria-label="Muat ulang bank kosakata"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {fetchError && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
              <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-rose-600" />
              <span>{fetchError}</span>
            </div>
          )}

          {loading ? (
            <CardListSkeleton count={2} />
          ) : notes.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="h-6 w-6" />}
              title={
                debouncedQuery
                  ? `Tidak ada kosakata yang cocok dengan "${debouncedQuery}"`
                  : selectedDate
                    ? `Belum ada kosakata pada ${formatIndonesianDate(selectedDate)}`
                    : "Belum ada kosakata yang tersimpan"
              }
              description="Masukkan kosakata baru dari Estudyme pada form di atas untuk mulai membangun bank kata pribadimu."
            />
          ) : (
            <div className="space-y-4">
              {notes.map((note) => {
                const isHidden = meaningOverrides[note.id] ?? hideAllMeanings;
                return (
                  <VocabNoteCard
                    key={note.id}
                    note={note}
                    review={progress.get(note.id)}
                    focusSentence={sentenceTarget === note.id}
                    onFocused={() => setSentenceTarget(null)}
                    isMeaningHidden={isHidden}
                    onToggleMeaning={() => handleToggleCardMeaning(note.id)}
                    onUpdated={handleUpdated}
                    onDeleted={handleDeleted}
                  />
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
