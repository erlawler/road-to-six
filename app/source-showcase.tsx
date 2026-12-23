"use client";

import { useState } from "react";
import { SelectionResults } from "./selection-results";
import type { GameWeather } from "@/lib/game-weather.mjs";
import type { Prospective } from "@/lib/prospective.mjs";
import { formatProbability } from "@/lib/forecast.mjs";
import type { SourceHealth } from "@/lib/source-health.mjs";
import { evidenceTime, numberLabel } from "./showcase-format";
import reliabilityReport from "./data/reliability-report.json";

export type SourceHealthView = SourceHealth & {
  prospective?: Prospective;
  daily?: { day:string; attempts:number; validated:number; fallbacks:number; medianMs:number; p95Ms:number|null }[] | null;
  runtime?: { from: string; through: string; attempts: number; validated: number; fallbacks: number; meanMs: number | null } | null;
};

function PregameScoreboard({ report }: { report?:Prospective }) {
  return <article className="runtime-evidence" id="forward-record" aria-labelledby="forward-title">
    <p className="eyebrow">Prospective evaluation</p>
    <h3 id="forward-title">Forecasts captured before kickoff</h3>
    {!report ? <p>Waiting for a verified read. No results inferred.</p> : <>
      <p>Each baseline is frozen before play. Only a matching, verified final can be scored. The 544 historical games are separate.</p>
      <dl className="usage-facts">
        <div><dt>Paired finals</dt><dd>{report.paired} / {report.games.length}</dd></div>
        {(["football","market","blend"] as const).map(key => <div key={key}><dt>{key === "football" ? "Football" : key === "market" ? "Market" : "Blend"} Brier</dt><dd>{report[key] === null ? "Pending" : numberLabel(report[key],4)}</dd></div>)}
      </dl>
      <p>Lower Brier is better. The three scores use the same games with paired prices. A tie counts as half a win. A small sample cannot establish an advantage.</p>
      {!report.available && <p role="status">The additional observation store is unavailable. Only the published receipt is shown.</p>}
      {report.invalid > 0 && <p role="status">Excluded {report.invalid} invalid or duplicate observations.</p>}
      {report.games.map(game => <details className="showcase-trace" key={game.kickoffAt + game.opponent}>
        <summary>Week {game.week} · {game.opponent} · Dallas {formatProbability(game.blend)} · {game.outcome === null ? "Unscored" : game.outcome === 1 ? "Win" : game.outcome === 0 ? "Loss" : "Tie"}</summary>
        <p>Frozen {evidenceTime(game.capturedAt)}. Kickoff {evidenceTime(game.kickoffAt)}.</p>
        <p>Football {formatProbability(game.football)} · Market {formatProbability(game.market)} · Blend {formatProbability(game.blend)}</p>
        <p><code>{game.dataVersion}</code> · {game.model}</p>
      </details>)}
      <p><a href="https://github.com/erlawler/road-to-six/blob/main/docs/prospective-forecast.md">Inspect the frozen inputs and scoring rules</a></p>
    </>}
  </article>;
}

