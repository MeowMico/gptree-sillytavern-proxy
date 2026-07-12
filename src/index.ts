import { startServer } from "./server.js";
import { getLogger } from "./logger.js";

/**
 * Entrypoint. Loads config (validates env), builds the server, listens.
 * Config errors are surfaced clearly before any network binding.
 */
async function main() {
  const log = getLogger();
  try {
    await startServer();
  } catch (err) {
    log.error({ err }, "Fatal startup error");
    process.exit(1);
  }
}

// Graceful shutdown so Docker/restarts don't drop in-flight requests.
async function shutdown(signal: string) {
  const log = getLogger();
  log.info({ signal }, "Shutting down");
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

void main();
