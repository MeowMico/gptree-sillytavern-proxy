import assert from "node:assert/strict";
import type { Config } from "../src/config.js";

process.env.LOG_PRETTY = "false";
process.env.LOG_LEVEL = "silent";

const { GptreeClient } = await import("../src/gptree/client.js");
const { buildServer } = await import("../src/server.js");
const { toGptreePrompt } = await import(
  "../src/translator/openaiToGptree.js"
);

const calls: Array<{
  url: string;
  method: string;
  headers: Headers;
  body?: Record<string, unknown>;
}> = [];
let generateBody: Record<string, unknown> | undefined;

const fakeFetch = async (
  input: string | URL,
  init: RequestInit = {},
): Promise<Response> => {
  const url = String(input);
  const method = init.method ?? "GET";
  const headers = new Headers(init.headers);
  const body =
    typeof init.body === "string"
      ? (JSON.parse(init.body) as Record<string, unknown>)
      : undefined;
  calls.push({ url, method, headers, body });

  if (url.endsWith("/api/providers") && method === "GET") {
    return jsonResponse({
      profiles: [
        {
          id: 4,
          model: "gemini-2.5-flash",
          provider: "google-ai",
          display_name: "Gemini 2.5 Flash",
        },
        {
          id: "system###8###claude-sonnet-4",
          model: "claude-sonnet-4",
          provider: "anthropic",
          display_name: "Claude Sonnet 4",
        },
        { id: 9, model: "shared-model", provider: "provider-a" },
        { id: 10, model: "shared-model", provider: "provider-b" },
      ],
    });
  }

  if (url.endsWith("/api/conversations") && method === "POST") {
    assert.equal(body?.system_prompt, "System rules");
    return jsonResponse({ conversation: { id: 123, slug: "test" } });
  }

  if (url.endsWith("/api/conversations/123") && method === "PUT") {
    return jsonResponse({ conversation: { id: 123 } });
  }

  if (url.endsWith("/api/messages/generate") && method === "POST") {
    generateBody = body;
    const payload =
      'data: {"type":"user_message","user_message":{"id":1}}\n\n' +
      'event: message\n' +
      'data: {"type":"content","content":"po","message_id":2}\n\n' +
      'data: {"type":"content","content":"ng","message_id":2}\n\n' +
      'data: {"type":"done","content":"pong","message_id":2,' +
      '"model":"gemini-2.5-flash","provider_profile_id":4,' +
      '"finish_reason":"stop","token_in":10,"token_out":2}\n\n';
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(payload.slice(0, 43)));
        controller.enqueue(encoder.encode(payload.slice(43, 121)));
        controller.enqueue(encoder.encode(payload.slice(121)));
        controller.close();
      },
    });
    return new Response(stream, {
      status: 200,
      headers: { "Content-Type": "text/event-stream" },
    });
  }

  if (url.endsWith("/api/conversations/123") && method === "DELETE") {
    return new Response(null, { status: 204 });
  }

  return jsonResponse({ message: "not found" }, 404);
};

const config: Config = {
  gptreeAuthToken: "secret-token",
  gptreeCookie: undefined,
  gptreeCsrfToken: undefined,
  gptreeBaseUrl: "https://gp-tree.com",
  gptreeProviderProfileId: 4,
  gptreeModelId: "gemini-2.5-flash",
  gptreeModelCacheTtlMs: 600_000,
  gptreePersonaId: undefined,
  gptreeProjectId: undefined,
  gptreeConversationTitle: "SillyTavern Proxy Test",
  gptreeUseWebContext: false,
  gptreeTemporaryConversation: true,
  gptreeDisableMemory: true,
  gptreeDeleteConversation: true,
  proxyApiKey: "proxy-secret",
  proxyRequireAuth: true,
  port: 3000,
  host: "127.0.0.1",
  logLevel: "info",
  logPretty: false,
};

const translated = toGptreePrompt({
  model: config.gptreeModelId,
  messages: [
    { role: "system", content: "System rules" },
    { role: "user", content: "ping" },
  ],
});
assert.equal(translated.systemPrompt, "System rules");
assert.match(translated.content, /<\|im_start\|>user/);
assert.match(translated.content, /<\|im_start\|>assistant/);

const client = new GptreeClient(config, fakeFetch);
const result = await client.execute({
  ...translated,
  temperature: 0.9,
});

assert.equal(result.text, "pong");
assert.equal(result.model, "gemini-2.5-flash");
assert.equal(result.promptTokens, 10);
assert.equal(result.completionTokens, 2);
assert.equal(generateBody?.conversation_id, 123);
assert.equal(generateBody?.provider_profile_id, 4);
assert.equal(generateBody?.stream, true);
assert.equal(generateBody?.is_image_request, false);
assert.equal(
  calls.find((call) => call.url.endsWith("/api/messages/generate"))?.headers.get(
    "authorization",
  ),
  "Bearer secret-token",
);
assert.equal(
  calls.filter(
    (call) =>
      call.url.endsWith("/api/conversations/123") && call.method === "PUT",
  ).length,
  2,
);
assert.ok(
  calls.some(
    (call) =>
      call.url.endsWith("/api/conversations/123") &&
      call.method === "DELETE",
  ),
);

