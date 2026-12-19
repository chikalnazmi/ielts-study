"use client";

import { Compass } from "lucide-react";
import { CategoryBreakdownItem } from "@/types/errors";

interface CategoryFocusChartProps {
  items: CategoryBreakdownItem[];
  selectedCategory: string | null;
  onSelectCategory: (category: string | null) => void;
}

// Palet warna tenang (indigo, sky, teal, violet, cyan, slate) tanpa merah agresif
const BAR_PALETTE = [
  "bg-indigo-500",
  "bg-sky-500",
  "bg-teal-500",
  "bg-violet-500",
  "bg-cyan-500",
  "bg-slate-500",
];

export default function CategoryFocusChart({
  items,
  selectedCategory,
  onSelectCategory,
}: CategoryFocusChartProps) {
  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
            <Compass className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Peta Fokus Kategori
            </h2>
            <p className="text-xs text-slate-500">
              Pola yang paling sering dipelajari (klik untuk filter)
            </p>
          </div>
        </div>

        {selectedCategory && (
          <button
            type="button"
            onClick={() => onSelectCategory(null)}
            className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            Reset Filter
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-sm text-slate-500">
          Peta pola belajarmu akan terbentuk otomatis seiring kamu mencatat
          refleksi soal.
        </div>
      ) : (
        <div className="mt-4 space-y-2.5">
          {items.map((item, idx) => {
            const barColor = BAR_PALETTE[idx % BAR_PALETTE.length];
            const isSelected = selectedCategory === item.category;

            return (
              <button
                key={item.category}
                type="button"
                onClick={() =>
                  onSelectCategory(isSelected ? null : item.category)
                }
                className={`w-full rounded-xl p-2 text-left transition-colors ${
                  isSelected
                    ? "bg-indigo-50/90 ring-1 ring-indigo-300"
                    : "hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span
                    className={`truncate font-semibold ${
                      isSelected ? "text-indigo-900" : "text-slate-800"
                    }`}
                  >
                    {item.category}
                  </span>
                  <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-600">
                    {item.count} soal ({item.percentage}%)
                  </span>
                </div>

                <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    style={{ width: `${Math.min(100, Math.max(4, item.percentage))}%` }}
                    className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
