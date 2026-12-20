import assert from "node:assert/strict";
import { AI_PROMPT_VERSION, AI_CONTRACT_VERSION, AI_EVAL_VERSION, AI_FALLBACK_REASON_CODES } from "../lib/ai-contract.mjs";
import { requestReservationMicros, estimateTokenCostMicros } from "../lib/ai-budget.mjs";
import { selectionCases, selectionModels, selectionInput, scoreSelection } from "./selection-benchmark.mjs";

const median = nums => {
  const sorted = [...nums].sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
};
const sum = nums => nums.reduce((n, v) => n + v, 0);
const names = ["Instant rules", "GPT-5.6 Luna", "GPT-5.6 Sol"];
const titles = ["Quarterback at 50%", "Offsetting changes", "Missing prices", "Four lineup changes"];

// Re-score the fixed, ordered trials. Fail closed if a receipt cannot be attributed
// to exactly one case, model, contract, price calculation and forecast.
export function selectionReport(receipts, localMs) {
  const count = selectionCases.length;
  assert.equal(receipts.length, count * selectionModels.length);
  assert.equal(localMs.length, count);
  assert.ok(localMs.every(value => Number.isFinite(value) && value > 0));
  const cases = selectionCases.map(({id, targets}, index) => {
    const { game, forecast, evidence, rules } = selectionInput(index);
    const entries = [{ ...scoreSelection(index, rules), ids: rules, latencyMs: localMs[index], micros: 0 }];
    for (const [m, model] of selectionModels.entries()) {
      const slot = index * selectionModels.length + m;
      const r = receipts[slot];
      assert.deepEqual([r.slot, r.caseId, r.model], [slot, id, model]);
      assert.deepEqual([r.prompt, r.contract, r.evaluation], [AI_PROMPT_VERSION, AI_CONTRACT_VERSION, AI_EVAL_VERSION]);
      assert.deepEqual([r.modelVersion, r.sourceChecked, r.probability], [forecast.modelVersion, game.sourceUpdatedAt, forecast.probability]);
      assert.equal(new Date(r.startedAt).toISOString().slice(0, 10), "2026-12-20");
      assert.ok(r.latencyMs > 0 && [r.latencyMs, r.outputTokens, r.inputTokens, r.cachedInputTokens]
        .every(n => Number.isSafeInteger(n) && n >= 0) && r.cachedInputTokens <= r.inputTokens);
      assert.equal(r.reservedMicros, requestReservationMicros(model));
      assert.ok(["usage", "reserve"].includes(r.accounting));
      assert.equal(r.estimatedMicros, r.accounting === "usage" ? estimateTokenCostMicros(r) : r.reservedMicros);
      const score = scoreSelection(index, r.ids);
      if (r.validation === "passed") {
        assert.ok(score.valid && r.failure === null && r.inputTokens > 0 && r.outputTokens > 0);
      } else {
        assert.ok(r.validation === "fallback" && AI_FALLBACK_REASON_CODES.includes(r.failure) && r.ids === null);
      }
      entries.push({ ...score, ids:r.ids ?? [], latencyMs:r.latencyMs, micros:r.estimatedMicros });
    }
    return { id, title:titles[index], targets, evidence, entries };
  });
  const paths = names.map((name, i) => {
    const results = cases.map(c => c.entries[i]);
    return { name, attempts:count, passed:results.filter(r => r.valid).length,
      matches:sum(results.map(r => r.matches)), possible:sum(results.map(r => r.possible)),
      medianMs:median(results.map(r => r.latencyMs)), micros:sum(results.map(r => r.micros)),
    };
  });
  const totalMicros = sum(paths.map(p => p.micros));
  const reservedMicros = sum(receipts.map(r => r.reservedMicros));
  assert.ok(totalMicros <= 1000000 && reservedMicros <= 1000000);
  return { paths, cases, totalMicros, reservedMicros, reservesHeld:receipts.filter(r => r.accounting === "reserve").length };
}
