import { assertData as assert, sha256 } from "./football-utils.mjs";
import { calculateForecast, DEFAULT_CONTROLS, MODEL_VERSION, MODEL_PARAMETERS } from "./forecast.mjs";
import { footballSnapshotFreshness } from "./source-freshness.mjs";
import { cowboysSeasonState, kickoffTimestamp } from "./season-state.mjs";
import { calculateUsageScenario } from "./player-usage.mjs";
import { CONTEXT_PLAYERS, FEATURED_PLAYERS } from "./football-roster.mjs";
const finite = (value, label) => assert.ok(typeof value === "number" && Number.isFinite(value), `${label} must be finite`);
const unique = (values, label) => assert.equal(new Set(values).size, values.length, `${label} must be unique`);
const probability = (value, label) => { finite(value, label); assert.ok(value >= 0 && value <= 1, `${label} must be bounded`); };
const date = (value, label) => assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value, `${label} must be a date`);
const equalNumber = (actual, expected, label) => { finite(actual, label); assert.ok(Math.abs(actual - expected) < 1e-12, `${label} differs from recomputation`); };


export async function validateFootballSnapshot(snapshot, sourceMetadata, evaluationText, now = Date.now()) {
const evaluation = JSON.parse(evaluationText);
date(snapshot.asOf, "asOf");
assert.equal(snapshot.asOf, sourceMetadata.validatedAt);
assert.equal(snapshot.manifest.validatedAt, snapshot.asOf);
assert.equal(snapshot.manifest.validationStatus, "passed", `A partial data snapshot requires owner review before release: ${snapshot.manifest.limitations.join(" ")}`);
assert.deepEqual(snapshot.manifest.limitations, []);
const freshness = footballSnapshotFreshness(snapshot, now);
assert.equal(freshness.status, "current", freshness.message);
for (const key of ["games", "roster", "stats", ...(snapshot.usage ? ["weeklyStats"] : [])]) {
  const source = snapshot.manifest.inputs[key];
  const expected = sourceMetadata.inputs[key];
  assert.equal(source.metadataStatus, "verified");
  assert.match(source.sha256, /^[a-f0-9]{64}$/);
  assert.equal(source.sha256, expected.expectedSha256, `${key} checksum differs from approved source manifest`);
  for (const field of Object.keys(expected)) assert.deepEqual(source[field], expected[field], `${key}.${field} metadata mismatch`);
  assert.ok(Number.isInteger(source.rows) && source.rows > 0);
  assert.ok(Number.isInteger(source.bytes) && source.bytes > 0);
  assert.ok(Number.isFinite(Date.parse(source.sourceUpdatedAt)));
  assert.ok(Date.parse(source.retrievedBetween.start) <= Date.parse(source.retrievedBetween.end));
  assert.ok(Date.parse(source.sourceUpdatedAt) <= Date.parse(source.retrievedBetween.end));
  assert.ok(source.retrievedBetween.end.slice(0, 10) <= snapshot.asOf);
}
assert.equal(snapshot.dataVersion, `nflverse-${snapshot.asOf}-${(await sha256(JSON.stringify({ inputs: snapshot.manifest.inputs, seasonVerification: sourceMetadata.seasonVerification ?? null }))).slice(0, 12)}`);
const coverage = snapshot.manifest.coverage;
assert.equal(coverage.playerStatsSeason, snapshot.season.year, "Player statistics must use the current season");
assert.equal(coverage.playerStatsPeriod, "regular-season-to-date");
assert.equal(snapshot.schedule.length, coverage.expectedRegularSeasonGames);
assert.equal(coverage.scheduleGames, snapshot.schedule.length);
unique(snapshot.schedule.map((game) => game.id), "Schedule IDs");
for (const game of snapshot.schedule) {
  date(game.date, "Game date");
  assert.ok(Number.isInteger(game.week) && game.week >= 1 && game.week <= 18);
  assert.ok(["home", "away", "neutral"].includes(game.venue));
  assert.equal(game.sourceUpdatedAt, snapshot.manifest.inputs.games.sourceUpdatedAt);
  assert.equal(game.validatedAt, snapshot.asOf);
  assert.equal(game.sourceRecordId, game.id);
  for (const field of ["cowboysMoneyline", "opponentMoneyline", "cowboysSpread", "totalLine"]) {
    if (game[field] !== null) finite(game[field], field);
  }
  for (const field of ["cowboysMoneyline", "opponentMoneyline"]) assert.ok(game[field] === null || (Math.abs(game[field]) >= 100 && Math.abs(game[field]) <= 10_000), "Invalid American moneyline");
  assert.ok(game.totalLine === null || game.totalLine > 0);
  assert.ok(snapshot.opponents[game.opponent], "Missing scheduled opponent evidence");
  assert.ok(["final", "scheduled"].includes(game.status));
  if (game.status === "final") {
    for (const score of [game.cowboysScore, game.opponentScore]) assert.ok(Number.isInteger(score) && score >= 0, "Final scores must be nonnegative integers");
    assert.ok(game.date <= snapshot.asOf, "Future game cannot be final");
  } else {
    assert.equal(game.cowboysScore, null);
    assert.equal(game.opponentScore, null);
  }
}
const verified = sourceMetadata.seasonVerification;
assert.ok(verified && Number.isFinite(Date.parse(verified.verifiedAt)), "Official season verification is required");
assert.equal(snapshot.season.verifiedAt, verified.verifiedAt);
assert.deepEqual(snapshot.season.primarySources, verified.sources);
assert.deepEqual(verified.sources, [
  "https://www.dallascowboys.com/schedule/",
  "https://www.nfl.com/teams/dallas-cowboys/",
], "Official verification must name the exact approved primary URLs");
const seasonState = cowboysSeasonState(snapshot, Date.parse(verified.verifiedAt));
assert.deepEqual(seasonState.record, verified.record, "Record differs from official verification");
assert.deepEqual(seasonState.completed.map(({ week, cowboysScore, opponentScore }) => ({ week, cowboysScore, opponentScore })), verified.completedResults);
assert.deepEqual(snapshot.season.byeWeeks, verified.byeWeeks);
assert.deepEqual(seasonState.nextGame ? { week: seasonState.nextGame.week, opponent: seasonState.nextGame.opponent, kickoffAt: seasonState.nextGame.kickoffAt } : null, verified.nextGame);
for (const game of snapshot.schedule) assert.equal(game.kickoffAt,
  verified.unconfirmedKickoffWeeks.includes(game.week) ? null : kickoffTimestamp(game.date, game.time));
const liveSeason = cowboysSeasonState(snapshot, now);
// Publishing 16 verified finals does not make a provisional Week 18 forecastable.
const verifiedTbd = liveSeason.awaitingFinalKickoff && verified.nextGame === null
  && verified.unconfirmedKickoffWeeks.length === 1 && verified.unconfirmedKickoffWeeks[0] === 18;
assert.ok(liveSeason.current || verifiedTbd, "Season verification expired or a started game needs a verified result");
assert.equal(snapshot.players.length, coverage.expectedFeaturedPlayers);
assert.equal(coverage.featuredPlayers, snapshot.players.length);
assert.deepEqual(coverage.missingFeaturedPlayers, []);
unique(snapshot.players.map((player) => player.id), "Featured player IDs");
assert.deepEqual(snapshot.players.map((p) => p.name).sort(), [...FEATURED_PLAYERS].sort(), "Featured player list differs from the reviewed roster");
for (const player of snapshot.players) {
  if (player.status !== "ACT") {
    const rosterWeek = coverage.rosterWeeksByTeam?.DAL;
    assert.ok(CONTEXT_PLAYERS.includes(player.name), "Named scenario players require active roster evidence");
    assert.ok(player.status === "Not on active roster" ||
      (Number.isInteger(rosterWeek) && player.status === `Inactive for Week ${rosterWeek}`), "Invalid featured roster status or week");
    assert.ok(!snapshot.usage?.teams?.DAL?.players.some((p) => p.id === player.id), "Inactive player included in active usage");
  }
  assert.equal(player.statsSeason, snapshot.season.year, "Featured player statistics must use the current season");
  if (player.stats) for (const [field, value] of Object.entries(player.stats)) finite(value, field);
}
const opponentTeams = new Set(snapshot.schedule.map((game) => game.opponent));
assert.equal(coverage.opponentTeams, opponentTeams.size);
assert.equal(Object.keys(snapshot.opponents).length, opponentTeams.size);
assert.equal(coverage.opponentLeaders, opponentTeams.size * 4);
assert.deepEqual(coverage.missingOpponentLeaders, []);
for (const opponent of Object.values(snapshot.opponents)) {
  assert.equal(opponent.statsSeason, snapshot.season.year, "Opponent statistics must use the current season");
  assert.equal(opponent.leaders.length, 4);
  unique(opponent.leaders.map((leader) => leader.id), "Opponent leader IDs");
  opponent.leaders.forEach((leader) => finite(leader.fantasyPointsPpr, "PPR"));
}
assert.ok(coverage.rosterWeek <= coverage.latestStartedWeek);
if (coverage.rosterWeeksByTeam) {
  const teams = ["DAL", ...opponentTeams].sort();
  assert.deepEqual(Object.keys(coverage.rosterWeeksByTeam).sort(), teams, "Roster coverage must include every displayed team");
  assert.deepEqual(Object.keys(coverage.expectedRosterWeeksByTeam).sort(), teams);
  assert.deepEqual(coverage.missingRosterTeamWeeks, [], "Roster has not reached a team's latest started game week");
  for (const team of teams) {
    const actual = coverage.rosterWeeksByTeam[team], expected = coverage.expectedRosterWeeksByTeam[team];
    assert.ok(Number.isInteger(actual) && Number.isInteger(expected) && expected >= 1
      && actual >= expected && actual <= coverage.latestStartedWeek, "Invalid per-team roster week coverage");
  }
} else {
  // Dated recovery artifacts predate per-team bye handling.
  assert.equal(coverage.rosterWeek, coverage.latestStartedWeek, "Roster has not reached the latest started week");
}
if (snapshot.usage) {
  const usage = snapshot.usage;
  assert.equal(usage.schemaVersion, "player-usage-v1");
  assert.equal(usage.season, snapshot.season.year);
  assert.equal(usage.lookbackGames, 3);
  assert.equal(usage.source.url, snapshot.manifest.inputs.weeklyStats.url);
  assert.equal(usage.source.sha256, snapshot.manifest.inputs.weeklyStats.sha256);
  assert.equal(usage.source.updatedAt, snapshot.manifest.inputs.weeklyStats.sourceUpdatedAt);
  assert.equal(usage.source.reviewedAt, snapshot.manifest.reviewedAt);
  assert.deepEqual(Object.keys(usage.teams).sort(), ["DAL", ...opponentTeams].sort());
  for (const team of Object.values(usage.teams)) {
    assert.ok(team.games.length <= 3);
    unique(team.players.map((p) => p.id), "Usage candidate IDs");
    unique(team.games.map((g) => g.id), "Usage game IDs");
    if (team.complete) assert.equal(team.games.length, 3);
    for (const player of team.players) {
      assert.equal(player.games, team.games.length);
      assert.equal(player.team, team.team);
      assert.ok(["QB", "RB", "WR", "TE"].includes(player.position));
      assert.deepEqual(player.weekly.map((w) => w.week), team.weeks);
      assert.equal(player.recordedGames, player.weekly.filter((w) => w.recorded).length);
      for (const field of ["targets", "carries", "receptions"]) assert.ok(Number.isInteger(player[field]) && player[field] >= 0, `Usage ${field} must be a nonnegative integer`);
      for (const field of ["totalPpr", "totalStandard", "perGamePpr"]) finite(player[field], `Usage ${field}`);
      if (player.games) assert.ok(Math.abs(player.perGamePpr - player.totalPpr / player.games) < 0.0001, "Usage per-game PPR differs from recomputation");
      for (const field of ["targets", "carries"]) equalNumber(player[field], player.weekly.reduce((n, w) => n + w[field], 0), `Usage ${field}`);
      assert.ok(Math.abs(player.totalPpr - player.weekly.reduce((n, w) => n + w.ppr, 0)) < 0.0001, "Usage PPR differs from weekly evidence");
      if (team.teamTargets) equalNumber(player.targetShare, player.targets / team.teamTargets, "Usage target share");
      equalNumber(player.scenarioBaseline.carries, player.games ? player.carries / player.games : 0, "Usage carry baseline");
      equalNumber(player.scenarioBaseline.targetShare, team.teamTargets ? player.targets / team.teamTargets : 0, "Usage target baseline");
      finite(player.efficiency.otherStandardPerGame, "Usage unchanged scoring");
      equalNumber(player.efficiency.teamTargetsPerGame, player.games ? team.teamTargets / player.games : 0, "Usage team targets per game");
      if (player.targets) equalNumber(player.efficiency.receptionsPerTarget, player.receptions / player.targets, "Usage catch rate");
      for (const field of ["rushStandardPerCarry", "receiveStandardPerTarget", "receptionsPerTarget"]) if (player.efficiency[field] !== null) finite(player.efficiency[field], `Usage ${field}`);
      if (team.complete && player.recordedGames > 0) for (const scoring of ["ppr", "half-ppr", "standard"]) {
        const baseline = calculateUsageScenario(player, team, { ...player.scenarioBaseline, scoring });
        assert.equal(baseline.status, "available", "Usage scenario baseline is unavailable");
        assert.equal(baseline.delta, 0, "Usage scenario does not reproduce the historical baseline");
      }
    }
    const top = Math.max(...team.players.map((p) => p.totalPpr));
    assert.deepEqual(team.leaders, team.players.filter((p) => p.totalPpr === top).sort((a,b) => a.id.localeCompare(b.id)));
    for (const field of ["targets", "carries"]) {
      const maximum = Math.max(...team.players.map((p) => p[field]));
      assert.deepEqual(team.usageLeaders[field], team.players.filter((p) => p[field] === maximum).sort((a,b) => a.id.localeCompare(b.id)));
    }
  }
}
for (const rating of Object.values(snapshot.ratings)) finite(rating, "Rating");
assert.equal(snapshot.ratingsMetadata.modelVersion, MODEL_VERSION);
assert.equal(snapshot.ratingsMetadata.season, snapshot.ratingsMetadata.preseasonRegressionAppliedThrough);
date(snapshot.ratingsMetadata.trainedThrough, "Ratings cutoff");
assert.ok(snapshot.ratingsMetadata.trainedThrough <= snapshot.asOf);
assert.equal(evaluation.modelVersion, MODEL_VERSION);
assert.equal(snapshot.backtest.modelVersion, MODEL_VERSION);
assert.deepEqual(evaluation.modelParameters, MODEL_PARAMETERS);
assert.equal(evaluation.asOf, snapshot.asOf);
assert.equal(evaluation.sourceSha256, snapshot.manifest.inputs.games.sha256);
assert.equal(snapshot.backtest.evaluationSha256, await sha256(evaluationText));
assert.equal(evaluation.records.length, snapshot.backtest.games);
unique(evaluation.records.map((record) => record.gameId), "Evaluation game IDs");
for (const row of evaluation.records) {
  date(row.date, "Evaluation date");
  assert.ok(row.date <= snapshot.asOf, "Future outcome in evaluation");
  finite(row.homeRating, "Home rating"); finite(row.awayRating, "Away rating");
  assert.ok([0, 0.5, 1].includes(row.outcome));
  const forecast = calculateForecast({ game: { opponent: "OPP", opponentName: "Opponent", venue: row.venue, cowboysMoneyline: row.homeMoneyline, opponentMoneyline: row.awayMoneyline }, ratings: { DAL: row.homeRating, OPP: row.awayRating }, controls: DEFAULT_CONTROLS });
  probability(row.footballProbability, "Football probability");
  equalNumber(row.footballProbability, forecast.footballOnly, row.gameId);
  assert.equal(row.marketProbability, forecast.marketImplied);
  if (row.marketProbability === null) assert.equal(row.blendedProbability, null);
  else equalNumber(row.blendedProbability, forecast.probability, row.gameId);
}
const paired = evaluation.records.filter((row) => row.marketProbability !== null);
assert.equal(paired.length, snapshot.backtest.marketEligibleGames);
assert.equal(evaluation.records.length - paired.length, snapshot.backtest.missingMarketGames);
const score = (records, key) => records.length ? Number((records.reduce((sum, row) => sum + (row[key] - row.outcome) ** 2, 0) / records.length).toFixed(3)) : null;
assert.equal(snapshot.backtest.footballOnlyBrier, score(evaluation.records, "footballProbability"));
assert.equal(snapshot.backtest.footballOnlyPairedBrier, score(paired, "footballProbability"));
assert.equal(snapshot.backtest.marketAwareBrier, score(paired, "blendedProbability"));
assert.equal(snapshot.backtest.marketBaselineBrier, score(paired, "marketProbability"));
let calibrationError = 0;
assert.equal(snapshot.backtest.calibrationBins.length, 10);
for (let index = 0; index < 10; index += 1) {
  const rows = paired.filter((row) => Math.min(9, Math.floor(row.blendedProbability * 10)) === index);
  const bin = snapshot.backtest.calibrationBins[index];
  assert.equal(bin.lower, index / 10); assert.equal(bin.upper, (index + 1) / 10);
  assert.equal(bin.count, rows.length);
  if (rows.length) {
    const meanPredicted = rows.reduce((sum, row) => sum + row.blendedProbability, 0) / rows.length;
    const meanOutcome = rows.reduce((sum, row) => sum + row.outcome, 0) / rows.length;
    equalNumber(bin.meanPredicted, meanPredicted, "Calibration prediction");
    equalNumber(bin.meanOutcome, meanOutcome, "Calibration outcome");
    calibrationError += Math.abs(meanPredicted - meanOutcome) * rows.length / paired.length;
  } else { assert.equal(bin.meanPredicted, null); assert.equal(bin.meanOutcome, null); }
}
assert.equal(snapshot.backtest.marketAwareCalibrationError, paired.length ? Number(calibrationError.toFixed(3)) : null);
return { dataVersion: snapshot.dataVersion, games: snapshot.schedule.length, players: snapshot.players.length, evaluatedGames: paired.length };
}
