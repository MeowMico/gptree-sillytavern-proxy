import { randomUUID } from "node:crypto";
import type {
  ChatCompletionRequest,
  ChatCompletionResponse,
} from "./types.js";

export interface CompletionMetadata {
  promptTokens?: number;
  completionTokens?: number;
  finishReason?: "stop" | "length";
}

export function toOpenAiCompletion(
  text: string,
  req: ChatCompletionRequest,
  now: number = Date.now(),
  metadata: CompletionMetadata = {},
): ChatCompletionResponse {
  const promptTokens = metadata.promptTokens ?? 0;
  const completionTokens = metadata.completionTokens ?? 0;

  return {
    id: "chatcmpl-" + randomUUID(),
    object: "chat.completion",
    created: Math.floor(now / 1000),
    model: req.model || "gptree-proxy",
    choices: [
      {
        index: 0,
        message: { role: "assistant", content: text },
        finish_reason: metadata.finishReason ?? "stop",
      },
    ],
    usage: {
      prompt_tokens: promptTokens,
      completion_tokens: completionTokens,
      total_tokens: promptTokens + completionTokens,
    },
  };
}

export function toOpenAiSse(completion: ChatCompletionResponse): string {
  const choice = completion.choices[0];
  const base = {
    id: completion.id,
    object: "chat.completion.chunk",
    created: completion.created,
    model: completion.model,
  };
  const events = [
    {
      ...base,
      choices: [
        { index: 0, delta: { role: "assistant" }, finish_reason: null },
      ],
    },
    {
      ...base,
      choices: [
        {
          index: 0,
          delta: { content: choice?.message.content ?? "" },
          finish_reason: null,
        },
      ],
    },
    {
      ...base,
      choices: [
        {
          index: 0,
          delta: {},
          finish_reason: choice?.finish_reason ?? "stop",
        },
      ],
    },
  ];

  return (
    events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("") +
    "data: [DONE]\n\n"
  );
}
