"use client";

import { useState } from "react";
import { useAuth } from "@/context/AuthContext";

type Context = { date: string; source: string; part: number; index: number; minutes?: number; seconds?: number; target?: number; reflection?: string[] };
type Draft = { text: string; context?: Context };
type Store = Draft & { other?: Record<string, Draft> };

function read(key: string): Store {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const saved = JSON.parse(raw);
      if (typeof saved?.text === "string") return saved;
    }
  } catch { /* Storage may be blocked. The editor still works in memory. */ }
  return { text: "" };
}

const topic = (c?: Context) => (c?.part ?? 0) + "/" + (c?.index ?? 0);

// The current draft keeps the legacy shape. Other prompts keep independent reflections.
export function useDraft(editor: "journal" | "session" | "speaking") {
  const { user } = useAuth();
  const key = "ej-draft:" + user?.id + ":" + editor;
  const [error, setError] = useState(false);
  const [draft, setDraft] = useState(() => read(key));
  function persist(next: Store) {
    setDraft(next);
    try {
      if (next.text || Object.keys(next.other ?? {}).length) localStorage.setItem(key, JSON.stringify(next));
      else localStorage.removeItem(key);
      setError(false);
    } catch { setError(true); }
  }
  function write(text: string, context?: Context) {
    persist({ text, context: context ?? draft.context, other: draft.other });
  }
  function switchPrompt(context: Context) {
    const other = { ...draft.other };
    if (draft.text) other[topic(draft.context)] = { text: draft.text, context: draft.context };
    const target = topic(context);
    const next = other[target] ?? { text: "", context };
    delete other[target];
    persist({ ...next, other });
    return next.context ?? context;
  }
  const hint = error ? "Perubahan draf tidak bisa disimpan di browser ini."
    : draft.text ? "Draf tersimpan di browser ini." : "";
  return [draft.text, write, hint, draft.context, switchPrompt, Object.values(draft.other ?? {})] as const;
}
