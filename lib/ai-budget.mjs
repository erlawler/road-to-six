import { AI_MAX_INITIAL_OUTPUT_TOKENS, AI_MAX_GROUNDED_OUTPUT_TOKENS } from "./ai-contract.mjs";

// USD per million tokens. Sources and the prior receipt rates are documented
// in docs/selection-comparison.md. Pricing does not grant runtime eligibility.
export const RATE_VERSION = "openai-standard-2026-12-20";
export const RESERVATION_INPUT_RATE_MULTIPLIER = 1.25;
const sol = Object.freeze({ input: 5, cachedInput: 0.5, output: 30 });
const standard = Object.freeze({
  "gpt-5.6": sol,
  "gpt-5.6-sol": sol,
  "gpt-5.6-luna": Object.freeze({ input: 0.2, cachedInput: 0.02, output: 1.2 }),
  "gpt-5.6-terra": Object.freeze({ input: 2, cachedInput: 0.2, output: 12 }),
  "gpt-6-luna": Object.freeze({ input: 0.1, cachedInput: 0.01, output: 0.5 }),
});

export function modelTokenRatesUsdPerMillion(model = "gpt-5.6-luna") {
  return Object.hasOwn(standard, model) ? standard[model] : sol;
}

export function estimateTokenCostMicros({
  model, inputTokens, cachedInputTokens = 0, cacheWriteTokens = 0,
  longCacheWriteTokens = 0, outputTokens, inputRateMultiplier = 1,
}) {
  const rates = modelTokenRatesUsdPerMillion(model);
  // Both write durations are part of total input and disjoint from reads.
  // longCacheWriteTokens is the 12-hour subset of cacheWriteTokens.
  if (![inputTokens, cachedInputTokens, cacheWriteTokens, longCacheWriteTokens, outputTokens]
    .every(value => Number.isSafeInteger(value) && value >= 0)
    || cachedInputTokens + cacheWriteTokens > inputTokens || longCacheWriteTokens > cacheWriteTokens
    || ![1, RESERVATION_INPUT_RATE_MULTIPLIER].includes(inputRateMultiplier)) {
    throw new RangeError("Inconsistent token counts or reservation multiplier");
  }
  const regular = inputTokens - cachedInputTokens - cacheWriteTokens;
  // Scale rates first. Round up once per complete explanation, after summing
  // both provider responses, so exact microdollars do not pick up a stray cent fraction.
  const cost = regular * Math.round(1000 * rates.input * inputRateMultiplier)
    + cachedInputTokens * Math.round(1000 * rates.cachedInput)
    + (cacheWriteTokens - longCacheWriteTokens) * Math.round(1250 * rates.input)
    + longCacheWriteTokens * Math.round(2500 * rates.input)
    + outputTokens * Math.round(1000 * rates.output);
  if (!Number.isSafeInteger(cost)) throw new RangeError("Invalid cost total");
  return Math.ceil(cost / 1000);
}

export function requestReservationMicros(model) {
  return Math.max(25_000, estimateTokenCostMicros({
    model,
    inputTokens: 5_000,
    outputTokens: AI_MAX_INITIAL_OUTPUT_TOKENS + AI_MAX_GROUNDED_OUTPUT_TOKENS,
    inputRateMultiplier: RESERVATION_INPUT_RATE_MULTIPLIER,
  }));
}
