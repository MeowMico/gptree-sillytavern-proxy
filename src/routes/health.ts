import type { FastifyInstance } from "fastify";

/**
 * GET /health — unauthenticated liveness probe for orchestrators / Docker.
 */
export async function healthRoute(app: FastifyInstance) {
  app.get("/health", async () => ({ status: "ok" }));
}
