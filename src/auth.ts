import type { FastifyReply, FastifyRequest } from "fastify";
import { timingSafeEqual } from "node:crypto";
import type { Config } from "./config.js";

/**
 * Fastify preHandler that validates the incoming Bearer token against
 * PROXY_API_KEY using a constant-time comparison.
 *
 * When PROXY_REQUIRE_AUTH=false the check is skipped entirely — handy for
 * local SillyTavern runs, but should always be true on a public server.
 */
export function makeAuthHook(config: Config) {
  const expected = Buffer.from(config.proxyApiKey);

  return async function auth(req: FastifyRequest, reply: FastifyReply) {
    if (!config.proxyRequireAuth) return;

    const provided = extractBearer(req.headers.authorization);
    if (!provided) {
      return reply.code(401).send(openAiError("Missing or malformed Authorization header.", "invalid_request_error"));
    }

    const providedBuf = Buffer.from(provided);
    if (
      providedBuf.length !== expected.length ||
      !timingSafeEqual(providedBuf, expected)
    ) {
      return reply.code(401).send(openAiError("Invalid API key.", "invalid_request_error"));
    }
  };
}

function extractBearer(header: string | undefined): string | null {
  if (!header) return null;
  const m = /^Bearer\s+(.+)$/i.exec(header.trim());
  return m ? m[1].trim() : null;
}

function openAiError(message: string, type: string) {
  return { error: { message, type } };
}
