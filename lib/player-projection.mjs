import model from "./ppr-model-v1.json" with { type: "json" };
import { byProjectedPpr, estimatePpr, pprFeatures } from "./ppr-model.mjs";

const WEEK = 7 * 86_400_000;
const count = value => Number.isSafeInteger(value) && value >= 0;
const close = (actual, expected) => Number.isFinite(actual) && Math.abs(actual - expected) < 0.0001;
const total = (rows, key) => rows.reduce((n, row) => n + row[key], 0);

function supportedPlayer(player, team) {
  if (player?.team !== team.team || !player.id || typeof player.id !== "string" || typeof player.name !== "string" || !player.name.trim()
    || !Object.hasOwn(model.coefficients, player.position) || player.games !== 3
    || !Array.isArray(player.weekly) || player.weekly.length !== 3) return false;
  const rows = player.weekly;
  return rows.every((r, i) => r?.week === team.games[i].week && r.date === team.games[i].date
    && Number.isFinite(r.ppr) && count(r.carries) && count(r.targets) && typeof r.recorded === "boolean"
    && (r.recorded || (r.ppr === 0 && !r.targets && !r.carries)))
    && player.recordedGames === rows.filter(r => r.recorded).length
    && close(player.totalPpr, total(rows, "ppr")) && close(player.perGamePpr, player.totalPpr / 3)
    && count(player.receptions) && close(player.totalPpr, player.totalStandard + player.receptions)
    && player.carries === total(rows, "carries") && player.targets === total(rows, "targets");
}

function supportedTeam(team, code, matchup, snapshot) {
  const coverage = snapshot.manifest.coverage;
  const lastWeek = coverage?.expectedRosterWeeksByTeam?.[code];
  const rosterWeek = coverage?.rosterWeeksByTeam?.[code];
  if (!count(coverage?.latestStartedWeek) || rosterWeek > coverage.latestStartedWeek || team?.team !== code || team.complete !== true || team.limitations?.length !== 0
    || !Array.isArray(team.games) || team.games.length !== 3
    || !Number.isInteger(lastWeek) || !Number.isInteger(rosterWeek) || rosterWeek < lastWeek || rosterWeek > matchup.week
    || !team.games.every((g, i) => Number.isInteger(g?.week) && g.week < matchup.week && g.week === team.weeks?.[i]
      && typeof g.id === "string" && g.id.startsWith(matchup.season + "_" + String(g.week).padStart(2, "0") + "_")
      && [code + "_" + g.opponent, g.opponent + "_" + code].includes(g.id.slice(8))
      && Date.parse(g.date) < Date.parse(matchup.kickoffAt)
      && (!i || (g.week > team.games[i-1].week && g.date > team.games[i-1].date)))
    || team.games[2].week !== lastWeek || !Array.isArray(team.players) || !team.players.length
    || !team.players.every(p => supportedPlayer(p, team)) || !team.players.some(p => p.recordedGames)
    || !Object.keys(model.coefficients).every(pos => team.players.some(p => p.position === pos))) return false;
  if (code === "DAL") {
    const completed = snapshot.schedule.filter(g => g.status === "final").sort((a,b) => a.week - b.week).slice(-3);
    if (completed.length !== 3 || completed.some((g, i) => g.id !== team.games[i].id || g.date !== team.games[i].date)) return false;
  }
  return count(team.teamTargets) && team.teamTargets > 0 && count(team.teamCarries) && team.teamCarries > 0
    && total(team.players, "targets") <= team.teamTargets && total(team.players, "carries") <= team.teamCarries;
}

function projectSide(team, coverage) {
  const ranked = team.players.filter(p => p.recordedGames > 0).map(player => ({
    id: player.id, name: player.name, position: player.position,
    points: estimatePpr(model.coefficients[player.position], pprFeatures(player.weekly)),
  })).sort(byProjectedPpr);
  return { team: team.team, rosterWeek: coverage.rosterWeeksByTeam[team.team], candidates: team.players.length,
    ranked, leaders: ranked.filter(p => p.points === ranked[0].points) };
}

