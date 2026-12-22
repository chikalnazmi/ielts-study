"use client";
import { useEffect, useRef, useState } from "react";
import { apiFetch, getLocalDateString, formatIndonesianDate } from "@/lib/api";
import { invalidateCachePrefix } from "@/lib/cache";
import type { DailyProgressLog } from "@/types/dashboard";
import type { VocabNoteListResponse } from "@/types/vocab";
import { recordedMinutes } from "@/lib/session";
import { useDraft } from "@/lib/useDraft";
import Sheet from "./Sheet";
import Link from "next/link";
import { Mic, Square, ChevronRight, Shuffle, Download } from "lucide-react";
import { clockText, entries, journalSources, wordCount, writingIdeas } from "@/lib/studio";
import { SentenceCoach, SpeakingGuide, WordHints } from "./StudioTools";
import "./studio.css";

const prompts = [
  [
    "What do you usually do after a busy day?",
    "Tell me about a place you often visit.",
    "How do you learn new words?",
  ],
  [
    "Describe a book that changed your mind. Say who wrote it, what you learnt and why it mattered.",
    "Describe a skill you would like to learn. Explain how you would practise and why you chose it.",
    "Describe a film you remember well. Explain what happened and why it stayed with you.",
  ],
  [
    "How has technology changed the way people learn?",
    "Should cities invest more in public spaces? Why?",
    "Can films teach us as much as books?",
  ],
];
export function Recorder({ onSeconds, disabled = false, onPending }: {
  onPending?: (pending: boolean) => void;
  onSeconds: (seconds: number) => void;
  disabled?: boolean;
}) {
  const rec = useRef<MediaRecorder | null>(null);
  const alive = useRef(true);
  const [state, setState] = useState("idle");
  const [seconds, setSeconds] = useState(0);
  const [audio, setAudio] = useState("");
  const [extension, setExtension] = useState(".webm");
  const [message, setMessage] = useState("");
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      const r = rec.current;
      if (r?.state === "recording") r.stop();
      r?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);
  useEffect(
    () => () => {
      if (audio) URL.revokeObjectURL(audio);
    },
    [audio],
  );
  async function start() {
    if (audio && !window.confirm("Rekaman sebelumnya akan diganti. Sudah mengunduhnya jika perlu?")) return;
    window.speechSynthesis?.cancel();
    setMessage("");
    setState("pending");
    if (onPending) onPending(true);
    else onSeconds(-1);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const r = new MediaRecorder(stream);
      rec.current = r;
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      const startTime = performance.now();
      const elapsed = () => Math.floor((performance.now() - startTime) / 1000);
      r.start();

      onPending?.(false);
      onSeconds(-1);
      setState("recording");
      setAudio("");
      setSeconds(0);
      const timer = setInterval(() => {
        if (alive.current) setSeconds(elapsed());
        if (elapsed() >= 300 && r.state === "recording") r.stop();
      }, 500);
      r.onerror = () => {
        if (alive.current) setMessage("Rekaman terputus. Periksa audionya sebelum menyimpan.");
      };
      r.onstop = () => {
        clearInterval(timer);
        r.stream.getTracks().forEach((t) => t.stop());
        if (!alive.current) return;
        setState("idle");
        const duration = Math.max(1, Math.min(300, elapsed()));
        setSeconds(duration);
        onSeconds(chunks.length ? duration : 0);
        setExtension(r.mimeType.includes("mp4") ? ".mp4" : r.mimeType.includes("ogg") ? ".ogg" : ".webm");
        if (chunks.length)
          setAudio(URL.createObjectURL(new Blob(chunks, { type: r.mimeType })));
        else setMessage("Audio kosong. Coba rekam lagi.");
      };
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      if (!alive.current) return;
      if (onPending) onPending(false);
      else onSeconds(audio ? seconds : 0);
      setState("idle");
      setMessage(
        "Mikrofon tidak tersedia. Kamu tetap bisa berlatih dan mencatat durasi manual.",
      );
    }
  }
  return (
    <div className="studio-recorder" data-live={state === "recording"}>
      <div className="studio-controls">
        <strong className="text-3xl tabular-nums">
          {clockText(seconds)}
        </strong>
        <button
          className="ej-action"
          type="button"
          disabled={disabled || state === "pending" || state === "stopping"}
          onClick={() => {
            if (state !== "recording") return void start();
            setState("stopping");
            if (rec.current?.state === "recording") rec.current.stop();
          }}
        >
          {state === "recording" ? <Square size={16}/> : <Mic size={17}/>}
          {state === "stopping" ? "Menyiapkan audio…" : state === "recording"
            ? "Berhenti"
            : state === "pending"
              ? "Menunggu mikrofon…"
              : audio
                ? "Rekam ulang"
                : "Mulai rekam"}
        </button>
      </div>
      {audio && (
        <>
          <audio aria-label="Dengarkan rekamanmu" className="max-w-full" controls src={audio} />
          <a
            className="underline"
            download={"IELTS-" + getLocalDateString() + extension}
            href={audio}
          >
            <Download size={16}/> Unduh audio
          </a>
        </>
      )}
      <p className="text-sm text-slate-600">
        Maksimal 5 menit. Audio hanya ada di tab ini. Unduh sebelum pindah
        halaman, mengganti pertanyaan, atau merekam ulang.
      </p>
      {message && <p role="alert">{message}</p>}
    </div>
  );
}
export default function Studio({
  speaking = false,
  writing = false,
}: {
  speaking?: boolean;
  writing?: boolean;
}) {
  const [text, setText, draftHint, saved, switchPrompt, otherDrafts] = useDraft(speaking ? "speaking" : "journal");
  const [part, setPart] = useState(saved?.part ?? 0),
    [index, setIndex] = useState(() => saved?.index ?? (speaking ? 0 : new Date().getDay()));
  const [open, setOpen] = useState(writing),
    [saving, setSaving] = useState(false);
  const [recording, setRecording] = useState(saved?.seconds ?? 0);
  const [pendingMic, setPendingMic] = useState(false);
  const [recordedHere, setRecordedHere] = useState(false);
  const [logged, setLogged] = useState(false);
  const [minutes, setMinutes] = useState(saved?.minutes ?? 1),
    [source, setSource] = useState(saved?.source || "Refleksi");
  const [date, setDate] = useState(() => saved?.date || getLocalDateString()),
    [status, setStatus] = useState(""),
    [error, setError] = useState("");
  const [logs, setLogs] = useState<DailyProgressLog[]>([]),
    [words, setWords] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [scope, setScope] = useState(speaking ? "speaking" : "journal");
  const prompt = speaking ? prompts[part][index] : writingIdeas[index][0];
  const [target, setTarget] = useState(saved?.target ?? 50);
  const [reflection, setReflection] = useState<string[]>(saved?.reflection ?? []);
  const context = { date, source, part, index, minutes, target, reflection, seconds: Math.max(0,recording) };
  const count = wordCount(text);
  const [historyError, setHistoryError] = useState(false);
  useEffect(() => {
    let live = true;
    apiFetch<DailyProgressLog[]>("/api/progress")
      .then((data) => {
        if (live)
          setLogs((prev) => [
            ...prev,
            ...(data || []).filter(
              (x) => !prev.some((y) => y.log_date === x.log_date),
            ),
          ]);
      })
      .catch(() => {
        if (live) setHistoryError(true);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    apiFetch<VocabNoteListResponse>("/api/vocab-notes")
      .then((data) => {
        if (live) setWords([...new Set((data.notes || []).map((x) => x.word).filter(Boolean))].slice(0, 5));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const history = logs.flatMap(log =>
    entries(log.notes || "").map((entry,i) => ({ ...entry, date: log.log_date, id: log.log_date + "-" + i }))
  ).filter(entry => (scope === "all" || entry.kind === scope)
    && (entry.title + " " + entry.body).toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a,b) => b.date.localeCompare(a.date));

  function selectPrompt(newPart: number, newIndex: number) {
    if (pendingMic || recording < 0 || (newPart === part && newIndex === index)) return;
    if (recordedHere && !window.confirm("Audio di tab ini akan hilang saat kamu mengganti soal. Lanjutkan?")) return;
    const next = switchPrompt({ date: getLocalDateString(), source, part: newPart, index: newIndex });
    setPart(newPart);
    setIndex(newIndex);
    setDate(next.date);
    setMinutes(next.minutes ?? 1);
    setRecording(next.seconds ?? 0);
    setReflection(next.reflection ?? []);
    setRecordedHere(false);
    setLogged(false);
    setStatus("");
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (saving || recording < 0 || (!speaking && !text.trim())) return;
    setSaving(true);
    setError("");
    try {
      const log = await apiFetch<DailyProgressLog>("/api/progress/append", {
        method: "POST",
        body: JSON.stringify({
          log_date: date,
          notes:
            (speaking
              ? "[Speaking • Part " + (part + 1) + "] " + prompt +
                (recording > 0 ? " (" + recording + " detik)" : "")
              : "[" + source + "]") +
            " " +
            text.trim() + (speaking && reflection.length ? "\nFokus latihan: " + reflection.join(", ") : ""),
          items: speaking && minutes > 0
            ? [
                {
                  activity_name: "IELTS Speaking Part " + (part + 1),
                  count: minutes,
                  unit: "menit",
                },
              ]
            : [],
        }),
      });
      invalidateCachePrefix("dashboard:");
      setLogs((prev) => [
        log,
        ...prev.filter((x) => x.log_date !== log.log_date),
      ]);
      setQuery("");
      setScope(speaking ? "speaking" : "journal");
      setText("", { date: getLocalDateString(), source, part, index });
      setReflection([]);
      setLogged(speaking && recording > 0);
      setOpen(false);
      setStatus(speaking ? "Sesi tersimpan di riwayat Speaking dan Progress." : "Jurnal tersimpan di riwayat dan Progress.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan. Coba lagi.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="studio space-y-5">
      <header>
        <div className="ej-label">
          {speaking ? "IELTS / Speaking" : "Writing / Refleksi"}
        </div>
        <h1 className="ej-title">{speaking ? "Speaking Studio" : "Journal"}</h1>
        <p>
          {speaking
            ? "Pilih pertanyaan, rekam jawaban, lalu dengarkan kembali."
            : "Ceritakan hal yang kamu pelajari hari ini dalam bahasa Inggris."}
        </p>
      </header>
      {speaking ? (
        <section className="ej-card studio-practice">
          <div className="studio-parts" role="group" aria-label="Pilih bagian Speaking">
            {prompts.map((_, i) => (
              <button key={i} disabled={pendingMic || recording < 0} aria-pressed={part === i}
                onClick={() => selectPrompt(i, i === part ? index : 0)}>
                Part {i + 1}
                <small>{["Personal", "Cerita", "Diskusi"][i]}</small>
              </button>
            ))}
          </div>
          <div className="studio-question">
            <div className="studio-row">
              <span className="ej-label">Pertanyaan {index + 1} / {prompts[part].length}</span>
              <button disabled={pendingMic || recording < 0} onClick={() => selectPrompt(part,(index+1)%prompts[part].length)}>
                Soal lain <ChevronRight size={16}/>
              </button>
            </div>
            <h2 lang="en">{prompt}</h2>
            {recording >= 0 && <SpeakingGuide key={prompt} part={part} prompt={prompt} busy={pendingMic} />}
          </div>
          <Recorder key={prompt} onPending={setPendingMic} disabled={saving} onSeconds={n => {
            setRecording(n);
            if (n < 0) return;
            const duration = n > 0 ? recordedMinutes(n) : 1;
            setRecordedHere(n > 0);
            setLogged(false);
            setStatus("");
            setMinutes(duration);
            if (text) setText(text, { ...context, seconds: n, minutes: duration });
          }}/>
          {recording > 0 && !recordedHere && <p>Durasi draf dipulihkan. Audio dari tab sebelumnya tidak disimpan.</p>}
          {recording > 0 && !logged && <div className="studio-eval">
            <b>Setelah mendengarkan, apa yang ingin kamu latih?</b>
            <div className="studio-tools">
              {["Kelancaran","Pelafalan","Kosakata","Grammar"].map(item =>
                <button key={item} aria-pressed={reflection.includes(item)}
                  onClick={() => {
                    const next = reflection.includes(item) ? reflection.filter(x => x !== item) : [...reflection,item];
                    setReflection(next);
                    if (text) setText(text, { ...context, reflection: next });
                  }}>
                  {item}
                </button>)}
            </div>
          </div>}
          {otherDrafts.map(d => d.context && <button key={d.context.part + "-" + d.context.index}
            className="draft-link" disabled={pendingMic || recording < 0}
            onClick={() => selectPrompt(d.context!.part, d.context!.index)}>
            Lanjutkan draf Part {d.context.part + 1} · Soal {d.context.index + 1}
          </button>)}
        </section>
      ) : (
        <div className="ej-hero studio-idea">
          <div>
            <span className="ej-label">Ide menulis · {index+1} / {writingIdeas.length}</span>
            <h2 lang="en">{prompt}</h2>
            <p>Coba mulai dengan “{writingIdeas[index][1]}”</p>
          </div>
          {!text && <button className="idea-next" onClick={() => setIndex((index+1)%writingIdeas.length)}>
            <Shuffle size={16}/> Ide lain
          </button>}
        </div>
      )}
      <button
        disabled={speaking && (pendingMic || recording < 0 || logged)}
        className="ej-action"
        onClick={() => {
          if (!text) setDate(getLocalDateString());
          setError("");
          setOpen(true);
        }}
      >
        {logged ? "Sesi sudah dicatat" : text ? "Lanjutkan draf" : speaking ? "Catat sesi" : "Tulis jurnal"}
      </button>
      {text && !open && <p className="draft-hint">Buka kembali untuk melanjutkan draf. {draftHint}</p>}
      {status && <p role="status">{status}</p>}
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <h2 className="text-xl font-bold">
          Riwayat {speaking ? "latihan" : "jurnal"}
        </h2>
        <input
          className="rounded-xl bg-white border border-slate-200 p-3 max-w-full"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari catatan…"
          aria-label="Cari catatan"
        />
      </div>
      {!speaking && <div className="studio-tools" role="group" aria-label="Filter riwayat">
        <button aria-pressed={scope === "journal"} onClick={() => setScope("journal")}>Jurnal</button>
        <button aria-pressed={scope === "all"} onClick={() => setScope("all")}>Semua catatan</button>
      </div>}
      {historyError && <p role="alert">Riwayat belum bisa dimuat. Muat ulang halaman untuk mencoba lagi.</p>}
      {loading ? (
        <p className="studio-empty" role="status">Memuat riwayat…</p>
      ) : !history.length && !historyError && (
        <p className="studio-empty">{query ? "Tidak ada catatan yang cocok. Coba kata lain."
          : speaking ? "Setelah berlatih, pilih Catat sesi untuk menyimpan refleksi pertamamu."
          : "Mulai dengan satu kalimat tentang harimu. Jurnal yang kamu simpan akan muncul di sini."}</p>
      )}
      {history.map(entry => (
        <article key={entry.id} className="ej-card studio-entry">
          <div className="studio-row">
            <strong>{formatIndonesianDate(entry.date)}</strong>
            <span>{entry.title}</span>
          </div>
          <p className="whitespace-pre-wrap wrap-anywhere mt-3">{entry.body}</p>
        </article>
      ))}
      <Link className="underline" href="/progress">
        Lihat Progress →
      </Link>
      {open && (
        <Sheet
          title={speaking ? "Catat sesi" : "Tulis jurnal"}
          close={() => {
            if (!saving) setOpen(false);
          }}
        >
          <form className="space-y-4 studio-form" onSubmit={save}>
            <label className="block">
              Tanggal
              <input
                required
                className="ej-input"
                type="date"
                value={date}
                disabled={saving}
                onChange={(e) => {
                  setDate(e.target.value);
                  if (text) setText(text, { ...context, date: e.target.value });
                }}
              />
            </label>
            {speaking ? (
              <>
                <p>{prompt}</p>
                <label className="block">
                  {recording > 0
                    ? "Rekaman " + recording + " detik. Durasi untuk statistik (menit penuh)"
                    : "Durasi (menit)"}
                  <input
                    className="ej-input"
                    type="number"
                    required
                    min={recording > 0 ? 0 : 1}
                    max={1440}
                    value={Number.isNaN(minutes) ? "" : minutes}
                    disabled={saving}
                    onChange={(e) => {
                      const value = e.target.valueAsNumber;
                      setMinutes(value);
                      if (text) setText(text, { ...context, minutes: value });
                    }}
                  />
                </label>
              </>
            ) : (
              <label className="block">
                Sumber
                <select
                  className="ej-input"
                  value={source}
                  disabled={saving}
                  onChange={(e) => {
                    setSource(e.target.value);
                    if (text) setText(text, { ...context, source: e.target.value });
                  }}
                >
                  {journalSources.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            )}
            {!speaking && (
              <div className="writing-plan">
                <small>Ide opsional</small>
                <p lang="en">{prompt}</p>
                <div className="studio-tools" role="group" aria-label="Target kata">
                  {[0,50,100,150,250].map(n => <button type="button" key={n}
                    aria-pressed={target===n} onClick={() => { setTarget(n); if (text) setText(text, { ...context, target: n }); }}>{n || "Bebas"}</button>)}
                </div>
              </div>
            )}
            <WordHints words={words} text={text} />
            <label className="block">
              {speaking ? "Tulis refleksi atau kalimat yang kamu ucapkan" : "Tulisanmu"}
              <textarea
                disabled={saving}
                required={!speaking}
                className="ej-input"
                rows={speaking ? 4 : 7}
                lang="en"
                placeholder={speaking ? "One thing I want to improve is…" : writingIdeas[index][1]}
                value={text}
                onChange={(e) => setText(e.target.value, context)}
              />
            </label>
            {draftHint && <small className="draft-hint">{draftHint}</small>}
            <div className="word-goal">
              <span>{count}{!speaking && target > 0 ? " / " + target : ""} kata</span>
              {!speaking && target > 0 && <progress aria-label="Target kata" max={target} value={Math.min(count,target)} />}
              {!speaking && target > 0 && count >= target && <b>Target tercapai</b>}
            </div>
            <SentenceCoach text={text} disabled={saving} />
            {error && <p role="alert">{error}</p>}
            <button
              className="ej-action"
              disabled={saving || (!speaking && !text.trim())}
            >
              {saving ? "Menyimpan…" : "Simpan"}
            </button>
          </form>
        </Sheet>
      )}
    </div>
  );
}
