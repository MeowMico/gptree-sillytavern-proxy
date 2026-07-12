import pino from "pino";

let logger: pino.Logger | null = null;

/**
 * Lazily builds the root logger from config so that importing this module
 * never triggers config validation on its own (keeps test surface small).
 */
export function getLogger(): pino.Logger {
  if (logger) return logger;

  // Read directly from env to avoid a hard dependency cycle with config.ts
  // during early bootstrapping; loadConfig() remains the source of truth.
  const level = process.env.LOG_LEVEL ?? "info";
  const pretty = (process.env.LOG_PRETTY ?? "true") !== "false";

  const transport = pretty
    ? {
        target: "pino-pretty",
        options: {
          colorize: true,
          translateTime: "SYS:yyyy-mm-dd HH:MM:ss.l",
          ignore: "pid,hostname",
        },
      }
    : undefined;

  logger = pino({
    level,
    base: undefined,
    transport,
  });

  return logger;
}
