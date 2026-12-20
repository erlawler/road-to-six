import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { createElement } from "react";
// Resolve the CommonJS JSX runtime before installing the TSX-only hook.
// Node 22 otherwise passes a null CommonJS source through the Worker loader.
import "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { calculateForecast, DEFAULT_CONTROLS, formatProbability, deterministicExplanation } from "../lib/forecast.mjs";
import { buildComparisonEvidence, defaultComparisonSelection } from "../lib/scenario-comparison.mjs";
import { buildGroundedForecastExplanationRequest } from "../lib/ai-contract.mjs";

// Render the actual TSX component with the existing compiler. No server, browser or model.
const basisURL = new URL("../app/forecast-basis.tsx", import.meta.url);
const hooks = registerHooks({
  load(url, context, next) {
    if (url !== basisURL.href) return next(url, context);
    const { outputText } = ts.transpileModule(readFileSync(basisURL, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
    });
    return { format: "module", source: outputText, shortCircuit: true };
  },
});
const { ForecastBasis } = await import(basisURL.href);
hooks.deregister();

// Freeze v33 inputs independently of later season refreshes. nflverse-2026-10-29-6f881cc9096d.
const game = {
  week: 9, opponent: "IND", opponentName: "Indianapolis Colts", venue: "away",
  cowboysMoneyline: -218, opponentMoneyline: 180, opponentStarName: "Jonathan Taylor",
};
const ratings = { DAL: 1464.3022551012791, IND: 1418.645839299781 };

test("synthetic pilot: reconcile each task with the frozen forecast, not a new model call", () => {
  for (const [key, name, result, delta] of [
    ["quarterback", "Dak Prescott", "60.5%", "-1.8"],
    ["opponentStar", "Jonathan Taylor", "63.1%", "0.8"],
  ]) {
    const controls = { ...DEFAULT_CONTROLS, [key]: 50 };
    const forecast = calculateForecast({ game, ratings, controls });
    assert.equal(formatProbability(forecast.baselineProbability), "62.3%");
    assert.equal(formatProbability(forecast.probability), result);
    assert.equal((100 * forecast.scenarioDelta).toFixed(1), delta);
    assert.ok(deterministicExplanation({ forecast, game }).summary.includes(result));
    const facts = buildComparisonEvidence({ forecast, controls, opponentStarName: game.opponentStarName });
    assert.ok(facts[1].text.startsWith(name + " participation"));
    const request = buildGroundedForecastExplanationRequest({
      game, controls, forecast, callId: "pilot", model: "offline", sourceUpdatedAt: "2026-10-29",
      firstOutput: [{ type: "function_call", name: "get_forecast", call_id: "pilot", arguments: "{}" }],
    });
    const supplied = JSON.parse(request.input.at(-1).output);
    assert.deepEqual(supplied.comparisonEvidence, facts);
    assert.equal(supplied.forecast.probability, forecast.probability);
  }
});

test("all 63 changed lineups keep their weights and names even if the selected facts omit them", () => {
  const keys = Object.keys(DEFAULT_CONTROLS);
  const names = ["Dak Prescott", "CeeDee Lamb", "George Pickens", "Javonte Williams", "Dallas defensive core", "Jonathan Taylor"];
  let hidden = 0, included = 0, pinned = 0;
  for (let mask = 0; mask < 2 ** keys.length; mask++) {
    const controls = Object.fromEntries(keys.map((k, i) => [k, mask & (1 << i) ? 50 : 100]));
    const forecast = calculateForecast({ game, ratings, controls });
    const props = { controls, opponentStarName: game.opponentStarName };
    const facts = buildComparisonEvidence({ ...props, forecast });
    const selected = defaultComparisonSelection(facts);
    const html = renderToStaticMarkup(createElement(ForecastBasis, { ...props, marketImplied: forecast.marketImplied }));
    const preview = renderToStaticMarkup(createElement(ForecastBasis, { ...props, marketImplied: null }));
    assert.match(html, /80% market · 20% football/);
    assert.match(preview, /Football only/);
    assert.doesNotMatch(preview, /80% market|20% football|stays fixed/);
    for (const [i, name] of names.entries()) {
      assert.equal(html.includes(name + " 50%"), controls[keys[i]] === 50);
      assert.equal(preview.includes(name + " 50%"), controls[keys[i]] === 50);
    }
    if (mask === 0) continue;
    if (selected.includes("market_weight")) included++;
    else hidden++;
    pinned++;
  }
  assert.deepEqual({ included, hidden, pinned }, { included: 6, hidden: 57, pinned: 63 });
});
