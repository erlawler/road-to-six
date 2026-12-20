import test from "node:test";
import assert from "node:assert/strict";
import { isApprovedOpenAIModel } from "../lib/ai-contract.mjs";

import {
  estimateTokenCostMicros,
  modelTokenRatesUsdPerMillion,
  requestReservationMicros,
} from "../lib/ai-budget.mjs";

test("uses the documented GPT-5.6 Luna standard token rates", () => {
  assert.deepEqual(modelTokenRatesUsdPerMillion("gpt-5.6-luna"), {
    input: 0.2,
    cachedInput: 0.02,
    output: 1.2,
  });
  assert.equal(estimateTokenCostMicros({
    model: "gpt-5.6-luna",
    inputTokens: 1_000,
    outputTokens: 500,
  }), 800);
});

test("prices GPT-5.6 alias conservatively as the Sol model", () => {
  assert.deepEqual(modelTokenRatesUsdPerMillion("gpt-5.6"), {
    input: 5,
    cachedInput: 0.5,
    output: 30,
  });
  assert.equal(estimateTokenCostMicros({
    model: "gpt-5.6",
    inputTokens: 1_000,
    outputTokens: 500,
  }), 20_000);
  assert.deepEqual(modelTokenRatesUsdPerMillion("gpt-5.6-sol"), modelTokenRatesUsdPerMillion("gpt-5.6"));
  assert.deepEqual(modelTokenRatesUsdPerMillion("fake-gpt-5.6-luna"), modelTokenRatesUsdPerMillion("gpt-5.6"));
});

test("uses the current Terra rates and discounts only cached input tokens", () => {
  assert.deepEqual(modelTokenRatesUsdPerMillion("gpt-5.6-terra"), {
    input: 2,
    cachedInput: 0.2,
    output: 12,
  });
  assert.equal(estimateTokenCostMicros({
    model: "gpt-5.6-luna",
    inputTokens: 1_000,
    cachedInputTokens: 600,
    outputTokens: 500,
  }), 692);
});

test("reserves enough budget for the bounded two-call explanation flow", () => {
  assert.equal(requestReservationMicros("gpt-5.6-luna"), 25_000);
  assert.equal(requestReservationMicros("gpt-5.6-terra"), 30_500);
  assert.equal(requestReservationMicros("gpt-5.6"), 76_250);
  assert.equal(requestReservationMicros("gpt-5.6-sol"), 76_250);
  assert.equal(requestReservationMicros("gpt-6-luna"), 25_000);
});

test("can apply the conservative input-rate reservation margin", () => {
  assert.equal(estimateTokenCostMicros({
    model: "gpt-5.6",
    inputTokens: 1_000,
    outputTokens: 500,
    inputRateMultiplier: 1.25,
  }), 21_250);
});

test("a comparison rate cannot enable a model in production", () => {
  assert.deepEqual(modelTokenRatesUsdPerMillion("gpt-6-luna"), { input:0.1, cachedInput:0.01, output:0.5 });
  assert.equal(isApprovedOpenAIModel("gpt-6-luna"), false);
});

test("charge each token once including cache writes and reject impossible splits", () => {
  const counts = { model:"gpt-5.6-luna", inputTokens:1000, cachedInputTokens:300,
    cacheWriteTokens:400, longCacheWriteTokens:100, outputTokens:50 };
  // 300 ordinary + 300 reads + 300 short writes + 100 long writes + 50 outputs.
  assert.equal(estimateTokenCostMicros(counts), 60+6+75+50+60);
  for (const patch of [{cachedInputTokens:601}, {cacheWriteTokens:-1}, {longCacheWriteTokens:401},
    {inputTokens:NaN}, {outputTokens:1.5}, {inputRateMultiplier:0.5}]) {
    assert.throws(() => estimateTokenCostMicros({ ...counts, ...patch }), RangeError);
  }
  assert.equal(estimateTokenCostMicros({inputTokens:3,outputTokens:2}),3);
});
