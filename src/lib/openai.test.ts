import assert from "node:assert/strict";
import test from "node:test";
import { aiProviderConfigured, openAiCompletionsUrl } from "./openai.ts";

test("AI requests stay on an HTTPS completions endpoint", () => {
  assert.equal(openAiCompletionsUrl(), "https://api.openai.com/v1/chat/completions");
  assert.equal(openAiCompletionsUrl("https://example.test/v1"), "https://example.test/v1/chat/completions");
  assert.throws(() => openAiCompletionsUrl("http://example.test/v1"), /HTTPS/);
  assert.throws(() => openAiCompletionsUrl("https://user:pass@example.test/v1"), /credentials/);
  assert.equal(aiProviderConfigured(""), false);
  assert.equal(aiProviderConfigured("short-key"), false);
  assert.equal(aiProviderConfigured("sk-test-key-with-enough-length"), true);
});
