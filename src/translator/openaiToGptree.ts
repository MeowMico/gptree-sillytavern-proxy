import type {
  ChatCompletionRequest,
  ChatMessage,
  ChatRole,
} from "./types.js";

export interface GptreePrompt {
  systemPrompt: string;
  content: string;
}

const DEFAULT_SYSTEM_PROMPT =
  "Follow the supplied conversation faithfully and respond only as the assistant.";

export function toGptreePrompt(req: ChatCompletionRequest): GptreePrompt {
  if (!Array.isArray(req.messages) || req.messages.length === 0) {
    throw new Error("Request must include a non-empty 'messages' array.");
  }

  const systemParts: string[] = [];
  const blocks: string[] = [];

  for (const message of req.messages) {
    const content = stringifyContent(message.content);
    if (!content) continue;

    if (message.role === "system") {
      systemParts.push(content);
      continue;
    }

    const role = normalizeRole(message.role);
    const name = message.name?.trim();
    const namePrefix = name ? "[" + name + "]\n" : "";
    blocks.push(
      "<|im_start|>" +
        role +
        "\n" +
        namePrefix +
        content +
        "<|im_end|>",
    );
  }

  if (blocks.length === 0) {
    blocks.push(
      "<|im_start|>user\nContinue according to the system instructions.<|im_end|>",
    );
  }
  blocks.push("<|im_start|>assistant\n");

  return {
    systemPrompt:
      systemParts.length > 0
        ? systemParts.join("\n\n")
        : DEFAULT_SYSTEM_PROMPT,
    content: blocks.join("\n"),
  };
}

function normalizeRole(role: ChatRole): "user" | "assistant" {
  return role === "assistant" ? "assistant" : "user";
}

function stringifyContent(content: unknown): string {
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) =>
        typeof part === "string"
          ? part
          : part && typeof part === "object" && "text" in part
            ? String((part as { text: unknown }).text)
            : "",
      )
      .join("")
      .trim();
  }
  return content == null ? "" : String(content).trim();
}

type _ChatMessage = ChatMessage;
