"use client";

import { useState } from "react";
import {
  AlertCircle,
  BookMarked,
  Bot,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  ApiError,
  apiFetch,
  formatIndonesianDate,
} from "@/lib/api";
import {
  GrammarNote,
  GrammarNoteSentence,
  GuidedSentenceResult,
} from "@/types/grammar";

interface GrammarNoteArchiveCardProps {
  note: GrammarNote;
  onNoteUpdated: () => Promise<void> | void;
  onNoteDeleted: (deletedId: number) => Promise<void> | void;
}

export default function GrammarNoteArchiveCard({
  note,
  onNoteUpdated,
  onNoteDeleted,
}: GrammarNoteArchiveCardProps) {
  const [sentences, setSentences] = useState<GrammarNoteSentence[]>(
    note.sentences ?? []
  );
  const [showAIFeedback, setShowAIFeedback] = useState<boolean>(false);

  // Mini-form tambah kalimat langsung dari kartu arsip
  const [showAddForm, setShowAddForm] = useState<boolean>(false);
  const [newSentence, setNewSentence] = useState<string>("");
  const [checkingSentence, setCheckingSentence] = useState<boolean>(false);
  const [hintFeedback, setHintFeedback] =
    useState<GuidedSentenceResult | null>(null);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [inlineSuccess, setInlineSuccess] = useState<string | null>(null);
  const [aiNotConfigured, setAiNotConfigured] = useState<boolean>(false);

  // Konfirmasi hapus 2 klik agar aman di HP tanpa popup native yang mengganggu
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const [deleting, setDeleting] = useState<boolean>(false);

  const handleCheckAndAddSentence = async () => {
    const trimmed = newSentence.trim();
    setInlineError(null);
    setInlineSuccess(null);
    setAiNotConfigured(false);

    if (!trimmed) {
      setInlineError("Tulis dulu contoh kalimat baru yang ingin dicek.");
      return;
    }

    setCheckingSentence(true);
    setHintFeedback(null);

    try {
      const checkRes = await apiFetch<GuidedSentenceResult>(
        "/api/grammar-notes/check-sentence",
        {
          method: "POST",
          body: JSON.stringify({
            topic: note.topic,
            rule_explanation: note.user_explanation,
            sentence: trimmed,
          }),
        }
      );

      if (!checkRes.is_correct) {
        // No-Spoiler: JANGAN hapus teks input agar user bisa langsung edit & cek ulang
        setHintFeedback(checkRes);
        return;
      }

      // Lulus! Simpan langsung ke endpoint POST /api/grammar-notes/:id/sentences
      const savedSentence = await apiFetch<GrammarNoteSentence>(
        `/api/grammar-notes/${note.id}/sentences`,
        {
          method: "POST",
          body: JSON.stringify({ sentence: trimmed }),
        }
      );

      setSentences((prev) => [...prev, savedSentence]);
      setNewSentence("");
      setHintFeedback(null);
      setInlineSuccess(
        "Keren! Kalimat barumu lulus dan tersimpan. Mau coba bikin lagi?"
      );
      await onNoteUpdated();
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
    if (!trimmed) {
      setInlineError("Tulis dulu kalimat sebelum disimpan.");
      return;
    }

    setCheckingSentence(true);
    setInlineError(null);
    try {
      const savedSentence = await apiFetch<GrammarNoteSentence>(
        `/api/grammar-notes/${note.id}/sentences`,
        {
          method: "POST",
          body: JSON.stringify({ sentence: trimmed }),
        }
      );
      setSentences((prev) => [...prev, savedSentence]);
      setNewSentence("");
      setAiNotConfigured(false);
      setInlineSuccess("Kalimat tambahan disimpan (Mode Manual).");
      await onNoteUpdated();
    } catch (err) {
      setInlineError(
        err instanceof Error ? err.message : "Gagal menyimpan kalimat tambahan."
      );
    } finally {
      setCheckingSentence(false);
    }
  };

  const handleDeleteNote = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setDeleting(true);
    try {
      await apiFetch<{ deleted_id: number }>(`/api/grammar-notes/${note.id}`, {
        method: "DELETE",
      });
      await onNoteDeleted(note.id);
    } catch (err) {
      setInlineError(
        err instanceof Error ? err.message : "Gagal menghapus catatan grammar."
      );
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  return (
    <article className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5">
      {/* Header Kartu */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
              <Calendar className="h-3.5 w-3.5" />
              {formatIndonesianDate(note.note_date)}
            </span>

            {note.source && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                <BookMarked className="h-3.5 w-3.5 text-slate-500" />
                {note.source}
              </span>
            )}

            {note.ai_provider && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                <Sparkles className="h-3 w-3" />
                {note.ai_provider === "openai" ? "ChatGPT" : "Gemini"}
              </span>
            )}
          </div>

          <h3 className="text-lg font-bold text-slate-900">{note.topic}</h3>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-start">
          {confirmDelete ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleDeleteNote}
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
              onClick={handleDeleteNote}
              aria-label={`Hapus catatan ${note.topic}`}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Hapus</span>
            </button>
          )}
        </div>
      </div>

      {/* Penjelasan Rumus User */}
      <div className="mt-4 rounded-xl bg-slate-50/90 p-3.5">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
          Pemahaman Rumusku
        </p>
        <p className="mt-1.5 whitespace-pre-line text-[15px] leading-relaxed text-slate-800">
          {note.user_explanation}
        </p>
      </div>

      {/* Feedback AI (jika tersimpan) */}
      {note.ai_rule_feedback && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setShowAIFeedback((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:text-indigo-900"
          >
            <Bot className="h-3.5 w-3.5" />
            <span>
              {showAIFeedback
                ? "Sembunyikan Umpan Balik AI"
                : "Lihat Umpan Balik AI pada Rumus"}
            </span>
            {showAIFeedback ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          {showAIFeedback && (
            <div className="mt-2 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3 text-sm leading-relaxed text-slate-800">
              {note.ai_rule_feedback}
            </div>
          )}
        </div>
      )}

      {/* Daftar Kalimat Lulus */}
      <div className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-semibold text-slate-800">
            Kalimat Latihan ({sentences.length})
          </h4>
          <button
            type="button"
            onClick={() => {
              setShowAddForm((prev) => !prev);
              setInlineError(null);
              setInlineSuccess(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>＋ Cek &amp; Tambah Kalimat Baru</span>
          </button>
        </div>

        {sentences.length === 0 ? (
          <p className="mt-2 rounded-xl border border-dashed border-slate-200 px-3.5 py-2.5 text-sm text-slate-500">
            Belum ada kalimat latihan tersimpan. Klik tombol di atas untuk
            latihan membuat kalimat dari rumus ini!
          </p>
        ) : (
          <ul className="mt-2.5 space-y-2">
            {sentences.map((s, idx) => (
              <li
                key={s.id}
                className="flex items-start gap-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/40 px-3.5 py-2.5 text-[15px] text-slate-900"
              >
                <span className="mt-0.5 shrink-0 rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">
                  #{idx + 1} ✅
                </span>
                <span className="leading-relaxed">{s.sentence}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Mini Form Tambah Kalimat Baru (No-Spoiler) */}
      {showAddForm && (
        <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
          <label
            htmlFor={`add-sentence-${note.id}`}
            className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
          >
            Latihan Kalimat Tambahan (Aturan No-Spoiler)
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id={`add-sentence-${note.id}`}
              type="text"
              value={newSentence}
              onChange={(e) => setNewSentence(e.target.value)}
              placeholder={`Buat kalimat baru memakai topik "${note.topic}"...`}
              className="w-full flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            <button
              type="button"
              onClick={handleCheckAndAddSentence}
              disabled={checkingSentence}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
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
                💡 Clue Perbaikan (Edit langsung di kotak atas):
              </p>
              <p className="mt-1 leading-relaxed">{hintFeedback.hint_id}</p>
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
    </article>
  );
}
