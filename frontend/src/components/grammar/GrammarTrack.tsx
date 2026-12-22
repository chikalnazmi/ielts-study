"use client";

import { useEffect, useReducer, useState } from "react";
import { Lightbulb, RotateCcw } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiFetch, formatIndonesianDate, getLocalDateString } from "@/lib/api";
import { chunkOrder, grammarPractice, grammarStatus, type SentenceTask } from "@/lib/grammarPractice";
import { nextReview, reviewOrder } from "@/lib/vocabReview";
import { useStudySync, type Review } from "@/lib/useStudySync";
import { schedule } from "@/lib/review";
import { Choice, ReviewCard } from "../Choice";
import Sheet from "../Sheet";
import type { GrammarReferenceTopic } from "@/types/grammar";
import type { ErrorInsight, ErrorInsightListResponse } from "@/types/errors";
import "./track.css";

const key = (uid: number, topic: number) => "ej-grammar:" + uid + ":" + topic;
function read(uid: number, topic: number): Review | undefined {
  try {
    const stored = localStorage.getItem(key(uid, topic));
    if (!stored) return;
    const [date, level, changed] = stored.split("|");
    return { date, level: Number(level), changed: Number(changed) };
  } catch { return; }
}

export function useGrammarPlan(topics: GrammarReferenceTopic[]) {
  const { user } = useAuth();
  const uid = user!.id;
  const { status } = useStudySync(uid);
  const [warning, warn] = useState("");
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const [today, setToday] = useState(() => getLocalDateString());
  const [errors, setErrors] = useState<ErrorInsight[]>([]);
  const [errorUnavailable, setErrorUnavailable] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setToday(getLocalDateString()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    let live = true;
    apiFetch<ErrorInsightListResponse>("/api/errors?today=" + today)
      .then(r => {
        if (live) {
          setErrors(r.items ?? []);
          setErrorUnavailable(false);
        }
      })
      .catch(() => { if (live) setErrorUnavailable(true); });
    return () => { live = false; };
  }, [uid, today]);

  function finish(id: number, firstTry: boolean) {
    const r = nextReview(read(uid, id), firstTry, getLocalDateString(), Date.now());
    try {
      localStorage.setItem(key(uid, id), [r.date, r.level, r.changed].join("|"));
      warn("");
      window.dispatchEvent(new Event("ej-study-change"));
      refresh();
    } catch { warn("Browser tidak bisa menyimpan hasil latihan ini."); }
  }
  const progress = new Map(topics.map(t => [t.id, read(uid, t.id)]));
  const due = topics.filter(t => grammarPractice[t.slug] && (progress.get(t.id)?.date ?? "") <= today)
    .sort((a,b) => reviewOrder(progress.get(a.id), progress.get(b.id))
      || a.learning_order - b.learning_order);
  const mastered = topics.filter(t => (progress.get(t.id)?.level ?? 0) >= 3).length;
  return { progress, due, mastered, status, warning, finish, errors, errorUnavailable, uid, today };
}

function Arrange({ task, success, next }: {
  task: SentenceTask;
  success: (clean: boolean) => void;
  next: () => void;
}) {
  const [order] = useState(() => chunkOrder(task.parts.length));
  const [picked, pick] = useState<number[]>([]);
  const [tries, setTries] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [solved, solve] = useState(false);
  function change(items: number[]) {
    pick(items);
    setFeedback("");
  }
  function check() {
    const mistake = picked.findIndex((v, i) => v !== i);
    if (mistake < 0) {
      solve(true);
      success(tries === 0);
      setFeedback(task.explanation);
    } else {
      setTries(tries + 1);
      setFeedback(tries ? "Periksa lagi bagian ke-" + (mistake + 1) + ". " + task.clue
        : "Mulai dengan huruf kapital. Periksa letak subjek, kata kerja, dan tanda baca.");
    }
  }
  return (
    <>
      <h3>Susun potongan menjadi satu kalimat.</h3>
      <p>Ketuk bagian yang sudah dipilih untuk mengembalikannya.</p>
      <div className="chunk-line" aria-label="Jawaban" aria-live="polite">
        {picked.length === 0 && <span>Kalimatmu akan muncul di sini.</span>}
        {picked.map(n => <button key={n} disabled={solved} onClick={() => change(picked.filter(x => x !== n))}>{task.parts[n]}</button>)}
      </div>
      {!solved && <div className="chunk-bank">
        {order.map(n => <button key={n} disabled={picked.includes(n)} onClick={() => change([...picked, n])}>{task.parts[n]}</button>)}
      </div>}
      {feedback && <p className="grammar-tip" role="status">{feedback}</p>}
      {solved ? <button className="ej-action" onClick={next}>Lanjut</button> : (
        <div className="track-actions">
          <button className="ej-action" disabled={picked.length !== task.parts.length} onClick={check}>Periksa urutan</button>
          <button className="ej-choice" aria-pressed={false} onClick={() => change([])}><RotateCcw size={16}/> Susun ulang</button>
        </div>
      )}
    </>
  );
}

