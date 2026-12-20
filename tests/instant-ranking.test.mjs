import test from "node:test";
import assert from "node:assert/strict";
import snapshot from "../app/data/nfl-snapshot.json" with { type: "json" };
import { selectionInput, selectionCases, scoreSelection } from "../evals/selection-benchmark.mjs";
import { contextPlan } from "../lib/context-plan.mjs";
import { calculateForecast, DEFAULT_CONTROLS } from "../lib/forecast.mjs";
import { buildComparisonEvidence, changedAssumptions, defaultComparisonSelection, instantComparison, validateComparisonSelection } from "../lib/scenario-comparison.mjs";

test("the instant view and fallback prioritize the two large opposing changes without altering the forecast", () => {
  let previous = 0, revised = 0;
  for (const index of selectionCases.keys()) {
    const input = selectionInput(index);
    const original = structuredClone(input);
    const plan = contextPlan(input.evidence, null, input);
    assert.deepEqual(input, original);
    assert.deepEqual(contextPlan(input.evidence, ["made_up"], input).shown, plan.shown);
    assert.equal(contextPlan(input.evidence, plan.shown, input).result, "same");
    previous += scoreSelection(index, input.rules).matches;
    revised += scoreSelection(index, plan.shown).matches;
    if (index < 3) assert.deepEqual(plan.shown, input.rules);
    else assert.deepEqual(plan.shown, ["baseline_change", "control_opponentStar", "control_defense"]);
  }
  assert.deepEqual([previous, revised], [6, 8]);
});

test("ties are stable and the upper and lower limits keep control order", () => {
  const { game } = selectionInput(0);
  const controls = { ...DEFAULT_CONTROLS, quarterback:90, lamb:70, pickens:60, opponentStar:90 };
  const evaluate = dal => {
    const ratings = { DAL:dal, LA:1500 };
    const forecast = calculateForecast({ game, ratings, controls });
    return instantComparison(buildComparisonEvidence({ forecast, controls }), { game, ratings, controls, forecast });
  };
  assert.deepEqual(evaluate(1500), { basis:"effect", ids:["baseline_change","control_quarterback","control_lamb"] });
  assert.equal(evaluate(900).basis, "limit");
  assert.equal(evaluate(2300).basis, "limit");
});

// Independent check: reset each displayed assumption in its original context,
// then sum the absolute probability movements. Ties include unchanged cards.
for (const values of [[100,70,30,0], [100,90,60,20]]) {
  test("nine other games, all six controls at " + values.join("/"), () => {
    const games = snapshot.schedule.filter(g => g.status === "scheduled" && g.week !== 15);
    const keys = Object.keys(DEFAULT_CONTROLS);
    const ratings = snapshot.ratings;
    let tested = 0, improved = 0, tied = 0, guarded = 0;
    for (const game of games) {
      for (let n = 0; n < values.length ** keys.length; n++) {
        const controls = Object.fromEntries(keys.map((key, i) => [key, values[Math.floor(n / values.length ** i) % values.length]]));
        const forecast = calculateForecast({ game, ratings, controls });
        const evidence = buildComparisonEvidence({ forecast, controls });
        const before = defaultComparisonSelection(evidence);
        const { ids, basis } = instantComparison(evidence, { game, ratings, controls, forecast });
        assert.ok(validateComparisonSelection(ids, evidence));
        tested++;
        if (basis === "limit") guarded++;
        if (basis !== "effect" || changedAssumptions(controls).length <= 2) assert.deepEqual(ids, before);
        const effect = id => {
          if (!id.startsWith("control_")) return 0;
          const reset = { ...controls, [id.slice(8)]:100 };
          return Math.abs(calculateForecast({ game, ratings, controls:reset }).probability - forecast.probability);
        };
        const score = chosen => effect(chosen[1]) + effect(chosen[2]);
        const gain = score(ids) - score(before);
        assert.ok(gain >= -1e-9, "Reduced sensitivity coverage in week " + game.week + " at " + n);
        if (gain > 1e-9) improved++;
        else tied++;
      }
    }
    assert.equal(tested, 36864);
    assert.equal(improved + tied, tested);
    if (values[1] === 90) assert.deepEqual([improved, tied], [28368, 8496]);
    else assert.ok(guarded > 0);
    console.log({ tested, improved, tied, guarded });
  });
}
