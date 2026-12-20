import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { advanceRatingsSeason, calculateForecast, DEFAULT_CONTROLS, eloWinProbability, MODEL_PARAMETERS, MODEL_VERSION } from "../lib/forecast.mjs";
import { validateFootballSnapshot } from "../lib/football-validation.mjs";
import { parseCsv, buildFootballSnapshot } from "../lib/football-builder.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const gameHeader = "season,game_type,home_score,away_score,gameday,game_id,home_team,away_team,home_moneyline,away_moneyline,week,location,spread_line,total_line,stadium,gametime";
const initialGame = "2025,REG,24,17,2025-09-07,2025_01_NYG_DAL,DAL,NYG,-120,110,1,Neutral,2.5,44.5,Test Stadium,12:00";
const week1 = "2026,REG,21,20,2026-09-13,2026_01_DAL_NYG,NYG,DAL,-110,100,1,Home,1.5,43.5,Test Stadium,19:20";
const week2 = "2026,REG,,,2026-09-20,2026_02_NYG_DAL,DAL,NYG,-110,100,2,Home,1.5,43.5,Test Stadium,19:20";
const rosterHeader = "season,week,game_type,status,team,full_name,position,gsis_id,jersey_number,years_exp";
const currentPlayer = "2026,1,REG,ACT,DAL,Dak Prescott,QB,fixture,4,10";
const statsFields = ["passing_yards", "passing_tds", "passing_interceptions", "rushing_yards", "rushing_tds", "receptions", "receiving_yards", "receiving_tds", "def_sacks", "def_qb_hits", "def_interceptions", "def_pass_defended", "fg_made", "fg_att"];
const stats = `season,season_type,player_id,player_display_name,position,fantasy_points_ppr,${statsFields.join(",")}\n2026,REG,fixture,Dak Prescott,QB,100,${statsFields.map((field) => field === "passing_yards" ? "1000" : "0").join(",")}\n`;

async function fixture(context, overrides = {}) {
  const directory = await mkdtemp(join(tmpdir(), "road-to-six-snapshot-"));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const games = `${gameHeader}\n${overrides.games ?? [initialGame, week1, week2].join("\n")}\n`;
  const roster = `${rosterHeader}\n${overrides.roster ?? currentPlayer}\n`;
  await Promise.all([writeFile(join(directory, "games.csv"), games), writeFile(join(directory, "roster.csv"), roster), writeFile(join(directory, "stats.csv"), overrides.stats ?? stats)]);
  const args = ["scripts/build-nfl-snapshot.mjs", `--games=${join(directory, "games.csv")}`, `--roster=${join(directory, "roster.csv")}`, `--stats=${join(directory, "stats.csv")}`, `--output=${join(directory, "snapshot.json")}`, `--as-of=${overrides.asOf ?? "2026-09-07"}`, "--season=2026"];
  const run = () => spawnSync(process.execPath, args, { cwd: root, encoding: "utf8" });
  return { directory, games, roster, args, run, read: async () => JSON.parse(await readFile(join(directory, "snapshot.json"), "utf8")) };
}

