import test from "node:test";
import assert from "node:assert/strict";

test("the retired comparison route cannot spend or replay even with a stale binding", async t => {
  const app = (await import("../dist/server/index.js")).default;
  const fetcher = t.mock.method(globalThis,"fetch",async ()=>{throw Error("Unexpected provider call");});
  const prepare = t.mock.fn(()=>{throw Error("Unexpected database query");});
  const key = "test-only-" + "x".repeat(50);
  const env = { DB: {prepare}, RELEASE_COMPARISON_TOKEN:key, OPENAI_API_KEY:"fixture" };
  const ctx = { waitUntil() {}, passThroughOnException() {} };
  for (const method of ["GET","POST"]) {
    const req = new Request("https://test.invalid/api/release-comparison", {
      method, headers:{ Authorization:"Bearer " + key, "X-Comparison-Slot":"0" },
    });
    assert.equal((await app.fetch(req,env,ctx)).status,404);
  }
  assert.equal(prepare.mock.callCount(),0);
  assert.equal(fetcher.mock.callCount(),0);
});

import originalTrials from "../evals/live/2026-12-20-selection.json" with {type:"json"};
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { selectionInput } from "../evals/selection-benchmark.mjs";
const key = "test-only-" + "x".repeat(50);
const url = "https://test.invalid/api/luna-qualification";
const request = (slot, token = key, options = {}) => new Request(url, {
  method:"POST",headers:{ Authorization:"Bearer " + token,"X-Comparison-Slot":String(slot)}, ...options,
});
const ctx = { waitUntil() {}, passThroughOnException() {} };
function setup(t) {
  t.mock.timers.enable({apis:["Date"], now:Date.parse("2026-12-20T22:00Z")});
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../drizzle/0002_ai_runtime_governance.sql",import.meta.url),"utf8"));
  db.exec(readFileSync(new URL("../drizzle/0000_ai_monthly_budget.sql",import.meta.url),"utf8"));
  db.exec("CREATE TABLE selection_trials_20261220 (slot INTEGER PRIMARY KEY, receipt TEXT)");
  for (const r of originalTrials) db.prepare("INSERT INTO selection_trials_20261220 VALUES (?,?)").run(r.slot,JSON.stringify(r));
  db.exec("INSERT INTO ai_monthly_budget (month, estimated_spend_micros,request_count,updated_at) VALUES ('2026-12',88607,9,'test')");
  db.exec(readFileSync(new URL("../drizzle/0006_ai_cost_basis.sql",import.meta.url),"utf8"));
  t.after(()=>db.close());
  return {db, env: { LUNA_COMPARISON_TOKEN:key, OPENAI_API_KEY:"fixture",
    BUDGET_STATUS_TOKEN: "other-key-" + "y".repeat(50), DB: { prepare(sql) {
      const stmt = db.prepare(sql);
      let bound = [];
      return {
        bind(...args) { bound = args; return this; },
        async all() { return {success:true,results:stmt.all(...bound)}; },
        async first() { return stmt.get(...bound); },
        async run() { return { success:true,meta:stmt.run(...bound) }; },
      };
    } } }};
}

test("the qualification route is closed without its own key, fixed slot and time window", async t => {
  const app = (await import("../dist/server/index.js")).default;
  const {db,env} = setup(t);
  const fetcher = t.mock.method(globalThis,"fetch",async ()=>{throw Error("Unexpected provider call");});
  for (const req of [request(8,"bad"), request(8,env.BUDGET_STATUS_TOKEN),request(16),request(7),request(-1),request("01"),request("model"),request(9,key,{body:"{}"}),request(8,key,{method:"GET"})]) {
    assert.ok([400,404].includes((await app.fetch(req,env,ctx)).status));
  }
  const mismatch = request(8,key,{body:"not empty"});
  mismatch.headers.set("Content-Length","0");
  assert.equal((await app.fetch(mismatch,env,ctx)).status,400);
  const fromBrowser = request(8);
  fromBrowser.headers.set("Origin","https://test.invalid");
  assert.equal((await app.fetch(fromBrowser,env,ctx)).status,404);
  assert.equal((await app.fetch(request(8),{...env,LUNA_COMPARISON_TOKEN:null},ctx)).status,404);
  assert.equal((await app.fetch(request(8),{...env,DB:null},ctx)).status,503);
  assert.equal((await app.fetch(request(8),env,ctx)).status,409);
  assert.equal((await app.fetch(request("prepare"),env,ctx)).status,200);
  assert.equal((await app.fetch(request(8),{...env,AI_MONTHLY_BUDGET_USD:"0"},ctx)).status,503);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM selection_trials_20261220").get().n,9);
  t.mock.timers.setTime(Date.parse("2026-12-21T04:00Z"));
  assert.equal((await app.fetch(request(9),env,ctx)).status,404);
  assert.equal(fetcher.mock.callCount(),0);
});

