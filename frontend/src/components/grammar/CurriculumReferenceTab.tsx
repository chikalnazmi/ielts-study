"use client";

import GrammarTrack, { useGrammarPlan } from "./GrammarTrack";
import { grammarStatus } from "@/lib/grammarPractice";
import ActiveRecallForm from "./ActiveRecallForm";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Compass,
  FileSearch,
  HelpCircle,
  Layers,
  Lightbulb,
  Loader2,
  PenTool,
  RotateCcw,
  Sparkles,
  XCircle,
  Zap,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { getCached, setCached } from "@/lib/cache";
import { GrammarReferenceTopic } from "@/types/grammar";

const DailyGrammarQuizPanel = dynamic(
  () => import("@/components/grammar/DailyGrammarQuizPanel"),
  {
    loading: () => (
      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6">
        <div className="skeleton h-4 w-48" />
        <div className="skeleton mt-3 h-24 w-full" />
      </div>
    ),
  },
);

const REF_TOPICS_CACHE_KEY = "grammar-ref:topics";
const REF_TOPIC_TTL_MS = 5 * 60 * 1000; // 5 menit karena materi referensi statis

type PracticeMode = "basic" | "daily";

// Match the prompt so shuffling questions cannot change their clues.
// Keep clues independent of the answer key and the post-success explanation.
const basicClues: [RegExp, string, string][] = [
  [
    /clause lengkap/i,
    "Siapa yang melakukan sesuatu dalam pilihanmu? Apa tindakannya?",
    "Coba tandai pelaku dan kata kerjanya. Kalau hanya menjelaskan waktu atau tempat, bagian apa yang masih kurang?",
  ],
  [
    /online articles/i,
    "Perhatikan kata yang muncul setelah kata yang ditanyakan.",
    "Apakah kata itu menamai sesuatu, menyatakan tindakan, atau menjelaskan sifat benda?",
  ],
  [
    /fragment/i,
    "Baca pilihanmu sebagai satu kalimat utuh. Apakah idenya masih menggantung?",
    "Cari subjek dan predikat. Lalu cek apakah kata penghubung di awal membuatnya bergantung pada klausa lain.",
  ],
  [
    /several useful charts/i,
    "Apa yang dinyatakan ada dalam laporan itu?",
    "Perhatikan jumlah benda setelah bagian kosong. Apakah bentuk kata kerjanya cocok?",
  ],
  [
    /kalimat nominal/i,
    "Apakah predikatnya menjelaskan keadaan atau tindakan?",
    "Periksa hubungan antara subjek dan pelengkap. Apakah ada unsur yang hilang atau berlebih?",
  ],
  [
    /double verb/i,
    "Cari kata kerja utama pada tiap pilihan.",
    "Periksa apakah dua kata kerja dipakai bersamaan tanpa pola yang mendukungnya.",
  ],
  [
    /penggunaan kata benda/i,
    "Apakah benda yang dimaksud bisa dihitung langsung?",
    "Coba letakkan angka di depan kata bendanya. Apakah kamu perlu satuan tambahan?",
  ],
  [
    /finished the notes/i,
    "Apa yang dibagikan kepada kelas?",
    "Periksa jumlah benda yang dirujuk dan peran kata ganti setelah kata kerja.",
  ],
  [
    /irregular plural/i,
    "Ingat bentuk tunggal setiap pilihan.",
    "Periksa perubahan di tengah kata, bukan hanya akhirannya.",
  ],
  [
    /European museum/i,
    "Ucapkan kedua kata setelah bagian kosong dengan suara pelan.",
    "Bedakan huruf pertama yang tertulis dari bunyi pertama yang terdengar.",
  ],
  [
    /pendidikan secara umum/i,
    "Apakah pembaca sudah tahu sistem pendidikan tertentu yang dimaksud?",
    "Bayangkan kamu sedang membahas sebuah konsep secara luas. Apakah ada pembatas dalam konteksnya?",
  ],
  [
    /graphs on page/i,
    "Apa fungsi nomor halaman dalam kalimat ini?",
    "Bisakah pembaca menunjuk grafik tertentu hanya dari informasi yang diberikan?",
  ],
  [
    /sugar left/i,
    "Bagaimana kamu mengukur bahan ini?",
    "Periksa apakah bendanya dapat dihitung langsung, lalu ingat makna jumlah yang diminta.",
  ],
  [
    /include .*charts/i,
    "Perhatikan bentuk negatif dalam kalimatnya.",
    "Apakah maksud kalimatnya masih menyisakan beberapa grafik atau sama sekali tidak ada?",
  ],
  [
    /people work/i,
    "Apa yang sedang dihitung dalam pertanyaan ini?",
    "Apakah satuannya orang per orang atau takaran bahan?",
  ],
  [
    /simple present/i,
    "Cocokkan setiap subjek dengan kata kerjanya.",
    "Jika ada kata bantu, periksa apakah penanda subjek muncul dua kali. Jika tidak ada, cek bentuk kata kerja utama.",
  ],
  [
    /this library/i,
    "Perhatikan kata bantu dan kata kerja utama. Mana yang menandai subjek tunggal?",
    "Coba buat bentuk positifnya dulu. Saat dibuat negatif, apakah penanda tunggal perlu muncul dua kali?",
  ],
  [
    /adverb .*never/i,
    "Cari kata kerja utama dan kata keterangan frekuensi.",
    "Bandingkan posisi kata keterangan terhadap kata kerja biasa dan kata penghubung subjek.",
  ],
  [
    /please be quiet/i,
    "Mengapa pembicara meminta orang lain tenang?",
    "Apakah kegiatan ini rutinitas atau sedang berlangsung saat permintaan dibuat?",
  ],
  [
    /urutan preposisi/i,
    "Kelompokkan ketiga keterangan waktunya.",
    "Bandingkan rentang bulan, hari tertentu, dan jam yang spesifik.",
  ],
  [
    /state verb/i,
    "Apakah kata kerjanya menyatakan keadaan atau aktivitas?",
    "Bedakan sesuatu yang dirasakan atau diketahui dari tindakan yang sedang berlangsung.",
  ],
  [
    /susunan kata/i,
    "Temukan pelaku, tindakan, dan sasaran tindakan.",
    "Sisihkan dulu keterangan tambahan. Apakah urutan inti kalimatnya sudah alami?",
  ],
  [
    /sebab-akibat/i,
    "Tentukan mana penyebab dan mana akibat.",
    "Cek apakah hubungan yang sama ditandai dua kali dalam satu kalimat.",
  ],
  [
    /task is challenging/i,
    "Apa yang kamu duga akan terjadi setelah membaca bagian pertama?",
    "Apakah bagian kedua mendukung dugaanmu atau justru berlawanan?",
  ],
];

