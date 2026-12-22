import { test } from "node:test";
import assert from "node:assert/strict";
import { errorCard, recurringPatterns, reviewLabel } from "../src/lib/errorPractice.ts";
test("Estudyme options support labels and answer lines without exposing the key", () => {
  for (const correct of ["B","(B)","B. goes","goes"]) {
    assert.deepEqual(errorCard("She ___. (A) go (B) goes ✅ (C) going\nKunci jawaban: B",correct,"go"),
      {prompt:"She ___.",options:["go","goes","going"],key:"goes"});
  }
  assert.equal(errorCard("Where?\nA. here\nB. there","there","here").prompt,"Where?");
});
test("free recall and repeated patterns", () => {
  assert.deepEqual(errorCard("Why?","yes"," YES ").options,["yes"]);
  assert.deepEqual(recurringPatterns([{target_pattern:"Simple present"},{target_pattern:"simple  Present"},{category:"Verb"}]),[{name:"Simple present",count:2}]);
  assert.equal(reviewLabel("",0),"Baru");
  assert.equal(reviewLabel("2027-01-01",3),"Dikuasai");
});