function TrendTable({ health }: { health: SourceHealthView }) {
  const days = health.daily;
  if (!days || days.reduce((sum, row) => sum + row.attempts, 0) !== health.runtime?.attempts) return <p>Daily breakdown unavailable. No trend inferred.</p>;
  if (!days.length) return null;
  return <details className="showcase-trace">
    <summary>Daily validation, fallback and latency</summary>
    <p>Days with recorded requests in UTC. The first and last dates may be partial. p95 requires at least 30 attempts in a day. Validation checks the output contract, not forecast accuracy.</p>
    <div className="evidence-scroll" role="region" tabIndex={0} aria-label="Daily AI results">
      <table><caption>Last seven days of explanation requests</caption>
        <thead><tr>{["Date","Attempts","Passed","Fallbacks","Median","p95"].map(title => <th key={title} scope="col">{title}</th>)}</tr></thead>
        <tbody>{days.map(day => <tr key={day.day}>
          <th scope="row">{day.day}</th><td>{day.attempts}</td><td>{day.validated} ({Math.round(100*day.validated/day.attempts)}%)</td><td>{day.fallbacks}</td>
          <td>{day.medianMs} ms</td><td>{day.p95Ms === null ? "Small sample" : day.p95Ms + " ms"}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <p>Each paid explanation has its own cost estimate or reserve. Aggregate spending stays in the operator report. Qualification trials are measured separately.</p>
  </details>;
}

function AgentResults() {
  return <article className="runtime-evidence" id="agent-results" aria-labelledby="agent-title">
    <p className="eyebrow">Agent evaluation · December 20, 2026</p>
    <h3 id="agent-title">When should an agent stop answering?</h3>
    <p>A guided agent used all five public tools before and after kickoff. Before play, each team’s last three games matched the comparison, even though the teams had different bye weeks. After kickoff, the tools withheld new answers until a final could be verified.</p>
    <dl className="usage-facts">
      <div><dt>Observed read calls</dt><dd>12</dd></div>
      <div><dt>Expected statuses</dt><dd>12 / 12</dd></div>
      <div><dt>Residual game objects</dt><dd>5</dd></div>
    </dl>
    <p><strong>What changed.</strong> Five unavailable responses still contained the prior game. An agent could have treated it as current. Unavailable responses now clear the game object. The offline check exercises six requests in each of eight conditions, including the exact kickoff boundary and a failed refresh.</p>
    <p>These are guided tool checks. They do not measure autonomous tool choice, answer quality in general or human comprehension.</p>
    <p><a href="https://github.com/erlawler/road-to-six/blob/main/docs/mcp-agent-evaluation.md">Inspect the traces and regression tests</a> · <a href="#synthetic-research">Compare with the five simulated personas</a></p>
  </article>;
}

function SimulatedChecks() {
  const [testFilter, setTestFilter] = useState("All checks");
  const categories = ["All checks", ...new Set(reliabilityReport.results.map((item) => item.category))];
  const results = reliabilityReport.results.filter((item) => testFilter === "All checks" || item.category === testFilter);
  return <details className="reliability-all-checks simulated-control-tests"><summary>Separate test evidence: {reliabilityReport.passed}/{reliabilityReport.total} simulated checks passed</summary>
    <p>These executable tests inject synthetic inputs and failures. They are separate from the production observations above. Output validation checks bounded structured claims, not unrestricted AI writing.</p>
    <div className="reliability-run-evidence"><p><strong>Test run:</strong> {evidenceTime(reliabilityReport.runAt)} · {reliabilityReport.suiteVersion} · {reliabilityReport.paidProviderCalls} paid provider calls.</p><p><strong>Release target:</strong> 100% of declared checks pass. Production uptime, model accuracy, provider-only latency and cost per decision from these tests: <strong>Unmeasured</strong>.</p><details><summary>Tested source fingerprint and limitations</summary><p>SHA-256: <code>{reliabilityReport.sourceFingerprint.value}</code></p><p>Base source commit: <code>{reliabilityReport.baseCommit}</code>. The fingerprint identifies the tested files, including changes after that base.</p><ul>{reliabilityReport.limits.map((limit) => <li key={limit}>{limit}</li>)}</ul></details></div>
    <div className="reliability-filter"><label htmlFor="reliability-filter">Inspect a control family</label><select id="reliability-filter" value={testFilter} onChange={(event) => setTestFilter(event.target.value)}>{categories.map((category) => <option key={category}>{category}</option>)}</select><span aria-live="polite">{results.length} checks shown</span></div>
    <div className="reliability-check-list">{results.map((result) => <details key={result.id} className="reliability-check"><summary><span className={result.passed ? "check-pass" : "check-fail"}>{result.passed ? "PASS" : "FAIL"}</span><span>{result.label}<small>{result.category} · Simulated test</small></span></summary><p>{result.detail}</p><dl><div><dt>Expected</dt><dd>{result.expected}</dd></div><div><dt>Observed</dt><dd>{result.observed}</dd></div></dl></details>)}</div>
  </details>;
}

export function ReliabilityTower({ health, loading, error, onRefresh }: { health: SourceHealthView | null; loading: boolean; error: string | null; onRefresh: () => void }) {
  const stop = health?.trace.find(item=>item.step==="Verify current league week" && item.status==="unavailable");
  return <section className="showcase-reliability" id="reliability" aria-labelledby="dashboard-title">
    <div className="section-heading compact"><span className="section-number">LIVE</span><div><span className="eyebrow">AI Reliability Dashboard</span><h2 id="dashboard-title">Trace the evidence behind the answer.</h2><p>Inspect the saved production snapshot and its latest refresh outcome. See when AI fell back to a calculated answer and compare all three approaches in a fixed test.</p></div></div>
    <div className="showcase-read-bar"><p><span className={`evidence-badge ${!health || health.status !== "current" ? "warning" : ""}`}>{loading ? "Reading source health" : health ? `${health.status} source health` : "Source health unavailable"}</span><span>Observed: {evidenceTime(health?.observedAt)}</span></p><button type="button" className="showcase-read-button" onClick={onRefresh} disabled={loading}>{loading ? "Reading…" : "Recheck evidence"}</button></div>
    {stop && <p className="usage-tie"><strong>Matchup check.</strong> {stop.detail}</p>}
    {error ? <p role="status" className="showcase-unavailable">{error}</p> : null}
    <div className="reliability-summary-grid production-health-grid">
      <article><span>Latest football refresh</span><strong>{health?.latestOutcome ?? "Not verified"}</strong><p>Last success: {evidenceTime(health?.lastSuccessAt)}<br />Last attempt: {evidenceTime(health?.lastAttemptAt)}</p></article>
      <article><span>Snapshot review age</span><strong>{health?.snapshotAgeDays === null || health?.snapshotAgeDays === undefined ? "Unknown" : `${health.snapshotAgeDays} day${health.snapshotAgeDays === 1 ? "" : "s"}`}</strong><p>Source validation: {health?.sourceValidation ?? "Waiting for a saved-state read"}. Freshness and complete coverage are separate checks.</p></article>
      <article><span>Latest successful duration</span><strong>{health?.lastSuccessfulDurationMs === null || health?.lastSuccessfulDurationMs === undefined ? "Unmeasured" : `${numberLabel(health.lastSuccessfulDurationMs / 1000, 2)} s`}</strong><p>One recorded refresh duration, when available. This is not uptime, an average latency, or AI performance.</p></article>
    </div>
    <div id="runtime-evidence" className="runtime-evidence" aria-labelledby="runtime-title" role="region">
      <h3 id="runtime-title">Runtime evidence</h3>
      {health?.runtime ? <>
        <p>Recorded explanation requests in the last 7 days, through {evidenceTime(health.runtime.through)}.</p>
        <dl className="usage-facts">
          <div><dt>Attempts</dt><dd>{health.runtime.attempts}</dd></div>
          <div><dt>Validated AI</dt><dd>{health.runtime.validated}</dd></div>
          <div><dt>Calculated fallbacks</dt><dd>{health.runtime.fallbacks}</dd></div>
          <div><dt>Mean request time</dt><dd>{health.runtime.meanMs === null ? "No sample" : health.runtime.meanMs + " ms"}</dd></div>
        </dl>
        <p>{health.runtime.attempts === 0 ? "No attempts recorded in this window. " : !health.runtime.validated ? "No AI explanation passed validation in this window. " : ""}Timing includes fallbacks. Local calculations and requests blocked before budget approval are excluded. This is not an uptime measure.</p>
        <TrendTable health={health} />
      </> : <p role="status">{loading ? "Checking recorded requests." : "No verified request counts available. Local calculations are separate from AI runs."}</p>}
    </div>
    {health ? <>
      <div className="production-coverage"><span><strong>{health.coverage.games}</strong> schedule games</span><span><strong>{health.coverage.featuredPlayers}</strong> featured players</span><span><strong>{health.coverage.opponentTeams}</strong> opponent teams</span><span><strong>{health.coverage.usageTeams}</strong> teams with recent usage</span></div>
      <details className="showcase-trace"><summary>Expand the production tool and evidence trace</summary><p>Snapshot <code>{health.dataVersion}</code>. Read-only tools expose bounded, deterministic evidence; the tool interface itself is not AI inference.</p><ol>{health.trace.map((step, index) => <li key={`${step.step}-${index}`}><div><strong>{step.step}</strong><span className="trace-status">{step.status}</span></div><p>{step.detail}</p><small>Checked: {evidenceTime(step.checkedAt)}</small>{step.sourceUrl ? <a href={step.sourceUrl} target="_blank" rel="noreferrer">Inspect source</a> : null}</li>)}</ol>{health.coverage.missing.length ? <p><strong>Missing coverage:</strong> {health.coverage.missing.join("; ")}</p> : null}<ul>{health.limitations.map((limit) => <li key={limit}>{limit}</li>)}</ul></details>
    </> : <p className="fantasy-provenance">Production metrics are withheld until the same-version source-health response is available. The test results below remain independently inspectable.</p>}
    <SelectionResults />
    <AgentResults />
    <PregameScoreboard report={health?.prospective} />
    <SimulatedChecks />
  </section>;
}

export function GameDayContext({ weather, loading }: { weather: GameWeather | null; loading: boolean }) {
  const period = weather?.forecast?.period;
  const venue = weather?.venue;
  const localKickoff = weather?.matchup && venue && venue.timeZone !== "America/Chicago"
    ? new Intl.DateTimeFormat("en-US", { timeZone: venue.timeZone, hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(new Date(weather.matchup.kickoffAt)) : null;
  const message = weather?.reason === "kickoff_outside_available_forecast" ? "Kickoff is outside the published hourly forecast."
    : weather?.reason === "no_upcoming_game_this_week" ? "No remaining kickoff this week. The next game will appear when its week opens."
    : weather?.reason === "cowboys_bye" ? "Dallas has a bye this week."
    : weather?.reason === "outside_nws_coverage" ? "This game is in Rio de Janeiro, outside the U.S. National Weather Service forecast area. No local conditions are inferred."
    : weather?.reason === "venue_not_reviewed" ? "This stadium has no verified forecast point."
    : weather?.reason === "matchup_unverified" ? "Waiting for a verified matchup."
    : weather?.alerts.status !== "current" && period ? "The kickoff forecast is available. Area alerts could not be verified."
    : "The kickoff forecast could not be verified. Check the NWS directly or try again after the cache refresh.";
  return <section className="game-day-section" id="game-day" aria-labelledby="game-day-title">
    <div className="section-heading compact"><span className="section-number">WX</span><div><span className="eyebrow">Game-day context</span><h2 id="game-day-title">What to expect at kickoff</h2><p>National Weather Service forecasts and alerts for the verified game venue. Weather is context, with no invented fantasy-point adjustment.</p></div></div>
    {!weather ? <div className="showcase-unavailable" role="status"><h3>{loading ? "Checking the venue forecast" : "Weather evidence unavailable"}</h3><p>A current, same-matchup weather response is required before conditions are shown.</p></div> : <>
      <div className="weather-venue"><div><span className="eyebrow">{weather.matchup ? `Week ${weather.matchup.week} venue` : "Venue context"}</span><h3>{weather.venue?.name ?? weather.matchup?.stadium ?? "Venue not verified"}</h3><p>Kickoff: {evidenceTime(weather.matchup?.kickoffAt)}{localKickoff && " · " + localKickoff + " at the stadium"}</p></div><span className={`evidence-badge ${weather.status !== "current" ? "warning" : ""}`}>{weather.status} weather evidence</span></div>
      {weather.reason ? <p className="showcase-unavailable">{message}</p> : null}
      {venue && <p className="weather-roof-note">{weather.limitations[0]}{" "}<a href={`https://forecast.weather.gov/MapClick.php?lat=${venue.latitude}&lon=${venue.longitude}`} target="_blank" rel="noreferrer">Open the local NWS forecast</a></p>}
      {venue && <div className="weather-grid"><article className="weather-forecast"><span className="eyebrow">Kickoff forecast period</span>{period ? <><h3>{period.shortForecast}</h3><dl className="usage-facts"><div><dt>Temperature</dt><dd>{period.temperature}°{period.temperatureUnit}</dd></div><div><dt>Wind</dt><dd>{period.windSpeed} {period.windDirection}</dd></div><div><dt>Precipitation chance</dt><dd>{period.precipitationProbability === null ? "Not supplied" : `${period.precipitationProbability}%`}</dd></div></dl><p>{evidenceTime(period.startTime)} to {evidenceTime(period.endTime)}.</p></> : <><h3>No supported kickoff forecast</h3><p>Only an hourly period that includes kickoff is shown.</p></>}
        {weather.forecast.validFrom && <small>Available forecast horizon: {evidenceTime(weather.forecast?.validFrom)} to {evidenceTime(weather.forecast?.validTo)}.<br />Source update: {evidenceTime(weather.forecast?.sourceUpdatedAt)}.<br />Retrieved: {evidenceTime(weather.forecast?.fetchedAt)}.</small>}
      </article><article className="weather-alerts"><span className="eyebrow">Active area alerts</span><h3>{weather.alerts.status === "current" ? weather.alerts.items.length ? `${weather.alerts.activeCount} active alert${weather.alerts.activeCount === 1 ? "" : "s"}` : "No active alerts returned" : "Alert status unavailable"}</h3><p>Checked: {evidenceTime(weather.alerts.checkedAt)}. Current alerts may expire before game day and are not a game-day guarantee.</p>{weather.alerts.items.map((alert) => <div className="weather-alert" key={alert.id}><strong>{alert.event} · {alert.severity}</strong><p>{alert.headline}</p><small>Expected onset {evidenceTime(alert.onset)}<br />{alert.ends ? "Expected end " + evidenceTime(alert.ends) : "Event end not supplied"}<br />Bulletin expires {evidenceTime(alert.expires)}</small><a href={alert.sourceUrl} target="_blank" rel="noreferrer">Read the NWS alert</a></div>)}</article></div>}
      <details className="weather-source"><summary>Inspect weather sources, cache and limitations</summary><p><a href={weather.source.url} target="_blank" rel="noreferrer">{weather.source.name}</a> · <a href={weather.source.licenseUrl} target="_blank" rel="noreferrer">{weather.source.license}</a>. {weather.venue ? <><a href={weather.venue.coordinateSourceUrl} target="_blank" rel="noreferrer">Venue coordinates</a> · {weather.venue.coordinateLicense} · <a href={weather.venue.roofSourceUrl} target="_blank" rel="noreferrer">Roof reference</a></> : null}</p><p>Cache: {weather.cache.mode}. Next refresh eligible: {evidenceTime(weather.cache.nextRefreshAt)}.</p><ul>{weather.limitations.map((limit) => <li key={limit}>{limit}</li>)}</ul><ol>{weather.trace.map((entry, index) => <li key={`${entry.step}-${index}`}><strong>{entry.step}: {entry.status}</strong><p>{entry.detail}</p><small>{evidenceTime(entry.checkedAt)}</small> · <a href={entry.sourceUrl} target="_blank" rel="noreferrer">Source</a></li>)}</ol></details>
    </>}
  </section>;
}
