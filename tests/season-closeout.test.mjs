import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { validateFootballSnapshot } from "../lib/football-validation.mjs";
import { sha256 } from "../lib/football-utils.mjs";
import { cowboysSeasonState, kickoffTimestamp } from "../lib/season-state.mjs";
import { getCurrentMatchup, getSourceHealth } from "../lib/source-health.mjs";

const fixture = (name) => JSON.parse(readFileSync(new URL(`../app/data/${name}.json`, import.meta.url)));

// Synthetic schedule transitions only. Never modify the released evidence files.
async function closeout({ done = false, pending = false } = {}) {
  const snapshot = fixture("nfl-snapshot"), metadata = fixture("source-manifest");
  const date = done ? "2027-01-13" : "2027-01-04";
  const at = date + "T14:00:00.000Z";
  snapshot.manifest.validatedAt = snapshot.asOf = metadata.validatedAt = date;
  const verification = metadata.seasonVerification;
  verification.verifiedAt = snapshot.manifest.reviewedAt = snapshot.season.verifiedAt = snapshot.usage.source.reviewedAt = at;
  for (const [key, input] of Object.entries(snapshot.manifest.inputs)) {
    input.retrievedBetween = metadata.inputs[key].retrievedBetween = { start: at, end: at };
  }
  for (const game of snapshot.schedule) {
    game.validatedAt = date;
    if (game.status === "final" || (game.week === 18 && !done) || (game.week === 17 && pending)) continue;
    Object.assign(game, { status: "final", cowboysScore: 21, opponentScore: 14, kickoffAt: kickoffTimestamp(game.date, game.time) });
    verification.record.wins++;
    verification.completedResults.push({ week: game.week, cowboysScore: 21, opponentScore: 14 });
  }
  verification.nextGame = null;
  verification.unconfirmedKickoffWeeks = done ? [] : [18];
  const inputs = snapshot.manifest.inputs;
  const hash = await sha256(JSON.stringify({ inputs, seasonVerification: verification }));
  snapshot.dataVersion = `nflverse-${date}-${hash.slice(0, 12)}`;
  const evaluation = JSON.stringify({ ...fixture("model-evaluation"), asOf: date });
  snapshot.backtest.evaluationSha256 = await sha256(evaluation);
  const now = Date.parse(at);
  const state = { snapshot, update: { status: "ready", lastSuccessAt: at }, freshness: { status: "current", ageDays: 0 } };
  return { state, now, validate: () => validateFootballSnapshot(snapshot, metadata, evaluation, now) };
}

test("Week 17 can publish while only Week 18 is officially TBD; no forecast or false outage", async () => {
  const { state, now, validate } = await closeout();
  await validate();
  const season = cowboysSeasonState(state.snapshot, now);
  assert.equal(season.awaitingFinalKickoff, true);
  assert.equal(season.current, false);
  assert.equal(season.previewOnly, false);
  assert.equal(getCurrentMatchup(state, now).game, null);
  assert.equal(getSourceHealth(state, now).status, "current");
  state.update.status = "failed";
  assert.equal(getSourceHealth(state, now).status, "degraded");
});

test("a missing Week 17 result cannot pass the Week 18 exception", async () => {
  const { validate } = await closeout({ pending: true });
  await assert.rejects(validate, /started game needs a verified result/);
});

test("after the last game, fresh verified results are healthy without a current week", async () => {
  const { state, now, validate } = await closeout({ done: true });
  await validate();
  assert.equal(cowboysSeasonState(state.snapshot, now).completed.length, 17);
  assert.equal(getCurrentMatchup(state, now).game, null);
  assert.equal(getSourceHealth(state, now).status, "current");
  assert.equal(getSourceHealth(state, now + 8 * 86400000).status, "degraded");
});
