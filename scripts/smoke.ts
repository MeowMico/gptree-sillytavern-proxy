/**
 * End-to-end smoke test against a running proxy and the real GPTree account.
 *
 * Start the proxy first, then run:
 *   npm run smoke
 */
import { loadConfig } from "../src/config.js";

async function main() {
  const config = loadConfig();
  const base = process.env.SMOKE_URL ?? "http://localhost:" + config.port;
  const key = process.env.SMOKE_KEY ?? config.proxyApiKey;

  console.log("\nSmoke test against " + base + "\n");

  const health = await fetch(base + "/health");
  console.log("[health]", health.status, await health.json());

  const models = await fetch(base + "/v1/models", {
    headers: { Authorization: "Bearer " + key },
  });
  console.log("[models]", models.status, await models.json());

  const chat = await fetch(base + "/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + key,
    },
    body: JSON.stringify({
      model: config.gptreeModelId,
      messages: [
        { role: "system", content: "You are a concise assistant." },
        { role: "user", content: "Say exactly: pong" },
      ],
    }),
  });
  const chatJson = (await chat.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    error?: { message?: string };
  };
  console.log("[chat]", chat.status, JSON.stringify(chatJson, null, 2));

  const content = chatJson.choices?.[0]?.message?.content;
  console.log(content ? "\nEnd-to-end OK" : "\nNo content in response");
  process.exit(content ? 0 : 1);
}

void main();
