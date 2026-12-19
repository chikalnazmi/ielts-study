"use client";

import { useState } from "react";
import {
  AlertCircle,
  BookOpenCheck,
  Bot,
  CheckCircle2,
  Loader2,
  Lock,
  Plus,
  Save,
  Sparkles,
  X,
} from "lucide-react";
import { ApiError, apiFetch, getLocalDateString } from "@/lib/api";
import { useAIProvider } from "@/context/AIProviderContext";
import {
  CreateGrammarNotePayload,
  GrammarNote,
  GuidedSentenceResult,
  RuleCheckResult,
} from "@/types/grammar";

interface ActiveRecallFormProps {
  defaultDate?: string;
  onSaved: (savedDate: string) => Promise<void> | void;
}

export default function ActiveRecallForm({
  defaultDate,
  onSaved,
}: ActiveRecallFormProps) {
  const { provider } = useAIProvider();

  const [noteDate, setNoteDate] = useState<string>(
    defaultDate || getLocalDateString()
  );
  const [topic, setTopic] = useState<string>("");
  const [source, setSource] = useState<string>("");
  const [userExplanation, setUserExplanation] = useState<string>("");

  // State Step 1: Validasi Rumus
  const [checkingRule, setCheckingRule] = useState<boolean>(false);
  const [ruleResult, setRuleResult] = useState<RuleCheckResult | null>(null);
  const [ruleError, setRuleError] = useState<string | null>(null);
  const [aiNotConfigured, setAiNotConfigured] = useState<boolean>(false);
  const [manualStep2Unlocked, setManualStep2Unlocked] =
    useState<boolean>(false);

  // State Step 2: Latihan Kalimat (No-Spoiler & Multi-Kalimat)
  const [draftSentence, setDraftSentence] = useState<string>("");
  const [checkingSentence, setCheckingSentence] = useState<boolean>(false);
  const [sentenceFeedback, setSentenceFeedback] =
    useState<GuidedSentenceResult | null>(null);
  const [sentencePassedBanner, setSentencePassedBanner] = useState<
    string | null
  >(null);
  const [sentenceError, setSentenceError] = useState<string | null>(null);
  const [passedSentences, setPassedSentences] = useState<string[]>([]);

  // State Simpan Catatan
  const [savingNote, setSavingNote] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const step2Unlocked = ruleResult !== null || manualStep2Unlocked;
  const activeProviderLabel =
    provider === "openai" ? "ChatGPT (GPT-4o mini)" : "Gemini 3.5 Flash-Lite";

  const handleCheckRule = async () => {
    setRuleError(null);
    setAiNotConfigured(false);

    const trimmedTopic = topic.trim();
    const trimmedExplanation = userExplanation.trim();
    if (!trimmedTopic || !trimmedExplanation) {
      setRuleError(
        "Isi dulu Topik Grammar dan penjelasan rumusmu sebelum dicek ke AI."
      );
      return;
    }

    setCheckingRule(true);
    try {
      const result = await apiFetch<RuleCheckResult>(
        "/api/grammar-notes/check-rule",
        {
          method: "POST",
          body: JSON.stringify({
            topic: trimmedTopic,
            user_explanation: trimmedExplanation,
          }),
        }
      );
      setRuleResult(result);
    } catch (err) {
      if (err instanceof ApiError && err.code === "AI_PROVIDER_NOT_CONFIGURED") {
        setAiNotConfigured(true);
        setRuleError(err.message);
      } else if (err instanceof Error) {
        setRuleError(err.message);
      } else {
        setRuleError("Gagal memeriksa rumus ke AI. Silakan coba lagi.");
      }
    } finally {
      setCheckingRule(false);
    }
  };

  const handleCheckSentence = async () => {
    setSentenceError(null);
    setSentencePassedBanner(null);

    const trimmedTopic = topic.trim();
    const trimmedSentence = draftSentence.trim();
    if (!trimmedTopic) {
      setSentenceError("Topik grammar belum diisi.");
      return;
    }
    if (!trimmedSentence) {
      setSentenceError("Tulis dulu satu contoh kalimat bahasa Inggris.");
      return;
    }

    setCheckingSentence(true);
    setSentenceFeedback(null);

    try {
      const result = await apiFetch<GuidedSentenceResult>(
        "/api/grammar-notes/check-sentence",
        {
          method: "POST",
          body: JSON.stringify({
            topic: trimmedTopic,
            rule_explanation: userExplanation.trim(),
            sentence: trimmedSentence,
          }),
        }
      );

      if (result.is_correct) {
        // Kalimat lulus: masukkan daftar lulus dan kosongkan input agar siap bikin kalimat baru lagi
        setPassedSentences((prev) => [...prev, trimmedSentence]);
        setDraftSentence("");
        setSentenceFeedback(null);
        setSentencePassedBanner(
          result.hint_id
            ? `Keren! Mau coba bikin kalimat baru lagi dengan rumus yang sama? (${result.hint_id})`
            : "Keren! Mau coba bikin kalimat baru lagi dengan rumus yang sama?"
        );
      } else {
        // Mode No-Spoiler: tampilkan clue letak & alasan salah, JANGAN hapus teks di kotak input!
        setSentenceFeedback(result);
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === "AI_PROVIDER_NOT_CONFIGURED") {
        setAiNotConfigured(true);
        setSentenceError(err.message);
      } else if (err instanceof Error) {
        setSentenceError(err.message);
      } else {
        setSentenceError("Gagal memeriksa contoh kalimat ke AI.");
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
      "Kalimat ditambahkan ke daftar (Mode Manual). Kamu bisa lanjut bikin kalimat baru lagi."
    );
  };

  const handleRemovePassedSentence = (indexToRemove: number) => {
    setPassedSentences((prev) =>
      prev.filter((_, index) => index !== indexToRemove)
    );
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);

    const trimmedTopic = topic.trim();
    const trimmedExplanation = userExplanation.trim();
    if (!noteDate) {
      setSaveError("Tanggal catatan wajib dipilih.");
      return;
    }
    if (!trimmedTopic || !trimmedExplanation) {
      setSaveError("Topik Grammar dan penjelasan rumus wajib diisi.");
      return;
    }

    const payload: CreateGrammarNotePayload = {
      note_date: noteDate,
      topic: trimmedTopic,
      source: source.trim(),
      user_explanation: trimmedExplanation,
      ai_rule_feedback: ruleResult?.feedback_id ?? "",
      ai_provider: ruleResult?.ai_provider ?? "",
      sentences: passedSentences,
    };

    setSavingNote(true);
    try {
      await apiFetch<GrammarNote>("/api/grammar-notes", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      const savedDate = noteDate;
      // Reset seluruh form setelah berhasil disimpan
      setTopic("");
      setSource("");
      setUserExplanation("");
      setRuleResult(null);
      setRuleError(null);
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
          : "Gagal menyimpan catatan grammar ke database."
      );
    } finally {
      setSavingNote(false);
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
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <BookOpenCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Active Recall: Catatan Grammar Baru
            </h2>
            <p className="text-sm text-slate-600">
              Tulis ulang rumus dengan bahasamu sendiri, validasi ke AI, lalu
              latih membuat kalimat tanpa spoiler jawaban.
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 self-start rounded-full border border-indigo-200 bg-indigo-50/70 px-3 py-1 text-xs font-semibold text-indigo-700 sm:self-center">
          <Sparkles className="h-3.5 w-3.5" />
          <span>AI Aktif: {activeProviderLabel}</span>
        </div>
      </div>

      {/* STEP 1: IDENTITAS & PEMAHAMAN RUMUS */}
      <div className="mt-5 space-y-4">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">
            1
          </span>
          <h3 className="text-base font-semibold text-slate-900">
            Step 1 — Tulis Topik &amp; Jelaskan Rumus
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <div>
            <label
              htmlFor="grammar-note-date"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Tanggal Belajar
            </label>
            <input
              id="grammar-note-date"
              type="date"
              value={noteDate}
              onChange={(e) => setNoteDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label
              htmlFor="grammar-topic"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Topik Grammar <span className="text-rose-500">*</span>
            </label>
            <input
              id="grammar-topic"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Contoh: Present Perfect vs Past Simple"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label
              htmlFor="grammar-source"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Sumber / Paket Estudyme
            </label>
            <input
              id="grammar-source"
              type="text"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="Contoh: Estudyme Grammar Paket 4"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="grammar-explanation"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Jelaskan Rumus &amp; Penggunaannya Pakai Bahasamu Sendiri{" "}
            <span className="text-rose-500">*</span>
          </label>
          <textarea
            id="grammar-explanation"
            rows={4}
            value={userExplanation}
            onChange={(e) => setUserExplanation(e.target.value)}
            placeholder="Contoh: Present Perfect (have/has + V3) dipakai untuk kejadian di masa lalu yang waktunya tidak spesifik atau efeknya masih terasa sekarang. Past Simple (V2) dipakai kalau waktunya sudah jelas selesai di masa lalu seperti yesterday."
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-[16px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleCheckRule}
            disabled={checkingRule}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-[15px] font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {checkingRule ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Bot className="h-4 w-4" />
            )}
            <span>
              {checkingRule ? "Mengecek Rumus..." : "🤖 Cek Rumus ke AI"}
            </span>
          </button>

          {aiNotConfigured && !step2Unlocked && (
            <button
              type="button"
              onClick={() => setManualStep2Unlocked(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-800 transition-colors hover:bg-amber-100"
            >
              Lanjut ke Step 2 Tanpa AI (Mode Manual)
            </button>
          )}
        </div>

        {/* Error Step 1 */}
        {ruleError && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
            <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-600" />
            <div className="space-y-1">
              <p className="font-medium leading-relaxed">{ruleError}</p>
              {aiNotConfigured && (
                <p className="text-xs text-amber-800">
                  Tip: Isi API key di file `.env` / `.env.local` backend agar
                  pengecekan AI aktif, atau gunakan tombol &quot;Lanjut ke Step
                  2 Tanpa AI (Mode Manual)&quot;.
                </p>
              )}
            </div>
          </div>
        )}

        {/* Hasil Evaluasi Rumus dari AI */}
        {ruleResult && (
          <div
            className={`rounded-xl border p-4 ${
              ruleResult.is_accurate
                ? "border-emerald-200 bg-emerald-50/80 text-emerald-950"
                : "border-amber-200 bg-amber-50/80 text-amber-950"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {ruleResult.is_accurate ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                ) : (
                  <AlertCircle className="h-5 w-5 text-amber-600" />
                )}
                <span className="text-sm font-bold">
                  {ruleResult.is_accurate
                    ? "Rumus & Pemahaman Sudah Tepat!"
                    : "Perlu Sedikit Penyempurnaan"}
                </span>
              </div>
              <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                Dicek oleh{" "}
                {ruleResult.ai_provider === "openai" ? "ChatGPT" : "Gemini"}
              </span>
            </div>

            <p className="mt-2 text-[15px] leading-relaxed">
              {ruleResult.feedback_id}
            </p>

            {ruleResult.missing_points &&
              ruleResult.missing_points.length > 0 && (
                <div className="mt-3 rounded-lg bg-white/70 p-3">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-700">
                    Poin yang bisa ditambahkan / diingat:
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-slate-800">
                    {ruleResult.missing_points.map((point, idx) => (
                      <li key={idx}>{point}</li>
                    ))}
                  </ul>
                </div>
              )}
          </div>
        )}
      </div>

      {/* STEP 2: BUAT CONTOH KALIMAT (NO-SPOILER & MULTI-KALIMAT) */}
      <div className="mt-6 border-t border-slate-100 pt-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                step2Unlocked
                  ? "bg-indigo-600 text-white"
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
              Step 2 — Buat Contoh Kalimat Sendiri (Mode No-Spoiler)
            </h3>
          </div>

          {!step2Unlocked && (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-500">
              <Lock className="h-3.5 w-3.5" />
              Cek rumus dulu
            </span>
          )}
        </div>

        {!step2Unlocked ? (
          <div className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-sm text-slate-500">
            Klik tombol <strong>&quot;🤖 Cek Rumus ke AI&quot;</strong> di Step
            1 terlebih dahulu untuk membuka area latihan kalimat.
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="grammar-draft-sentence"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Buat Contoh Kalimat Sendiri
              </label>
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <input
                  id="grammar-draft-sentence"
                  type="text"
                  value={draftSentence}
                  onChange={(e) => setDraftSentence(e.target.value)}
                  placeholder="Tulis 1 kalimat bahasa Inggris menggunakan rumus di atas..."
                  className="w-full flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <button
                  type="button"
                  onClick={handleCheckSentence}
                  disabled={checkingSentence}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-[15px] font-semibold text-white shadow-xs transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {checkingSentence ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Bot className="h-4 w-4" />
                  )}
                  <span>
                    {checkingSentence
                      ? "Memeriksa..."
                      : "🤖 Cek Contoh Kalimat"}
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

            {/* Feedback No-Spoiler saat kalimat belum tepat */}
            {sentenceFeedback && !sentenceFeedback.is_correct && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-amber-900">
                    💡 Petunjuk Perbaikan (No-Spoiler — Edit Langsung di Kotak!)
                  </span>
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <span
                      className={`rounded-full px-2 py-0.5 ${
                        sentenceFeedback.grammar_ok
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-200/80 text-amber-900"
                      }`}
                    >
                      Grammar: {sentenceFeedback.grammar_ok ? "OK" : "Cek lagi"}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 ${
                        sentenceFeedback.context_ok
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-200/80 text-amber-900"
                      }`}
                    >
                      Sesuai Rumus:{" "}
                      {sentenceFeedback.context_ok ? "OK" : "Cek lagi"}
                    </span>
                  </div>
                </div>
                <p className="mt-2 text-[15px] leading-relaxed">
                  {sentenceFeedback.hint_id}
                </p>
              </div>
            )}

            {/* Feedback saat kalimat lulus */}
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
                  Belum ada kalimat yang lulus. Coba buat 1–3 kalimat sendiri di
                  atas!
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
                        onClick={() => handleRemovePassedSentence(idx)}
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
          Catatan yang tersimpan otomatis dihitung ke target &quot;Catatan
          Grammar&quot; harianmu di Home.
        </p>

        <button
          type="submit"
          disabled={savingNote}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-[15px] font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {savingNote ? (
            <Loader2 className="h-4.5 w-4.5 animate-spin" />
          ) : (
            <Save className="h-4.5 w-4.5" />
          )}
          <span>
            {savingNote
              ? "Menyimpan..."
              : "💾 Simpan Catatan Grammar ke Kalender"}
          </span>
        </button>
      </div>
    </form>
  );
}
