"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "./api";

export type Review = { date: string; level: number; changed: number };
type Snapshot = {
  days: Record<string, object>;
  grammar: Record<string, Review>;
  vocab: Record<string, Review>;
  reviews: Record<string, Review>;
};

function collect(uid: number) {
  const days: Snapshot["days"] = {};
  const reviews: Snapshot["reviews"] = {};
  const vocab: Snapshot["vocab"] = {};
  const grammar: Snapshot["grammar"] = {};
  const topic = "ej-grammar:" + uid + ":";
  const word = "ej-vocab:" + uid + ":";
  const session = "ej-studio:" + uid + ":";
  const review = "ej-review:" + uid + ":";
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(session)) {
      const date = key.slice(session.length);
      if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        days[date] = JSON.parse(localStorage.getItem(key)!);
      }
    } else if (key.startsWith(review) || key.startsWith(word) || key.startsWith(topic)) {
      const isWord = key.startsWith(word);
      const isTopic = key.startsWith(topic);
      const id = key.slice(isTopic ? topic.length : isWord ? word.length : review.length);
      if (!/^[1-9]\d*$/.test(id)) continue;
      const [date, level, changed] = localStorage.getItem(key)!.split("|");
      (isTopic ? grammar : isWord ? vocab : reviews)[id] = { date, level: Number(level), changed: Number(changed || 0) };
    }
  }
  return { userId: uid, days, reviews, vocab, grammar };
}

function apply(uid: number, result: Snapshot) {
  for (const [id, r] of Object.entries(result.grammar ?? {})) {
    localStorage.setItem("ej-grammar:" + uid + ":" + id, [r.date, r.level, r.changed].join("|"));
  }
  for (const [id, r] of Object.entries(result.vocab ?? {})) {
    localStorage.setItem("ej-vocab:" + uid + ":" + id, [r.date, r.level, r.changed].join("|"));
  }
  for (const [day, state] of Object.entries(result.days)) {
    localStorage.setItem("ej-studio:" + uid + ":" + day, JSON.stringify(state));
  }
  for (const [id, r] of Object.entries(result.reviews)) {
    localStorage.setItem("ej-review:" + uid + ":" + id, [r.date, r.level, r.changed].join("|"));
  }
}

// Keep local checkpoints as the retry queue. Never apply a stale response over a newer edit.
export function useStudySync(uid: number) {
  const [status, setStatus] = useState("Menyinkronkan progres…");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let live = true, running = false, queued = false;
    let retry: number | undefined;
    const controller = new AbortController();
    async function sync() {
      if (!live) return;
      if (running) { queued = true; return; }
      running = true;
      window.clearTimeout(retry);
      setStatus("Menyinkronkan progres…");
      try {
        const body = JSON.stringify(collect(uid));
        const result = await apiFetch<Snapshot>("/api/study/sync", {
          method: "POST", body,
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
        });
        if (!live) return;
        if (queued || body !== JSON.stringify(collect(uid))) {
          queued = true;
          return;
        }
        apply(uid, result);
        if (body !== JSON.stringify(collect(uid))) setRevision(n => n + 1);
        setStatus(result.vocab && result.grammar ? "Progres tersinkron dengan akun" : "Sebagian progres menunggu pembaruan server.");
      } catch {
        if (live) {
          setStatus("Belum tersinkron. Progres akan dicoba lagi otomatis.");
          retry = window.setTimeout(sync, 60000);
        }
      } finally {
        running = false;
        if (live && queued) { queued = false; void sync(); }
      }
    }
    const events = ["online", "focus", "ej-study-change"];
    events.forEach(e => window.addEventListener(e, sync));
    void sync();
    return () => {
      live = false;
      controller.abort();
      window.clearTimeout(retry);
      events.forEach(e => window.removeEventListener(e, sync));
    };
  }, [uid]);
  return { status, revision };
}
