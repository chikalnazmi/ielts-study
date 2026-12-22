"use client";

import { useEffect, useState } from "react";
import { ArrowRight, BookOpen, RotateCcw } from "lucide-react";
import Link from "next/link";
import type { ErrorInsight } from "@/types/errors";
import { getLocalDateString, formatIndonesianDate } from "@/lib/api";
import { recurringPatterns, reviewLabel } from "@/lib/errorPractice";
import { grammarPractice } from "@/lib/grammarPractice";
import { schedule } from "@/lib/review";
import { useStudySync } from "@/lib/useStudySync";
import { useAuth } from "@/context/AuthContext";
import Sheet from "../Sheet";
import { ReviewCard } from "../Choice";
import "./review.css";

function studyLink(item: ErrorInsight) {
  const hint = item.category + " " + item.target_pattern;
  const slug = Object.keys(grammarPractice).find(k => grammarPractice[k].related.test(hint));
  if (slug) return { href: "/grammar?topic=" + slug, label: "Pelajari pola Grammar" };
  if (/vocab|kosakata|word choice|collocation|synonym|meaning|idiom|phrasal verb/i.test(hint)) {
    return { href: "/vocab", label: "Latihan Vocabulary" };
  }
}

export function RelatedStudy({ item }: {item: ErrorInsight}) {
  const link = studyLink(item);
  return link ? <Link className="review-link" href={link.href}><BookOpen size={16}/>{link.label}<ArrowRight size={15}/></Link> : null;
}

export default function ReviewDesk({items, filtered}: {items: ErrorInsight[]; filtered: boolean}) {
  const {user} = useAuth();
  const uid = user!.id;
  const {status} = useStudySync(uid);
  const [deck, setDeck] = useState<ErrorInsight[]>([]);
  const [index, setIndex] = useState(0);
  const [missed, setMissed] = useState<ErrorInsight[]>([]);
  const [today, setToday] = useState(() => getLocalDateString());
  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    const timer = window.setInterval(() => setToday(getLocalDateString()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  const ready = items.filter(x => x.correct_answer?.trim() && x.question_text?.trim())
    .map(item => ({item, ...schedule(uid,item.id)}));
  const due = ready.filter(x => x.date <= today).sort((a,b) =>
    Number(!a.date) - Number(!b.date) || a.level - b.level || a.date.localeCompare(b.date));
  const upcoming = ready.filter(x => x.date > today).map(x => x.date).sort()[0];
  const mastered = ready.filter(x => x.level >= 3).length;
  const patterns = recurringPatterns(items).slice(0,3);
  const current = deck[index];
  function start(cards: ErrorInsight[]) {
    setIndex(0);
    setMissed([]);
    setDeck(cards.slice(0,5));
  }
  return (
    <section className="review-desk">
      <div className="review-top">
        <div>
          <div className="ej-label">{filtered ? "Review sesuai filter" : "Review hari ini"}</div>
          <h2>{due.length ? due.length + " soal siap diulang" : ready.length ? "Semua soal sudah ditinjau" : "Mulai dari satu soal"}</h2>
          <p>{due.length ? "Coba ingat jawabannya sebelum membuka pembahasan."
            : upcoming ? "Review berikutnya pada " + formatIndonesianDate(upcoming) + "."
            : "Pilih Tambah soal, lalu masukkan screenshot atau teks beserta jawaban yang benar."}</p>
        </div>
        {due.length > 0 && <button className="ej-action" onClick={() => start(due.map(d => d.item))}>
          <RotateCcw size={17}/> Mulai review · {Math.min(due.length,5)}
        </button>}
      </div>
      {ready.length > 0 && (
        <>
          <div className="review-meter">
            <span><b>{ready.filter(r => !r.date).length}</b> Baru</span>
            <span><b>{ready.filter(r => r.date && r.level < 3).length}</b> Dalam latihan</span>
            <span><b>{mastered}</b> Dikuasai</span>
          </div>
          {patterns.length > 0 && <div className="pattern-list"><b>Pola berulang</b>
            {patterns.map(p => <span key={p.name}>{p.name} · {p.count}×</span>)}
          </div>}
          <details><summary>Cara kerja review</summary>
            <p>Soal yang perlu diperbaiki kembali hari ini. Tiga jawaban pertama yang tepat pada tiga jadwal berbeda menandai soal dikuasai. Untuk kartu tanpa opsi, gunakan penilaian mandiri.</p>
            <small>{status}</small>
          </details>
        </>
      )}
      {!!deck.length && (
        <Sheet title={current ? "Review · " + (index+1) + " dari " + deck.length : "Hasil review"} close={() => start([])}>
          {current ? <div className="review-stage">
            <progress aria-label="Soal selesai" max={deck.length} value={index}/>
            <ReviewCard key={current.id} item={current} label={index === deck.length-1 ? "Lihat hasil" : "Soal berikutnya"}
              onResult={ok => {
                if (!ok) setMissed(prev => [...prev, current]);
                if (!schedule(uid, current.id).date) setStorageError(true);
              }}
              next={() => setIndex(index+1)} />
          </div> : <div className="review-finish">
            <div className="ej-label">Sesi selesai</div>
            <h2>{deck.length-missed.length} dari {deck.length} langsung tepat</h2>
            {missed.length > 0 ? <>
              <p>Ingat lagi sebelum mencoba ulang</p>
              {missed.map(item => <div key={item.id}>
                <b>{item.category}</b>
                <p>{item.personal_takeaway || item.target_pattern || item.ai_explanation || item.question_text}</p>
                <RelatedStudy item={item}/>
              </div>)}
              <button className="ej-action" onClick={() => start(missed)}>Ulangi {missed.length} soal</button>
            </> : due.length > 0 ? <button className="ej-action" onClick={() => start(due.map(d => d.item))}>Lanjut review</button>
              : <p>{upcoming && "Review berikutnya " + formatIndonesianDate(upcoming) + "."}</p>}
            <button className="ej-choice" aria-pressed={false} onClick={() => start([])}>Kembali ke koleksi</button>
          </div>}
          {storageError && <p role="alert">Jadwal belum tersimpan di browser ini.</p>}
        </Sheet>
      )}
    </section>
  );
}

export function ReviewBadge({ id }: { id: number }) {
  const {user} = useAuth();
  const r = schedule(user!.id,id);
  return <small className="review-badge">{reviewLabel(r.date,r.level)}
    {r.date && " · " + (r.date <= getLocalDateString() ? "Hari ini" : formatIndonesianDate(r.date))}</small>;
}
