"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Settings2,
} from "lucide-react";
import { DailyTarget, PeriodMetrics } from "@/types/dashboard";

interface TargetStatusBannerProps {
  todayMetrics: PeriodMetrics;
  targets: DailyTarget;
  onRecord: () => void;
  onOpenTargetModal: () => void;
}

export default function TargetStatusBanner({
  todayMetrics,
  targets,
  onRecord,
  onOpenTargetModal,
}: TargetStatusBannerProps) {
  const deficits: string[] = [];

  const packetGap = targets.estudyme_packets - todayMetrics.estudyme_packets;
  if (packetGap > 0) {
    deficits.push(`${packetGap} paket soal`);
  }

  const minuteGap = targets.stimuler_minutes - todayMetrics.stimuler_minutes;
  if (minuteGap > 0) {
    deficits.push(`${minuteGap} menit speaking`);
  }

  const grammarGap = targets.grammar_notes - todayMetrics.grammar_notes;
  if (grammarGap > 0) {
    deficits.push(`${grammarGap} catatan Grammar`);
  }

  const vocabGap = targets.vocab_words - todayMetrics.vocab_words;
  if (vocabGap > 0) {
    deficits.push(`${vocabGap} kata Vocab`);
  }

  const allCompleted = deficits.length === 0;

  const activeCount = [targets.estudyme_packets, targets.stimuler_minutes,
    targets.grammar_notes, targets.vocab_words].filter(value => value > 0).length;

  if (!activeCount) {
    return <button className="ej-action" onClick={onOpenTargetModal}>Pilih target harian</button>;
  }

  if (allCompleted) {
    return (
      <section
        aria-label="Status Target Hari Ini"
        className="rounded-2xl border border-emerald-200 bg-emerald-50/90 p-4 shadow-xs sm:p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-[16px] font-semibold text-emerald-950">
                Target hari ini tercapai!
              </h2>
              <p className="mt-0.5 text-[14px] leading-relaxed text-emerald-800 sm:text-[15px]">
                {activeCount} dari {activeCount} target selesai. Kerja bagus! Kamu bisa beristirahat atau lanjut latihan bonus.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenTargetModal}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-sm font-semibold text-emerald-800 transition-colors hover:bg-emerald-100/60"
          >
            <Settings2 className="h-4 w-4" />
            <span>Ubah Target</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Peringatan Target Hari Ini"
      className="rounded-2xl border border-amber-200 bg-amber-50/95 p-4 shadow-xs sm:p-5"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-[16px] font-semibold text-amber-950">
              Target Belajar Hari Ini Belum Selesai
            </h2>
            <p className="mt-1 text-[14px] leading-relaxed text-amber-900 sm:text-[15px]">
              Masih kurang:{" "}
              <span className="font-semibold">{deficits.join(", ")}</span>.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenTargetModal}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm font-semibold text-amber-900 transition-colors hover:bg-amber-100/70"
          >
            <Settings2 className="h-4 w-4" />
            <span>Ubah Target</span>
          </button>

          <button
            onClick={onRecord}
            className="inline-flex items-center gap-1 rounded-xl bg-amber-600 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-amber-700"
          >
            <span>Catat Progress</span>
            <ArrowRight className="h-4 w-4" />
          </button>

          {grammarGap > 0 && (
            <Link
              href="/grammar"
              className="inline-flex items-center rounded-xl border border-amber-300/80 bg-white/80 px-3 py-2 text-sm font-medium text-amber-900 transition-colors hover:bg-white"
            >
              Grammar Notes
            </Link>
          )}

          {vocabGap > 0 && (
            <Link
              href="/vocab"
              className="inline-flex items-center rounded-xl border border-amber-300/80 bg-white/80 px-3 py-2 text-sm font-medium text-amber-900 transition-colors hover:bg-white"
            >
              Vocab Notes
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
