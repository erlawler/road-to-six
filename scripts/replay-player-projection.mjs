// Offline only. Run from the project root with the five pinned public files.
// No names, roster biography fields or individual game logs enter the report.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseCsv } from "../lib/football-csv.mjs";
import { PPR_FEATURES, pprFeatures, estimatePpr, byProjectedPpr } from "../lib/ppr-model.mjs";

const directory = process.argv[2] ?? "outputs/projection-inputs";
const hashes = {
  "games.csv": "dce3a4d6596a91ef386f5f4af368f6653a39e6c00ee583dee75f635d01eee788",
  "roster_weekly_2024.csv": "8b29c2d1c6685cb879738e73aa8909ad30988732cbecd9941e7bd81a35b21cc7",
  "stats_player_week_2024.csv": "c5157f045df4dfefe25ebe915f54980d712299551fa27e4c8cd48a2be5d0518e",
  "roster_weekly_2025.csv": "7e47bf9999ffd342e6cd3299c649235b790ccc78218a71f88d5a9634d61ef82c",
  "stats_player_week_2025.csv": "a188e8e99a825beb9c7a4f54b56c02cb224ecb9e9cb371f62bb85d2feb97d861",
};
const sources = [];
const readRows = (file, fields) => {
  const raw = readFileSync(join(directory, file));
  const sha256 = createHash("sha256").update(raw).digest("hex");
  assert.equal(sha256, hashes[file], "Unverified input or changed release. Review before refitting " + file);
  const rows = parseCsv(raw.toString("utf8"), fields);
  assert.ok(fields.every(f => f in rows[0]));
  const tag = file.startsWith("roster") ? "weekly_rosters" : "stats_player";
  const url = file === "games.csv"
    ? "https://raw.githubusercontent.com/nflverse/nfldata/90f7d8a28fc2309f82043394508465e340cef108/data/games.csv"
    : "https://github.com/nflverse/nflverse-data/releases/download/" + tag + "/" + file;
  const license = file === "games.csv" ? "nflverse schedule, underlying rights retained by their owners"
    : "nflverse-data CC BY 4.0, https://creativecommons.org/licenses/by/4.0/";
  sources.push({ file, url, sha256, rows: rows.length, license });
  return rows;
};
const schedule = readRows("games.csv", ["season", "game_type", "game_id", "week", "gameday", "home_team", "away_team", "home_score", "away_score"]);
const positions = ["QB", "RB", "WR", "TE"];
const zero = { ppr: 0, targets: 0, carries: 0, recorded: false };
function examples(year) {
  const games = schedule.filter(g => Number(g.season) === year && g.game_type === "REG").sort((a, b) => a.week - b.week);
  assert.equal(games.length, 272);
  const sides = new Map();
  for (const g of games) {
    assert.ok(g.home_score && g.away_score);
    for (const team of [g.home_team, g.away_team]) {
      const key = team + ":" + Number(g.week);
      assert.ok(!sides.has(key));
      sides.set(key, { team, week: Number(g.week), date: g.gameday, id: g.game_id, players: new Map(), roster: new Map() });
    }
  }
  const roster = readRows("roster_weekly_" + year + ".csv", ["season", "game_type", "team", "week", "gsis_id", "status", "position"]);
  for (const r of roster) {
    if (r.game_type !== "REG" || r.status !== "ACT" || !positions.includes(r.position)) continue;
    assert.equal(Number(r.season), year);
    const side = sides.get(r.team + ":" + Number(r.week));
    if (!side) continue; // No game during a bye.
    assert.ok(r.gsis_id && !side.roster.has(r.gsis_id));
    side.roster.set(r.gsis_id, r.position);
  }
  const stats = readRows("stats_player_week_" + year + ".csv", ["season", "season_type", "game_id", "team", "week", "player_id",
    "position", "fantasy_points_ppr", "fantasy_points", "receptions", "targets", "carries"]);
  for (const r of stats) {
    if (r.season_type !== "REG") continue;
    const side = sides.get(r.team + ":" + Number(r.week));
    assert.ok(Number(r.season) === year && side?.id === r.game_id && r.player_id && !side.players.has(r.player_id));
    assert.ok(["fantasy_points_ppr", "fantasy_points", "receptions", "targets", "carries"].every(f => r[f] !== "" && Number.isFinite(Number(r[f]))));
    assert.ok(Math.abs(Number(r.fantasy_points) + Number(r.receptions) - Number(r.fantasy_points_ppr)) < 0.011);
    side.players.set(r.player_id, { ppr: Number(r.fantasy_points_ppr), targets: Number(r.targets), carries: Number(r.carries),
      position: r.position, recorded: true });
  }
  const history = new Map(), output = [];
  for (const target of sides.values()) {
    assert.ok(target.roster.size && target.players.size);
    const prior = (history.get(target.team) ?? []).slice(-3);
    history.set(target.team, [...prior, target]);
    if (prior.length !== 3) continue;
    assert.ok(prior.every(g => g.week < target.week && g.date < target.date));
    // Eligibility never depends on target-week participation or production.
    const candidates = [];
    for (const [id, position] of prior[2].roster) {
      const weekly = prior.map(g => g.players.get(id) ?? zero);
      if (!weekly.some(g => g.recorded)) continue;
      candidates.push({ id, position, features: pprFeatures(weekly), actual: target.players.get(id)?.ppr ?? 0 });
    }
    // A new or returning player can beat the entire candidate set.
    const best = Math.max(...[...target.players.values()].filter(p => positions.includes(p.position)).map(p => p.ppr));
    assert.ok(candidates.length && Number.isFinite(best));
    output.push({ candidates, best });
  }
  assert.equal(output.length, 32 * (17 - 3));
  return output;
}

