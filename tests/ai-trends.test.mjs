import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";

test("daily evidence separates private cost from public quality, median and p95", async t => {
  const now = Date.parse("2026-12-20T20:00:00Z");
  t.mock.timers.enable({apis:["Date"],now});
  const app = (await import("../dist/server/index.js")).default;
  const db = new DatabaseSync(":memory:");
  t.after(()=>db.close());
  for (const file of ["0000_ai_monthly_budget", "0006_ai_cost_basis"]) {
    db.exec(readFileSync(new URL("../drizzle/" + file + ".sql", import.meta.url),"utf8"));
  }
  db.exec(readFileSync(new URL("../drizzle/0002_ai_runtime_governance.sql",import.meta.url),"utf8"));
  const insert = db.prepare(`INSERT INTO ai_run_ledger (request_id, created_at, mode, model, prompt_version, contract_version, eval_version, forecast_version, validation_status, latency_ms, estimated_cost_micros, source_updated_at)
    VALUES (?, ?, ?, 'private-model', 'p', 'c', 'e', 'f', ?, ?, 1000, 'test')`);
  for (let i=1; i<=34; i++) {
    const mode = i===31 ? "rejected" : i===30 || i===32 ? "deterministic" : "ai";
    const ago = i===32 ? 86400000 : i===33 ? 8*86400000 : i===34 ? -1 : 0;
    insert.run("opaque-" + i,new Date(now-ago).toISOString(),mode,mode==="ai"?"passed":"not_run",i*100);
  }
  const env = {BUDGET_STATUS_TOKEN:"fixture-operator-token-".repeat(2),DB:{prepare(sql) {
    const stmt = db.prepare(sql);
    let values=[];
    return {
      bind(...args) {values=args;return this;},
      async first() {return stmt.get(...values);},
      async all() {return {results:stmt.all(...values)};},
      async run() {return stmt.run(...values);},
    };
  }}};
  const read = async (path,headers) => (await app.fetch(new Request("https://test.example/api/"+path,{headers}),env,{waitUntil(){}})).json();
  const publicReport = await read("showcase");
  assert.deepEqual(publicReport.health.daily,[
    {day:"2026-12-20",attempts:30,validated:29,fallbacks:1,medianMs:1550,p95Ms:2900},
    {day:"2026-12-19",attempts:1,validated:0,fallbacks:1,medianMs:3200,p95Ms:null},
  ]);
  assert.doesNotMatch(JSON.stringify(publicReport.health), /estimatedMicros|estimatedUsd|usdPerValidated|opaque-|private-model/);
  assert.equal((await read("budget")).dailyExplanationCosts,undefined);
  const operator = await read("budget",{Authorization:"Bearer "+env.BUDGET_STATUS_TOKEN});
  assert.equal(operator.dailyExplanationCosts[0].estimatedUsd,0.03);
  assert.equal(operator.dailyExplanationCosts[0].usdPerValidated,0.03/29);
  assert.equal(operator.dailyExplanationCosts[1].usdPerValidated,null);
});
