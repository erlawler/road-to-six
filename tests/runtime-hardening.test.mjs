import { footballContentHash } from "../lib/football-sources.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test, { mock } from "node:test";
import { MODEL_VERSION } from "../lib/forecast.mjs";

const snapshot = JSON.parse(await readFile(new URL("../app/data/nfl-snapshot.json", import.meta.url), "utf8"));
const testGame = snapshot.schedule.find((game) => game.status === "scheduled" && game.kickoffAt && Date.parse(game.kickoffAt) > Date.parse(snapshot.season.verifiedAt));

const env = {
  THE_ODDS_API_KEY: "test-key",
  ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) },
};
test.beforeEach(() => { mock.timers.reset(); mock.timers.enable({ apis: ["Date"], now: Date.parse(snapshot.manifest.reviewedAt ?? snapshot.manifest.inputs.roster.retrievedBetween.end) + 60_000 }); });
test.afterEach(() => mock.timers.reset());

const ctx = { waitUntil() {}, passThroughOnException() {} };

async function loadWorker(label) {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set(label, `${process.pid}-${Date.now()}-${Math.random()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker;
}

function createD1(options = {}) {
  const calls = [];
  const ledgerRows = [];
  const reconciliations = [];
  const balances = new Map(Object.entries(options.budgetBalances ?? {}));
  const state = {
    rateAllowed: options.rateAllowed ?? true,
    reserveAllowed: options.reserveAllowed ?? true,
    spentMicros: options.spentMicros ?? 0,
    oddsLeaseAllowed: options.oddsLeaseAllowed ?? true,
    oddsControlUnavailable: options.oddsControlUnavailable ?? false,
  };

  const db = {
    prepare(sql) {
      let values = [];
      const statement = {
        bind(...nextValues) {
          values = nextValues;
          return statement;
        },
        async first() {
          calls.push({ operation: "first", sql, values });
          if (sql.includes("FROM football_state")) return options.footballSnapshot ? { payload: JSON.stringify(options.footballSnapshot), content_hash: await footballContentHash(options.footballSnapshot), data_version: options.footballSnapshot.dataVersion } : null;
          if (sql.includes("FROM odds_cache")) return null;
          if (sql.includes("INSERT INTO ai_rate_limit_window")) {
            return state.rateAllowed ? { request_count: 1 } : null;
          }
          if (sql.includes("INSERT INTO odds_refresh_control")) {
            if (state.oddsControlUnavailable) throw new Error("refresh control unavailable");
            return state.oddsLeaseAllowed ? { lease_token: values[1] } : null;
          }
          if (sql.includes("FROM odds_refresh_control")) {
            return {
              lease_expires_at: Date.now() + 15_000,
              cooldown_until: Date.now() + 60_000,
            };
          }
          if (sql.includes("INSERT INTO ai_monthly_budget")) {
            if (!state.reserveAllowed) return null;
            balances.set(values[0], (balances.get(values[0]) ?? 0) + values[1]);
            return { month: values[0] };
          }
          if (sql.includes("FROM ai_monthly_budget")) {
            return {
              month: values[0] ?? "2026-07",
              estimated_spend_micros: state.spentMicros,
              usage_micros: options.usageMicros ?? 0,
              rate_adjustment_micros: options.adjustmentMicros ?? 0,
              request_count: 1,
              input_tokens: 0,
              output_tokens: 0,
              updated_at: "2026-08-03T09:12:39.000Z",
            };
          }
          return null;
        },
        async run() {
          calls.push({ operation: "run", sql, values });
          if (state.oddsControlUnavailable && sql.includes("odds_refresh_control")) {
            throw new Error("refresh control unavailable");
          }
          if (sql.includes("UPDATE ai_monthly_budget")) {
            reconciliations.push(values);
            const changes = options.reconcileChanges ?? (balances.has(values[5]) ? 1 : 0);
            if (changes === 1) {
              balances.set(values[5], Math.max(0, balances.get(values[5]) + values[0]));
            }
            return { success: true, meta: { changes } };
          }
          if (sql.includes("INSERT INTO ai_run_ledger")) {
            ledgerRows.push(values);
          }
          return { success: true };
        },
      };
      return statement;
    },
  };

  return { db, calls, ledgerRows, reconciliations, balances };
}

function forecastRequest(headers = {}, quarterback = 50) {
  return new Request("http://localhost/api/forecast", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...headers,
    },
    body: JSON.stringify({
      gameId: testGame.id,
      controls: {
        quarterback,
        lamb: 100,
        pickens: 100,
        williams: 100,
        defense: 100,
        opponentStar: 100,
      },
    }),
  });
}

test("unchanged and omitted controls cannot spend, reserve, throttle or refresh a market", async t => {
  const app = await loadWorker("no-ranking-choice");
  const d1 = createD1({ rateAllowed:false, reserveAllowed:false });
  const provider = t.mock.method(globalThis, "fetch", async () => { throw Error("Unexpected network access"); });
  for (const request of [forecastRequest({},100), new Request("http://localhost/api/forecast", {
    method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify({gameId:testGame.id}),
  })]) {
    const response = await app.fetch(request, { ...env, DB:d1.db, OPENAI_API_KEY:"test-key" }, ctx);
    assert.equal(response.status,200);
    const result = await response.json();
    assert.equal(result.explanation.mode, "deterministic");
    assert.equal(result.forecast.scenarioDelta, 0);
    assert.equal(result.reliability.fallbackReasonCode, null);
    assert.equal(result.reliability.estimatedCostUsd, 0);
    assert.equal(result.accounting, "none");
  }
  assert.equal(provider.mock.callCount(),0);
  assert.ok(d1.calls.every(call => call.operation === "first" && call.sql.includes("FROM football_state")));
});

function firstAIResponse(options = {}) {
  const payload = {
    status: "completed",
    output: options.output ?? [{
      type: "function_call",
      call_id: "forecast-call-1",
      name: "get_forecast",
      arguments: "{}",
    }],
  };
  if (options.includeUsage !== false) {
    payload.usage = options.usage ?? {
      input_tokens: 100,
      output_tokens: 20,
    };
  }
  return Response.json(payload);
}

function groundedAIResponse(requestBody, options = {}) {
  const toolOutput = requestBody.input.find(
    (item) => item.type === "function_call_output",
  );
  const contract = JSON.parse(toolOutput.output);
  const explanation = requestBody.text.format.name === "forecast_selection" ? {
    comparisonEvidenceIds: ["baseline_change", "control_quarterback"],
  } : {
    summary: options.summary
      ?? "The governed forecast remains an educational probability.",
    drivers: contract.forecast.drivers,
    uncertainty: contract.forecast.uncertainty,
    disclaimer: options.disclaimer
      ?? "Educational analytics only. This product does not recommend a bet or stake.",
    probability: contract.forecast.probability,
    modelVersion: contract.forecast.modelVersion,
    sourceUpdatedAt: contract.sourceUpdatedAt,
    comparisonEvidenceIds: ["baseline_change"],
  };
  if (options.extraOutput) Object.assign(explanation, options.extraOutput);
  const payload = {
    status: "completed",
    output: [{
      type: "message",
      content: [{
        type: "output_text",
        text: JSON.stringify(explanation),
      }],
    }],
  };
  if (options.includeUsage !== false) {
    payload.usage = options.usage ?? {
      input_tokens: 200,
      output_tokens: 40,
    };
  }
  return Response.json(payload);
}

test("completed, started and unconfirmed games are rejected before any provider or ledger call", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; throw new Error("No provider call allowed"); };
  const d1 = createD1();
  try {
    const worker = await loadWorker("not-upcoming");
    for (const [id, now] of [["2026_01_DAL_NYG", "2026-10-05T23:00:00Z"], ["2026_05_TB_DAL", "2026-10-09T00:15:00Z"], ["2026_18_DAL_WAS", "2026-10-05T23:00:00Z"]]) {
      mock.timers.reset();
      mock.timers.enable({ apis: ["Date"], now: Date.parse(now) });
      const request = forecastRequest();
      const body = await request.json();
      const response = await worker.fetch(new Request(request.url, { method: "POST", headers: request.headers, body: JSON.stringify({ ...body, gameId: id }) }), { ...env, DB: d1.db, OPENAI_API_KEY: "test-key" }, ctx);
      const result = await response.json();
      assert.equal(response.status, 409);
      assert.equal(result.reliability.mode, "rejected");
      assert.equal(result.reliability.fallbackReasonCode, "game_not_upcoming");
      assert.equal(result.reliability.estimatedCostUsd, 0);
      mock.timers.reset();
    }
    assert.equal(calls, 0);
    assert.ok(d1.calls.every((call) => call.operation === "first" && call.sql.includes("FROM football_state")));
  } finally { globalThis.fetch = originalFetch; mock.timers.reset(); }
});

test("reconciles a request to its reserved month when the provider finishes after UTC rollover", async () => {
  const originalFetch = globalThis.fetch;
  mock.timers.reset();
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-09-30T23:59:59Z") });
  const current = structuredClone(snapshot);
  current.asOf = current.manifest.validatedAt = "2026-09-30";
  current.manifest.reviewedAt = "2026-09-30T20:00:00Z";
  current.season.verifiedAt = "2026-09-30T20:00:00Z";
  for (const input of Object.values(current.manifest.inputs)) Object.assign(input, { sourceUpdatedAt: "2026-09-30T19:00:00Z", retrievedBetween: { start: "2026-09-30T19:30:00Z", end: "2026-09-30T19:31:00Z" } });
  for (const game of current.schedule.filter((game) => game.date > current.asOf)) Object.assign(game, { status: "scheduled", cowboysScore: null, opponentScore: null });
  const d1 = createD1({ budgetBalances: { "2026-10": 200_000 }, footballSnapshot: current });
  let providerCalls = 0;
  globalThis.fetch = async (_input, init) => {
    providerCalls += 1;
    if (providerCalls === 1) return firstAIResponse();
    mock.timers.setTime(Date.parse("2026-10-01T00:00:01Z"));
    return groundedAIResponse(JSON.parse(init.body));
  };
  try {
    const worker = await loadWorker("month-rollover");
    const response = await worker.fetch(forecastRequest(), {
      ...env, DB: d1.db, OPENAI_API_KEY: "test-key",
    }, ctx);
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(payload.reliability.mode, "ai");
    assert.equal(providerCalls, 2);
    assert.equal(d1.reconciliations[0][5], "2026-09");
    assert.equal(d1.reconciliations[0][3], 132);
    assert.equal(d1.balances.get("2026-09"), 132);
    assert.equal(d1.balances.get("2026-10"), 200_000);
    assert.equal(payload.reliability.estimatedCostUsd, 0.000132);
  } finally {
    globalThis.fetch = originalFetch;
    mock.timers.reset();
  }
});

test("keeps the conservative reservation in the receipt when reconciliation changes no row", async () => {
  const originalFetch = globalThis.fetch;
  const d1 = createD1({ reconcileChanges: 0 });
  let providerCalls = 0;
  globalThis.fetch = async (_input, init) => {
    providerCalls += 1;
    return providerCalls === 1 ? firstAIResponse() : groundedAIResponse(JSON.parse(init.body));
  };
  try {
    const worker = await loadWorker("zero-row-reconciliation");
    const response = await worker.fetch(forecastRequest(), {
      ...env, DB: d1.db, OPENAI_API_KEY: "test-key",
    }, ctx);
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(payload.reliability.mode, "ai");
    assert.equal(payload.reliability.estimatedCostUsd, 0.025);
    assert.equal(d1.balances.get(d1.reconciliations[0][5]), 25_000);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("rejects malformed controls before rate, budget, market, or provider work", async (t) => {
  const originalFetch = globalThis.fetch;
  let providerCalls = 0;
  globalThis.fetch = async () => { providerCalls += 1; throw new Error("Unexpected provider call"); };
  try {
    const worker = await loadWorker("invalid-control-types");
    for (const controls of [
      null, [], "100", 100,
      { quarterback: { toString: null } },
      { quarterback: [] },
      { quarterback: null },
      { quarterback: "50" },
      { quarterback: true },
      { lamb: {}, receiver: 100 },
    ]) {
      await t.test(JSON.stringify(controls), async () => {
        const d1 = createD1();
        const request = new Request("http://localhost/api/forecast", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ gameId: testGame.id, controls }),
        });
        const response = await worker.fetch(request, { ...env, DB: d1.db, OPENAI_API_KEY: "test-key" }, ctx);
        const payload = await response.json();
        assert.equal(response.status, 400);
        assert.equal(payload.reliability.mode, "rejected");
        assert.equal(payload.reliability.fallbackReasonCode, "invalid_controls");
        assert.equal(payload.reliability.estimatedCostUsd, 0);
        assert.equal(d1.calls.length, 0);
      });
    }
    assert.equal(providerCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("defaults omitted controls and clamps finite numeric scenario values", async () => {
  const worker = await loadWorker("numeric-control-bounds");
  for (const controls of [undefined, { quarterback: -20, lamb: 120, defense: 25.5 }]) {
    const response = await worker.fetch(new Request("http://localhost/api/forecast", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ gameId: testGame.id, controls }),
    }), { ...env, DB: createD1().db }, ctx);
    const payload = await response.json();
    assert.equal(response.status, 200);
    const evidence = payload.forecast.drivers.find((driver) => driver.label === "Scenario contribution").evidence;
    assert.match(evidence, controls ? /Dak Prescott 0%/ : /Dak Prescott 100%/);
    assert.match(evidence, /CeeDee Lamb 100%/);
    assert.match(evidence, controls ? /defensive core 25\.5%/ : /defensive core 100%/);
  }
});

test("fails closed without shared D1 odds refresh control", async () => {
  const originalFetch = globalThis.fetch;
  let vendorCalls = 0;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.startsWith("https://api.the-odds-api.com/")) vendorCalls += 1;
    return originalFetch(input, init);
  };

  try {
    const worker = await loadWorker("no-shared-odds-refresh-control");
    const response = await worker.fetch(new Request("http://localhost/api/odds"), env, ctx);
    const payload = await response.json();

    assert.equal(response.status, 503);
    assert.equal(payload.status, "refresh_control_unavailable");
    assert.match(payload.message, /bundled nflverse market snapshot/i);
    assert.equal(Number(response.headers.get("retry-after")) > 0, true);
    assert.equal(vendorCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("throttles repeated refresh attempts after an upstream failure", async () => {
  const originalFetch = globalThis.fetch;
  let vendorCalls = 0;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (!url.startsWith("https://api.the-odds-api.com/")) {
      return originalFetch(input, init);
    }
    vendorCalls += 1;
    return new Response(null, { status: 503 });
  };

  try {
    const worker = await loadWorker("failed-odds-refresh");
    const d1 = createD1();
    const first = await worker.fetch(
      new Request("http://localhost/api/odds"),
      { ...env, DB: d1.db },
      ctx,
    );
    const second = await worker.fetch(
      new Request("http://localhost/api/odds"),
      { ...env, DB: d1.db },
      ctx,
    );
    const secondPayload = await second.json();

    assert.equal(first.status, 502);
    assert.equal(second.status, 429);
    assert.equal(vendorCalls, 1);
    assert.equal(secondPayload.status, "refresh_throttled");
    assert.equal(Number(second.headers.get("retry-after")) > 0, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("uses a shared D1 lease before starting an odds refresh", async () => {
  const originalFetch = globalThis.fetch;
  const d1 = createD1();
  let vendorCalls = 0;
  globalThis.fetch = async (input, init) => {
    if (!String(input).startsWith("https://api.the-odds-api.com/")) {
      return originalFetch(input, init);
    }
    vendorCalls += 1;
    return Response.json([]);
  };

  try {
    const worker = await loadWorker("shared-odds-refresh-lease");
    const response = await worker.fetch(
      new Request("http://localhost/api/odds"),
      { ...env, DB: d1.db },
      ctx,
    );
    const payload = await response.json();

    assert.equal(response.status, 200);
    assert.equal(payload.source, "The Odds API");
    assert.equal(vendorCalls, 1);
    assert.equal(
      d1.calls.some((call) => call.sql.includes("INSERT INTO odds_refresh_control")),
      true,
    );
    assert.equal(
      d1.calls.some((call) => call.sql.includes("UPDATE odds_refresh_control")),
      true,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("does not call the odds provider when another isolate holds the D1 lease", async () => {
  const originalFetch = globalThis.fetch;
  const d1 = createD1({ oddsLeaseAllowed: false });
  let vendorCalls = 0;
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith("https://api.the-odds-api.com/")) {
      vendorCalls += 1;
    }
    return originalFetch(input, init);
  };

  try {
    const worker = await loadWorker("shared-odds-refresh-throttle");
    const response = await worker.fetch(
      new Request("http://localhost/api/odds"),
      { ...env, DB: d1.db },
      ctx,
    );
    const payload = await response.json();

    assert.equal(response.status, 429);
    assert.equal(payload.status, "refresh_throttled");
    assert.equal(Number(response.headers.get("retry-after")) > 0, true);
    assert.equal(vendorCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("does not call the odds provider when shared refresh control is unavailable", async () => {
  const originalFetch = globalThis.fetch;
  const d1 = createD1({ oddsControlUnavailable: true });
  let vendorCalls = 0;
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith("https://api.the-odds-api.com/")) {
      vendorCalls += 1;
    }
    return originalFetch(input, init);
  };

  try {
    const worker = await loadWorker("unavailable-shared-odds-refresh-control");
    const response = await worker.fetch(
      new Request("http://localhost/api/odds"),
      { ...env, DB: d1.db },
      ctx,
    );
    const payload = await response.json();

    assert.equal(response.status, 503);
    assert.equal(payload.status, "refresh_control_unavailable");
    assert.match(payload.message, /bundled nflverse market snapshot/i);
    assert.equal(vendorCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("enforces the forecast body limit when Content-Length is absent", async () => {
  const worker = await loadWorker("bounded-forecast-body");
  const d1 = createD1();
  const oversizedBody = new TextEncoder().encode("x".repeat(8_193));
  const request = new Request("http://localhost/api/forecast", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(oversizedBody);
        controller.close();
      },
    }),
    duplex: "half",
  });

  assert.equal(request.headers.get("content-length"), null);
  const response = await worker.fetch(request, { ...env, DB: d1.db }, ctx);
  const payload = await response.json();

  assert.equal(response.status, 413);
  assert.equal(payload.error, "Request body is too large");
  assert.equal(payload.reliability.mode, "rejected");
  assert.equal(payload.reliability.fallbackReasonCode, "request_body_too_large");
  assert.equal(d1.ledgerRows.length, 0);
  assert.equal(
    d1.calls.some((call) => call.sql.includes("INSERT INTO ai_run_ledger")),
    false,
  );
});

test("rejects invalid JSON without writing to the per-run ledger", async () => {
  const worker = await loadWorker("invalid-json-no-ledger");
  const d1 = createD1();
  const response = await worker.fetch(
    new Request("http://localhost/api/forecast", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{",
    }),
    { ...env, DB: d1.db },
    ctx,
  );
  const payload = await response.json();

  assert.equal(response.status, 400);
  assert.equal(payload.reliability.mode, "rejected");
  assert.equal(payload.reliability.fallbackReasonCode, "invalid_json");
  assert.equal(d1.ledgerRows.length, 0);
  assert.equal(d1.calls.length, 0);
});

test("rejects a literal null JSON body with the typed reliability receipt", async () => {
  const worker = await loadWorker("null-json-body");
  const d1 = createD1();
  const response = await worker.fetch(
    new Request("http://localhost/api/forecast", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "null",
    }),
    { ...env, DB: d1.db },
    ctx,
  );
  const payload = await response.json();

  assert.equal(response.status, 400);
  assert.equal(payload.error, "Invalid JSON body");
  assert.equal(payload.reliability.mode, "rejected");
  assert.equal(payload.reliability.fallbackReasonCode, "invalid_json");
  assert.equal(d1.calls.length, 0);
});

test("returns a validated AI reliability receipt and privacy-safe ledger row", async () => {
  const originalFetch = globalThis.fetch;
  const d1 = createD1();
  let aiCalls = 0;
  globalThis.fetch = async (input, init) => {
    if (!String(input).startsWith("https://api.openai.com/")) {
      return originalFetch(input, init);
    }
    aiCalls += 1;
    assert.equal(init.redirect, "manual");
    assert.ok(init.signal instanceof AbortSignal);
    const requestBody = JSON.parse(init.body);
    return aiCalls === 1
      ? firstAIResponse({
        usage: {
          input_tokens: 100,
          input_tokens_details: { cached_tokens: 40 },
          output_tokens: 20,
        },
      })
      : groundedAIResponse(requestBody, {
        usage: {
          input_tokens: 200,
          input_tokens_details: { cached_tokens: 100 },
          output_tokens: 40,
        },
      });
  };

  try {
    const worker = await loadWorker("ai-reliability-success");
    const response = await worker.fetch(
      forecastRequest({
        "cf-connecting-ip": "203.0.113.42",
        "user-agent": "private-test-agent",
      }),
      {
        ...env,
        DB: d1.db,
        OPENAI_API_KEY: "server-side-test-key",
        OPENAI_MODEL: "gpt-5.6-luna",
      },
      ctx,
    );
    const payload = await response.json();

    assert.equal(response.status, 200);
    assert.equal(payload.explanation.mode, "ai");
    assert.equal(
      payload.explanation.summary,
      `The governed forecast assigns Dallas a ${(payload.forecast.probability * 100).toFixed(1)}% win probability against ${testGame.opponentName}.`,
    );
    assert.equal(
      payload.explanation.disclaimer,
      "Educational analytics only. This product does not recommend a bet or stake.",
    );
    assert.equal(payload.fallbackReason, undefined);
    assert.equal(payload.budget, undefined);
    assert.deepEqual(
      Object.keys(payload.reliability).sort(),
      [
        "contractVersion",
        "estimatedCostUsd",
        "evalVersion",
        "fallbackReasonCode",
        "forecastVersion",
        "inputTokens",
        "latencyMs",
        "mode",
        "model",
        "outputTokens",
        "promptVersion",
        "requestId",
        "sourceUpdatedAt",
        "validationStatus",
      ].sort(),
    );
    assert.equal(payload.reliability.mode, "ai");
    assert.equal(payload.reliability.validationStatus, "passed");
    assert.equal(payload.accounting, "usage");
    assert.equal(payload.reliability.fallbackReasonCode, null);
    assert.equal(payload.reliability.inputTokens, 300);
    assert.equal(payload.reliability.outputTokens, 60);
    assert.equal(payload.reliability.estimatedCostUsd, 0.000107);
    assert.equal(payload.reliability.promptVersion, "forecast-selection-prompt-v1.0.0");
    assert.equal(payload.reliability.contractVersion, "forecast-selection-contract-v1.0.0");
    assert.equal(payload.explanation.probability, payload.forecast.probability);
    assert.equal(payload.explanation.sourceUpdatedAt, testGame.sourceUpdatedAt);
    assert.deepEqual(payload.explanation.drivers, payload.forecast.drivers);
    assert.deepEqual(payload.explanation.uncertainty, payload.forecast.uncertainty);
    assert.deepEqual(payload.explanation.comparisonEvidenceIds, ["baseline_change", "control_quarterback"]);
    assert.equal(payload.reliability.forecastVersion, MODEL_VERSION);
    assert.equal(payload.reliability.sourceUpdatedAt, testGame.sourceUpdatedAt);
    assert.equal(aiCalls, 2);
    assert.equal(d1.reconciliations.length, 1);
    assert.equal(d1.ledgerRows.length, 1);
    assert.equal(
      d1.calls.some((call) => call.sql.includes("idx_ai_run_ledger_created_at")),
      true,
    );
    assert.equal(
      d1.calls.some((call) => (
        call.sql.includes("DELETE FROM ai_rate_limit_window WHERE expires_at <= ?")
      )),
      true,
    );
    const persistedValues = d1.calls.flatMap((call) => call.values);
    assert.equal(persistedValues.includes("203.0.113.42"), false);
    assert.equal(persistedValues.includes("private-test-agent"), false);
    assert.equal(
      d1.calls.some((call) => /(?:ip_address|client_ip|user_agent|prompt_text|response_body)/i.test(call.sql)),
      false,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("both provider responses charge cache writes once and preserve holds on inconsistent splits", async t => {
  const worker = await loadWorker("cache-write-costs");
  for (const [details, expected, accounting] of [
    [{ cached_tokens:40, cache_write_tokens:40, cache_write_tokens_details:{ttl_30m_tokens:20,ttl_12h_tokens:20} }, 136, "usage"],
    [{ cached_tokens:80, cache_write_tokens:150 }, 25000, "reserve"],
    [{ cache_write_tokens:50, cache_write_tokens_details:{ttl_30m_tokens:20,ttl_12h_tokens:20} }, 25000, "reserve"],
    [{ cache_write_tokens:-1 }, 25000, "reserve"],
  ]) {
    const d1 = createD1();
    const provider = t.mock.method(globalThis,"fetch",async (_url, init) => {
      const body = JSON.parse(init.body);
      return body.tools ? firstAIResponse({ usage:{input_tokens:100, output_tokens:20,
        input_tokens_details:{cache_write_tokens:80}} })
        : groundedAIResponse(body,{usage:{input_tokens:200, output_tokens:40, input_tokens_details:details}});
    });
    const response = await worker.fetch(forecastRequest(), { ...env, DB:d1.db, OPENAI_API_KEY:"test-key" }, ctx);
    const result = await response.json();
    assert.equal(result.accounting, accounting);
    assert.equal(result.reliability.estimatedCostUsd, expected / 1e6);
    assert.equal(d1.reconciliations[0][3], accounting === "usage" ? expected : 0);
    provider.mock.restore();
  }
});

test("Luna accepts only grounded IDs and never retries a malformed answer", async t => {
  const worker = await loadWorker("id-only-negative");
  for (const extraOutput of [
    {probability:0.5}, {summary:"Do something else"}, {sourceUpdatedAt:"yesterday"}, {drivers:[]},
    {comparisonEvidenceIds:["control_quarterback"]}, {comparisonEvidenceIds:["baseline_change","baseline_change"]},
    {comparisonEvidenceIds:["baseline_change","control_lamb"]}, {comparisonEvidenceIds:null},
    {comparisonEvidenceIds:["baseline_change","control_quarterback","market_weight","sensitivity_limits"]},
  ]) {
    const d1 = createD1();
    const calls = [];
    const provider = t.mock.method(globalThis, "fetch", async (_url,init) => {
      const body = JSON.parse(init.body);
      calls.push(body);
      return body.tools ? firstAIResponse() : groundedAIResponse(body, {extraOutput});
    });
    const response = await worker.fetch(forecastRequest(), { ...env, DB:d1.db, OPENAI_API_KEY:"fixture" }, ctx);
    const result = await response.json();
    assert.equal(result.explanation.mode, "deterministic");
    assert.equal(result.reliability.fallbackReasonCode,"output_validation_failed");
    assert.equal(result.accounting,"usage");
    assert.equal(calls.length,2);
    assert.ok(calls.every(body => body.store === false && body.model === "gpt-5.6-luna"));
    assert.equal(calls[0].tool_choice.name, "get_forecast");
    assert.equal(calls[1].max_output_tokens, 300);
    const format = calls[1].text.format;
    assert.equal(format.strict,true);
    assert.equal(format.schema.additionalProperties,false);
    assert.deepEqual(Object.keys(format.schema.properties),["comparisonEvidenceIds"]);
    const tool = JSON.parse(calls[1].input.find(item => item.type === "function_call_output").output);
    assert.deepEqual(format.schema.properties.comparisonEvidenceIds.items.enum,tool.comparisonEvidence.map(item=>item.id));
    assert.deepEqual(result.forecast,tool.forecast);
    provider.mock.restore();
  }
});

test("the full contract rejects a numeric string from the provider response", async () => {
  const originalFetch = globalThis.fetch;
  const d1 = createD1();
  let aiCalls = 0;
  globalThis.fetch = async (input, init) => {
    if (!String(input).startsWith("https://api.openai.com/")) {
      return originalFetch(input, init);
    }
    aiCalls += 1;
    const requestBody = JSON.parse(init.body);
    return aiCalls === 1
      ? firstAIResponse()
      : groundedAIResponse(requestBody, {
        extraOutput: { probability: "0.55" },
      });
  };

  try {
    const worker = await loadWorker("reject-provider-numeric-string");
    const response = await worker.fetch(
      forecastRequest(),
      {
        ...env,
        DB: d1.db,
        OPENAI_API_KEY: "server-side-test-key",
        OPENAI_MODEL: "gpt-5.6-terra",
      },
      ctx,
    );
    const payload = await response.json();

    assert.equal(response.status, 200);
    assert.equal(payload.explanation.mode, "deterministic");
    assert.equal(payload.reliability.validationStatus, "failed");
    assert.equal(payload.reliability.fallbackReasonCode, "output_validation_failed");
    assert.equal(payload.reliability.estimatedCostUsd, 0.001320);
    assert.equal(aiCalls, 2);
    assert.equal(d1.reconciliations.length, 1);
    assert.equal(d1.ledgerRows.length, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("the full contract replaces provider-authored betting language with canonical server copy", async (t) => {
  const providerSummaries = [
    "Dallas is the side to support tonight.",
    "Dallas is the pick at -2.5.",
    "I like Dallas on the moneyline.",
    "Go with Dallas to cover.",
    "Ride with the Cowboys tonight.",
  ];

  for (const providerSummary of providerSummaries) {
    await t.test(providerSummary, async () => {
      const originalFetch = globalThis.fetch;
      const d1 = createD1();
      let aiCalls = 0;
      globalThis.fetch = async (input, init) => {
        if (!String(input).startsWith("https://api.openai.com/")) {
          return originalFetch(input, init);
        }
        aiCalls += 1;
        const requestBody = JSON.parse(init.body);
        return aiCalls === 1
          ? firstAIResponse()
          : groundedAIResponse(requestBody, {
            summary: providerSummary,
            disclaimer: "Consider this before placing a wager.",
            extraOutput: { recommendation: providerSummary },
          });
      };

      try {
        const worker = await loadWorker(`canonical-ai-copy-${providerSummary}`);
        const response = await worker.fetch(
          forecastRequest(),
          {
            ...env,
            DB: d1.db,
            OPENAI_API_KEY: "server-side-test-key",
            OPENAI_MODEL: "gpt-5.6-terra",
          },
          ctx,
        );
        const payload = await response.json();

        assert.equal(response.status, 200);
        assert.equal(payload.explanation.mode, "ai");
        assert.equal(
          payload.explanation.summary,
          `The governed forecast assigns Dallas a ${(payload.forecast.probability * 100).toFixed(1)}% win probability against ${testGame.opponentName}.`,
        );
        assert.equal(payload.explanation.summary.includes(providerSummary), false);
        assert.equal(JSON.stringify(payload.explanation).includes(providerSummary), false);
        assert.equal("recommendation" in payload.explanation, false);
        assert.equal(
          payload.explanation.disclaimer,
          "Educational analytics only. This product does not recommend a bet or stake.",
        );
        assert.equal(aiCalls, 2);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  }
});

test("retains the full reservation when provider usage is missing or invalid", async (t) => {
  const scenarios = [
    {
      name: "missing usage",
      firstResponse: () => firstAIResponse({ includeUsage: false }),
      secondResponse: (requestBody) => groundedAIResponse(requestBody),
      expectedInputTokens: 200,
      expectedOutputTokens: 40,
    },
    {
      name: "invalid usage",
      firstResponse: () => firstAIResponse(),
      secondResponse: (requestBody) => groundedAIResponse(requestBody, {
        usage: {
          input_tokens: -1,
          output_tokens: "40",
        },
      }),
      expectedInputTokens: 100,
      expectedOutputTokens: 20,
    },
  ];

  for (const scenario of scenarios) {
    await t.test(scenario.name, async () => {
      const originalFetch = globalThis.fetch;
      const d1 = createD1();
      let aiCalls = 0;
      globalThis.fetch = async (input, init) => {
        if (!String(input).startsWith("https://api.openai.com/")) {
          return originalFetch(input, init);
        }
        aiCalls += 1;
        const requestBody = JSON.parse(init.body);
        return aiCalls === 1
          ? scenario.firstResponse()
          : scenario.secondResponse(requestBody);
      };

      try {
        const worker = await loadWorker(`uncertain-provider-usage-${scenario.name}`);
        const response = await worker.fetch(
          forecastRequest(),
          {
            ...env,
            DB: d1.db,
            OPENAI_API_KEY: "server-side-test-key",
            OPENAI_MODEL: "gpt-5.6-luna",
          },
          ctx,
        );
        const payload = await response.json();

        assert.equal(response.status, 200);
        assert.equal(payload.explanation.mode, "ai");
        assert.equal(payload.reliability.validationStatus, "passed");
        assert.equal(payload.accounting, "reserve");
        assert.equal(payload.reliability.inputTokens, scenario.expectedInputTokens);
        assert.equal(payload.reliability.outputTokens, scenario.expectedOutputTokens);
        assert.equal(payload.reliability.estimatedCostUsd, 0.025);
        assert.equal(aiCalls, 2);
        assert.equal(d1.reconciliations.length, 1);
        assert.equal(d1.reconciliations[0][0], 0);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  }
});

test("retains the full reservation for invalid HTTP 200 provider JSON", async (t) => {
  const scenarios = [
    { name: "null", payload: null },
    { name: "array", payload: [] },
    { name: "primitive", payload: "unexpected" },
  ];

  for (const scenario of scenarios) {
    await t.test(scenario.name, async () => {
      const originalFetch = globalThis.fetch;
      const d1 = createD1();
      let aiCalls = 0;
      globalThis.fetch = async (input, init) => {
        if (!String(input).startsWith("https://api.openai.com/")) {
          return originalFetch(input, init);
        }
        aiCalls += 1;
        return Response.json(scenario.payload);
      };

      try {
        const worker = await loadWorker(`invalid-provider-json-${scenario.name}`);
        const response = await worker.fetch(
          forecastRequest(),
          {
            ...env,
            DB: d1.db,
            OPENAI_API_KEY: "server-side-test-key",
            OPENAI_MODEL: "gpt-5.6-luna",
          },
          ctx,
        );
        const payload = await response.json();

        assert.equal(response.status, 200);
        assert.equal(payload.explanation.mode, "deterministic");
        assert.equal(payload.reliability.fallbackReasonCode, "provider_unavailable");
        assert.equal(payload.reliability.inputTokens, 0);
        assert.equal(payload.reliability.outputTokens, 0);
        assert.equal(payload.reliability.estimatedCostUsd, 0.025);
        assert.equal(aiCalls, 1);
        assert.equal(d1.reconciliations.length, 1);
        assert.equal(d1.reconciliations[0][0], 0);
        assert.equal(d1.ledgerRows.length, 1);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  }
});

test("requires exactly one empty get_forecast function call", async (t) => {
  const validCall = {
    type: "function_call",
    call_id: "forecast-call-1",
    name: "get_forecast",
    arguments: "{}",
  };
  const scenarios = [
    {
      name: "multiple calls",
      output: [
        validCall,
        { ...validCall, call_id: "forecast-call-2" },
      ],
    },
    {
      name: "wrong tool name",
      output: [{ ...validCall, name: "get_market" }],
    },
    {
      name: "blank call id",
      output: [{ ...validCall, call_id: "   " }],
    },
    {
      name: "nonempty arguments",
      output: [{ ...validCall, arguments: "{\"extra\":true}" }],
    },
  ];

  for (const scenario of scenarios) {
    await t.test(scenario.name, async () => {
      const originalFetch = globalThis.fetch;
      const d1 = createD1();
      let aiCalls = 0;
      globalThis.fetch = async (input, init) => {
        if (!String(input).startsWith("https://api.openai.com/")) {
          return originalFetch(input, init);
        }
        aiCalls += 1;
        return firstAIResponse({ output: scenario.output });
      };

      try {
        const worker = await loadWorker(`tool-contract-${scenario.name}`);
        const response = await worker.fetch(
          forecastRequest(),
          {
            ...env,
            DB: d1.db,
            OPENAI_API_KEY: "server-side-test-key",
            OPENAI_MODEL: "gpt-5.6-luna",
          },
          ctx,
        );
        const payload = await response.json();

        assert.equal(response.status, 200);
        assert.equal(payload.explanation.mode, "deterministic");
        assert.equal(payload.reliability.fallbackReasonCode, "tool_contract_violation");
        assert.equal(payload.reliability.validationStatus, "failed");
        assert.equal(aiCalls, 1);
        assert.equal(d1.reconciliations.length, 1);
        assert.equal(d1.ledgerRows.length, 1);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  }
});

test("uses a typed fallback without a provider call for an unsupported model", async () => {
  const originalFetch = globalThis.fetch;
  const d1 = createD1();
  let aiCalls = 0;
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith("https://api.openai.com/")) aiCalls += 1;
    return originalFetch(input, init);
  };

  try {
    const worker = await loadWorker("unsupported-openai-model");
    const response = await worker.fetch(
      forecastRequest(),
      {
        ...env,
        DB: d1.db,
        OPENAI_API_KEY: "server-side-test-key",
        OPENAI_MODEL: "gpt-5.6-luna-preview",
      },
      ctx,
    );
    const payload = await response.json();

    assert.equal(response.status, 200);
    assert.equal(payload.explanation.mode, "deterministic");
    assert.equal(payload.reliability.model, "gpt-5.6-luna-preview");
    assert.equal(payload.accounting, "none");
    assert.equal(payload.reliability.fallbackReasonCode, "unsupported_model");
    assert.equal(aiCalls, 0);
    assert.equal(
      d1.calls.some((call) => call.sql.includes("INSERT INTO ai_rate_limit_window")),
      true,
    );
    assert.equal(
      d1.calls.some((call) => call.sql.includes("INSERT INTO ai_monthly_budget")),
      false,
    );
    assert.equal(d1.ledgerRows.length, 0);
    assert.equal(
      d1.calls.some((call) => call.sql.includes("FROM odds_cache")),
      false,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("gates an unconfigured AI fallback without market reads or ledger writes", async () => {
  const worker = await loadWorker("unconfigured-ai-pre-reservation");
  const d1 = createD1();
  const response = await worker.fetch(
    forecastRequest(),
    {
      ...env,
      DB: d1.db,
      OPENAI_MODEL: "gpt-5.6-luna",
    },
    ctx,
  );
  const payload = await response.json();

  assert.equal(response.status, 200);
  assert.equal(payload.explanation.mode, "deterministic");
  assert.equal(payload.reliability.fallbackReasonCode, "ai_not_configured");
  assert.equal(
    d1.calls.some((call) => call.sql.includes("INSERT INTO ai_rate_limit_window")),
    true,
  );
  assert.equal(
    d1.calls.some((call) => call.sql.includes("FROM odds_cache")),
    false,
  );
  assert.equal(d1.ledgerRows.length, 0);
});

test("does not persist a fallback when budget reservation is denied", async () => {
  const worker = await loadWorker("denied-budget-reservation");
  const d1 = createD1({ reserveAllowed: false });
  const response = await worker.fetch(
    forecastRequest(),
    {
      ...env,
      DB: d1.db,
      OPENAI_API_KEY: "server-side-test-key",
      OPENAI_MODEL: "gpt-5.6-luna",
    },
    ctx,
  );
  const payload = await response.json();

  assert.equal(response.status, 200);
  assert.equal(payload.explanation.mode, "deterministic");
  assert.equal(payload.reliability.fallbackReasonCode, "budget_exhausted");
  assert.equal(d1.ledgerRows.length, 0);
  assert.equal(
    d1.calls.some((call) => call.sql.includes("INSERT INTO ai_run_ledger")),
    false,
  );
});

test("reconciles the reservation and serves fallback after an uncertain provider failure", async () => {
  const originalFetch = globalThis.fetch;
  const d1 = createD1();
  let aiCalls = 0;
  globalThis.fetch = async (input, init) => {
    if (!String(input).startsWith("https://api.openai.com/")) {
      return originalFetch(input, init);
    }
    aiCalls += 1;
    if (aiCalls === 1) return firstAIResponse();
    throw new TypeError("network unavailable");
  };

  try {
    const worker = await loadWorker("ai-reliability-failure");
    const response = await worker.fetch(
      forecastRequest(),
      {
        ...env,
        DB: d1.db,
        OPENAI_API_KEY: "server-side-test-key",
        OPENAI_MODEL: "gpt-5.6-luna",
      },
      ctx,
    );
    const payload = await response.json();

    assert.equal(response.status, 200);
    assert.equal(payload.explanation.mode, "deterministic");
    assert.equal(payload.reliability.mode, "deterministic");
    assert.equal(payload.reliability.fallbackReasonCode, "provider_unavailable");
    assert.equal(payload.reliability.validationStatus, "not_run");
    assert.equal(payload.reliability.inputTokens, 100);
    assert.equal(payload.reliability.outputTokens, 20);
    assert.equal(payload.reliability.estimatedCostUsd, 0.025);
    assert.equal(d1.reconciliations.length, 1);
    assert.equal(d1.ledgerRows.length, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("keeps the full reservation charged after a provider non-2xx response", async () => {
  const originalFetch = globalThis.fetch;
  const d1 = createD1();
  let aiCalls = 0;
  globalThis.fetch = async (input, init) => {
    if (!String(input).startsWith("https://api.openai.com/")) {
      return originalFetch(input, init);
    }
    aiCalls += 1;
    return Response.json(
      { error: { code: "provider_limit" } },
      { status: 429 },
    );
  };

  try {
    const worker = await loadWorker("provider-http-reservation");
    const response = await worker.fetch(
      forecastRequest(),
      {
        ...env,
        DB: d1.db,
        OPENAI_API_KEY: "server-side-test-key",
        OPENAI_MODEL: "gpt-5.6-luna",
      },
      ctx,
    );
    const payload = await response.json();

    assert.equal(response.status, 200);
    assert.equal(payload.explanation.mode, "deterministic");
    assert.equal(payload.reliability.fallbackReasonCode, "provider_http_error");
    assert.equal(payload.reliability.inputTokens, 0);
    assert.equal(payload.reliability.outputTokens, 0);
    assert.equal(payload.reliability.estimatedCostUsd, 0.025);
    assert.equal(aiCalls, 1);
    assert.equal(d1.reconciliations.length, 1);
    assert.equal(d1.reconciliations[0][0], 0);
    assert.equal(d1.ledgerRows.length, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("rate limits anonymous AI globally without blocking the deterministic forecast", async () => {
  const originalFetch = globalThis.fetch;
  const d1 = createD1({ rateAllowed: false });
  let aiCalls = 0;
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith("https://api.openai.com/")) aiCalls += 1;
    return originalFetch(input, init);
  };

  try {
    const worker = await loadWorker("anonymous-rate-limit");
    const response = await worker.fetch(
      forecastRequest(),
      {
        ...env,
        DB: d1.db,
        OPENAI_API_KEY: "server-side-test-key",
      },
      ctx,
    );
    const payload = await response.json();

    assert.equal(response.status, 429);
    assert.equal(payload.explanation.mode, "deterministic");
    assert.equal(payload.reliability.fallbackReasonCode, "rate_limited");
    assert.equal(Number(response.headers.get("retry-after")) > 0, true);
    assert.equal(payload.budget, undefined);
    assert.equal(aiCalls, 0);
    assert.equal(d1.reconciliations.length, 0);
    assert.equal(d1.ledgerRows.length, 0);
    assert.equal(
      d1.calls.some((call) => call.sql.includes("INSERT INTO ai_run_ledger")),
      false,
    );
    const rateLimitCalls = d1.calls.filter(
      (call) => call.sql.includes("ai_rate_limit_window"),
    );
    assert.equal(rateLimitCalls.length, 1);
    assert.equal(rateLimitCalls[0].operation, "first");
    assert.match(rateLimitCalls[0].sql, /INSERT INTO ai_rate_limit_window/);
    assert.doesNotMatch(rateLimitCalls[0].sql, /CREATE TABLE|DELETE FROM/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("serves a static cacheable public budget posture without reading D1", async () => {
  const worker = await loadWorker("public-budget-status");
  const d1 = createD1({ spentMicros: 1_000_000 });
  const response = await worker.fetch(
    new Request("http://localhost/api/budget"),
    {
      ...env,
      DB: d1.db,
      OPENAI_API_KEY: "server-side-test-key",
      OPENAI_MODEL: "gpt-5.6-luna",
    },
    ctx,
  );
  const payload = await response.json();

  assert.deepEqual(payload, { status: "managed" });
  assert.equal(JSON.stringify(payload).includes("spent"), false);
  assert.equal(JSON.stringify(payload).includes("requestCount"), false);
  assert.match(response.headers.get("cache-control") ?? "", /public/);
  assert.equal(response.headers.get("vary"), "Authorization");
  assert.equal(d1.calls.length, 0);
});

test("serves aggregate budget details to an authenticated operator", async () => {
  const worker = await loadWorker("operator-budget-status");
  const d1 = createD1({ spentMicros: 9_280_000, usageMicros: 9_255_000, adjustmentMicros: 20_000 });
  const operatorToken = "operator-budget-token-value-1234567890";
  const response = await worker.fetch(
    new Request("http://localhost/api/budget", {
      headers: { Authorization: `Bearer ${operatorToken}` },
    }),
    {
      ...env,
      DB: d1.db,
      OPENAI_API_KEY: "server-side-test-key",
      OPENAI_MODEL: "gpt-5.6-luna",
      AI_MONTHLY_BUDGET_USD: "9.50",
      BUDGET_STATUS_TOKEN: operatorToken,
    },
    ctx,
  );
  const payload = await response.json();

  assert.equal(response.status, 200);
  assert.equal(payload.status, "managed");
  assert.equal(payload.scope, "application_metered");
  assert.equal(payload.month, new Date().toISOString().slice(0, 7));
  assert.equal(payload.estimatedSpendUsd, 9.3);
  assert.equal(payload.recordedSpendUsd, 9.28);
  assert.equal(payload.estimatedUsageUsd, 9.275);
  assert.equal(payload.reservedOrUnverifiedUsd, 0.025);
  assert.equal(payload.rateAdjustmentUsd, 0.02);
  assert.equal(payload.rateVersion, "openai-standard-2026-12-20");
  assert.equal(payload.applicationCutoffUsd, 9.5);
  assert.equal(payload.projectBudgetUsd, 10);
  assert.equal(payload.smokeTestThresholdUsd, 9.4);
  assert.equal(payload.standardForecastReservationUsd, 0.025);
  assert.equal(payload.remainingToCutoffUsd, 0.2);
  assert.equal(payload.requestCount, 1);
  assert.equal(payload.standardSmokeTestAllowed, true);
  assert.match(response.headers.get("cache-control") ?? "", /private/);
  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  assert.equal(response.headers.get("vary"), "Authorization");
  assert.equal(
    d1.calls.some((call) => call.sql.includes("FROM ai_monthly_budget")),
    true,
  );
});

test("blocks a standard smoke test at the operator threshold", async () => {
  const worker = await loadWorker("operator-budget-threshold");
  const d1 = createD1({ spentMicros: 9_400_000 });
  const operatorToken = "operator-budget-token-value-1234567890";
  const response = await worker.fetch(
    new Request("http://localhost/api/budget", {
      headers: { Authorization: `Bearer ${operatorToken}` },
    }),
    {
      ...env,
      DB: d1.db,
      OPENAI_API_KEY: "server-side-test-key",
      BUDGET_STATUS_TOKEN: operatorToken,
    },
    ctx,
  );
  const payload = await response.json();

  assert.equal(response.status, 200);
  assert.equal(payload.estimatedSpendUsd, 9.4);
  assert.equal(payload.standardSmokeTestAllowed, false);
});

test("rejects an invalid operator budget token without reading D1", async () => {
  const worker = await loadWorker("invalid-operator-budget-token");
  const d1 = createD1({ spentMicros: 1_000_000 });
  const response = await worker.fetch(
    new Request("http://localhost/api/budget", {
      headers: { Authorization: "Bearer invalid-operator-token-value-12345" },
    }),
    {
      ...env,
      DB: d1.db,
      BUDGET_STATUS_TOKEN: "operator-budget-token-value-1234567890",
    },
    ctx,
  );
  const payload = await response.json();

  assert.equal(response.status, 401);
  assert.deepEqual(payload, { status: "unauthorized" });
  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  assert.equal(d1.calls.length, 0);
});

test("fails closed when operator budget authentication is not configured", async () => {
  const worker = await loadWorker("missing-operator-budget-token");
  const d1 = createD1({ spentMicros: 1_000_000 });
  const response = await worker.fetch(
    new Request("http://localhost/api/budget", {
      headers: { Authorization: "Bearer operator-budget-token-value-1234567890" },
    }),
    {
      ...env,
      DB: d1.db,
    },
    ctx,
  );
  const payload = await response.json();

  assert.equal(response.status, 503);
  assert.equal(payload.reasonCode, "operator_budget_status_unavailable");
  assert.equal(d1.calls.length, 0);
});

test("fails closed when the authenticated budget ledger is unavailable", async () => {
  const worker = await loadWorker("missing-operator-budget-ledger");
  const operatorToken = "operator-budget-token-value-1234567890";
  const response = await worker.fetch(
    new Request("http://localhost/api/budget", {
      headers: { Authorization: `Bearer ${operatorToken}` },
    }),
    {
      ...env,
      OPENAI_API_KEY: "server-side-test-key",
      BUDGET_STATUS_TOKEN: operatorToken,
    },
    ctx,
  );
  const payload = await response.json();

  assert.equal(response.status, 503);
  assert.equal(payload.reasonCode, "budget_ledger_unavailable");
  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
});

test("reports coarse budget unavailability for an unsupported model", async () => {
  const worker = await loadWorker("unsupported-model-budget-status");
  const d1 = createD1({ spentMicros: 1_000_000 });
  const response = await worker.fetch(
    new Request("http://localhost/api/budget"),
    {
      ...env,
      DB: d1.db,
      OPENAI_MODEL: "gpt-5.6-luna-preview",
    },
    ctx,
  );
  const payload = await response.json();

  assert.deepEqual(payload, { status: "unavailable" });
  assert.match(response.headers.get("cache-control") ?? "", /public/);
  assert.equal(d1.calls.length, 0);
});

test("redirects favicon requests to the existing SVG icon", async () => {
  const worker = await loadWorker("favicon-redirect");
  const response = await worker.fetch(
    new Request("https://road-to-six.example/favicon.ico"),
    env,
    ctx,
  );

  assert.equal(response.status, 308);
  assert.equal(response.headers.get("location"), "https://road-to-six.example/icon.svg");
  assert.match(response.headers.get("cache-control") ?? "", /max-age=86400/);
});


test("forecast rejects cross-site writes and misleading JSON media types before database or provider work", async () => {
  const worker = await loadWorker("cross-site-forecast");
  let touched = false;
  const guardedEnv = { ...env, DB: { prepare() { touched = true; throw new Error("Unexpected DB access"); } } };
  for (const headers of [{ Origin: "https://attacker.example" }, { "Sec-Fetch-Site": "cross-site" }]) {
    const response = await worker.fetch(forecastRequest(headers), guardedEnv, ctx);
    assert.equal(response.status, 403);
  }
  for (const value of ["text/plain; application/json", "application/jsonp", "text/application/json"]) {
    const response = await worker.fetch(forecastRequest({ "content-type": value }), guardedEnv, ctx);
    assert.equal(response.status, 415);
  }
  assert.equal(touched, false);
});

test("the AI adapter refuses credential redirects and marks retained budget as a reserve", async (t) => {
  const d1 = createD1();
  const worker = await loadWorker("ai-no-redirect");
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    requests.push([String(url), init.redirect]);
    return new Response(null, { status: 307, headers: { Location: "https://other.example/" } });
  });
  const response = await worker.fetch(forecastRequest(), { ...env, DB: d1.db, OPENAI_API_KEY: "test-only" }, ctx);
  const result = await response.json();
  assert.deepEqual(requests, [["https://api.openai.com/v1/responses", "manual"]]);
  assert.equal(result.reliability.fallbackReasonCode, "provider_http_error");
  assert.equal(result.accounting, "reserve");
  assert.equal(result.explanation.mode, "deterministic");
});

test("compact responses must finish both calls and return exactly one usable selection without retries", async t => {
  const worker = await loadWorker("compact-envelope");
  const capped = {status:"incomplete", incomplete_details:{reason:"max_output_tokens"}};
  const refuse = {type:"message",content:[{type:"refusal",refusal:"hidden refusal"}]};
  for (const [phase,patch,reason] of [
    [1,capped,"output_limit_reached"], [2,capped,"output_limit_reached"],
    [1,{status:"in_progress"},"output_incomplete"],[2,{status:undefined},"output_incomplete"],
    [2,{status:"failed",error:{code:"hidden"}},"output_incomplete"],
    [2,{incomplete_details:{reason:"content_filter"}},"output_incomplete"],
    [1,{output:[refuse]},"output_refused"],[2,{output:[refuse]},"output_refused"],
    [2,{output:[]},"output_parse_failed"],[2,{bad:"twice"},"output_validation_failed"],
    [2,{bad:"unfinished"},"output_incomplete"],[2,{bad:"partial"},"output_parse_failed"],
  ]) {
    const d1 = createD1();
    const fn = t.mock.method(globalThis,"fetch",async (_url,init)=>{
      const body = JSON.parse(init.body);
      const n = body.tools ? 1 : 2;
      const result = await (body.tools ? firstAIResponse() : groundedAIResponse(body)).json();
      if (phase === n) {
        if (patch.bad === "twice") result.output.push(result.output[0]);
        else if (patch.bad === "unfinished") result.output[0].status = "incomplete";
        else if (patch.bad === "partial") result.output[0].content[0].text = '{"comparisonEvidenceIds":[';
        else Object.assign(result,patch);
      }
      return Response.json(result);
    });
    const result = await (await worker.fetch(forecastRequest(),{...env,DB:d1.db,OPENAI_API_KEY:"fixture"},ctx)).json();
    assert.equal(fn.mock.callCount(),phase);
    assert.equal(result.reliability.fallbackReasonCode,reason);
    assert.equal(result.explanation.mode,"deterministic");
    assert.equal(result.reliability.outputTokens,phase===1?20:60);
    assert.equal(result.accounting,"usage");
    assert.equal(d1.reconciliations.length,1);
    assert.equal(d1.ledgerRows.length,1);
    assert.ok(!JSON.stringify([result,d1.ledgerRows]).includes("hidden"));
    fn.mock.restore();
  }
});
