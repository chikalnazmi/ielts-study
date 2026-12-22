import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { grammarPractice, chunkOrder, grammarStatus } from "../src/lib/grammarPractice.ts";
import { nextReview } from "../src/lib/vocabReview.ts";

test("each seeded A1 topic has two usable arrangements and distinct error choices", () => {
  const ids = [1,2].flatMap(n => {
    const src = readFileSync(new URL("../../backend/cmd/seed/a1_part"+n+".go", import.meta.url),"utf8");
    return [...src.matchAll(/\bSlug:\s+"([^"]+)",\s+Title:/g)].map(m => m[1]);
  });
  assert.deepEqual(Object.keys(grammarPractice).sort(), ids.sort());
  for (const id of ids) {
    const pack = grammarPractice[id];
    assert.equal(pack.examples.length,2);
    for (const e of pack.examples) {
      assert.ok(e.parts[e.target] && e.clue && e.explanation);
      assert.ok(!e.parts.includes(e.wrong));
      const ordered = e.parts.map((_,i)=>i);
      const scrambled = chunkOrder(e.parts.length);
      assert.notDeepEqual(scrambled,ordered);
      assert.deepEqual([...scrambled].sort(),ordered);
      const choices = e.parts.map((s,i)=>i===e.target?e.wrong:s);
      assert.equal(new Set(choices).size,choices.length);
    }
  }
});

test("three scheduled clean sessions mark mastery and mistakes bring review forward", () => {
  let r = nextReview(undefined,true,"2026-12-22",1);
  r = nextReview(r,true,"2026-12-22",2);
  assert.equal(r.level,1);
  r = nextReview(r,true,r.date,3);
  assert.equal(grammarStatus(r.level),"Sedang dipelajari");
  r = nextReview(r,true,r.date,4);
  assert.equal(grammarStatus(r.level),"Dikuasai");
  r = nextReview(r,false,"2026-12-27",5);
  assert.equal(grammarStatus(r.level),"Perlu diulang");
  assert.equal(r.date,"2026-12-27");
});
