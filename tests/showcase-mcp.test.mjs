import { matchesShowcase } from "../lib/showcase-read.mjs";
import { footballContentHash } from "../lib/football-sources.mjs";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import test, { mock } from "node:test";
const snapshot = JSON.parse(readFileSync(new URL("../app/data/nfl-snapshot.json", import.meta.url)));
const ctx = { waitUntil() {}, passThroughOnException() {} };
const names = ["get_current_matchup", "get_player_usage", "compare_players", "get_source_health", "get_game_day_context"];
const req = (method, params) => new Request("https://site.example/mcp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
const worker = async () => (await import(new URL(`../dist/server/index.js?showcase=${Math.random()}`, import.meta.url))).default;

test("MCP discovers bounded read-only evidence tools while keeping refresh owner-only", async () => {
  const app = await worker();
  const discovery = await (await app.fetch(req("server/discover"), {}, ctx)).json();
  assert.deepEqual(discovery.result.supportedVersions, ["2026-07-28"]);
  const listed = await (await app.fetch(req("tools/list"), {}, ctx)).json();
  for (const name of names) {
    const tool = listed.result.tools.find((item) => item.name === name);
    assert.equal(tool.annotations.readOnlyHint, true);
    assert.equal(tool.inputSchema.additionalProperties, false);
  }
  assert.equal((await app.fetch(req("tools/call", { name: "refresh_football", arguments: {} }), {}, ctx)).status, 403);
});

test("public evidence rejects URL injection, unknown teams and non-string teams before DB or network", async () => {
  const app = await worker(); let reads = 0, requests = 0;
  const env = { DB: { prepare() { reads++; throw new Error("Unexpected DB read"); } } };
  const previous = globalThis.fetch; globalThis.fetch = async () => { requests++; throw new Error("Unexpected network"); };
  try {
    for (const [name, args] of [["get_source_health", { url: "https://evil.example/" }], ["get_player_usage", { team: "PHI" }], ["get_player_usage", { team: ["DAL"] }], ["compare_players", { ids: ["guessed"] }], ["compare_players", null], ["get_source_health", []]]) {
      const body = await (await app.fetch(req("tools/call", { name, arguments: args }), env, ctx)).json();
      assert.equal(body.error.code, -32602);
    }
    const wrongType = req("tools/call", { name: "get_source_health" });
    wrongType.headers.set("content-type", "application/jsonp");
    assert.equal((await app.fetch(wrongType, env, ctx)).status, 415);
    assert.equal(reads, 0); assert.equal(requests, 0);
  } finally { globalThis.fetch = previous; }
});

test("read tools return public source state without owner identity or paid provider calls", async () => {
  mock.timers.enable({ apis: ["Date"], now: Date.parse(snapshot.season.verifiedAt) + 1000 });
  const app = await worker(); let requests = 0;
  const previous = globalThis.fetch; globalThis.fetch = async () => { requests++; throw new Error("Unexpected paid or external call"); };
  try {
    const env = { FOOTBALL_UPDATER_OWNER_EMAIL: "private-owner@example.com", OPENAI_API_KEY: "secret", THE_ODDS_API_KEY: "secret" };
    for (const name of names) {
      const body = await (await app.fetch(req("tools/call", { name, arguments: name === "get_player_usage" ? { team: "DAL" } : {} }), env, ctx)).json();
      assert.ok(body.result.structuredContent);
      assert.ok(!JSON.stringify(body).includes("private-owner"));
      assert.ok(!JSON.stringify(body).includes("secret"));
    }
    assert.equal(requests, 0);
  } finally { globalThis.fetch = previous; mock.timers.reset(); }
});

test("showcase endpoint is read-only and does not accept arbitrary source parameters", async () => {
  const app = await worker();
  assert.equal((await app.fetch(new Request("https://site.example/api/showcase", { method: "POST" }), {}, ctx)).status, 405);
  assert.equal((await app.fetch(new Request("https://site.example/api/showcase?url=https://evil.example"), {}, ctx)).status, 400);
});

test("ready public usage and health reads return the verified saved version without external calls", async () => {
  const reference = Date.parse(snapshot.manifest.reviewedAt) + 60_000;
  mock.timers.enable({ apis: ["Date"], now: reference });
  const app = await worker(); let networkCalls = 0;
  const previous = globalThis.fetch; globalThis.fetch = async () => { networkCalls++; throw new Error("Unexpected network"); };
  const env = { DB: { prepare(sql) {
    assert.ok(sql.includes("FROM football_state"));
    return { async first() { return { payload: JSON.stringify(snapshot), content_hash: await footballContentHash(snapshot), data_version: snapshot.dataVersion,
      last_attempt_at: new Date(reference - 2000).toISOString(), last_success_at: new Date(reference - 1000).toISOString(), last_error: null }; } };
  } }, FOOTBALL_UPDATER_OWNER_EMAIL: "private-owner@example.com", OPENAI_API_KEY: "never-use-this" };
  try {
    for (const name of names.slice(0, 4)) {
      const response = await app.fetch(req("tools/call", { name, arguments: name === "get_player_usage" ? { team: "opponent" } : {} }), env, ctx);
      const body = await response.json(), output = body.result.structuredContent;
      assert.ok(output);
      if (name === "get_current_matchup") assert.equal(output.status, "verified");
      if (["get_player_usage", "compare_players"].includes(name)) assert.equal(output.status, "available");
      if (name === "get_source_health") { assert.equal(output.status, "current"); assert.equal(output.dataVersion, snapshot.dataVersion); }
      assert.ok(!JSON.stringify(body).includes("private-owner"));
    }
    assert.equal(networkCalls, 0);
  } finally { globalThis.fetch = previous; mock.timers.reset(); }
});

test("a dashboard read crossing kickoff withholds every pregame answer", async (t) => {
  const app = await worker();
  const boundary = Date.parse(snapshot.schedule.find(g => g.week === 8).kickoffAt);
  t.mock.timers.enable({ apis: ["Date"], now: boundary - 100 });
  const env = { DB: { prepare(sql) {
    if (sql.includes("FROM football_state")) return { async first() { return {
      payload: JSON.stringify(snapshot), content_hash: await footballContentHash(snapshot),
      data_version: snapshot.dataVersion, last_success_at: snapshot.season.verifiedAt, last_error: null,
    }; } };
    t.mock.timers.setTime(boundary);
    throw new Error("Secondary data unavailable");
  } } };
  const view = await (await app.fetch(new Request("https://site.example/api/showcase"), env, ctx)).json();
  assert.ok(matchesShowcase(view, snapshot));
  assert.equal(view.matchup.game, null);
  assert.equal(view.weather.matchup, null);
  assert.equal(view.usage.projection.status, "unavailable");
  assert.deepEqual(view.usage.teams, []);
});

test("runtime counts are bounded to seven days and exclude denied traffic, spend and receipt details", async (t) => {
  const app = await worker();
  const now = Date.parse(snapshot.manifest.reviewedAt) + 60_000;
  t.mock.timers.enable({ apis: ["Date"], now });
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const env = { DB: { prepare(sql) {
    if (sql.includes("FROM football_state")) return { async first() { return { payload: JSON.stringify(snapshot), content_hash: await footballContentHash(snapshot), data_version: snapshot.dataVersion,
      last_attempt_at: new Date(now - 2000).toISOString(), last_success_at: new Date(now - 1000).toISOString(), last_error: null }; } };
    const stmt = db.prepare(sql);
    return { bind(...args) { return { async first() { return stmt.get(...args); } }; } };
  } } };
  const read = async () => (await (await app.fetch(req("tools/call", { name: "get_source_health", arguments: {} }), env, ctx)).json()).result.structuredContent.runtime;
  assert.equal(await read(), null);
  db.exec(readFileSync(new URL("../drizzle/0002_ai_runtime_governance.sql", import.meta.url), "utf8"));
  const empty = await read();
  assert.equal(empty.attempts, 0);
  assert.equal(empty.meanMs, null);
  const insert = db.prepare(`INSERT INTO ai_run_ledger (request_id, created_at, mode, model, prompt_version, contract_version, eval_version, forecast_version, validation_status, latency_ms, estimated_cost_micros, source_updated_at)
    VALUES (?, ?, ?, 'private', 'p', 'c', 'e', 'f', ?, ?, 9000, 'test')`);
  const week = 7 * 86400000;
  for (const [age, mode, latency] of [[week, "ai", 400], [2, "deterministic", 180], [1, "rejected", 100], [week + 1, "ai", 800], [-1, "ai", 900]]) {
    insert.run("private-" + age, new Date(now - age).toISOString(), mode, mode === "ai" ? "passed" : "not_run", latency);
  }
  const result = await read();
  assert.deepEqual(result, { from: new Date(now - week).toISOString(), through: new Date(now).toISOString(),
    attempts: 2, validated: 1, fallbacks: 1, meanMs: 290 });
  const view = await (await app.fetch(new Request("https://site.example/api/showcase"), env, ctx)).json();
  assert.deepEqual(view.health.runtime, result);
  assert.ok(matchesShowcase(view, snapshot));
  for (const alter of [
    s => { delete s.usage.projection; }, // Older rollout with the very same football snapshot
    s => { s.usage.projection.version = "other"; },
    s => { s.health.dataVersion = "other"; },
    s => { s.usage.projection.teams[0].leaders[0].points++; },
    s => { s.usage.projection.teams[1].ranked.pop(); },
    s => { s.usage.projection.teams.reverse(); },
    s => { s.usage.matchup.opponent = "PHI"; },
    s => { s.usage.projection.teams[0].rosterWeek--; },
    s => { s.weather.matchup = { id: "other" }; },
    s => { s.health.latestOutcome = "failed"; },
    s => { s.observedAt = s.usage.matchup.kickoffAt; },
    s => { s.usage.projection.expiresAt = "2099-01-01T00:00:00Z"; },
  ]) {
    const changed = structuredClone(view);
    alter(changed);
    assert.equal(matchesShowcase(changed, snapshot), false, String(alter));
  }
});