test("snapshot builder requires an explicit source validation date", () => {
  const result = spawnSync(process.execPath, ["scripts/build-nfl-snapshot.mjs"], { cwd: root, encoding: "utf8" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /--as-of=YYYY-MM-DD/);
});

test("preseason snapshot excludes future outcomes and regresses ratings exactly once", async (context) => {
  const f = await fixture(context);
  const result = f.run();
  assert.equal(result.status, 0, result.stderr);
  const snapshot = await f.read();
  const change = MODEL_PARAMETERS.eloK * Math.log(8) * 0.5;
  assert.equal(snapshot.ratings.DAL, 1500 + change * MODEL_PARAMETERS.preseasonRetention);
  assert.equal(snapshot.ratingsMetadata.season, 2026);
  assert.equal(snapshot.ratingsMetadata.lastCompletedSeason, 2025);
  assert.equal(snapshot.backtest.seasons, "2025 holdout");
  assert.equal(snapshot.backtest.games, 1);
  assert.equal(snapshot.schedule.length, 2);
  assert.equal(snapshot.schedule[0].status, "scheduled");
  assert.equal(snapshot.schedule[0].cowboysScore, null);
  const evaluation = JSON.parse(await readFile(join(f.directory, "model-evaluation.json"), "utf8"));
  assert.equal(evaluation.records[0].footballProbability, 0.5);
});

test("first current-season result updates regressed ratings without a second regression", async (context) => {
  const f = await fixture(context, { asOf: "2026-09-14" });
  const result = f.run();
  assert.equal(result.status, 0, result.stderr);
  const snapshot = await f.read();
  const change = MODEL_PARAMETERS.eloK * Math.log(8) * 0.5;
  const preseason = advanceRatingsSeason({ DAL: 1500 + change, NYG: 1500 - change }, 2025, 2026);
  const homeProbability = eloWinProbability(preseason.NYG, preseason.DAL, "home");
  const delta = MODEL_PARAMETERS.eloK * (1 - homeProbability);
  assert.equal(snapshot.ratings.DAL, preseason.DAL - delta);
  assert.equal(snapshot.ratingsMetadata.lastCompletedSeason, 2026);
  assert.equal(snapshot.backtest.seasons, "2025 holdout");
  assert.equal(snapshot.backtest.games, 1);
  assert.equal(snapshot.schedule[0].status, "final");
  assert.equal(snapshot.schedule[0].cowboysScore, 20);
  assert.equal(snapshot.schedule[0].opponentScore, 21);
  const evaluation = JSON.parse(await readFile(join(f.directory, "model-evaluation.json"), "utf8"));
  assert.deepEqual(evaluation.records.map((row) => row.season), [2025]);
});

test("roster selection excludes other seasons and future weeks and deduplicates identical records", async (context) => {
  const f = await fixture(context, { roster: [currentPlayer, currentPlayer, "2025,1,REG,ACT,NYG,Dak Prescott,QB,fixture,4,9", "2026,2,REG,RES,DAL,Dak Prescott,QB,fixture,4,10"].join("\n") });
  assert.equal(f.run().status, 0);
  const snapshot = await f.read();
  assert.equal(snapshot.players.length, 1);
  assert.equal(snapshot.manifest.coverage.rosterWeek, 1);
  assert.equal(snapshot.manifest.coverage.duplicateRosterRowsRemoved, 1);
  assert.equal(snapshot.players[0].stats.passingYards, 1000);
});

test("latest eligible roster week replaces prior active status and does not revive old rows", async (context) => {
  const f = await fixture(context, { asOf: "2026-09-21", roster: [currentPlayer, "2026,2,REG,RES,DAL,Dak Prescott,QB,fixture,4,10"].join("\n") });
  const result = f.run();
  assert.equal(result.status, 0, result.stderr);
  const snapshot = await f.read();
  assert.equal(snapshot.manifest.coverage.rosterWeek, 2);
  assert.equal(snapshot.players.length, 0);
  assert.equal(snapshot.manifest.validationStatus, "partial");
});

test("projected CSV retains escaped values and still validates discarded fields", () => {
  const csv = 'name,extra,team\r\n"B, ""J""","one\ntwo",DAL\r\nSam,3,LA';
  assert.deepEqual(parseCsv(csv, ["name", "team"]), [{ name: 'B, "J"', team: "DAL" }, { name: "Sam", team: "LA" }]);
  assert.equal(parseCsv(csv)[0].extra, "one\ntwo");
  assert.throws(() => parseCsv('id,id\n1,2', ["name"]), /duplicate/);
  assert.throws(() => parseCsv('id,extra\n1,2,3', ["id"]), /width/);
  assert.throws(() => parseCsv('id,extra\n1,"bad', ["id"]), /Unterminated/);
});

test("one-pass verification removes provisional kickoff times and keeps inactive context separate", async (context) => {
  const f = await fixture(context, { roster: currentPlayer + "\n2026,1,REG,RES,DAL,DaRon Bland,CB,context,26,5" });
  let calls = 0;
  const { snapshot } = await buildFootballSnapshot({ gamesText: f.games, statsText: stats, rosterText: f.roster,
    forecastSeason: 2026, snapshotAsOf: "2026-09-07", verifySchedule(schedule) {
      calls++;
      assert.ok(schedule[1].kickoffAt);
      return { unconfirmedKickoffWeeks: [2], verifiedAt: "2026-09-07T00:00:00Z" };
    } });
  assert.equal(calls, 1);
  assert.equal(snapshot.schedule[1].kickoffAt, null);
  assert.equal(snapshot.season.verifiedAt, "2026-09-07T00:00:00Z");
  assert.equal(snapshot.players.find((p) => p.id === "context").status, "Not on active roster");
  assert.equal(snapshot.players.filter((p) => p.status === "ACT").length, 1);
});

test("Week 13 inactive context counts through the Dallas bye; missing and unrecognized records do not", async (context) => {
  const { players } = JSON.parse(await readFile(new URL("../app/data/nfl-snapshot.json", import.meta.url), "utf8"));
  const week13 = "2026,REG,36,10,2026-12-07,2026_13_DAL_SEA,SEA,DAL,-249,205,13,Home,5.5,50.5,Seattle,20:15";
  const week14 = "2026,REG,20,14,2026-12-13,2026_14_NYG_PHI,PHI,NYG,-120,110,14,Home,3.5,45,Test,13:00";
  const rows = players.map(({ name, position, id }) => {
    const status = name === "Jake Ferguson" ? "INA" : name === "DaRon Bland" ? "RES" : "ACT";
    return `2026,13,REG,${status},DAL,${name},${position},${id},,`;
  });
  const f = await fixture(context, { games: [initialGame, week13, week14].join("\n"), roster: rows.join("\n") });
  const inputs = { gamesText: f.games, rosterText: f.roster, forecastSeason: 2026, snapshotAsOf: "2026-12-15",
    statsText: stats.replace("fixture,Dak Prescott,QB", "00-0038041,Jake Ferguson,TE").replace("1000,0,0,0,0,0,0,", "0,0,0,0,0,10,90,") };
  const { snapshot } = await buildFootballSnapshot(inputs);
  assert.deepEqual(snapshot.manifest.coverage.missingFeaturedPlayers, []);
  assert.equal(snapshot.manifest.coverage.rosterWeeksByTeam.DAL, 13);
  assert.equal(snapshot.manifest.coverage.latestStartedWeek, 14);
  assert.equal(snapshot.players.length, 8);
  assert.equal(snapshot.players.filter((p) => p.status === "ACT").length, 6);
  assert.equal(snapshot.players.find((p) => p.name === "Jake Ferguson").status, "Inactive for Week 13");
  assert.equal(snapshot.players.find((p) => p.name === "Jake Ferguson").stats.receptions, 10);
  assert.equal(snapshot.players.find((p) => p.name === "DaRon Bland").status, "Not on active roster");
  for (const rosterText of [f.roster.replace(",INA,", ",UNKNOWN,"), f.roster.replace(/^.*Jake Ferguson.*$/m, "")]) {
    const { snapshot: rejected } = await buildFootballSnapshot({ ...inputs, rosterText });
    assert.deepEqual(rejected.manifest.coverage.missingFeaturedPlayers, ["Jake Ferguson"]);
    assert.match(rejected.manifest.limitations.join(" "), /incomplete.*Jake Ferguson/);
  }
  const { snapshot: inactive } = await buildFootballSnapshot({ ...inputs, rosterText: f.roster.replace(",ACT,DAL,Dak", ",INA,DAL,Dak") });
  assert.deepEqual(inactive.manifest.coverage.missingFeaturedPlayers, ["Dak Prescott"]);
});

test("the publication gate rejects mislabeled inactive cards, active usage leaks and missing controls", async () => {
  const base = JSON.parse(await readFile(new URL("../app/data/nfl-snapshot.json", import.meta.url), "utf8"));
  const metadata = JSON.parse(await readFile(new URL("../app/data/source-manifest.json", import.meta.url), "utf8"));
  const evaluationText = await readFile(new URL("../app/data/model-evaluation.json", import.meta.url), "utf8");
  const check = () => validateFootballSnapshot(base, metadata, evaluationText, Date.parse(base.season.verifiedAt));
  const context = base.players.find((p) => p.name === "Jake Ferguson");
  context.status = `Inactive for Week ${base.manifest.coverage.rosterWeeksByTeam.DAL + 1}`;
  await assert.rejects(check(), /Invalid featured roster status or week/);
  context.status = `Inactive for Week ${base.manifest.coverage.rosterWeeksByTeam.DAL}`;
  await assert.rejects(check(), /Inactive player included in active usage/);
  base.usage.teams.DAL.players = base.usage.teams.DAL.players.filter((p) => p.id !== context.id);
  await check();
  base.players.find((p) => p.name === "Dak Prescott").status = context.status;
  await assert.rejects(check(), /require active roster evidence/);
});

test("conflicting stable-ID roster records fail closed", async (context) => {
  const f = await fixture(context, { roster: [currentPlayer, currentPlayer.replace(",DAL,", ",NYG,")].join("\n") });
  const result = f.run();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Conflicting roster records/);
});

