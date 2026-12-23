import { comparePlayerUsage } from "./player-usage.mjs";

// A rollout can serve different application versions against the same saved
// football record. Check the actual ranked output before joining the views.
export function matchesShowcase(result, snapshot) {
  const { health, usage, weather } = result ?? {};
  const time = Date.parse(result?.observedAt);
  if (result?.schemaVersion !== "showcase-v1" || !Number.isFinite(time)
    || result.dataVersion !== snapshot.dataVersion || health?.dataVersion !== result.dataVersion
    || !Array.isArray(health.trace) || !Array.isArray(health.coverage?.missing)
    || !Array.isArray(weather?.alerts?.items) || !Array.isArray(usage?.teams)
    || !Array.isArray(usage.projection?.teams)) return false;
  const received = usage.projection;
  const expected = comparePlayerUsage(snapshot, time);
  const game = result.matchup?.game;
  const scheduled = snapshot.schedule.find(g => g.id === game?.id);
  if (received.version !== expected.projection.version
    || !["ready", "failed", "unavailable", "not_initialized"].includes(health.latestOutcome)
    || !["verified", "unavailable", "bye"].includes(result.matchup?.status)
    || !Array.isArray(usage.leaders)) return false;
  if (result.matchup.status === "verified") {
    if (!scheduled || health.latestOutcome !== "ready" || time >= Date.parse(scheduled.kickoffAt)
      || game.kickoffAt !== scheduled.kickoffAt || game.week !== scheduled.week || game.opponent !== scheduled.opponent) return false;
  } else if (game || weather.matchup) return false;
  if (weather.matchup && (weather.matchup.id !== game?.id || weather.matchup.kickoffAt !== game?.kickoffAt
    || weather.matchup.stadium !== scheduled?.stadium)) return false;
  if (health.latestOutcome !== "ready" || usage.status === "unavailable") {
    return usage.status === "unavailable" && !usage.teams.length && received.status === "unavailable"
      && !received.teams.length && !usage.matchup && !usage.leaders.length
      && (health.latestOutcome !== "ready" || expected.status === "unavailable");
  }
  if (!game || usage.status !== "available" || expected.status !== "available"
    || game.opponent !== expected.matchup.opponent || game.week !== expected.matchup.week
    || usage.matchup?.opponent !== expected.matchup.opponent || usage.matchup?.week !== expected.matchup.week
    || usage.matchup?.kickoffAt !== expected.matchup.kickoffAt || usage.teams.length !== 2
    || received.status !== expected.projection.status) return false;
  if (received.status === "unavailable") return received.teams.length === 0;
  if (received.dataVersion !== snapshot.dataVersion || received.inputAsOf !== expected.projection.inputAsOf
    || received.expiresAt !== expected.projection.expiresAt
    || received.teams.length !== 2) return false;
  const samePlayers = (a, b) => Array.isArray(a) && a.length === b.length
    && b.every((p, i) => a[i]?.id === p.id && a[i].name === p.name && a[i].position === p.position && a[i].points === p.points);
  return expected.projection.teams.every((team, i) => {
    const other = received.teams[i];
    return other?.team === team.team && usage.teams[i]?.team === team.team
      && other.rosterWeek === team.rosterWeek && other.candidates === team.candidates
      && samePlayers(other.ranked, team.ranked) && samePlayers(other.leaders, team.leaders);
  });
}