test("one slot returns a sanitized receipt and a duplicate cannot spend again", async t => {
  const app = (await import("../dist/server/index.js")).default;
  const {db,env} = setup(t);
  assert.equal((await app.fetch(request("prepare"),env,ctx)).status,200);
  let release, ready;
  const pending = new Promise(resolve => { release = resolve; });
  const entered = new Promise(resolve => { ready = resolve; });
  const fetcher = t.mock.method(globalThis, "fetch", async (input, init) => {
    ready();
    await pending;
    assert.equal(String(input),"https://api.openai.com/v1/responses");
    const payload = JSON.parse(init.body);
    assert.equal(payload.model,"gpt-6-luna");
    const usage = {input_tokens:100,output_tokens:30};
    if (payload.tools) return Response.json({usage,output:[{type:"function_call",name:"get_forecast",call_id:"fixture",arguments:"{}"}]});
    const data = JSON.parse(payload.input.find(item=>item.type==="function_call_output").output);
    return Response.json({usage,output:[{type:"message",content:[{type:"output_text",text:JSON.stringify({
      ...data.forecast,sourceUpdatedAt:data.sourceUpdatedAt,comparisonEvidenceIds:selectionInput(0).rules,
    })}]}]});
  });
  const zero = request(8,key,{body:""});
  zero.headers.set("Content-Length","0");
  assert.ok(zero.body);
  const first = app.fetch(zero,env,ctx);
  await entered;
  const b = await app.fetch(request(8),env,ctx);
  release();
  const a = await first;
  assert.deepEqual([a.status,b.status].sort(),[200,409]);
  const body = await (a.status===200?a:b).json();
  assert.equal(body.validation,"passed");
  assert.deepEqual(body.ids,selectionInput(0).rules);
  assert.equal(body.accounting,"usage");
  assert.equal(body.reservedMicros,25000);
  assert.ok(!JSON.stringify(body).includes("fixture"));
  assert.deepEqual(await (await app.fetch(request(8),env,ctx)).json(),body);
  assert.equal(fetcher.mock.callCount(),2);
  const row = db.prepare("SELECT * FROM ai_monthly_budget").get();
  assert.equal(row.request_count,10);
  assert.equal(row.estimated_spend_micros,88607+body.estimatedMicros);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM ai_run_ledger").get().n,0);
});

test("uncertain comparison usage retains the full reservation and never retries", async t => {
  const app = (await import("../dist/server/index.js")).default;
  const {env} = setup(t);
  assert.equal((await app.fetch(request("prepare"),env,ctx)).status,200);
  const fetcher = t.mock.method(globalThis,"fetch", async ()=>{throw new DOMException("Timeout","TimeoutError");});
  const result = await (await app.fetch(request(9),env,ctx)).json();
  assert.equal(result.accounting,"reserve");
  assert.equal(result.estimatedMicros,25000);
  assert.equal(result.validation,"fallback");
  assert.equal(result.ids,null);
  assert.equal(fetcher.mock.callCount(),1);
});

