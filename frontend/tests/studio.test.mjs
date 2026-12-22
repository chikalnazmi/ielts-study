import { test } from "node:test";
import assert from "node:assert/strict";
import { entries, wordCount, usesWord, clockText } from "../src/lib/studio.ts";

test("mixed daily logs split by activity without dropping multiline writing", () => {
  const list = entries("Catatan lama\n[Speaking • Part 2] Describe a book.\nFokus latihan: Grammar\n[Film] I enjoyed the film.\nMy friend did too.\n[Grammar] A1\n[Jurnal] New words");
  assert.deepEqual(list.map(x => x.kind), ["other","speaking","journal","other","journal"]);
  assert.equal(list[1].body, "Describe a book.\nFokus latihan: Grammar");
  assert.equal(list[2].body, "I enjoyed the film.\nMy friend did too.");
  assert.deepEqual(entries(" "),[]);
});

test("word counter and personal vocabulary handle punctuation and phrases", () => {
  assert.equal(wordCount("I’m a part-time student! ..."),4);
  assert.equal(wordCount("— ..."),0);
  assert.equal(usesWord("I turned it down.","turn"),false);
  assert.equal(usesWord("She gave UP, eventually.","gave up"),true);
  assert.equal(usesWord("A pineapple.","apple"),false);
  assert.equal(clockText(65),"01:05");
});