const app = await buildServer(config, client);
try {
  const unauthorized = await app.inject({
    method: "GET",
    url: "/v1/models",
  });
  assert.equal(unauthorized.statusCode, 401);

  const models = await app.inject({
    method: "GET",
    url: "/v1/models",
    headers: { authorization: "Bearer proxy-secret" },
  });
  assert.equal(models.statusCode, 200);
  const modelIds = models
    .json()
    .data.map((model: { id: string }) => model.id);
  assert.deepEqual(modelIds, [
    "claude-sonnet-4",
    "gemini-2.5-flash",
    "provider-a/shared-model",
    "provider-b/shared-model",
  ]);

  const cachedModels = await app.inject({
    method: "GET",
    url: "/v1/models",
    headers: { authorization: "Bearer proxy-secret" },
  });
  assert.equal(cachedModels.statusCode, 200);
  assert.equal(
    calls.filter((call) => call.url.endsWith("/api/providers")).length,
    1,
  );

  const streamingCompletion = await app.inject({
    method: "POST",
    url: "/v1/chat/completions",
    headers: {
      authorization: "Bearer proxy-secret",
      "content-type": "application/json",
    },
    payload: {
      model: "claude-sonnet-4",
      stream: true,
      messages: [
        { role: "system", content: "System rules" },
        { role: "user", content: "ping" },
      ],
    },
  });
  assert.equal(streamingCompletion.statusCode, 200);
  assert.match(
    String(streamingCompletion.headers["content-type"] ?? ""),
    /^text\/event-stream/,
  );
  assert.match(streamingCompletion.body, /"object":"chat\.completion\.chunk"/);
  assert.match(streamingCompletion.body, /"content":"pong"/);
  assert.match(streamingCompletion.body, /data: \[DONE\]/);
  assert.equal(
    generateBody?.provider_profile_id,
    "system###8###claude-sonnet-4",
  );

  const completion = await app.inject({
    method: "POST",
    url: "/v1/chat/completions",
    headers: {
      authorization: "Bearer proxy-secret",
      "content-type": "application/json",
    },
    payload: {
      model: "gemini-2.5-flash",
      stream: false,
      messages: [
        { role: "system", content: "System rules" },
        { role: "user", content: "ping" },
      ],
    },
  });
  assert.equal(completion.statusCode, 200);
  assert.equal(completion.json().object, "chat.completion");
  assert.equal(completion.json().choices[0].message.content, "pong");
  assert.equal(generateBody?.provider_profile_id, 4);
} finally {
  await app.close();
}

const retryCreateBodies: Array<Record<string, unknown>> = [];
let retryGenerateBody: Record<string, unknown> | undefined;
const retryFetch = async (
  input: string | URL,
  init: RequestInit = {},
): Promise<Response> => {
  const url = String(input);
  const method = init.method ?? "GET";
  const body =
    typeof init.body === "string"
      ? (JSON.parse(init.body) as Record<string, unknown>)
      : undefined;

  if (url.endsWith("/api/conversations") && method === "POST") {
    assert.ok(body);
    retryCreateBodies.push(body);
    if (retryCreateBodies.length === 1) {
      return jsonResponse(
        { message: "Something went wrong. Please try again." },
        500,
      );
    }
    return jsonResponse({ conversation: { id: "retry-conversation" } });
  }

  if (
    url.endsWith("/api/conversations/retry-conversation") &&
    method === "PUT"
  ) {
    return jsonResponse({ conversation: { id: "retry-conversation" } });
  }

  if (url.endsWith("/api/messages/generate") && method === "POST") {
    retryGenerateBody = body;
    return jsonResponse({
      message: {
        id: "retry-message",
        content: "retry pong",
        model: "gemini-2.5-flash",
      },
    });
  }

  if (
    url.endsWith("/api/conversations/retry-conversation") &&
    method === "DELETE"
  ) {
    return new Response(null, { status: 204 });
  }

  return jsonResponse({ message: "not found" }, 404);
};

const originalSystemPrompt =
  "SILLYTAVERN-SYSTEM-CONTENT\n" + "long prompt content ".repeat(2_000);
const retryClient = new GptreeClient(config, retryFetch);
const retryResult = await retryClient.execute({
  systemPrompt: originalSystemPrompt,
  content: "<|im_start|>user\nhello<|im_end|>\n<|im_start|>assistant\n",
  providerProfileId: 4,
  modelId: "gemini-2.5-flash",
});

assert.equal(retryResult.text, "retry pong");
assert.equal(retryCreateBodies.length, 2);
assert.equal(retryCreateBodies[0]?.system_prompt, originalSystemPrompt);
assert.notEqual(retryCreateBodies[1]?.system_prompt, originalSystemPrompt);
assert.ok(
  String(retryCreateBodies[1]?.system_prompt).length <
    originalSystemPrompt.length,
);
assert.match(String(retryGenerateBody?.content), /<\|im_start\|>system/);
assert.match(
  String(retryGenerateBody?.content),
  /SILLYTAVERN-SYSTEM-CONTENT/,
);
assert.match(String(retryGenerateBody?.content), /<\|im_start\|>user/);

let shortCreateAttempts = 0;
const shortFailureFetch = async (
  input: string | URL,
  init: RequestInit = {},
): Promise<Response> => {
  if (
    String(input).endsWith("/api/conversations") &&
    (init.method ?? "GET") === "POST"
  ) {
    shortCreateAttempts += 1;
    return jsonResponse(
      { message: "Something went wrong. Please try again." },
      500,
    );
  }
  return jsonResponse({ message: "not found" }, 404);
};

await assert.rejects(
  () =>
    new GptreeClient(config, shortFailureFetch).execute({
      systemPrompt: "short system prompt",
      content: "<|im_start|>user\nhello<|im_end|>",
    }),
  /GPTree returned HTTP 500 during create conversation/,
);
assert.equal(shortCreateAttempts, 1);

console.log("Self-test passed");

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
