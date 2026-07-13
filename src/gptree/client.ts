import type { Config } from "../config.js";
import { getLogger } from "../logger.js";
import {
  fallbackGptreeModel,
  findGptreeModel,
  parseGptreeModels,
  type GptreeModel,
  type GptreeProviderProfileId,
} from "./models.js";
import { parseSseStream } from "./sse.js";
import {
  GptreeError,
  type GptreeCreateConversationRequest,
  type GptreeCreateConversationResponse,
  type GptreeGenerateRequest,
  type GptreeGenerateResult,
  type GptreeSseEvent,
} from "./types.js";

type FetchLike = (
  input: string | URL,
  init?: RequestInit,
) => Promise<Response>;

export interface GptreeGenerateInput {
  systemPrompt: string;
  content: string;
  temperature?: number;
  providerProfileId?: GptreeProviderProfileId;
  modelId?: string;
  onContent?: (chunk: string) => void | Promise<void>;
}

const COMPACT_CONVERSATION_SYSTEM_PROMPT =
  "Follow the system instructions embedded in the supplied conversation and " +
  "respond only as the assistant.";
const COMPACT_RETRY_MIN_SYSTEM_PROMPT_CHARS = 4_000;

export class GptreeClient {
  private readonly logger = getLogger();
  private readonly origin: string;
  private modelCache?: { models: GptreeModel[]; expiresAt: number };
  private modelRefresh?: Promise<GptreeModel[]>;

  private static readonly REQUEST_TIMEOUT_MS = 30_000;
  private static readonly GENERATE_TIMEOUT_MS = 300_000;

  constructor(
    private readonly config: Config,
    private readonly fetchImpl: FetchLike = fetch,
  ) {
    this.origin = new URL(config.gptreeBaseUrl).origin;
  }

  async checkAccess(): Promise<void> {
    for (const path of ["/api/auth/me", "/api/providers"]) {
      const response = await this.fetchWithTimeout(
        path,
        {
          method: "GET",
          headers: this.buildHeaders("application/json"),
        },
        GptreeClient.REQUEST_TIMEOUT_MS,
      );
      await this.ensureOk(response, "check access to " + path);
    }
  }

  async getAvailableModels(forceRefresh = false): Promise<GptreeModel[]> {
    const now = Date.now();
    if (
      !forceRefresh &&
      this.modelCache &&
      this.modelCache.expiresAt > now
    ) {
      return this.modelCache.models;
    }
    if (this.modelRefresh) return this.modelRefresh;

    const refresh = this.refreshModelCatalog();
    this.modelRefresh = refresh;
    try {
      return await refresh;
    } finally {
      if (this.modelRefresh === refresh) this.modelRefresh = undefined;
    }
  }

  async resolveModel(requestedModel?: string): Promise<GptreeModel | undefined> {
    const requested = requestedModel?.trim() || this.config.gptreeModelId;
    let models = await this.getAvailableModels();
    let selected = findGptreeModel(models, requested);
    if (selected) return selected;

    if (requested === this.config.gptreeModelId) {
      return this.fallbackModel();
    }

    models = await this.getAvailableModels(true);
    selected = findGptreeModel(models, requested);
    return selected;
  }

  async execute(input: GptreeGenerateInput): Promise<GptreeGenerateResult> {
    const conversation = await this.createConversation(input);
    const generateInput = conversation.inlineSystemPrompt
      ? {
          ...input,
          content: embedSystemPrompt(
            conversation.inlineSystemPrompt,
            input.content,
          ),
        }
      : input;

    try {
      await this.applyConversationSettings(conversation.id);
      return await this.generate(conversation.id, generateInput);
    } finally {
      if (this.config.gptreeDeleteConversation) {
        await this.deleteConversation(conversation.id);
      }
    }
  }

