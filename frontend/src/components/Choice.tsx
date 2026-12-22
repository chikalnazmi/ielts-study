"use client";
import { useState } from "react";
import type { ErrorInsight } from "@/types/errors";
import { errorCard } from "@/lib/errorPractice";
import { review } from "@/lib/review";
import { useAuth } from "@/context/AuthContext";
export type Card = {
  prompt: string;
  options: string[];
  key: string;
  why: string;
  hint: string;
};
const norm = (x: string) => x.trim().replace(/\s+/g, " ").toLowerCase();
export function Choice({
  card,
  extra,
  success,
  next,
  label = "Lanjut",
}: {
  card: Card;
  extra: string;
  success: (first: boolean) => void;
  next: () => void;
  label?: string;
}) {
  const [attempts, setAttempts] = useState(0),
    [choice, setChoice] = useState("");
  const done = !!choice && norm(choice) === norm(card.key);
  return (
    <div className="room">
      <p className="stem text-lg font-semibold">{card.prompt}</p>
      <div className="answers">
        {card.options.map((x, i) => (
          <button
            type="button"
            key={i}
            className={
              "ghost option " +
              (choice === x ? (done ? "right" : "rethink") : "")
            }
            disabled={done}
            onClick={() => {
              setChoice(x);
              setAttempts(attempts + 1);
              if (norm(x) === norm(card.key)) success(!attempts);
            }}
          >
            <span>{"ABCDEFGH"[i]}</span>
            {x}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {attempts > 0 && (
          <div className={done ? "note" : "tip"}>
            <b>
              {done
                ? attempts === 1
                  ? "Tepat!"
                  : "Berhasil kamu perbaiki!"
                : attempts === 1
                  ? "Petunjuk"
                  : "Petunjuk lanjutan"}
            </b>
            <p>{done ? card.why : attempts === 1 ? card.hint : extra}</p>
          </div>
        )}
      </div>
      {done && (
        <button type="button" className="btn mt-4" onClick={next}>
          {label} →
        </button>
      )}
    </div>
  );
}
export function ReviewCard({
  item,
  onResult,
  next,
  label,
}: {
  item: ErrorInsight;
  onResult?: (first: boolean) => void;
  next: () => void;
  label: string;
}) {
  const { user } = useAuth();
  const [date, setDate] = useState("");
  const [remembered, setRemembered] = useState(false);
  const [flip, setFlip] = useState(false);
  const [{ prompt, options, key }] = useState(() => {
    const card = errorCard(item.question_text, item.correct_answer, item.user_wrong_answer);
    if (card.options.length === 2 && card.prompt === item.question_text.trim() && Math.random() < 0.5) {
      card.options.reverse();
    }
    return card;
  });
  function schedule(ok: boolean) {
    if (user) setDate(review(user.id, item.id, ok));
    setRemembered(ok);
    onResult?.(ok);
  }
  return (
    <div>
      {options.length > 1 ? (
        <Choice
          card={{
            prompt,
            options,
            key,
            why: item.ai_explanation || item.target_pattern,
            hint:
              "Perhatikan konteks dan pola " + item.category + " dalam soal.",
          }}
          extra="Baca ulang setiap pilihan dalam kalimat. Periksa bentuk kata dan hubungannya dengan subjek."
          success={schedule}
          next={next}
          label={label}
        />
      ) : (
        <div className="room">
          <p className="stem">{prompt}</p>
          <small>Kartu ingatan · Opsi soal tidak tersedia.</small>
          {!flip ? (
            <button
              type="button"
              className="btn mt-3"
              onClick={() => setFlip(true)}
            >
              Sudah ingat? Balik kartu
            </button>
          ) : (
            <>
              <div className="note">
                <b>{item.correct_answer}</b>
                <p>{item.ai_explanation}</p>
              </div>
              <div className="actions">
                {[false, true].map((ok) => (
                  <button
                    type="button"
                    key={String(ok)}
                    className="ghost"
                    onClick={() => {
                      schedule(ok);
                      next();
                    }}
                  >
                    {ok ? "Sudah ingat" : "Ulangi nanti"}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
      {date && <div className="review-note">
        {item.personal_takeaway && <p><b>Catatanmu</b> · {item.personal_takeaway}</p>}
        <p>{remembered ? "Review berikutnya · " + date : "Coba ulang lagi hari ini."}</p>
      </div>}
    </div>
  );
}