test("source checksums and evaluation artifact are reproducible and incomplete metadata is explicit", async (context) => {
  const f = await fixture(context);
  assert.equal(f.run().status, 0);
  const first = await readFile(join(f.directory, "snapshot.json"), "utf8");
  assert.equal(f.run().status, 0);
  assert.equal(await readFile(join(f.directory, "snapshot.json"), "utf8"), first);
  const snapshot = JSON.parse(first);
  assert.equal(snapshot.manifest.inputs.games.sha256, createHash("sha256").update(f.games).digest("hex"));
  assert.equal(snapshot.manifest.inputs.games.metadataStatus, "not_provided");
  assert.equal(snapshot.schedule[0].sourceUpdatedAt, null);
  assert.equal(snapshot.schedule[0].validatedAt, "2026-09-07");
  const evaluation = await readFile(join(f.directory, "model-evaluation.json"), "utf8");
  assert.equal(snapshot.backtest.evaluationSha256, createHash("sha256").update(evaluation).digest("hex"));
});

test("missing markets retain explicit eligible counts and null metrics rather than invalid scores", async (context) => {
  const f = await fixture(context, { games: [initialGame.replace(",-120,110,", ",,,"), week2].join("\n") });
  const result = f.run();
  assert.equal(result.status, 0, result.stderr);
  const snapshot = await f.read();
  assert.equal(snapshot.backtest.marketEligibleGames, 0);
  assert.equal(snapshot.backtest.missingMarketGames, 1);
  assert.equal(snapshot.backtest.marketAwareBrier, null);
  assert.equal(snapshot.backtest.marketAwareCalibrationError, null);
});

