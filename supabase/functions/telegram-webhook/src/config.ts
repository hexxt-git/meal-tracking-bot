function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing env var ${name}`);
  return value;
}

export type DefaultProvider = {
  baseUrl: string;
  model: string;
  token: string | null;
};

/**
 * Bot-wide OpenAI-compatible provider for users without their own key or provider, from the DEFAULT_AI_* env vars;
 * null when unset, and then new users must bring a key. Read per call so tests can change it.
 */
export function defaultProvider(): DefaultProvider | null {
  const baseUrl = Deno.env.get("DEFAULT_AI_BASE_URL");
  const model = Deno.env.get("DEFAULT_AI_MODEL");
  if (!baseUrl || !model) return null;
  return { baseUrl, model, token: Deno.env.get("DEFAULT_AI_TOKEN") || null };
}

/** Base of the read-only API (SUPABASE_URL is set by Supabase in deployed functions); null where it isn't set. */
export function apiBaseUrl(): string | null {
  const base = Deno.env.get("SUPABASE_URL");
  return base ? `${base}/functions/v1/telegram-webhook/api` : null;
}

export const config = {
  telegramToken: env("TELEGRAM_BOT_TOKEN"),
  webhookSecret: env("TELEGRAM_WEBHOOK_SECRET"),
  /** Sent by the pg_cron job that triggers reminders; also stored in Vault as 'cron_secret'. */
  cronSecret: env("CRON_SECRET"),
  databaseUrl: env("SUPABASE_DB_URL"),
  model: "google/gemini-3.8-flash",
  /** Longest side of photos sent to the model. */
  maxPhotoPx: 1280,
  limits: {
    messagesPerHour: 60,
    analysesPerDay: 300,
  },
  agent: {
    maxOutputTokens: 6000,
    maxTurns: 6,
    timeoutMs: 90_000,
    /** Once a run's billed cost passes this, research is refused; the run can still log and reply. */
    maxRunCostUsd: 0.04,
    /** Requests whose stream fails with a transient error (dropped connection, 5xx, 429) are re-sent this many times. */
    transientRetries: 1,
    /** view_image calls per message; each sends one photo to the model again (about $0.001). */
    maxImageViews: 3,
    /** Earlier messages (both sides, text only) given to the assistant, however old. */
    historyMessages: 10,
    /** Rounds of multiple-choice questions allowed before the assistant must decide on its own. */
    maxQuestions: 2,
    /** A question left unanswered this long is dropped and the next message starts fresh. */
    questionTtlMs: 6 * 3_600_000,
    /** A run slot older than this belongs to a run that died; a run ends within timeoutMs plus downloads and sends. */
    runStaleMs: 150_000,
    /** How often a run checks it still holds the slot, and a waiting message checks whether it's free. */
    runPollMs: 1_000,
    /** Trace lines (tool calls and results) kept in app.agent_runs per run. */
    storedTraceLines: 200,
  },
  research: {
    /** OpenRouter search engine. "native" (Google Search for Gemini) measured $0.085 per search, too much for the budget. */
    engine: "exa",
    effort: "minimal",
    timeoutMs: 45_000,
    /** The answer is ~300 tokens; the rest is room for models that still think a lot at minimal effort (DeepSeek). */
    maxOutputTokens: 3000,
  },
  /** A request whose media Telegram won't deliver is retried by the photo-waits job (every 20 s) for this long. */
  mediaWait: { minutes: 15 },
  albumSettleMs: 2500,
} as const;
