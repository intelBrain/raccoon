import assert from "node:assert/strict";
import test from "node:test";
import { answerQuestion, DIRECT_CONNECT_PAYMENT_ANSWER } from "./help-answers.ts";
import {
  GUIDE_ANSWER_MAX,
  GUIDE_PAIR_LIMIT,
  GUIDE_QUESTION_MAX,
  containsRetiredPayNumber,
  inspectGuidePairs,
  matchGuidePair,
  readGuidePairs,
} from "./guide-match.ts";

const retiredPhone = ["0745", "225", "845"].join("");
const retiredPhoneSpaced = ["0745", "225", "845"].join(" ");

test("guide questions reject blanks, HTML, and oversized text", () => {
  assert.deepEqual(inspectGuidePairs([]), { pairs: [] });
  assert.equal("error" in inspectGuidePairs([{ question: "  ", answer: "An answer." }]), true);
  assert.equal("error" in inspectGuidePairs([{ question: "Where is London?", answer: "   " }]), true);
  assert.equal("error" in inspectGuidePairs([{ question: "<b>Hi</b>", answer: "Hello there today." }]), true);
  assert.equal("error" in inspectGuidePairs([{ question: "x".repeat(GUIDE_QUESTION_MAX + 1), answer: "Short answer." }]), true);
  assert.equal("error" in inspectGuidePairs([{ question: "A real question?", answer: "y".repeat(GUIDE_ANSWER_MAX + 1) }]), true);
  assert.equal("error" in inspectGuidePairs(Array.from({ length: GUIDE_PAIR_LIMIT + 1 }, () => ({ question: "Where is the office?", answer: "London." }))), true);
  const saved = inspectGuidePairs([{ question: "  Where is the office? ", answer: "International House, London." }]);
  assert.deepEqual(saved, { pairs: [{ question: "Where is the office?", answer: "International House, London." }] });
});

test("a payment guide answer cannot carry the retired phone number", () => {
  assert.equal(containsRetiredPayNumber(`Send ${retiredPhone}`), true);
  assert.equal(containsRetiredPayNumber(`Send ${retiredPhoneSpaced}`), true);
  const rejected = inspectGuidePairs([{ question: "How do I pay?", answer: `Send ${retiredPhoneSpaced} now.` }]);
  assert.equal("error" in rejected, true);
  if ("error" in rejected) assert.doesNotMatch(rejected.error, /0745/);
  const allowed = inspectGuidePairs([{ question: "How do I pay with a card?", answer: "Pay the Direct Connect fee from the pricing page." }]);
  assert.ok("pairs" in allowed);
  assert.equal("error" in inspectGuidePairs([{ question: "How do I pay?", answer: "Use Paystack from the pricing page." }]), true);
});

test("stored guide pairs are checked before the built-in answers", () => {
  const pairs = [
    { question: "Where is the London office?", answer: "International House, 50 Essex Street." },
    { question: "How do I pay?", answer: "Pay the Direct Connect fee. The connection opens after that payment is confirmed." },
  ];
  assert.equal(matchGuidePair("where is the london office?", pairs)?.answer, pairs[0].answer);
  assert.equal(matchGuidePair("please, where is the London office today?", pairs)?.answer, pairs[0].answer);
  assert.equal(answerQuestion("Where is the London office?", pairs).text, pairs[0].answer);
  assert.equal(answerQuestion("How do I pay?", pairs).text, pairs[1].answer);
  assert.equal(answerQuestion("How do I pay?", [{ question: "How do I pay?", answer: `Send ${retiredPhone}` }]).text, DIRECT_CONNECT_PAYMENT_ANSWER);
  assert.equal(answerQuestion("How do I pay?", [{ question: "How do I pay?", answer: "Use Paystack." }]).text, DIRECT_CONNECT_PAYMENT_ANSWER);
  assert.equal(readGuidePairs(JSON.stringify([{ question: "How do I pay?", answer: `Send ${retiredPhone}` }, pairs[0]])).length, 1);
});
