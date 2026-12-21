import { lunaInput, lunaTrial, trialCount } from "../evals/luna-reliability.mjs";
import { aiTrends } from "./ai-trends";
import bundledSnapshot from "../app/data/nfl-snapshot.json";
import { readFootballState } from "../lib/football-store.mjs";
import { footballSnapshotFreshness } from "../lib/source-freshness.mjs";
import { gameProgress, cowboysSeasonState } from "../lib/season-state.mjs";
import {
  AI_RUN_LEDGER_INDEX_SCHEMA_SQL,
  AI_RUN_LEDGER_SCHEMA_SQL,
  ODDS_CACHE_SCHEMA_SQL,
  ODDS_REFRESH_CONTROL_SCHEMA_SQL,
} from "../db/schema";
import {
  calculateForecast,
  deterministicExplanation,
  formatProbability,
  MODEL_VERSION,
  moneylineToImplied,
  removeVig,
  type ForecastResult,
  type ScenarioControls,
} from "../lib/forecast.mjs";
import {
  applyLiveMarket,
  findCowboysScheduleGame,
  marketFromOddsEvent,
} from "../lib/odds-market.mjs";
import {
  estimateTokenCostMicros,
  RATE_VERSION,
  requestReservationMicros,
} from "../lib/ai-budget.mjs";
import { assertAIOutput } from "../lib/ai-evaluation.mjs";
import { buildComparisonEvidence, hasSelectionChoice, selectComparisonEvidence } from "../lib/scenario-comparison.mjs";
import {
  AI_EVAL_VERSION,
  SELECTION_PROMPT_VERSION,
  SELECTION_CONTRACT_VERSION,
  runtimeContract,
  buildGroundedForecastExplanationRequest,
  buildInitialForecastExplanationRequest,
  isApprovedOpenAIModel,
  type AIFallbackReasonCode,
  type ForecastExplanationGame,
  type AIReliabilityMode,
  type AIReliabilityReceipt,
  type AIValidationStatus,
} from "../lib/ai-contract.mjs";

type RuntimeEnv = {
  DB?: D1Database;
  THE_ODDS_API_KEY?: string;
  OPENAI_API_KEY?: string;
  OPENAI_MODEL?: string;
  AI_MONTHLY_BUDGET_USD?: string;
  BUDGET_STATUS_TOKEN?: string;
  LUNA_RELIABILITY_TOKEN?: string;
};

type AIBudgetStatusRow = {
  month: string;
  estimated_spend_micros: number;
  usage_micros: number;
  rate_adjustment_micros: number;
  request_count: number;
  input_tokens: number;
  output_tokens: number;
  updated_at: string;
};

type SnapshotGame = (typeof bundledSnapshot.schedule)[number];

type BudgetReservation =
  | { ok: true; reservedMicros: number; month: string }
  | {
    ok: false;
    reasonCode: Extract<
      AIFallbackReasonCode,
      "budget_ledger_unavailable" | "budget_exhausted"
    >;
  };

type RateLimitResult =
  | { allowed: true }
  | {
    allowed: false;
    reasonCode: Extract<
      AIFallbackReasonCode,
      "rate_limit_unavailable" | "rate_limited"
    >;
    retryAfterSeconds: number;
  };

type RuntimeUsage = {
  inputTokens: number;
  cachedInputTokens: number;
  cacheWriteTokens: number;
  longCacheWriteTokens: number;
  outputTokens: number;
  usageUncertain: boolean;
};

type OddsCacheRow = {
  payload: string;
  fetched_at: string;
  expires_at: number;
};

type OddsCachePayload = {
  status: "current";
  source: "The Odds API";
  fetchedAt: string;
  retrievedAt: string;
  cacheExpiresAt: string;
  cacheTtlHours: number;
  cached: boolean;
  events: Array<Record<string, unknown>>;
};

type OddsRefreshControlRow = {
  lease_expires_at: number;
  cooldown_until: number;
};

type OddsRefreshLease =
  | { acquired: true; token: string }
  | {
    acquired: false;
    retryAfterSeconds: number;
    controlUnavailable: boolean;
  };

type MarketEvidence = {
  source: string;
  fetchedAt: string;
  retrievedAt: string;
  cached: boolean;
  cacheExpiresAt: string | null;
  market: {
    cowboysMoneyline: number | null;
    opponentMoneyline: number | null;
    cowboysSpread: number | null;
    totalLine: number | null;
    marketImpliedProbability: number | null;
    sportsbookCount: number;
  };
};

const MAX_APPLICATION_BUDGET_USD = 9.5;
const MAX_PROJECT_BUDGET_USD = 10;
const STANDARD_SMOKE_TEST_THRESHOLD_USD = 9.4;
const MIN_OPERATOR_TOKEN_LENGTH = 32;
const DEFAULT_OPENAI_MODEL = "gpt-5.6-luna";
const MAX_FORECAST_BODY_BYTES = 8_192;
const ODDS_CACHE_KEY = "nfl-us-h2h-spreads-totals";
const ODDS_CACHE_TTL_HOURS = 6;
const ODDS_CACHE_TTL_MS = ODDS_CACHE_TTL_HOURS * 60 * 60 * 1_000;
const ODDS_REFRESH_COOLDOWN_SECONDS = 60;
const ODDS_REFRESH_COOLDOWN_MS = ODDS_REFRESH_COOLDOWN_SECONDS * 1_000;
const ODDS_REFRESH_LEASE_SECONDS = 15;
const ODDS_REFRESH_LEASE_MS = ODDS_REFRESH_LEASE_SECONDS * 1_000;
const AI_RATE_LIMIT_SCOPE = "forecast_ai_global";
const AI_RATE_LIMIT_MAX_REQUESTS = 20;
const AI_RATE_LIMIT_WINDOW_SECONDS = 5 * 60;
const AI_RATE_LIMIT_WINDOW_MS = AI_RATE_LIMIT_WINDOW_SECONDS * 1_000;
const AI_RUN_LEDGER_RETENTION_DAYS = 30;
const AI_RUN_LEDGER_RETENTION_MS = AI_RUN_LEDGER_RETENTION_DAYS * 24 * 60 * 60 * 1_000;
const CANONICAL_AI_DISCLAIMER =
  "Educational analytics only. This product does not recommend a bet or stake.";

const FALLBACK_REASON_MESSAGES: Record<AIFallbackReasonCode, string> = {
  ai_not_configured: "OPENAI_API_KEY is not configured",
  unsupported_model: "The configured Runtime AI model is not approved",
  rate_limit_unavailable: "The anonymous AI rate limit is unavailable",
  rate_limited: "The anonymous AI request limit was reached",
  budget_ledger_unavailable: "The monthly AI budget ledger is unavailable",
  budget_exhausted: "The monthly AI budget is exhausted",
  provider_timeout: "Runtime AI timed out",
  provider_http_error: "Runtime AI returned a provider error",
  provider_unavailable: "Runtime AI is unavailable",
  tool_contract_violation: "Runtime AI did not call the required forecast tool",
  output_limit_reached: "Runtime AI reached its output limit before finishing",
  output_incomplete: "Runtime AI did not finish the requested output",
  output_refused: "Runtime AI declined the request",
  output_parse_failed: "Runtime AI returned an unreadable structured response",
  output_validation_failed: "Runtime AI failed the grounded output evaluation",
  runtime_error: "Runtime AI was unavailable",
  request_body_too_large: "Request body is too large",
  unsupported_content_type: "Content-Type must be application/json",
  invalid_json: "Invalid JSON body",
  invalid_controls: "Scenario controls must be finite numbers in a JSON object",
  unknown_game: "Unknown game",
  football_version_changed: "Football data changed. Reload the current scenario before requesting an explanation.",
  football_snapshot_stale: "Football state is dated or the latest refresh failed. Verify current data before requesting an explanation.",
  game_not_upcoming: "This game is final, has started, or has no confirmed kickoff. Refresh the season state before requesting a pregame explanation.",
};

let memoryOddsCache: OddsCachePayload | null = null;
let memoryOddsCacheExpiresAt = 0;
let oddsRefreshAllowedAt = 0;
let oddsRefreshPromise: Promise<OddsCachePayload> | null = null;

class RuntimeAIError extends Error {
  reasonCode: AIFallbackReasonCode;
  validationStatus: AIValidationStatus;
  usageUncertain: boolean;

