"use client";
import { useState } from "react";
import Sheet from "../Sheet";
import type { VocabNote } from "@/types/vocab";
const starter = [
  ["reluctant", "enggan"],
  ["convince", "meyakinkan"],
  ["eventually", "akhirnya"],
  ["despite", "meskipun"],
  ["reliable", "dapat diandalkan"],
  ["gradually", "secara bertahap"],
];
function shuffle<T>(list: T[]) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[j], copy[i]] = [copy[i], copy[j]];
  }
  return copy;
}
export default function Match({ notes, onMiss }: { notes: VocabNote[]; onMiss: (note: VocabNote) => void }) {
  const [missed, setMissed] = useState<number[]>([]);
  const [pairs, setPairs] = useState<string[][]>([]),
    [order, setOrder] = useState<number[]>([]),
    [picked, pick] = useState(-1),
    [done, setDone] = useState<number[]>([]),
    [tries, setTries] = useState(0),
    [msg, say] = useState("");
  function start(retry = false) {
    const list: string[][] = [];
    for (const [word, meaning] of [
      ...(retry ? missed.map(i => pairs[i]) : []),
      ...shuffle(notes.map((n) => [n.word, n.user_meaning])),
      ...shuffle(starter),
    ]) {
      if (
        !word.trim() ||
        !meaning.trim() ||
        list.some(
          ([a, b]) =>
            a.toLowerCase() === word.toLowerCase() ||
            b.toLowerCase() === meaning.toLowerCase(),
        )
      )
        continue;
      list.push([word.trim(), meaning.trim()]);
      if (list.length === 5) break;
    }
    setMissed([]);
    setPairs(list);
    setOrder(shuffle(list.map((_, i) => i)));
    setDone([]);
    pick(-1);
    setTries(0);
    say("");
  }
  function choose(i: number) {
    if (picked < 0) {
      say("Pilih kata di kiri dulu.");
      return;
    }
    setTries(tries + 1);
    if (i !== picked) {
      if (!missed.includes(picked)) {
        setMissed([...missed, picked]);
        const note = notes.find(n => n.word.trim() === pairs[picked][0] && n.user_meaning.trim() === pairs[picked][1]);
        if (note) onMiss(note);
      }
      say("Belum cocok. Coba arti lain untuk “" + pairs[picked][0] + "”.");
      return;
    }
    setDone([...done, i]);
    pick(-1);
    say("Cocok! " + pairs[i].join(" — "));
  }
  return (
    <>
      <button className="ej-choice" aria-pressed={false} onClick={() => start()}>
        Pasangkan kata
      </button>
      {pairs.length > 0 && (
        <Sheet title="Pasangkan kata" close={() => setPairs([])}>
          <div className="space-y-4">
            <p>
              Pilih kata di kiri dan artinya di kanan. Kata contoh melengkapi
              koleksimu jika belum cukup.
            </p>
            <strong>
              {done.length} / {pairs.length} cocok · {tries} percobaan
            </strong>
            <div className="grid grid-cols-2 gap-2 mt-3">
              {[pairs.map((_, i) => i), order].map((col, c) => (
                <div key={c} className="space-y-2">
                  {col.map((i) => (
                    <button
                      key={i}
                      disabled={done.includes(i)}
                      aria-pressed={!c && picked === i}
                      className="ej-choice w-full min-h-16 wrap-anywhere disabled:opacity-40"
                      onClick={() => (c ? choose(i) : (pick(i), say("")))}
                    >
                      {done.includes(i) ? "✓ " : ""}
                      {pairs[i][c]}
                    </button>
                  ))}
                </div>
              ))}
            </div>
            <p role="status">{msg}</p>
            {done.length === pairs.length && (
              <div className="space-y-3">
                <p>{pairs.length - missed.length} dari {pairs.length} langsung cocok.</p>
                {missed.length > 0 && <p>Latih lagi: {missed.map(i => pairs[i][0]).join(", ")}.</p>}
                <button className="ej-action" onClick={() => start(true)}>
                  {missed.length ? "Latih lagi dalam ronde baru" : "Main lagi"}
                </button>
              </div>
            )}
          </div>
        </Sheet>
      )}
    </>
  );
}
