"use client";

import { useState } from "react";
import report from "./data/selection-report.json";

const labels: Record<string, string> = {
  baseline_change:"Baseline change", control_quarterback:"Prescott", control_lamb:"Lamb",
  control_pickens:"Pickens", control_defense:"Defense", control_opponentStar:"Opposing player",
  sensitivity_limits:"Sensitivity limits", market_weight:"Market weighting", football_only:"Football only",
};
const notes: Record<string,string> = {
  quarterback:"Both models chose a caution about the assumptions instead of explaining the 20% football weight.",
  offsets:"All three paths surfaced both changes. They work in opposite directions, so the net effect is small.",
  "no-market":"Both models included a caution but left out why the market disappeared. The forecast itself still shows the basis.",
  crowded:"The original rule chose Lamb and Pickens. Ranking by individual effect surfaces the defense and the opposing player. The two changes pull in opposite directions.",
};
const usd = (micros:number) => micros ? "$" + (micros/1e6).toFixed(6) : "$0";

export function SelectionResults() {
  const [index, setIndex] = useState(3);
  const selected = report.cases[index];
  return <article className="runtime-evidence selection-results" id="selection-results" aria-labelledby="selection-title">
    <p className="eyebrow">Model comparison · December 20, 2026</p>
    <h3 id="selection-title">Did AI choose more useful facts?</h3>
    <p><strong>The free ranking found 8 of 8 target facts.</strong> The original rule found 6. I revised it after reviewing these four examples, so this is a replay. Both models preserved the forecast. Human comprehension is still untested.</p>
    <div className="selector-cards">
      {report.paths.slice(0,-1).map((path,i) => <div key={path.name}>
        <h4>{path.name}</h4>
        <b>{path.matches} / {path.possible} <span>target facts</span></b>
        <div className="target-count" aria-hidden="true">
          {Array.from({length:path.possible}, (_, n) => <span className={n<path.matches?"hit":""} key={n}/>)}
        </div>
        <dl>
          <div><dt>Valid</dt><dd>{path.passed} / {path.attempts}</dd></div>
          <div><dt>Median</dt><dd>{i===0 ? (path.medianMs < 1 ? "Under 1 ms¹" : path.medianMs.toFixed(2)+" ms¹") : (path.medianMs/1000).toFixed(2)+" s"}</dd></div>
          <div><dt>Est. total</dt><dd>{usd(path.micros)}</dd></div>
        </dl>
      </div>)}
    </div>
    <p className="selector-footnote">¹ Local selection only, measured in batches. Remote timings include the tool call and validation. One trial per model per case. Estimated cost at December 20 rates {usd(report.totalMicros)}. The original {usd(report.recordedMicros)} estimate used an outdated Sol rate.</p>
    <div className="selector-replay">
      <label htmlFor="selector-case">Review a decision</label>
      <select id="selector-case" value={index} onChange={event=>setIndex(Number(event.target.value))}>
        {report.cases.map((item, n)=><option key={item.id} value={n}>{item.title}</option>)}
      </select>
      <div aria-live="polite" aria-atomic="true">
        <p>{selected.evidence[0].text}</p>
        <p><strong>{notes[selected.id]}</strong></p>
        <dl className="selector-picks">
          <div><dt>Target facts</dt><dd>{selected.targets.map(id => labels[id]).join(" · ")}</dd></div>
          {selected.entries.map((entry, n) => <div key={report.paths[n].name}>
            <dt>{report.paths[n].name}</dt>
            <dd>{entry.ids.filter(id=>id!=="baseline_change").map(id=>labels[id]).join(" · ")} <b>{entry.matches}/{entry.possible}</b></dd>
          </div>)}
        </dl>
      </div>
      <details className="showcase-trace" key={selected.id}>
        <summary>Read every available fact</summary>
        <ul>{selected.evidence.map(item => <li key={item.id}><b>{labels[item.id]}</b> · {item.text}</li>)}</ul>
      </details>
    </div>
    <p>Every path had to include the baseline change. The other two facts earned one point each for matching the authored key. A different choice can be reasonable. Stored choices are replayed with the current display precision. Small changes use two decimals. No paid request is made.</p>
    <p><a href="https://github.com/erlawler/road-to-six/blob/main/docs/selection-comparison.md">Scoring method and receipts</a> · <a href="#agent-results">Agent evaluation</a> · <a href="#ask-scenario">Try a scenario</a></p>
  </article>;
}
