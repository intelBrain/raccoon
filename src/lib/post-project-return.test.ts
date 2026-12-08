import assert from "node:assert/strict";
import test from "node:test";
import { postProjectReturn } from "./post-project-return.ts";

test("post project return keeps the composer and a safe rehire query", () => {
  assert.equal(postProjectReturn("/projects/new"), "/projects/new");
  assert.equal(postProjectReturn("/projects/new?rehire=seeker_1&from=logo-refresh"), "/projects/new?rehire=seeker_1&from=logo-refresh");
});

test("post project return drops other pages and external targets", () => {
  assert.equal(postProjectReturn("/employer"), null);
  assert.equal(postProjectReturn("//example.com/projects/new"), null);
  assert.equal(postProjectReturn("https://example.com/projects/new"), null);
  assert.equal(postProjectReturn("/projects/new?rehire=../admin&from=ok-slug"), "/projects/new?from=ok-slug");
});