test("the original adjustment is additive, idempotent and counts against the cutoff", async t => {
  const app = (await import("../dist/server/index.js")).default;
  const {db,env} = setup(t);
  const provider = t.mock.method(globalThis,"fetch",async ()=>{throw Error("Unexpected provider call");});
  db.exec(`INSERT INTO ai_run_ledger (request_id,created_at,mode,model,prompt_version,contract_version,eval_version,forecast_version,validation_status,input_tokens,output_tokens,estimated_cost_micros,source_updated_at)
    VALUES ('test','2026-12-03T00:00:00Z','ai','gpt-5.6-luna','p','c','e','f','passed',100,10,32,'test')`);
  db.exec("UPDATE ai_monthly_budget SET estimated_spend_micros=estimated_spend_micros+32");
  assert.equal((await app.fetch(request("prepare","bad"),env,ctx)).status,404);
  assert.equal(db.prepare("SELECT rate_adjustment_micros AS c FROM ai_monthly_budget").get().c,0);
  const before = db.prepare("SELECT * FROM selection_trials_20261220 ORDER BY slot").all();
  for (let n = 0; n < 2; n++) {
    assert.equal((await app.fetch(request("prepare"),env,ctx)).status,200);
    const row = db.prepare("SELECT * FROM ai_monthly_budget").get();
    assert.equal(row.estimated_spend_micros,88639);
    assert.equal(row.usage_micros,63639);
    assert.equal(row.rate_adjustment_micros,25636);
    assert.deepEqual(db.prepare("SELECT * FROM selection_trials_20261220 ORDER BY slot").all(),before);
  }
  const budget = await (await app.fetch(new Request("https://test.invalid/api/budget", {
    headers:{Authorization:"Bearer "+env.BUDGET_STATUS_TOKEN},
  }),env,ctx)).json();
  assert.equal(budget.estimatedUsageUsd,0.089275);
  assert.equal(budget.reservedOrUnverifiedUsd,0.025);
  assert.equal(budget.estimatedSpendUsd,0.114275);
  assert.equal((await app.fetch(request(8),{...env,AI_MONTHLY_BUDGET_USD:"0.13"},ctx)).status,503);
  assert.equal(provider.mock.callCount(),0);
});

test("a damaged original receipt stops qualification before any correction or spend", async t => {
  const app = (await import("../dist/server/index.js")).default;
  const {db,env} = setup(t);
  db.exec("UPDATE selection_trials_20261220 SET receipt='{}' WHERE slot=4");
  assert.equal((await app.fetch(request("prepare"),env,ctx)).status,409);
  assert.equal((await app.fetch(request(8),env,ctx)).status,409);
  assert.equal(db.prepare("SELECT rate_adjustment_micros AS c FROM ai_monthly_budget").get().c,0);
});

test("the compact trial accepts only available fact IDs from the required tool", async t => {
  const app = (await import("../dist/server/index.js")).default;
  const {db,env} = setup(t);
  assert.equal((await app.fetch(request("prepare"),env,ctx)).status,200);
  let output;
  const provider = t.mock.method(globalThis,"fetch",async (_, init)=>{
    const body = JSON.parse(init.body);
    assert.equal(body.model,"gpt-5.6-luna");
    const usage = {input_tokens:100,output_tokens:30};
    if (body.tools) return Response.json({usage,output:[{type:"function_call",name:"get_forecast",call_id:"fixture",arguments:"{}"}]});
    assert.equal(body.max_output_tokens,300);
    assert.deepEqual(body.text.format.schema.required,["comparisonEvidenceIds"]);
    assert.equal(body.text.format.schema.additionalProperties,false);
    return Response.json({usage,output:[{type:"message",content:[{type:"output_text",text:JSON.stringify(output)}]}]});
  });
  for (const [slot, response] of [[9,{comparisonEvidenceIds:selectionInput(0).rules}],
    [11,{comparisonEvidenceIds:["baseline_change"], probability:0.9}],
    [13,{comparisonEvidenceIds:["baseline_change","unknown"]}],
    [15,{comparisonEvidenceIds:["control_lamb"]}]]) {
    output = response;
    const row = await (await app.fetch(request(slot),env,ctx)).json();
    assert.equal(row.validation,slot === 9 ? "passed" : "fallback");
    assert.equal(row.failure,slot === 9 ? null : "output_validation_failed");
    assert.deepEqual(row.ids,slot === 9 ? response.comparisonEvidenceIds : null);
    assert.equal(row.accounting,"usage");
  }
  assert.equal(provider.mock.callCount(),8);
  const row = db.prepare("SELECT * FROM ai_monthly_budget").get();
  assert.equal(row.estimated_spend_micros - row.usage_micros,25000);
});
