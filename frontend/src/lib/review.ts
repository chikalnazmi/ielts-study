import { getLocalDateString } from "./api";
const gaps = [1, 3, 7, 14, 30];
const key = (uid: number, id: number) => "ej-review:" + uid + ":" + id;
export function schedule(uid: number, id: number) {
  try {
    const [date, level] = (localStorage.getItem(key(uid, id)) || "").split("|");
    return { date: date || "", level: Number(level) || 0 };
  } catch {
    return { date: "", level: 0 };
  }
}
export function review(uid: number, id: number, correct: boolean) {
  const prev = schedule(uid, id);
  if (correct && prev.date > getLocalDateString()) return prev.date;
  const day = new Date();
  const level = correct ? Math.min(prev.level + 1, gaps.length) : 0;
  if (level) day.setDate(day.getDate() + gaps[level - 1]);
  const date = getLocalDateString(day);
  try {
    localStorage.setItem(key(uid, id), date + "|" + level + "|" + Date.now());
    window.dispatchEvent(new Event("ej-study-change"));
    return date;
  } catch {
    return "";
  }
}
