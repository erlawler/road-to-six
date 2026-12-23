import { cowboysSeasonState } from "./season-state.mjs";
import { comparePlayerUsage, USAGE_CORRECTION_NOTICE } from "./player-usage.mjs";

const iso = (value) => Number.isFinite(Date.parse(value)) ? value : null;

export function getCurrentMatchup(state, now = Date.now()) {
  const snapshot = state.snapshot;
  const season = cowboysSeasonState(snapshot, now);
  const game = season.nextGame?.week === season.calendarWeek ? season.nextGame : null;
  const weekFinished = season.completed.some(item => item.week === season.calendarWeek);
  // An unavailable response must not carry an actionable matchup, even as a
  // nested object. A consumer could read the game while ignoring the status.
  const healthy = season.current && state.update.status === "ready"
    && state.freshness.status === "current" && Date.parse(state.update.lastSuccessAt) <= now;
  const status = !healthy ? "unavailable" : season.byeWeek !== null ? "bye" : game ? "verified" : "unavailable";
  return {
    status, reason: season.awaitingFinalKickoff && state.update.status === "ready" ? "Week 18 kickoff is still unconfirmed."
      : season.reviewCurrent && season.pending.length && state.update.status === "ready"
        ? "Kickoff has passed. A final score has not been verified. No later game is substituted."
      : !healthy ? "Current football verification is unavailable; the last good snapshot is preserved."
      : season.status === "complete" ? "Regular season complete. No upcoming matchup."
      : season.byeWeek !== null ? "Dallas has a bye in the current league week."
      : weekFinished ? "This week’s game is final. No later matchup is substituted."
      : !game ? "No current-week matchup is verified." : null,
    season: snapshot.season.year, week: season.calendarWeek,
    game: status === "verified" ? { id: game.id, week: game.week, opponent: game.opponent, opponentName: game.opponentName,
      kickoffAt: game.kickoffAt, stadium: game.stadium, venue: game.venue } : null,
    record: season.record, verifiedAt: snapshot.season.verifiedAt,
  };
}