  private async refreshModelCatalog(): Promise<GptreeModel[]> {
    try {
      const response = await this.fetchWithTimeout(
        "/api/providers",
        {
          method: "GET",
          headers: this.buildHeaders("application/json"),
        },
        GptreeClient.REQUEST_TIMEOUT_MS,
      );
      await this.ensureOk(response, "load provider profiles");
      const payload = await parseJson<unknown>(
        response,
        "GPTree returned invalid JSON while loading provider profiles",
      );
      const models = parseGptreeModels(payload, this.modelFallback());
      this.modelCache = {
        models,
        expiresAt: Date.now() + this.config.gptreeModelCacheTtlMs,
      };
      this.logger.info(
        { modelCount: models.length },
        "GPTree model catalog refreshed",
      );
      return models;
    } catch (err) {
      const models = this.modelCache?.models ?? [this.fallbackModel()];
      this.modelCache = {
        models,
        expiresAt:
          Date.now() + Math.min(this.config.gptreeModelCacheTtlMs, 30_000),
      };
      this.logger.warn(
        { detail: err instanceof Error ? err.message : String(err) },
        "Could not refresh GPTree models; using cached fallback",
      );
      return models;
    }
  }

  private fallbackModel(): GptreeModel {
    return fallbackGptreeModel(this.modelFallback());
  }

  private modelFallback() {
    return {
      modelId: this.config.gptreeModelId,
      providerProfileId: this.config.gptreeProviderProfileId,
    };
  }

  private async createConversation(
    input: GptreeGenerateInput,
  ): Promise<{ id: number | string; inlineSystemPrompt?: string }> {
    const request = (systemPrompt: string) => {
      const body: GptreeCreateConversationRequest = {
        project_id: this.config.gptreeProjectId ?? null,
        title: this.config.gptreeConversationTitle,
        system_prompt: systemPrompt,
        settings: {
          temperature: normalizeTemperature(input.temperature),
        },
      };

      return this.fetchWithTimeout(
        "/api/conversations",
        {
          method: "POST",
          headers: this.buildHeaders("application/json"),
          body: JSON.stringify(body),
        },
        GptreeClient.REQUEST_TIMEOUT_MS,
      );
    };

    let response = await request(input.systemPrompt);
    let inlineSystemPrompt: string | undefined;
    if (
      response.status >= 500 &&
      response.status <= 599 &&
      input.systemPrompt.length >= COMPACT_RETRY_MIN_SYSTEM_PROMPT_CHARS &&
      input.systemPrompt !== COMPACT_CONVERSATION_SYSTEM_PROMPT
    ) {
      await safeText(response);
      this.logger.warn(
        {
          upstreamStatus: response.status,
          systemPromptChars: input.systemPrompt.length,
        },
        "GPTree conversation creation failed; retrying with a compact system prompt",
      );
      response = await request(COMPACT_CONVERSATION_SYSTEM_PROMPT);
      inlineSystemPrompt = input.systemPrompt;
    }

    await this.ensureOk(
      response,
      inlineSystemPrompt
        ? "create conversation with compact system prompt"
        : "create conversation",
    );

    const json = await parseJson<GptreeCreateConversationResponse>(
      response,
      "GPTree returned invalid JSON while creating a conversation",
    );
    const id = json.conversation?.id;
    if (id === undefined || id === null || id === "") {
      throw new GptreeError(
        "GPTree create-conversation response did not include conversation.id",
        "bad_output",
      );
    }

    this.logger.debug({ conversationId: id }, "GPTree conversation created");
    return {
      id,
      ...(inlineSystemPrompt ? { inlineSystemPrompt } : {}),
    };
  }

  private async applyConversationSettings(
    conversationId: number | string,
  ): Promise<void> {
    const updates: Array<Record<string, boolean>> = [];
    if (this.config.gptreeTemporaryConversation) {
      updates.push({ is_temporary: true });
    }
    if (this.config.gptreeDisableMemory) {
      updates.push({ memory_enabled: false });
    }

    for (const body of updates) {
      try {
        const response = await this.fetchWithTimeout(
          "/api/conversations/" + encodeURIComponent(String(conversationId)),
          {
            method: "PUT",
            headers: this.buildHeaders("application/json"),
            body: JSON.stringify(body),
          },
          GptreeClient.REQUEST_TIMEOUT_MS,
        );
        await this.ensureOk(response, "update conversation");
      } catch (err) {
        this.logger.warn(
          {
            conversationId,
            detail: err instanceof Error ? err.message : String(err),
          },
          "Could not apply optional GPTree conversation settings",
        );
      }
    }
  }

