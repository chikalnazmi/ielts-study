"use client";

import { useState } from "react";
import { RotateCcw, Save, X, Zap } from "lucide-react";
import { DailyTarget, UpdateTargetPayload } from "@/types/dashboard";

interface TargetSettingsModalProps {
  isOpen: boolean;
  initialTargets: DailyTarget;
  onClose: () => void;
  onSave: (payload: UpdateTargetPayload) => Promise<void>;
}

export default function TargetSettingsModal({
  isOpen,
  initialTargets,
  onClose,
  onSave,
}: TargetSettingsModalProps) {
  // Inisialisasi langsung dari initialTargets karena modal hanya di-mount saat dibuka
  const [packets, setPackets] = useState<string>(() =>
    String(initialTargets.estudyme_packets)
  );
  const [minutes, setMinutes] = useState<string>(() =>
    String(initialTargets.stimuler_minutes)
  );
  const [grammar, setGrammar] = useState<string>(() =>
    String(initialTargets.grammar_notes)
  );
  const [vocab, setVocab] = useState<string>(() =>
    String(initialTargets.vocab_words)
  );
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) {
    return null;
  }

  const applyHecticMode = () => {
    setPackets("1");
    setMinutes("10");
    setGrammar("0");
    setVocab("1");
    setErrorMsg(null);
  };

  const applyStandardMode = () => {
    setPackets("3");
    setMinutes("15");
    setGrammar("1");
    setVocab("3");
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsed: UpdateTargetPayload = {
      estudyme_packets: Number(packets),
      stimuler_minutes: Number(minutes),
      grammar_notes: Number(grammar),
      vocab_words: Number(vocab),
    };

    if (
      Object.values(parsed).some(
        (v) => Number.isNaN(v) || !Number.isInteger(v) || v < 0
      )
    ) {
      setErrorMsg("Semua nilai target harus berupa bilangan bulat 0 atau lebih.");
      return;
    }

    setSaving(true);
    try {
      await onSave(parsed);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan target harian. Coba lagi."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="target-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-xl sm:rounded-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2
              id="target-modal-title"
              className="text-lg font-bold text-slate-900"
            >
              Atur Target Belajar Harian
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Sesuaikan target dengan jadwal kerjamu. Nilai 0 diizinkan.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal target"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Preset Cepat */}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={applyHecticMode}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800 transition-colors hover:bg-amber-100"
          >
            <Zap className="h-4 w-4" />
            <span>Mode Hectic (Lembur)</span>
          </button>
          <button
            type="button"
            onClick={applyStandardMode}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Reset Standar</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-sm font-medium text-slate-700">
                Estudyme (paket/hari)
              </span>
              <input
                type="number"
                min={0}
                max={1000}
                value={packets}
                onChange={(e) => setPackets(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </label>

            <label className="block">
              <span className="text-sm font-medium text-slate-700">
                Stimuler Speaking (menit/hari)
              </span>
              <input
                type="number"
                min={0}
                max={1000}
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </label>

            <label className="block">
              <span className="text-sm font-medium text-slate-700">
                Catatan Grammar (catatan/hari)
              </span>
              <input
                type="number"
                min={0}
                max={1000}
                value={grammar}
                onChange={(e) => setGrammar(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </label>

            <label className="block">
              <span className="text-sm font-medium text-slate-700">
                Kosakata Baru (kata/hari)
              </span>
              <input
                type="number"
                min={0}
                max={1000}
                value={vocab}
                onChange={(e) => setVocab(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </label>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? "Menyimpan..." : "Simpan Target"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
