"use client";

import Link from "next/link";
import {
  BookOpenText,
  Clock,
  Layers,
  Library,
  TrendingUp,
} from "lucide-react";
import { formatIndonesianDate } from "@/lib/api";
import { DailyTarget, PeriodMetrics, PeriodRange } from "@/types/dashboard";

interface StudyStatsGridProps {
  range: PeriodRange;
  onRangeChange: (next: PeriodRange) => void;
  startDate: string;
  endDate: string;
  metrics: PeriodMetrics;
  targets: DailyTarget;
  loading?: boolean;
}

export const RANGE_OPTIONS: { id: PeriodRange; label: string }[] = [
  { id: "daily", label: "Hari Ini" },
  { id: "weekly", label: "Minggu Ini" },
  { id: "monthly", label: "Bulan Ini" },
];

function calcPercent(current: number, target: number): number {
  if (target <= 0) return 0;
  return Math.min(100, Math.round((current / target) * 100));
}

export default function StudyStatsGrid({
  range,
  onRangeChange,
  startDate,
  endDate,
  metrics,
  targets,
  loading = false,
}: StudyStatsGridProps) {
  const showProgressBars = range === "daily";

  const rangeLabel =
    startDate === endDate
      ? formatIndonesianDate(startDate)
      : `${formatIndonesianDate(startDate)} – ${formatIndonesianDate(endDate)}`;

  const metricCards = [
    {
      key: "packets",
      label: "Paket Soal",
      value: metrics.estudyme_packets,
      unit: "paket",
      target: targets.estudyme_packets,
      icon: Layers,
      iconBg: "bg-indigo-50 text-indigo-600",
      barColor: "bg-indigo-600",
    },
    {
      key: "minutes",
      label: "Menit Speaking",
      value: metrics.stimuler_minutes,
      unit: "menit",
      target: targets.stimuler_minutes,
      icon: Clock,
      iconBg: "bg-emerald-50 text-emerald-600",
      barColor: "bg-emerald-600",
    },
    {
      key: "grammar",
      label: "Catatan Grammar",
      value: metrics.grammar_notes,
      unit: "catatan",
      target: targets.grammar_notes,
      icon: BookOpenText,
      iconBg: "bg-violet-50 text-violet-600",
      barColor: "bg-violet-600",
    },
    {
      key: "vocab",
      label: "Kosakata Baru",
      value: metrics.vocab_words,
      unit: "kata",
      target: targets.vocab_words,
      icon: Library,
      iconBg: "bg-amber-50 text-amber-700",
      barColor: "bg-amber-500",
    },
  ];

  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-6">
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Statistik Pembelajaranku
          </h2>
          <p className="mt-0.5 text-xs font-medium text-slate-500 sm:text-sm">
            Periode: {rangeLabel}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Pilih rentang statistik"
          className="inline-flex w-full items-center rounded-xl bg-slate-100 p-1 sm:w-auto"
        >
          {RANGE_OPTIONS.map((opt) => {
            const active = range === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onRangeChange(opt.id)}
                className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all sm:flex-none sm:text-sm ${
                  active
                    ? "bg-white text-indigo-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div
        className={`mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 sm:gap-4 ${
          loading ? "opacity-70 transition-opacity" : ""
        }`}
      >
        {metricCards.map((card) => {
          const Icon = card.icon;
          const pct = calcPercent(card.value, card.target);

          return (
            <div
              key={card.key}
              className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 sm:p-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-600 sm:text-[13px]">
                    {card.label}
                  </span>
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${card.iconBg}`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                </div>

                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-2xl font-bold tracking-tight text-slate-900">
                    {card.value}
                  </span>
                  <span className="text-xs font-medium text-slate-500">
                    {card.unit}
                  </span>
                </div>
              </div>

              {showProgressBars && card.target <= 0 ? (
                <p className="mt-3 text-xs text-slate-500">Tanpa target</p>
              ) : showProgressBars ? (
                <div className="mt-3">
                  <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                    <span>Target: {card.target}</span>
                    <span>{pct}%</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${card.barColor}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-[11px] font-medium text-slate-400">
                  Akumulasi {range === "weekly" ? "minggu ini" : "bulan ini"}
                </p>
              )}
            </div>
          );
        })}

        {/* Kartu ke-5: Pola Dipelajari (Insights) — Nuansa tenang tanpa merah/beban */}
        <Link
          href="/errors"
          className="col-span-2 flex flex-col justify-between rounded-xl border border-sky-200/90 bg-sky-50/70 p-3.5 transition-all hover:border-sky-300 hover:bg-sky-50 sm:col-span-1 sm:p-4"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-sky-900 sm:text-[13px]">
                📈 Pola Dipelajari
              </span>
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-700">
                <TrendingUp className="h-4 w-4" />
              </div>
            </div>

            <div className="mt-3 flex items-baseline gap-1.5">
              <span className="text-2xl font-bold tracking-tight text-sky-950">
                {metrics.error_insights}
              </span>
              <span className="text-xs font-medium text-sky-700">insights</span>
            </div>
          </div>

          <p className="mt-3 text-[11px] font-semibold text-sky-700">
            Buka Error Insights →
          </p>
        </Link>
      </div>
    </section>
  );
}
