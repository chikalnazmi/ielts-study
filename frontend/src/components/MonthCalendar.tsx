"use client";

import { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { formatIndonesianMonthYear, getLocalDateString } from "@/lib/api";

export type CalendarAccent = "indigo" | "sky" | "violet";

interface MonthCalendarProps {
  countsByDate: Record<string, number>;
  selectedDate: string | null;
  onSelectDate: (date: string | null) => void;
  accentColor?: CalendarAccent;
  title?: string;
}

const WEEKDAYS_ID = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

const ACCENT_STYLES: Record<
  CalendarAccent,
  {
    headerIconBg: string;
    selectedCell: string;
    countBadge: string;
    selectedCountBadge: string;
    todayRing: string;
    clearActiveBtn: string;
  }
> = {
  indigo: {
    headerIconBg: "bg-indigo-50 text-indigo-600",
    selectedCell: "bg-indigo-600 text-white border-indigo-600 shadow-xs",
    countBadge: "bg-indigo-100 text-indigo-700",
    selectedCountBadge: "bg-white/20 text-white",
    todayRing: "ring-2 ring-indigo-300",
    clearActiveBtn: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  sky: {
    headerIconBg: "bg-sky-50 text-sky-600",
    selectedCell: "bg-sky-600 text-white border-sky-600 shadow-xs",
    countBadge: "bg-sky-100 text-sky-700",
    selectedCountBadge: "bg-white/20 text-white",
    todayRing: "ring-2 ring-sky-300",
    clearActiveBtn: "bg-sky-50 text-sky-700 border-sky-200",
  },
  violet: {
    headerIconBg: "bg-violet-50 text-violet-600",
    selectedCell: "bg-violet-600 text-white border-violet-600 shadow-xs",
    countBadge: "bg-violet-100 text-violet-700",
    selectedCountBadge: "bg-white/20 text-white",
    todayRing: "ring-2 ring-violet-300",
    clearActiveBtn: "bg-violet-50 text-violet-700 border-violet-200",
  },
};

export default function MonthCalendar({
  countsByDate,
  selectedDate,
  onSelectDate,
  accentColor = "indigo",
  title = "Kalender Belajar",
}: MonthCalendarProps) {
  const initialDate = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState<number>(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(initialDate.getMonth());

  const todayStr = getLocalDateString();
  const styles = ACCENT_STYLES[accentColor];

  const { leadingBlanks, daysInMonth } = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
    // Konversi Minggu=0..Sabtu=6 menjadi Senin=0..Minggu=6
    const blanks = (firstDay.getDay() + 6) % 7;
    return { leadingBlanks: blanks, daysInMonth: totalDays };
  }, [viewYear, viewMonth]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const formatCellDate = (day: number): string => {
    const m = String(viewMonth + 1).padStart(2, "0");
    const d = String(day).padStart(2, "0");
    return `${viewYear}-${m}-${d}`;
  };

  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs sm:p-5">
      {/* Header Kalender */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3.5 border-b border-slate-100">
        <div className="flex items-center gap-2.5">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${styles.headerIconBg}`}
          >
            <CalendarDays className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-[15px] font-semibold text-slate-900 sm:text-base">
              {title}
            </h3>
            <p className="text-xs font-medium text-slate-500">
              {formatIndonesianMonthYear(viewYear, viewMonth)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSelectDate(null)}
            className={`rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              selectedDate === null
                ? styles.clearActiveBtn
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            Lihat Semua Tanggal
          </button>

          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label="Bulan sebelumnya"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleNextMonth}
            aria-label="Bulan berikutnya"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Nama Hari */}
      <div className="mt-3 grid grid-cols-7 gap-1 text-center sm:gap-1.5">
        {WEEKDAYS_ID.map((dayName) => (
          <div
            key={dayName}
            className="py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400 sm:text-xs"
          >
            {dayName}
          </div>
        ))}
      </div>

      {/* Grid Tanggal */}
      <div className="mt-1 grid grid-cols-7 gap-1 sm:gap-1.5">
        {Array.from({ length: leadingBlanks }).map((_, idx) => (
          <div key={`blank-${idx}`} className="min-h-[48px] sm:min-h-[56px]" />
        ))}

        {Array.from({ length: daysInMonth }).map((_, idx) => {
          const day = idx + 1;
          const dateStr = formatCellDate(day);
          const count = countsByDate[dateStr] ?? 0;
          const isSelected = selectedDate === dateStr;
          const isToday = todayStr === dateStr;

          return (
            <button
              key={dateStr}
              type="button"
              onClick={() => onSelectDate(isSelected ? null : dateStr)}
              aria-label={`Tanggal ${dateStr}, ${count} catatan`}
              className={`flex min-h-[48px] min-w-0 flex-col items-center justify-between rounded-xl border p-1 text-xs transition-all sm:min-h-[56px] sm:p-2 ${
                isSelected
                  ? styles.selectedCell
                  : "border-slate-200/80 bg-slate-50/40 text-slate-800 hover:border-slate-300 hover:bg-slate-100/70"
              } ${isToday && !isSelected ? styles.todayRing : ""}`}
            >
              <span className="text-[13px] font-semibold leading-none sm:text-sm">
                {day}
              </span>

              {count > 0 ? (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none sm:text-[11px] ${
                    isSelected ? styles.selectedCountBadge : styles.countBadge
                  }`}
                >
                  {count}
                </span>
              ) : (
                <span className="h-3.5" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
