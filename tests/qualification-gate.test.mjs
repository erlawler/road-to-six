import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { selectionInput } from "../evals/selection-benchmark.mjs";
const key = "test-only-" + "x".repeat(50);
const url = "https://test.invalid/api/release-comparison";
const request = (slot, token = key, options = {}) => new Request(url, {
  method:"POST",headers:{ Authorization:"Bearer " + token,"X-Comparison-Slot":String(slot)}, ...options,
});
const ctx = { waitUntil() {}, passThroughOnException() {} };
function setup(t) {
  t.mock.timers.enable({apis:["Date"], now:Date.parse("2026-12-20T22:00Z")});
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../drizzle/0002_ai_runtime_governance.sql",import.meta.url),"utf8"));
  t.after(()=>db.close());
  return {db, env: { RELEASE_COMPARISON_TOKEN:key, OPENAI_API_KEY:"fixture",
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

test("the qualification route is closed without its own key, fixed slot and time window", async t => {
  const app = (await import("../dist/server/index.js")).default;
  const {db,env} = setup(t);
  const fetcher = t.mock.method(globalThis,"fetch",async ()=>{throw Error("Unexpected provider call");});
  for (const req of [request(0,"bad"), request(0,env.BUDGET_STATUS_TOKEN),request(8),request(-1),request("01"),request("model"),request(1,key,{body:"{}"}),request(0,key,{method:"GET"})]) {
    assert.ok([400,404].includes((await app.fetch(req,env,ctx)).status));
  }
  const mismatch = request(0,key,{body:"not empty"});
  mismatch.headers.set("Content-Length","0");
  assert.equal((await app.fetch(mismatch,env,ctx)).status,400);
  const fromBrowser = request(0);
  fromBrowser.headers.set("Origin","https://test.invalid");
  assert.equal((await app.fetch(fromBrowser,env,ctx)).status,404);
  assert.equal((await app.fetch(request(0),{...env,RELEASE_COMPARISON_TOKEN:null},ctx)).status,404);
  assert.equal((await app.fetch(request(0),{...env,DB:null},ctx)).status,503);
  assert.equal((await app.fetch(request(0),{...env,AI_MONTHLY_BUDGET_USD:"0"},ctx)).status,503);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM selection_trials_20261220").get().n,1);
  t.mock.timers.setTime(Date.parse("2026-12-21T19:30Z"));
  assert.equal((await app.fetch(request(1),env,ctx)).status,404);
  assert.equal(fetcher.mock.callCount(),0);
});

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
    assert.equal(payload.model,"gpt-5.6-luna");
    const usage = {input_tokens:100,output_tokens:30};
    if (payload.tools) return Response.json({usage,output:[{type:"function_call",name:"get_forecast",call_id:"fixture",arguments:"{}"}]});
    const data = JSON.parse(payload.input.find(item=>item.type==="function_call_output").output);
    return Response.json({usage,output:[{type:"message",content:[{type:"output_text",text:JSON.stringify({
      ...data.forecast,sourceUpdatedAt:data.sourceUpdatedAt,comparisonEvidenceIds:selectionInput(0).rules,
    })}]}]});
  });
  const zero = request(0,key,{body:""});
  zero.headers.set("Content-Length","0");
  assert.ok(zero.body);
  const first = app.fetch(zero,env,ctx);
  await entered;
  const b = await app.fetch(request(0),env,ctx);
  release();
  const a = await first;
  assert.deepEqual([a.status,b.status].sort(),[200,409]);
  const body = await (a.status===200?a:b).json();
  assert.equal(body.validation,"passed");
  assert.deepEqual(body.ids,selectionInput(0).rules);
  assert.equal(body.accounting,"usage");
  assert.equal(body.reservedMicros,25000);
  assert.ok(!JSON.stringify(body).includes("fixture"));
  assert.deepEqual(await (await app.fetch(request(0),env,ctx)).json(),body);
  assert.equal(fetcher.mock.callCount(),2);
  const row = db.prepare("SELECT * FROM ai_monthly_budget").get();
  assert.equal(row.request_count,1);
  assert.equal(row.estimated_spend_micros,body.estimatedMicros);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM ai_run_ledger").get().n,0);
});

test("uncertain comparison usage retains the full reservation and never retries", async t => {
  const app = (await import("../dist/server/index.js")).default;
  const {env} = setup(t);
  const fetcher = t.mock.method(globalThis,"fetch", async ()=>{throw new DOMException("Timeout","TimeoutError");});
  const result = await (await app.fetch(request(1),env,ctx)).json();
  assert.equal(result.accounting,"reserve");
  assert.equal(result.estimatedMicros,55000);
  assert.equal(result.validation,"fallback");
  assert.equal(result.ids,null);
  assert.equal(fetcher.mock.callCount(),1);
});
