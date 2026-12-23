import assert from "node:assert/strict";
import test from "node:test";
import snapshot from "../app/data/nfl-snapshot.json" with { type: "json" };
import model from "../lib/ppr-model-v1.json" with { type: "json" };
import { comparePlayerUsage, calculateUsageScenario } from "../lib/player-usage.mjs";
import { PPR_FEATURES, pprFeatures, estimatePpr, byProjectedPpr } from "../lib/ppr-model.mjs";

const now = Date.parse(snapshot.manifest.reviewedAt) + 60_000;
const compare = (s = snapshot, time = now) => comparePlayerUsage(s, time).projection;
const game = snapshot.schedule.find(g => g.week === 8);
const kickoff = Date.parse(game.kickoffAt);

test("the replay and runtime use the same position-specific coefficients and held-out benchmark", () => {
  assert.deepEqual(model.features, PPR_FEATURES);
  assert.equal(model.fitYear, 2024);
  assert.equal(model.replay.year, 2025);
  assert.equal(model.fitRows, 5589);
  assert.equal(model.replay.sides, 448);
  assert.equal(model.replay.candidates, 5663);
  assert.equal(model.replay.model.hits, 138);
  assert.equal(model.replay.threeGameMean.hits, 129);
  const release = "https://github.com/nflverse/nflverse-data/releases/download/";
  assert.deepEqual(model.sources.map(s => s.url), [
    "https://raw.githubusercontent.com/nflverse/nfldata/90f7d8a28fc2309f82043394508465e340cef108/data/games.csv",
    release + "weekly_rosters/roster_weekly_2024.csv",
    release + "stats_player/stats_player_week_2024.csv",
    release + "weekly_rosters/roster_weekly_2025.csv",
    release + "stats_player/stats_player_week_2025.csv",
  ]);
  for (const source of model.sources) {
    assert.match(source.sha256, /^[a-f0-9]{64}$/);
    assert.equal(new URL(source.url).pathname.split("/").at(-1), source.file);
  }
  for (const coefficients of Object.values(model.coefficients)) {
    assert.equal(coefficients.length, model.features.length);
    assert.ok(coefficients.every(Number.isFinite));
  }
});

test("pregame estimates cover every supported candidate without changing the historical ranking", () => {
  const comparison = comparePlayerUsage(snapshot, now);
  const projection = comparison.projection;
  assert.equal(projection.status, "available");
  assert.equal(projection.dataVersion, snapshot.dataVersion);
  assert.equal(projection.inputAsOf, snapshot.manifest.reviewedAt);
  assert.equal(projection.expiresAt, game.kickoffAt);
  assert.deepEqual(comparison.leaders.map(p => p.name), ["George Pickens", "Trey McBride"]);
  assert.deepEqual(projection.teams.map(t => [t.team, t.leaders[0].name, t.leaders[0].points]),
    [["DAL", "CeeDee Lamb", 16.6], ["ARI", "Trey McBride", 16.9]]);
  for (const side of projection.teams) {
    const team = snapshot.usage.teams[side.team];
    assert.equal(side.candidates, team.players.length);
    assert.deepEqual(side.ranked.map(x => x.id).sort(), team.players.filter(p => p.recordedGames).map(p => p.id).sort());
    assert.deepEqual(side.ranked, [...side.ranked].sort(byProjectedPpr));
    for (const p of side.ranked) {
      const player = team.players.find(x => x.id === p.id);
      const values = pprFeatures(player.weekly);
      const manual = values.reduce((total, v, i) => total + v * model.coefficients[p.position][i], 0);
      assert.equal(p.points, Number(Math.max(0, manual).toFixed(1)));
    }
  }
});

test("an aging roster expires the comparison before kickoff, including at the exact deadline", () => {
  const s = structuredClone(snapshot);
  const expires = now + 1000;
  s.manifest.inputs.roster.sourceUpdatedAt = new Date(expires - 7 * 86400000).toISOString();
  const valid = compare(s, expires - 1);
  assert.equal(valid.expiresAt, new Date(expires).toISOString());
  assert.equal(compare(s, expires).status, "unavailable");
  assert.equal(comparePlayerUsage(s, expires).status, "available");
});