test("every checked-in holdout row matches the production scorer at default controls", async () => {
  const evaluation = JSON.parse(await readFile(new URL("../app/data/model-evaluation.json", import.meta.url), "utf8"));
  assert.equal(evaluation.modelVersion, MODEL_VERSION);
  for (const row of evaluation.records) {
    const forecast = calculateForecast({ game: { opponent: "OPP", opponentName: "Opponent", venue: row.venue, cowboysMoneyline: row.homeMoneyline, opponentMoneyline: row.awayMoneyline }, ratings: { DAL: row.homeRating, OPP: row.awayRating }, controls: DEFAULT_CONTROLS });
    // Serialized historical calculations can differ at machine precision.
    // Match the production validator's tolerance, without rounding the data.
    assert.ok(Math.abs(forecast.footballOnly - row.footballProbability) < 1e-12, row.gameId);
    if (row.marketProbability !== null) assert.ok(Math.abs(forecast.probability - row.blendedProbability) < 1e-12, row.gameId);
  }
});

test("malformed source numbers fail rather than silently becoming missing coverage", async (context) => {
  const f = await fixture(context, { games: [initialGame.replace(",-120,110,", ",invalid,110,"), week2].join("\n") });
  const result = f.run();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Invalid numeric source value/);
});

test("builder rejects raw inputs that differ from the declared source checksum", async (context) => {
  const f = await fixture(context);
  const metadataPath = join(f.directory, "metadata.json");
  await writeFile(metadataPath, JSON.stringify({ validatedAt: "2026-09-07", inputs: { games: { expectedSha256: "0".repeat(64) } } }));
  f.args.push(`--source-metadata=${metadataPath}`);
  const result = f.run();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /source checksum mismatch/);
});

