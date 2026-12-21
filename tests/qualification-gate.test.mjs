import test from "node:test";
import assert from "node:assert/strict";

test("retired comparison routes cannot spend or replay even with a stale binding", async t => {
  t.mock.timers.enable({apis:["Date"],now:Date.parse("2026-12-20T23:34:00Z")});
  const app = (await import("../dist/server/index.js")).default;
  const fetcher = t.mock.method(globalThis,"fetch",async ()=>{throw Error("Unexpected provider call");});
  const prepare = t.mock.fn(()=>{throw Error("Unexpected database query");});
  const key = "test-only-" + "x".repeat(50);
  const env = { DB: {prepare}, RELEASE_COMPARISON_TOKEN:key, LUNA_COMPARISON_TOKEN:key, OPENAI_API_KEY:"fixture" };
  const ctx = { waitUntil() {}, passThroughOnException() {} };
  for (const [path, slot] of [["release-comparison","0"], ["luna-qualification","prepare"], ["luna-qualification","8"], ["luna-qualification","15"]]) {
    for (const method of ["GET","POST"]) {
      const req = new Request("https://test.invalid/api/" + path, {
        method, headers:{ Authorization:"Bearer " + key, "X-Comparison-Slot":slot },
      });
      assert.equal((await app.fetch(req,env,ctx)).status,404);
    }
  }
  assert.equal(prepare.mock.callCount(),0);
  assert.equal(fetcher.mock.callCount(),0);
});

import originalTrials from "../evals/live/2026-12-20-selection.json" with {type:"json"};
import nextTrials from "../evals/live/2026-12-20-luna.json" with {type:"json"};
import { isApprovedOpenAIModel } from "../lib/ai-contract.mjs";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { selectionInput } from "../evals/selection-benchmark.mjs";
const key = "test-only-" + "x".repeat(50);
const url = "https://test.invalid/api/paired-luna";
const request = (slot, token = key, options = {}) => new Request(url, {
  method:"POST",headers:{ Authorization:"Bearer " + token,"X-Comparison-Slot":String(slot)}, ...options,
});
const ctx = { waitUntil() {}, passThroughOnException() {} };
function setup(t) {
  t.mock.timers.enable({apis:["Date"], now:Date.parse("2026-12-21T05:00Z")});
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../drizzle/0002_ai_runtime_governance.sql",import.meta.url),"utf8"));
  db.exec(readFileSync(new URL("../drizzle/0000_ai_monthly_budget.sql",import.meta.url),"utf8"));
  db.exec("CREATE TABLE selection_trials_20261220 (slot INTEGER PRIMARY KEY, receipt TEXT)");
  for (const r of [...originalTrials, ...nextTrials]) db.prepare("INSERT INTO selection_trials_20261220 VALUES (?,?)").run(r.slot,JSON.stringify(r));
  db.exec("INSERT INTO ai_monthly_budget (month, estimated_spend_micros,request_count,updated_at) VALUES ('2026-12',125000,25,'test')");
  db.exec(readFileSync(new URL("../drizzle/0006_ai_cost_basis.sql",import.meta.url),"utf8"));
  db.exec("UPDATE ai_monthly_budget SET rate_adjustment_micros=25636, usage_micros=100000");
  t.after(()=>db.close());
  return {db, env: { PAIRED_LUNA_TOKEN:key, OPENAI_API_KEY:"fixture",
    BUDGET_STATUS_TOKEN: "other-key-" + "y".repeat(50), DB: { prepare(sql) {
      const stmt = db.prepare(sql);
      let bound = [];
      return {
        bind(...args) { bound = args; return this; },
        async first() { return stmt.get(...bound); },
        async run() { return { success:true,meta:stmt.run(...bound) }; },
      };
    } } }};
}