function basicClue(prompt: string, attempts: number) {
  const match = basicClues.find(([pattern]) => pattern.test(prompt));
  return attempts === 1
    ? (match?.[1] ?? "Periksa fungsi kata dan hubungan antarbagian kalimat.")
    : (match?.[2] ??
        "Bandingkan dua pilihan yang paling mirip. Bagian kecil mana yang mengubah maknanya?");
}

export default function CurriculumReferenceTab({
  onSaved,
}: {
  onSaved: (date: string) => Promise<void>;
}) {
  const [noteSlug, setNoteSlug] = useState("");
  const [topics, setTopics] = useState<GrammarReferenceTopic[]>([]);
  const plan = useGrammarPlan(topics);
  const lastKey = "ej-grammar-last:" + plan.uid;
  const request = useRef(0);
  const [loadingTopics, setLoadingTopics] = useState<boolean>(true);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedSlug, setSelectedSlug] = useState<string>("");
  const [detailCache, setDetailCache] = useState<
    Record<string, GrammarReferenceTopic>
  >({});
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [selectedAnswers, setSelectedAnswers] = useState<
    Record<number, { choice: string; attempts: number }>
  >({});
  const [practiceMode, setPracticeMode] = useState<PracticeMode>("basic");

  const fetchTopicDetail = useCallback(
    async (slug: string) => {
      if (!slug) return;
      const token = ++request.current;
      try { localStorage.setItem(lastKey, slug); } catch { /* Optional shortcut */ }
      setSelectedSlug(slug);
      setLoadingDetail(false);
      setDetailError(null);

      if (detailCache[slug]) {
        return;
      }

      const cachedDetail = getCached<GrammarReferenceTopic>(
        `grammar-ref:detail:${slug}`,
      );
      if (cachedDetail) {
        setDetailCache((prev) => ({ ...prev, [slug]: cachedDetail }));
        return;
      }

      setLoadingDetail(true);
      try {
        const detail = await apiFetch<GrammarReferenceTopic>(
          `/api/grammar-ref/topics/${encodeURIComponent(slug)}`,
        );
        setCached(`grammar-ref:detail:${slug}`, detail, REF_TOPIC_TTL_MS);
        setDetailCache((prev) => ({ ...prev, [slug]: detail }));
      } catch (err) {
        if (request.current !== token) return;
        setDetailError(
          err instanceof Error
            ? err.message
            : "Gagal memuat detail topik referensi.",
        );
      } finally {
        if (request.current === token) setLoadingDetail(false);
      }
    },
    [detailCache, lastKey],
  );

  useEffect(() => {
    let active = true;
    const loadTopics = async () => {
      setLoadingTopics(true);
      setListError(null);
      try {
        let list = getCached<GrammarReferenceTopic[]>(REF_TOPICS_CACHE_KEY);
        if (!list) {
          list = await apiFetch<GrammarReferenceTopic[]>(
            "/api/grammar-ref/topics",
          );
          setCached(REF_TOPICS_CACHE_KEY, list, REF_TOPIC_TTL_MS);
        }
        if (!active) return;
        setTopics(list);
        if (list.length > 0) {
          let firstSlug = list[0].slug;
          try {
            const last = localStorage.getItem(lastKey);
            if (last && list.some(t => t.slug === last)) firstSlug = last;
          } catch { /* Start at the first topic without storage. */ }
          const requested = new URLSearchParams(window.location.search).get("topic");
          if (requested && list.some(t => t.slug === requested)) firstSlug = requested;
          setSelectedSlug(firstSlug);
          const cachedFirst = getCached<GrammarReferenceTopic>(
            `grammar-ref:detail:${firstSlug}`,
          );
          if (cachedFirst) {
            setDetailCache({ [firstSlug]: cachedFirst });
          } else {
            setLoadingDetail(true);
            try {
              const firstDetail = await apiFetch<GrammarReferenceTopic>(
                `/api/grammar-ref/topics/${encodeURIComponent(firstSlug)}`,
              );
              setCached(
                `grammar-ref:detail:${firstSlug}`,
                firstDetail,
                REF_TOPIC_TTL_MS,
              );
              if (active) {
                setDetailCache({ [firstSlug]: firstDetail });
              }
            } catch (detailErr) {
              if (active) {
                setDetailError(
                  detailErr instanceof Error
                    ? detailErr.message
                    : "Gagal memuat detail topik pertama.",
                );
              }
            } finally {
              if (active) setLoadingDetail(false);
            }
          }
        }
      } catch (err) {
        if (active) {
          setListError(
            err instanceof Error
              ? err.message
              : "Gagal mengambil daftar topik referensi A1.",
          );
        }
      } finally {
        if (active) setLoadingTopics(false);
      }
    };

    void loadTopics();
    return () => {
      active = false;
    };
  }, [lastKey]);

  const activeTopic = selectedSlug ? detailCache[selectedSlug] : undefined;
  const correctExamples = (activeTopic?.examples ?? []).filter(
    (ex) => ex.is_correct,
  );
  const incorrectExamples = (activeTopic?.examples ?? []).filter(
    (ex) => !ex.is_correct,
  );

  const handleSelectOption = (questionId: number, option: string) => {
    setSelectedAnswers((prev) => ({
      ...prev,
      [questionId]: {
        choice: option,
        attempts: (prev[questionId]?.attempts ?? 0) + 1,
      },
    }));
  };

  const handleResetQuiz = () => {
    if (!activeTopic?.questions) return;
    setSelectedAnswers((prev) => {
      const next = { ...prev };
      for (const q of activeTopic.questions ?? []) {
        delete next[q.id];
      }
      return next;
    });
  };

  if (loadingTopics) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-10 text-slate-600">
        <Loader2 className="mr-2.5 h-5 w-5 animate-spin text-indigo-600" />
        <span className="text-[15px] font-medium">
          Memuat 8 topik referensi Oxford / Pauzan A1...
        </span>
      </div>
    );
  }

  if (listError) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-900">
        <p className="font-semibold">Gagal memuat referensi kurikulum A1</p>
        <p className="mt-1 text-sm">{listError}</p>
      </div>
    );
  }

  if (topics.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-600">
        Belum ada topik referensi yang dipublikasikan di database.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Navigasi Topik Mobile (dropdown + pills) & Sidebar Desktop */}
      <aside className="lg:col-span-4">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs lg:sticky lg:top-6">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <BookOpen className="h-4.5 w-4.5 text-indigo-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Kurikulum Dasar A1 ({topics.length} Topik)
              </h2>
              <p className="text-xs text-slate-500">
                Referensi terstruktur dari buku Oxford &amp; Pauzan
              </p>
            </div>
          </div>

          <div className="track-summary">
            <b>{plan.mastered} dari {topics.length} topik dikuasai</b>
            <progress aria-label="Topik dikuasai" value={plan.mastered} max={topics.length} />
            {plan.due[0] && plan.due[0].slug !== selectedSlug && (
              <button className="track-link" onClick={() => void fetchTopicDetail(plan.due[0].slug)}>
                {plan.progress.has(plan.due[0].id) ? "Ulangi" : "Pelajari"} · {plan.due[0].title} →
              </button>
            )}
            <details>
              <summary>Cara menghitung progres</summary>
              <p>Selesaikan Latihan 3 langkah. Tiga sesi terjadwal tanpa kesalahan menandai topik dikuasai. Jika ada jawaban yang perlu diperbaiki, ulangi hari ini. Kuis dasar dan kuis harian tetap terpisah.</p>
              <small>{plan.status}</small>
            </details>
          </div>
          {/* Dropdown cepat di HP */}
          <div className="mt-3 lg:hidden">
            <label
              htmlFor="mobile-ref-topic-select"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500"
            >
              Pilih Topik Bacaan
            </label>
            <select
              id="mobile-ref-topic-select"
              value={selectedSlug}
              onChange={(e) => void fetchTopicDetail(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] font-medium text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              {topics.map((t) => (
                <option key={t.id} value={t.slug}>
                  {String(t.learning_order).padStart(2, "0")}. {t.title} (
                  {t.cefr_level}) · {grammarStatus(plan.progress.get(t.id)?.level)}
                </option>
              ))}
            </select>
          </div>

          {/* Daftar kartu di Desktop */}
          <nav
            aria-label="Daftar Topik Referensi A1"
            className="mt-3 hidden space-y-2 lg:block"
          >
            {topics.map((t) => {
              const active = t.slug === selectedSlug;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => void fetchTopicDetail(t.slug)}
                  className={`w-full rounded-xl border p-3 text-left transition-all ${
                    active
                      ? "border-indigo-500 bg-indigo-50/80 shadow-xs"
                      : "border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-bold ${
                        active ? "text-indigo-700" : "text-slate-400"
                      }`}
                    >
                      TOPIK {String(t.learning_order).padStart(2, "0")}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                      {t.cefr_level}
                    </span>
                  </div>
                  <p
                    className={`mt-1 text-[15px] font-semibold leading-snug ${
                      active ? "text-indigo-950" : "text-slate-900"
                    }`}
                  >
                    {t.title}
                  </p>
                  <small className="track-badge">{grammarStatus(plan.progress.get(t.id)?.level)}</small>
                  {t.category?.name && (
                    <p className="mt-1 text-xs text-slate-500">
                      {t.category.name}
                    </p>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </aside>

      {/* Panel Baca Utama */}
      <div className="lg:col-span-8">
        {loadingDetail && !activeTopic ? (
          <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 text-slate-600">
            <Loader2 className="mr-2.5 h-5 w-5 animate-spin text-indigo-600" />
            <span>Membuka materi pembelajaran...</span>
          </div>
        ) : detailError ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-900">
            {detailError}
          </div>
        ) : activeTopic ? (
          <article className="space-y-6 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-6">
            {/* 1–3. Judul, Level CEFR, & Sumber Referensi */}
            <header className="border-b border-slate-100 pb-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-indigo-600 px-3 py-1 text-xs font-bold text-white">
                  CEFR {activeTopic.cefr_level}
                  {activeTopic.cefr_is_estimated ? " (Estimasi)" : ""}
                </span>
                {activeTopic.category?.name && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                    <Layers className="h-3.5 w-3.5 text-slate-500" />
                    {activeTopic.category.name}
                  </span>
                )}
              </div>

              <h2 className="mt-3 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                {String(activeTopic.learning_order).padStart(2, "0")}.{" "}
                {activeTopic.title}
              </h2>
              <GrammarTrack
                key={selectedSlug}
                topic={activeTopic}
                plan={plan}
                clue={basicClue}
                onTopic={(slug) => void fetchTopicDetail(slug)}
                onNote={() => {
                  setNoteSlug(selectedSlug);
                  window.requestAnimationFrame(() => {
                    const input = document.getElementById("grammar-explanation");
                    input?.focus();
                    input?.scrollIntoView({ block: "center" });
                  });
                }}
              />
              <div className="mt-4 flex flex-wrap gap-3">
                <a
                  href="#latihan-topik"
                  className="rounded-xl bg-emerald-800 px-4 py-3 text-sm font-semibold text-white"
                >
                  Kuis dasar & harian
                </a>
                <button
                  type="button"
                  className="rounded-xl border px-4 py-3 text-sm font-semibold"
                  aria-expanded={noteSlug === selectedSlug}
                  onClick={() =>
                    setNoteSlug(noteSlug === selectedSlug ? "" : selectedSlug)
                  }
                >
                  {noteSlug === selectedSlug
                    ? "Tutup catatan"
                    : "+ Catatan topik"}
                </button>
              </div>
              {noteSlug === selectedSlug && (
                <ActiveRecallForm
                  key={selectedSlug}
                  initialTopic={activeTopic.title}
                  onSaved={async (date) => {
                    setNoteSlug("");
                    await onSaved(date);
                  }}
                />
              )}

              <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600 sm:text-sm">
                <p>
                  <strong className="text-slate-800">Sumber Utama:</strong>{" "}
                  {activeTopic.source_book}
                  {activeTopic.source_unit
                    ? ` — ${activeTopic.source_unit}`
                    : ""}
                  {activeTopic.source_pages
                    ? ` (hal. ${activeTopic.source_pages})`
                    : ""}
                </p>
                {activeTopic.secondary_source_book && (
                  <p className="mt-1">
                    <strong className="text-slate-800">
                      Referensi Pendamping:
                    </strong>{" "}
                    {activeTopic.secondary_source_book}
                    {activeTopic.secondary_source_unit
                      ? ` — ${activeTopic.secondary_source_unit}`
                      : ""}
                    {activeTopic.secondary_source_pages
                      ? ` (hal. ${activeTopic.secondary_source_pages})`
                      : ""}
                  </p>
                )}
              </div>
            </header>

            {/* 4 & 5. Penjelasan Sederhana & Fungsi */}
            <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Lightbulb className="h-4.5 w-4.5 text-amber-500" />
                  <span>Penjelasan Sederhana</span>
                </div>
                <p className="mt-2 whitespace-pre-line text-[16px] leading-relaxed text-slate-800">
                  {activeTopic.simple_explanation}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Compass className="h-4.5 w-4.5 text-indigo-600" />
                  <span>Fungsi &amp; Kapan Dipakai</span>
                </div>
                <p className="mt-2 whitespace-pre-line text-[16px] leading-relaxed text-slate-800">
                  {activeTopic.usage_function}
                </p>
              </div>
            </section>

            {/* 6. Core Pattern */}
            <section className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 sm:p-5">
              <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-indigo-900">
                <Sparkles className="h-4 w-4 text-indigo-600" />
                <span>Core Pattern (Rumus Inti)</span>
              </div>
              <p className="mt-2 whitespace-pre-line font-mono text-[15px] leading-relaxed text-indigo-950 sm:text-[16px]">
                {activeTopic.core_pattern}
              </p>
            </section>

            {/* 7. Pattern Recognition */}
            <section className="rounded-xl border border-slate-200 p-4 sm:p-5">
              <div className="flex items-center gap-2 text-base font-bold text-slate-900">
                <FileSearch className="h-4.5 w-4.5 text-sky-600" />
                <span>
                  Cara Mengenali Pola di Kalimat (Pattern Recognition)
                </span>
              </div>
              <p className="mt-2 whitespace-pre-line text-[16px] leading-relaxed text-slate-800">
                {activeTopic.recognition_guide}
              </p>
            </section>

            {/* 8 & 9. Contoh Benar & Kurang Tepat */}
            <section className="space-y-4">
              <h3 className="text-base font-bold text-slate-900">
                Contoh Kalimat Benar vs Perlu Diperhatikan
              </h3>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {/* Contoh Benar */}
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-emerald-800">
                    Kalimat tepat ({correctExamples.length})
                  </p>
                  {correctExamples.map((ex) => (
                    <div
                      key={ex.id}
                      className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5"
                    >
                      <p className="text-[16px] font-semibold leading-relaxed text-slate-900">
                        {ex.sentence_en}
                      </p>
                      {ex.pattern_highlight && (
                        <span className="mt-1.5 inline-block rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-900">
                          Fokus pola: {ex.pattern_highlight}
                        </span>
                      )}
                      {ex.translation_id && (
                        <p className="mt-1.5 text-sm text-slate-600">
                          Arti: {ex.translation_id}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                {/* Contoh Salah / Kontekstual */}
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-amber-800">
                    Perlu diperhatikan ({incorrectExamples.length})
                  </p>
                  {incorrectExamples.map((ex) => (
                    <div
                      key={ex.id}
                      className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5"
                    >
                      <p className="text-[16px] font-semibold leading-relaxed text-slate-900">
                        {ex.sentence_en}
                      </p>
                      {ex.error_reason && (
                        <p className="mt-1.5 text-sm leading-relaxed text-amber-950">
                          {ex.error_reason}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* 10. Perbandingan Pola Mirip */}
            {activeTopic.confusable_comparison && (
              <section className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 sm:p-5">
                <h3 className="text-base font-bold text-sky-950">
                  Perbandingan dengan Pola yang Mirip
                </h3>
                <p className="mt-2 whitespace-pre-line text-[16px] leading-relaxed text-slate-800">
                  {activeTopic.confusable_comparison}
                </p>
              </section>
            )}

            {/* 11. Common Mistakes */}
            {(activeTopic.common_mistakes ?? []).length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4.5 w-4.5 text-amber-600" />
                  <h3 className="text-base font-bold text-slate-900">
                    Common Mistakes (Jebakan yang Sering Terjadi)
                  </h3>
                </div>
                <div className="space-y-3">
                  {(activeTopic.common_mistakes ?? []).map((mistake) => (
                    <div
                      key={mistake.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                    >
                      <h4 className="text-[15px] font-bold text-slate-900">
                        {mistake.title}
                      </h4>
                      <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-2.5 text-sm text-rose-950">
                          <span className="font-semibold">Salah: </span>
                          {mistake.wrong_pattern}
                        </div>
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 text-sm text-emerald-950">
                          <span className="font-semibold">Tepat: </span>
                          {mistake.right_pattern}
                        </div>
                      </div>
                      <p className="mt-2.5 text-[15px] leading-relaxed text-slate-700">
                        {mistake.explanation_id}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 12 & 13. Penerapan IELTS Reading & Writing */}
            {(activeTopic.ielts_reading_tip ||
              activeTopic.ielts_writing_tip) && (
              <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {activeTopic.ielts_reading_tip && (
                  <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <BookOpen className="h-4 w-4 text-emerald-600" />
                      <span>Penerapan di IELTS Reading</span>
                    </div>
                    <p className="mt-2 text-[15px] leading-relaxed text-slate-700">
                      {activeTopic.ielts_reading_tip}
                    </p>
                  </div>
                )}

                {activeTopic.ielts_writing_tip && (
                  <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <PenTool className="h-4 w-4 text-indigo-600" />
                      <span>Penerapan di IELTS Writing</span>
                    </div>
                    <p className="mt-2 text-[15px] leading-relaxed text-slate-700">
                      {activeTopic.ielts_writing_tip}
                    </p>
                  </div>
                )}
              </section>
            )}

            {/* 14 & 15. Latihan Dasar (3 Soal) & Kuis Harian AI (10 Soal Baru/Hari) */}
            <section
              id="latihan-topik"
              className="scroll-mt-24 space-y-4 border-t border-slate-100 pt-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <HelpCircle className="h-5 w-5 text-indigo-600" />
                  <h3 className="text-base font-bold text-slate-900">
                    Latihan &amp; Kuis Harian
                  </h3>
                </div>

                {practiceMode === "basic" &&
                  (activeTopic.questions ?? []).length > 0 && (
                    <button
                      type="button"
                      onClick={handleResetQuiz}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Ulangi</span>
                    </button>
                  )}
              </div>

              {/* Switcher 2 Mode: Latihan Dasar vs Kuis Harian AI */}
              <div
                role="tablist"
                aria-label="Pilih Mode Latihan Grammar"
                className="grid grid-cols-1 gap-1.5 rounded-2xl bg-slate-100 p-1.5 sm:grid-cols-2"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={practiceMode === "basic"}
                  onClick={() => setPracticeMode("basic")}
                  className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold transition-all sm:text-sm ${
                    practiceMode === "basic"
                      ? "bg-white text-indigo-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span>
                    Latihan dasar (
                    {(activeTopic.questions ?? []).length || 3} Soal)
                  </span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={practiceMode === "daily"}
                  onClick={() => setPracticeMode("daily")}
                  className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold transition-all sm:text-sm ${
                    practiceMode === "daily"
                      ? "bg-white text-indigo-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Zap className="h-3.5 w-3.5 text-amber-500" />
                  <span>Kuis harian</span>
                </button>
              </div>

              {practiceMode === "daily" ? (
                <DailyGrammarQuizPanel
                  key={activeTopic.slug}
                  topic={activeTopic}
                />
              ) : (activeTopic.questions ?? []).length > 0 ? (
                <div className="space-y-4">
                  {(activeTopic.questions ?? []).map((q, idx) => {
                    const { choice: chosen, attempts = 0 } =
                      selectedAnswers[q.id] ?? {};
                    const hasAnswered = Boolean(chosen);
                    const isRight = chosen === q.correct_answer;

                    return (
                      <div
                        key={q.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/50 p-4"
                      >
                        <p className="text-[16px] font-semibold text-slate-900">
                          {idx + 1}. {q.prompt}
                        </p>

                        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {q.options.map((opt, optionIndex) => {
                            const isChosen = chosen === opt;
                            const isCorrectOption = opt === q.correct_answer;

                            let style =
                              "border-slate-200 bg-white text-slate-800 hover:border-indigo-300 hover:bg-indigo-50/40";
                            if (isRight) {
                              style = isCorrectOption
                                ? "border-emerald-500 bg-emerald-50 text-emerald-950 font-semibold"
                                : "border-slate-200 bg-white/60 text-slate-500";
                            } else if (isChosen) {
                              style =
                                "border-amber-400 bg-amber-50 text-amber-950";
                            }

                            return (
                              <button
                                key={opt}
                                type="button"
                                disabled={isRight}
                                onClick={() => handleSelectOption(q.id, opt)}
                                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-[15px] transition-colors ${style}`}
                              >
                                <span className="flex items-start gap-2">
                                  <span className="font-semibold">
                                    {String.fromCharCode(65 + optionIndex)}.
                                  </span>
                                  <span>{opt}</span>
                                </span>
                                {isRight && isCorrectOption && (
                                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                                )}
                                {hasAnswered &&
                                  isChosen &&
                                  !isCorrectOption && (
                                    <XCircle className="h-4 w-4 shrink-0 text-amber-700" />
                                  )}
                              </button>
                            );
                          })}
                        </div>

                        {hasAnswered && (
                          <div
                            className={`mt-3 rounded-xl border p-3 text-sm leading-relaxed ${
                              isRight
                                ? "border-emerald-200 bg-emerald-50 text-emerald-950"
                                : "border-amber-200 bg-amber-50 text-amber-950"
                            }`}
                          >
                            <div role="status" aria-live="polite">
                              <p className="font-bold">
                                {isRight
                                  ? attempts > 1
                                    ? "Berhasil kamu perbaiki!"
                                    : "Tepat!"
                                  : attempts > 1
                                    ? "Petunjuk lanjutan"
                                    : "Petunjuk"}
                              </p>
                              <p className="mt-1">
                                {isRight
                                  ? q.explanation_id
                                  : basicClue(q.prompt, attempts)}
                              </p>
                              {!isRight && (
                                <p className="mt-2 font-medium">
                                  Langsung pilih lagi, ya.
                                </p>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
                  Belum ada soal latihan dasar untuk topik ini.
                </div>
              )}
            </section>
          </article>
        ) : null}
      </div>
    </div>
  );
}
