"use client";
import { useEffect, useRef } from "react";
import { X } from "lucide-react";

export default function Sheet({
  children,
  title,
  close,
}: {
  children: React.ReactNode;
  title: string;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.showModal();
    return () => {
      if (el.open) el.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      className="m-auto w-[min(560px,calc(100vw-24px))] max-h-[90dvh] overflow-hidden rounded-3xl border border-slate-200 bg-[#FFFEFA] p-0 text-slate-900 shadow-md backdrop:bg-[#102b23]/35 max-sm:mb-0 max-sm:mt-auto max-sm:w-full max-sm:max-w-none max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-3xl"
    >
      <div className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200/80 bg-[#FFFEFA] px-5 py-4 sm:px-6">
        <h2 className="font-serif text-xl font-medium tracking-tight text-slate-900">
          {title}
        </h2>
        <button
          type="button"
          data-compact
          aria-label="Tutup"
          onClick={close}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="max-h-[calc(90dvh-65px)] overflow-y-auto px-5 py-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] max-sm:max-h-[calc(92dvh-65px)] sm:px-6 sm:py-6">
        {children}
      </div>
    </dialog>
  );
}
