"use client";
import { formatIndonesianDate } from "@/lib/api";
export default function MonthCalendar({
  countsByDate,
  selectedDate,
  onSelectDate,
  title,
}: {
  countsByDate: Record<string, number>;
  selectedDate: string | null;
  onSelectDate: (date: string | null) => void;
  accentColor?: string;
  title?: string;
}) {
  return (
    <label className="flex flex-wrap items-center gap-3 text-sm font-semibold">
      Tanggal
      <select
        className="rounded-xl border border-slate-200 bg-white p-3 max-w-full"
        aria-label={title}
        value={selectedDate ?? ""}
        onChange={(e) => onSelectDate(e.target.value || null)}
      >
        <option value="">Semua tanggal</option>
        {Array.from(
          new Set([
            ...Object.keys(countsByDate),
            ...(selectedDate ? [selectedDate] : []),
          ]),
        )
          .sort()
          .reverse()
          .map((d) => (
            <option key={d} value={d}>
              {formatIndonesianDate(d)} ({countsByDate[d] ?? 0})
            </option>
          ))}
      </select>
    </label>
  );
}