test("one slot returns a sanitized receipt and a duplicate cannot spend again", async t => {
  const app = (await import("../dist/server/index.js")).default;
  const {db,env} = setup(t);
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
    return Response.json({usage,output:[{type:"message",content:[{type:"output_text",text:JSON.stringify({
      comparisonEvidenceIds:selectionInput(0).rules,
    })}]}]});
  });
  const zero = request(17,key,{body:""});
  zero.headers.set("Content-Length","0");
  assert.ok(zero.body);
  const first = app.fetch(zero,env,ctx);
  await entered;
  const b = await app.fetch(request(17),env,ctx);
  release();
  const a = await first;
  assert.deepEqual([a.status,b.status].sort(),[200,409]);
  const body = await (a.status===200?a:b).json();
  assert.equal(body.validation,"passed");
  assert.deepEqual(body.ids,selectionInput(0).rules);
  assert.equal(body.accounting,"usage");
  assert.equal(body.reservedMicros,25000);
  assert.ok(!JSON.stringify(body).includes("fixture"));
  assert.deepEqual(await (await app.fetch(request(17),env,ctx)).json(),body);
  assert.equal(fetcher.mock.callCount(),2);
  const row = db.prepare("SELECT * FROM ai_monthly_budget").get();
  assert.equal(row.request_count,26);
  assert.equal(row.estimated_spend_micros,125000+body.estimatedMicros);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM ai_run_ledger").get().n,0);
});

test("uncertain comparison usage retains the full reservation and never retries", async t => {
  const app = (await import("../dist/server/index.js")).default;
  const {env} = setup(t);
  const fetcher = t.mock.method(globalThis,"fetch", async ()=>{throw new DOMException("Timeout","TimeoutError");});
  const result = await (await app.fetch(request(16),env,ctx)).json();
  assert.equal(result.accounting,"reserve");
  assert.equal(result.estimatedMicros,25000);
  assert.equal(result.validation,"fallback");
  assert.equal(result.ids,null);
  assert.equal(fetcher.mock.callCount(),1);
});

test("qualification requires an empty, non-browser POST, a new token, bounded slots and time", async t => {
  const app = (await import("../dist/server/index.js")).default;
  const {db,env} = setup(t);
  const provider = t.mock.method(globalThis,"fetch",async ()=>{throw Error("Unexpected provider call");});
  for (const req of [request(16,"bad"), request(16,env.BUDGET_STATUS_TOKEN), request(16,key,{method:"GET"}),
    ...[0,15,32,-1,"016","check","prepare","17.0"].map(slot => request(slot)),
    request(16,key,{body:"{}"}),new Request(url+"?x=1",request(16))]) {
    assert.ok([400,404].includes((await app.fetch(req,env,ctx)).status));
  }
  const mismatch = request(16,key,{body:"not empty"});
  mismatch.headers.set("Content-Length","0");
  assert.equal((await app.fetch(mismatch,env,ctx)).status,400);
  const fromBrowser = request(16);
  fromBrowser.headers.set("Origin","https://test.invalid");
  assert.equal((await app.fetch(fromBrowser,env,ctx)).status,404);
  assert.equal((await app.fetch(request(16),{...env,PAIRED_LUNA_TOKEN:null},ctx)).status,404);
  assert.equal((await app.fetch(request(16),{...env,DB:null},ctx)).status,503);
  db.exec("UPDATE ai_monthly_budget SET rate_adjustment_micros=0");
  assert.equal((await app.fetch(request(16),env,ctx)).status,409);
  t.mock.timers.setTime(Date.parse("2026-12-21T07:00Z"));
  assert.equal((await app.fetch(request(16),env,ctx)).status,404);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM selection_trials_20261220").get().n,16);
  assert.equal(provider.mock.callCount(),0);
});