test("features use only game log values and preserve zeros without inventing appearances", () => {
  const row = { ppr: 12, targets: 3, carries: 6, recorded: true };
  const absent = { ppr: 0, targets: 0, carries: 0, recorded: false };
  const features = pprFeatures([row, absent, row]);
  assert.deepEqual(features, [1, 8, 2, 4, 2, 12, 3, 6, 1]);
  assert.equal(estimatePpr(features.map(() => -1), features), 0);
  assert.throws(() => estimatePpr([1], features));
  assert.throws(() => estimatePpr(features, features.map(() => NaN)));
  assert.throws(() => pprFeatures([row, absent]));
});

test("ties retain every co-leader and ignore order, scenarios and win probabilities", () => {
  const s = structuredClone(snapshot), team = s.usage.teams.DAL;
  const best = team.players.find(p => p.id === compare().teams[0].leaders[0].id);
  const idle = team.players.findIndex(p => !p.recordedGames);
  team.players[idle] = { ...structuredClone(best), id: "00-0000001", name: "Test tie" };
  // Keep the test team denominator consistent after adding a second player.
  team.teamTargets += best.targets;
  team.teamCarries += best.carries;
  const first = compare(s);
  assert.deepEqual(first.teams[0].leaders.map(p => p.id), ["00-0000001", best.id]);
  team.players.reverse();
  calculateUsageScenario(best, team, { carries: 0, targetShare: 0.25, scoring: "standard" });
  s.ratings = {};
  assert.deepEqual(compare(s), first);
});

test("kickoff, final, future or stale input, failed coverage, conflicts and byes remove both estimates", () => {
  assert.equal(compare(snapshot, kickoff - 1).status, "available");
  for (const instant of [kickoff, kickoff + 1, now + 8 * 86400000, now - 120_000]) {
    assert.deepEqual(compare(snapshot, instant).teams, []);
  }
  const stale = new Date(now - 8 * 86400000).toISOString();
  for (const mutate of [
    s => { s.season.byeWeeks.push(8); },
    s => { s.schedule.find(g => g.week === 8).status = "final"; },
    s => { delete s.usage.teams.ARI; },
    s => { s.usage.teams.DAL.complete = false; },
    s => { s.manifest.inputs.roster.sourceUpdatedAt = stale; },
    s => { s.manifest.inputs.weeklyStats.sourceUpdatedAt = s.usage.source.updatedAt = stale; },
    s => { s.manifest.inputs.stats.expectedSha256 = "0".repeat(64); },
    s => { s.manifest.coverage.rosterWeeksByTeam.ARI = 3; },
    s => { s.manifest.coverage.rosterWeeksByTeam.ARI = 8; },
    s => { s.manifest.inputs.roster.url = "https://other.example/"; },
    s => { s.manifest.inputs.stats.url = "https://other.example/"; },
    s => { s.manifest.inputs.games.url = "https://other.example/"; },
    s => { s.manifest.inputs.games.sourceVersion = "0".repeat(40); },
    s => { s.usage.teams.DAL.players[0].totalPpr++; },
    s => { s.usage.teams.ARI.players[1].weekly[1].recorded = null; },
    s => { s.usage.teams.DAL.games[2].week = 8; },
    s => { s.usage.teams.ARI.games.reverse(); },
    s => { s.usage.teams.DAL.teamTargets = 0; },
    s => { s.usage.teams.DAL.players[0].position = "K"; },
    s => { s.usage.teams.DAL.players[1].id = s.usage.teams.ARI.players[0].id; },
    s => { s.usage.teams.ARI.players[0].weekly[1].carries = NaN; },
  ]) {
    const s = structuredClone(snapshot);
    mutate(s);
    const projection = compare(s);
    assert.equal(projection.status, "unavailable", String(mutate));
    assert.deepEqual(projection.teams, []);
    assert.ok(projection.reason);
  }
});
