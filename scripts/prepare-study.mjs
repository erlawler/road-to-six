// Produce an offline, label-neutral comparison from already validated receipts.
// Redirect stdout to a private HTML file. No participant input or telemetry.
import { deepStrictEqual, equal } from "node:assert/strict";
import { selectionReport } from "../evals/selection-report.mjs";
import { selectionInput } from "../evals/selection-benchmark.mjs";
import { formatProbability } from "../lib/forecast.mjs";
import { forecastMix, selectComparisonEvidence } from "../lib/scenario-comparison.mjs";
import receipts from "../evals/live/2026-12-20-selection.json" with {type:"json"};
import times from "../evals/live/2026-12-20-local.json" with {type:"json"};
import report from "../app/data/selection-report.json" with {type:"json"};

deepStrictEqual(selectionReport(receipts,times.localMs),report);
const escape = s => s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const list = items => "<ol>"+items.map(item=>"<li>"+escape(item.text)+"</li>").join("")+"</ol>";
// Neutral room assignment, with the study key kept in the moderator protocol.
const rooms = [["Cedar",0,1],["Maple",2,0],["Birch",0,0],["Oak",2,1]];
const forms = rooms.map(([name,task,method])=>{
  const trial = report.cases[task];
  const {forecast,evidence,game} = selectionInput(task);
  const entry = trial.entries[method];
  equal(entry.valid,true);
  equal(entry.ids.length,3);
  deepStrictEqual(evidence,trial.evidence);
  const player = task===0?"Dak Prescott":"CeeDee Lamb";
  return `<section id="${name}">
<p class="tag">${name} · Dallas at Los Angeles · Week 15</p>
<h2>What changes for Dallas?</h2>
<p>Start with everyone at 100%. Open the scenario below and explain how the estimate changes, why it changes and what limits your confidence.</p>
<p class="number">${formatProbability(forecast.baselineProbability)} <small>baseline</small></p>
<details><summary>Set ${player} participation to 50%</summary>
<p class="number">${formatProbability(forecast.probability)} <small>scenario</small></p>
<p><strong>${(forecast.scenarioDelta*100).toFixed(1)} percentage points</strong> · ${forecastMix(forecast.marketImplied)}</p>
<p>${player} at 50%. All other controls remain at 100%.</p>
${list(selectComparisonEvidence(entry.ids,evidence))}
<p>Participation is hypothetical. Effects are hand-set. Uncertainty is illustrative.</p>
<details><summary>All available facts</summary>${list(evidence)}</details></details>
<footer>Frozen nflverse inputs checked ${escape(game.sourceUpdatedAt)}. ${task===0?"No precise quote time is available.":"Paired prices are removed for this exercise."} Model ${forecast.modelVersion}. Independent educational exercise. No wagering advice.</footer>
</section>`;
});
console.log(`<!doctype html><html lang="en"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Road to Six | Frozen study</title>
<style>
*{box-sizing:border-box}body{font:17px/1.55 system-ui,sans-serif;color:#0b2544;background:#edf3f9;margin:0}main{width:min(720px,100%);margin:auto;padding:4vw 16px}h1,.tag{font-size:14px;text-transform:uppercase;letter-spacing:.1em;font-weight:750}section,nav{background:white;padding:clamp(18px,4vw,42px);border-top:5px solid #0b56a8;border-radius:4px}section{display:none}section:target{display:block}main:has(section:target) nav{display:none}h2{margin:0;font-size:clamp(30px,5vw,44px);line-height:1.1}a,summary{display:block;cursor:pointer;background:#e9f2fd;color:#063f87;font-weight:700;padding:15px;margin:10px 0}summary{display:list-item}summary:focus-visible,a:focus-visible{outline:3px solid #095ca8;outline-offset:3px}.number{font-size:36px;font-weight:750;line-height:1;margin:24px 0}.number small,footer{font-size:14px;color:#435873}footer{border-top:1px solid #abc1d7;margin-top:25px;padding-top:18px;overflow-wrap:anywhere}li{margin:.8em 0}ol{padding-left:1.5em}
</style><main><h1>Road to Six · Frozen study</h1><nav><h2>Moderator preview</h2><p>Use the assigned room in the study protocol. Each task opens in this file. Go back to choose the next room. No answers are collected.</p>${rooms.map(([name])=>'<a href="#'+name+'">'+name+'</a>').join("")}</nav>${forms.join("")}</main></html>`);
