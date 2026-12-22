"use client";

import { mastery, type WordReview } from "@/lib/vocabReview";
import { useState } from "react";
import {
  AlertCircle,
  Bot,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Volume2,
} from "lucide-react";
import { ApiError, apiFetch, formatIndonesianDate } from "@/lib/api";
import { speakEnglishWord } from "@/lib/speech";
import { GuidedSentenceResult } from "@/types/grammar";
import { VocabNote, VocabNoteSentence } from "@/types/vocab";

interface VocabNoteCardProps {
  note: VocabNote;
  review?: WordReview;
  focusSentence: boolean;
  onFocused: () => void;
  isMeaningHidden: boolean;
  onToggleMeaning: () => void;
  onUpdated: () => Promise<void> | void;
  onDeleted: () => Promise<void> | void;
}

export default function VocabNoteCard({
  note,
  review,
  focusSentence,
  onFocused,
  isMeaningHidden,
  onToggleMeaning,
  onUpdated,
  onDeleted,
}: VocabNoteCardProps) {
  const [sentences, setSentences] = useState<VocabNoteSentence[]>(
    note.sentences ?? []
  );
  const [showAIFeedback, setShowAIFeedback] = useState<boolean>(false);

  // Mini-form tambah kalimat baru (No-Spoiler)
  const [showAddForm, setShowAddForm] = useState<boolean>(false);
  const [newSentence, setNewSentence] = useState<string>("");
  const [checkingSentence, setCheckingSentence] = useState<boolean>(false);
  const [hintFeedback, setHintFeedback] =
    useState<GuidedSentenceResult | null>(null);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [inlineSuccess, setInlineSuccess] = useState<string | null>(null);
  const [aiNotConfigured, setAiNotConfigured] = useState<boolean>(false);

  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const [deleting, setDeleting] = useState<boolean>(false);

  const handleCheckAndAddSentence = async () => {
    const trimmed = newSentence.trim();
    setInlineError(null);
    setInlineSuccess(null);
    setAiNotConfigured(false);

    if (!trimmed) {
      setInlineError(`Tulis dulu kalimat memakai kata "${note.word}".`);
      return;
    }

    setCheckingSentence(true);
    setHintFeedback(null);
    try {
      const checkRes = await apiFetch<GuidedSentenceResult>(
        "/api/vocab-notes/check-sentence",
        {
          method: "POST",
          body: JSON.stringify({
            word: note.word,
            user_meaning: note.user_meaning,
            sentence: trimmed,
          }),
        }
      );

      if (!checkRes.is_correct) {
        // No-Spoiler: pertahankan teks di input
        setHintFeedback(checkRes);
        return;
      }

      const saved = await apiFetch<VocabNoteSentence>(
        `/api/vocab-notes/${note.id}/sentences`,
        {
          method: "POST",
          body: JSON.stringify({ sentence: trimmed }),
        }
      );
      setSentences((prev) => [...prev, saved]);
      setNewSentence("");
      setHintFeedback(null);
      setInlineSuccess(
        "Keren! Kalimat barumu lulus konteks & grammar. Mau coba bikin lagi?"
      );
      await onUpdated();
    } catch (err) {
      if (err instanceof ApiError && err.code === "AI_PROVIDER_NOT_CONFIGURED") {
        setAiNotConfigured(true);
        setInlineError(err.message);
      } else if (err instanceof Error) {
        setInlineError(err.message);
      } else {
        setInlineError("Gagal memproses kalimat tambahan.");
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
      const saved = await apiFetch<VocabNoteSentence>(
        `/api/vocab-notes/${note.id}/sentences`,
        {
          method: "POST",
          body: JSON.stringify({ sentence: trimmed }),
        }
      );
      setSentences((prev) => [...prev, saved]);
      setNewSentence("");
      setAiNotConfigured(false);
      setInlineSuccess("Kalimat tambahan disimpan (Mode Manual).");
      await onUpdated();
    } catch (err) {
      setInlineError(
        err instanceof Error ? err.message : "Gagal menyimpan kalimat."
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
      await apiFetch<{ deleted_id: number }>(`/api/vocab-notes/${note.id}`, {
        method: "DELETE",
      });
      await onDeleted();
    } catch (err) {
      setInlineError(
        err instanceof Error ? err.message : "Gagal menghapus kosakata."
      );
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  return (
    <article className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5">
      {/* Header Kata + Badge Metadata + Audio + Hapus */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700">
              <Calendar className="h-3.5 w-3.5" />
              {formatIndonesianDate(note.note_date)}
            </span>

            <span className="word-badge">
              {mastery(review)}{review && " · Review " + formatIndonesianDate(review.date)}
            </span>
            {note.ai_provider && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                <Sparkles className="h-3 w-3" />
                {note.ai_provider === "openai" ? "ChatGPT" : "Gemini"}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              {note.word}
            </h3>

            <button
              type="button"
              onClick={() => speakEnglishWord(note.word)}
              title={`Dengarkan pelafalan ${note.word}`}
              aria-label={`Putar suara kata ${note.word}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:border-violet-200 hover:bg-violet-50 hover:text-violet-700"
            >
              <Volume2 className="h-4 w-4" />
            </button>

            {note.part_of_speech && (
              <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-bold text-violet-800">
                {note.part_of_speech}
              </span>
            )}

            {note.phonetic && (
              <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-600">
                {note.phonetic}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-start">
          {confirmDelete ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deleting ? "Menghapus..." : "Ya, Hapus"}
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
              aria-label={`Hapus kosakata ${note.word}`}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Hapus</span>
            </button>
          )}
        </div>
      </div>

      {/* Kotak Arti + Tombol Sembunyikan Arti (Mode Kuis) */}
      <div className="mt-4 rounded-xl border border-violet-100 bg-violet-50/40 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wide text-violet-800">
            Arti Kosakata
          </span>

          <button
            type="button"
            onClick={onToggleMeaning}
            className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-white px-2.5 py-1 text-xs font-semibold text-violet-700 transition-colors hover:bg-violet-50"
          >
            {isMeaningHidden ? (
              <>
                <Eye className="h-3.5 w-3.5" />
                <span>Tampilkan arti</span>
              </>
            ) : (
              <>
                <EyeOff className="h-3.5 w-3.5" />
                <span>Sembunyikan arti</span>
              </>
            )}
          </button>
        </div>

        {isMeaningHidden ? (
          <button
            type="button"
            onClick={onToggleMeaning}
            className="mt-2.5 w-full rounded-xl border border-dashed border-violet-300 bg-white/80 px-4 py-3 text-left text-sm font-medium text-violet-800 transition-colors hover:bg-violet-50"
          >
            Coba ingat arti &quot;{note.word}&quot;, lalu ketuk untuk membuka.
          </button>
        ) : (
          <div className="mt-2 space-y-2.5">
            <p className="whitespace-pre-line text-[16px] font-medium leading-relaxed text-slate-900">
              {note.user_meaning}
            </p>

            {note.ai_meaning_feedback && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowAIFeedback((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 hover:text-violet-900"
                >
                  <Bot className="h-3.5 w-3.5" />
                  <span>
                    {showAIFeedback
                      ? "Sembunyikan Catatan AI"
                      : "Lihat Umpan Balik AI"}
                  </span>
                  {showAIFeedback ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>

                {showAIFeedback && (
                  <p className="mt-2 rounded-lg border border-violet-100 bg-white p-3 text-sm leading-relaxed text-slate-700">
                    {note.ai_meaning_feedback}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Daftar Kalimat Latihan + Mini Input Inline */}
      <div className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-semibold text-slate-800">
            Contoh Kalimat Buatanku ({sentences.length})
          </h4>
          <button
            type="button"
            onClick={() => {
              setShowAddForm((prev) => !prev);
              setInlineError(null);
              setInlineSuccess(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50/70 px-3 py-1.5 text-xs font-semibold text-violet-700 transition-colors hover:bg-violet-100"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah kalimat</span>
          </button>
        </div>

        {sentences.length === 0 ? (
          <p className="mt-2 rounded-xl border border-dashed border-slate-200 px-3.5 py-2.5 text-sm text-slate-500">
            Belum ada contoh kalimat. Klik tombol di atas untuk latihan memakai
            kata <strong>{note.word}</strong>!
          </p>
        ) : (
          <ul className="mt-2.5 space-y-2">
            {sentences.map((s, idx) => (
              <li
                key={s.id}
                className="flex items-start gap-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/40 px-3.5 py-2.5 text-[15px] text-slate-900"
              >
                <span className="mt-0.5 shrink-0 rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">
                  {idx + 1}
                </span>
                <span className="leading-relaxed">{s.sentence}</span>
              </li>
            ))}
          </ul>
        )}

        {(showAddForm || focusSentence) && (
          <div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                ref={focusSentence ? (el) => {
                  if (!el) return;
                  setShowAddForm(true);
                  el.focus();
                  el.scrollIntoView({ block: "center" });
                  onFocused();
                } : undefined}
                aria-label={"Kalimat dengan " + note.word}
                disabled={checkingSentence}
                value={newSentence}
                onChange={(e) => {
                  setNewSentence(e.target.value);
                  setHintFeedback(null);
                  setInlineSuccess(null);
                }}
                placeholder={`Buat kalimat baru memakai "${note.word}"...`}
                className="w-full flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCheckAndAddSentence}
                disabled={checkingSentence}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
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
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-amber-900">
                    Petunjuk
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                    <span
                      className={`rounded-full px-2 py-0.5 ${
                        hintFeedback.context_ok
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-200/80 text-amber-950"
                      }`}
                    >
                      Konteks:{" "}
                      {hintFeedback.context_ok ? "Tepat" : "Perlu dicek"}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 ${
                        hintFeedback.grammar_ok
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-200/80 text-amber-950"
                      }`}
                    >
                      Grammar:{" "}
                      {hintFeedback.grammar_ok ? "Tepat" : "Perlu dicek"}
                    </span>
                  </div>
                </div>
                <p role="status" className="mt-1.5 leading-relaxed">{hintFeedback.hint_id}</p>
                <p className="mt-2 text-sm">
                  {!hintFeedback.context_ok
                    ? "Coba jelaskan situasinya. Apakah “" + note.word + "” sesuai dengan maksudmu?"
                    : "Makna katanya sudah sesuai. Periksa subjek, kata kerja, dan waktu kejadian sebelum mencoba lagi."}
                </p>
              </div>
            )}

            {inlineError && (
              <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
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
              <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-900">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{inlineSuccess}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
