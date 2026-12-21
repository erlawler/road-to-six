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
import { lunaInput, lunaTrial, trialCount } from "../evals/luna-reliability.mjs";
import { selectionInput } from "../evals/selection-benchmark.mjs";
const key = "test-only-" + "x".repeat(50);
const url = "https://test.invalid/api/luna-reliability";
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
  return {db, env: { LUNA_RELIABILITY_TOKEN:key, OPENAI_API_KEY:"fixture",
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
    assert.equal(payload.reasoning,undefined);
    const usage = {input_tokens:100,output_tokens:30};
    if (payload.tools) return Response.json({status:"completed",usage,output:[{type:"function_call",name:"get_forecast",call_id:"fixture",arguments:"{}"}]});
    return Response.json({status:"completed",usage,output:[{type:"message",content:[{type:"output_text",text:JSON.stringify({
      comparisonEvidenceIds:selectionInput(0).rules,
    })}]}]});
  });
  const zero = request(33,key,{body:""});
  zero.headers.set("Content-Length","0");
  assert.ok(zero.body);
  const first = app.fetch(zero,env,ctx);
  await entered;
  const b = await app.fetch(request(33),env,ctx);
  release();
  const a = await first;
  assert.deepEqual([a.status,b.status].sort(),[200,409]);
  const body = await (a.status===200?a:b).json();
  assert.equal(body.validation,"passed");
  assert.deepEqual(body.ids,selectionInput(0).rules);
  assert.equal(body.accounting,"usage");
  assert.equal(body.reservedMicros,25000);
  assert.ok(!JSON.stringify(body).includes("fixture"));
  assert.deepEqual(await (await app.fetch(request(33),env,ctx)).json(),body);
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
  const result = await (await app.fetch(request(32),env,ctx)).json();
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
  for (const req of [request(32,"bad"), request(32,env.BUDGET_STATUS_TOKEN), request(32,key,{method:"GET"}),
    ...[0,15,16,31,352,-1,"032","check","prepare","32.0"].map(slot => request(slot)),
    request(32,key,{body:"{}"}),new Request(url+"?x=1",request(32))]) {
    assert.ok([400,404].includes((await app.fetch(req,env,ctx)).status));
  }
  const mismatch = request(32,key,{body:"not empty"});
  mismatch.headers.set("Content-Length","0");
  assert.equal((await app.fetch(mismatch,env,ctx)).status,400);
  const fromBrowser = request(32);
  fromBrowser.headers.set("Origin","https://test.invalid");
  assert.equal((await app.fetch(fromBrowser,env,ctx)).status,404);
  assert.equal((await app.fetch(request(32),{...env,LUNA_RELIABILITY_TOKEN:null},ctx)).status,404);
  assert.equal((await app.fetch(request(32),{...env,DB:null},ctx)).status,503);
  db.exec("UPDATE ai_monthly_budget SET rate_adjustment_micros=0");
  assert.equal((await app.fetch(request(32),env,ctx)).status,409);
  t.mock.timers.setTime(Date.parse("2026-12-21T11:30Z"));
  assert.equal((await app.fetch(request(32),env,ctx)).status,404);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM selection_trials_20261220").get().n,16);
  assert.equal(provider.mock.callCount(),0);
});

