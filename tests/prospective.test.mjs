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

test("an empty provisioned store is distinguishable from a failed read and capture stays append-only",async t=>{
  const {readFileSync} = await import("node:fs");
  const schema = readFileSync(new URL("../drizzle/0005_pregame_baselines.sql",import.meta.url),"utf8");
  const sql = new DatabaseSync(":memory:");
  t.after(()=>sql.close());
  const env = {DB:{prepare(query){ return { all:async()=>({results:sql.prepare(query).all()}) }; }}};
  assert.equal((await readProspective(env,state,now)).available,false);
  sql.exec(schema);
  const empty = await readProspective(env,state,now);
  assert.equal(empty.available,true);
  assert.equal(empty.invalid,0);
  assert.equal(empty.games.length,1);
  const initial = observe(snapshot,Date.parse(snapshot.season.verifiedAt)+60000);
  const insert = sql.prepare("INSERT INTO pregame_baselines VALUES (?,?)");
  insert.run(initial.gameId,JSON.stringify(initial));
  insert.run("damaged","{");
  insert.run("wrong-key",JSON.stringify(first));
  sql.exec(schema);
  assert.throws(()=>insert.run(initial.gameId,"{}"),/UNIQUE/);
  const mixed = await readProspective(env,state,now);
  assert.equal(mixed.available,true);
  assert.equal(mixed.invalid,2);
  assert.equal(mixed.games.length,2);
  assert.equal(mixed.games[1].capturedAt,initial.capturedAt);
  const rejected = {DB:{prepare:()=>({all:async()=>({success:false,results:[]})})}};
  assert.equal((await readProspective(rejected,state,now)).available,false);
});