  constructor(
    reasonCode: AIFallbackReasonCode,
    options: {
      validationStatus?: AIValidationStatus;
      usageUncertain?: boolean;
    } = {},
  ) {
    super(reasonCode);
    this.name = "RuntimeAIError";
    this.reasonCode = reasonCode;
    this.validationStatus = options.validationStatus ?? "not_run";
    this.usageUncertain = options.usageUncertain ?? false;
  }
}

function jsonResponse(body: unknown, status = 200, additionalHeaders?: HeadersInit) {
  const headers = new Headers(additionalHeaders);
  if (!headers.has("Cache-Control")) headers.set("Cache-Control", "no-store");
  headers.set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  headers.set("X-Content-Type-Options", "nosniff");
  return Response.json(body, {
    status,
    headers,
  });
}

function monthKey() {
  return new Date().toISOString().slice(0, 7);
}

function budgetLimitMicros(env: RuntimeEnv) {
  const configured = Number(env.AI_MONTHLY_BUDGET_USD ?? MAX_APPLICATION_BUDGET_USD);
  const bounded = Number.isFinite(configured)
    ? Math.min(MAX_APPLICATION_BUDGET_USD, Math.max(0, configured))
    : MAX_APPLICATION_BUDGET_USD;
  return Math.round(bounded * 1_000_000);
}

async function ensureOddsCacheTable(db: D1Database) {
  await db.prepare(ODDS_CACHE_SCHEMA_SQL).run();
}

async function ensureRunLedgerTable(db: D1Database) {
  await db.prepare(AI_RUN_LEDGER_SCHEMA_SQL).run();
  await db.prepare(AI_RUN_LEDGER_INDEX_SCHEMA_SQL).run();
}

async function ensureOddsRefreshControlTable(db: D1Database) {
  await db.prepare(ODDS_REFRESH_CONTROL_SCHEMA_SQL).run();
}

function reliabilityReceipt(input: {
  mode: AIReliabilityMode;
  requestId: string;
  model: string;
  forecastVersion?: string;
  validationStatus: AIValidationStatus;
  startedAt: number;
  inputTokens?: number;
  outputTokens?: number;
  estimatedCostMicros?: number;
  fallbackReasonCode: AIFallbackReasonCode | null;
  sourceUpdatedAt?: string;
}): AIReliabilityReceipt {
  const { promptVersion, contractVersion } = runtimeContract(input.model);
  return {
    mode: input.mode,
    requestId: input.requestId,
    model: input.model,
    promptVersion,
    contractVersion,
    evalVersion: AI_EVAL_VERSION,
    forecastVersion: input.forecastVersion ?? MODEL_VERSION,
    validationStatus: input.validationStatus,
    latencyMs: Math.max(0, Date.now() - input.startedAt),
    inputTokens: Math.max(0, input.inputTokens ?? 0),
    outputTokens: Math.max(0, input.outputTokens ?? 0),
    estimatedCostUsd: Math.max(0, input.estimatedCostMicros ?? 0) / 1_000_000,
    fallbackReasonCode: input.fallbackReasonCode,
    sourceUpdatedAt: input.sourceUpdatedAt ?? bundledSnapshot.asOf,
  };
}

