import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { contextPlan } from "../lib/context-plan.mjs";
import { calculateForecast, DEFAULT_CONTROLS, deterministicExplanation } from "../lib/forecast.mjs";
import { reviewCase, reviewCases } from "../lib/review-case.mjs";
import { buildComparisonEvidence } from "../lib/scenario-comparison.mjs";

function evidence(quarterback = 100, market = true) {
  const game = { venue: "away", opponent: "LA", opponentName: "Los Angeles Rams",
    cowboysMoneyline: market ? 165 : null, opponentMoneyline: market ? -197 : null };
  const controls = { ...DEFAULT_CONTROLS, quarterback };
  const forecast = calculateForecast({game, ratings: {DAL:1439, LA:1583}, controls});
  return { facts: buildComparisonEvidence({forecast, controls}), forecast,
    text: deterministicExplanation({forecast, game}).summary };
}

for (const market of [true, false]) {
  test("Skip ranking when all facts fit; paired data = " + market, () => {
    const { facts, text } = evidence(100, market);
    const plan = contextPlan(facts);
    assert.equal(plan.canRank, false);
    assert.equal(plan.result, "local");
    assert.equal(plan.shown.length, 3);
    assert.match(text, market ? /market probability is 36\.3%/ : /No market probability/);
    assert.equal(contextPlan(evidence(50, market).facts).canRank, true);
  });
}

test("The same facts in the same order add no evidence", () => {
  const {facts} = evidence();
  const plan = contextPlan(facts, facts.map(f => f.id));
  assert.equal(plan.result, "same");
  assert.deepEqual(plan.added, []);
  assert.deepEqual(plan.removed, []);
});

test("Reordering is not a new fact", () => {
  const {facts} = evidence(50);
  const plan = contextPlan(facts, ["control_quarterback","baseline_change","market_weight"]);
  assert.equal(plan.result, "reordered");
  assert.deepEqual(plan.added, []);
});

test("Adding a limitation and omitting a market fact are separately visible", () => {
  const {facts} = evidence(50);
  const plan = contextPlan(facts, ["baseline_change","control_quarterback","sensitivity_limits"]);
  assert.equal(plan.result, "different");
  assert.deepEqual(plan.added, ["sensitivity_limits"]);
  assert.deepEqual(plan.removed, ["market_weight"]);
  assert.equal(contextPlan(facts,["baseline_change"]).removed.length,2);
});

test("Invalid, stale, duplicate and invented choices fall back without rendering bad data", () => {
  const {facts} = evidence();
  for (const ids of [[], ["baseline_change", "invented"], ["baseline_change","control_quarterback"],
    ["baseline_change","baseline_change"], ["market_weight"], {}, "x"]) {
    const plan = contextPlan(facts, ids);
    assert.equal(plan.result, "invalid");
    assert.deepEqual(plan.shown, plan.baseline);
  }
});

test("Changing assumptions preserves the market anchor and alters only the scenario", () => {
  const base = evidence();
  const scenario = evidence(0);
  assert.equal(scenario.forecast.marketImplied,base.forecast.marketImplied);
  assert.ok(Math.abs(scenario.forecast.scenarioDelta + .036) < 1e-9);
  assert.equal(scenario.forecast.baselineProbability,base.forecast.probability);
  assert.match(scenario.text,/market probability is 36\.3%/);
});

test("Each offline replay must fail for exactly the intended reason or pass all eight gates", () => {
  assert.deepEqual(reviewCases.map(c => reviewCase(c.id).failures), [[],["Probability fidelity"],
    ["Comparison grounding"],["Uncertainty completeness"],["Source freshness"]]);
  for (const {id} of reviewCases) {
    const result = reviewCase(id);
    assert.equal(result.authority,"55.0%");
    assert.equal(result.total,8);
    assert.equal(result.accepted,id==="accepted");
  }
  assert.throws(()=>reviewCase("missing"), RangeError);
});

test("Selection is guarded both in the handler and on the button", async () => {
  const page = await readFile(new URL("../app/football-lab.tsx",import.meta.url),"utf8");
  assert.match(page,/if \(isExplaining \|\| isRefreshingMarkets \|\| aiAvailability.reason \|\| skipSelection\) return;/);
  assert.match(page,/disabled=\{isExplaining \|\| isRefreshingMarkets \|\| aiAvailability.reason !== null \|\| skipSelection\}/);
  assert.match(page,/const skipSelection = !plan.canRank \|\| hasAI;/);
  assert.match(page,/className="explanation-summary">\{fixedSummary\}/);
});
