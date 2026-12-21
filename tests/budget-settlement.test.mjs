import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import snapshot from "../app/data/nfl-snapshot.json" with {type:"json"};
import { DEFAULT_CONTROLS } from "../lib/forecast.mjs";

test("the real reservation SQL counts adjustments and reserves, then settles only known usage", async t => {
  const now = Date.parse(snapshot.season.verifiedAt) + 60_000;
  const month = new Date(now).toISOString().slice(0,7);
  t.mock.timers.enable({ apis:["Date"], now });
  const db = new DatabaseSync(":memory:");
  t.after(()=>db.close());
  const migrate = file => db.exec(readFileSync(new URL("../drizzle/"+file+".sql", import.meta.url),"utf8"));
  migrate("0000_ai_monthly_budget");
  db.prepare("INSERT INTO ai_monthly_budget (month,estimated_spend_micros,request_count,updated_at) VALUES (?,95001,3,'test')").run(month);
  migrate("0001_add_odds_cache");
  migrate("0002_ai_runtime_governance");
  migrate("0003_football_state");
  migrate("0006_ai_cost_basis");
  const row = () => db.prepare("SELECT * FROM ai_monthly_budget WHERE month=?").get(month);
  assert.deepEqual([row().estimated_spend_micros,row().usage_micros,row().rate_adjustment_micros],[95001,0,0]);
  db.exec("UPDATE ai_monthly_budget SET usage_micros=70001,rate_adjustment_micros=10000");
  const app = (await import("../dist/server/index.js")).default;
  const env = {OPENAI_API_KEY:"fixture", AI_MONTHLY_BUDGET_USD:"0.13", DB:{prepare(sql) {
    const stmt = db.prepare(sql);
    let args=[];
    return {
      bind(...values) {args=values;return this;},
      async first() {return stmt.get(...args) ?? null;},
      async run() {return {success:true,meta:stmt.run(...args)};},
    };
  }}};
  const game = snapshot.schedule.find(g=>g.status==="scheduled" && g.kickoffAt && Date.parse(g.kickoffAt)>now);
  const run = async () => (await app.fetch(new Request("https://example.invalid/api/forecast",{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
      gameId:game.id,controls:{...DEFAULT_CONTROLS,quarterback:50},
    }),
  }),env,{waitUntil(){}})).json();
  const provider = t.mock.method(globalThis,"fetch",async (_,init)=>{
    const body=JSON.parse(init.body);
    const usage={input_tokens:100,output_tokens:30};
    if (body.tools) return Response.json({status:"completed",usage,output:[{type:"function_call",name:"get_forecast",call_id:"fixture",arguments:"{}"}]});
    const answer=JSON.stringify({comparisonEvidenceIds:["baseline_change","control_quarterback"]});
    return Response.json({status:"completed",usage,output:[{type:"message",content:[{type:"output_text",text:answer}]}]});
  });
  assert.equal((await run()).reliability.fallbackReasonCode,"budget_exhausted");
  assert.equal(provider.mock.callCount(),0);
  assert.equal(row().request_count,3);
  // Exactly one microdollar more capacity makes the reservation fit.
  env.AI_MONTHLY_BUDGET_USD = "0.130001";
  const response = await run();
  assert.equal(response.accounting,"usage");
  assert.equal(response.reliability.estimatedCostUsd,0.000112);
  assert.equal(provider.mock.callCount(),2);
  assert.equal(row().request_count,4);
  assert.deepEqual([row().estimated_spend_micros,row().usage_micros,row().rate_adjustment_micros],[95113,70113,10000]);
  assert.equal(row().estimated_spend_micros-row().usage_micros,25000);
});
