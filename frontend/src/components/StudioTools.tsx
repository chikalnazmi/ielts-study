"use client";

import { useEffect, useState } from "react";
import { Lightbulb, Sparkles, Timer, Volume2 } from "lucide-react";
import { speakEnglishWord } from "@/lib/speech";
import { clockText, usesWord } from "@/lib/studio";
import { apiFetch } from "@/lib/api";
import type { GuidedSentenceResult } from "@/types/grammar";

const cues = [
  ["Jawab langsung", "Jelaskan alasannya", "Beri contoh singkat"],
  ["Kenalkan topik", "Ceritakan detailnya", "Jelaskan maknanya bagimu"],
  ["Sampaikan pendapat", "Dukung dengan contoh", "Pertimbangkan sisi lain"],
];
const starters = ["I usually… because…", "I’d like to talk about…", "In my view,… For example,…"];

export function SpeakingGuide({ part, prompt, busy }: {part: number; prompt: string; busy: boolean}) {
  const [left, setLeft] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const running = left !== null && left > 0;
  useEffect(() => {
    if (!running) return;
    const until = Date.now() + 60000;
    const timer = window.setInterval(() => setLeft(Math.max(0, Math.ceil((until - Date.now()) / 1000))), 250);
    return () => window.clearInterval(timer);
  }, [running]);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  return (
    <div className="studio-guide">
      <div className="studio-tools">
        <button disabled={busy} onClick={() => {
          setMessage("");
          speakEnglishWord(prompt, 0.9, () => setMessage("Suara bahasa Inggris tidak tersedia di browser ini."));
        }}><Volume2 size={17}/> Dengarkan soal</button>
        {part === 1 && <button disabled={busy} onClick={() => setLeft(running ? null : 60)}>
          <Timer size={17}/> {running ? clockText(left!) + " · Batal" : "Persiapan 1 menit"}
        </button>}
      </div>
      {left === 0 && <p role="status">Waktu persiapan selesai. Mulai rekam saat siap.</p>}
      {message && <p role="alert">{message}</p>}
      <details>
        <summary><Lightbulb size={16}/> Butuh ide untuk menjawab?</summary>
        <ol>{cues[part].map(cue => <li key={cue}>{cue}</li>)}</ol>
        <p lang="en">{starters[part]}</p>
      </details>
    </div>
  );
}

export function WordHints({ text, words }: {text:string;words:string[]}) {
  if (!words.length) return null;
  return <div className="studio-words">
    <small>Coba gunakan satu kata dari Vocabulary</small>
    <div>{words.map(word => {
      const used = usesWord(text,word);
      return <span key={word} data-used={used}>{used ? "✓ " : ""}{word}</span>;
    })}</div>
  </div>;
}

export function SentenceCoach({ text, disabled }: {text:string; disabled:boolean}) {
  const [sentence, setSentence] = useState("");
  const [result, setResult] = useState<GuidedSentenceResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sentences = Array.from(new Set(text.trim().split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(Boolean)));
  const chosen = sentences.includes(sentence) ? sentence : sentences[0];
  const [checked, setChecked] = useState("");
  async function check() {
    if (busy || !chosen) return;
    setBusy(true);
    setResult(null);
    setError("");
    setChecked(chosen);
    try {
      setResult(await apiFetch<GuidedSentenceResult>("/api/grammar-notes/check-sentence", {
        method: "POST",
        body: JSON.stringify({
          topic: "Grammar bahasa Inggris",
          rule_explanation: "Periksa tata bahasa satu kalimat bahasa Inggris bebas. Beri petunjuk untuk memperbaikinya sendiri.",
          sentence: chosen,
        }),
      }));
    } catch {
      setError("AI belum bisa memeriksa kalimat ini. Kamu tetap bisa menyimpan tulisan.");
    } finally { setBusy(false); }
  }
  if (!chosen) return null;
  return <details className="studio-coach">
    <summary><Sparkles size={16}/> Cek satu kalimat dengan AI</summary>
    <p>Pilih kalimat bahasa Inggris. Hanya potongan teks yang dipilih akan dikirim saat kamu menekan Periksa.</p>
    <select className="ej-input" value={chosen} aria-label="Kalimat untuk diperiksa" disabled={busy || disabled}
      onChange={e => setSentence(e.target.value)}>
      {sentences.map((s,i) => <option key={s} value={s}>{i+1}. {s.slice(0,70)}</option>)}
    </select>
    <p className="coach-quote" lang="en">{chosen}</p>
    <button type="button" className="ej-choice" aria-pressed={false} disabled={busy || disabled} onClick={check}>{busy ? "Memeriksa…" : "Periksa"}</button>
    {checked === chosen && error && <p role="alert">{error}</p>}
    {checked === chosen && result && <div className="coach-feedback" role="status">
      <b>{result.is_correct ? "Kalimat sudah tepat" : "Coba perbaiki lagi"}</b>
      <p>{result.hint_id}</p>
    </div>}
  </details>;
}
