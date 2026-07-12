import type { FastifyInstance, FastifyReply } from "fastify";
import { makeAuthHook } from "../auth.js";
import type { Config } from "../config.js";
import type { GptreeClient } from "../gptree/client.js";
import { GptreeError } from "../gptree/types.js";
import { getLogger } from "../logger.js";
import { toGptreePrompt } from "../translator/openaiToGptree.js";
import {
  toOpenAiCompletion,
  toOpenAiSse,
} from "../translator/gptreeToOpenai.js";
import type { ChatCompletionRequest } from "../translator/types.js";

export async function chatCompletionsRoute(
  app: FastifyInstance,
  config: Config,
  client: GptreeClient,
) {
  app.post("/v1/chat/completions", {
    preHandler: makeAuthHook(config),
    handler: async (req, reply) => {
      const log = getLogger();
      const body = req.body as Partial<ChatCompletionRequest>;

      let translated;
      try {
        translated = toGptreePrompt(body as ChatCompletionRequest);
      } catch (err) {
        return reply
          .code(400)
          .send(openAiError((err as Error).message, "invalid_request_error"));
      }

      const requestedModel =
        typeof body.model === "string" && body.model.trim()
          ? body.model.trim()
          : config.gptreeModelId;
      const selectedModel = await client.resolveModel(requestedModel);
      if (!selectedModel) {
        return reply.code(400).send(
          openAiError(
            "Model '" +
              requestedModel +
              "' is not available in the current GPTree model catalog.",
            "invalid_request_error",
          ),
        );
      }

      const started = Date.now();
      log.info(
        {
          model: selectedModel.id,
          providerProfileId: selectedModel.providerProfileId,
          promptChars: translated.content.length,
          systemChars: translated.systemPrompt.length,
        },
        "chat completion request",
      );

      try {
        const result = await client.execute({
          ...translated,
          temperature:
            typeof body.temperature === "number"
              ? body.temperature
              : undefined,
          providerProfileId: selectedModel.providerProfileId,
          modelId: selectedModel.upstreamModel,
        });

        log.info(
          {
            ms: Date.now() - started,
            outChars: result.text.length,
            upstreamModel: result.model,
            conversationId: result.conversationId,
          },
          "chat completion response",
        );

        const completion = toOpenAiCompletion(
          result.text,
          body as ChatCompletionRequest,
          Date.now(),
          {
            promptTokens: result.promptTokens,
            completionTokens: result.completionTokens,
            finishReason: result.finishReason,
          },
        );

        if (body.stream === true) {
          return reply
            .header("Content-Type", "text/event-stream; charset=utf-8")
            .header("Cache-Control", "no-cache")
            .header("Connection", "keep-alive")
            .send(toOpenAiSse(completion));
        }

        return reply.send(completion);
      } catch (err) {
        return sendGptreeError(reply, err);
      }
    },
  });
}

function sendGptreeError(reply: FastifyReply, err: unknown) {
  const log = getLogger();
  if (err instanceof GptreeError) {
    log.error({ kind: err.kind, detail: err.message }, "GPTree call failed");
    return reply.code(err.status).send(openAiError(err.message, "upstream_error"));
  }
  log.error({ err }, "Unexpected error during chat completion");
  return reply
    .code(500)
    .send(openAiError("Internal proxy error.", "internal_error"));
}

function openAiError(message: string, type: string) {
  return { error: { message, type } };
}