// Solve (X'X + 10I)b = X'y per position, excluding the intercept from the
// fixed ridge penalty. Use pivoting and round once before replay and shipping.
const penalty = 10;
function fit(rows) {
  const n = PPR_FEATURES.length;
  const matrix = Array.from({ length: n }, (_, i) => Array.from({ length: n + 1 }, (_, j) =>
    rows.reduce((v, r) => v + r.features[i] * (j === n ? r.actual : r.features[j]), i && i === j ? penalty : 0)));
  for (let i = 0; i < n; i++) {
    let pivot = i;
    for (let j = i + 1; j < n; j++) if (Math.abs(matrix[j][i]) > Math.abs(matrix[pivot][i])) pivot = j;
    [matrix[i], matrix[pivot]] = [matrix[pivot], matrix[i]];
    const divisor = matrix[i][i];
    assert.ok(Math.abs(divisor) > 1e-10);
    matrix[i] = matrix[i].map(v => v / divisor);
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const factor = matrix[j][i];
      matrix[j] = matrix[j].map((v, k) => v - factor * matrix[i][k]);
    }
  }
  return matrix.map(row => Number(row[n].toFixed(8)));
}
const train = examples(2024).flatMap(x => x.candidates);
const coefficients = Object.fromEntries(positions.map(pos => [pos, fit(train.filter(r => r.position === pos))]));
const test = examples(2025);
function evaluate(predict) {
  let hits = 0;
  const errors = [], leaderErrors = [];
  const mean = values => Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(2));
  for (const { candidates, best } of test) {
    const ranked = candidates.map(r => ({ ...r, points: predict(r) })).sort(byProjectedPpr);
    const leader = ranked[0];
    if (leader.actual === best) hits++;
    leaderErrors.push(Math.abs(leader.points - leader.actual));
    for (const r of ranked) errors.push(Math.abs(r.points - r.actual));
  }
  return { candidateMae: mean(errors), featuredMae: mean(leaderErrors), hits, hitPercent: Number((hits * 100 / test.length).toFixed(1)) };
}
const report = {
  version: "RT6-PPR-1", reviewedOn: "2026-12-23", fitYear: 2024, fitRows: train.length,
  features: PPR_FEATURES, penalty, coefficients,
  replay: { year: 2025, sides: test.length, candidates: test.flatMap(x => x.candidates).length,
    model: evaluate(r => estimatePpr(coefficients[r.position], r.features)),
    threeGameMean: evaluate(r => Number(r.features[1].toFixed(1))) },
  attribution: "Road to Six analysis of nflverse / nflfastR weekly player statistics and rosters, joined to the nflverse schedule. No endorsement.",
  sources,
};
const content = JSON.stringify(report, null, 2) + "\n";
if (process.argv.includes("--check")) {
  assert.equal(content, readFileSync(new URL("../lib/ppr-model-v1.json", import.meta.url), "utf8"));
  console.log("Player model and held-out results reproduced exactly.");
} else process.stdout.write(content);
