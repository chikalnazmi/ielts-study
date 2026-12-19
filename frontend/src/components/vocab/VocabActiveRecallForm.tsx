"use client";

import { useState } from "react";
import {
  AlertCircle,
  BookOpenText,
  Bot,
  CheckCircle2,
  Loader2,
  Lock,
  Plus,
  Save,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import { ApiError, apiFetch, getLocalDateString } from "@/lib/api";
import { speakEnglishWord } from "@/lib/speech";
import { useAIProvider } from "@/context/AIProviderContext";
import { GuidedSentenceResult } from "@/types/grammar";
import {
  CreateVocabNotePayload,
  VocabMeaningCheckResult,
  VocabNote,
} from "@/types/vocab";

interface VocabActiveRecallFormProps {
  defaultDate?: string;
  onSaved: (savedDate: string) => Promise<void> | void;
}

export default function VocabActiveRecallForm({
  defaultDate,
  onSaved,
}: VocabActiveRecallFormProps) {
  const { provider } = useAIProvider();

  const [noteDate, setNoteDate] = useState<string>(
    defaultDate || getLocalDateString()
  );
  const [word, setWord] = useState<string>("");
  const [userMeaning, setUserMeaning] = useState<string>("");
  const [partOfSpeech, setPartOfSpeech] = useState<string>("");
  const [phonetic, setPhonetic] = useState<string>("");

  // Step 1: Validasi Arti ke AI
  const [checkingMeaning, setCheckingMeaning] = useState<boolean>(false);
  const [meaningResult, setMeaningResult] =
    useState<VocabMeaningCheckResult | null>(null);
  const [meaningError, setMeaningError] = useState<string | null>(null);
  const [aiNotConfigured, setAiNotConfigured] = useState<boolean>(false);
  const [manualStep2Unlocked, setManualStep2Unlocked] =
    useState<boolean>(false);

  // Step 2: Latihan Kalimat Konteks & Grammar (No-Spoiler)
  const [draftSentence, setDraftSentence] = useState<string>("");
  const [checkingSentence, setCheckingSentence] = useState<boolean>(false);
  const [sentenceFeedback, setSentenceFeedback] =
    useState<GuidedSentenceResult | null>(null);
  const [sentencePassedBanner, setSentencePassedBanner] = useState<
    string | null
  >(null);
  const [sentenceError, setSentenceError] = useState<string | null>(null);
  const [passedSentences, setPassedSentences] = useState<string[]>([]);

  // Simpan Catatan
  const [saving, setSaving] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const step2Unlocked = meaningResult !== null || manualStep2Unlocked;
  const activeProviderLabel =
    provider === "openai" ? "ChatGPT (GPT-4o mini)" : "Gemini 3.5 Flash-Lite";

  const handleCheckMeaning = async () => {
    setMeaningError(null);
    setAiNotConfigured(false);

    const trimmedWord = word.trim();
    const trimmedMeaning = userMeaning.trim();
    if (!trimmedWord || !trimmedMeaning) {
      setMeaningError(
        "Isi dulu Kosakata dari Estudyme dan artinya menurut pemahamanmu."
      );
      return;
    }

    setCheckingMeaning(true);
    try {
      const res = await apiFetch<VocabMeaningCheckResult>(
        "/api/vocab-notes/check-meaning",
        {
          method: "POST",
          body: JSON.stringify({
            word: trimmedWord,
            user_meaning: trimmedMeaning,
          }),
        }
      );
      setMeaningResult(res);
      if (res.part_of_speech) setPartOfSpeech(res.part_of_speech);
      if (res.phonetic) setPhonetic(res.phonetic);
    } catch (err) {
      if (err instanceof ApiError && err.code === "AI_PROVIDER_NOT_CONFIGURED") {
        setAiNotConfigured(true);
        setMeaningError(err.message);
      } else if (err instanceof Error) {
        setMeaningError(err.message);
      } else {
        setMeaningError("Gagal memeriksa arti kosakata ke AI.");
      }
    } finally {
      setCheckingMeaning(false);
    }
  };

  const handleCheckSentence = async () => {
    setSentenceError(null);
    setSentencePassedBanner(null);

    const trimmedWord = word.trim();
    const trimmedSentence = draftSentence.trim();
    if (!trimmedWord) {
      setSentenceError("Kosakata belum diisi.");
      return;
    }
    if (!trimmedSentence) {
      setSentenceError(
        `Tulis dulu 1 contoh kalimat memakai kata "${trimmedWord}".`
      );
      return;
    }

    setCheckingSentence(true);
    setSentenceFeedback(null);
    try {
      const res = await apiFetch<GuidedSentenceResult>(
        "/api/vocab-notes/check-sentence",
        {
          method: "POST",
          body: JSON.stringify({
            word: trimmedWord,
            user_meaning: userMeaning.trim(),
            sentence: trimmedSentence,
          }),
        }
      );

      if (res.is_correct) {
        setPassedSentences((prev) => [...prev, trimmedSentence]);
        setDraftSentence("");
        setSentenceFeedback(null);
        setSentencePassedBanner(
          res.hint_id
            ? `Keren! Konteks & grammar sudah tepat. Mau coba bikin kalimat baru lagi dengan kata ini? (${res.hint_id})`
            : "Keren! Konteks & grammar sudah tepat. Mau coba bikin kalimat baru lagi dengan kata ini?"
        );
      } else {
        // Aturan No-Spoiler: JANGAN hapus teks di input agar user memperbaiki sendiri
        setSentenceFeedback(res);
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === "AI_PROVIDER_NOT_CONFIGURED") {
        setAiNotConfigured(true);
        setSentenceError(err.message);
      } else if (err instanceof Error) {
        setSentenceError(err.message);
      } else {
        setSentenceError("Gagal memeriksa kalimat kosakata.");
      }
    } finally {
      setCheckingSentence(false);
    }
  };

  const handleManualAddSentence = () => {
    const trimmed = draftSentence.trim();
    if (!trimmed) {
      setSentenceError("Tulis dulu kalimat sebelum ditambahkan.");
      return;
    }
    setSentenceError(null);
    setSentenceFeedback(null);
    setPassedSentences((prev) => [...prev, trimmed]);
    setDraftSentence("");
    setSentencePassedBanner(
      "Kalimat ditambahkan ke daftar (Mode Manual). Silakan bikin kalimat lain lagi bila mau!"
    );
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);

    const trimmedWord = word.trim();
    const trimmedMeaning = userMeaning.trim();
    if (!noteDate) {
      setSaveError("Tanggal belajar wajib dipilih.");
      return;
    }
    if (!trimmedWord || !trimmedMeaning) {
      setSaveError("Kosakata dan artinya wajib diisi sebelum disimpan.");
      return;
    }

    const payload: CreateVocabNotePayload = {
      note_date: noteDate,
      word: trimmedWord,
      part_of_speech: partOfSpeech.trim(),
      phonetic: phonetic.trim(),
      user_meaning: trimmedMeaning,
      ai_meaning_feedback: meaningResult?.feedback_id ?? "",
      ai_provider: meaningResult?.ai_provider ?? "",
      sentences: passedSentences,
    };

    setSaving(true);
    try {
      await apiFetch<VocabNote>("/api/vocab-notes", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      const savedDate = noteDate;
      setWord("");
      setUserMeaning("");
      setPartOfSpeech("");
      setPhonetic("");
      setMeaningResult(null);
      setMeaningError(null);
      setAiNotConfigured(false);
      setManualStep2Unlocked(false);
      setDraftSentence("");
      setSentenceFeedback(null);
      setSentencePassedBanner(null);
      setSentenceError(null);
      setPassedSentences([]);

      await onSaved(savedDate);
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan kosakata ke database."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSaveNote}
      className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-6"
    >
      {/* Header Form */}
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
            <BookOpenText className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Active Recall: Catat Kosakata Baru dari Estudyme
            </h2>
            <p className="text-sm text-slate-600">
              Input kosakata yang baru kamu temui, uji pemahaman artinya ke AI,
              lalu latih pemakaiannya dalam kalimat.
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 self-start rounded-full border border-violet-200 bg-violet-50/70 px-3 py-1 text-xs font-semibold text-violet-700 sm:self-center">
          <Sparkles className="h-3.5 w-3.5" />
          <span>AI Aktif: {activeProviderLabel}</span>
        </div>
      </div>

      {/* STEP 1: INPUT KOSAKATA MANDIRI & CEK ARTI */}
      <div className="mt-5 space-y-4">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-violet-600 text-xs font-bold text-white">
            1
          </span>
          <h3 className="text-base font-semibold text-slate-900">
            Step 1 — Input Kosakata &amp; Tebak Artinya
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-12">
          <div className="sm:col-span-4">
            <label
              htmlFor="vocab-note-date"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Tanggal Belajar
            </label>
            <input
              id="vocab-note-date"
              type="date"
              value={noteDate}
              onChange={(e) => setNoteDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
            />
          </div>

          <div className="sm:col-span-8">
            <label
              htmlFor="vocab-word-input"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Kosakata (dari Estudyme) <span className="text-rose-500">*</span>
            </label>
            <div className="flex gap-2">
              <input
                id="vocab-word-input"
                type="text"
                value={word}
                onChange={(e) => setWord(e.target.value)}
                placeholder="Contoh: mitigate, feasible, reluctant"
                className="w-full flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
              />
              <button
                type="button"
                onClick={() => speakEnglishWord(word)}
                disabled={!word.trim()}
                title="Dengarkan pelafalan kata (Web Speech)"
                aria-label="Dengarkan pelafalan kosakata"
                className="inline-flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-slate-50 text-slate-700 transition-colors hover:bg-violet-50 hover:text-violet-700 disabled:opacity-40"
              >
                <Volume2 className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>

        <div>
          <label
            htmlFor="vocab-meaning-input"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Artinya Menurutku (Indo / Inggris){" "}
            <span className="text-rose-500">*</span>
          </label>
          <textarea
            id="vocab-meaning-input"
            rows={2}
            value={userMeaning}
            onChange={(e) => setUserMeaning(e.target.value)}
            placeholder="Contoh: mengurangi atau meringankan dampak buruk sesuatu"
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleCheckMeaning}
            disabled={checkingMeaning}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-[15px] font-semibold text-white shadow-xs transition-colors hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {checkingMeaning ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Bot className="h-4 w-4" />
            )}
            <span>
              {checkingMeaning
                ? "Mengecek Arti..."
                : "🤖 Cek Kebenaran Arti ke AI"}
            </span>
          </button>

          {aiNotConfigured && !step2Unlocked && (
            <button
              type="button"
              onClick={() => setManualStep2Unlocked(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-800 transition-colors hover:bg-amber-100"
            >
              Lanjut Step 2 Tanpa AI (Mode Manual)
            </button>
          )}
        </div>

        {meaningError && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
            <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-600" />
            <div className="space-y-1">
              <p className="font-medium leading-relaxed">{meaningError}</p>
              {aiNotConfigured && (
                <p className="text-xs text-amber-800">
                  Tip: Isi API key di `.env` / `.env.local` backend agar cek
                  arti otomatis aktif, atau gunakan Mode Manual.
                </p>
              )}
            </div>
          </div>
        )}

        {/* Hasil Evaluasi Arti dari AI */}
        {meaningResult && (
          <div
            className={`rounded-xl border p-4 ${
              meaningResult.is_accurate
                ? "border-emerald-200 bg-emerald-50/80 text-emerald-950"
                : "border-amber-200 bg-amber-50/80 text-amber-950"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {meaningResult.is_accurate ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                ) : (
                  <AlertCircle className="h-5 w-5 text-amber-600" />
                )}
                <span className="text-sm font-bold">
                  {meaningResult.is_accurate
                    ? "Pemahaman Arti Sudah Tepat!"
                    : "Arti Bisa Disedikitkan / Diluruskan (Revisi lalu Cek Lagi)"}
                </span>

                {partOfSpeech && (
                  <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-bold text-violet-800">
                    {partOfSpeech}
                  </span>
                )}
                {phonetic && (
                  <span className="rounded-full bg-white/90 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
                    {phonetic}
                  </span>
                )}
              </div>

              <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                {meaningResult.ai_provider === "openai" ? "ChatGPT" : "Gemini"}
              </span>
            </div>

            <p className="mt-2 text-[15px] leading-relaxed">
              {meaningResult.feedback_id}
            </p>
          </div>
        )}

        {/* Input opsional kelas kata & fonetik saat Mode Manual */}
        {manualStep2Unlocked && !meaningResult && (
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="vocab-manual-pos"
                className="mb-1 block text-xs font-semibold text-slate-600"
              >
                Part of Speech (Opsional)
              </label>
              <input
                id="vocab-manual-pos"
                type="text"
                value={partOfSpeech}
                onChange={(e) => setPartOfSpeech(e.target.value)}
                placeholder="Misal: verb / noun / adjective"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-[16px] text-slate-900"
              />
            </div>
            <div>
              <label
                htmlFor="vocab-manual-phonetic"
                className="mb-1 block text-xs font-semibold text-slate-600"
              >
                Phonetic (Opsional)
              </label>
              <input
                id="vocab-manual-phonetic"
                type="text"
                value={phonetic}
                onChange={(e) => setPhonetic(e.target.value)}
                placeholder="Misal: /ˈmɪt.ɪ.ɡeɪt/"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-[16px] text-slate-900"
              />
            </div>
          </div>
        )}
      </div>

      {/* STEP 2: BUAT CONTOH KALIMAT (KONTEKS + GRAMMAR, NO-SPOILER) */}
      <div className="mt-6 border-t border-slate-100 pt-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                step2Unlocked
                  ? "bg-violet-600 text-white"
                  : "bg-slate-200 text-slate-500"
              }`}
            >
              2
            </span>
            <h3
              className={`text-base font-semibold ${
                step2Unlocked ? "text-slate-900" : "text-slate-400"
              }`}
            >
              Step 2 — Buat Contoh Kalimat Memakai Kata Ini (No-Spoiler)
            </h3>
          </div>

          {!step2Unlocked && (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-500">
              <Lock className="h-3.5 w-3.5" />
              Cek arti dulu
            </span>
          )}
        </div>

        {!step2Unlocked ? (
          <div className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-sm text-slate-500">
            Klik tombol <strong>&quot;🤖 Cek Kebenaran Arti ke AI&quot;</strong>{" "}
            di Step 1 terlebih dahulu untuk membuka area latihan kalimat.
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="vocab-draft-sentence"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Buat Contoh Kalimat Memakai Kata{" "}
                <strong className="text-violet-700">
                  {word.trim() || "Ini"}
                </strong>
              </label>
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <input
                  id="vocab-draft-sentence"
                  type="text"
                  value={draftSentence}
                  onChange={(e) => setDraftSentence(e.target.value)}
                  placeholder={`Tulis kalimat bahasa Inggris menggunakan "${
                    word.trim() || "kata ini"
                  }"...`}
                  className="w-full flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                />
                <button
                  type="button"
                  onClick={handleCheckSentence}
                  disabled={checkingSentence}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-[15px] font-semibold text-white shadow-xs transition-colors hover:bg-slate-800 disabled:opacity-60"
                >
                  {checkingSentence ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Bot className="h-4 w-4" />
                  )}
                  <span>
                    {checkingSentence
                      ? "Memeriksa..."
                      : "🤖 Cek Konteks & Grammar"}
                  </span>
                </button>
              </div>

              {(aiNotConfigured || manualStep2Unlocked) && (
                <div className="mt-2">
                  <button
                    type="button"
                    onClick={handleManualAddSentence}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah ke Daftar Kalimat (Manual)
                  </button>
                </div>
              )}
            </div>

            {sentenceError && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>{sentenceError}</span>
              </div>
            )}

            {/* Clue No-Spoiler dengan 2 Indikator Terpisah: Konteks Makna & Grammar */}
            {sentenceFeedback && !sentenceFeedback.is_correct && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-amber-900">
                    💡 Petunjuk Perbaikan (No-Spoiler — Edit Langsung di Kotak!)
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                    <span
                      className={`rounded-full px-2.5 py-0.5 ${
                        sentenceFeedback.context_ok
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-200/80 text-amber-950"
                      }`}
                    >
                      Konteks Makna:{" "}
                      {sentenceFeedback.context_ok ? "✅ Tepat" : "⚠️ Belum Pas"}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 ${
                        sentenceFeedback.grammar_ok
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-200/80 text-amber-950"
                      }`}
                    >
                      Grammar:{" "}
                      {sentenceFeedback.grammar_ok ? "✅ Tepat" : "⚠️ Perlu Dicek"}
                    </span>
                  </div>
                </div>
                <p className="mt-2 text-[15px] leading-relaxed">
                  {sentenceFeedback.hint_id}
                </p>
              </div>
            )}

            {sentencePassedBanner && (
              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-950">
                <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald-600" />
                <p className="font-medium leading-relaxed">
                  {sentencePassedBanner}
                </p>
              </div>
            )}

            {/* Daftar Kalimat Lulus */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-slate-800">
                  ✅ Kalimat Lulus ({passedSentences.length})
                </h4>
                <span className="text-xs text-slate-500">
                  Bisa tambah beberapa kalimat sekaligus
                </span>
              </div>

              {passedSentences.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">
                  Belum ada kalimat yang lulus. Coba buat 1–3 kalimat konteks
                  di atas!
                </p>
              ) : (
                <ul className="mt-2.5 space-y-2">
                  {passedSentences.map((item, idx) => (
                    <li
                      key={`${idx}-${item}`}
                      className="flex items-start justify-between gap-2 rounded-lg border border-emerald-200/80 bg-white px-3 py-2 text-[15px] text-slate-800"
                    >
                      <div className="flex items-start gap-2">
                        <span className="mt-0.5 rounded-md bg-emerald-100 px-1.5 py-0.5 text-xs font-bold text-emerald-800">
                          #{idx + 1} ✅
                        </span>
                        <span className="leading-relaxed">{item}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setPassedSentences((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        aria-label={`Hapus kalimat #${idx + 1}`}
                        className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Save Footer */}
      {saveError && (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{saveError}</span>
        </div>
      )}

      <div className="mt-5 flex flex-col gap-2.5 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-slate-500">
          Setiap kosakata tersimpan otomatis dihitung ke target &quot;Kosakata
          Baru&quot; harianmu di Home.
        </p>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-[15px] font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-60"
        >
          {saving ? (
            <Loader2 className="h-4.5 w-4.5 animate-spin" />
          ) : (
            <Save className="h-4.5 w-4.5" />
          )}
          <span>
            {saving
              ? "Menyimpan..."
              : "💾 Simpan Kosakata ke Kalender"}
          </span>
        </button>
      </div>
    </form>
  );
}
