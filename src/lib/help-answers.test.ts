import assert from "node:assert/strict";
import test from "node:test";
import { PAYSTACK_PAYMENT_ANSWER, answerQuestion } from "./help-answers.ts";

test("verification help does not tell seekers to upload an ID", () => {
  const answer = answerQuestion("How do I get the green badge?");
  assert.match(answer.text, /sample project/i);
  assert.match(answer.text, /CV/);
  assert.match(answer.text, /three skill points/);
  assert.match(answer.text, /Direct Connect/);
  assert.doesNotMatch(answer.text, /upload an identity|upload an ID|identity document and/i);
});

test("how do I pay returns the brief Paystack answer and never a phone number", () => {
  const sentences = PAYSTACK_PAYMENT_ANSWER.split(/(?<=[.?!])\s+/).filter(Boolean);
  assert.ok(sentences.length <= 2);
  assert.ok(PAYSTACK_PAYMENT_ANSWER.length <= 220);
  for (const question of ["How do I pay?", "how do i pay", "How do I pay with M-Pesa?", "Can I send money to a phone number?"]) {
    const answer = answerQuestion(question);
    assert.equal(answer.text, PAYSTACK_PAYMENT_ANSWER);
    assert.match(answer.text, /Paystack \(card\)/);
    assert.doesNotMatch(answer.text, /0745|send money to|pin/i);
    assert.equal(answer.links[0]?.href, "/pricing");
  }
});
