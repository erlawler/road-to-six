"use client";

import { useState } from "react";
import { answerScenario, type ScenarioReply } from "../lib/scenario-query.mjs";
import { calculateForecast, DEFAULT_CONTROLS, type ForecastGame, type ScenarioControls } from "../lib/forecast.mjs";
import { formatPointChange, comparisonProbability } from "../lib/scenario-comparison.mjs";
import pregame from "./data/pregame-first.json";
import { evidenceTime } from "./showcase-format";

type Active = {
  game:ForecastGame; ratings:Record<string,number>; controls:ScenarioControls;
  label:string; verified:string; marketTime?:string; onApply:(controls:ScenarioControls)=>void;
};

const frozen = {
  game:{opponent:pregame.opponent, opponentName:"Los Angeles Rams", venue:pregame.venue as "away",
    cowboysMoneyline:pregame.dallasLine, opponentMoneyline:pregame.opponentLine},
  ratings:{DAL:pregame.dallasElo,[pregame.opponent]:pregame.opponentElo},
  verified:pregame.sourceChecked, label:"Week 15 · Los Angeles Rams",
};

export function ScenarioDesk({active:live}:{active:Active|null}) {
  const [useFrozen,setUseFrozen] = useState(false);
  const active = useFrozen ? null : live;
  const [practice,setPractice] = useState<ScenarioControls>(DEFAULT_CONTROLS);
  const [question,setQuestion] = useState("");
  const [answer,setAnswer] = useState<{reply:ScenarioReply; signature:string}|null>(null);
  const context = active ?? frozen;
  const controls = active?.controls ?? practice;
  const signature = (values: ScenarioControls) => (Object.keys(DEFAULT_CONTROLS) as (keyof ScenarioControls)[]).map(key=>values[key]).join(",");
  const shown = answer?.signature === signature(controls) ? answer.reply : null;
  const result = calculateForecast({...context,controls});
  function ask(input:string, base:ScenarioControls=controls) {
    const reply = answerScenario(input, {...context,controls:base});
    if (reply.kind === "refuse") {
      setAnswer({reply,signature:signature(controls)});
      return;
    }
    if (reply.kind === "adjust" || reply.kind === "reset") {
      if (active) active.onApply(reply.next);
      else setPractice(reply.next);
    }
    setQuestion("");
    setAnswer({reply,signature:signature(reply.next)});
  }
  const change = formatPointChange(result.scenarioDelta * 100);
  return <section id="ask-scenario" className="scenario-desk" aria-labelledby="ask-heading">
    <div className="ask-intro">
      <span className="eyebrow">{active ? "Scenario explorer" : "Frozen practice scenario"}</span>
      <h2 id="ask-heading">What if the lineup changes?</h2>
      <p><strong>{context.label}</strong></p>
      <p>{active ? "Changes carry into the forecast controls. Follow up with another assumption or ask why the estimate moved."
        : "Practice with the Dallas pregame record captured December 20, 2026. This exercise stays separate from current games and final scores."}</p>
      {live && <button type="button" className="ask-switch" onClick={()=>{
        setUseFrozen(!useFrozen);
        setQuestion("");
        setAnswer(null);
      }}>{useFrozen ? "Return to the selected game" : "Practice with the frozen Week 15 matchup"}</button>}
      <p className="ask-limit">Local rules interpret your question. Questions stay on this device. No player status lookup or paid AI call.</p>
    </div>
    <div className="ask-work">
      <div className="ask-pair">
        <span>All at 100% <b>{comparisonProbability(result.baselineProbability,result.scenarioDelta)}</b></span>
        <span>Dallas scenario <b>{comparisonProbability(result.probability,result.scenarioDelta)}</b></span>
        <span>Change <b>{change} pp</b></span>
      </div>
      <label htmlFor="scenario-question">Set participation or ask for an explanation</label>
      <div className="ask-input">
        <input id="scenario-question" type="text" autoComplete="off" maxLength={180} aria-describedby="ask-help"
          value={question} placeholder="What if Dak plays 50%?" onChange={event=>setQuestion(event.target.value)}
          onKeyDown={event=>{ if (event.key==="Enter" && !event.nativeEvent.isComposing) {event.preventDefault(); ask(question);} }} />
        <button type="button" onClick={()=>ask(question)}>Ask</button>
      </div>
      <p id="ask-help">Use 0% to 100% in steps of 10. Try Dak, Lamb, Pickens, Williams, defense or opponent. One pp is one percentage point.</p>
      <div className="ask-prompts" role="group" aria-label="Example questions">
        {["Dak 50% and Lamb 80%", "Now defense at 70%", "Why?", "Compare without market", "Reset"].map(input =>
          <button type="button" key={input} onClick={()=>ask(input)}>{input}</button>)}
      </div>
      {!active && <button type="button" className="ask-sample"
        onClick={()=>ask("Lamb 90%, Pickens 80%, defense 50%, opponent 40%", DEFAULT_CONTROLS)}>Replay four changes from the model comparison</button>}
      <div role="status" aria-live="polite" aria-atomic="true" className="ask-reply">
        {shown && <p>{shown.message}</p>}
        {shown && shown.kind!=="refuse" && <p>{shown.mix} · {shown.model}</p>}
      </div>
      <details>
        <summary>Calculation steps and sources</summary>
        {shown && shown.kind!=="refuse" && <ol>{shown.steps.map(step=><li key={step}>{step}</li>)}</ol>}
        <p>nflverse football evidence checked {evidenceTime(context.verified)}. {active?.marketTime ? "Market read " + evidenceTime(active.marketTime) + "." :
          result.marketImplied === null ? "No paired prices applied." : "Snapshot prices have no exact quote time."}</p>
        <p>Effects are illustrative assumptions. Rounding can affect the displayed difference. <a href="#model">Model audit</a> · <a href="#forward-record">Pregame receipts</a></p>
      </details>
    </div>
  </section>;
}
