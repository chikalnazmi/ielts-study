"use client";
import { useStudySync } from "@/lib/useStudySync";
import { useDraft } from "@/lib/useDraft";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Leaf,
  Play,
  Target,
  BookOpen,
  Library,
  Mic,
  PenLine,
  Check,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiFetch, getLocalDateString } from "@/lib/api";
import { schedule } from "@/lib/review";
import { invalidateCachePrefix } from "@/lib/cache";
import lessons from "@/lib/lessons.json";
import type { ErrorInsightListResponse, ErrorInsight } from "@/types/errors";
import type { VocabNoteListResponse, VocabNote } from "@/types/vocab";
import type { DailyProgressLog } from "@/types/dashboard";
import Sheet from "@/components/Sheet";
import { Choice, ReviewCard } from "@/components/Choice";
import { Recorder } from "@/components/Studio";
import ErrorAnalyzeForm from "@/components/errors/ErrorAnalyzeForm";

import { planProgress, recordedMinutes, wordChoices } from "@/lib/session";
const tasks = [
  "Ingat satu kata",
  "Coba satu soal",
  "Ceritakan pengalamanmu",
  "Tulis jurnal singkat",
  "Latihan tambahan",
];
const icons = [Library, BookOpen, Mic, PenLine, Target];
const defaults = [
  ["eventually", "akhirnya", "We eventually found the café."],
  ["reluctant", "enggan", "I was reluctant to leave."],
  ["despite", "meskipun", "We went out despite the rain."],
  ["convince", "meyakinkan", "She convinced me to try."],
];
type Round = {
  pos: number;
  score: number;
  variant: number;
  mistakes: number[];
};
const empty: Round = { pos: 0, score: 0, variant: 0, mistakes: [] };
const initial = {
  changed: 0,
  minutes: 5 as 2 | 5 | 15,
  done: [] as number[],
  topic: 5,
  rounds: {} as Record<number, Round>,
  count: 0,
};
type State = typeof initial;
function read(key: string) {
  try {
    return {
      ...initial,
      ...JSON.parse(localStorage.getItem(key) || "{}"),
    } as State;
  } catch {
    return initial;
  }
}
export default function Home() {
  const { user } = useAuth();
  return user ? <Room key={user.id} uid={user.id} /> : null;
}
function Room({ uid }: { uid: number }) {
  const router = useRouter();
  const [today, setToday] = useState(() => getLocalDateString());
  const storage = "ej-studio:" + uid + ":" + today;
  const [s, set] = useState(() => read(storage));
  const [modal, show] = useState("");
  const [task, start] = useState(0);
  const [queue, setQueue] = useState<ErrorInsight[]>([]);
  const [reviewState, setReviewState] = useState<"loading" | "ready" | "error">("loading");
  const [logs, setLogs] = useState<string[]>([]);
  const [words, setWords] = useState<VocabNote[]>([]);
  const [warning, warn] = useState("");
  const [busy, setBusy] = useState(false);
  const [writing, write, draftHint] = useDraft("session");
  const { status, revision } = useStudySync(uid);
  const applied = useRef(0);
  const [duration, time] = useState(0);
  const [first, mark] = useState(true);
  const [epoch, refresh] = useState(0);
  const [retry, setRetry] = useState<number[]>([]);
  const [pending, setPending] = useState(false);

  const { plan, completed, step } = planProgress(s.minutes, s.done);
  const topic = lessons[s.topic],
    round = s.rounds[s.topic] || empty;
  const complete = step === -1;
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today + "T12:00");
    d.setDate(d.getDate() + i - 6);
    return getLocalDateString(d);
  });
  const active = days.filter((d) => {
    const session = d === today ? s : read("ej-studio:" + uid + ":" + d);
    return logs.includes(d) || session.done.length > 0 || session.count > 0 ||
      Object.values(session.rounds).some((r) => r.pos > 0);
  });
  function update(changes: Partial<State>) {
    const next = { ...s, ...changes };
    set(next);
    try {
      localStorage.setItem(storage, JSON.stringify(next));
      window.dispatchEvent(new Event("ej-study-change"));
    } catch {
      warn("Browser tidak bisa menyimpan posisi sesi.");
    }
  }
  useEffect(() => {
    if (modal || busy || revision === applied.current) return;
    const id = window.setTimeout(() => {
      applied.current = revision;
      set(read(storage));
      refresh(n => n + 1);
    }, 0);
    return () => window.clearTimeout(id);
  }, [revision, modal, busy, storage]);
  // Keep an open exercise on its start date so a draft or recording survives midnight.
  useEffect(() => {
    if (modal || busy) return;
    function checkDay() {
      const day = getLocalDateString();
      if (day === today) return;
      setToday(day);
      set(read("ej-studio:" + uid + ":" + day));
    }
    const midnight = new Date();
    midnight.setHours(24, 0, 0, 0);
    const timer = window.setTimeout(checkDay,
      today === getLocalDateString() ? midnight.getTime() - Date.now() : 0);
    window.addEventListener("focus", checkDay);
    document.addEventListener("visibilitychange", checkDay);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", checkDay);
      document.removeEventListener("visibilitychange", checkDay);
    };
  }, [today, uid, modal, busy]);
  useEffect(() => {
    let live = true;
    const reload = () => refresh((v) => v + 1);
    window.addEventListener("ej-activity", reload);
    const fail = () => {
      if (live)
        warn("Sebagian riwayat belum bisa dimuat. Latihan tetap tersedia.");
    };
    apiFetch<DailyProgressLog[]>("/api/progress")
      .then((r) => {
        if (live) setLogs((r || []).map((l) => l.log_date));
      })
      .catch(fail);
    apiFetch<VocabNoteListResponse>("/api/vocab-notes")
      .then((r) => {
        if (live)
          setWords((r.notes || []).filter((x) => x.user_meaning?.trim()));
      })
      .catch(fail);
    apiFetch<ErrorInsightListResponse>("/api/errors?today=" + today)
      .then((r) => {
        if (!live) return;
        setReviewState("ready");
        setQueue(
          (r.items || [])
            .filter(
              (x) =>
                x.correct_answer?.trim() && schedule(uid, x.id).date <= today,
            )
            .reverse(),
        );
      })
      .catch(() => {
        if (live) setReviewState("error");
      });
    return () => {
      live = false;
      window.removeEventListener("ej-activity", reload);
    };
  }, [today, uid, epoch]);
  async function save(note: string, minutes = 0) {
    if (busy) return false;
    setBusy(true);
    try {
      await apiFetch("/api/progress/append", {
        method: "POST",
        body: JSON.stringify({
          log_date: today,
          notes: note,
          items: minutes
            ? [
                {
                  count: minutes,
                  unit: "menit",
                  activity_name: "Speaking • Sesi hari ini",
                },
              ]
            : [],
        }),
      });
      invalidateCachePrefix("dashboard:");
      setLogs((old) => [...old, today]);
      setPending(false);
      return true;
    } catch {
      setPending(true);
      return false;
    } finally {
      setBusy(false);
    }
  }
  function begin(i: number) {
    if (complete) update({ done: [], count: s.count + 1 });
    start(i);
    show("task");
    time(0);
    setPending(false);
  }
  async function finish() {
    if (busy) return;
    if (task === 3 && !writing.trim()) return;
    if (task === 2 || task === 3) {
      const ok = await save(
        task === 2
          ? "[Speaking • Sesi hari ini] " + speakingPrompt +
            (duration > 0 ? " (" + duration + " detik)" : "")
          : "[Jurnal] " + writing.trim(),
        task === 2 ? recordedMinutes(duration) : 0,
      );
      if (!ok) return;
      if (task === 3) write("");
    }
    const done = Array.from(new Set([...s.done, task]));
    update({ done });
    const next = plan.findIndex((_, i) => !done.includes(i));
    if (next === -1) {
      show("finish");
      if (task !== 2 && task !== 3)
        await save(
          "[Sesi] " +
            s.minutes +
            " menit · " +
            plan.length +
            " kegiatan selesai.",
        );
    } else {
      start(next);
      time(0);
    }
  }
  function quiz() {
    mark(true);
    setRetry([]);
    show("quiz");
  }
  function setRound(r: Round) {
    update({ rounds: { ...s.rounds, [s.topic]: r } });
  }
  async function advance() {
    if (retry.length) {
      setRetry(retry.slice(1));
      mark(true);
      return;
    }
    const pos = round.pos + 1,
      score = round.score + Number(first);
    setRound({
      ...round,
      pos,
      score,
      mistakes: first ? round.mistakes : [...round.mistakes, round.pos],
    });
    mark(true);
    if (pos === 10)
      await save(
        "[Grammar] " +
          topic.title +
          " · " +
          score +
          "/10 benar sejak percobaan pertama.",
      );
  }
  const pos = retry[0] ?? round.pos;
  const question = (i: number) =>
    topic.questions[i >= 3 && round.variant % 2 ? i + 7 : i];
  const idx = Number(today.slice(-2)) + s.count;
  const vocab = words.length ? words[idx % words.length] : null;
  const [word, meaning, example] = vocab
    ? [vocab.word, vocab.user_meaning, vocab.sentences?.[0]?.sentence || ""]
    : defaults[idx % defaults.length];
  const options = wordChoices(meaning, [
    ...words.map((w) => w.user_meaning),
    ...defaults.map((w) => w[1]),
  ], idx);
  const speakingPrompt =
    "Describe a time you learned something new. Try using “" + word + "”.";
  const titles: Record<string, string> = {
    task: tasks[task],
    finish: "Sesi selesai",
    quiz: topic.title,
    topics: "Pilih materi",
    ocr: "Bedah soal Estudyme",
    review: "Review berkala",
    example: "Contoh • Estudyme",
  };
  const close = () => {
    if (!busy) show("");
  };
  const q = queue[0];
  return (
    <>
      <div className="room">
        {warning && <p role="alert">{warning}</p>}
        <section className="hero daily-session">
          <div className="tag">
            <Leaf /> Sesi hari ini
          </div>
          <h2>
            {complete
              ? "Sesi selesai!"
              : completed
                ? "Lanjut dari langkah " + (step + 1)
                : "Mulai dari yang ringan."}
          </h2>
          <p>
            {complete
              ? "Semua langkah selesai. Mulai sesi baru untuk berlatih lagi."
              : completed
                ? tasks[step] +
                  " · Langkah " +
                  (step + 1) +
                  " dari " +
                  plan.length
                : s.minutes === 2
                  ? "Ingat satu kata dan lihat contoh kalimatnya."
                  : s.minutes === 5
                    ? "Satu kata, satu soal, lalu coba bicara."
                    : "Dari satu kata sampai jadi cerita pendek."}
          </p>
          <div className="actions" role="group" aria-label="Durasi sesi">
            {([2, 5, 15] as const).map((m) => (
              <button
                className={"chip " + (m === s.minutes ? "selected" : "")}
                aria-pressed={s.minutes === m}
                key={m}
                onClick={() => update({ minutes: m, changed: Date.now() })}
              >
                {m} menit
              </button>
            ))}
          </div>
          <div className="session-meter">
            <progress aria-label="Langkah selesai" max={plan.length} value={completed} />
            <small>{completed} dari {plan.length} selesai</small>
          </div>
          <button className="btn" onClick={() => begin(complete ? 0 : step)}>
            <Play />
            {complete ? "Mulai sesi baru" : completed ? "Lanjut belajar" : "Mulai belajar"}
          </button>
        </section>
        <div className="home-grid">
          <section className="box daily-plan">
            <div className="spread">
              <h2>Rencana belajarmu</h2>
              <small>
                {completed} / {plan.length} selesai
              </small>
            </div>
            {plan.map((minutes, i) => {
              const Icon = icons[i];
              return (
                <button className="row" aria-current={i === step ? "step" : undefined} key={i} onClick={() => begin(i)}>
                  <span className={"tile " + ["", "b", "c", "d", "b"][i]}>
                    <Icon />
                  </span>
                  <span>
                    {tasks[i]}
                    <small>
                      {
                        [
                          "Vocabulary",
                          "Grammar",
                          "Speaking",
                          "Writing",
                          "Grammar",
                        ][i]
                      }{" "}
                      · {minutes} menit
                    </small>
                  </span>
                  {s.done.includes(i) ? (
                    <Check aria-label="Selesai" />
                  ) : i === step ? (
                    <small>{completed ? "Lanjut" : "Mulai"}</small>
                  ) : (
                    <Play />
                  )}
                </button>
              );
            })}
          </section>
          <div className="home-stack">
            <section className="box review-summary">
              <div className="tag">Review berkala</div>
              {reviewState === "error" ? (
                <>
                  <p role="alert">Kartu review belum bisa dimuat.</p>
                  <button className="link" onClick={() => {
                    setReviewState("loading");
                    refresh((v) => v + 1);
                  }}>Coba lagi</button>
                </>
              ) : reviewState === "loading" ? (
                <p role="status">Memeriksa jadwal review…</p>
              ) : q ? (
                <>
                  <h2>{queue.length} kartu siap diulang</h2>
                  <button className="ghost" onClick={() => show("review")}>
                    Mulai review
                  </button>
                </>
              ) : (
                <>
                  <h2>Belum ada kartu untuk diulang</h2>
                  <button className="link" onClick={() => router.push("/errors")}>
                    Buka koleksi soal
                  </button>
                </>
              )}
            </section>
            <section className="box">
              <div className="tag">Grammar A1</div>
              <h2>{topic.title}</h2>
              <small>
                {round.pos === 10
                  ? round.score + " dari 10 benar pada percobaan pertama"
                  : round.pos
                    ? round.pos + " dari 10 soal terjawab"
                    : "10 soal dengan petunjuk dan pembahasan"}
              </small>
              <progress aria-label="Soal terjawab" max={10} value={round.pos} />
              <div className="actions">
                <button className="ghost" onClick={quiz}>
                  {round.pos === 10 ? "Lihat hasil" : round.pos ? "Lanjut kuis" : "Mulai kuis"}
                </button>
                <button className="link" onClick={() => show("topics")}>Pilih materi</button>
              </div>
            </section>
          </div>
        </div>
        <div className="home-grid">
          <section className="box shortcuts">
            <h2>Latihan mandiri</h2>
            <button className="row" onClick={() => show("ocr")}>
              <span className="tile b"><Target /></span>
              <span>Bedah soal Estudyme<small>Bahas jawaban dan simpan kesalahanmu.</small></span>
            </button>
            <button className="link" onClick={() => show("example")}>Coba contoh soal</button>
            <button className="row" onClick={() => router.push("/journal?write=1")}>
              <span className="tile d"><PenLine /></span>
              <span>Tulis jurnal<small>Gunakan kata baru dalam ceritamu.</small></span>
            </button>
          </section>
          <section className="box history">
            <div className="spread">
              <h2>7 hari terakhir</h2>
              <Leaf />
            </div>
            <div className="week">
              {days.map((d) => (
                <div key={d} aria-current={d === today ? "date" : undefined}>
                  <small>
                    {new Date(d + "T12:00").toLocaleDateString("id-ID", {
                      weekday: "short",
                    })}
                  </small>
                  <i
                    className={
                      (active.includes(d) ? "done " : "") +
                      (d === today ? "today" : "")
                    }
                  >
                    {active.includes(d) ? <Check aria-label="Aktif" /> : "·"}
                  </i>
                </div>
              ))}
            </div>
            <div className="inline">
              <span className="big">{active.length}</span> hari aktif
            </div>
            <button className="link" onClick={() => router.push("/progress")}>
              Lihat riwayat lengkap
            </button>
          </section>
        </div>
        <p className="sync-status" role="status">{status}</p>
        <details className="storage-info">
          <summary>Di mana progresku tersimpan?</summary>
          <p>Centang sesi, posisi kuis beranda, dan jadwal review disimpan di browser
            dan disinkronkan saat beranda terhubung ke akun. Draf jurnal tetap di browser
            sampai kamu menyimpan tulisan. Audio perlu diunduh sebelum meninggalkan latihan.</p>
          <button className="link" onClick={() => window.dispatchEvent(new Event("ej-study-change"))}>
            Sinkronkan sekarang
          </button>
        </details>
      </div>
      {modal && (
        <Sheet title={titles[modal]} close={close}>
          {modal === "ocr" && (
            <ErrorAnalyzeForm
              isOpen
              defaultDate={today}
              onClose={close}
              onSaved={() => {
                invalidateCachePrefix("errors:");
                invalidateCachePrefix("dashboard:");
                refresh((v) => v + 1);
                router.push("/errors");
              }}
            />
          )}
          {modal === "topics" && (
            <div className="room">
              {lessons.map((l, i) => (
                <button
                  key={i}
                  className="row"
                  onClick={() => {
                    update({ topic: i, changed: Date.now() });
                    close();
                  }}
                >
                  <span className="tile">{i + 1}</span>
                  <span>
                    {l.title}
                    <small>{s.rounds[i]?.pos || 0} / 10 soal</small>
                  </span>
                  {s.topic === i && <Check />}
                </button>
              ))}
              <button
                className="btn mt-5"
                onClick={() => router.push("/grammar")}
              >
                Buka materi lengkap
              </button>
            </div>
          )}
          {modal === "review" && q && (
            <ReviewCard
              key={q.id}
              item={q}
              label={queue.length > 1 ? "Kartu berikutnya" : "Selesai"}
              next={() => {
                setQueue(queue.slice(1));
                if (queue.length === 1) close();
              }}
            />
          )}
          {modal === "example" && (
            <Choice
              card={{
                prompt: "My watch is ___, so I missed the bus.",
                options: ["late", "slow", "slowly", "later"],
                key: "slow",
                why: "A slow watch menunjukkan waktu lebih awal dari waktu sebenarnya.",
                hint: "Yang dijelaskan adalah jam tangan. Perhatikan jenis kata setelah is.",
              }}
              extra="Bayangkan jam di halte sudah 08.00. Jam tanganmu menunjukkan waktu sebelum atau sesudah itu?"
              label="Bedah soal sendiri"
              next={() => show("ocr")}
              success={() => {}}
            />
          )}
          {modal === "quiz" &&
            (pos < 10 ? (
              <div className="room">
                <small>
                  {retry.length
                    ? "Latihan perbaikan · " + retry.length + " soal tersisa"
                    : "Soal " + (pos + 1) + " dari 10"}
                </small>
                <progress max={10} value={pos} />
                <Choice
                  key={pos}
                  card={question(pos)}
                  extra={topic.extra}
                  success={mark}
                  next={advance}
                  label={
                    retry.length === 1 || pos === 9
                      ? "Lihat hasil"
                      : "Soal berikutnya"
                  }
                />
              </div>
            ) : (
              <div className="room">
                <h2>10 soal selesai!</h2>
                <p>
                  {round.score} tepat sejak awal · {10 - round.score} berhasil
                  diperbaiki
                </p>
                <div className="actions">
                  {round.mistakes.length > 0 && (
                    <button
                      className="btn"
                      onClick={() => setRetry(round.mistakes)}
                    >
                      Ulangi yang sempat salah
                    </button>
                  )}
                  <button
                    className="ghost"
                    onClick={() =>
                      setRound({ ...empty, variant: round.variant + 1 })
                    }
                  >
                    Variasi baru
                  </button>
                  <button className="ghost" onClick={() => show("topics")}>
                    Ganti topik
                  </button>
                </div>
              </div>
            ))}
          {modal === "task" && (
            <div key={task}>
              <small>
                Langkah {task + 1} / {plan.length} · {plan[task]} menit
              </small>
              {task === 0 && (
                <Choice
                  card={{
                    prompt: "Apa arti “" + word + "”?",
                    options,
                    key: meaning,
                    why: example || word + " berarti " + meaning,
                    hint: "Ingat situasi saat kamu menemukan kata ini.",
                  }}
                  extra="Coba letakkan kata ini di dalam kalimat. Arti mana yang paling sesuai?"
                  success={() => {}}
                  next={finish}
                />
              )}
              {(task === 1 || task === 4) && (
                <Choice
                  card={question((idx + (task === 4 ? 1 : 0)) % 10)}
                  extra={topic.extra}
                  next={finish}
                  success={() => {}}
                />
              )}
              {task === 2 && (
                <>
                  <p className="my-5 text-2xl font-serif">{speakingPrompt}</p>
                  <Recorder onSeconds={time} disabled={busy} />
                  <button
                    className="ej-action mt-5"
                    disabled={busy || duration < 0}
                    onClick={finish}
                  >
                    {duration < 0
                      ? "Hentikan rekaman dulu"
                      : duration
                        ? "Simpan sesi"
                        : "Selesai tanpa rekaman"}
                  </button>
                </>
              )}
              {task === 3 && (
                <div className="room">
                  <label>
                    Tulis pengalamanmu dengan kata “{word}”.
                    <textarea
                      disabled={busy}
                      value={writing}
                      onChange={(e) => write(e.target.value)}
                    />
                  </label>
                  {draftHint && <small>{draftHint}</small>}
                  <button
                    className="btn"
                    disabled={busy || !writing.trim()}
                    onClick={finish}
                  >
                    Simpan jurnal
                  </button>
                </div>
              )}
            </div>
          )}
          {modal === "finish" && (
            <div className="room">
              <h2>Semua langkah selesai!</h2>
              <p>
                {plan.length} kegiatan · sesi {s.minutes} menit
              </p>
              <button className="btn mt-5" onClick={close}>
                Kembali ke beranda
              </button>
            </div>
          )}
          {busy && <p role="status">Menyimpan…</p>}
          {pending && (
            <p role="alert">
              Catatan belum tersimpan ke server. Periksa koneksi lalu coba lagi.
            </p>
          )}
        </Sheet>
      )}
    </>
  );
}
