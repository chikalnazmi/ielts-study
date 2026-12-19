"use client";

import { BarChart3 } from "lucide-react";
import { TrendDayPoint } from "@/types/errors";

interface ErrorTrendChartProps {
  data: TrendDayPoint[];
  selectedDate: string | null;
  onSelectDate: (date: string | null) => void;
}

const SHORT_DAYS_ID = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

function formatShortDayAndDate(dateStr: string): {
  dayLabel: string;
  dateLabel: string;
} {
  const parts = dateStr.split("-");
  if (parts.length !== 3) {
    return { dayLabel: "", dateLabel: dateStr };
  }
  const year = Number(parts[0]);
  const month = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const d = new Date(year, month, day);
  return {
    dayLabel: SHORT_DAYS_ID[d.getDay()] ?? "",
    dateLabel: `${String(day).padStart(2, "0")}/${String(month + 1).padStart(2, "0")}`,
  };
}

export default function ErrorTrendChart({
  data,
  selectedDate,
  onSelectDate,
}: ErrorTrendChartProps) {
  const maxCount = Math.max(1, ...data.map((p) => p.count));
  const total7Days = data.reduce((sum, p) => sum + p.count, 0);

  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
            <BarChart3 className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Aktivitas Bedah Soal (7 Hari Terakhir)
            </h2>
            <p className="text-xs text-slate-500">
              Ketuk batang tanggal mana pun untuk memfilter refleksi hari itu
            </p>
          </div>
        </div>

        <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700">
          {total7Days} refleksi / 7 hari
        </span>
      </div>

      {/* Grafik Batang murni CSS Grid agar muat rapi di lebar 360px tanpa meluber */}
      <div className="mt-5 grid grid-cols-7 items-end gap-1.5 sm:gap-3">
        {data.map((point) => {
          const isSelected = selectedDate === point.date;
          const heightPct =
            point.count > 0
              ? Math.max(18, Math.round((point.count / maxCount) * 100))
              : 8;
          const { dayLabel, dateLabel } = formatShortDayAndDate(point.date);

          return (
            <button
              key={point.date}
              type="button"
              onClick={() =>
                onSelectDate(isSelected ? null : point.date)
              }
              aria-label={`Tanggal ${point.date}, ${point.count} refleksi`}
              className={`group flex flex-col items-center rounded-xl p-1.5 transition-colors sm:p-2 ${
                isSelected
                  ? "bg-sky-50 ring-2 ring-sky-400"
                  : "hover:bg-slate-50"
              }`}
            >
              {/* Angka di atas batang */}
              <span
                className={`mb-1.5 text-xs font-bold tabular-nums sm:text-sm ${
                  isSelected
                    ? "text-sky-700"
                    : point.count > 0
                    ? "text-slate-700"
                    : "text-slate-400"
                }`}
              >
                {point.count}
              </span>

              {/* Wadah tinggi batang tetap */}
              <div className="flex h-28 w-full max-w-[38px] items-end justify-center sm:h-32">
                <div
                  style={{ height: `${heightPct}%` }}
                  className={`w-full rounded-t-lg transition-all duration-300 ${
                    isSelected
                      ? "bg-indigo-600 shadow-xs"
                      : point.count > 0
                      ? "bg-sky-500 group-hover:bg-sky-600"
                      : "bg-slate-200/80"
                  }`}
                />
              </div>

              {/* Label hari & tanggal */}
              <span
                className={`mt-2 text-[11px] font-semibold leading-tight sm:text-xs ${
                  isSelected ? "text-indigo-700" : "text-slate-700"
                }`}
              >
                {dayLabel}
              </span>
              <span className="text-[10px] font-medium text-slate-400 sm:text-[11px]">
                {dateLabel}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
