// Server-only LLM helper. Configure in .env:
//   LLM_PROVIDER=anthropic (default) | openai        LLM_MODEL=...      LLM_API_KEY=...
//   LLM_BASE_URL=...  (optional, any OpenAI-compatible server when LLM_PROVIDER=openai)
import { getRetryDelayMs } from "./retry-after.js";

function parseJson(text) {
  const cleaned = String(text).replace(/```json|```/g, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
    throw new Error("The AI response was not valid JSON.");
  }
}

export function providerError(response, body) {
  const message = response.status === 401
    ? "The AI provider rejected LLM_API_KEY (HTTP 401). Verify that the key is valid for the provider configured by LLM_PROVIDER and LLM_BASE_URL."
    : response.status === 403
    ? "The AI provider denied this request (HTTP 403). Check the API key permissions and model access."
    : body?.error?.message || "LLM request failed";
  const error = Object.assign(
    new Error(message),
    { status: response.status }
  );
  if (response.status === 429) {
    error.retryAfterMs = getRetryDelayMs(response.headers.get("retry-after"));
  }
  return error;
}

export async function invokeLLM({ prompt, response_json_schema }) {
  const provider = (process.env.LLM_PROVIDER || "anthropic").toLowerCase();
  const key = process.env.LLM_API_KEY || process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY;
  if (!key) throw Object.assign(new Error("AI is not configured: set LLM_API_KEY in your .env file."), { status: 500 });
  const full = response_json_schema
    ? `${prompt}\n\nRespond with ONLY valid JSON (no markdown, no commentary) that matches this JSON schema:\n${JSON.stringify(response_json_schema)}`
    : prompt;

  let text;
  if (provider === "openai") {
    const baseURL = (process.env.LLM_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
    const res = await fetch(`${baseURL}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: process.env.LLM_MODEL || "gpt-4o-mini",
        messages: [{ role: "user", content: full }],
        ...(response_json_schema ? { response_format: { type: "json_object" } } : {}),
      }),
    });
    const body = await res.json();
    if (!res.ok) throw providerError(res, body);
    text = body.choices?.[0]?.message?.content ?? "";
  } else {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: process.env.LLM_MODEL || "claude-sonnet-5-5",
        max_tokens: 4096,
        messages: [{ role: "user", content: full }],
      }),
    });
    const body = await res.json();
    if (!res.ok) throw providerError(res, body);
    text = (body.content || []).map((b) => b.text || "").join("");
  }
  return response_json_schema ? parseJson(text) : text;
}