test("all 320 slots isolate model and effort, exclude visitor metrics and bill both steps", async t => {
  const app = (await import("../dist/server/index.js")).default;
  const {db,env} = setup(t);
  const existing = db.prepare("SELECT * FROM selection_trials_20261220 WHERE slot<32 ORDER BY slot").all();
  assert.equal(isApprovedOpenAIModel("gpt-6-luna"),false);
  const requests = [];
  let selected;
  const provider = t.mock.method(globalThis,"fetch",async (_,init)=>{
    const body = JSON.parse(init.body);
    requests.push(body);
    const usage = {input_tokens:100,output_tokens:30,output_tokens_details:{reasoning_tokens:body.reasoning ? 0 : 8}};
    if (body.tools) return Response.json({status:"completed",usage,output:[{type:"function_call",name:"get_forecast",call_id:"fixture",arguments:"{}"}]});
    return Response.json({status:"completed",usage,output:[{type:"message",content:[{type:"output_text",text:JSON.stringify(selected)}]}]});
  });
  const expected = new Map();
  let costs = 0;
  for (let i=0;i<trialCount;i++) {
    if (i>0 && i%16===0) {
      const count = provider.mock.callCount();
      assert.equal((await app.fetch(request(32+i),env,ctx)).status,429);
      assert.equal(provider.mock.callCount(),count);
      t.mock.timers.tick(300000);
    }
    const { index, caseId, model, effort, round } = lunaTrial(i);
    const scenario = lunaInput(index);
    selected = {comparisonEvidenceIds:scenario.evidence.slice(0,3).map(v=>v.id)};
    const row = await (await app.fetch(request(32+i),env,ctx)).json();
    assert.equal(row.validation,"passed");
    assert.deepEqual([row.slot,row.caseId,row.model,row.effort,row.round],[i+32,caseId,model,effort,round]);
    assert.equal(row.prompt,"forecast-selection-prompt-v1.0.0");
    assert.equal(row.contract,"forecast-selection-contract-v1.0.0");
    assert.equal(row.probability,scenario.forecast.probability);
    assert.deepEqual(row.ids,selected.comparisonEvidenceIds);
    assert.equal(row.reservedMicros,25000);
    assert.deepEqual(row.steps,Array(2).fill({status:"completed",reason:null,input:100,output:30,reasoning:effort==="none"?0:8}));
    costs += row.estimatedMicros;
    const normalized = requests.splice(0).map(({model:sent,reasoning,...body})=>{
      assert.equal(sent,model);
      assert.deepEqual(reasoning,effort==="default"?undefined:{effort:"none"});
      assert.equal(body.store,false);
      assert.equal(body.max_output_tokens,300);
      return body;
    });
    assert.equal(normalized[0].tool_choice.name,"get_forecast");
    assert.deepEqual(normalized[1].text.format.schema.required,["comparisonEvidenceIds"]);
    assert.equal(normalized[1].text.format.schema.additionalProperties,false);
    if (!expected.has(index)) expected.set(index,normalized);
    assert.deepEqual(normalized,expected.get(index));
  }
  assert.equal(provider.mock.callCount(),640);
  assert.deepEqual(db.prepare("SELECT * FROM selection_trials_20261220 WHERE slot<32 ORDER BY slot").all(),existing);
  const totals = db.prepare("SELECT * FROM ai_monthly_budget").get();
  assert.equal(totals.estimated_spend_micros,125000+costs);
  assert.equal(totals.usage_micros,100000+costs);
  assert.equal(totals.rate_adjustment_micros,25636);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM ai_run_ledger").get().n,0);
});

test("per-step usage distinguishes a token limit from malformed JSON without recording provider text", async t => {
  const app = (await import("../dist/server/index.js")).default;
  const {env} = setup(t);
  const provider = t.mock.method(globalThis,"fetch",async (_,init)=>{
    const body = JSON.parse(init.body);
    if (body.tools) return Response.json({status:"completed",usage:{input_tokens:120,output_tokens:15},
      output:[{type:"function_call",name:"get_forecast",call_id:"fixture",arguments:"{}"}]});
    return Response.json({status:"incomplete",incomplete_details:{reason:"max_output_tokens"},usage:{
      input_tokens:778,output_tokens:300,output_tokens_details:{reasoning_tokens:292}},
      output:[{type:"message",content:[{type:"output_text",text:"hidden body"}]}]});
  });
  const row = await (await app.fetch(request(33),env,ctx)).json();
  assert.equal(row.failure,"output_limit_reached");
  assert.equal(row.validation,"fallback");
  assert.equal(row.accounting,"usage");
  assert.equal(row.ids,null);
  assert.equal(row.outputTokens,315);
  assert.deepEqual(row.steps[1],{status:"incomplete",reason:"max_output_tokens",input:778,output:300,reasoning:292});
  assert.ok(!JSON.stringify(row).includes("hidden body"));
  assert.equal(provider.mock.callCount(),2);
});

test("both the stricter study ceiling and a smaller operator limit block all paid calls", async t => {
  const app = (await import("../dist/server/index.js")).default;
  const {db,env} = setup(t);
  const provider = t.mock.method(globalThis,"fetch",async ()=>{throw Error("Unexpected provider call");});
  assert.equal((await app.fetch(request(32),{...env,AI_MONTHLY_BUDGET_USD:"0.15"},ctx)).status,503);
  db.exec("UPDATE ai_monthly_budget SET estimated_spend_micros=940000");
  assert.equal((await app.fetch(request(33),{...env,AI_MONTHLY_BUDGET_USD:"9.50"},ctx)).status,503);
  assert.equal(provider.mock.callCount(),0);
  assert.equal(db.prepare("SELECT estimated_spend_micros FROM ai_monthly_budget").get().estimated_spend_micros,940000);
});
