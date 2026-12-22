import type { DailyProgressLog } from "../types/dashboard";

export function recentProgress(logs: DailyProgressLog[], today: string) {
  const dates = new Set(logs.filter(log => log.notes?.trim() ||
    log.items?.some(item => item.count > 0)).map(log => log.log_date.slice(0, 10)));
  const weeks = Array.from({ length: 14 }, (_, i) => {
    const date = new Date(today + "T00:00:00Z");
    date.setUTCDate(date.getUTCDate() + i - 13);
    const key = date.toISOString().slice(0, 10);
    return { key, active: dates.has(key), label: ["Min","Sen","Sel","Rab","Kam","Jum","Sab"][date.getUTCDay()] };
  });
  const days = weeks.slice(7);
  const current = days.filter(day => day.active).length;
  const previous = weeks.slice(0, 7).filter(day => day.active).length;
  const history = [...dates].filter(key => key <= today && /^\d{4}-\d{2}-\d{2}$/.test(key)).sort();
  let streak = 0;
  let best = 0;
  let last = -Infinity;
  for (const key of history) {
    const day = Date.parse(key + "T00:00:00Z") / 86400000;
    streak = day === last + 1 ? streak + 1 : 1;
    best = Math.max(best, streak);
    last = day;
  }
  // Keep yesterday's run until the learner has had all of today to practise.
  if (!days[5].active && !days[6].active) streak = 0;
  return { days, current, previous, streak, best, total: history.length };
}