export function getSourceHealth(state, now = Date.now()) {
  const { snapshot, update, freshness } = state;
  const matchup = getCurrentMatchup(state, now);
  const coverage = snapshot.manifest?.coverage ?? {};
  const usageTeams = Object.values(snapshot.usage?.teams ?? {});
  const missing = [
    ...(coverage.missingFeaturedPlayers ?? []), ...(coverage.missingOpponentLeaders ?? []),
    ...(coverage.missingRosterTeamWeeks ?? []), ...usageTeams.flatMap((team) => team.limitations ?? []),
  ].map(String);
  const inputs = snapshot.manifest?.inputs ?? {};
  const expectedUsageTeams = [...new Set(["DAL", ...snapshot.schedule.map((game) => game.opponent)])];
  const usageReviewedAt = Date.parse(snapshot.usage?.source?.reviewedAt);
  const usageComplete = snapshot.usage?.schemaVersion === "player-usage-v1"
    && snapshot.usage?.season === snapshot.season.year
    && Number.isFinite(usageReviewedAt) && usageReviewedAt <= now && now - usageReviewedAt <= 7 * 86_400_000
    && expectedUsageTeams.every((team) => snapshot.usage.teams?.[team]?.complete
      && snapshot.usage.teams[team].games?.length === 3 && snapshot.usage.teams[team].players?.length > 0);
  const comparison = matchup.status === "verified" ? comparePlayerUsage(snapshot, now) : null;
  const projectionReady = comparison?.projection.status === "available";
  const sourceValidation = snapshot.manifest?.validationStatus ?? "unavailable";
  const lastAttemptAt = iso(update.lastAttemptAt), lastSuccessAt = iso(update.lastSuccessAt);
  const season = cowboysSeasonState(snapshot, now);
  const verifiedCloseout = season.awaitingFinalKickoff || (season.current && (
    (season.completed.length === 17 && !season.remaining.length)
    || season.completed.some(item => item.week === season.calendarWeek)));
  const successAt = Date.parse(lastSuccessAt);
  const current = update.status === "ready" && successAt <= now && (matchup.status !== "unavailable" || verifiedCloseout)
    && (!comparison || projectionReady)
    && freshness.status === "current" && sourceValidation === "passed";
  const elapsed = Date.parse(lastSuccessAt) - Date.parse(lastAttemptAt);
  const lastSuccessfulDurationMs = update.status === "ready" && Number.isFinite(elapsed) && elapsed >= 0 && elapsed <= 120_000 ? elapsed : null;
  const observedAt = new Date(now).toISOString();
  const trace = [
    { step: "Read saved football state", status: update.status, checkedAt: observedAt,
      detail: `Latest recorded refresh outcome: ${update.status}. Version ${snapshot.dataVersion}. This is a state read, not a new upstream refresh.` },
    ...Object.entries(inputs).map(([name, input]) => ({ step: `Validate ${name} source`,
      status: input.metadataStatus === "verified" ? "verified" : "unavailable",
      checkedAt: input.retrievedBetween?.end ?? null, sourceUrl: input.url,
      detail: `Source update ${input.sourceUpdatedAt ?? "unavailable"}; ${input.rows ?? "unknown"} rows; SHA-256 ${input.sha256 ?? "unavailable"}. Validation is recorded by the hosted updater.` })),
    { step: "Verify current league week", status: matchup.status, checkedAt: matchup.verifiedAt,
      sourceUrl: "https://www.dallascowboys.com/schedule/", detail: matchup.reason ?? `Week ${matchup.week}; ${matchup.game?.opponentName}; verified schedule and completed results.` },
    { step: "Check player usage coverage", status: usageComplete ? "complete" : "unavailable", checkedAt: snapshot.usage?.source?.reviewedAt ?? null,
      sourceUrl: snapshot.usage?.source?.url, detail: usageComplete ? `${usageTeams.length} teams have validated recent-game candidate coverage.` : "Complete recent-game usage has not been verified in this saved snapshot." },
    { step: "Check pregame player projections", status: !comparison ? "out_of_window" : projectionReady ? "available" : "withheld",
      checkedAt: observedAt, sourceUrl: snapshot.usage?.source?.url,
      detail: !comparison ? matchup.reason : projectionReady
        ? comparison.projection.version + " ranked " + comparison.projection.teams.map(t => t.ranked.length + " " + t.team).join(" and ") + " candidates. Historical replay is separate from live accuracy."
        : comparison.projection.reason },
  ];
  return {
    status: update.status === "unavailable" ? "unavailable" : current && usageComplete && !missing.length ? "current" : "degraded",
    observedAt, dataVersion: snapshot.dataVersion, latestOutcome: update.status,
    lastAttemptAt, lastSuccessAt, lastSuccessfulDurationMs,
    snapshotAgeDays: freshness.ageDays, sourceValidation,
    coverage: { games: snapshot.schedule.length, featuredPlayers: snapshot.players.length,
      opponentTeams: Object.keys(snapshot.opponents).length,
      opponentLeaders: Object.values(snapshot.opponents).reduce((count, team) => count + team.leaders.length, 0),
      usageTeams: usageTeams.length, missing },
    metrics: { uptime: null, modelAccuracy: null, paidAiLatency: null, paidAiCost: null }, trace,
    limitations: [
      "Only the latest saved refresh outcome is observed. No uptime percentage, failure-rate history or latency distribution is inferred.",
      "Refresh duration, when shown, is the difference between the latest successful attempt and saved completion timestamps.",
      USAGE_CORRECTION_NOTICE,
      "The read-only tool interface returns deterministic evidence. It does not perform AI inference or call paid AI or odds services.",
      ...(snapshot.usage?.limitations ?? []),
      ...missing,
    ],
  };
}