const steps = ["Kenali pola", "Susun kalimat", "Temukan kesalahan"];

export default function GrammarTrack({ topic, plan, onNote, onTopic, clue }: {
  topic: GrammarReferenceTopic;
  plan: ReturnType<typeof useGrammarPlan>;
  onNote: () => void;
  onTopic: (slug: string) => void;
  clue: (prompt: string, attempts: number) => string;
}) {
  const [step, setStep] = useState(-1);
  const [variant, setVariant] = useState(0);
  const [first, setFirst] = useState<boolean[]>([]);
  const [related, setRelated] = useState<ErrorInsight[]>([]);
  const pack = grammarPractice[topic.slug];
  const record = plan.progress.get(topic.id);
  const questions = (topic.questions ?? []).filter(q => q.options?.includes(q.correct_answer));
  if (!pack || !questions.length) return null;

  const q = questions[variant % questions.length];
  const task = pack.examples[variant % 2];
  const spot = pack.examples[(variant + 1) % 2];
  const options = spot.parts.map((x,i) => i === spot.target ? spot.wrong : x);
  const similar = plan.errors.filter(e => e.correct_answer?.trim() && e.question_text?.trim()
    && pack.related.test(e.category + " " + e.target_pattern)
    && schedule(plan.uid, e.id).date <= plan.today);
  const next = plan.due.find(t => t.id !== topic.id);
  const success = (clean: boolean) => setFirst(prev => [...prev, clean]);
  function begin() {
    setVariant(step === 3 ? variant + 1 : (record?.level ?? 0));
    setFirst([]);
    setStep(0);
  }
  function finish() {
    plan.finish(topic.id, first.length === 3 && first.every(Boolean));
    setStep(3);
  }
  return (
    <div className="grammar-track">
      <div className="track-title">
        <span><Lightbulb size={18}/> Fokus latihan</span>
        <b>{grammarStatus(record?.level)}</b>
      </div>
      <p>{pack.focus}</p>
      {record && <small>{record.date <= plan.today ? "Siap diulang hari ini" : "Review berikutnya · " + formatIndonesianDate(record.date)}</small>}
      <div className="track-actions">
        <button type="button" className="ej-action" onClick={begin}>Latihan 3 langkah</button>
        {similar.length > 0 && <button className="ej-choice" aria-pressed={false}
          onClick={() => setRelated(similar)}>Ulangi dari Bedah Soal · {similar.length}</button>}
      </div>
      {plan.errorUnavailable && <small>Riwayat Bedah Soal belum bisa dimuat.</small>}
      {plan.warning && <p role="alert">{plan.warning}</p>}
      {related.length > 0 && (
        <Sheet title="Review pola terkait" close={() => setRelated([])}>
          <ReviewCard key={related[0].id} item={related[0]} label={related.length === 1 ? "Selesai" : "Berikutnya"}
            next={() => setRelated(related.slice(1))} />
        </Sheet>
      )}
      {step >= 0 && (
        <Sheet title={step < 3 ? (step + 1) + " / 3 · " + steps[step] : "Hasil latihan"} close={() => setStep(-1)}>
          <div className="grammar-drill" key={step}>
            <progress aria-label="Langkah selesai" max={3} value={step} />
            {step === 0 && <Choice card={{ prompt: q.prompt, options: q.options, key: q.correct_answer,
              why: q.explanation_id, hint: clue(q.prompt, 1) }} extra={clue(q.prompt, 2)}
              success={success} next={() => setStep(1)} />}
            {step === 1 && <Arrange task={task} success={success} next={() => setStep(2)} />}
            {step === 2 && <Choice card={{
              prompt: "Bagian mana yang perlu diperbaiki?\n“" + options.join(" ") + "”",
              options, key: spot.wrong, hint: spot.clue,
              why: spot.parts.join(" ") + " " + spot.explanation,
            }} extra={pack.focus} success={success} next={finish} label="Lihat hasil" />}
            {step === 3 && (
              <>
                <h3>{first.filter(Boolean).length} dari 3 benar pada percobaan pertama</h3>
                <ul>{steps.map((title,i) => <li key={title}>{title} · {first[i] ? "Langsung tepat" : "Berhasil diperbaiki"}</li>)}</ul>
                <p className="grammar-tip" role="status">{plan.warning || (record && record.date > plan.today
                  ? "Review berikutnya " + formatIndonesianDate(record.date) + ". Coba jelaskan polanya dengan bahasamu sendiri."
                  : "Ulangi bagian yang tadi perlu diperbaiki. Coba variasi soal lain.")}</p>
                <div className="track-actions">
                  <button className="ej-action" onClick={() => { setStep(-1); onNote(); }}>Jelaskan dengan kata sendiri</button>
                  <button className="ej-choice" aria-pressed={false} onClick={begin}>Ulangi latihan</button>
                </div>
                {next && <button className="track-link" onClick={() => { setStep(-1); onTopic(next.slug); }}>Lanjut ke {next.title} →</button>}
              </>
            )}
          </div>
        </Sheet>
      )}
    </div>
  );
}