test("both selectors use identical tools, evidence, token limits and ID-only prompts across two balanced blocks", async t => {
  const app = (await import("../dist/server/index.js")).default;
  const {db,env} = setup(t);
  const prior = db.prepare("SELECT * FROM selection_trials_20261220 WHERE slot<16 ORDER BY slot").all();
  assert.equal(isApprovedOpenAIModel("gpt-6-luna"),false);
  let index;
  const requests = [];
  const provider = t.mock.method(globalThis,"fetch",async (_,init)=>{
    const body = JSON.parse(init.body);
    requests.push(body);
    const usage = {input_tokens:100,output_tokens:30};
    if (body.tools) return Response.json({usage,output:[{type:"function_call",name:"get_forecast",call_id:"fixture",arguments:"{}"}]});
    const selection = {comparisonEvidenceIds:selectionInput(index).rules};
    return Response.json({usage,output:[{type:"message",content:[{type:"output_text",text:JSON.stringify(selection)}]}]});
  });
  const expected = new Map();
  let slot = 16;
  let costs = 0;
  const models = ["gpt-5.6-luna","gpt-6-luna"];
  for (const [i,first] of [[0,0],[1,1],[2,0],[3,1],[3,0],[2,1],[1,0],[0,1]]) {
    index = i;
    const scenario = selectionInput(i);
    for (const model of [models[first],models[1-first]]) {
      const row = await (await app.fetch(request(slot++),env,ctx)).json();
      assert.equal(row.validation,"passed");
      assert.equal(row.model,model);
      assert.equal(row.prompt,"forecast-selection-prompt-v1.0.0");
      assert.equal(row.contract,"forecast-selection-contract-v1.0.0");
      assert.equal(row.probability,scenario.forecast.probability);
      assert.deepEqual(row.ids,scenario.rules);
      assert.equal(row.reservedMicros,25000);
      costs += row.estimatedMicros;
      const normalized = requests.splice(0).map(({model:sent,...body})=>{
        assert.equal(sent,model);
        assert.equal(body.store,false);
        assert.equal(body.max_output_tokens,300);
        return body;
      });
      assert.equal(normalized[0].tool_choice.name,"get_forecast");
      assert.deepEqual(normalized[1].text.format.schema.required,["comparisonEvidenceIds"]);
      assert.equal(normalized[1].text.format.schema.additionalProperties,false);
      if (!expected.has(i)) expected.set(i,normalized);
      assert.deepEqual(normalized,expected.get(i));
    }
  }
  assert.equal(provider.mock.callCount(),32);
  assert.deepEqual(db.prepare("SELECT * FROM selection_trials_20261220 WHERE slot<16 ORDER BY slot").all(),prior);
  const totals = db.prepare("SELECT * FROM ai_monthly_budget").get();
  assert.equal(totals.estimated_spend_micros,125000+costs);
  assert.equal(totals.usage_micros,100000+costs);
  assert.equal(totals.rate_adjustment_micros,25636);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM ai_run_ledger").get().n,0);
});

test("both selectors reject invented IDs, extra text, missing baseline and duplicates", async t => {
  const app = (await import("../dist/server/index.js")).default;
  const {env} = setup(t);
  let output;
  const provider = t.mock.method(globalThis,"fetch",async (_,init)=>{
    const usage = {input_tokens:100,output_tokens:30};
    if (JSON.parse(init.body).tools) return Response.json({usage,output:[{type:"function_call",name:"get_forecast",call_id:"fixture",arguments:"{}"}]});
    return Response.json({usage,output:[{type:"message",content:[{type:"output_text",text:JSON.stringify(output)}]}]});
  });
  let slot = 16;
  for (output of [{comparisonEvidenceIds:["baseline_change","fake"]},{comparisonEvidenceIds:["baseline_change"],text:"extra"},
    {comparisonEvidenceIds:["control_lamb"]},{comparisonEvidenceIds:["baseline_change","baseline_change"]}]) {
    for (let n = 0; n < 2; n++) {
      const row = await (await app.fetch(request(slot++),env,ctx)).json();
      assert.equal(row.failure,"output_validation_failed");
      assert.equal(row.ids,null);
      assert.equal(row.accounting,"usage");
    }
  }
  assert.equal(provider.mock.callCount(),16);
});

test("a full budget or exhausted rate window stops the experiment before any request", async t => {
  const app = (await import("../dist/server/index.js")).default;
  const {db,env} = setup(t);
  const provider = t.mock.method(globalThis,"fetch",async ()=>{throw Error("Unexpected provider call");});
  db.exec("UPDATE ai_monthly_budget SET estimated_spend_micros=9450000");
  assert.equal((await app.fetch(request(16),env,ctx)).status,503);
  db.exec("UPDATE ai_rate_limit_window SET request_count=20");
  assert.equal((await app.fetch(request(17),env,ctx)).status,429);
  assert.equal(provider.mock.callCount(),0);
});
