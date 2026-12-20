"use client";

import { useState } from "react";
import { formatProbability as percent } from "../lib/forecast.mjs";
import { forecastMix } from "../lib/scenario-comparison.mjs";

export type ReplayData = {
  asOf: string;
  version: string;
  source: { name: string; url: string; license: string };
  games: Array<{ id: string; opponent: string; date: string; football: number; market: number; blend: number; outcome: number }>;
};

const date = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });

export default function Replay({ data }: { data: ReplayData }) {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const game = data.games[index];
  const delta = (game.blend - game.football) * 100;
  const result = game.outcome === 1 ? "Dallas won" : game.outcome === 0 ? "Dallas lost" : "The game ended in a tie";
  const bars = [["Football only", game.football], ["Market only", game.market], [forecastMix(game.market), game.blend]] as const;
  return (
    <article className="hero-forecast replay" id="replay" aria-labelledby="replay-title" tabIndex={-1}>
      <span className="eyebrow">Historical replay · 2025</span>
      <h2 id="replay-title">Dallas win probability</h2>
      <label htmlFor="replay-game">Choose a home game</label>
      <select id="replay-game" value={index} onChange={(e) => { setIndex(Number(e.target.value)); setRevealed(false); }}>
        {data.games.map((g, i) => <option key={g.id} value={i}>{g.opponent} · {date.format(new Date(g.date))}</option>)}
      </select>
      <div className="replay-comparison" aria-live="polite" aria-atomic="true">
        {bars.map(([label, value]) => <div key={label}>
          <span>{label}</span><strong>{percent(value)}</strong>
          <div className="replay-track" aria-hidden="true"><i style={{ width: percent(value) }} /></div>
        </div>)}
        <p>Adding market data {delta >= 0 ? "raised" : "lowered"} the estimate by <strong>{Math.abs(delta).toFixed(1)} percentage points</strong>.</p>
      </div>
      <button className="replay-result" type="button" aria-expanded={revealed} aria-controls="replay-outcome"
        onClick={() => setRevealed(!revealed)}>{revealed ? "Hide result" : "Reveal result"}</button>
      <div id="replay-outcome" role="status">
        {revealed && <p><strong>{result}.</strong> {game.outcome === 0.5 ? "The backtest scores a tie as 0.5." : "A probability describes uncertainty, not a guaranteed outcome."} <a href="#model">See the full backtest</a>.</p>}
      </div>
      <details>
        <summary>Replay data and limits</summary>
        <p>Retrospective example, not a live forecast. Elo uses earlier games. Market prices exclude the bookmaker margin, but their exact quote times are unknown. No AI call is needed.</p>
        <p>{data.version} · <a href={data.source.url}>{data.source.name}</a> · verified {data.asOf}. {data.source.license}</p>
      </details>
    </article>
  );
}