test("checked-in data validation recomputes claims and rejects tampered metrics", async (context) => {
  const directory = await mkdtemp(join(tmpdir(), "road-to-six-data-validation-"));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const good = spawnSync(process.execPath, ["scripts/validate-nfl-snapshot.mjs", "--at-verification"], { cwd: root, encoding: "utf8" });
  assert.equal(good.status, 0, good.stderr);
  assert.match(good.stdout, /Validated dated fallback at its recorded verification time/);
  const snapshot = JSON.parse(await readFile(new URL("../app/data/nfl-snapshot.json", import.meta.url), "utf8"));
  snapshot.backtest.marketAwareBrier = 0.01;
  const path = join(directory, "snapshot.json");
  await writeFile(path, JSON.stringify(snapshot));
  const bad = spawnSync(process.execPath, ["scripts/validate-nfl-snapshot.mjs", "--at-verification", `--snapshot=${path}`], { cwd: root, encoding: "utf8" });
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /Football data mismatch/);
});

test("historical validation does not bypass live freshness or probability integrity", async () => {
  const snapshot = JSON.parse(await readFile(new URL("../app/data/nfl-snapshot.json", import.meta.url), "utf8"));
  const metadata = JSON.parse(await readFile(new URL("../app/data/source-manifest.json", import.meta.url), "utf8"));
  const evaluationText = await readFile(new URL("../app/data/model-evaluation.json", import.meta.url), "utf8");
  const verifiedAt = Date.parse(snapshot.season.verifiedAt);
  await assert.rejects(validateFootballSnapshot(snapshot, metadata, evaluationText, verifiedAt + 8 * 86_400_000), /Snapshot refresh needed under the weekly review policy/);

  // Re-sign the artifact checksum so this fails on the scorer comparison itself.
  const evaluation = JSON.parse(evaluationText);
  evaluation.records[0].footballProbability += 1e-6;
  const tampered = JSON.stringify(evaluation);
  snapshot.backtest.evaluationSha256 = createHash("sha256").update(tampered).digest("hex");
  await assert.rejects(validateFootballSnapshot(snapshot, metadata, tampered, verifiedAt), /differs from recomputation/);
});


test("missing required source statistic columns fail instead of fabricating zeros", async (context) => {
  const f = await fixture(context, { stats: stats.replace("passing_yards", "renamed_passing_yards") });
  const result = f.run();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /stats: missing records or required columns/);
});

test("player evidence selects only the active regular season and never revives 2025 totals", async (context) => {
  const prior = stats.split("\n")[1].replace("2026,REG", "2025,REG").replace(",1000,", ",9999,");
  const postseason = stats.split("\n")[1].replace("2026,REG", "2026,POST").replace(",1000,", ",8888,");
  const f = await fixture(context, { asOf: "2026-09-14", stats: `${stats}${prior}\n${postseason}\n` });
  assert.equal(f.run().status, 0);
  const data = await f.read();
  assert.equal(data.players[0].statsSeason, 2026);
  assert.equal(data.players[0].stats.passingYards, 1000);
  assert.equal(data.manifest.coverage.playerStatsSeason, 2026);
  assert.equal(data.opponents.NYG.statsSeason, 2026);
  const historical = await fixture(context, { stats: stats.replace("2026,REG", "2025,REG") });
  const result = historical.run();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /No current-season regular-season player statistics/);
});

test("an active player without current-season stats stays unavailable instead of inheriting prior totals", async (context) => {
  const f = await fixture(context, { stats: stats.replace(",fixture,", ",another-player,") });
  assert.equal(f.run().status, 0);
  const data = await f.read();
  assert.equal(data.players[0].statsSeason, 2026);
  assert.equal(data.players[0].stats, null);
});
