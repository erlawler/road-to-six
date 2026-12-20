import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import first from "../app/data/pregame-first.json" with { type: "json" };
import snapshot from "../app/data/nfl-snapshot.json" with { type: "json" };
import { verifyObservation, observe, gradeObservations, recordPregame, readProspective } from "../lib/prospective.mjs";

test("the first pregame receipt reproduces all probabilities and predates kickoff", () => {
  assert.equal(verifyObservation(first), true);
  for (const change of [{ market: 0.7 }, { blend: 0.5 }, { capturedAt: first.kickoffAt }, { sourceChecked: "bad" }, { model: "unknown" }]) {
    assert.equal(verifyObservation({ ...first, ...change }), false);
  }
});
const now = Date.parse(first.kickoffAt) + 6 * 3600000;
const state = { update: { status: "ready" }, snapshot: { ...snapshot, season: { verifiedAt: new Date(now).toISOString() },
  schedule: [{ ...first, id: first.gameId, status: "final", cowboysScore: 10, opponentScore: 10 }] } };
test("grade only verified finals with the original kickoff, once per game; ties count as half", () => {
  const result = gradeObservations(state, [first, first], now);
  assert.equal(result.paired, 1);
  assert.equal(result.invalid, 1);
  assert.equal(result.blend, (first.blend - 0.5) ** 2);
  for (const changes of [{status:"scheduled"}, {kickoffAt:null}, {opponentScore:null}, {opponent:"SF"}]) {
    const copy = structuredClone(state);
    Object.assign(copy.snapshot.schedule[0], changes);
    assert.equal(gradeObservations(copy, [first], now).blend, null);
  }
  const failed = { ...state, update: { status: "failed" } };
  assert.equal(gradeObservations(failed, [first], now).paired, 0);
  assert.equal(gradeObservations(state, [first], now - 1).paired, 0);
});
test("a missing store keeps the published receipt and labels coverage", async () => {
  const result = await readProspective({}, state, now);
  assert.equal(result.available, false);
  assert.equal(result.games.length, 1);
  assert.equal(observe(snapshot, now), null);
});
test("a current snapshot writes only once and only before a confirmed kickoff", async t => {
  const fixture = structuredClone(snapshot);
  const at = Date.parse(fixture.season.verifiedAt) + 60_000;
  const initial = observe(fixture, at);
  assert.ok(initial);
  assert.equal(observe(fixture, Date.parse(initial.kickoffAt)), null);
  const sql = new DatabaseSync(":memory:");
  t.after(() => sql.close());
  sql.exec("CREATE TABLE football_state(id INTEGER, data_version TEXT, last_error TEXT)");
  sql.prepare("INSERT INTO football_state VALUES (1,?,NULL)").run(fixture.dataVersion);
  sql.function("julianday", arg => Date.parse(arg === "now" ? initial.capturedAt : arg));
  const db = { prepare(query) {
    const stmt = sql.prepare(query);
    return { run: () => stmt.run(), bind: (...args) => ({run: () => ({ meta:stmt.run(...args) })}) };
  } };
  assert.equal(await recordPregame(db, fixture, at), "recorded");
  assert.equal(await recordPregame(db, fixture, at + 1000), "unchanged");
  assert.equal(JSON.parse(sql.prepare("SELECT observation FROM pregame_baselines").get().observation).capturedAt, initial.capturedAt);
});
