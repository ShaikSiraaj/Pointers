import assert from "node:assert/strict";
import test from "node:test";
import { invokeLLM, providerError } from "../src/lib/llm.server.js";

test("unauthorized provider errors explain which configuration to verify", () => {
  const error = providerError({ status: 401 }, { error: { message: "Invalid API Key" } });
  assert.equal(error.status, 401);
  assert.match(error.message, /LLM_API_KEY/);
  assert.match(error.message, /LLM_PROVIDER and LLM_BASE_URL/);
  assert.doesNotMatch(error.message, /Invalid API Key/);
});

test("forbidden provider errors point to key permissions and model access", () => {
  const error = providerError({ status: 403 }, { error: { message: "Forbidden" } });
  assert.equal(error.status, 403);
  assert.match(error.message, /permissions and model access/);
});

test("OpenAI-compatible requests normalize the base URL and use the configured model", async () => {
  const originalEnvironment = {
    LLM_PROVIDER: process.env.LLM_PROVIDER,
    LLM_API_KEY: process.env.LLM_API_KEY,
    LLM_BASE_URL: process.env.LLM_BASE_URL,
    LLM_MODEL: process.env.LLM_MODEL,
  };
  const originalFetch = globalThis.fetch;
  let requestUrl;
  let requestOptions;

  try {
    process.env.LLM_PROVIDER = "openai";
    process.env.LLM_API_KEY = "test-gemini-key";
    process.env.LLM_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai/";
    process.env.LLM_MODEL = "gemini-helium";
    globalThis.fetch = async (url, options) => {
      requestUrl = url;
      requestOptions = options;
      return new Response(JSON.stringify({ choices: [{ message: { content: "{\"ok\":true}" } }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    const result = await invokeLLM({
      prompt: "Return an object.",
      response_json_schema: { type: "object" },
    });

    assert.deepEqual(result, { ok: true });
    assert.equal(requestUrl, "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions");
    assert.equal(requestOptions.headers.Authorization, "Bearer test-gemini-key");
    assert.equal(JSON.parse(requestOptions.body).model, "gemini-helium");
  } finally {
    globalThis.fetch = originalFetch;
    for (const [name, value] of Object.entries(originalEnvironment)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});
