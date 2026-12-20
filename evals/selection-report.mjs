import assert from "node:assert/strict";
import { AI_PROMPT_VERSION, AI_CONTRACT_VERSION, SELECTION_PROMPT_VERSION, SELECTION_CONTRACT_VERSION, AI_EVAL_VERSION, AI_FALLBACK_REASON_CODES } from "../lib/ai-contract.mjs";
import { instantComparison } from "../lib/scenario-comparison.mjs";
import { RATE_VERSION, estimateTokenCostMicros, requestReservationMicros } from "../lib/ai-budget.mjs";
import { selectionCases, selectionModels, selectionInput, scoreSelection } from "./selection-benchmark.mjs";

const median = nums => {
  const sorted = [...nums].sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
};
const sum = nums => nums.reduce((n, v) => n + v, 0);
const paid = [
  { id:"luna", name:"GPT-5.6 Luna", model:selectionModels[0], original:true },
  { id:"sol", name:"GPT-5.6 Sol", model:selectionModels[1], original:true },
  { id:"next", name:"GPT-6 Luna", model:"gpt-6-luna" },
  { id:"compact", name:"GPT-5.6 Luna · IDs only", model:"gpt-5.6-luna", compact:true },
];
const pathsToScore = [{id:"instant",name:"Instant ranking"}, ...paid, {id:"order",name:"Original order"}];
// The first release used a different rate card. Validate the unmodified
// historical receipts independently, then reprice the same token counts.
function recordedPrice(r) {
  const [input, read, output] = r.model === "gpt-5.6-sol" ? [4, 0.4, 20] : [0.2, 0.02, 1.2];
  return Math.ceil((r.inputTokens - r.cachedInputTokens) * input + r.cachedInputTokens * read + r.outputTokens * output);
}
const titles = ["Quarterback at 50%", "Offsetting changes", "Missing prices", "Four lineup changes"];

// Re-score the fixed, ordered trials. Fail closed if a receipt cannot be attributed
// to exactly one case, model, contract, price calculation and forecast.
export function selectionReport(receipts, localMs, instantMs) {
  const count = selectionCases.length;
  assert.equal(receipts.length, count * paid.length);
  for (const times of [localMs, instantMs]) {
    assert.equal(times.length, count);
    assert.ok(times.every(value => Number.isFinite(value) && value > 0));
  }
  const cases = selectionCases.map(({id, targets}, index) => {
    const input = selectionInput(index);
    const { game, forecast, evidence, rules } = input;
    const { ids } = instantComparison(evidence, input);
    const entries = [{ ...scoreSelection(index, ids), ids, latencyMs: instantMs[index], micros: 0 }];
    for (const [m, {model, original, compact}] of paid.entries()) {
      const slot = (original ? 0 : count * 2) + index * 2 + m % 2;
      const r = receipts[slot];
      assert.deepEqual([r.slot, r.caseId, r.model], [slot, id, model]);
      assert.deepEqual([r.prompt, r.contract, r.evaluation], [
        compact ? SELECTION_PROMPT_VERSION : AI_PROMPT_VERSION,
        compact ? SELECTION_CONTRACT_VERSION : AI_CONTRACT_VERSION, AI_EVAL_VERSION,
      ]);
      assert.deepEqual([r.modelVersion, r.sourceChecked, r.probability], [forecast.modelVersion, game.sourceUpdatedAt, forecast.probability]);
      assert.equal(new Date(r.startedAt).toISOString().slice(0, 10), "2026-12-20");
      assert.ok(r.latencyMs > 0 && [r.latencyMs, r.outputTokens, r.inputTokens, r.cachedInputTokens]
        .every(n => Number.isSafeInteger(n) && n >= 0) && r.cachedInputTokens <= r.inputTokens);
      assert.ok(["usage", "reserve"].includes(r.accounting));
      if (original) {
        assert.equal(r.reservedMicros, model === "gpt-5.6-sol" ? 55000 : 25000);
        assert.equal(r.cacheWriteTokens, undefined);
        assert.equal(r.longCacheWriteTokens, undefined);
        assert.equal(r.estimatedMicros, r.accounting === "usage" ? recordedPrice(r) : r.reservedMicros);
      } else {
        assert.equal(r.rateVersion, RATE_VERSION);
        assert.equal(r.reservedMicros, requestReservationMicros(model));
        assert.ok([r.cacheWriteTokens, r.longCacheWriteTokens].every(Number.isSafeInteger));
        const cost = estimateTokenCostMicros(r);
        assert.equal(r.estimatedMicros, r.accounting === "usage" ? cost : Math.max(r.reservedMicros,cost));
      }
      const score = scoreSelection(index, r.ids);
      if (r.validation === "passed") {
        assert.ok(score.valid && r.failure === null && r.inputTokens > 0 && r.outputTokens > 0);
      } else {
        assert.ok(r.validation === "fallback" && AI_FALLBACK_REASON_CODES.includes(r.failure) && r.ids === null);
      }
      entries.push({ ...score, ids:r.ids ?? [], latencyMs:r.latencyMs, micros:r.accounting === "usage" ? estimateTokenCostMicros(r) : r.estimatedMicros });
    }
    entries.push({ ...scoreSelection(index, rules), ids:rules, latencyMs:localMs[index], micros:0 });
    return { id, title:titles[index], targets, evidence, entries };
  });
  const paths = pathsToScore.map(({id, name}, i) => {
    const results = cases.map(c => c.entries[i]);
    return { id, name, attempts:count, passed:results.filter(r => r.valid).length,
      matches:sum(results.map(r => r.matches)), possible:sum(results.map(r => r.possible)),
      medianMs:median(results.map(r => r.latencyMs)), micros:sum(results.map(r => r.micros)),
    };
  });
  const totalMicros = sum(paths.map(p => p.micros));
  const reservedMicros = sum(receipts.map(r => r.reservedMicros));
  assert.ok(totalMicros <= 1000000 && reservedMicros <= 1000000);
  const originalRecordedMicros = sum(receipts.slice(0, count * 2).map(r => r.estimatedMicros));
  const originalRepricedMicros = paths[1].micros + paths[2].micros;
  const additionalMicros = paths[3].micros + paths[4].micros;
  const compactQualified = paths[4].micros < paths[1].micros && cases.every((c, index) =>
    c.entries[4].valid && c.entries[4].matches >= c.entries[1].matches
    && receipts[count * 2 + index * 2 + 1].accounting === "usage");
  return { paths, cases, rateVersion:RATE_VERSION, originalRecordedMicros, originalRepricedMicros,
    additionalMicros, totalMicros, reservedMicros, compactQualified,
    reservesHeld:receipts.filter(r => r.accounting === "reserve").length };
}
