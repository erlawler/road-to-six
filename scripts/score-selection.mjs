import { readFile, writeFile } from "node:fs/promises";
import { deepStrictEqual, equal } from "node:assert";
import { instantComparison } from "../lib/scenario-comparison.mjs";
import { selectionCases, selectionInput } from "../evals/selection-benchmark.mjs";
import { selectionReport } from "../evals/selection-report.mjs";
import receipts from "../evals/live/2026-12-20-selection.json" with { type:"json" };

import original from "../evals/live/2026-12-20-local.json" with { type:"json" };
import followup from "../evals/live/2026-12-20-luna.json" with { type:"json" };

const target = new URL("../app/data/selection-report.json", import.meta.url);
const timing = new URL("../evals/live/2026-12-20-instant.json", import.meta.url);
if (process.argv.includes("--time-local")) {
  const loops = 10000;
  const localMs = selectionCases.map((spec, index) => {
    const input = selectionInput(index);
    const {evidence} = input;
    const rules = instantComparison(evidence, input).ids;
    let checksum = 0;
    const start = performance.now();
    for (let i = 0; i < loops; i++) checksum += instantComparison(evidence, input).ids[i % 3].length;
    const averageMs = (performance.now() - start) / loops;
    equal(checksum, Array.from({length:loops}, (_, i) => rules[i % 3].length).reduce((a,b) => a+b,0));
    return averageMs;
  });
  const measured = { measuredAt:new Date().toISOString(), node:process.version, loops, localMs };
  if (process.argv.includes("--write")) await writeFile(timing, JSON.stringify(measured,null,2)+"\n");
  else console.log(measured);
}
const {localMs} = JSON.parse(await readFile(timing));
const report = selectionReport([...receipts, ...followup], original.localMs, localMs);
if (process.argv.includes("--write")) await writeFile(target, JSON.stringify(report,null,2)+"\n");
else deepStrictEqual(report, JSON.parse(await readFile(target)));
console.table(report.paths);
console.log("Estimated incremental USD", (report.totalMicros/1e6).toFixed(6), "· unreconciled trials", report.reservesHeld);
