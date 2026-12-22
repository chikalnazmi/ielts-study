"use client";

import "./practice.css";
import { useEffect, useState } from "react";
import { Layers, Volume2 } from "lucide-react";
import { formatIndonesianDate, getLocalDateString } from "@/lib/api";
import { mastery, reviewOrder, type WordReview } from "@/lib/vocabReview";
import { speakEnglishWord } from "@/lib/speech";
import type { VocabNote } from "@/types/vocab";
import Sheet from "../Sheet";
import Match from "./Match";

interface Props {
  notes: VocabNote[];
  progress: Map<number, WordReview | undefined>;
  rate: (note: VocabNote, remembered: boolean) => void;
  practiceSentence: (id: number) => void;
  filtered: boolean;
  status: string;
  error: string;
}

export default function WordPractice({ notes, progress, rate, practiceSentence, filtered, status, error }: Props) {
  const [today, setToday] = useState(() => getLocalDateString());
  const [deck, setDeck] = useState<VocabNote[]>([]);
  const [pos, setPos] = useState(0);
  const [revealed, reveal] = useState(false);
  const [missed, setMissed] = useState<VocabNote[]>([]);
  const [soundError, setSoundError] = useState(false);
  useEffect(() => {
    const tick = () => setToday(getLocalDateString());
    const timer = window.setInterval(tick, 30000);
    window.addEventListener("focus", tick);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, []);
  const usable = notes.filter(n => n.user_meaning?.trim() && n.word?.trim());
  const due = usable.filter(n => (progress.get(n.id)?.date ?? "") <= today)
    .sort((a,b) => reviewOrder(progress.get(a.id), progress.get(b.id)));
  const next = usable.map(n => progress.get(n.id)?.date).filter(Boolean).sort()[0];
  const card = deck[pos];
  function begin(list: VocabNote[]) {
    setDeck(list.slice(0, 10));
    setPos(0);
    reveal(false);
    setMissed([]);
    setSoundError(false);
  }
  function answer(remembered: boolean) {
    rate(card, remembered);
    if (!remembered) setMissed(prev => [...prev, card]);
    reveal(false);
    setPos(pos + 1);
  }
  function listen(slow: boolean) {
    setSoundError(false);
    speakEnglishWord(card.word, slow ? 0.65 : 0.92, () => setSoundError(true));
  }
  const focusWord = missed[0] ?? deck[0];
  return (
    <section className="word-practice" aria-label="Latihan kosakata">
      {usable.length > 0 && (
        <>
          <div className="word-heading">
            <div>
              <div className="ej-label">{filtered ? "Dari hasil pencarian atau filter" : "Latihan hari ini"}</div>
              <h2>{due.length ? due.length + " kata siap dilatih" : "Review hari ini selesai"}</h2>
            </div>
            {due.length ? (
              <button className="ej-action" onClick={() => begin(due)}>
                <Layers size={18} /> Mulai flashcard · {Math.min(due.length, 10)}
              </button>
            ) : (
              <button className="ej-choice" aria-pressed={false} onClick={() => begin(usable)}>
                Latihan ekstra
              </button>
            )}
          </div>
          <p className="word-help">{due.length
            ? "Dahulukan kata yang terlupa, lalu ulangi kata terjadwal dan pelajari kata baru."
            : next && "Jadwal berikutnya " + formatIndonesianDate(next) + ". Latihan ekstra tidak mempercepat jadwal."}</p>
          <div className="word-stats">
            {["Baru","Sedang dipelajari","Dikuasai"].map(label => (
              <span key={label}><b>{usable.filter(n => mastery(progress.get(n.id)) === label).length}</b>{label}</span>
            ))}
          </div>
        </>
      )}
      <Match notes={usable} onMiss={note => rate(note, false)} />
      {usable.length > 0 && <details>
        <summary>Bagaimana jadwal review bekerja?</summary>
        <p>Jika ingat, ulangi dalam 1, 3, 7, 14, lalu 30 hari. Setelah empat kali ingat sesuai jadwal, kata ditandai dikuasai. Kata yang terlupa atau salah dipasangkan kembali ke antrean hari ini.</p>
      </details>}
      <small role="status">{error || status}</small>
      {!!deck.length && (
        <Sheet title="Flashcard kosakata" close={() => begin([])}>
          <div className="word-deck">
            {card ? (
              <div key={card.id}>
                <div className="word-heading">
                  <span>Kartu {pos + 1} dari {deck.length}</span>
                  <span>{mastery(progress.get(card.id))}</span>
                </div>
                <progress aria-label="Kartu selesai" max={deck.length} value={pos} />
                <div className="word-face" aria-live="polite">
                  <small>{card.part_of_speech || "Apa arti kata ini?"}</small>
                  <h2 lang="en">{card.word}</h2>
                  {card.phonetic && <p>{card.phonetic}</p>}
                  <div className="word-actions">
                    <button onClick={() => listen(false)}><Volume2 size={18} /> Dengar</button>
                    <button onClick={() => listen(true)}>Perlahan</button>
                  </div>
                  {soundError && <p role="alert">Suara bahasa Inggris belum tersedia di browser ini.</p>}
                  {revealed && (
                    <div className="word-back">
                      <strong>{card.user_meaning}</strong>
                      {card.sentences?.[0] && <p lang="en">{card.sentences[0].sentence}</p>}
                      {card.ai_meaning_feedback && <details>
                        <summary>Catatan AI tentang artimu</summary>
                        <p>{card.ai_meaning_feedback}</p>
                      </details>}
                    </div>
                  )}
                </div>
                {revealed ? (
                  <div className="word-actions">
                    <button className="ej-choice" aria-pressed={false} onClick={() => answer(false)}>Belum ingat</button>
                    <button className="ej-action" onClick={() => answer(true)}>Sudah ingat</button>
                  </div>
                ) : (
                  <button className="ej-action w-full" onClick={() => reveal(true)}>Lihat arti</button>
                )}
              </div>
            ) : (
              <div className="word-finish">
                <div className="ej-label">Sesi selesai</div>
                <h2>{deck.length - missed.length} dari {deck.length} kata kamu ingat</h2>
                {missed.length > 0 && (
                  <>
                    <p>Ulangi kata ini sebelum lanjut.</p>
                    <ul>{missed.map(n => <li key={n.id}>{n.word} — {n.user_meaning}</li>)}</ul>
                    <button className="ej-action" onClick={() => begin(missed)}>Ulangi {missed.length} kata</button>
                  </>
                )}
                {!missed.length && due.length > 0 && (
                  <button className="ej-action" onClick={() => begin(due)}>Lanjut ke kartu berikutnya</button>
                )}
                <button className="ej-choice" aria-pressed={false} onClick={() => {
                  begin([]);
                  practiceSentence(focusWord.id);
                }}>Buat kalimat dengan “{focusWord.word}”</button>
                <button className="word-close" onClick={() => begin([])}>Kembali ke koleksi</button>
              </div>
            )}
            {error && <p role="alert">{error}</p>}
          </div>
        </Sheet>
      )}
    </section>
  );
}
