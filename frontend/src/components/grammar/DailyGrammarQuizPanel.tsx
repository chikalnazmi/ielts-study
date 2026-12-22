"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  BookmarkCheck,
  BookmarkPlus,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Sparkles,
  Trophy,
  XCircle,
} from "lucide-react";
import {
  apiFetch,
  formatIndonesianDate,
  getLocalDateString,
} from "@/lib/api";
import {
  AnswerDailyQuizResponse,
  DailyQuizQuestionType,
  DailyQuizSessionResponse,
  GrammarDailyQuizSession,
  GrammarReferenceTopic,
  SaveQuizToErrorResponse,
} from "@/types/grammar";

const OPTION_LABELS = ["A", "B", "C", "D"];

function formatQuestionTypeLabel(qType: DailyQuizQuestionType): string {
  switch (qType) {
    case "fill_blank":
      return "Lengkapi Kalimat";
    case "identify_part":
      return "Identifikasi Fungsi";
    case "error_spot":
      return "Analisis Struktur";
    case "sentence_choice":
      return "Pilih Kalimat Utuh";
    default:
      return "Pilihan Ganda";
  }
}

type Retries = Record<number, number>;

function retryKey(session: GrammarDailyQuizSession) {
  return `grammar-retry:${session.user_id}:${session.id}`;
}

function readRetries(session: GrammarDailyQuizSession | null) {
  const result: Retries = {};
  if (!session) return result;
  try {
    const stored = JSON.parse(localStorage.getItem(retryKey(session)) ?? "{}");
    for (const q of session.questions ?? []) {
      const index = stored?.[q.id];
      if (q.is_correct === false && Number.isInteger(index) && q.options_json?.[index] != null) {
        result[q.id] = index;
      }
    }
  } catch {
    // Practice still works if browser storage is unavailable.
  }
  return result;
}

