import assert from "node:assert/strict";
import test from "node:test";
import { recaptchaAccepted, recaptchaConfigured } from "./recaptcha.ts";

test("reCAPTCHA accepts only an explicit provider success", () => {
  assert.equal(recaptchaAccepted({ success: true }), true);
  assert.equal(recaptchaAccepted({ success: false }), false);
  assert.equal(recaptchaAccepted({}), false);
  assert.equal(recaptchaConfigured("", ""), false);
  assert.equal(recaptchaConfigured("site", ""), false);
  assert.equal(recaptchaConfigured("site", "secret"), true);
});
