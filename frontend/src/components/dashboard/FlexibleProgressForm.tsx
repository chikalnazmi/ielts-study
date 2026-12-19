"use client";

import { useState } from "react";
import { Plus, StickyNote, Trash2 } from "lucide-react";
import { getLocalDateString } from "@/lib/api";
import {
  AppendProgressItemPayload,
  AppendProgressPayload,
  ProgressUnit,
} from "@/types/dashboard";

interface FlexibleProgressFormProps {
  onSubmit: (payload: AppendProgressPayload) => Promise<void>;
}

interface DraftRow {
  id: number;
  count: string;
  unit: ProgressUnit;
  activity_name: string;
}

export default function FlexibleProgressForm({
  onSubmit,
}: FlexibleProgressFormProps) {
  const [logDate, setLogDate] = useState<string>(() => getLocalDateString());
  const [rows, setRows] = useState<DraftRow[]>([
    { id: 1, count: "1", unit: "paket", activity_name: "" },
  ]);
  const [nextRowId, setNextRowId] = useState<number>(2);
  const [notes, setNotes] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleAddRow = () => {
    setRows((prev) => [
      ...prev,
      { id: nextRowId, count: "1", unit: "paket", activity_name: "" },
    ]);
    setNextRowId((id) => id + 1);
  };

  const handleRemoveRow = (rowId: number) => {
    setRows((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((r) => r.id !== rowId);
    });
  };

  const updateRow = (rowId: number, patch: Partial<DraftRow>) => {
    setRows((prev) =>
      prev.map((r) => (r.id === rowId ? { ...r, ...patch } : r))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!logDate) {
      setErrorMsg("Pilih tanggal belajar terlebih dahulu.");
      return;
    }

    const validItems: AppendProgressItemPayload[] = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const trimmedActivity = r.activity_name.trim();
      const parsedCount = Number(r.count);

      // Lewati baris yang aktivitasnya kosong apabila user mengisi catatan harian saja
      if (trimmedActivity === "") {
        if (rows.length > 1) {
          setErrorMsg(
            `Isi nama paket/aktivitas pada baris #${i + 1} atau hapus baris tersebut.`
          );
          return;
        }
        continue;
      }

      if (
        Number.isNaN(parsedCount) ||
        !Number.isInteger(parsedCount) ||
        parsedCount <= 0
      ) {
        setErrorMsg(`Angka jumlah pada baris #${i + 1} harus lebih dari 0.`);
        return;
      }

      validItems.push({
        count: parsedCount,
        unit: r.unit,
        activity_name: trimmedActivity,
      });
    }

    const trimmedNotes = notes.trim();
    if (validItems.length === 0 && trimmedNotes === "") {
      setErrorMsg(
        "Isi minimal 1 aktivitas (angka + nama paket/aktivitas) atau tulis catatan hari ini."
      );
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        log_date: logDate,
        items: validItems,
        notes: trimmedNotes,
      });
      // Kosongkan kembali baris input & catatan agar siap untuk input tambahan berikutnya
      setRows([{ id: nextRowId, count: "1", unit: "paket", activity_name: "" }]);
      setNextRowId((id) => id + 1);
      setNotes("");
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan catatan progress."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="progress-form"
      className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-6"
    >
      <div className="border-b border-slate-100 pb-4">
        <h2 className="text-lg font-bold text-slate-900">
          Catat Progress Harian
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Tiap klik Simpan akan{" "}
          <span className="font-semibold text-slate-700">ditambahkan</span> ke
          tanggal yang dipilih (tidak menimpa input sebelumnya).
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <label className="block">
          <span className="text-sm font-semibold text-slate-700">Tanggal</span>
          <input
            type="date"
            value={logDate}
            onChange={(e) => setLogDate(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          />
        </label>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-700">
              Daftar Aktivitas
            </span>
            <button
              type="button"
              onClick={handleAddRow}
              className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah Baris</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {rows.map((row, index) => (
              <div
                key={row.id}
                className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-2.5"
              >
                <div className="grid grid-cols-12 gap-2">
                  <div className="col-span-4 sm:col-span-3">
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      aria-label={`Jumlah baris ${index + 1}`}
                      value={row.count}
                      onChange={(e) =>
                        updateRow(row.id, { count: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-[16px] text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>

                  <div className="col-span-6 sm:col-span-3">
                    <select
                      aria-label={`Satuan baris ${index + 1}`}
                      value={row.unit}
                      onChange={(e) =>
                        updateRow(row.id, {
                          unit: e.target.value as ProgressUnit,
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-[16px] text-slate-900 focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="paket">Paket</option>
                      <option value="menit">Menit</option>
                    </select>
                  </div>

                  <div className="col-span-2 flex items-center justify-end sm:order-last sm:col-span-1">
                    <button
                      type="button"
                      onClick={() => handleRemoveRow(row.id)}
                      disabled={rows.length <= 1}
                      aria-label={`Hapus baris ${index + 1}`}
                      className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-30"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="col-span-12 sm:col-span-5">
                    <input
                      type="text"
                      placeholder="Contoh: Estudyme Part 5 / Stimuler"
                      aria-label={`Nama aktivitas baris ${index + 1}`}
                      value={row.activity_name}
                      onChange={(e) =>
                        updateRow(row.id, { activity_name: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <label className="block">
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700">
            <StickyNote className="h-4 w-4 text-amber-600" />
            <span>Catatan / Notes Hari Ini (Opsional)</span>
          </span>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Misal: Hari ini agak lembur, fokus ke soal Prepositions yang sering keliru."
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          />
        </label>

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            {errorMsg}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-[15px] font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:opacity-60"
        >
          <span>
            {submitting
              ? "Menyimpan..."
              : "＋ Simpan & Tambahkan ke Tanggal Ini"}
          </span>
        </button>
      </form>
    </section>
  );
}
