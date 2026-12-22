export const plans = { 2: [2], 5: [1, 1, 3], 15: [2, 2, 3, 5, 3] };

export function planProgress(minutes: keyof typeof plans, done: number[]) {
  const plan = plans[minutes];
  return {
    plan,
    completed: plan.filter((_, i) => done.includes(i)).length,
    step: plan.findIndex((_, i) => !done.includes(i)),
  };
}

export function recordedMinutes(seconds: number) {
  return Math.floor(Math.max(0, seconds) / 60);
}

export function wordChoices(meaning: string, pool: string[], seed: number) {
  const normalize = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
  const seen = new Set([normalize(meaning), ""]);
  const choices: string[] = [];
  for (let i = 0; i < pool.length && choices.length < 3; i++) {
    const value = pool[(seed + i) % pool.length];
    const key = normalize(value);
    if (!seen.has(key)) {
      seen.add(key);
      choices.push(value.trim());
    }
  }
  choices.splice(seed % (choices.length + 1), 0, meaning);
  return choices;
}