// Never use the explanation or the answer key to build a clue.
function quizClue(topic: string, prompt: string, type: string, choice: string, again: boolean) {
  if (/\b(do|does|did)(n['’]t)?\b/i.test(choice)) {
    return again
      ? "Ubah kalimatnya ke bentuk positif dulu. Saat kata bantu muncul, apa yang berubah?"
      : "Perhatikan kata bantu dan kata kerja utama. Apakah keduanya perlu berubah mengikuti subjek atau waktu?";
  }
  if (/simple.present|present.simple/i.test(topic)) {
    return again
      ? "Ganti subjek dengan kata ganti yang setara. Periksa lagi perubahan kata kerjanya."
      : "Cari subjeknya dulu. Apakah bentuk kata kerja cocok dengan jumlah pelakunya?";
  }
  if (/article|determiner/i.test(topic)) {
    return again ? "Ucapkan kata benda itu. Dengarkan bunyi awalnya dan perhatikan jumlah benda." : "Apakah pembaca sudah tahu benda spesifik yang dimaksud?";
  }
  if (/quantifier|countable/i.test(topic)) {
    return again ? "Periksa juga apakah kalimatnya negatif, positif, atau pertanyaan." : "Bisakah benda ini langsung dihitung tanpa satuan tambahan?";
  }
  if (/preposition/i.test(topic) && /\d|day\b|month|year/i.test(prompt)) {
    return again ? "Urutkan penanda waktu dari rentang luas hingga waktu yang spesifik." : "Apakah petunjuk waktunya berupa jam, hari, atau rentang waktu?";
  }
  if (/continuous|progressive|tense/i.test(topic)) {
    return again ? "Cek bentuk kata bantu dan kata kerja utama sebagai satu pasangan." : "Kapan tindakannya berlangsung? Cari petunjuk waktu dalam kalimat.";
  }
  if (/conjunction/i.test(topic)) {
    return again ? "Apakah kedua bagian saling mendukung atau bertentangan?" : "Baca kedua bagian secara terpisah. Bagaimana hubungan maknanya?";
  }
  if (type === "identify_part") {
    return again ? "Apa yang diterangkan kata itu dalam kalimat?" : "Cari pelaku dan tindakannya dulu, lalu cek fungsi kata yang ditanyakan.";
  }
  return again
    ? "Bandingkan dua opsi yang paling mirip. Perubahan kecil mana yang memengaruhi makna atau tata bahasa?"
    : type === "fill_blank"
      ? "Baca kata sebelum dan sesudah bagian kosong. Jenis kata apa yang dibutuhkan?"
      : "Pisahkan subjek dan predikat. Periksa bentuk kata dan urutannya satu per satu.";
}

export default function DailyGrammarQuizPanel({
  topic,
}: {
  topic: GrammarReferenceTopic;
}) {
  const [todayDate] = useState<string>(() => getLocalDateString());

  const [session, setSession] = useState<GrammarDailyQuizSession | null>(null);
  const [loadingSession, setLoadingSession] = useState<boolean>(true);
  const [generating, setGenerating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [retries, setRetries] = useState<Retries>({});
  const [answeringIds, setAnsweringIds] = useState<Record<number, boolean>>({});
  const [savingErrorIds, setSavingErrorIds] = useState<Record<number, boolean>>(
    {}
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiFetch<DailyQuizSessionResponse>(
          `/api/grammar-ref/topics/${encodeURIComponent(
            topic.slug
          )}/daily-quiz?date=${encodeURIComponent(todayDate)}`
        );
        if (!active) return;
        setRetries(readRetries(res.session));
        setSession(res.session ?? null);
        setErrorMsg(null);
      } catch (err) {
        if (!active) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Gagal memeriksa sesi Kuis Harian untuk topik ini."
        );
      } finally {
        if (active) setLoadingSession(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [topic.slug, todayDate]);

  const handleGenerate = async (forceNewRound: boolean) => {
    setGenerating(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<DailyQuizSessionResponse>(
        `/api/grammar-ref/topics/${encodeURIComponent(
          topic.slug
        )}/daily-quiz/generate`,
        {
          method: "POST",
          body: JSON.stringify({
            date: todayDate,
            force_new_round: forceNewRound,
          }),
        }
      );
      setRetries(readRetries(res.session));
      setSession(res.session ?? null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Gagal membuat soal. Silakan coba lagi."
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleSelectOption = async (questionId: number, optionIndex: number) => {
    if (!session || answeringIds[questionId]) return;
    const question = session.questions.find((q) => q.id === questionId);
    if (!question || question.is_correct) return;
    if (question.user_selected_index != null) {
      // Preserve the server's original attempt for scoring and Error Insights.
      const next = { ...retries, [questionId]: optionIndex };
      setRetries(next);
      try {
        localStorage.setItem(retryKey(session), JSON.stringify(next));
      } catch {
        // Keep in-memory retries available in private browsing.
      }
      return;
    }
    setAnsweringIds((prev) => ({ ...prev, [questionId]: true }));
    setErrorMsg(null);

    try {
      const res = await apiFetch<AnswerDailyQuizResponse>(
        `/api/grammar-ref/daily-quiz/questions/${questionId}/answer`,
        {
          method: "POST",
          body: JSON.stringify({ selected_index: optionIndex }),
        }
      );

      setSession((prev) => {
        if (!prev) return prev;
        const updatedQuestions = (prev.questions ?? []).map((q) =>
          q.id === res.question.id ? res.question : q
        );
        return {
          ...prev,
          score: res.score,
          total_questions: res.total_questions,
          is_completed: res.is_completed,
          questions: updatedQuestions,
        };
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan jawaban soal kuis."
      );
    } finally {
      setAnsweringIds((prev) => ({ ...prev, [questionId]: false }));
    }
  };

  const handleSaveToErrorInsight = async (questionId: number) => {
    if (!session || savingErrorIds[questionId]) return;
    setSavingErrorIds((prev) => ({ ...prev, [questionId]: true }));
    setErrorMsg(null);

    try {
      const res = await apiFetch<SaveQuizToErrorResponse>(
        `/api/grammar-ref/daily-quiz/questions/${questionId}/save-to-error`,
        {
          method: "POST",
          body: JSON.stringify({ log_date: todayDate }),
        }
      );

      setSession((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          questions: (prev.questions ?? []).map((q) =>
            q.id === res.question.id ? res.question : q
          ),
        };
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan soal ke Error Insights."
      );
    } finally {
      setSavingErrorIds((prev) => ({ ...prev, [questionId]: false }));
    }
  };

  if (loadingSession) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-slate-50/70 p-8 text-slate-600">
        <Loader2 className="mr-2.5 h-5 w-5 animate-spin text-indigo-600" />
        <span className="text-sm font-medium">
          Memeriksa Kuis Harian untuk topik ini...
        </span>
      </div>
    );
  }

  if (generating) {
    return (
      <div className="space-y-4 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
          <div>
            <p className="text-[15px] font-bold text-indigo-950">
              Sedang menyusun 10 soal baru untuk &ldquo;{topic.title}&rdquo;...
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-indigo-900/80 sm:text-sm">
              Menyiapkan 10 soal baru untuk topik ini...
            </p>
          </div>
        </div>

        <div className="space-y-3 animate-pulse">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="rounded-xl border border-slate-200/80 bg-white p-4"
            >
              <div className="h-4 w-3/4 rounded bg-slate-200" />
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="h-10 rounded-xl bg-slate-100" />
                <div className="h-10 rounded-xl bg-slate-100" />
                <div className="h-10 rounded-xl bg-slate-100" />
                <div className="h-10 rounded-xl bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="space-y-3">
        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-950">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="rounded-2xl border border-indigo-200/90 bg-gradient-to-br from-indigo-50/80 via-white to-slate-50 p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-bold text-indigo-800">
              <Sparkles className="h-3.5 w-3.5" />
              Kuis Harian · {formatIndonesianDate(todayDate)}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
              {formatIndonesianDate(todayDate)}
            </span>
          </div>

          <h4 className="mt-3 text-lg font-bold text-slate-900">
            Uji Penguasaan &ldquo;{topic.title}&rdquo; dengan 10 Soal Baru
          </h4>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600 sm:text-[15px]">
            Setiap hari kamu bisa membuat 10 soal pilihan ganda baru yang
            bervariasi, tersimpan otomatis di akunmu untuk hari ini, dan tidak
            mengulang kalimat soal yang pernah kamu kerjakan sebelumnya. Soal
            yang keliru juga bisa disimpan 1-klik ke{" "}
            <strong className="text-slate-800">Error Insights</strong>!
          </p>

          <button
            type="button"
            onClick={() => void handleGenerate(false)}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-[15px] font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 sm:w-auto"
          >
            <Sparkles className="h-4.5 w-4.5" />
            <span>Buat soal</span>
          </button>
        </div>
      </div>
    );
  }

  const questions = session.questions ?? [];
  const totalQuestions = session.total_questions || questions.length || 10;
  const answeredCount = questions.filter(
    (q) => q.user_selected_index !== null && q.user_selected_index !== undefined
  ).length;
  const liveScore = questions.filter((q) => q.is_correct === true).length;
  const solved = questions.filter((q) =>
    q.is_correct || (q.is_correct === false && retries[q.id] === q.correct_index)
  ).length;
  const progressPct = Math.min(
    100,
    Math.round((solved / Math.max(1, totalQuestions)) * 100)
  );
  const allCompleted = solved >= totalQuestions;

  return (
    <div className="space-y-4">
      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-950">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Header Progres & Skor Live */}
      <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/50 p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-xs font-bold text-white">
              Ronde {session.round_number}
            </span>
            <span className="text-xs font-medium text-slate-600 sm:text-sm">
              {formatIndonesianDate(session.quiz_date)}
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs font-bold sm:text-sm">
            <span className="rounded-full bg-white px-2.5 py-1 text-slate-700 ring-1 ring-slate-200">
              Terjawab {answeredCount}/{totalQuestions}
            </span>
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-emerald-800 ring-1 ring-emerald-200">
              Tuntas {solved}/{totalQuestions}
            </span>
          </div>
        </div>

        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
          <div
            className="h-full rounded-full bg-indigo-600 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Daftar 10 Soal */}
      <div className="space-y-4">
        {questions.map((q, idx) => {
          const chosenIdx = retries[q.id] ?? q.user_selected_index;
          const hasAnswered = chosenIdx != null;
          const isRight = q.is_correct === true ||
            (q.is_correct === false && retries[q.id] === q.correct_index);
          const isAnswering = Boolean(answeringIds[q.id]);
          const isSavingError = Boolean(savingErrorIds[q.id]);
          return (
            <div
              key={q.id}
              className="rounded-xl border border-slate-200 bg-slate-50/50 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-indigo-700">
                  Soal {idx + 1} dari {totalQuestions}
                </span>
                <span className="rounded-md bg-slate-200/70 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                  {formatQuestionTypeLabel(q.question_type)}
                </span>
              </div>

              <p className="mt-2 text-[16px] font-semibold leading-relaxed text-slate-900">
                {q.prompt_text}
              </p>

              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(q.options_json ?? []).map((opt, optIdx) => {
                  const isChosen = chosenIdx === optIdx;
                  const isCorrectOption = optIdx === q.correct_index;
                  const label = OPTION_LABELS[optIdx] ?? String(optIdx + 1);

                  let style =
                    "border-slate-200 bg-white text-slate-800 hover:border-indigo-300 hover:bg-indigo-50/40";
                  if (isRight) {
                    if (isCorrectOption) {
                      style =
                        "border-emerald-500 bg-emerald-50 text-emerald-950 font-semibold";
                    } else if (isChosen) {
                      style = "border-rose-400 bg-rose-50 text-rose-950";
                    } else {
                      style = "border-slate-200 bg-white/60 text-slate-500";
                    }
                  }

                  if (!isRight && isChosen) {
                    style = "border-amber-400 bg-amber-50 text-amber-950";
                  }
                  return (
                    <button
                      key={`${q.id}-opt-${optIdx}`}
                      type="button"
                      disabled={isRight || isAnswering}
                      onClick={() => void handleSelectOption(q.id, optIdx)}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-[15px] transition-colors disabled:cursor-default ${style}`}
                    >
                      <span className="flex min-w-0 items-start gap-2">
                        <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs font-bold text-slate-700">
                          {label}
                        </span>
                        <span className="break-words">{opt}</span>
                      </span>

                      {isAnswering && !hasAnswered && (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-600" />
                      )}
                      {isRight && isCorrectOption && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      )}
                      {hasAnswered && isChosen && !isCorrectOption && (
                        <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                      )}
                    </button>
                  );
                })}
              </div>

              {hasAnswered && (
                <div
                  className={`mt-3 rounded-xl border p-3.5 text-sm leading-relaxed ${
                    isRight
                      ? "border-emerald-200 bg-emerald-50 text-emerald-950"
                      : "border-amber-200 bg-amber-50/90 text-amber-950"
                  }`}
                >
                  <div role="status" aria-live="polite">
                    <p className="font-bold">
                      {isRight
                        ? q.is_correct ? "Tepat!" : "Berhasil kamu perbaiki!"
                        : retries[q.id] == null ? "Petunjuk" : "Petunjuk lanjutan"}
                    </p>
                    <p className="mt-1.5 whitespace-pre-line">
                      {isRight
                        ? q.explanation_id
                        : quizClue(topic.title, q.prompt_text, q.question_type,
                            q.options_json?.[chosenIdx] ?? "", retries[q.id] != null)}
                    </p>
                    {!isRight && <p className="mt-2 font-medium">Langsung pilih lagi, ya.</p>}
                  </div>

                  {isRight && q.is_correct === false && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-amber-200/80 pt-2.5">
                      {q.saved_to_error_insight ? (
                        <>
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-800">
                            <BookmarkCheck className="h-3.5 w-3.5" />
                            <span>Tersimpan</span>
                          </span>
                          <Link
                            href="/errors"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:text-indigo-900 hover:underline"
                          >
                            <span>Buka Error Insights</span>
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={isSavingError}
                          onClick={() => void handleSaveToErrorInsight(q.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-950 shadow-2xs transition-colors hover:bg-amber-100/60 disabled:opacity-60"
                        >
                          {isSavingError ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-700" />
                          ) : (
                            <BookmarkPlus className="h-3.5 w-3.5 text-amber-700" />
                          )}
                          <span>
                            {isSavingError
                              ? "Menyimpan..."
                              : "Simpan ke Bedah Soal"}
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Kartu Ringkasan Skor Setelah 10 Soal Selesai */}
      {allCompleted && (
        <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/90 via-white to-indigo-50/50 p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-xs">
                <Trophy className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-lg font-bold text-slate-900">
                  Ronde {session.round_number} tuntas · Benar sejak awal {liveScore}/
                  {totalQuestions}
                </h4>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">
                  {liveScore === totalQuestions
                    ? "Semua tepat di percobaan pertama. Coba pakai polanya dalam kalimatmu sendiri."
                    : `Kamu berhasil memperbaiki ${solved - liveScore} soal. Simpan yang ingin kamu ulang ke Error Insights.`}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleGenerate(true)}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Buat soal lagi</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
