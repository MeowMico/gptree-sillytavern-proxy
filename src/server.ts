import cors from "@fastify/cors";
import Fastify, { type FastifyInstance } from "fastify";
import { loadConfig, type Config } from "./config.js";
import { GptreeClient } from "./gptree/client.js";
import { getLogger } from "./logger.js";
import { chatCompletionsRoute } from "./routes/chatCompletions.js";
import { healthRoute } from "./routes/health.js";
import { modelsRoute } from "./routes/models.js";

export async function buildServer(
  config?: Config,
  upstreamClient?: GptreeClient,
): Promise<FastifyInstance> {
  const cfg = config ?? loadConfig();
  const log = getLogger();

  const app = Fastify({
    logger: false,
    bodyLimit: 4 * 1024 * 1024,
  });

  await app.register(cors, {
    origin: true,
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Authorization", "Content-Type"],
  });

  const client = upstreamClient ?? new GptreeClient(cfg);

  await healthRoute(app);
  await modelsRoute(app, cfg, client);
  await chatCompletionsRoute(app, cfg, client);

  app.setErrorHandler((err, _req, reply) => {
    log.error({ err }, "Unhandled request error");
    reply
      .code(500)
      .send({ error: { message: "Internal proxy error.", type: "internal_error" } });
  });

  return app;
}

export async function startServer(): Promise<FastifyInstance> {
  const cfg = loadConfig();
  const log = getLogger();
  const app = await buildServer(cfg);

  try {
    await app.listen({ port: cfg.port, host: cfg.host });
    log.info(
      { port: cfg.port, host: cfg.host, auth: cfg.proxyRequireAuth },
      "gptree-sillytavern-proxy listening on http://" +
        cfg.host +
        ":" +
        cfg.port +
        "/v1",
    );
    return app;
  } catch (err) {
    log.error({ err }, "Failed to start server");
    throw err;
  }
}
