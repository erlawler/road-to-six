import assert from "node:assert/strict";
import test from "node:test";
import { selectionReport } from "../evals/selection-report.mjs";
import report from "../app/data/selection-report.json" with {type:"json"};
import receiptsFirst from "../evals/live/2026-12-20-selection.json" with {type:"json"};
import followup from "../evals/live/2026-12-20-luna.json" with {type:"json"};
import instant from "../evals/live/2026-12-20-instant.json" with {type:"json"};
import timing from "../evals/live/2026-12-20-local.json" with {type:"json"};

const receipts = [...receiptsFirst, ...followup];

test("the published report reproduces sixteen trials and the two local policies", () => {
  assert.deepEqual(selectionReport(receipts, timing.localMs, instant.localMs), report);
  assert.deepEqual(report.paths.map(p => [p.passed, p.matches, p.micros]), [[4,8,0],[4,5,3863],[4,5,85380],[4,5,1608],[4,5,1088],[4,6,0]]);
  assert.deepEqual(report.paths.slice(1,5).map(p => p.medianMs), [6280.5,4158,4317,2329]);
  assert.equal(report.originalRepricedMicros,89243);
  assert.equal(report.originalRecordedMicros,63607);
  assert.equal(report.originalRepricedMicros - report.originalRecordedMicros,25636);
  assert.equal(report.rateVersion,"openai-standard-2026-12-20");
  assert.equal(report.reservedMicros,520000);
  assert.equal(report.additionalMicros,2696);
  assert.equal(report.totalMicros,91939);
  assert.equal(report.compactQualified,true);
  assert.equal(report.reservesHeld,0);
  assert.ok(report.cases.every(c => c.entries.slice(2,5).every(e => e.ids.join() === c.entries[1].ids.join())));
});

test("bad attribution, stale receipts, malformed evidence, prices and incomplete runs stop publication", () => {
  for (const patch of [{model:"other"}, {slot:1}, {caseId:"crowded"}, {outputTokens:-2}, {estimatedMicros:0},
    {probability:0.6}, {ids:["baseline_change","unrelated"]}, {sourceChecked:"today"}, {prompt:"new"},
    {validation:"fallback"}, {latencyMs:0}, {failure:"unexpected"}]) {
    assert.throws(()=>selectionReport([{...receipts[0],...patch},...receipts.slice(1)],timing.localMs, instant.localMs));
  }
  assert.throws(()=>selectionReport(receipts.slice(1),timing.localMs, instant.localMs));
});

test("a fallback gets no relevance credit and uncertain usage carries its reservation", () => {
  const trial = { ...receipts[0], ids:null, failure:"provider_timeout", validation:"fallback",
    accounting:"reserve", estimatedMicros:receipts[0].reservedMicros };
  const alternative = selectionReport([trial,...receipts.slice(1)],timing.localMs, instant.localMs);
  assert.deepEqual([alternative.reservesHeld,alternative.paths[1].passed,alternative.paths[1].matches],[1,3,4]);
  assert.equal(alternative.totalMicros,91939-969+25000);
});

test("the follow-up rejects mismatched prices and protocols and qualifies only on per-case coverage", () => {
  for (const patch of [{model:"gpt-6-luna"}, {contract:receipts[0].contract}, {rateVersion:"unknown"},
    {prompt:receipts[0].prompt}, {estimatedMicros:0}, {cacheWriteTokens:2000}, {reservedMicros:0}]) {
    const trial = structuredClone(receipts);
    Object.assign(trial[9],patch);
    assert.throws(()=>selectionReport(trial,timing.localMs,instant.localMs));
  }
  const weaker = structuredClone(receipts);
  weaker[9].ids = ["baseline_change"];
  weaker[13].ids = ["baseline_change","control_lamb","football_only"];
  const result = selectionReport(weaker, timing.localMs, instant.localMs);
  assert.equal(result.paths[4].matches, result.paths[1].matches);
  assert.equal(result.compactQualified,false);
});
