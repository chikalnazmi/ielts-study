import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { planProgress, recordedMinutes, wordChoices } from "../src/lib/session.ts";

test("switching plans keeps prior steps and counts only visible ones", () => {
  const done = [0, 1, 2, 4];
  assert.equal(planProgress(15, done).step, 3);
  assert.equal(planProgress(2, done).completed, 1);
  assert.equal(planProgress(5, done).step, -1);
  assert.equal(planProgress(15, done).completed, 4);
  assert.deepEqual(done, [0, 1, 2, 4]);
  assert.equal(planProgress(2, [2]).completed, 0);
});

test("recordings only credit whole minutes", () => {
  assert.deepEqual([-1, 0, 1, 59, 60, 119, 120, 300].map(recordedMinutes),
    [0, 0, 0, 0, 1, 1, 2, 5]);
});

test("choices rotate and have one correct answer even with duplicate notes", () => {
  const pool = [" Ada ", "ada", "sama  saja", "SAMA saja", "", "b", "c", "d"];
  for (let seed = 0; seed < 20; seed++) {
    const answers = wordChoices("ada", pool, seed);
    assert.equal(answers[seed % 4], "ada");
    assert.equal(new Set(answers.map(x => x.trim().replace(/\s+/g, " ").toLowerCase())).size, 4);
  }
  assert.notDeepEqual(wordChoices("ada", pool, 0), wordChoices("ada", pool, 4));
});

test("both quiz variants have 10 usable questions per topic", () => {
  const topics = JSON.parse(readFileSync(new URL("../src/lib/lessons.json", import.meta.url)));
  for (const topic of topics) {
    for (const offset of [0, 7]) {
      for (let i = 0; i < 10; i++) {
        const q = topic.questions[i < 3 ? i : i + offset];
        assert.ok(q.prompt && q.hint && q.why);
        assert.equal(q.options.filter(x => x.trim().toLowerCase() === q.key.trim().toLowerCase()).length, 1);
      }
    }
  }
});
