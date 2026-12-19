import { CheckCircle2, Sparkles } from "lucide-react";

interface ModulePlaceholderProps {
  title: string;
  subtitle: string;
  description: string;
  plannedItems: string[];
  accent?: "indigo" | "emerald";
}

export default function ModulePlaceholder({
  title,
  subtitle,
  description,
  plannedItems,
  accent = "indigo",
}: ModulePlaceholderProps) {
  const badgeClasses =
    accent === "emerald"
      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
      : "bg-indigo-50 text-indigo-700 ring-indigo-200";

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 ${badgeClasses}`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          Tahap 1 · Placeholder Modul
        </span>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          {title}
        </h1>
        <p className="text-[16px] font-medium text-indigo-600">{subtitle}</p>
      </header>

      <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs sm:p-8">
        <p className="max-w-2xl text-[16px] leading-relaxed text-slate-600">
          {description}
        </p>

        <div className="mt-6 border-t border-slate-100 pt-6">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
            Rencana Pengembangan Berikutnya
          </h2>
          <ul className="mt-4 space-y-3">
            {plannedItems.map((item) => (
              <li
                key={item}
                className="flex items-start gap-3 text-[15px] text-slate-700"
              >
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
