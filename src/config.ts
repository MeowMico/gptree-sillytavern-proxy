import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";

function loadDotEnv(): void {
  let raw: string;
  try {
    raw = readFileSync(resolve(process.cwd(), ".env"), "utf8");
  } catch {
    return;
  }

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadDotEnv();

const OptionalNonEmptyString = z
  .string()
  .optional()
  .transform((value) => {
    const trimmed = value?.trim();
    return trimmed ? trimmed : undefined;
  });

const OptionalPositiveInt = z.preprocess(
  (value) =>
    value === undefined || value === null || String(value).trim() === ""
      ? undefined
      : value,
  z.coerce.number().int().positive().optional(),
);

function envBoolean(defaultValue: boolean) {
  return z.preprocess(
    (value) =>
      value === undefined
        ? String(defaultValue)
        : String(value).trim().toLowerCase(),
    z.enum(["true", "false"]).transform((value) => value === "true"),
  );
}

const ProviderProfileId = z.preprocess((value) => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return /^[1-9]\d*$/.test(trimmed) ? Number(trimmed) : trimmed;
}, z.union([z.number().int().positive(), z.string().min(1)]));

const ConfigSchema = z
  .object({
    // GPTree upstream
    gptreeAuthToken: OptionalNonEmptyString,
    gptreeCookie: OptionalNonEmptyString,
    gptreeCsrfToken: OptionalNonEmptyString,
    gptreeBaseUrl: z.string().url().default("https://gp-tree.com"),
    gptreeProviderProfileId: ProviderProfileId,
    gptreeModelId: z.string().min(1).default("gptree-default"),
    gptreeModelCacheTtlMs: z.coerce
      .number()
      .int()
      .min(30_000)
      .default(600_000),
    gptreePersonaId: OptionalPositiveInt,
    gptreeProjectId: OptionalPositiveInt,
    gptreeConversationTitle: z
      .string()
      .min(1)
      .default("SillyTavern Proxy"),
    gptreeUseWebContext: envBoolean(false),
    gptreeTemporaryConversation: envBoolean(true),
    gptreeDisableMemory: envBoolean(true),
    gptreeDeleteConversation: envBoolean(false),

    // Proxy self-protection
    proxyApiKey: z
      .string()
      .min(24, "PROXY_API_KEY must be at least 24 characters"),
    proxyRequireAuth: envBoolean(true),

    // Server
    port: z.coerce.number().int().positive().default(3000),
    host: z.string().default("127.0.0.1"),

    // Logging
    logLevel: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace"])
      .default("info"),
    logPretty: envBoolean(true),
  })
  .superRefine((value, ctx) => {
    if (
      value.proxyRequireAuth &&
      value.proxyApiKey === "change-me-to-a-long-random-string"
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["proxyApiKey"],
        message: "Replace the example PROXY_API_KEY before starting the proxy",
      });
    }
    if (!value.gptreeAuthToken && !value.gptreeCookie) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["gptreeAuthToken"],
        message:
          "Set GPTREE_AUTH_TOKEN, or use GPTREE_COOKIE with GPTREE_CSRF_TOKEN",
      });
    }
    if (
      value.gptreeCookie &&
      !value.gptreeAuthToken &&
      !value.gptreeCsrfToken
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["gptreeCsrfToken"],
        message: "GPTREE_CSRF_TOKEN is required for cookie-only auth",
      });
    }
  });

export type Config = z.infer<typeof ConfigSchema>;

function readEnv(): Record<string, string | undefined> {
  return {
    gptreeAuthToken: process.env.GPTREE_AUTH_TOKEN,
    gptreeCookie: process.env.GPTREE_COOKIE,
    gptreeCsrfToken: process.env.GPTREE_CSRF_TOKEN,
    gptreeBaseUrl: process.env.GPTREE_BASE_URL,
    gptreeProviderProfileId: process.env.GPTREE_PROVIDER_PROFILE_ID,
    gptreeModelId: process.env.GPTREE_MODEL_ID,
    gptreeModelCacheTtlMs: process.env.GPTREE_MODEL_CACHE_TTL_MS,
    gptreePersonaId: process.env.GPTREE_PERSONA_ID,
    gptreeProjectId: process.env.GPTREE_PROJECT_ID,
    gptreeConversationTitle: process.env.GPTREE_CONVERSATION_TITLE,
    gptreeUseWebContext: process.env.GPTREE_USE_WEB_CONTEXT,
    gptreeTemporaryConversation: process.env.GPTREE_TEMPORARY_CONVERSATION,
    gptreeDisableMemory: process.env.GPTREE_DISABLE_MEMORY,
    gptreeDeleteConversation: process.env.GPTREE_DELETE_CONVERSATION,
    proxyApiKey: process.env.PROXY_API_KEY,
    proxyRequireAuth: process.env.PROXY_REQUIRE_AUTH,
    port: process.env.PORT,
    host: process.env.HOST,
    logLevel: process.env.LOG_LEVEL,
    logPretty: process.env.LOG_PRETTY,
  };
}

let cached: Config | null = null;

export function loadConfig(): Config {
  if (cached) return cached;

  const parsed = ConfigSchema.safeParse(readEnv());
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => "  - " + issue.path.join(".") + ": " + issue.message)
      .join("\n");
    console.error(
      "\nInvalid configuration:\n" +
        issues +
        "\n\nCheck your .env file against .env.example.\n",
    );
    throw new Error("Invalid configuration");
  }

  cached = parsed.data;
  return cached;
}
