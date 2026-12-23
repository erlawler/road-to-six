"use client";

import { useEffect, useRef, useState } from "react";
import type { FootballState } from "@/lib/football-store.mjs";
import { cowboysSeasonState } from "@/lib/season-state.mjs";
import { fantasyImpactForContext, workloadImpact } from "@/lib/fantasy-impact.mjs";
import type { FantasyContext } from "@/lib/fantasy.mjs";
import { comparePlayerUsage, type UsageComparison } from "@/lib/player-usage.mjs";
import type { GameWeather } from "@/lib/game-weather.mjs";
import { UsageComparisonView, UsageWhatIf } from "./usage-showcase";
import { ReliabilityTower, GameDayContext, type SourceHealthView } from "./source-showcase";
import { watchEvidenceLink } from "@/lib/evidence-link.mjs";
import { evidenceTime } from "./showcase-format";

type ShowcaseRead = {
  schemaVersion: "showcase-v1"; dataVersion: string; observedAt: string;
  usage: UsageComparison; health: SourceHealthView; weather: GameWeather;
};

export default function FantasyShowcase({ football, now, readFailed, receiptId }: { receiptId?: string; football: FootballState; now: number | null; readFailed: boolean }) {
  const [payload, setPayload] = useState<ShowcaseRead | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [selection, setSelection] = useState({ window: "", id: "" });
  const [loading, setLoading] = useState(true);
  const [readNumber, setReadNumber] = useState(0);
  const lastReadAt = useRef(0);
  const entryLink = useRef<ReturnType<typeof watchEvidenceLink>>(null);
  useEffect(() => {
    const watcher = watchEvidenceLink(window);
    entryLink.current = watcher;
    return () => watcher?.cancel();
  }, []);
  useEffect(() => {
    if (!loading) entryLink.current?.align();
  }, [loading]);
  const state = cowboysSeasonState(football.snapshot, now ?? Date.parse(football.snapshot.season.verifiedAt));
  const game = football.snapshot.schedule.find((item) => item.week === state.calendarWeek);
  const sameVersion = !readError && payload?.dataVersion === football.snapshot.dataVersion;
  const newerFailure = sameVersion && payload.health.latestOutcome !== "ready"
    && Date.parse(payload.observedAt) >= Date.parse(football.update.lastSuccessAt ?? "");
  const verified = now !== null && state.current && !readFailed && !newerFailure
    && football.freshness.status === "current" && football.update.status === "ready" && Date.parse(football.update.lastSuccessAt ?? "") <= now;
  const currentContext: FantasyContext = { season: football.snapshot.season.year, week: state.calendarWeek ?? 0, cowboysTeam: "DAL", opponentTeam: game?.opponent ?? "", opponentName: game?.opponentName, kickoffAt: game?.kickoffAt ?? "", verified, bye: state.byeWeek !== null };
  const impact = fantasyImpactForContext(currentContext, now ?? Number.NaN);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = setTimeout(() => controller.abort(), 20_000);
    lastReadAt.current = Date.now();
    setLoading(true); setReadError(null);
    fetch("/api/showcase", { cache: "no-store", signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error("The source-health read did not complete. Weather and runtime details are temporarily unavailable.");
      const result = await response.json() as ShowcaseRead;
      if (result.schemaVersion !== "showcase-v1" || result.dataVersion !== football.snapshot.dataVersion || !Array.isArray(result.usage?.teams) || !Array.isArray(result.health?.trace) || !result.health?.coverage || !result.weather?.alerts) throw new Error("The evidence response does not match the current football snapshot. Recheck after the football snapshot updates.");
      if (active) setPayload(result);
    }).catch((error: unknown) => {
      if (active) { setPayload(null); setReadError(error instanceof Error && error.name !== "AbortError" ? error.message : "The evidence read timed out. Recheck when the source is available."); }
    }).finally(() => { clearTimeout(timeout); if (active) setLoading(false); });
    return () => { active = false; clearTimeout(timeout); controller.abort(); };
  }, [football.snapshot.dataVersion, football.snapshot.manifest.reviewedAt, football.update.status, state.calendarWeek, state.nextGame?.id, readNumber, receiptId]);

  useEffect(() => {
    const refreshVisibleEvidence = () => {
      if (document.visibilityState === "visible" && Date.now() - lastReadAt.current >= 300_000) setReadNumber((value) => value + 1);
    };
    window.addEventListener("focus", refreshVisibleEvidence);
    document.addEventListener("visibilitychange", refreshVisibleEvidence);
    const interval = window.setInterval(refreshVisibleEvidence, 300_000);
    return () => { window.removeEventListener("focus", refreshVisibleEvidence); document.removeEventListener("visibilitychange", refreshVisibleEvidence); window.clearInterval(interval); };
  }, []);

  // The verified snapshot already contains the usage rows. Never block them on NWS.
  const usage = verified ? comparePlayerUsage(football.snapshot, now) : null;
  const selectionWindow = football.snapshot.dataVersion + ":" + state.calendarWeek;
  const selectPlayer = (id: string) => setSelection({ window: selectionWindow, id });
  const cards = workloadImpact(usage, currentContext, now ?? Number.NaN);
  const weather = sameVersion && verified && (!payload?.weather.matchup || (payload.weather.matchup.id === state.nextGame?.id
    && payload.weather.matchup.kickoffAt === state.nextGame.kickoffAt && payload.weather.matchup.week === state.calendarWeek))
    ? payload?.weather ?? null : null;
  const unavailable = !verified ? "Current matchup or football verification is pending. No current comparison or scenario result is asserted." : null;

  return <>
    <UsageComparisonView usage={usage} loading={now === null} reason={unavailable} currentWeek={state.calendarWeek} bye={state.byeWeek !== null} />
    <UsageWhatIf key={selectionWindow} usage={usage} playerId={selection.window === selectionWindow ? selection.id : ""} onSelect={selectPlayer} />
    <ReliabilityTower health={sameVersion ? payload?.health ?? null : null} loading={loading} error={readError} onRefresh={() => setReadNumber((value) => value + 1)} />
    <GameDayContext weather={weather} loading={loading} />
    <section className="fantasy-impact-section" id="fantasy-impact" aria-labelledby="fantasy-impact-title">
      <div className="section-heading compact"><span className="section-number">PPR</span><div>
        <span className="eyebrow">Cowboys Fantasy Impact</span><h2 id="fantasy-impact-title">How much does workload change scoring?</h2>
        <p>Dallas leaders from the last three games. Each what-if changes one input and holds efficiency and team targets constant. These are examples, not player projections.</p>
      </div></div>
      {cards.length && usage?.source ? <>
        <p className="fantasy-impact-status"><strong>Week {state.calendarWeek} · Dallas vs. {game?.opponentName}</strong> · <a href={usage.source.url}>nflverse weekly stats</a> · Updated {evidenceTime(usage.source.updatedAt)} · Verified {evidenceTime(usage.source.reviewedAt)}</p>
        <div className="fantasy-impact-grid">{cards.map(({ player, metric, total, baseline, scenario, delta }) =>
          <article className="fantasy-impact-card" key={metric + player.id}>
            <span className="fixture-label">{metric === "targets" ? "Target leader" : "Carry leader"} · {player.position}</span>
            <h3>{player.name}</h3>
            <dl>
              <div><dt>Recorded workload</dt><dd><strong>{player[metric]} of {total} Dallas {metric} ({(100 * player[metric] / total).toFixed(1)}%)</strong><br />
                {player.weekly.map(row => "W" + row.week + ": " + row[metric]).join(" · ")}</dd></div>
              <div><dt>What if {metric === "targets" ? "target share fell 5 percentage points" : "he had 3 fewer carries per game"}?</dt>
                <dd><strong>{delta > 0 ? "+" : ""}{delta.toFixed(2)} PPR per game</strong><br />{baseline.toFixed(2)} recorded average to {scenario.toFixed(2)} in this scenario.</dd></div>
            </dl>
            <a href="#what-if" onClick={() => selectPlayer(player.id)}>Adjust {player.name}&apos;s workload</a>
          </article>
        )}</div>
      </> : <p className="fantasy-impact-status">{state.byeWeek !== null ? "Dallas is on a bye." : now === null ? "Checking the latest game logs." : usage?.reasons[0] ?? "Workload comparisons require three recorded games and a verified upcoming kickoff this week."}</p>}
      {impact.cards.length ? <div className="fantasy-impact-grid">{impact.cards.map((card) => <article className="fantasy-impact-card" key={card.id}><span className="fixture-label">Week {card.week} · Public participation</span><h3>{card.player}</h3><dl><div><dt>Reported fact</dt><dd>{card.fact}</dd></div><div><dt>Fantasy interpretation</dt><dd>{card.interpretation}</dd></div><div><dt>Uncertainty</dt><dd>{card.uncertainty}</dd></div></dl><a href={card.sourceUrl} target="_blank" rel="noreferrer">{card.sourceName}</a><small>{card.dateNote}</small></article>)}</div> : null}
      <p className="fantasy-provenance">{impact.status === "current" ? impact.notice : "Recent usage does not establish game availability. No current participation assessment is verified here."}{" "}<a href="https://www.dallascowboys.com/team/injury-report/" target="_blank" rel="noreferrer">Check the official participation report</a>.</p>
    </section>
  </>;
}