  private async generate(
    conversationId: number | string,
    input: GptreeGenerateInput,
  ): Promise<GptreeGenerateResult> {
    const body: GptreeGenerateRequest = {
      conversation_id: conversationId,
      parent_id: null,
      content: input.content,
      attachments: [],
      provider_profile_id:
        input.providerProfileId ?? this.config.gptreeProviderProfileId,
      persona_id: this.config.gptreePersonaId ?? null,
      stream: true,
      is_image_request: false,
      use_web_context: this.config.gptreeUseWebContext,
      is_regenerate: false,
    };

    const response = await this.fetchWithTimeout(
      "/api/messages/generate",
      {
        method: "POST",
        headers: this.buildHeaders("text/event-stream, application/json"),
        body: JSON.stringify(body),
      },
      GptreeClient.GENERATE_TIMEOUT_MS,
    );
    await this.ensureOk(response, "generate message");

    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.includes("text/event-stream")) {
      return this.readJsonGenerateResponse(
        response,
        conversationId,
        input.modelId,
      );
    }
    if (!response.body) {
      throw new GptreeError(
        "GPTree returned an empty streaming response",
        "bad_output",
      );
    }

    let streamedText = "";
    let finalEvent: GptreeSseEvent | undefined;

    for await (const message of parseSseStream(response.body)) {
      if (!message.data || message.data === "[DONE]") continue;

      let event: GptreeSseEvent;
      try {
        event = JSON.parse(message.data) as GptreeSseEvent;
      } catch {
        this.logger.debug(
          { event: message.event },
          "Ignored non-JSON GPTree SSE event",
        );
        continue;
      }

      if (event.type === "content") {
        const chunk = typeof event.content === "string" ? event.content : "";
        streamedText += chunk;
        if (chunk && input.onContent) await input.onContent(chunk);
      } else if (event.type === "done") {
        finalEvent = event;
        break;
      } else if (event.type === "error") {
        throw new GptreeError(
          "GPTree generation error: " + stringifyError(event.error),
          classifyEventError(event.error_code),
          event.error_code === "insufficient_quota" ? 402 : 502,
        );
      }
    }

    const finalText =
      typeof finalEvent?.content === "string"
        ? finalEvent.content
        : streamedText;
    const normalized = normalizeOutput(finalText);
    if (!normalized) {
      throw new GptreeError(
        "GPTree stream ended without assistant content",
        "bad_output",
      );
    }

    if (!streamedText && input.onContent) {
      await input.onContent(normalized);
    }

