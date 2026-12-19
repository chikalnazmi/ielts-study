"use client";

import { useState } from "react";
import { Calendar, Clock, Layers, StickyNote, Trash2 } from "lucide-react";
import { formatIndonesianDate } from "@/lib/api";
import { DailyProgressLog } from "@/types/dashboard";

interface ProgressHistoryListProps {
  logs: DailyProgressLog[];
  loading: boolean;
  onDeleteItem: (itemId: number) => Promise<void>;
}

export default function ProgressHistoryList({
  logs,
  loading,
  onDeleteItem,
}: ProgressHistoryListProps) {
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const handleDelete = async (itemId: number) => {
    setDeletingId(itemId);
    try {
      await onDeleteItem(itemId);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-6">
      <div className="flex items-center justify-between border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Riwayat Progress Harian
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Semua sesi belajar yang tercatat per tanggal.
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
          {logs.length} hari
        </span>
      </div>

      {loading && logs.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-500">
          Memuat riwayat belajar...
        </div>
      ) : logs.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center">
          <p className="text-[15px] font-medium text-slate-700">
            Belum ada catatan progress harian.
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Tambahkan aktivitas pertama kamu melalui form di sebelah kiri.
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {logs.map((log) => {
            const items = log.items ?? [];
            const totalPackets = items
              .filter((i) => i.unit === "paket")
              .reduce((acc, i) => acc + i.count, 0);
            const totalMinutes = items
              .filter((i) => i.unit === "menit")
              .reduce((acc, i) => acc + i.count, 0);

            return (
              <article
                key={log.id}
                className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 sm:p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Calendar className="h-4 w-4 text-indigo-600" />
                    <span>{formatIndonesianDate(log.log_date)}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {totalPackets > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200/80">
                        <Layers className="h-3 w-3" />
                        {totalPackets} paket
                      </span>
                    )}
                    {totalMinutes > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200/80">
                        <Clock className="h-3 w-3" />
                        {totalMinutes} menit
                      </span>
                    )}
                  </div>
                </div>

                {items.length > 0 && (
                  <ul className="mt-3 space-y-1.5">
                    {items.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/70 bg-white px-3 py-2 text-sm"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="font-semibold text-slate-900">
                            {item.count} {item.unit}
                          </span>
                          <span className="mx-1.5 text-slate-300">·</span>
                          <span className="break-words text-slate-700">
                            {item.activity_name}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleDelete(item.id)}
                          disabled={deletingId === item.id}
                          title="Hapus item ini"
                          aria-label={`Hapus ${item.activity_name}`}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                {log.notes && log.notes.trim() !== "" && (
                  <div className="mt-3 rounded-xl border border-amber-200/80 bg-amber-50/80 px-3.5 py-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                      <StickyNote className="h-3.5 w-3.5" />
                      <span>Daily Notes</span>
                    </div>
                    <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-amber-950">
                      {log.notes}
                    </p>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
