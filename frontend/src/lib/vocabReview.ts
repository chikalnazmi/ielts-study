export type WordReview = { date: string; level: number; changed: number };
const intervals = [1, 3, 7, 14, 30];

export function mastery(r?: WordReview) {
  if (!r) return "Baru";
  return r.level >= 4 ? "Dikuasai" : "Sedang dipelajari";
}

export function nextReview(
  previous: WordReview | undefined, remembered: boolean, today: string, changed: number,
): WordReview {
  if (!remembered) return { level: 0, date: today, changed };
  // Extra practice before the due date never skips a scheduled interval.
  if (previous && previous.date > today) return previous;
  const level = Math.min((previous?.level ?? 0) + 1, intervals.length);
  const date = new Date(today + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + intervals[level - 1]);
  return { date: date.toISOString().slice(0, 10), level, changed };
}

export function reviewOrder(a?: WordReview, b?: WordReview) {
  if (!a || !b) return Number(!!b) - Number(!!a);
  return Number(b.level === 0) - Number(a.level === 0)
    || a.date.localeCompare(b.date) || a.changed - b.changed;
}

export function readWordReview(uid: number, id: number): WordReview | undefined {
  try {
    const raw = localStorage.getItem("ej-vocab:" + uid + ":" + id);
    if (!raw) return;
    const [date, level, changed] = raw.split("|");
    return { date, level: Number(level), changed: Number(changed) };
  } catch { return; }
}
