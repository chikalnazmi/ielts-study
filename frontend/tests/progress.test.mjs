import test from "node:test";
import assert from "node:assert/strict";
import { recentProgress } from "../src/lib/progress.ts";

test("compare separate weeks across year boundary without duplicates or future logs", () => {
  const logs = ["2025-12-19","2025-12-20","2025-12-26","2025-12-27","2025-12-27","2026-01-03"].map(log_date => ({log_date, notes:"entry"}));
  logs.push({log_date:"2026-01-01",notes:"  ",items:[]}, {log_date:"2026-01-02", items:[{count:1}]});
  const result = recentProgress(logs,"2026-01-02");
  assert.equal(result.current,2);
  assert.equal(result.previous,2);
  assert.equal(result.days[0].key,"2025-12-27");
  assert.equal(result.days.at(-1).label,"Jum");
});
test("empty history still shows all seven days including leap day", () => {
  const result = recentProgress([], "2024-03-01");
  assert.equal(result.current,0);
  assert.equal(result.days.length,7);
  assert.equal(result.days[5].key,"2024-02-29");
});

test("a streak survives today, expires tomorrow and preserves the record", () => {
  const logs = ["2024-02-28","2024-02-29","2024-03-01","2024-03-01","2024-03-05"].map(log_date => ({log_date,notes:"Practice"}));
  const pending = recentProgress(logs,"2024-03-02");
  assert.deepEqual([pending.streak,pending.best,pending.total],[3,3,3]);
  assert.equal(recentProgress(logs,"2024-03-03").streak,0);
  const restarted = recentProgress(logs,"2024-03-05");
  assert.deepEqual([restarted.streak,restarted.best,restarted.total],[1,3,4]);
});
test("a streak can exceed the seven day chart", () => {
  const logs = Array.from({length:10}, (_,i) => ({log_date:"2026-12-"+(10+i), items:[{count:1}]}));
  assert.equal(recentProgress(logs,"2026-12-19").streak,10);
  assert.equal(recentProgress([],"2026-12-19").streak,0);
});
