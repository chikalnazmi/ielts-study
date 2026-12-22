"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  ClipboardPaste,
  Edit3,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Target,
  Upload,
  X,
} from "lucide-react";
import { ApiError, apiFetch, getLocalDateString } from "@/lib/api";
import { useAIProvider } from "@/context/AIProviderContext";
import { GuidedSentenceResult } from "@/types/grammar";
import {
  AnalyzeErrorResult,
  CreateErrorInsightPayload,
  ERROR_CATEGORIES,
  ErrorInsight,
} from "@/types/errors";

interface ErrorAnalyzeFormProps {
  isOpen: boolean;
  onClose: () => void;
  defaultDate: string;
  onSaved: (savedDate: string) => Promise<void> | void;
}

type InputMode = "screenshot_ocr" | "text";
type ReasonDecision = "none" | "accurate" | "custom";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB
const ALLOWED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];

export default function ErrorAnalyzeForm({
  isOpen,
  onClose,
  defaultDate,
  onSaved,
}: ErrorAnalyzeFormProps) {
  const { provider } = useAIProvider();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [logDate, setLogDate] = useState<string>(
    defaultDate || getLocalDateString(),
  );
  const [inputMode, setInputMode] = useState<InputMode>("screenshot_ocr");

  // Input Mode 1: Screenshot In-Memory
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  // Input Mode 2: Copy-Paste Teks (juga bisa diisi opsional sebagai konteks tambahan saat OCR)
  const [rawQuestion, setRawQuestion] = useState<string>("");
  const [rawWrongAnswer, setRawWrongAnswer] = useState<string>("");
  const [rawCorrectAnswer, setRawCorrectAnswer] = useState<string>("");

  // State Analisis AI
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [aiNotConfigured, setAiNotConfigured] = useState<boolean>(false);
  const [analysisReady, setAnalysisReady] = useState<boolean>(false);

  // Hasil Analisis (bisa disunting ringan sebelum disimpan)
  const [sourceType, setSourceType] = useState<"screenshot_ocr" | "text">(
    "screenshot_ocr",
  );
  const [category, setCategory] = useState<string>("Tenses");
  const [questionText, setQuestionText] = useState<string>("");
  const [userWrongAnswer, setUserWrongAnswer] = useState<string>("");
  const [correctAnswer, setCorrectAnswer] = useState<string>("");
  const [aiExplanation, setAiExplanation] = useState<string>("");
  const [targetPattern, setTargetPattern] = useState<string>("");
  const [practiceInstruction, setPracticeInstruction] = useState<string>("");
  const [isManualMode, setIsManualMode] = useState<boolean>(false);
  const [aiPredictedReason, setAiPredictedReason] = useState<string>("");
  const [aiProviderUsed, setAiProviderUsed] = useState<string>("");

  // Kotak Validasi Prediksi Alasan (Wajib)
  const [reasonDecision, setReasonDecision] = useState<ReasonDecision>("none");
  const [userActualReason, setUserActualReason] = useState<string>("");

  // Catatan Pelajaran & Multi-Kalimat Ulang (No-Spoiler)
  const [personalTakeaway, setPersonalTakeaway] = useState<string>("");
  const [draftSentence, setDraftSentence] = useState<string>("");
  const [checkingSentence, setCheckingSentence] = useState<boolean>(false);
  const [sentenceHint, setSentenceHint] = useState<GuidedSentenceResult | null>(
    null,
  );
  const [sentencePassedBanner, setSentencePassedBanner] = useState<
    string | null
  >(null);
  const [sentenceError, setSentenceError] = useState<string | null>(null);
  const [passedSentences, setPassedSentences] = useState<string[]>([]);

  // Simpan ke DB
  const [saving, setSaving] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Bersihkan ObjectURL browser agar RAM browser tidak bocor saat preview diganti/form ditutup
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const resultPanel = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (analysisReady) resultPanel.current?.scrollIntoView({ block: "start" });
  }, [analysisReady]);
  const imageVersion = useRef(0);
  const validateAndAttachFile = useCallback((file: File) => {
    setAnalyzeError(null);
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setAnalyzeError(
        "Format gambar harus PNG, JPEG, atau WebP agar dapat dibaca AI.",
      );
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setAnalyzeError("Ukuran screenshot maksimal 5MB.");
      return;
    }

    setAnalysisReady(false);
    setRawQuestion("");
    setRawWrongAnswer("");
    setRawCorrectAnswer("");
    setPassedSentences([]);
    setDraftSentence("");
    setSentenceHint(null);
    setSentencePassedBanner(null);
    setPersonalTakeaway("");
    imageVersion.current++;
    const objectUrl = URL.createObjectURL(file);
    setImageFile(file);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return objectUrl;
    });
  }, []);

  // Dukungan Paste Screenshot langsung dari Clipboard (Ctrl+V) di desktop
  useEffect(() => {
    if (!isOpen || inputMode !== "screenshot_ocr" || analysisReady || analyzing || saving) {
      return;
    }

    const handlePaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.kind === "file" && item.type.startsWith("image/")) {
          const pastedFile = item.getAsFile();
          if (pastedFile) {
            event.preventDefault();
            validateAndAttachFile(pastedFile);
            break;
          }
        }
      }
    };

    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [isOpen, inputMode, validateAndAttachFile, analysisReady, analyzing, saving]);

  const handleClearImage = () => {
    imageVersion.current++;
    setImageFile(null);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const resetAllFields = () => {
    handleClearImage();
    setRawQuestion("");
    setRawWrongAnswer("");
    setRawCorrectAnswer("");
    setAnalyzeError(null);
    setAiNotConfigured(false);
    setAnalysisReady(false);
    setCategory("Tenses");
    setQuestionText("");
    setUserWrongAnswer("");
    setCorrectAnswer("");
    setAiExplanation("");
    setTargetPattern("");
    setPracticeInstruction("");
    setIsManualMode(false);
    setAiPredictedReason("");
    setAiProviderUsed("");
    setReasonDecision("none");
    setUserActualReason("");
    setPersonalTakeaway("");
    setDraftSentence("");
    setSentenceHint(null);
    setSentencePassedBanner(null);
    setSentenceError(null);
    setPassedSentences([]);
    setSaveError(null);
  };

  const handleAnalyze = async () => {
    setAnalyzeError(null);
    setAiNotConfigured(false);

    if (inputMode === "screenshot_ocr" && !imageFile) {
      setAnalyzeError(
        "Pilih, tarik (drag & drop), atau tempel (Ctrl+V) screenshot soal Estudyme dulu.",
      );
      return;
    }

    if (inputMode === "text" && !rawQuestion.trim()) {
      setAnalyzeError("Tempel atau ketik teks soal Estudyme terlebih dahulu.");
      return;
    }

    const requestVersion = imageVersion.current;
    setAnalyzing(true);
    try {
      let res: AnalyzeErrorResult;
      if (inputMode === "screenshot_ocr" && imageFile) {
        const formData = new FormData();
        formData.append("image", imageFile);
        if (rawQuestion.trim()) {
          formData.append("question_text", rawQuestion.trim());
        }
        if (rawWrongAnswer.trim()) {
          formData.append("user_wrong_answer", rawWrongAnswer.trim());
        }
        if (rawCorrectAnswer.trim()) {
          formData.append("correct_answer", rawCorrectAnswer.trim());
        }
        res = await apiFetch<AnalyzeErrorResult>("/api/errors/analyze", {
          method: "POST",
          body: formData,
        });
      } else {
        res = await apiFetch<AnalyzeErrorResult>("/api/errors/analyze", {
          method: "POST",
          body: JSON.stringify({
            question_text: rawQuestion.trim(),
            user_wrong_answer: rawWrongAnswer.trim(),
            correct_answer: rawCorrectAnswer.trim(),
          }),
        });
      }

      if (requestVersion !== imageVersion.current) return;
      setSourceType(res.source_type);
      setCategory(res.category || "Lainnya");
      setQuestionText(res.question_text);
      setUserWrongAnswer(res.user_wrong_answer);
      setCorrectAnswer(res.correct_answer);
      setAiExplanation(res.ai_explanation);
      setTargetPattern(res.target_pattern || "");
      setPracticeInstruction(res.practice_instruction || "");
      setIsManualMode(false);
      setAiPredictedReason(res.ai_predicted_reason);
      setAiProviderUsed(res.ai_provider);
      setReasonDecision("none");
      setUserActualReason("");
      setAnalysisReady(true);
    } catch (err) {
      if (requestVersion !== imageVersion.current) return;
      if (
        err instanceof ApiError &&
        err.code === "AI_PROVIDER_NOT_CONFIGURED"
      ) {
        setAiNotConfigured(true);
        setAnalyzeError(err.message);
      } else if (err instanceof Error) {
        setAnalyzeError(err.message);
      } else {
        setAnalyzeError("Gagal menganalisis soal. Silakan coba lagi.");
      }
    } finally {
      setAnalyzing(false);
    }
  };

  const handleOpenManualPanel = () => {
    setSourceType(inputMode);
    setQuestionText(rawQuestion.trim());
    setUserWrongAnswer(rawWrongAnswer.trim());
    setCorrectAnswer(rawCorrectAnswer.trim());
    setAiExplanation("");
    setTargetPattern("");
    setPracticeInstruction("");
    setIsManualMode(true);
    setAiPredictedReason(
      "Mode manual aktif — catat sendiri alasan kenapa tadi memilih jawaban awal.",
    );
    setAiProviderUsed("");
    setReasonDecision("custom");
    setAnalysisReady(true);
    setAnalyzeError(null);
  };

  const handleCheckSentence = async () => {
    setSentenceError(null);
    setSentencePassedBanner(null);

    const trimmed = draftSentence.trim();
    if (!trimmed) {
      setSentenceError("Tulis dulu 1 kalimat latihan menggunakan pola ini.");
      return;
    }

    const requestVersion = imageVersion.current;
    setCheckingSentence(true);
    setSentenceHint(null);
    try {
      const res = await apiFetch<GuidedSentenceResult>(
        "/api/errors/check-sentence",
        {
          method: "POST",
          body: JSON.stringify({
            category,
            ai_explanation: aiExplanation || personalTakeaway || questionText,
            target_pattern: targetPattern,
            practice_instruction: practiceInstruction,
            sentence: trimmed,
          }),
        },
      );

      if (requestVersion !== imageVersion.current) return;
      if (res.is_correct) {
        setPassedSentences((prev) => [...prev, trimmed]);
        setDraftSentence("");
        setSentenceHint(null);
        setSentencePassedBanner(
          res.hint_id
            ? `Keren! Kalimat #${passedSentences.length + 1} sudah tepat. Mau coba bikin lagi? (${res.hint_id})`
            : `Keren! Kalimat #${passedSentences.length + 1} sudah tepat. Mau coba bikin lagi?`,
        );
      } else {
        // No-Spoiler: pertahankan draftSentence agar user mengedit sendiri
        setSentenceHint(res);
      }
    } catch (err) {
      if (requestVersion !== imageVersion.current) return;
      if (
        err instanceof ApiError &&
        err.code === "AI_PROVIDER_NOT_CONFIGURED"
      ) {
        setAiNotConfigured(true);
        setSentenceError(err.message);
      } else if (err instanceof Error) {
        setSentenceError(err.message);
      } else {
        setSentenceError("Gagal memeriksa kalimat latihan.");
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
    setSentenceHint(null);
    setPassedSentences((prev) => [...prev, trimmed]);
    setDraftSentence("");
    setSentencePassedBanner(
      "Kalimat ditambahkan ke daftar latihan (Mode Manual).",
    );
  };

  const answerMatches =
    Boolean(correctAnswer.trim()) &&
    userWrongAnswer.trim().toLowerCase() === correctAnswer.trim().toLowerCase();
  const askReason =
    !answerMatches &&
    Boolean(userWrongAnswer.trim() && aiPredictedReason.trim());

  const handleSaveInsight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || analyzing || checkingSentence) return;
    setSaveError(null);

    if (!logDate) {
      setSaveError("Pilih tanggal belajar terlebih dahulu.");
      return;
    }
    if (!questionText.trim()) {
      setSaveError("Teks soal wajib diisi sebelum disimpan.");
      return;
    }
    if (askReason && reasonDecision === "none") {
      setSaveError(
        "Pilih dulu validasi alasan: apakah analisa AI sudah tepat atau tulis alasan versimu sendiri.",
      );
      return;
    }
    if (askReason && reasonDecision === "custom" && !userActualReason.trim()) {
      setSaveError("Tuliskan sebentar alasan versimu di kotak yang tersedia.");
      return;
    }

    const payload: CreateErrorInsightPayload = {
      log_date: logDate,
      source_type: sourceType,
      category: category || "Lainnya",
      question_text: questionText.trim(),
      user_wrong_answer: userWrongAnswer.trim(),
      correct_answer: correctAnswer.trim(),
      ai_explanation: aiExplanation.trim(),
      target_pattern: targetPattern.trim(),
      practice_instruction: practiceInstruction.trim(),
      ai_predicted_reason: askReason ? aiPredictedReason.trim() : "",
      is_reason_accurate: askReason && reasonDecision === "accurate",
      user_actual_reason:
        askReason && reasonDecision === "custom" ? userActualReason.trim() : "",
      personal_takeaway: personalTakeaway.trim(),
      ai_provider: aiProviderUsed,
      sentences: passedSentences,
    };

    setSaving(true);
    try {
      await apiFetch<ErrorInsight>("/api/errors", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const savedDate = logDate;
      resetAllFields();
      onClose();
      await onSaved(savedDate);
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan catatan refleksi.",
      );
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) {
    return null;
  }

  const activeProviderLabel =
    provider === "openai" ? "ChatGPT (GPT-4o mini)" : "Gemini 3.5 Flash-Lite";

  return (
    <section className="rounded-2xl border border-sky-200 bg-white p-4 shadow-sm sm:p-6">
      {/* Header Form */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-slate-900">
              Bedah Soal &amp; Catat Pola Baru
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
              <Sparkles className="h-3 w-3" />
              AI: {activeProviderLabel}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Unggah satu soal atau pilih teks. Periksa hasilnya, lalu tulis apa yang ingin kamu ingat.
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup form bedah soal"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
        >
          <X className="h-4.5 w-4.5" />
        </button>
      </div>

      <ol className="error-steps">
        {["Masukkan soal", "Periksa hasil", "Refleksi"].map((name, i) =>
          <li key={name} aria-current={i === (!analysisReady ? 0 : reasonDecision !== "none" || personalTakeaway.trim() ? 2 : 1) ? "step" : undefined}>{i + 1}. {name}</li>)}
      </ol>
      <fieldset disabled={analyzing || saving || checkingSentence} className="min-w-0">
      {/* Baris Tanggal & Switcher Tab Input */}
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-12 sm:items-end">
        <div className="sm:col-span-4">
          <label
            htmlFor="error-log-date"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Tanggal Belajar
          </label>
          <input
            id="error-log-date"
            type="date"
            value={logDate}
            onChange={(e) => setLogDate(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
          />
        </div>

        <div className="sm:col-span-8">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">
            Sumber Input Soal
          </span>
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              disabled={analysisReady}
              onClick={() => setInputMode("screenshot_ocr")}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                inputMode === "screenshot_ocr"
                  ? "bg-white text-sky-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <ImageIcon className="h-4 w-4" />
              <span>Screenshot</span>
            </button>

            <button
              type="button"
              disabled={analysisReady}
              onClick={() => setInputMode("text")}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                inputMode === "text"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <FileText className="h-4 w-4" />
              <span>Teks</span>
            </button>
          </div>
        </div>
      </div>

      {/* PANEL INPUT TAB 1: SCREENSHOT OCR IN-MEMORY */}
      {inputMode === "screenshot_ocr" ? (
        <div className="mt-4 space-y-3">
          <div className="flex items-start gap-2 rounded-xl border border-teal-200 bg-teal-50/70 px-3.5 py-2.5 text-xs font-medium text-teal-900 sm:text-sm">
            <ShieldCheck className="mt-0.5 h-4.5 w-4.5 shrink-0 text-teal-600" />
            <span>
              Gambar hanya dipakai sementara untuk membaca soal, tidak disimpan.
            </span>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const selected = e.target.files?.[0];
              if (selected) validateAndAttachFile(selected);
            }}
            className="hidden"
          />

          {!previewUrl ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) validateAndAttachFile(dropped);
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-8 text-center transition-colors ${
                isDragging
                  ? "border-sky-500 bg-sky-50"
                  : "border-slate-300 bg-slate-50/70 hover:border-sky-400 hover:bg-sky-50/40"
              }`}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-100 text-sky-700">
                <Upload className="h-6 w-6" />
              </div>
              <p className="mt-3 text-[15px] font-semibold text-slate-800">
                Ketuk untuk pilih screenshot dari HP / komputer
              </p>
              <p className="mt-1 flex flex-wrap items-center justify-center gap-1.5 text-xs text-slate-500">
                <span>Atau drag &amp; drop ke sini, atau tekan</span>
                <span className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-1.5 py-0.5 font-mono font-semibold text-slate-700">
                  <ClipboardPaste className="h-3 w-3" /> Ctrl+V
                </span>
                <span>(PNG/JPG/WebP, maks 5MB)</span>
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
                <span className="truncate text-xs font-semibold text-slate-600">
                  Preview Lokal: {imageFile?.name} (
                  {imageFile ? Math.round(imageFile.size / 1024) : 0} KB)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Ganti Gambar
                  </button>
                  <button
                    type="button"
                    onClick={handleClearImage}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    Hapus
                  </button>
                </div>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Preview sementara screenshot soal Estudyme"
                className="mx-auto max-h-72 rounded-xl border border-slate-200 object-contain bg-white"
              />
            </div>
          )}
        </div>
      ) : (
        /* PANEL INPUT TAB 2: COPY-PASTE TEKS */
        <div className="mt-4 space-y-3">
          <div>
            <label
              htmlFor="error-raw-question"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Teks Soal Estudyme
            </label>
            <textarea
              readOnly={analysisReady}
              id="error-raw-question"
              rows={3}
              value={rawQuestion}
              onChange={(e) => setRawQuestion(e.target.value)}
              placeholder="Tempel soal di sini, misalnya: The report ___ by the finance team yesterday. (A) is completed (B) was completed..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="error-raw-wrong"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Pilihan Awal (Opsional)
              </label>
              <input
                readOnly={analysisReady}
                id="error-raw-wrong"
                type="text"
                value={rawWrongAnswer}
                onChange={(e) => setRawWrongAnswer(e.target.value)}
                placeholder="Misal: is completed"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
            <div>
              <label
                htmlFor="error-raw-right"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Jawaban Tepat (Opsional)
              </label>
              <input
                readOnly={analysisReady}
                id="error-raw-right"
                type="text"
                value={rawCorrectAnswer}
                onChange={(e) => setRawCorrectAnswer(e.target.value)}
                placeholder="Misal: was completed"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>
        </div>
      )}

      {/* Tombol Bedah Soal AI */}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleAnalyze}
          disabled={analyzing || analysisReady}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-[15px] font-semibold text-white shadow-xs transition-colors hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {analyzing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Bot className="h-4 w-4" />
          )}
          <span>
            {analyzing
              ? "Membedah Soal..."
              : analysisReady ? "Sunting hasil di bawah" : "Deteksi soal, pilihan & kunci dengan AI"}
          </span>
        </button>

        {!analysisReady && (
          <button
            type="button"
            onClick={handleOpenManualPanel}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            <Edit3 className="h-4 w-4" />
            <span>Isi Manual Tanpa AI</span>
          </button>
        )}
      </div>

      {analyzeError && (
        <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-950">
          <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-600" />
          <div className="space-y-1.5">
            <p className="font-medium leading-relaxed">{analyzeError}</p>
            {aiNotConfigured && !analysisReady && (
              <button
                type="button"
                onClick={handleOpenManualPanel}
                className="rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                Isi secara manual
              </button>
            )}
          </div>
        </div>
      )}

      </fieldset>
      {analysisReady && <button type="button" className="review-link" disabled={saving || checkingSentence}
        onClick={() => {
          if (window.confirm("Kembali ke input awal dan hapus hasil serta refleksi yang belum disimpan?")) {
            setAnalysisReady(false);
            setPassedSentences([]);
            setPersonalTakeaway("");
            setDraftSentence("");
            setSentenceHint(null);
            setSaveError(null);
            setUserActualReason("");
          }
        }}>Ubah input awal</button>}
      {/* PANEL HASIL ANALISIS + VALIDASI ALASAN + CATATAN PELAJARAN + MULTI-KALIMAT */}
      {analysisReady && (
        <form
          ref={resultPanel}
          onSubmit={handleSaveInsight}
          className="mt-6 space-y-5 border-t border-slate-200 pt-5"
        >
          <p className="review-note">Cocokkan teks dan kunci dengan soal asli. Kamu bisa menyunting hasilnya. Isi jawaban benar agar soal bisa masuk review.</p>
          {/* 1. Ringkasan Soal & Pilihan (Palet Tenang Anti-Beban) */}
          <div className="space-y-3.5 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">
                Periksa hasil bedah soal
              </h3>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="error-result-category"
                  className="text-xs font-semibold text-slate-600"
                >
                  Kategori:
                </label>
                <select
                  id="error-result-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-[16px] font-semibold text-indigo-700 focus:border-indigo-500 focus:outline-none"
                >
                  {ERROR_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                  {!ERROR_CATEGORIES.includes(
                    category as (typeof ERROR_CATEGORIES)[number],
                  ) && <option value={category}>{category}</option>}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="error-result-question"
                className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500"
              >
                Teks Soal <span className="text-sky-600">*</span>
              </label>
              <textarea
                id="error-result-question"
                rows={2}
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[16px] leading-relaxed text-slate-900 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <p role="status" className="text-sm font-semibold text-slate-700">
              {!userWrongAnswer.trim() || !correctAnswer.trim()
                ? "Ada jawaban yang belum terbaca. Periksa gambar atau lengkapi kolom yang kosong."
                : userWrongAnswer.trim().toLowerCase() ===
                    correctAnswer.trim().toLowerCase()
                  ? "Pilihanmu sesuai kunci. Pelajari alasannya di bawah."
                  : "Pilihan dan kunci berbeda. Cek hasil deteksi sebelum menyimpan."}
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-100/80 p-3">
                <label
                  htmlFor="error-result-wrong"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-600"
                >
                  Jawabanmu
                </label>
                <input
                  id="error-result-wrong"
                  type="text"
                  value={userWrongAnswer}
                  onChange={(e) => setUserWrongAnswer(e.target.value)}
                  placeholder="Pilihan yang sempat diambil..."
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-[16px] text-slate-800 focus:border-slate-400 focus:outline-none"
                />
              </div>

              <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-3">
                <label
                  htmlFor="error-result-correct"
                  className="block text-xs font-bold uppercase tracking-wide text-teal-800"
                >
                  Kunci jawaban
                </label>
                <input
                  id="error-result-correct"
                  type="text"
                  value={correctAnswer}
                  onChange={(e) => setCorrectAnswer(e.target.value)}
                  placeholder="Jawaban yang sesuai pola..."
                  className="mt-1.5 w-full rounded-lg border border-teal-200 bg-white px-3 py-2 text-[16px] font-semibold text-teal-950 focus:border-teal-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="error-result-explanation"
                className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500"
              >
                Penjelasan Pola
              </label>
              <textarea
                id="error-result-explanation"
                rows={3}
                value={aiExplanation}
                onChange={(e) => setAiExplanation(e.target.value)}
                placeholder="Penjelasan singkat kenapa jawaban tepat dipilih..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[16px] leading-relaxed text-slate-800 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          {answerMatches && (
            <p
              role="status"
              className="rounded-xl bg-emerald-50 p-3 text-emerald-900"
            >
              Jawabanmu sesuai kunci. Kamu bisa langsung menyimpan pola yang
              ingin diingat.
            </p>
          )}
          {!correctAnswer.trim() && (
            <p role="status" className="rounded-xl bg-amber-50 p-3">
              Kunci belum terisi. Isi kunci agar soal bisa dijadwalkan untuk
              review.
            </p>
          )}
          {askReason && (
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-indigo-700">
                Prediksi Alasan AI (Kenapa Sempat Memilih Itu)
              </p>
              <p className="mt-1.5 rounded-xl bg-white/90 px-3.5 py-2.5 text-[15px] leading-relaxed text-slate-800">
                {aiPredictedReason ||
                  "AI belum menampilkan prediksi khusus. Kamu bisa menuliskan alasanmu sendiri di bawah."}
              </p>

              <p className="mt-3 text-sm font-bold text-slate-900">
                Apakah analisa &quot;kenapa aku jawab itu&quot; sudah benar?{" "}
                <span className="text-indigo-700">*</span>
              </p>

              <div className="mt-2.5 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => setReasonDecision("accurate")}
                  className={`rounded-xl border px-4 py-2 text-sm font-semibold transition-all ${
                    reasonDecision === "accurate"
                      ? "border-teal-600 bg-teal-600 text-white shadow-xs"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  Ya, tepat
                </button>
                <button
                  type="button"
                  onClick={() => setReasonDecision("custom")}
                  className={`rounded-xl border px-4 py-2 text-sm font-semibold transition-all ${
                    reasonDecision === "custom"
                      ? "border-indigo-600 bg-indigo-600 text-white shadow-xs"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  Bukan itu
                </button>
              </div>

              {reasonDecision === "custom" && (
                <div className="mt-3">
                  <label
                    htmlFor="error-actual-reason"
                    className="mb-1.5 block text-sm font-medium text-indigo-950"
                  >
                    Ceritakan alasan aslinya versimu:
                  </label>
                  <textarea
                    id="error-actual-reason"
                    rows={2}
                    value={userActualReason}
                    onChange={(e) => setUserActualReason(e.target.value)}
                    placeholder="Contoh: Tadi aku kurang teliti lihat kata 'yesterday' di akhir kalimat, jadi kukira Present Tense."
                    className="w-full rounded-xl border border-indigo-200 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              )}
            </div>
          )}
          {/* 3. Catatan Pelajaran & Multi-Kalimat Ulang (No-Spoiler) */}
          <div className="space-y-4">
            <div>
              <label
                htmlFor="error-personal-takeaway"
                className="mb-1.5 block text-sm font-semibold text-slate-800"
              >
                Catatan saya
              </label>
              <textarea
                id="error-personal-takeaway"
                rows={2}
                value={personalTakeaway}
                onChange={(e) => setPersonalTakeaway(e.target.value)}
                placeholder="Contoh: Selalu cek penanda waktu di ujung kalimat sebelum menentukan Passive Present vs Passive Past."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3.5">
              {/* Kotak Misi Latihan Kalimat (Single Source of Truth untuk User & AI) */}
              <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-3.5 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-sm font-bold text-sky-950">
                    <Target className="h-4 w-4 shrink-0 text-sky-600" />
                    <span>🎯 Misi Latihan Kalimat</span>
                  </div>
                  <span className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-bold text-indigo-700">
                    Pola Inti:{" "}
                    {targetPattern.trim() || category || "Pola Kalimat"}
                  </span>
                </div>

                {isManualMode ? (
                  <div className="mt-3 space-y-2.5">
                    <input
                      type="text"
                      value={targetPattern}
                      onChange={(e) => setTargetPattern(e.target.value)}
                      placeholder="Pola inti (opsional, misal: Despite + V-ing / Noun)"
                      className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
                    />
                    <textarea
                      rows={2}
                      value={practiceInstruction}
                      onChange={(e) => setPracticeInstruction(e.target.value)}
                      placeholder="Instruksi misi latihan (opsional)..."
                      className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                ) : (
                  <p className="mt-2 text-sm leading-relaxed text-slate-800 sm:text-base">
                    {practiceInstruction.trim() ||
                      `Buat 1 kalimat bahasa Inggris baru yang menerapkan pola "${
                        targetPattern.trim() || category
                      }". Kamu bebas memilih skenario kerja, kuliah, atau kehidupan sehari-hari.`}
                  </p>
                )}
              </div>

              <label
                htmlFor="error-practice-sentence"
                className="block text-sm font-semibold text-slate-900"
              >
                Latihan kalimat <span className="font-normal text-slate-400">(opsional)</span>
              </label>

              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="error-practice-sentence"
                  type="text"
                  value={draftSentence}
                  disabled={checkingSentence || saving}
                  onChange={(e) => { setDraftSentence(e.target.value); setSentenceHint(null); }}
                  placeholder="Tulis 1 kalimat baru menerapkan pola yang baru dipelajari..."
                  className="w-full flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCheckSentence}
                  disabled={checkingSentence}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {checkingSentence ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Bot className="h-4 w-4" />
                  )}
                  <span>
                    {checkingSentence ? "Memeriksa..." : "Cek kalimat"}
                  </span>
                </button>
              </div>

              {aiNotConfigured && (
                <button
                  type="button"
                  onClick={handleManualAddSentence}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah ke Daftar Kalimat (Manual)
                </button>
              )}

              {sentenceError && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>{sentenceError}</span>
                </div>
              )}

              {sentenceHint && !sentenceHint.is_correct && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-950">
                  <p className="font-bold text-amber-900">
                    Petunjuk
                  </p>
                  <p className="mt-1 leading-relaxed">{sentenceHint.hint_id}</p>
                </div>
              )}

              {sentencePassedBanner && (
                <div className="flex items-start gap-2 rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm font-medium text-teal-950">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                  <span>{sentencePassedBanner}</span>
                </div>
              )}

              {passedSentences.length > 0 && (
                <ul className="space-y-2">
                  {passedSentences.map((s, idx) => (
                    <li
                      key={`${idx}-${s}`}
                      className="flex items-start justify-between gap-2 rounded-xl border border-teal-200 bg-white px-3 py-2 text-[15px] text-slate-800"
                    >
                      <div className="flex items-start gap-2">
                        <span className="mt-0.5 rounded-md bg-teal-100 px-1.5 py-0.5 text-xs font-bold text-teal-800">
                          {idx + 1}
                        </span>
                        <span>{s}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setPassedSentences((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                        aria-label={`Hapus kalimat #${idx + 1}`}
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {saveError && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-950">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>{saveError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Tutup
            </button>
            <button
              type="submit"
              disabled={saving || checkingSentence}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-[15px] font-semibold text-white shadow-xs transition-colors hover:bg-teal-700 disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-4.5 w-4.5 animate-spin" />
              ) : (
                <Save className="h-4.5 w-4.5" />
              )}
              <span>
                {saving ? "Menyimpan..." : "💾 Simpan ke Catatan Refleksi"}
              </span>
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
