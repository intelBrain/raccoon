export function openAiCompletionsUrl(configured = process.env.OPENAI_BASE_URL) {
  const base = configured?.trim() || "https://api.openai.com/v1";
  const url = new URL(base.endsWith("/") ? base : `${base}/`);
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new Error("The AI endpoint must be an HTTPS URL without credentials.");
  }
  return new URL("chat/completions", url).toString();
}

export function aiProviderConfigured(apiKey = process.env.OPENAI_API_KEY) {
  return (apiKey ?? "").trim().length >= 20;
}

export async function completeChat(input: { system: string; user: string; maxTokens: number; timeoutMs?: number }) {
  const apiKey = process.env.OPENAI_API_KEY?.trim() ?? "";
  if (!aiProviderConfigured(apiKey)) throw new Error("AI provider is not configured.");
  const response = await fetch(openAiCompletionsUrl(), {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
      temperature: 0.2,
      max_tokens: input.maxTokens,
      messages: [
        { role: "system", content: input.system },
        { role: "user", content: input.user },
      ],
    }),
    signal: AbortSignal.timeout(input.timeoutMs ?? 20_000),
  });
  if (!response.ok) throw new Error(`AI provider request failed (${response.status}).`);
  const result = await response.json() as { choices?: Array<{ message?: { content?: string | null } }> };
  const text = result.choices?.[0]?.message?.content?.trim() ?? "";
  if (!text) throw new Error("AI provider returned an empty response.");
  return text;
}
