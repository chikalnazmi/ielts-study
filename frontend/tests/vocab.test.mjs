import test from "node:test";
import assert from "node:assert/strict";
import { mastery, nextReview, reviewOrder } from "../src/lib/vocabReview.ts";

test("a word progresses only on due days, including month and year boundaries", () => {
  let r;
  let today = "2026-12-31";
  assert.equal(mastery(r), "Baru");
  for (const date of ["2027-01-01","2027-01-04","2027-01-11","2027-01-25","2027-02-24","2027-03-26"]) {
    r = nextReview(r, true, today, 1);
    assert.equal(r.date, date);
    assert.deepEqual(nextReview(r,true,today,2),r);
    today = date;
  }
  assert.equal(mastery(r),"Dikuasai");
  assert.equal(r.level,5);
});

test("forgotten words return before other scheduled and new words", () => {
  const today = "2028-02-28";
  const old = {date:"2028-02-25",level:4,changed:1};
  const forgotten = nextReview(old,false,today,2);
  assert.equal(mastery(forgotten), "Sedang dipelajari");
  assert.equal(forgotten.date,today);
  assert.ok(reviewOrder(forgotten,old)<0);
  assert.ok(reviewOrder(old,undefined)<0);
  assert.equal(nextReview(forgotten,true,today,3).date,"2028-02-29");
});