async function writeRunLedger(env: RuntimeEnv, receipt: AIReliabilityReceipt) {
  if (!env.DB) return false;

  try {
    await ensureRunLedgerTable(env.DB);
    const retentionCutoff = new Date(Date.now() - AI_RUN_LEDGER_RETENTION_MS).toISOString();
    try {
      await env.DB
        .prepare("DELETE FROM ai_run_ledger WHERE created_at < ?")
        .bind(retentionCutoff)
        .run();
    } catch {
      // Retention cleanup is best effort and never stores personal identifiers.
    }
    try {
      await env.DB
        .prepare("DELETE FROM ai_rate_limit_window WHERE expires_at <= ?")
        .bind(Date.now())
        .run();
    } catch {
      // Cleanup runs only after a budgeted AI outcome, never on denied traffic.
    }
    await env.DB
      .prepare(`
        INSERT INTO ai_run_ledger (
          request_id,
          created_at,
          mode,
          model,
          prompt_version,
          contract_version,
          eval_version,
          forecast_version,
          validation_status,
          latency_ms,
          input_tokens,
          output_tokens,
          estimated_cost_micros,
          fallback_reason_code,
          source_updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .bind(
        receipt.requestId,
        new Date().toISOString(),
        receipt.mode,
        receipt.model,
        receipt.promptVersion,
        receipt.contractVersion,
        receipt.evalVersion,
        receipt.forecastVersion,
        receipt.validationStatus,
        receipt.latencyMs,
        receipt.inputTokens,
        receipt.outputTokens,
        Math.round(receipt.estimatedCostUsd * 1_000_000),
        receipt.fallbackReasonCode,
        receipt.sourceUpdatedAt,
      )
      .run();
    return true;
  } catch {
    return false;
  }
}

async function consumeAnonymousAIRateLimit(env: RuntimeEnv, limit = AI_RATE_LIMIT_MAX_REQUESTS): Promise<RateLimitResult> {
  if (!env.DB) {
    return {
      allowed: false,
      reasonCode: "rate_limit_unavailable",
      retryAfterSeconds: AI_RATE_LIMIT_WINDOW_SECONDS,
    };
  }

  const now = Date.now();
  const windowStart = Math.floor(now / AI_RATE_LIMIT_WINDOW_MS) * AI_RATE_LIMIT_WINDOW_MS;
  const expiresAt = windowStart + AI_RATE_LIMIT_WINDOW_MS;
  const retryAfterSeconds = Math.max(1, Math.ceil((expiresAt - now) / 1_000));

  try {
    const result = await env.DB
      .prepare(`
        INSERT INTO ai_rate_limit_window (
          scope, window_start, request_count, expires_at
        ) VALUES (?, ?, 1, ?)
        ON CONFLICT(scope, window_start) DO UPDATE SET
          request_count = request_count + 1
        WHERE request_count < ?
        RETURNING request_count
      `)
      .bind(
        AI_RATE_LIMIT_SCOPE,
        windowStart,
        expiresAt,
        Math.min(limit, AI_RATE_LIMIT_MAX_REQUESTS),
      )
      .first<{ request_count: number }>();
    if (result) return { allowed: true };
    return {
      allowed: false,
      reasonCode: "rate_limited",
      retryAfterSeconds,
    };
  } catch {
    return {
      allowed: false,
      reasonCode: "rate_limit_unavailable",
      retryAfterSeconds,
    };
  }
}

function normalizeCachedOddsPayload(value: unknown, fallbackFetchedAt: string) {
  if (!value || typeof value !== "object") return null;
  const parsed = value as Partial<OddsCachePayload>;
  if (
    parsed.status !== "current"
    || parsed.source !== "The Odds API"
    || !Array.isArray(parsed.events)
  ) {
    return null;
  }
  const fetchedAt = typeof parsed.fetchedAt === "string"
    ? parsed.fetchedAt
    : typeof parsed.retrievedAt === "string"
      ? parsed.retrievedAt
      : fallbackFetchedAt;
  const retrievedAt = typeof parsed.retrievedAt === "string"
    ? parsed.retrievedAt
    : fetchedAt;
  if (!Number.isFinite(Date.parse(fetchedAt)) || !Number.isFinite(Date.parse(retrievedAt))) {
    return null;
  }
  return {
    ...parsed,
    status: "current" as const,
    source: "The Odds API" as const,
    fetchedAt,
    retrievedAt,
    cacheExpiresAt: String(parsed.cacheExpiresAt ?? ""),
    cacheTtlHours: Number(parsed.cacheTtlHours) || ODDS_CACHE_TTL_HOURS,
    cached: Boolean(parsed.cached),
    events: parsed.events,
  };
}

async function readOddsCache(env: RuntimeEnv) {
  const now = Date.now();
  if (memoryOddsCache && memoryOddsCacheExpiresAt > now) {
    return { ...memoryOddsCache, cached: true };
  }
  if (!env.DB) return null;

  try {
    await ensureOddsCacheTable(env.DB);
    const row = await env.DB
      .prepare("SELECT payload, fetched_at, expires_at FROM odds_cache WHERE cache_key = ?")
      .bind(ODDS_CACHE_KEY)
      .first<OddsCacheRow>();
    if (!row || row.expires_at <= now) return null;
    const normalized = normalizeCachedOddsPayload(JSON.parse(row.payload), row.fetched_at);
    if (!normalized) return null;
    const payload = { ...normalized, cacheExpiresAt: new Date(row.expires_at).toISOString() };
    memoryOddsCache = payload;
    memoryOddsCacheExpiresAt = row.expires_at;
    return { ...payload, cached: true };
  } catch {
    return null;
  }
}

async function writeOddsCache(env: RuntimeEnv, payload: OddsCachePayload, expiresAt: number) {
  memoryOddsCache = payload;
  memoryOddsCacheExpiresAt = expiresAt;
  if (!env.DB) return;

  try {
    await ensureOddsCacheTable(env.DB);
    await env.DB
      .prepare(`
        INSERT INTO odds_cache (cache_key, payload, fetched_at, expires_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(cache_key) DO UPDATE SET
          payload = excluded.payload,
          fetched_at = excluded.fetched_at,
          expires_at = excluded.expires_at
      `)
      .bind(ODDS_CACHE_KEY, JSON.stringify(payload), payload.fetchedAt, expiresAt)
      .run();
  } catch {
    // The in-memory cache still prevents duplicate requests in the active worker.
  }
}

async function acquireOddsRefreshLease(env: RuntimeEnv): Promise<OddsRefreshLease> {
  if (!env.DB) {
    return {
      acquired: false,
      retryAfterSeconds: ODDS_REFRESH_COOLDOWN_SECONDS,
      controlUnavailable: true,
    };
  }

  const now = Date.now();
  const token = crypto.randomUUID();
  const leaseExpiresAt = now + ODDS_REFRESH_LEASE_MS;
  const cooldownUntil = now + ODDS_REFRESH_COOLDOWN_MS;
  try {
    await ensureOddsRefreshControlTable(env.DB);
    const acquired = await env.DB
      .prepare(`
        INSERT INTO odds_refresh_control (
          cache_key,
          lease_token,
          lease_expires_at,
          cooldown_until,
          updated_at
        ) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(cache_key) DO UPDATE SET
          lease_token = excluded.lease_token,
          lease_expires_at = excluded.lease_expires_at,
          cooldown_until = excluded.cooldown_until,
          updated_at = excluded.updated_at
        WHERE odds_refresh_control.lease_expires_at <= ?
          AND odds_refresh_control.cooldown_until <= ?
        RETURNING lease_token
      `)
      .bind(
        ODDS_CACHE_KEY,
        token,
        leaseExpiresAt,
        cooldownUntil,
        new Date().toISOString(),
        now,
        now,
      )
      .first<{ lease_token: string }>();
    if (acquired?.lease_token === token) {
      return { acquired: true, token };
    }

    const control = await env.DB
      .prepare(`
        SELECT lease_expires_at, cooldown_until
        FROM odds_refresh_control
        WHERE cache_key = ?
      `)
      .bind(ODDS_CACHE_KEY)
      .first<OddsRefreshControlRow>();
    const blockedUntil = Math.max(
      control?.lease_expires_at ?? now,
      control?.cooldown_until ?? now + ODDS_REFRESH_COOLDOWN_MS,
    );
    return {
      acquired: false,
      retryAfterSeconds: Math.max(1, Math.ceil((blockedUntil - now) / 1_000)),
      controlUnavailable: false,
    };
  } catch {
    return {
      acquired: false,
      retryAfterSeconds: ODDS_REFRESH_COOLDOWN_SECONDS,
      controlUnavailable: true,
    };
  }
}

async function releaseOddsRefreshLease(env: RuntimeEnv, token: string) {
  if (!env.DB) return;
  try {
    await env.DB
      .prepare(`
        UPDATE odds_refresh_control
        SET lease_token = NULL,
            lease_expires_at = 0,
            updated_at = ?
        WHERE cache_key = ? AND lease_token = ?
      `)
      .bind(new Date().toISOString(), ODDS_CACHE_KEY, token)
      .run();
  } catch {
    // The short lease expires automatically if release is unavailable.
  }
}

async function reserveBudget(env: RuntimeEnv): Promise<BudgetReservation> {
  if (!env.DB) {
    return { ok: false, reasonCode: "budget_ledger_unavailable" };
  }
  const limitMicros = budgetLimitMicros(env);
  const reservationMicros = requestReservationMicros(env.OPENAI_MODEL ?? DEFAULT_OPENAI_MODEL);
  if (reservationMicros > limitMicros) {
    return { ok: false, reasonCode: "budget_exhausted" };
  }

  try {
    const now = new Date().toISOString();
    const reservationMonth = monthKey();
    const result = await env.DB
      .prepare(`
        INSERT INTO ai_monthly_budget (
          month, estimated_spend_micros, request_count, input_tokens, output_tokens, updated_at
        ) VALUES (?, ?, 1, 0, 0, ?)
        ON CONFLICT(month) DO UPDATE SET
          estimated_spend_micros = estimated_spend_micros + ?,
          request_count = request_count + 1,
          updated_at = ?
        WHERE estimated_spend_micros + rate_adjustment_micros + ? <= ?
        RETURNING month
      `)
      .bind(
        reservationMonth,
        reservationMicros,
        now,
        reservationMicros,
        now,
        reservationMicros,
        limitMicros,
      )
      .first<{ month: string }>();
    return result
      ? { ok: true, reservedMicros: reservationMicros, month: reservationMonth }
      : { ok: false, reasonCode: "budget_exhausted" };
  } catch {
    return { ok: false, reasonCode: "budget_ledger_unavailable" };
  }
}

async function reconcileBudget(
  env: RuntimeEnv,
  reservation: Extract<BudgetReservation, { ok: true }>,
  usage: RuntimeUsage,
) {
  const { reservedMicros, month } = reservation;
  const knownUsageMicros = estimateTokenCostMicros({
    model: env.OPENAI_MODEL ?? DEFAULT_OPENAI_MODEL,
    ...usage,
  });
  const reconciledMicros = usage.usageUncertain
    ? Math.max(reservedMicros, knownUsageMicros)
    : knownUsageMicros;
  if (!env.DB) {
    return {
      estimatedCostMicros: reservedMicros,
      reconciled: false,
    };
  }

  try {
    const adjustment = reconciledMicros - reservedMicros;
    const result = await env.DB
      .prepare(`
        UPDATE ai_monthly_budget
        SET estimated_spend_micros = MAX(0, estimated_spend_micros + ?),
            input_tokens = input_tokens + ?,
            output_tokens = output_tokens + ?,
            usage_micros = usage_micros + ?,
            updated_at = ?
        WHERE month = ?
      `)
      .bind(
        adjustment,
        usage.inputTokens,
        usage.outputTokens,
        usage.usageUncertain ? 0 : knownUsageMicros,
        new Date().toISOString(),
        month,
      )
      .run();
    if (!result.success || result.meta?.changes !== 1) {
      throw new Error("The reserved budget row was not reconciled");
    }
    return {
      estimatedCostMicros: reconciledMicros,
      reconciled: true,
    };
  } catch {
    // The original reservation remains charged if reconciliation is unavailable.
    return {
      estimatedCostMicros: Math.max(reservedMicros, knownUsageMicros),
      reconciled: false,
    };
  }
}

function normalizeControls(input: unknown): ScenarioControls | null {
  if (input !== undefined && (!input || typeof input !== "object" || Array.isArray(input))) {
    return null;
  }
  const source = (input ?? {}) as Record<string, unknown>;
  const keys = ["quarterback", "lamb", "receiver", "pickens", "williams", "defense", "opponentStar"];
  if (keys.some((key) => source[key] !== undefined
    && (typeof source[key] !== "number" || !Number.isFinite(source[key])))) {
    return null;
  }
  const bound = (value: unknown) => Math.min(100, Math.max(0, value === undefined ? 100 : value as number));
  return {
    quarterback: bound(source.quarterback),
    lamb: bound(source.lamb ?? source.receiver),
    pickens: bound(source.pickens),
    williams: bound(source.williams),
    defense: bound(source.defense),
    opponentStar: bound(source.opponentStar),
  };
}

function getGame(gameId: unknown, snapshot: typeof bundledSnapshot) {
  return snapshot.schedule.find((game) => game.id === gameId) ?? null;
}

function bundledMarketContext(game: SnapshotGame): {
  game: SnapshotGame & { marketImpliedProbability?: number | null };
  evidence: MarketEvidence;
} {
  return {
    game,
    evidence: {
      source: "Bundled nflverse market snapshot",
      fetchedAt: game.sourceUpdatedAt,
      retrievedAt: game.sourceUpdatedAt,
      cached: true,
      cacheExpiresAt: null,
      market: {
        cowboysMoneyline: game.cowboysMoneyline,
        opponentMoneyline: game.opponentMoneyline,
        cowboysSpread: game.cowboysSpread,
        totalLine: game.totalLine,
        marketImpliedProbability: null,
        sportsbookCount: 0,
      },
    },
  };
}

async function resolveTrustedMarket(env: RuntimeEnv, game: SnapshotGame, snapshot: typeof bundledSnapshot): Promise<{
  game: SnapshotGame & { marketImpliedProbability?: number | null };
  evidence: MarketEvidence;
}> {
  const cached = await readOddsCache(env);
  const event = cached?.events.find(
    (candidate) => findCowboysScheduleGame(snapshot.schedule, candidate)?.id === game.id,
  );

  if (!cached || !event) {
    return bundledMarketContext(game);
  }

  const market = marketFromOddsEvent(event);

  return {
    game: applyLiveMarket(game, market),
    evidence: {
      source: cached.source,
      fetchedAt: cached.fetchedAt,
      retrievedAt: cached.retrievedAt,
      cached: cached.cached,
      cacheExpiresAt: cached.cacheExpiresAt,
      market,
    },
  };
}

// Check the envelope before trusting any tool call or JSON, even if a partial
// response happens to contain a valid-looking selection. Never forward a refusal.
function checkSelectionResponse(response: Record<string, unknown>, stage: "tool" | "selection") {
  const failure = (code: AIFallbackReasonCode): never => {
    throw new RuntimeAIError(code, { validationStatus: "failed" });
  };
  const details = response.incomplete_details as { reason?: unknown } | null | undefined;
  if (details?.reason === "max_output_tokens") failure("output_limit_reached");
  if (response.error != null || details != null || response.status !== "completed") failure("output_incomplete");

  const output = Array.isArray(response.output) ? response.output : [];
  let text: string | undefined;
  for (const item of output) {
    if (!item || typeof item !== "object") failure("output_validation_failed");
    if (item.status !== undefined && item.status !== "completed") failure("output_incomplete");
    if (item.type === "reasoning") continue;
    if (item.type === "function_call" && stage === "tool") continue;
    if (item.type !== "message" || !Array.isArray(item.content)) failure("output_validation_failed");
    for (const part of item.content) {
      if (part?.type === "refusal") failure("output_refused");
      if (stage !== "selection" || part?.type !== "output_text" || typeof part.text !== "string" || text !== undefined) {
        failure("output_validation_failed");
      }
      text = part.text;
    }
  }
  if (stage === "selection" && text === undefined) failure("output_parse_failed");
  return text;
}

function extractOutputText(response: Record<string, unknown>) {
  const output = Array.isArray(response.output) ? response.output : [];
  for (const item of output) {
    if (!item || typeof item !== "object") continue;
    const content = Array.isArray((item as { content?: unknown }).content)
      ? (item as { content: unknown[] }).content
      : [];
    for (const part of content) {
      if (part && typeof part === "object" && (part as { type?: string }).type === "output_text") {
        return String((part as { text?: unknown }).text ?? "");
      }
    }
  }
  return "";
}

function emptyUsage(): RuntimeUsage {
  return { inputTokens: 0, cachedInputTokens: 0, cacheWriteTokens: 0, longCacheWriteTokens: 0,
    outputTokens: 0, usageUncertain: false };
}

function accumulateUsage(total: RuntimeUsage, response: Record<string, unknown>) {
  const record = (value: unknown) => value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
  // The two short, fixed requests are far below this ceiling. Treat malformed
  // metadata as uncertain, never as a reason to release a reservation.
  const count = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0 && n <= 10_000_000;
  const usage = record(response.usage);
  const input = usage?.input_tokens;
  const output = usage?.output_tokens;
  if (count(input)) total.inputTokens += input;
  if (count(output)) total.outputTokens += output;
  if (!count(input) || !count(output) || input === 0 || output === 0) total.usageUncertain = true;
  if (usage?.input_tokens_details === undefined) return;
  const details = record(usage.input_tokens_details);
  const reads = details?.cached_tokens === undefined ? 0 : details.cached_tokens;
  const writes = details?.cache_write_tokens === undefined ? 0 : details.cache_write_tokens;
  const breakdown = record(details?.cache_write_tokens_details);
  // The app never requests an extended cache lifetime. Older responses may
  // omit the duration split, in which case writes use the standard lifetime.
  const short = breakdown ? breakdown.ttl_30m_tokens : writes;
  const long = breakdown ? breakdown.ttl_12h_tokens : 0;
  if (!details || !count(input) || !count(reads) || !count(writes) || reads + writes > input
    || (details.cache_write_tokens_details !== undefined && !breakdown)
    || !count(short) || !count(long) || short + long !== writes) {
    total.usageUncertain = true;
    return;
  }
  total.cachedInputTokens += reads;
  total.cacheWriteTokens += writes;
  total.longCacheWriteTokens += long;
}

type TrialSample = {
  effort: "none" | "default";
  steps: Record<string, unknown>[];
};

function trialStep(payload: Record<string, unknown>) {
  const usage = payload.usage as { input_tokens?: unknown; output_tokens?: unknown;
    output_tokens_details?: {reasoning_tokens?: unknown} } | undefined;
  const count = (v: unknown) => Number.isSafeInteger(v) && Number(v) >= 0 && Number(v) <= 100000 ? Number(v) : null;
  const reason = (payload.incomplete_details as {reason?: unknown} | undefined)?.reason;
  const value = (v: unknown, choices: string[]) => v == null ? null
    : typeof v === "string" && choices.includes(v) ? v : "other";
  return {
    status:value(payload.status, ["completed","incomplete","failed"]),
    reason:value(reason, ["max_output_tokens","content_filter"]),
    input:count(usage?.input_tokens), output:count(usage?.output_tokens),
    reasoning:count(usage?.output_tokens_details?.reasoning_tokens),
  };
}

async function openAIRequest(env: RuntimeEnv, body: Record<string, unknown>, sample?: TrialSample) {
  if (sample) {
    // The corrected GPT-6 and original GPT-5.6 requests are unmodified.
    // Only the two diagnostic controls override the reasoning setting.
    if (body.model === "gpt-6-luna" && sample.effort === "default") delete body.reasoning;
    if (body.model === "gpt-5.6-luna" && sample.effort === "none") body.reasoning = { effort:"none" };
    if (body.store !== false || body.max_output_tokens !== 300 || sample.steps.length >= 2 ||
        ((body.reasoning as {effort?: string} | undefined)?.effort ?? "default") !== sample.effort) {
      throw new RuntimeAIError("runtime_error");
    }
  }
  let response: Response;
  try {
    response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      // Never forward credentials. Reject 3xx below, including on older Workers.
      redirect: "manual",
      signal: AbortSignal.timeout(8_000),
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (name === "AbortError" || name === "TimeoutError") {
      throw new RuntimeAIError("provider_timeout", { usageUncertain: true });
    }
    throw new RuntimeAIError("provider_unavailable", { usageUncertain: true });
  }
  if (!response.ok) {
    throw new RuntimeAIError("provider_http_error", { usageUncertain: true });
  }
  try {
    const payload = await response.json() as unknown;
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new RuntimeAIError("provider_unavailable", { usageUncertain: true });
    }
    if (sample) sample.steps.push(trialStep(payload as Record<string, unknown>));
    return payload as Record<string, unknown>;
  } catch {
    throw new RuntimeAIError("provider_unavailable", { usageUncertain: true });
  }
}

async function createAIExplanation(
  env: RuntimeEnv,
  game: ForecastExplanationGame,
  controls: ScenarioControls,
  forecast: ForecastResult,
  sourceUpdatedAt: string,
  usage: RuntimeUsage,
  sample?: TrialSample,
) {
  const model = env.OPENAI_MODEL ?? DEFAULT_OPENAI_MODEL;
  const { selectionOnly } = runtimeContract(model);
  const comparisonEvidence = buildComparisonEvidence({ forecast, controls, opponentStarName: game.opponentStarName });
  const first = await openAIRequest(env, buildInitialForecastExplanationRequest({
    model,
    game,
    controls,
    selectionOnly,
  }), sample);
  accumulateUsage(usage, first);
  if (selectionOnly) checkSelectionResponse(first, "tool");
  const firstOutput = Array.isArray(first.output) ? first.output : [];
  const functionCalls = firstOutput.filter(
    (item) => item && typeof item === "object" && (item as { type?: string }).type === "function_call",
  ) as Array<{
    call_id?: unknown;
    name?: unknown;
    arguments?: unknown;
  }>;
  const functionCall = functionCalls[0];
  let toolArguments: unknown = null;
  if (typeof functionCall?.arguments === "string") {
    try {
      toolArguments = JSON.parse(functionCall.arguments) as unknown;
    } catch {
      toolArguments = null;
    }
  }
  const validToolArguments = Boolean(toolArguments)
    && typeof toolArguments === "object"
    && !Array.isArray(toolArguments)
    && Object.keys(toolArguments as Record<string, unknown>).length === 0;
  if (
    functionCalls.length !== 1
    || functionCall?.name !== "get_forecast"
    || typeof functionCall.call_id !== "string"
    || functionCall.call_id.trim().length === 0
    || !validToolArguments
  ) {
    throw new RuntimeAIError("tool_contract_violation", {
      validationStatus: "failed",
    });
  }

  const second = await openAIRequest(env, buildGroundedForecastExplanationRequest({
    model,
    game,
    controls,
    selectionOnly,
    firstOutput: firstOutput as Array<Record<string, unknown>>,
    callId: functionCall.call_id,
    forecast,
    sourceUpdatedAt,
  }), sample);
  accumulateUsage(usage, second);
  const text = selectionOnly ? checkSelectionResponse(second, "selection") : extractOutputText(second);

  let explanation: Record<string, unknown>;
  try {
    explanation = JSON.parse(text ?? "") as Record<string, unknown>;
  } catch {
    throw new RuntimeAIError("output_parse_failed", {
      validationStatus: "failed",
    });
  }
  if (selectionOnly) {
    if (!explanation || typeof explanation !== "object" || Array.isArray(explanation)
      || Object.keys(explanation).length !== 1 || !Object.hasOwn(explanation, "comparisonEvidenceIds")) {
      throw new RuntimeAIError("output_validation_failed", { validationStatus:"failed" });
    }
    // Only IDs cross the model boundary. Reattach the same trusted tool result
    // and run the existing full contract and evidence validation below.
    explanation = { ...forecast, sourceUpdatedAt, comparisonEvidenceIds:explanation.comparisonEvidenceIds };
  }
  const governedExplanation = {
    summary: `The governed forecast assigns Dallas a ${formatProbability(forecast.probability)} win probability against ${game.opponentName}.`,
    drivers: explanation.drivers,
    uncertainty: explanation.uncertainty,
    disclaimer: CANONICAL_AI_DISCLAIMER,
    probability: explanation.probability,
    modelVersion: explanation.modelVersion,
    sourceUpdatedAt: explanation.sourceUpdatedAt,
    comparisonEvidenceIds: explanation.comparisonEvidenceIds,
  };

  let parsed: Record<string, unknown>;
  try {
    parsed = assertAIOutput({
      output: { explanation: governedExplanation },
      contract: {
        probability: forecast.probability,
        modelVersion: forecast.modelVersion,
        sourceUpdatedAt,
        expectedDrivers: forecast.drivers,
        expectedUncertainty: forecast.uncertainty,
        expectedComparisonEvidence: comparisonEvidence,
      },
    });
  } catch {
    throw new RuntimeAIError("output_validation_failed", {
      validationStatus: "failed",
    });
  }

  return {
    ...parsed,
    mode: "ai",
    comparisonEvidence: selectComparisonEvidence(parsed.comparisonEvidenceIds, comparisonEvidence),
  };
}

async function readBoundedJson(request: Request, maxBytes: number) {
  if (!request.body) return {};
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > maxBytes) {
      await reader.cancel();
      throw new Error("body_too_large");
    }
    chunks.push(value);
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder().decode(body)) as unknown;
}

async function terminalForecastResponse(
  env: RuntimeEnv,
  body: Record<string, unknown>,
  receipt: AIReliabilityReceipt,
  status = 200,
  additionalHeaders?: HeadersInit,
  persistRunLedger = true,
) {
  if (persistRunLedger) await writeRunLedger(env, receipt);
  return jsonResponse(
    { accounting: "none", ...body, reliability: receipt },
    status,
    additionalHeaders,
  );
}

function runtimeFailure(error: unknown) {
  if (error instanceof RuntimeAIError) return error;
  return new RuntimeAIError("runtime_error");
}

async function forecastResponse(request: Request, env: RuntimeEnv) {
  const requestId = crypto.randomUUID();
  const startedAt = Date.now();
  const model = env.OPENAI_MODEL ?? DEFAULT_OPENAI_MODEL;
  const rejected = async (
    reasonCode: Extract<
      AIFallbackReasonCode,
      | "request_body_too_large"
      | "unsupported_content_type"
      | "invalid_json"
      | "invalid_controls"
      | "unknown_game"
      | "game_not_upcoming"
      | "football_version_changed"
      | "football_snapshot_stale"
    >,
    status: number,
  ) => terminalForecastResponse(
    env,
    { error: FALLBACK_REASON_MESSAGES[reasonCode] },
    reliabilityReceipt({
      mode: "rejected",
      requestId,
      model,
      validationStatus: "not_run",
      startedAt,
      fallbackReasonCode: reasonCode,
    }),
    status,
    undefined,
    false,
  );

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_FORECAST_BODY_BYTES) {
    return rejected("request_body_too_large", 413);
  }
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.split(";", 1)[0].trim().toLowerCase() !== "application/json") {
    return rejected("unsupported_content_type", 415);
  }
  let body: Record<string, unknown>;
  try {
    const parsedBody = await readBoundedJson(request, MAX_FORECAST_BODY_BYTES);
    if (
      !parsedBody
      || typeof parsedBody !== "object"
      || Array.isArray(parsedBody)
    ) {
      return rejected("invalid_json", 400);
    }
    body = parsedBody as Record<string, unknown>;
  } catch (error) {
    if (error instanceof Error && error.message === "body_too_large") {
      return rejected("request_body_too_large", 413);
    }
    return rejected("invalid_json", 400);
  }

  const controls = normalizeControls(body.controls);
  if (!controls) return rejected("invalid_controls", 400);
  if (typeof body.gameId !== "string" || !/^\d{4}_\d{2}_[A-Z]{2,3}_[A-Z]{2,3}$/.test(body.gameId)) return rejected("unknown_game", 400);
  // Known final outcomes can be rejected before any database or provider work.
  if (getGame(body.gameId, bundledSnapshot)?.status === "final") return rejected("game_not_upcoming", 409);
  const football = await readFootballState(env, bundledSnapshot);
  const snapshot = football.snapshot;
  const snapshotGame = getGame(body.gameId, snapshot);
  if (!snapshotGame) return rejected("unknown_game", 400);
  if (body.dataVersion !== undefined && body.dataVersion !== snapshot.dataVersion) return rejected("football_version_changed", 409);
  if (gameProgress(snapshotGame) !== "scheduled") return rejected("game_not_upcoming", 409);
  if (footballSnapshotFreshness(snapshot).status !== "current" || !cowboysSeasonState(snapshot).current || football.update.status === "failed" || (football.update.status === "unavailable" && Boolean(env.DB))) return rejected("football_snapshot_stale", 409);
  const buildScenario = (
    context: Awaited<ReturnType<typeof resolveTrustedMarket>>,
  ) => {
    // Resolve the player once from the trusted matchup, never from a request label.
    const game = {
      ...context.game,
      venue: context.game.venue as "home" | "away" | "neutral",
      opponentStarName: snapshot.opponents[context.game.opponent as keyof typeof snapshot.opponents]?.leaders[0]?.name,
    };
    const forecast = calculateForecast({ game, ratings: snapshot.ratings, controls });
    const fallback = deterministicExplanation({ forecast, game });
    return {
      game,
      marketEvidence: context.evidence,
      forecast,
      fallback,
    };
  };
  const bundledScenario = buildScenario(bundledMarketContext(snapshotGame));
  // All facts fit the instant view. A direct request must be as inexpensive as
  // the browser path, including when the client omits the controls entirely.
  if (!hasSelectionChoice(buildComparisonEvidence({ forecast: bundledScenario.forecast, controls }))) {
    const { forecast, fallback, marketEvidence } = bundledScenario;
    return terminalForecastResponse(env, {
      forecast, explanation: fallback, marketEvidence, fallbackReason: null,
    }, reliabilityReceipt({
      mode: "deterministic", requestId, model, forecastVersion: forecast.modelVersion,
      validationStatus: "not_run", startedAt, fallbackReasonCode: null, sourceUpdatedAt: marketEvidence.retrievedAt,
    }), 200, undefined, false);
  }
  const fallbackResponse = async (
    scenario: ReturnType<typeof buildScenario>,
    reasonCode: AIFallbackReasonCode,
    options: {
      validationStatus?: AIValidationStatus;
      usage?: RuntimeUsage;
      estimatedCostMicros?: number;
      retryAfterSeconds?: number;
      status?: number;
      accounting?: "reserve" | "usage";
      persistRunLedger?: boolean;
    } = {},
  ) => {
    const receipt = reliabilityReceipt({
      mode: "deterministic",
      requestId,
      model,
      forecastVersion: scenario.forecast.modelVersion,
      validationStatus: options.validationStatus ?? "not_run",
      startedAt,
      inputTokens: options.usage?.inputTokens,
      outputTokens: options.usage?.outputTokens,
      estimatedCostMicros: options.estimatedCostMicros,
      fallbackReasonCode: reasonCode,
      sourceUpdatedAt: scenario.marketEvidence.retrievedAt,
    });
    const headers = options.retryAfterSeconds
      ? { "Retry-After": String(options.retryAfterSeconds) }
      : undefined;
    return terminalForecastResponse(env, {
      forecast: scenario.forecast,
      explanation: scenario.fallback,
      fallbackReason: FALLBACK_REASON_MESSAGES[reasonCode],
      accounting: options.accounting ?? "none",
      marketEvidence: scenario.marketEvidence,
    }, receipt, options.status ?? 200, headers, options.persistRunLedger ?? false);
  };

  const rateLimit = await consumeAnonymousAIRateLimit(env);
  if (!rateLimit.allowed) {
    return fallbackResponse(bundledScenario, rateLimit.reasonCode, {
      retryAfterSeconds: rateLimit.retryAfterSeconds,
      status: rateLimit.reasonCode === "rate_limited" ? 429 : 503,
    });
  }

  if (!isApprovedOpenAIModel(model)) {
    return fallbackResponse(bundledScenario, "unsupported_model");
  }

  if (!env.OPENAI_API_KEY) {
    return fallbackResponse(bundledScenario, "ai_not_configured");
  }

  const scenario = buildScenario(await resolveTrustedMarket(env, snapshotGame, snapshot));
  const { game, marketEvidence, forecast } = scenario;
  const reservation = await reserveBudget(env);
  if (!reservation.ok) {
    return fallbackResponse(scenario, reservation.reasonCode);
  }

  const usage = emptyUsage();
  let explanation: Record<string, unknown> | null = null;
  let failure: RuntimeAIError | null = null;
  try {
    explanation = await createAIExplanation(
      env,
      game,
      controls,
      forecast,
      marketEvidence.retrievedAt,
      usage,
    );
  } catch (error) {
    failure = runtimeFailure(error);
    usage.usageUncertain = usage.usageUncertain || failure.usageUncertain;
  }

  const reconciliation = await reconcileBudget(
    env,
    reservation,
    usage,
  );
  const accounting = usage.usageUncertain || !reconciliation.reconciled ? "reserve" : "usage";
  if (failure || !explanation) {
    return fallbackResponse(scenario, failure?.reasonCode ?? "runtime_error", {
      validationStatus: failure?.validationStatus ?? "not_run",
      usage,
      estimatedCostMicros: reconciliation.estimatedCostMicros,
      accounting,
      persistRunLedger: true,
    });
  }

  const receipt = reliabilityReceipt({
    mode: "ai",
    requestId,
    model,
    forecastVersion: forecast.modelVersion,
    validationStatus: "passed",
    startedAt,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    estimatedCostMicros: reconciliation.estimatedCostMicros,
    fallbackReasonCode: null,
    sourceUpdatedAt: marketEvidence.retrievedAt,
  });
  return terminalForecastResponse(env, {
      forecast,
      explanation,
      marketEvidence,
      accounting,
    }, receipt);
}

async function publicBudgetStatus(env: RuntimeEnv) {
  const model = env.OPENAI_MODEL ?? DEFAULT_OPENAI_MODEL;
  return {
    status: isApprovedOpenAIModel(model) && Boolean(env.OPENAI_API_KEY)
      ? "managed"
      : "unavailable",
  };
}

function publicBudgetHeaders() {
  return {
    "Cache-Control": "public, max-age=300, s-maxage=3600",
    "Vary": "Authorization",
  };
}

function operatorBudgetHeaders() {
  return {
    "Cache-Control": "private, no-store",
    "Vary": "Authorization",
  };
}

function bearerToken(request: Request) {
  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return null;
  const token = authorization.slice("Bearer ".length).trim();
  return token || null;
}

async function tokensMatch(left: string, right: string) {
  const encoder = new TextEncoder();
  const [leftHash, rightHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(left)),
    crypto.subtle.digest("SHA-256", encoder.encode(right)),
  ]);
  const leftBytes = new Uint8Array(leftHash);
  const rightBytes = new Uint8Array(rightHash);
  let difference = leftBytes.length ^ rightBytes.length;
  for (let index = 0; index < leftBytes.length; index += 1) {
    difference |= leftBytes[index] ^ rightBytes[index];
  }
  return difference === 0;
}

async function operatorBudgetStatus(env: RuntimeEnv) {
  if (!env.DB) throw new Error("Budget ledger unavailable");
  const month = monthKey();
  const row = await env.DB
    .prepare(`
      SELECT
        month,
        estimated_spend_micros,
        usage_micros,
        rate_adjustment_micros,
        request_count,
        input_tokens,
        output_tokens,
        updated_at
      FROM ai_monthly_budget
      WHERE month = ?
    `)
    .bind(month)
    .first<AIBudgetStatusRow>();
  const model = env.OPENAI_MODEL ?? DEFAULT_OPENAI_MODEL;
  const recorded = row?.estimated_spend_micros ?? 0;
  const usage = row?.usage_micros ?? 0;
  const adjustment = row?.rate_adjustment_micros ?? 0;
  if (![recorded, usage, adjustment].every(n => Number.isSafeInteger(n) && n >= 0) || usage > recorded) {
    throw new Error("Inconsistent budget ledger");
  }
  const estimatedSpendMicros = recorded + adjustment;
  const applicationCutoffMicros = budgetLimitMicros(env);
  const smokeTestThresholdMicros = Math.round(STANDARD_SMOKE_TEST_THRESHOLD_USD * 1_000_000);
  const standardForecastReservationMicros = requestReservationMicros(model);
  const runtimeConfigured = isApprovedOpenAIModel(model) && Boolean(env.OPENAI_API_KEY);
  const standardSmokeTestAllowed = runtimeConfigured
    && estimatedSpendMicros < smokeTestThresholdMicros
    && estimatedSpendMicros + standardForecastReservationMicros <= applicationCutoffMicros;

  return {
    status: runtimeConfigured ? "managed" : "unavailable",
    scope: "application_metered",
    month,
    estimatedSpendUsd: estimatedSpendMicros / 1_000_000,
    rateVersion: RATE_VERSION,
    recordedSpendUsd: recorded / 1_000_000,
    rateAdjustmentUsd: adjustment / 1_000_000,
    estimatedUsageUsd: (usage + adjustment) / 1_000_000,
    reservedOrUnverifiedUsd: (recorded - usage) / 1_000_000,
    applicationCutoffUsd: applicationCutoffMicros / 1_000_000,
    projectBudgetUsd: MAX_PROJECT_BUDGET_USD,
    smokeTestThresholdUsd: smokeTestThresholdMicros / 1_000_000,
    standardForecastReservationUsd: standardForecastReservationMicros / 1_000_000,
    remainingToCutoffUsd: Math.max(0, applicationCutoffMicros - estimatedSpendMicros) / 1_000_000,
    requestCount: Math.max(0, row?.request_count ?? 0),
    inputTokens: Math.max(0, row?.input_tokens ?? 0),
    outputTokens: Math.max(0, row?.output_tokens ?? 0),
    updatedAt: row?.updated_at ?? null,
    standardSmokeTestAllowed,
    dailyExplanationCosts: await aiTrends(env.DB, Date.now(), true),
  };
}

async function budgetStatusResponse(request: Request, env: RuntimeEnv) {
  const authorization = request.headers.get("Authorization");
  if (!authorization) {
    return jsonResponse(
      await publicBudgetStatus(env),
      200,
      publicBudgetHeaders(),
    );
  }

  const configuredToken = env.BUDGET_STATUS_TOKEN?.trim() ?? "";
  if (configuredToken.length < MIN_OPERATOR_TOKEN_LENGTH) {
    return jsonResponse({
      status: "unavailable",
      reasonCode: "operator_budget_status_unavailable",
    }, 503, operatorBudgetHeaders());
  }

  const suppliedToken = bearerToken(request);
  if (!suppliedToken || !(await tokensMatch(suppliedToken, configuredToken))) {
    return jsonResponse({
      status: "unauthorized",
    }, 401, {
      ...operatorBudgetHeaders(),
      "WWW-Authenticate": 'Bearer realm="Road to Six budget status"',
    });
  }

  try {
    return jsonResponse(
      await operatorBudgetStatus(env),
      200,
      operatorBudgetHeaders(),
    );
  } catch {
    return jsonResponse({
      status: "unavailable",
      reasonCode: "budget_ledger_unavailable",
    }, 503, operatorBudgetHeaders());
  }
}

function median(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

function medianMoneyline(values: number[]) {
  const probabilities = values
    .map(moneylineToImplied)
    .filter((probability): probability is number => probability !== null);
  const probability = median(probabilities);
  if (probability === null) return null;
  return probability > 0.5
    ? Math.round(-100 * probability / (1 - probability))
    : Math.round(100 * (1 - probability) / probability);
}

async function fetchOddsPayload(env: RuntimeEnv) {
  if (!env.THE_ODDS_API_KEY) throw new Error("Odds provider is not configured");
  const url = new URL("https://api.the-odds-api.com/v4/sports/americanfootball_nfl/odds/");
  url.searchParams.set("apiKey", env.THE_ODDS_API_KEY);
  url.searchParams.set("regions", "us");
  url.searchParams.set("markets", "h2h,spreads,totals");
  url.searchParams.set("oddsFormat", "american");
  url.searchParams.set("dateFormat", "iso");
  const response = await fetch(url, { signal: AbortSignal.timeout(8_000), redirect: "manual" });
  if (!response.ok) throw new Error(`Odds provider returned status ${response.status}`);
  const events = await response.json() as Array<Record<string, unknown>>;
  const dallasEvents = events.filter(
    (event) => event.home_team === "Dallas Cowboys" || event.away_team === "Dallas Cowboys",
  );

  const normalized: Array<Record<string, unknown>> = dallasEvents.map((event) => {
    const bookmakers = Array.isArray(event.bookmakers) ? event.bookmakers as Array<Record<string, unknown>> : [];
    const opponentTeam = event.home_team === "Dallas Cowboys" ? event.away_team : event.home_team;
    const cowboysMoneylines: number[] = [];
    const opponentMoneylines: number[] = [];
    const perBookCowboysProbabilities: number[] = [];
    const cowboysSpreads: number[] = [];
    const totals: number[] = [];
    let spreadBooks = 0;
    let totalBooks = 0;
    const reportedMarketUpdates: string[] = [];

    for (const bookmaker of bookmakers) {
      const markets = Array.isArray(bookmaker.markets) ? bookmaker.markets as Array<Record<string, unknown>> : [];
      let bookCowboysMoneyline: number | null = null;
      let bookOpponentMoneyline: number | null = null;
      let hasSpread = false;
      let hasTotal = false;
      const bookUpdates: string[] = [];
      for (const market of markets) {
        const outcomes = Array.isArray(market.outcomes) ? market.outcomes as Array<Record<string, unknown>> : [];
        if (market.key === "h2h") {
          for (const outcome of outcomes) {
            const price = typeof outcome.price === "number" ? outcome.price : NaN;
            if (!Number.isFinite(price)) continue;
            if (outcome.name === "Dallas Cowboys") {
              bookCowboysMoneyline = price;
            } else if (outcome.name === opponentTeam) {
              bookOpponentMoneyline = price;
            }
          }
        }
        if (market.key === "spreads") {
          for (const outcome of outcomes) {
            const point = typeof outcome.point === "number" ? outcome.point : NaN;
            if (outcome.name === "Dallas Cowboys" && Number.isFinite(point)) {
              cowboysSpreads.push(point);
              hasSpread = true;
            }
          }
        }
        if (market.key === "totals") {
          const point = outcomes.find((outcome) => outcome.name === "Over")?.point;
          if (typeof point === "number" && Number.isFinite(point)) {
            totals.push(point);
            hasTotal = true;
          }
        }
        const update = market.last_update ?? bookmaker.last_update;
        if (["h2h", "spreads", "totals"].includes(String(market.key))
          && typeof update === "string" && Number.isFinite(Date.parse(update))) {
          bookUpdates.push(new Date(update).toISOString());
        }
      }
      const bookProbability = removeVig(bookCowboysMoneyline, bookOpponentMoneyline);
      if (bookProbability !== null && bookCowboysMoneyline !== null && bookOpponentMoneyline !== null) {
        cowboysMoneylines.push(bookCowboysMoneyline);
        opponentMoneylines.push(bookOpponentMoneyline);
        perBookCowboysProbabilities.push(bookProbability);
      }
      if (hasSpread) spreadBooks += 1;
      if (hasTotal) totalBooks += 1;
      if (bookProbability !== null || hasSpread || hasTotal) reportedMarketUpdates.push(...bookUpdates);
    }

    return {
      id: event.id,
      commenceTime: event.commence_time,
      homeTeam: event.home_team,
      awayTeam: event.away_team,
      cowboysMoneyline: medianMoneyline(cowboysMoneylines),
      opponentMoneyline: medianMoneyline(opponentMoneylines),
      cowboysConsensusProbability: median(perBookCowboysProbabilities),
      cowboysSpread: median(cowboysSpreads),
      total: median(totals),
      sportsbookCount: perBookCowboysProbabilities.length,
      marketSportsbookCounts: { moneyline: perBookCowboysProbabilities.length, spread: spreadBooks, total: totalBooks },
      oldestReportedMarketUpdate: reportedMarketUpdates.sort()[0] ?? null,
    };
  });

  const fetchedAt = new Date().toISOString();
  const expiresAt = Date.now() + ODDS_CACHE_TTL_MS;
  const payload: OddsCachePayload = {
    status: "current",
    source: "The Odds API",
    fetchedAt,
    retrievedAt: fetchedAt,
    cacheExpiresAt: new Date(expiresAt).toISOString(),
    cacheTtlHours: ODDS_CACHE_TTL_HOURS,
    cached: false,
    events: normalized,
  };
  await writeOddsCache(env, payload, expiresAt);
  return payload;
}

function oddsCacheHeaders(payload: OddsCachePayload) {
  const expiresAt = Date.parse(payload.cacheExpiresAt);
  const remainingSeconds = Number.isFinite(expiresAt)
    ? Math.min(ODDS_CACHE_TTL_MS / 1_000, Math.max(0, Math.floor((expiresAt - Date.now()) / 1_000)))
    : 0;
  return {
    "Cache-Control": `public, max-age=${Math.min(300, remainingSeconds)}, s-maxage=${remainingSeconds}, must-revalidate`,
  };
}

async function oddsResponse(env: RuntimeEnv) {
  const cached = await readOddsCache(env);
  if (cached) return jsonResponse(cached, 200, oddsCacheHeaders(cached));

  if (!env.THE_ODDS_API_KEY) {
    return jsonResponse({
      status: "configuration_required",
      message: "Using the bundled nflverse market snapshot until a free odds key is configured.",
    }, 503);
  }

  if (!env.DB) {
    return jsonResponse({
      status: "refresh_control_unavailable",
      message: "Using the bundled nflverse market snapshot because shared refresh control is unavailable.",
      retryAfterSeconds: ODDS_REFRESH_COOLDOWN_SECONDS,
    }, 503, {
      "Retry-After": String(ODDS_REFRESH_COOLDOWN_SECONDS),
    });
  }

  const now = Date.now();
  const joinedRefresh = Boolean(oddsRefreshPromise);
  if (!oddsRefreshPromise && now < oddsRefreshAllowedAt) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oddsRefreshAllowedAt - now) / 1_000),
    );
    return jsonResponse({
      status: "refresh_throttled",
      message: "A market refresh was attempted recently. Try again after the cooldown.",
      retryAfterSeconds,
    }, 429, {
      "Retry-After": String(retryAfterSeconds),
    });
  }

  if (!oddsRefreshPromise) {
    let leaseToken: string | null = null;
    const lease = await acquireOddsRefreshLease(env);
    if (!lease.acquired) {
      const refreshedCache = await readOddsCache(env);
      if (refreshedCache) {
        return jsonResponse(refreshedCache, 200, oddsCacheHeaders(refreshedCache));
      }
      const status = lease.controlUnavailable
        ? "refresh_control_unavailable"
        : "refresh_throttled";
      return jsonResponse({
        status,
        message: lease.controlUnavailable
          ? "Using the bundled nflverse market snapshot because shared refresh control is unavailable."
          : "A market refresh is active or cooling down.",
        retryAfterSeconds: lease.retryAfterSeconds,
      }, lease.controlUnavailable ? 503 : 429, {
        "Retry-After": String(lease.retryAfterSeconds),
      });
    }
    leaseToken = lease.token;
    oddsRefreshAllowedAt = now + ODDS_REFRESH_COOLDOWN_MS;
    oddsRefreshPromise = fetchOddsPayload(env).finally(async () => {
      if (leaseToken) await releaseOddsRefreshLease(env, leaseToken);
      oddsRefreshPromise = null;
    });
  }

  try {
    const payload = await oddsRefreshPromise;
    return jsonResponse(
      joinedRefresh ? { ...payload, cached: true } : payload,
      200,
      oddsCacheHeaders(payload),
    );
  } catch {
    return jsonResponse({
      status: "upstream_unavailable",
      retryAfterSeconds: ODDS_REFRESH_COOLDOWN_SECONDS,
    }, 502, {
      "Retry-After": String(ODDS_REFRESH_COOLDOWN_SECONDS),
    });
  }
}

// Temporary fixed-input qualification run. No visitor input, free-form prompts,
// model names, stored provider output, or reliance on the read-only budget key.
async function lunaReliabilityTrial(request: Request, env: RuntimeEnv) {
  const deny = (status: number) => jsonResponse({ available: false }, status, operatorBudgetHeaders());
  const key = env.LUNA_RELIABILITY_TOKEN?.trim();
  const token = bearerToken(request);
  if (!key || key.length < 40 || !token || token.length > 128 ||
      Date.now() >= Date.parse("2026-12-21T11:30:00Z") ||
      request.method !== "POST" || new URL(request.url).search ||
      request.headers.has("Origin") || request.headers.get("Sec-Fetch-Site") === "cross-site" ||
      !(await tokensMatch(key, token))) return deny(404);
  // A zero-byte Workers POST still has a ReadableStream. Authenticate first.
  // Never buffer user content. Only a stream that ends without bytes qualifies.
  if (request.headers.has("Content-Length") && request.headers.get("Content-Length") !== "0") return deny(400);
  if (request.body) {
    const reader = request.body.getReader();
    try {
      const first = await reader.read();
      if (!first.done && (first.value.byteLength || !(await reader.read()).done)) {
        await reader.cancel();
        return deny(400);
      }
    } finally {
      reader.releaseLock();
    }
  }
  const slot = request.headers.get("X-Comparison-Slot") ?? "";
  const ordinal = Number(slot) - 32;
  if (!/^[1-9][0-9]{1,2}$/.test(slot) || ordinal < 0 || ordinal >= trialCount) return deny(400);
  const db = env.DB;
  if (!db || !env.OPENAI_API_KEY || trialCount !== 320 || monthKey() !== "2026-12") return deny(503);
  const existing = await db.prepare("SELECT receipt FROM selection_trials_20261220 WHERE slot = ?")
    .bind(Number(slot)).first<{receipt:string|null}>();
  if (existing) return existing.receipt
    ? jsonResponse(JSON.parse(existing.receipt), 200, operatorBudgetHeaders()) : deny(409);

  // The independent, lower ceiling includes the entire month's prior usage,
  // outstanding holds and correction. The same atomic reservation enforces it.
  const basis = await db.prepare("SELECT rate_adjustment_micros AS correction FROM ai_monthly_budget WHERE month = '2026-12'")
    .first<{correction:number}>();
  if (basis?.correction !== 25636) return deny(409);
  const { index, round, caseId, model, effort } = lunaTrial(ordinal);
  if (requestReservationMicros(model) !== 25000) return deny(503);
  const runtime = { DB: db, OPENAI_API_KEY: env.OPENAI_API_KEY, OPENAI_MODEL: model,
    AI_MONTHLY_BUDGET_USD: String(Math.min(budgetLimitMicros(env), 990000) / 1e6) };
  const { game, controls, forecast } = lunaInput(index);
  const started = Date.now();
  // Leave four positions for visitors. A busy window consumes no paid slot.
  const rate = await consumeAnonymousAIRateLimit(runtime, 16);
  if (!rate.allowed) return deny(rate.reasonCode === "rate_limited" ? 429 : 503);
  const claimed = await db.prepare("INSERT OR IGNORE INTO selection_trials_20261220 (slot) VALUES (?)").bind(Number(slot)).run();
  if (!claimed.success) return deny(503);
  if (claimed.meta.changes !== 1) return deny(409);
  const sample: TrialSample = { effort, steps: [] };
  const reservation = await reserveBudget(runtime);
  if (!reservation.ok) return deny(503);
  const usage = emptyUsage();
  let failure: RuntimeAIError | null = null;
  let ids: unknown = null;
  const flowStart = Date.now();
  try {
    const explanation = await createAIExplanation(runtime, game, controls, forecast, game.sourceUpdatedAt, usage, sample);
    ids = explanation.comparisonEvidence.map(item => item.id);
  } catch (error) {
    failure = runtimeFailure(error);
    usage.usageUncertain ||= failure.usageUncertain;
  }
  const flowMs = Date.now() - flowStart;
  const cost = await reconcileBudget(runtime, reservation, usage);
  const report = {
    slot: Number(slot), caseId, round, model, effort, steps: sample.steps,
    startedAt: new Date(started).toISOString(), latencyMs: Date.now() - started, flowMs,
    validation: failure ? "fallback" : "passed", failure: failure?.reasonCode ?? null, ids,
    accounting: usage.usageUncertain || !cost.reconciled ? "reserve" : "usage",
    estimatedMicros: cost.estimatedCostMicros, reservedMicros: reservation.reservedMicros,
    inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, cachedInputTokens: usage.cachedInputTokens,
    cacheWriteTokens: usage.cacheWriteTokens, longCacheWriteTokens: usage.longCacheWriteTokens, rateVersion: RATE_VERSION,
    probability: forecast.probability, modelVersion: forecast.modelVersion, sourceChecked: game.sourceUpdatedAt,
    prompt: SELECTION_PROMPT_VERSION,
    contract: SELECTION_CONTRACT_VERSION, evaluation: AI_EVAL_VERSION,
  };
  const saved = await db.prepare("UPDATE selection_trials_20261220 SET receipt = ? WHERE slot = ? AND receipt IS NULL")
    .bind(JSON.stringify(report), Number(slot)).run();
  if (!saved.success || saved.meta.changes !== 1) return deny(503);
  return jsonResponse(report, 200, operatorBudgetHeaders());
}

export async function handleApiRequest(request: Request, env: RuntimeEnv) {
  const url = new URL(request.url);
  if (url.pathname === "/api/luna-reliability") {
    try { return await lunaReliabilityTrial(request, env); }
    catch { return jsonResponse({ available: false }, 503, operatorBudgetHeaders()); }
  }
  if (url.pathname === "/api/forecast" && request.method === "POST") {
    const origin = request.headers.get("Origin");
    if ((origin && origin !== url.origin) || request.headers.get("Sec-Fetch-Site") === "cross-site") {
      return jsonResponse({ error: "Origin not allowed" }, 403);
    }
    return forecastResponse(request, env);
  }
  if (url.pathname === "/api/odds" && request.method === "GET") {
    return oddsResponse(env);
  }
  if (url.pathname === "/api/budget" && request.method === "GET") {
    return budgetStatusResponse(request, env);
  }
  return jsonResponse({ error: "Not found" }, 404);
}
