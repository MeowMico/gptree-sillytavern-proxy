import type { FastifyInstance } from "fastify";
import { makeAuthHook } from "../auth.js";
import type { Config } from "../config.js";
import type { GptreeClient } from "../gptree/client.js";

export async function modelsRoute(
  app: FastifyInstance,
  config: Config,
  client: GptreeClient,
) {
  app.get("/v1/models", {
    preHandler: makeAuthHook(config),
    handler: async (_req, reply) => {
      const models = await client.getAvailableModels();
      reply.send({
        object: "list",
        data: models.map((model) => ({
          id: model.id,
          object: "model",
          created: 1_700_000_000,
          owned_by: model.provider,
        })),
      });
    },
  });
}
