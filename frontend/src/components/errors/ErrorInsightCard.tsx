"use client";
import { RelatedStudy, ReviewBadge } from "./ReviewDesk";
import { errorCard } from "@/lib/errorPractice";
import { ReviewCard } from "../Choice";

import { useState } from "react";
import {
  AlertCircle,
  Bot,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  Image as ImageIcon,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Target,
  Trash2,
} from "lucide-react";
import { ApiError, apiFetch, formatIndonesianDate } from "@/lib/api";
import { GuidedSentenceResult } from "@/types/grammar";
import { ErrorInsight, ErrorInsightSentence } from "@/types/errors";

interface ErrorInsightCardProps {
  insight: ErrorInsight;
  onUpdated: () => Promise<void> | void;
  onDeleted: () => Promise<void> | void;
}

export default function ErrorInsightCard({
  insight,
  onUpdated,
  onDeleted,
}: ErrorInsightCardProps) {
  const [sentences, setSentences] = useState<ErrorInsightSentence[]>(
    insight.sentences ?? [],
  );
  const [showExplanation, setShowExplanation] = useState<boolean>(false);

  // Edit Takeaway inline (PATCH /api/errors/:id)
  const [editingTakeaway, setEditingTakeaway] = useState<boolean>(false);
  const [takeawayDraft, setTakeawayDraft] = useState<string>(
    insight.personal_takeaway ?? "",
  );
  const [savingTakeaway, setSavingTakeaway] = useState<boolean>(false);

  // Mini-form tambah kalimat latihan (No-Spoiler)

  const [open, setOpen] = useState(!insight.correct_answer?.trim());
  const [retry, setRetry] = useState(false);
  const [showAddSentence, setShowAddSentence] = useState<boolean>(false);
  const [newSentence, setNewSentence] = useState<string>("");
  const [checkingSentence, setCheckingSentence] = useState<boolean>(false);
  const [hintFeedback, setHintFeedback] = useState<GuidedSentenceResult | null>(
    null,
  );
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [inlineSuccess, setInlineSuccess] = useState<string | null>(null);
  const [aiNotConfigured, setAiNotConfigured] = useState<boolean>(false);

  // Hapus 2 langkah (warna slate tenang, tanpa merah agresif)
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const [deleting, setDeleting] = useState<boolean>(false);

  const handleSaveTakeaway = async () => {
    setSavingTakeaway(true);
    setInlineError(null);
    try {
      await apiFetch<ErrorInsight>(`/api/errors/${insight.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          personal_takeaway: takeawayDraft.trim(),
        }),
      });
      setEditingTakeaway(false);
      await onUpdated();
    } catch (err) {
      setInlineError(
        err instanceof Error ? err.message : "Gagal memperbarui catatan.",
      );
    } finally {
      setSavingTakeaway(false);
    }
  };

  const handleCheckAndAddSentence = async () => {
    const trimmed = newSentence.trim();
    setInlineError(null);
    setInlineSuccess(null);
    setAiNotConfigured(false);

    if (!trimmed) {
      setInlineError("Tulis dulu 1 kalimat latihan.");
      return;
    }

    setCheckingSentence(true);
    setHintFeedback(null);

    try {
      const checkRes = await apiFetch<GuidedSentenceResult>(
        "/api/errors/check-sentence",
        {
          method: "POST",
          body: JSON.stringify({
            category: insight.category,
            ai_explanation:
              insight.ai_explanation ||
              insight.personal_takeaway ||
              insight.question_text,
            target_pattern: insight.target_pattern || "",
            practice_instruction: insight.practice_instruction || "",
            sentence: trimmed,
          }),
        },
      );

      if (!checkRes.is_correct) {
        // Mode No-Spoiler: pertahankan teks input
        setHintFeedback(checkRes);
        return;
      }

      const saved = await apiFetch<ErrorInsightSentence>(
        `/api/errors/${insight.id}/sentences`,
        {
          method: "POST",
          body: JSON.stringify({
            sentence: trimmed,
            target_pattern: insight.target_pattern || "",
            practice_instruction: insight.practice_instruction || "",
          }),
        },
      );
      setSentences((prev) => [...prev, saved]);
      setNewSentence("");
      setHintFeedback(null);
      setInlineSuccess(
        "Keren! Kalimat tambahan berhasil lulus & tersimpan. Mau coba bikin lagi?",
      );
      await onUpdated();
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.code === "AI_PROVIDER_NOT_CONFIGURED"
      ) {
        setAiNotConfigured(true);
        setInlineError(err.message);
      } else if (err instanceof Error) {
        setInlineError(err.message);
      } else {
        setInlineError("Gagal memproses kalimat latihan.");
      }
    } finally {
      setCheckingSentence(false);
    }
  };

  const handleManualSaveSentence = async () => {
    const trimmed = newSentence.trim();
    if (!trimmed) return;
    setCheckingSentence(true);
    setInlineError(null);
    try {
      const saved = await apiFetch<ErrorInsightSentence>(
        `/api/errors/${insight.id}/sentences`,
        {
          method: "POST",
          body: JSON.stringify({
            sentence: trimmed,
            target_pattern: insight.target_pattern || "",
            practice_instruction: insight.practice_instruction || "",
          }),
        },
      );
      setSentences((prev) => [...prev, saved]);
      setNewSentence("");
      setAiNotConfigured(false);
      setInlineSuccess("Kalimat latihan ditambahkan (Mode Manual).");
      await onUpdated();
    } catch (err) {
      setInlineError(
        err instanceof Error ? err.message : "Gagal menyimpan kalimat.",
      );
    } finally {
      setCheckingSentence(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setDeleting(true);
    try {
      await apiFetch<{ deleted_id: number }>(`/api/errors/${insight.id}`, {
        method: "DELETE",
      });
      await onDeleted();
    } catch (err) {
      setInlineError(
        err instanceof Error ? err.message : "Gagal menghapus refleksi.",
      );
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  const displayReason = insight.is_reason_accurate
    ? insight.ai_predicted_reason
    : insight.user_actual_reason || insight.ai_predicted_reason;

  return (
    <article className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5">
      {/* Header Badge & Aksi */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700">
            <Calendar className="h-3.5 w-3.5" />
            {formatIndonesianDate(insight.log_date)}
          </span>

          <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700">
            {insight.category}
          </span>

          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
            {insight.source_type === "screenshot_ocr" ? (
              <>
                <ImageIcon className="h-3 w-3" />
                OCR In-Memory
              </>
            ) : (
              "Teks"
            )}
          </span>

          {insight.ai_provider && (
            <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-700">
              <Sparkles className="h-3 w-3" />
              {insight.ai_provider === "openai" ? "ChatGPT" : "Gemini"}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 self-end sm:self-start">
          {confirmDelete ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-900 disabled:opacity-60"
              >
                {deleting ? "Menghapus..." : "Konfirmasi Hapus"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleDelete}
              aria-label="Hapus catatan refleksi"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Hapus</span>
            </button>
          )}
        </div>
      </div>

      {!retry && (
        <p className="mt-4 whitespace-pre-line font-semibold">
          {open ? insight.question_text : errorCard(insight.question_text, insight.correct_answer, insight.user_wrong_answer).prompt}
        </p>
      )}
      {insight.correct_answer?.trim() && (
        <div className="mt-4">
          <ReviewBadge id={insight.id} />
          <div className="review-tools">
          <button
            type="button"
            className="ej-action"
            onClick={() => setRetry(!retry)}
          >
            {retry ? "Tutup latihan" : "Coba ulang tanpa kunci"}
          </button>
          {!retry && <button className="ej-choice" aria-pressed={false} aria-expanded={open}
            onClick={() => setOpen(!open)}>{open ? "Tutup pembahasan" : "Lihat pembahasan"}</button>}
          </div>
          {retry && (
            <ReviewCard
              item={insight}
              label="Latihan kalimat"
              next={() => {
                setRetry(false);
                setOpen(true);
                setShowAddSentence(true);
              }}
            />
          )}
        </div>
      )}
      {!retry && open && (
        <>
          <RelatedStudy item={insight} />
          {/* Perbandingan Pilihan Awal (Slate Netral) vs Jawaban Tepat (Teal Tenang) */}
          {(insight.user_wrong_answer || insight.correct_answer) && (
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-100/70 px-3.5 py-2.5">
                <span className="block text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Pilihan Awal
                </span>
                <p className="mt-0.5 text-[15px] font-medium text-slate-700">
                  {insight.user_wrong_answer || "—"}
                </p>
              </div>

              <div className="rounded-xl border border-teal-200 bg-teal-50/70 px-3.5 py-2.5">
                <span className="block text-[11px] font-bold uppercase tracking-wide text-teal-800">
                  Jawaban tepat
                </span>
                <p className="mt-0.5 text-[15px] font-semibold text-teal-950">
                  {insight.correct_answer || "—"}
                </p>
              </div>
            </div>
          )}

          {/* Alasan Terkecoh & Refleksi */}
          <div className="mt-3.5 space-y-2.5">
            {displayReason && (
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-indigo-800">
                    Kenapa Sempat Memilih Itu
                  </span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                    {insight.is_reason_accurate
                      ? "Sesuai dugaan"
                      : "Catatan sendiri"}
                  </span>
                </div>
                <p className="mt-1.5 text-[15px] leading-relaxed text-slate-800">
                  {displayReason}
                </p>
              </div>
            )}

            {/* Takeaway (bisa diedit langsung) */}
            <div className="rounded-xl border border-sky-200/80 bg-sky-50/50 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-sky-800">
                  Catatan saya
                </span>
                {!editingTakeaway && (
                  <button
                    type="button"
                    onClick={() => setEditingTakeaway(true)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-900"
                  >
                    <Edit3 className="h-3 w-3" />
                    <span>Edit</span>
                  </button>
                )}
              </div>

              {editingTakeaway ? (
                <div className="mt-2 space-y-2">
                  <textarea
                    rows={2}
                    value={takeawayDraft}
                    onChange={(e) => setTakeawayDraft(e.target.value)}
                    className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-[16px] text-slate-900 focus:border-sky-500 focus:outline-none"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSaveTakeaway}
                      disabled={savingTakeaway}
                      className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{savingTakeaway ? "Menyimpan..." : "Simpan"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTakeaway(false);
                        setTakeawayDraft(insight.personal_takeaway ?? "");
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              ) : (
                <p className="mt-1.5 whitespace-pre-line text-[15px] leading-relaxed text-slate-800">
                  {insight.personal_takeaway ||
                    "Belum ada catatan takeaway — klik Edit kalau mau menambahkan ringkasan pribadimu."}
                </p>
              )}
            </div>
          </div>

          {/* Penjelasan Pola AI (Collapsible) */}
          {insight.ai_explanation && (
            <div className="mt-3">
              <button
                type="button"
                onClick={() => setShowExplanation((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                <Bot className="h-3.5 w-3.5 text-sky-600" />
                <span>
                  {showExplanation
                    ? "Sembunyikan Penjelasan Pola"
                    : "Lihat Penjelasan Pola Soal"}
                </span>
                {showExplanation ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>

              {showExplanation && (
                <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-700">
                  {insight.ai_explanation}
                </div>
              )}
            </div>
          )}
        </>
      )}
      {/* Daftar Kalimat Latihan + Mini Input */}
      <div
        hidden={retry || !open}
        className="mt-4 border-t border-slate-100 pt-3.5 space-y-3"
      >
        {/* Ringkasan Misi / Pola Latihan di Kartu Arsip */}
        {(insight.target_pattern ||
          insight.practice_instruction ||
          showAddSentence) && (
          <div className="rounded-xl border border-sky-200/90 bg-sky-50/70 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-sky-900">
                <Target className="h-3.5 w-3.5 text-sky-600" />
                🎯 Misi Latihan Kalimat
              </span>
              <span className="rounded-lg border border-indigo-200 bg-white px-2.5 py-0.5 text-xs font-bold text-indigo-700">
                Pola Inti: {insight.target_pattern || insight.category}
              </span>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-800 sm:text-base">
              {insight.practice_instruction ||
                `Buat kalimat bahasa Inggris baru menerapkan pola "${
                  insight.target_pattern || insight.category
                }" dengan topik bebas (sehari-hari, kerja, atau kuliah).`}
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-semibold text-slate-800">
            Kalimat Latihan Ulang ({sentences.length})
          </h4>
          <button
            type="button"
            onClick={() => {
              setShowAddSentence((prev) => !prev);
              setInlineError(null);
              setInlineSuccess(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>＋ Cek &amp; Tambah Kalimat Baru</span>
          </button>
        </div>

        {sentences.length > 0 && (
          <ul className="mt-2.5 space-y-2">
            {sentences.map((s, idx) => (
              <li
                key={s.id}
                className="flex items-start gap-2.5 rounded-xl border border-teal-200/80 bg-teal-50/40 px-3.5 py-2.5 text-[15px] text-slate-900"
              >
                <span className="mt-0.5 shrink-0 rounded-md bg-teal-100 px-2 py-0.5 text-xs font-bold text-teal-800">
                  {idx + 1}
                </span>
                <span className="leading-relaxed">{s.sentence}</span>
              </li>
            ))}
          </ul>
        )}

        {showAddSentence && (
          <div className="mt-3 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={newSentence}
                disabled={checkingSentence}
                onChange={(e) => { setNewSentence(e.target.value); setHintFeedback(null); }}
                placeholder={`Buat kalimat baru pola ${insight.category}...`}
                className="w-full flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCheckAndAddSentence}
                disabled={checkingSentence}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
              >
                {checkingSentence ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Bot className="h-4 w-4" />
                )}
                <span>{checkingSentence ? "Mengecek..." : "Cek & Tambah"}</span>
              </button>
            </div>

            {hintFeedback && !hintFeedback.is_correct && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                <p className="font-bold text-amber-900">
                  Petunjuk
                </p>
                <p className="mt-1 leading-relaxed">{hintFeedback.hint_id}</p>
              </div>
            )}

            {inlineError && (
              <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>{inlineError}</span>
                </div>
                {aiNotConfigured && (
                  <button
                    type="button"
                    onClick={handleManualSaveSentence}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Simpan Kalimat Tanpa AI (Mode Manual)
                  </button>
                )}
              </div>
            )}

            {inlineSuccess && (
              <div className="flex items-start gap-2 rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm font-medium text-teal-950">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                <span>{inlineSuccess}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
