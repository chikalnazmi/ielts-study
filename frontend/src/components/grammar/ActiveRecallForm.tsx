"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Plus, X } from "lucide-react";
import { ApiError, apiFetch, getLocalDateString } from "@/lib/api";
import {
  CreateGrammarNotePayload,
  GrammarNote,
  GuidedSentenceResult,
  RuleCheckResult,
} from "@/types/grammar";

interface ActiveRecallFormProps {
  defaultDate?: string;
  initialTopic?: string;
  onSaved: (savedDate: string) => Promise<void> | void;
}

export default function ActiveRecallForm({
  defaultDate,
  initialTopic = "",
  onSaved,
}: ActiveRecallFormProps) {
  const [noteDate, setNoteDate] = useState<string>(
    defaultDate || getLocalDateString(),
  );
  const [topic, setTopic] = useState<string>(initialTopic);
  const [source, setSource] = useState<string>(initialTopic ? "Materi A1" : "");
  const [userExplanation, setUserExplanation] = useState<string>("");

  // Validasi pemahaman (tahap 1)
  const [checkingRule, setCheckingRule] = useState<boolean>(false);
  const [ruleResult, setRuleResult] = useState<RuleCheckResult | null>(null);
  const [ruleError, setRuleError] = useState<string | null>(null);
  const [aiNotConfigured, setAiNotConfigured] = useState<boolean>(false);
  const [manualPracticeOpen, setManualPracticeOpen] = useState<boolean>(false);

  // Latihan kalimat (muncul setelah tahap 1 dicek — progressive disclosure)
  const [draftSentence, setDraftSentence] = useState<string>("");
  const [checkingSentence, setCheckingSentence] = useState<boolean>(false);
  const [sentenceFeedback, setSentenceFeedback] =
    useState<GuidedSentenceResult | null>(null);
  const [sentencePassedBanner, setSentencePassedBanner] = useState<
    string | null
  >(null);
  const [sentenceError, setSentenceError] = useState<string | null>(null);
  const [passedSentences, setPassedSentences] = useState<string[]>([]);

  // Simpan
  const [savingNote, setSavingNote] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const showPractice = ruleResult !== null || manualPracticeOpen || passedSentences.length > 0 || !!draftSentence;

  const handleCheckRule = async () => {
    setRuleError(null);
    setAiNotConfigured(false);

    const trimmedTopic = topic.trim();
    const trimmedExplanation = userExplanation.trim();
    if (!trimmedTopic || !trimmedExplanation) {
      setRuleError("Isi topik dan pemahamanmu terlebih dahulu.");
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
        },
      );
      setRuleResult(result);
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.code === "AI_PROVIDER_NOT_CONFIGURED"
      ) {
        setAiNotConfigured(true);
        setRuleError("Layanan koreksi belum diatur.");
      } else if (err instanceof Error) {
        setRuleError(err.message);
      } else {
        setRuleError("Belum bisa memeriksa. Coba lagi.");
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
      setSentenceError("Isi topik terlebih dahulu.");
      return;
    }
    if (!trimmedSentence) {
      setSentenceError("Tulis satu kalimat terlebih dahulu.");
      return;
    }

    setCheckingSentence(true);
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
        },
      );
      setSentenceFeedback(result);

      if (result.is_correct) {
        setPassedSentences((prev) =>
          prev.includes(trimmedSentence) ? prev : [...prev, trimmedSentence],
        );
        setDraftSentence("");
        setSentencePassedBanner("Kalimat sudah tepat.");
      }
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.code === "AI_PROVIDER_NOT_CONFIGURED"
      ) {
        setAiNotConfigured(true);
        setSentenceError("Layanan koreksi belum diatur.");
      } else if (err instanceof Error) {
        setSentenceError(err.message);
      } else {
        setSentenceError("Belum bisa memeriksa kalimat.");
      }
    } finally {
      setCheckingSentence(false);
    }
  };

  const handleManualAddSentence = () => {
    const trimmed = draftSentence.trim();
    if (!trimmed) {
      setSentenceError("Tulis satu kalimat terlebih dahulu.");
      return;
    }
    setSentenceError(null);
    setSentenceFeedback(null);
    setPassedSentences((prev) =>
      prev.includes(trimmed) ? prev : [...prev, trimmed],
    );
    setDraftSentence("");
    setSentencePassedBanner("Kalimat ditambahkan.");
  };

  const handleRemovePassedSentence = (indexToRemove: number) => {
    setPassedSentences((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);

    const trimmedTopic = topic.trim();
    const trimmedExplanation = userExplanation.trim();
    if (!trimmedTopic || !trimmedExplanation) {
      setSaveError("Isi topik dan pemahamanmu terlebih dahulu.");
      return;
    }

    const payload: CreateGrammarNotePayload = {
      note_date: noteDate || getLocalDateString(),
      topic: trimmedTopic,
      source: source.trim(),
      user_explanation: trimmedExplanation,
      ai_rule_feedback: ruleResult?.feedback_id ?? "",
      ai_provider: ruleResult?.ai_provider ?? sentenceFeedback?.ai_provider ?? "",
      sentences: passedSentences,
    };

    setSavingNote(true);
    try {
      await apiFetch<GrammarNote>("/api/grammar-notes", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      const savedDate = noteDate;
      setTopic(initialTopic);
      setSource(initialTopic ? "Materi A1" : "");
      setUserExplanation("");
      setRuleResult(null);
      setRuleError(null);
      setAiNotConfigured(false);
      setManualPracticeOpen(false);
      setDraftSentence("");
      setSentenceFeedback(null);
      setSentencePassedBanner(null);
      setSentenceError(null);
      setPassedSentences([]);

      await onSaved(savedDate);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Gagal menyimpan catatan.",
      );
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <form onSubmit={handleSaveNote} className="space-y-5">
      <div className="space-y-4">
        <div>
          <label
            htmlFor="grammar-topic"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Topik
          </label>
          <input
            id="grammar-topic"
            type="text"
            value={topic}
            disabled={checkingRule || checkingSentence || savingNote}
            onChange={(e) => {
              setTopic(e.target.value);
              setRuleResult(null);
              setSentenceFeedback(null);
            }}
            placeholder="Present perfect"
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
          />
        </div>

        <div>
          <label
            htmlFor="grammar-explanation"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Pemahamanmu
          </label>
          <textarea
            id="grammar-explanation"
            rows={4}
            value={userExplanation}
            disabled={checkingRule || checkingSentence || savingNote}
            onChange={(e) => {
              setUserExplanation(e.target.value);
              setRuleResult(null);
              setSentenceFeedback(null);
            }}
            placeholder="Digunakan untuk kejadian yang..."
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-[16px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="grammar-source"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Sumber <span className="font-normal text-slate-400">(opsional)</span>
            </label>
            <input
              id="grammar-source"
              type="text"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="Estudyme, buku, atau video"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
            />
          </div>

          <div>
            <label
              htmlFor="grammar-note-date"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Tanggal
            </label>
            <input
              id="grammar-note-date"
              type="date"
              value={noteDate}
              onChange={(e) => setNoteDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={handleCheckRule}
            disabled={checkingRule || checkingSentence || savingNote}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-[15px] font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60 sm:w-auto"
          >
            {checkingRule && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{checkingRule ? "Memeriksa..." : "Cek jawaban"}</span>
          </button>

          {aiNotConfigured && !showPractice && (
            <button
              type="button"
              onClick={() => setManualPracticeOpen(true)}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Lanjut manual
            </button>
          )}
        </div>

        {ruleError && (
          <div className="flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>{ruleError}</span>
          </div>
        )}

        {ruleResult && (
          <div
            className={`rounded-2xl p-4 text-[15px] leading-relaxed ${
              ruleResult.is_accurate
                ? "bg-emerald-50 text-emerald-950"
                : "bg-amber-50 text-amber-950"
            }`}
          >
            <div className="flex items-center gap-2 font-semibold">
              {ruleResult.is_accurate ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" />
              )}
              <span>
                {ruleResult.is_accurate
                  ? "Pemahaman sudah tepat"
                  : "Perlu sedikit diperjelas"}
              </span>
            </div>

            <p className="mt-2">{ruleResult.feedback_id}</p>

            {ruleResult.missing_points &&
              ruleResult.missing_points.length > 0 && (
                <ul className="mt-2.5 list-disc space-y-1 pl-5 text-sm">
                  {ruleResult.missing_points.map((point, idx) => (
                    <li key={idx}>{point}</li>
                  ))}
                </ul>
              )}
          </div>
        )}
      </div>

      {/* Progressive disclosure: Latihan kalimat hanya tampil setelah jawaban dicek */}
      {showPractice && (
        <div className="space-y-4 border-t border-slate-200 pt-5">
          <div>
            <label
              htmlFor="grammar-draft-sentence"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Latihan kalimat
            </label>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                id="grammar-draft-sentence"
                type="text"
                value={draftSentence}
                disabled={checkingSentence || savingNote}
                onChange={(e) => {
                  setDraftSentence(e.target.value);
                  setSentenceFeedback(null);
                  setSentencePassedBanner(null);
                }}
                placeholder="I have lived here for..."
                className="w-full flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
              />
              <button
                type="button"
                onClick={handleCheckSentence}
                disabled={checkingRule || checkingSentence || savingNote}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm font-semibold text-indigo-800 transition-colors hover:bg-indigo-100 disabled:opacity-60"
              >
                {checkingSentence && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                <span>{checkingSentence ? "Memeriksa..." : "Cek kalimat"}</span>
              </button>
            </div>

            {(aiNotConfigured || manualPracticeOpen) && (
              <button
                type="button"
                onClick={handleManualAddSentence}
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah manual
              </button>
            )}
          </div>

          {sentenceError && (
            <div className="flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>{sentenceError}</span>
            </div>
          )}

          {sentenceFeedback && !sentenceFeedback.is_correct && (
            <div className="rounded-2xl bg-amber-50 p-4 text-sm leading-relaxed text-amber-950">
              <div className="flex flex-wrap items-center gap-2 font-semibold">
                <span>Petunjuk</span>
                {!sentenceFeedback.grammar_ok && (
                  <span className="rounded-full bg-amber-200/70 px-2 py-0.5 text-xs font-medium">
                    Grammar
                  </span>
                )}
                {!sentenceFeedback.context_ok && (
                  <span className="rounded-full bg-amber-200/70 px-2 py-0.5 text-xs font-medium">
                    Pola
                  </span>
                )}
              </div>
              <p role="status" className="mt-1.5 text-[15px]">{sentenceFeedback.hint_id}</p>
              <p className="mt-2 text-sm">
                {!sentenceFeedback.context_ok
                  ? "Situasi apa yang ingin kamu jelaskan? Periksa apakah kalimatmu sudah memakai pola topik ini."
                  : "Konteksnya sesuai. Coba tandai subjek, kata kerja, dan keterangan waktu sebelum kamu revisi."}
              </p>
            </div>
          )}

          {sentencePassedBanner && (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-900">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
              <span>{sentencePassedBanner}</span>
            </div>
          )}

          {passedSentences.length > 0 && (
            <ul className="space-y-2">
              {passedSentences.map((item, idx) => (
                <li
                  key={`${idx}-${item}`}
                  className="flex items-start justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-[15px] text-slate-800"
                >
                  <span className="leading-relaxed">{item}</span>
                  <button
                    type="button"
                    data-compact
                    onClick={() => handleRemovePassedSentence(idx)}
                    aria-label={`Hapus kalimat ${idx + 1}`}
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {saveError && (
        <div className="flex items-start gap-2 rounded-xl bg-rose-50 px-3.5 py-3 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{saveError}</span>
        </div>
      )}

      <div className="flex justify-end border-t border-slate-200 pt-4">
        <button
          type="submit"
          disabled={savingNote || checkingRule || checkingSentence}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-[15px] font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60 sm:w-auto"
        >
          {savingNote && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{savingNote ? "Menyimpan..." : "Simpan"}</span>
        </button>
      </div>
    </form>
  );
}
