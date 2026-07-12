import type { GptreeProviderProfileId } from "./models.js";

export interface GptreeCreateConversationRequest {
  project_id: number | null;
  title: string;
  system_prompt: string;
  settings: {
    temperature: number;
  };
}

export interface GptreeConversation {
  id: number | string;
  slug?: string;
  project_id?: number | null;
}

export interface GptreeCreateConversationResponse {
  conversation?: GptreeConversation;
}

export interface GptreeGenerateRequest {
  conversation_id: number | string;
  parent_id: number | string | null;
  content: string;
  attachments: unknown[];
  provider_profile_id: GptreeProviderProfileId;
  persona_id: number | null;
  stream: true;
  is_image_request: false;
  use_web_context: boolean;
  is_regenerate: false;
}

export interface GptreeSseEvent {
  type?: string;
  content?: unknown;
  error?: unknown;
  error_code?: unknown;
  message_id?: unknown;
  model?: unknown;
  provider_profile_id?: unknown;
  finish_reason?: unknown;
  token_in?: unknown;
  token_out?: unknown;
  [key: string]: unknown;
}

export interface GptreeGenerateResult {
  text: string;
  model: string;
  conversationId: number | string;
  messageId?: number | string;
  finishReason: "stop" | "length";
  promptTokens: number;
  completionTokens: number;
}

export class GptreeError extends Error {
  constructor(
    message: string,
    public readonly kind:
      | "timeout"
      | "network"
      | "auth"
      | "quota"
      | "rate_limit"
      | "not_found"
      | "upstream"
      | "bad_output",
    public readonly status: number = 502,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = "GptreeError";
  }
}
