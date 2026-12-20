"use client";

import { useState } from "react";
import report from "./data/selection-report.json";

const labels: Record<string, string> = {
  baseline_change:"Baseline change", control_quarterback:"Prescott", control_lamb:"Lamb",
  control_pickens:"Pickens", control_defense:"Defense", control_opponentStar:"Opposing player",
  sensitivity_limits:"Sensitivity limits", market_weight:"Market weighting", football_only:"Football only",
};
const notes: Record<string,string> = {
  quarterback:"Every model chose a caution about the assumptions. The free view explained the 20% football weight.",
  offsets:"Every method surfaced both changes. They work in opposite directions, so the net effect is small.",
  "no-market":"Every model included a caution and omitted why the market disappeared. The free view kept the football-only explanation.",
  crowded:"The defense and opposing player pull the forecast in opposite directions. The instant ranking shows both. Every model left out the opposing player.",
};
const usd = (micros:number) => micros ? "$" + (micros/1e6).toFixed(6) : "$0";
const seconds = (ms:number) => (ms/1000).toFixed(2)+" s";
// Per 1,000 requests in cents. Round before converting to floating point dollars.
const perThousand = (micros:number, attempts:number) => "$" + (Math.round(micros / (10 * attempts)) / 100).toFixed(2);
const byId = (id:string) => report.paths.find(path => path.id === id)!;
const original = byId("luna");
const compact = byId("compact");
const reduction = Math.round(100 * (1 - compact.micros / original.micros));
const paid = report.paths.filter(path=>path.micros>0).sort((a,b)=>a.micros-b.micros);
const primary = [
  { path:byId("instant"), role:"Default", title:"Instant ranking" },
  { path:compact, role:"Optional · fact IDs only", title:"GPT-5.6 Luna" },
  { path:original, role:"Previous · full response", title:"GPT-5.6 Luna" },
];

export function SelectionResults() {
  const [index, setIndex] = useState(3);
  const selected = report.cases[index];
  const choices = selected.entries.map((entry, n) => ({ ...report.paths[n], ...entry }));
  const remote = choices.filter(choice => choice.micros>0);
  const identical = remote.every(choice => choice.ids.join() === remote[0].ids.join());
  const replay = [
    ...choices.filter(choice => choice.micros===0),
    ...(identical ? [{ ...remote[0], name:"All four AI options" }] : remote),
  ];
  return <article className="runtime-evidence selection-results" id="selection-results" aria-labelledby="selection-title">
    <p className="eyebrow">Model comparison · December 20, 2026</p>
    <h3 id="selection-title">Did AI choose more useful facts?</h3>
    <p><strong>The free ranking found 8 of 8 target facts.</strong> The original rule found 6. I revised it after seeing these four cases. All four paid options found the same 5. Human comprehension is still untested.</p>
    <div className="selector-cards">
      {primary.map(({path,role,title}) => <div key={path.id}>
        <span className="selector-role">{role}</span>
        <h4>{title}</h4>
        <b>{path.matches} / {path.possible} <span>target facts</span></b>
        <div className="target-count" aria-hidden="true">
          {Array.from({length:path.possible}, (_, n) => <span className={n<path.matches?"hit":""} key={n}/>)}
        </div>
        <dl>
          <div><dt>Valid</dt><dd>{path.passed} / {path.attempts}</dd></div>
          <div><dt>Median</dt><dd>{path.medianMs < 1 ? "Under 1 ms" : seconds(path.medianMs)}</dd></div>
          <div><dt>Cost for 4</dt><dd>{usd(path.micros)}</dd></div>
        </dl>
      </div>)}
    </div>
    <p><strong>{reduction}% lower estimated cost for optional AI.</strong> I asked Luna to return only the IDs of the facts it chose. Code supplies the verified numbers and wording. The choices stayed the same in all four cases.</p>
    <details className="selector-costs">
      <summary>Compare cost and speed across all three models</summary>
      <p>Each option passed all four forecast checks. The 1,000-run estimate scales the same mix of examples at December 20 rates. Actual traffic and token use will vary.</p>
      <ul>
        {paid.map(path=><li key={path.id}>
          <strong>{path.name}{path.id==="luna" ? " · full response" : ""}</strong>
          <span>{seconds(path.medianMs)} median</span>
          <span>{usd(path.micros)} for 4</span>
          <strong>{perThousand(path.micros,path.attempts)} per 1,000</strong>
        </li>)}
      </ul>
      <p>The first eight trials cost an estimated {usd(report.originalRepricedMicros)} after correcting the Sol rate. The original estimate was {usd(report.originalRecordedMicros)}. The next eight added {usd(report.additionalMicros)}, for {usd(report.totalMicros)} overall. These are token-based estimates rounded up per trial.</p>
    </details>
    <p className="selector-footnote">Local timing covers selection only. Remote timing includes the required forecast tool and validation. One run per paid option per case. Replaying these results is free.</p>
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
          {replay.map(entry => <div key={entry.name}>
            <dt>{entry.name}</dt>
            <dd>{entry.ids.filter(id=>id!=="baseline_change").map(id=>labels[id]).join(" · ")} <b>{entry.matches}/{entry.possible}</b></dd>
          </div>)}
        </dl>
      </div>
      <details className="showcase-trace" key={selected.id}>
        <summary>Read every available fact</summary>
        <ul>{selected.evidence.map(item => <li key={item.id}><b>{labels[item.id]}</b> · {item.text}</li>)}</ul>
      </details>
    </div>
    <p>The baseline change was required. Each of the other two facts earned one point for matching the authored key. A different choice can be reasonable. The scores measure agreement with that key.</p>
    <p><a href="https://github.com/erlawler/road-to-six/blob/main/docs/selection-comparison.md">Scoring method and receipts</a> · <a href="#agent-results">Agent evaluation</a> · <a href="#ask-scenario">Try a scenario</a></p>
  </article>;
}