export function withholdProjection(reason) {
  return { status: "unavailable", reason, version: model.version, teams: [] };
}

// The advertised lifetime is bounded by the oldest input as well as kickoff.
// Reuse the same boundary when an open browser tab schedules its next check.
export function projectionDeadline(snapshot, kickoffAt) {
  const inputs = snapshot?.manifest?.inputs;
  const dates = ["games", "roster", "stats", "weeklyStats"].map(key => Date.parse(inputs?.[key]?.sourceUpdatedAt));
  return Math.min(Date.parse(kickoffAt), Math.min(...dates) + WEEK);
}

export function projectMatchup(snapshot, matchup, teams, now) {
  if (!matchup || !(now < Date.parse(matchup.kickoffAt)) || teams.length !== 2) {
    return withholdProjection("A verified upcoming game this week and both teams’ histories are required.");
  }
  const { inputs, coverage, reviewedAt } = snapshot.manifest;
  const sources = [inputs.weeklyStats, inputs.roster, inputs.stats, inputs.games];
  const releaseRoot = "https://github.com/nflverse/nflverse-data/releases/download/";
  if (!/^[a-f0-9]{40}$/.test(inputs.games?.sourceVersion)
    || inputs.games.url !== "https://raw.githubusercontent.com/nflverse/nfldata/" + inputs.games.sourceVersion + "/data/games.csv"
    || inputs.stats?.url !== releaseRoot + "stats_player/stats_player_reg_" + matchup.season + ".csv"
    || inputs.roster?.url !== releaseRoot + "weekly_rosters/roster_weekly_" + matchup.season + ".csv"
    || inputs.weeklyStats?.url !== releaseRoot + "stats_player/stats_player_week_" + matchup.season + ".csv"
    || !(now < projectionDeadline(snapshot, matchup.kickoffAt))
    || !sources.every(s => s?.metadataStatus === "verified" && /^[a-f0-9]{64}$/.test(s.sha256)
    && s.sha256 === s.expectedSha256 && s.rows > 0 && Date.parse(s.sourceUpdatedAt) <= Date.parse(reviewedAt)
    && Date.parse(reviewedAt) <= now)
    || snapshot.usage.lookbackGames !== 3 || coverage?.rosterSeason !== matchup.season
    || coverage?.missingRosterTeamWeeks?.length !== 0 || coverage?.missingOpponentLeaders?.length !== 0
    || coverage?.missingFeaturedPlayers?.length !== 0) {
    return withholdProjection("The model requires complete coverage and verified inputs updated within seven days.");
  }
  const all = teams.flatMap(t => t.players);
  if (!supportedTeam(teams[0], "DAL", matchup, snapshot) || !supportedTeam(teams[1], matchup.opponent, matchup, snapshot)
    || new Set(all.map(p => p.id)).size !== all.length) {
    return withholdProjection("The roster, game order or player totals could not be reconciled for both teams.");
  }
  return { status: "available", version: model.version, inputAsOf: reviewedAt, expiresAt: new Date(projectionDeadline(snapshot, matchup.kickoffAt)).toISOString(),
    scoring: "PPR with four-point passing touchdowns", dataVersion: snapshot.dataVersion,
    rosterUrl: inputs.roster.url, rosterUpdatedAt: inputs.roster.sourceUpdatedAt,
    teams: teams.map(team => projectSide(team, coverage)), replay: model.replay,
    method: "Road to Six position-specific ridge regression trained on 2024. Last three team games and latest game supply points, targets, carries and recorded stat lines. Negative estimates floor at zero. Ties at one decimal use stable player ID order.",
    scope: "Latest verified active-roster QB, RB, WR and TE with a recorded row in the last three completed team games. Missing individual stat lines count as zero. No availability, opponent-strength or weather adjustments. Independent of FantasyPros and user scenarios. Historical replay is not live accuracy." };
}
