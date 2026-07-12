/**
 * Minimal OpenAI Chat Completions types — only what this proxy reads/writes.
 * Kept loose (content as string) since SillyTavern sends plain text messages.
 */

export type ChatRole = "system" | "user" | "assistant" | "tool";

export interface ChatMessage {
  role: ChatRole;
  content: string;
  name?: string;
}

/** Inbound request from SillyTavern to POST /v1/chat/completions. */
export interface ChatCompletionRequest {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  /** Requests an OpenAI-compatible SSE response. */
  stream?: boolean;
  [key: string]: unknown;
}

/** Non-streaming chat completion response we return to SillyTavern. */
export interface ChatCompletionResponse {
  id: string;
  object: "chat.completion";
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: ChatMessage;
    finish_reason: "stop" | "length";
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

/** OpenAI-style error envelope, so SillyTavern renders errors natively. */
export interface OpenAiError {
  error: {
    message: string;
    type: string;
    code?: string;
  };
}
