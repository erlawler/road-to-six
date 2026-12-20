import test from "node:test";
import assert from "node:assert/strict";
import { requestReservationMicros } from "../lib/ai-budget.mjs";
import { isApprovedOpenAIModel } from "../lib/ai-contract.mjs";
import { selectionInput, selectionModels, selectionCases, scoreSelection } from "../evals/selection-benchmark.mjs";

test("predeclared ranking tasks isolate the selector, never the probabilities", () => {
  assert.equal(selectionCases.length, 4);
  assert.ok(selectionModels.every(isApprovedOpenAIModel));
  const reserved = selectionModels.reduce((sum, model) => sum + requestReservationMicros(model), 0) * selectionCases.length;
  // Current reservation for the original model pair. The historical amount
  // remains covered separately by the immutable receipt tests.
  assert.equal(reserved, 405000);
  const scores = selectionCases.map((spec, i) => {
    const { rules, forecast, evidence } = selectionInput(i);
    assert.ok(evidence.length > 3);
    assert.equal(forecast.marketImplied === null, !!spec.removeMarket);
    assert.equal(scoreSelection(i, ["baseline_change",...spec.targets]).matches, 2);
    assert.equal(scoreSelection(i, ["baseline_change","invented"]).valid, false);
    assert.equal(scoreSelection(i, null).matches, 0);
    assert.equal(scoreSelection(i, spec.targets).valid, false);
    return scoreSelection(i, rules).matches;
  });
  assert.deepEqual(scores, [2,2,2,0]);
});
