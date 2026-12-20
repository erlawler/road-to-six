import { useState } from "react";
import { reviewCase, reviewCases } from "../lib/review-case.mjs";
import "./decision-review.css";

type Benchmark = {
  games: number; footballOnlyBrier: number; marketAwareBrier: number; marketBaselineBrier: number;
};

// Frozen, rounded study stimuli. Never substitute a live matchup or call a provider here.
const pilotTasks = [
  { name: "Dak Prescott", result: "60.5%", change: "-1.8 pp" },
  { name: "Jonathan Taylor", result: "63.1%", change: "+0.8 pp" },
];

function PilotReplay() {
  const [index, setIndex] = useState(0);
  const task = pilotTasks[index];
  return (
    <div className="pilot-replay">
      <label htmlFor="pilot-task">Replay a synthetic task · Dallas at Indianapolis</label>
      <select id="pilot-task" value={index} onChange={(event) => setIndex(Number(event.target.value))}>
        {pilotTasks.map(({ name }, i) => <option key={name} value={i}>{name} at 50%</option>)}
      </select>
      <p aria-live="polite" aria-atomic="true">
        <strong>62.3% to {task.result} · {task.change}</strong>
        {task.name} at 50% in both views. All others at 100%. One pp is one percentage point.
      </p>
      <dl>
        <dt>A · Instant</dt>
        <dd>The market stays fixed. Football carries 20% of the forecast, so the lineup change has a smaller effect.</dd>
        <dt>B · Simulated AI selection</dt>
        <dd>Player effects are assumptions and the range is illustrative. Both cautions were already on screen.</dd>
      </dl>
    </div>
  );
}

// Pure offline examples. Each radio reveals one independently evaluated result.
export function DecisionReview({ benchmark, canExplore }: { benchmark: Benchmark; canExplore: boolean }) {
  return (
    <section id="ai-decisions" aria-labelledby="review-heading" className="six-review">
      <div className="six-intro">
        <p className="six-label">Product case · Eric Lawler</p>
        <h2 id="review-heading">Why code owns the forecast</h2>
        <p>A fan changes one player’s availability. What moved the forecast? Code calculates the probability and writes the facts. AI can choose up to three of those facts, but it cannot change the number.</p>
        <p className="six-benchmark">
          <strong>{benchmark.games} games · Brier score, lower is better</strong>
          <span>Football alone <b>{benchmark.footballOnlyBrier.toFixed(3)}</b></span>
          <span>Blended forecast <b>{benchmark.marketAwareBrier.toFixed(3)}</b></span>
          <span>Market alone <b>{benchmark.marketBaselineBrier.toFixed(3)}</b></span>
        </p>
        <p>The blend trailed the market in the 2024 to 2025 backtest. Historical quotes lack exact timestamps. So I tested a narrower question: does changing which facts appear help explain the result?</p>
        <p><a className="six-study-link" href="#selection-results">Compare the free ranking with three models</a></p>
        <p><a className="six-study-link" href="#synthetic-research">See the synthetic research case study</a></p>
      </div>
      <div className="six-check">
        <p className="six-label">Contract replay · Synthetic examples</p>
        <h3>Can AI change the number?</h3>
        <p>Choose a response to see how the evaluator handles it. No provider call, spend or production event.</p>
        <fieldset>
          <legend>Response to test</legend>
          {reviewCases.map(item => {
            const replay = reviewCase(item.id);
            return (
              <div className="six-option" key={item.id}>
                <label>
                  <input type="radio" name="review-case" value={item.id}
                    defaultChecked={item.id === "changed"} aria-describedby={"explain-" + item.id} />
                  {item.name}
                </label>
                <div className="six-output" id={"explain-" + item.id}>
                  <p>{replay.input}</p>
                  <strong>{replay.decision}.</strong>
                  <p>{replay.count}/{replay.total} checks passed. {replay.failures.length > 0 && "Failed: " + replay.failures.join(", ") + "."}</p>
                  <p>Calculated: {replay.authority} · Submitted: {replay.submitted} · Shown: {replay.authority}</p>
                </div>
              </div>
            );
          })}
        </fieldset>
      </div>
      <section className="six-decision" id="synthetic-research" aria-labelledby="pilot-heading">
        <p className="six-label">Synthetic research case study · December 17, 2026 · v33</p>
        <h3 id="pilot-heading">Why I kept the instant explanation</h3>
        <p><strong>Five AI personas, no human participants.</strong> I tested whether a different third fact helped explain a lineup change. The alternative simulated an allowed AI selection. It was not a live model response.</p>
        <div className="pilot-layout">
          <div>
            <h4>0 of 5 scored higher with the alternative</h4>
            <p>All ten answers earned 5/5. With both views at the ceiling, this test couldn’t detect an improvement. All five agents preferred the instant view, but preference alone didn’t justify paying for AI by default.</p>
            <p><strong>What the score missed:</strong> all five instant answers named the 20% football weight. None did with the alternative. That pattern emerged after scoring, so I kept it separate from the original test.</p>
          </div>
          <PilotReplay />
        </div>
        <p className="pilot-decision"><strong>What I changed.</strong> With two or more controls changed, player facts pushed the weight out of all 57 combinations I checked. I moved it beside the result, named the players and used one decimal for probabilities. AI selection stays optional.</p>
        <details className="pilot-method">
          <summary>Inspect the scoring, engineering check and next test</summary>
          <p><strong>Design.</strong> Two fan personas, a technical PM, an AI engineer and an analyst each completed two text tasks, one per view, before learning the labels. Three saw A first and two saw B first. Agents can share biases. This did not measure human comprehension, adoption or production AI quality.</p>
          <p><strong>Scoring.</strong> One point each for direction, size in percentage points, cause with the market fixed, a meaningful limitation and distinguishing a scenario from a report. No task answer made an unsupported claim. After the product walkthrough, all five identified code as the calculator.</p>
          <p><strong>Engineering check.</strong> I set each of six controls to either 50% or 100% and excluded the unchanged baseline. In v33, the first three facts included the market weight in 6 of 6 single changes and 0 of 57 multiple changes. The revised result shows the mix in all 63 cases, independently of fact selection. Without paired prices it says “Football only.”</p>
          <p><strong>Next test with people.</strong> Ask five people to explain the size of the change without prompting. Expand paid selection only if verified AI outputs improve at least three paired scores, all five know code sets the number and no unsupported claims appear.</p>
          <p>Source: Road to Six persona pilot, December 17, 2026. Dallas at Indianapolis · October 29, 2026 snapshot · elo-market-v1.2.0. Exact market quote times are unavailable.</p>
          <nav aria-label="Research sources">
            <a href="https://github.com/erlawler/road-to-six/blob/main/docs/usability-session-kit.md" target="_blank" rel="noreferrer">Comparison protocol</a>
            <a href="https://raw.githubusercontent.com/nflverse/nfldata/71a12ace57c76dd0dbf0397d80e00855375195bf/data/games.csv" target="_blank" rel="noreferrer">Frozen nflverse data (CSV)</a>
          </nav>
        </details>
        <nav aria-label="Check the evidence">
          <a href={canExplore ? "#forecast" : "#replay"}>{canExplore ? "Try a scenario" : "Replay a game"}</a>
          <a href="#model">Check the benchmark</a>
          <a href="#runtime-evidence">Review runtime evidence</a>
          <a href="#case-study">See the separate live test</a>
        </nav>
      </section>
    </section>
  );
}
