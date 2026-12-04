export function recaptchaAccepted(result: { success?: boolean }) {
  return result.success === true;
}

export function recaptchaConfigured(siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY, secret = process.env.RECAPTCHA_SECRET_KEY) {
  return Boolean(siteKey && secret);
}

export async function verifyRecaptcha(token: string, secret: string, remoteIp?: string) {
  if (!token || token.length > 4000) return false;
  const body = new URLSearchParams({ secret, response: token });
  if (remoteIp) body.set("remoteip", remoteIp);
  const response = await fetch("https://www.google.com/recaptcha/api/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) return false;
  return recaptchaAccepted(await response.json() as { success?: boolean });
}
