import Link from "next/link";
import { Check, ArrowRight, Award, Sprout, Mountain, Sunrise } from "lucide-react";
import type { DailyProgressLog } from "@/types/dashboard";
import { recentProgress } from "@/lib/progress";
import { entries, wordCount } from "@/lib/studio";

export default function LearningProgress({logs, today}: {logs: DailyProgressLog[]; today: string}) {
  const {days, current, previous, streak, best, total} = recentProgress(logs, today);
  const notes = logs.filter(log => log.log_date.slice(0,10) >= days[0].key &&
    log.log_date.slice(0,10) <= today).flatMap(log => entries(log.notes || ""));
  const speaking = notes.filter(n => n.kind === "speaking").length;
  const journal = notes.filter(n => n.kind === "journal" && n.body);
  const words = journal.reduce((sum, n) => sum + wordCount(n.body), 0);
  const badges = [
    { icon: Sprout, title: "Langkah pertama", value: total, goal: 1, unit: "hari" },
    { icon: Sunrise, title: "Mulai rutin", value: best, goal: 3, unit: "hari beruntun" },
    { icon: Mountain, title: "Sepekan penuh", value: best, goal: 7, unit: "hari beruntun" },
    { icon: Award, title: "Tekun belajar", value: total, goal: 30, unit: "hari" },
  ];
  const write = journal.length < speaking;
  const reason = !speaking && !journal.length ? "Mulai dengan cerita singkat tentang harimu."
    : write ? "Tulis tiga kalimat tentang topik yang kamu ceritakan."
    : journal.length ? "Ceritakan kembali isi jurnalmu tanpa membaca teksnya."
    : "Coba satu topik baru.";
  return (
    <section className="grid gap-5 rounded-3xl border border-emerald-900/10 bg-[#eff6ee] p-5 text-emerald-950 sm:grid-cols-2 sm:p-6">
      <div>
        <h2 className="text-sm font-semibold">Riwayat aktivitas · 7 hari terakhir</h2>
        <p className="mt-1 font-serif text-3xl">{current} hari tercatat</p>
        <p className="text-sm">7 hari sebelumnya · {previous} hari</p>
        <ol className="mt-4 flex justify-between gap-1 sm:max-w-sm">
          {days.map(day => <li key={day.key} aria-label={day.key + (day.active ? ", tercatat" : ", belum tercatat")} className="text-center text-xs">
            {day.label}
            <span className={"mt-1 grid size-7 place-items-center rounded-full " +
              (day.active ? "bg-emerald-800 text-white" : "bg-white") +
              (day.key === today ? " ring-2 ring-emerald-700 ring-offset-2" : "")}>
              {day.active ? <Check size={16}/> : Number(day.key.slice(-2))}
            </span>
          </li>)}
        </ol>
      </div>
      <div className="border-emerald-900/15 border-t pt-4 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
        <p className="text-sm font-semibold">{speaking} sesi speaking · {journal.length} jurnal · {words} kata tertulis</p>
        <p className="my-3 text-sm leading-relaxed">{reason}</p>
        <Link className="ej-action" href={write ? "/journal?write=1" : "/speaking"}>
          {write ? "Tulis jurnal" : "Latihan speaking"} <ArrowRight size={16}/>
        </Link>
      </div>
      <details className="border-t border-emerald-900/15 pt-3 sm:col-span-2">
        <summary className="cursor-pointer py-1 text-sm font-semibold">
          {streak ? streak + " hari beruntun" : "Pencapaianmu"} · {badges.filter(b => b.value >= b.goal).length} dari 4 lencana
        </summary>
        <p className="mt-2 text-sm">Rekor {best} hari beruntun · {total} hari tercatat</p>
        <p className="mt-1 text-sm">
          {days[6].active ? "Aktivitas hari ini sudah dihitung. Sampai besok!"
            : streak ? "Catat latihan hari ini untuk melanjutkan dari kemarin."
            : "Mulai dengan satu latihan singkat dan catat di Progress."}
        </p>
        <ul className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4">
          {badges.map(({icon: Icon, title, value, goal, unit}) => (
            <li key={title} className={"rounded-2xl p-3 " + (value >= goal ? "bg-emerald-900 text-white" : "bg-white text-slate-700")}>
              <Icon size={20} aria-hidden="true" className={value >= goal ? "text-amber-200" : "text-slate-500"}/>
              <div className="mt-2 text-sm font-semibold">{title}</div>
              <div className="mt-1 text-xs">{value >= goal ? "Diraih · " : value + "/"}{goal} {unit}</div>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs leading-relaxed">Dihitung dari riwayat aktivitas di Progress. Beberapa latihan pada tanggal yang sama dihitung satu hari.</p>
      </details>
    </section>
  );
}