    return {
      text: normalized,
      model:
        typeof finalEvent?.model === "string"
          ? finalEvent.model
          : input.modelId ?? this.config.gptreeModelId,
      conversationId,
      messageId: asId(finalEvent?.message_id),
      finishReason: normalizeFinishReason(finalEvent?.finish_reason),
      promptTokens: asNonNegativeInt(finalEvent?.token_in),
      completionTokens: asNonNegativeInt(finalEvent?.token_out),
    };
  }

  private async readJsonGenerateResponse(
    response: Response,
    conversationId: number | string,
    modelId?: string,
  ): Promise<GptreeGenerateResult> {
    const json = await parseJson<Record<string, unknown>>(
      response,
      "GPTree returned an invalid non-streaming response",
    );
    const message =
      asRecord(json.ai_message) ??
      asRecord(json.message);
    const text = normalizeOutput(
      typeof message?.content === "string" ? message.content : "",
    );
    if (!text) {
      throw new GptreeError(
        "GPTree response did not include assistant content",
        "bad_output",
      );
    }

    return {
      text,
      model:
        typeof message?.model === "string"
          ? message.model
          : modelId ?? this.config.gptreeModelId,
      conversationId,
      messageId: asId(message?.id),
      finishReason: normalizeFinishReason(
        asRecord(message?.metadata)?.finish_reason,
      ),
      promptTokens: asNonNegativeInt(message?.token_in),
      completionTokens: asNonNegativeInt(message?.token_out),
    };
  }

  private async deleteConversation(
    conversationId: number | string,
  ): Promise<void> {
    try {
      const response = await this.fetchWithTimeout(
        "/api/conversations/" + encodeURIComponent(String(conversationId)),
        {
          method: "DELETE",
          headers: this.buildHeaders("application/json"),
        },
        GptreeClient.REQUEST_TIMEOUT_MS,
      );
      await this.ensureOk(response, "delete conversation");
    } catch (err) {
      this.logger.warn(
        {
          conversationId,
          detail: err instanceof Error ? err.message : String(err),
        },
        "Could not delete proxy-created GPTree conversation",
      );
    }
  }

  private buildHeaders(accept: string): Record<string, string> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: accept,
      "X-Requested-With": "XMLHttpRequest",
      Origin: this.origin,
      Referer: this.origin + "/",
    };

    if (this.config.gptreeAuthToken) {
      headers.Authorization = "Bearer " + this.config.gptreeAuthToken;
    }
    if (this.config.gptreeCookie) {
      headers.Cookie = this.config.gptreeCookie;
    }
    if (this.config.gptreeCsrfToken) {
      headers["X-CSRF-TOKEN"] = this.config.gptreeCsrfToken;
    }
    return headers;
  }

  private async fetchWithTimeout(
    path: string,
    init: RequestInit,
    timeoutMs: number,
  ): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      return await this.fetchImpl(this.url(path), {
        ...init,
        redirect: "manual",
        signal: controller.signal,
      });
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        throw new GptreeError(
          "GPTree request timed out",
          "timeout",
          504,
          err,
        );
      }
      throw new GptreeError(
        "Network error calling GPTree: " + (err as Error).message,
        "network",
        502,
        err,
      );
    } finally {
      clearTimeout(timer);
    }
  }

  private async ensureOk(
    response: Response,
    operation: string,
  ): Promise<void> {
    if (response.ok) return;

    const body = truncate(await safeText(response));
    if (
      response.status === 401 ||
      response.status === 403 ||
      response.status === 419 ||
      (response.status >= 300 && response.status < 400)
    ) {
      throw new GptreeError(
        "GPTree authentication expired or was rejected during " + operation,
        "auth",
        502,
      );
    }
    if (response.status === 402) {
      throw new GptreeError(
        "GPTree account has insufficient credits: " + body,
        "quota",
        402,
      );
    }
    if (response.status === 404) {
      throw new GptreeError(
        "GPTree endpoint or configured resource was not found",
        "not_found",
        502,
      );
    }
    if (response.status === 429) {
      throw new GptreeError(
        "GPTree rate limit reached: " + body,
        "rate_limit",
        429,
      );
    }
    throw new GptreeError(
      "GPTree returned HTTP " +
        response.status +
        " during " +
        operation +
        ": " +
        body,
      "upstream",
      502,
    );
  }

  private url(path: string): string {
    return this.config.gptreeBaseUrl.replace(/\/$/, "") + path;
  }
}

async function parseJson<T>(
  response: Response,
  message: string,
): Promise<T> {
  const text = await safeText(response);
  if (/^\s*</.test(text)) {
    throw new GptreeError(
      "GPTree returned an HTML page; the login session likely expired",
      "auth",
      502,
    );
  }
  try {
    return JSON.parse(text) as T;
  } catch (err) {
    throw new GptreeError(message, "bad_output", 502, err);
  }
}

async function safeText(response: Response): Promise<string> {
  try {
    return await response.text();
  } catch {
    return "<no body>";
  }
}

function normalizeTemperature(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0.7;
  return Math.max(0, Math.min(2, value));
}

function embedSystemPrompt(systemPrompt: string, content: string): string {
  return [
    "<|im_start|>system",
    systemPrompt.trim(),
    "<|im_end|>",
    content,
  ].join("\n");
}

function normalizeOutput(text: string): string {
  return text
    .replace(/^\[\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\]\s*/, "")
    .trim();
}

function normalizeFinishReason(value: unknown): "stop" | "length" {
  return value === "length" || value === "max_tokens" ? "length" : "stop";
}

function asNonNegativeInt(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : 0;
}

function asId(value: unknown): number | string | undefined {
  return typeof value === "number" || typeof value === "string"
    ? value
    : undefined;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : undefined;
}

function stringifyError(value: unknown): string {
  if (typeof value === "string" && value.trim()) return value.trim();
  try {
    return JSON.stringify(value);
  } catch {
    return "unknown error";
  }
}

function classifyEventError(
  value: unknown,
): "auth" | "quota" | "rate_limit" | "upstream" {
  const code = String(value ?? "").toLowerCase();
  if (code.includes("auth") || code.includes("credential")) return "auth";
  if (code.includes("quota") || code.includes("credit")) return "quota";
  if (code.includes("rate")) return "rate_limit";
  return "upstream";
}

function truncate(value: string, max = 500): string {
  return value.length > max ? value.slice(0, max) + "..." : value;
}
