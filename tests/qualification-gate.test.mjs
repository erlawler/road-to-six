import test from "node:test";
import assert from "node:assert/strict";

for (const when of ["2026-12-20T23:34:00Z","2026-12-21T05:30:00Z"]) {
  test(`retired comparison routes cannot spend or replay even with a stale binding at ${when}`, async t => {
    t.mock.timers.enable({apis:["Date"],now:Date.parse(when)});
    const app = (await import("../dist/server/index.js")).default;
    const fetcher = t.mock.method(globalThis,"fetch",async ()=>{throw Error("Unexpected provider call");});
    const prepare = t.mock.fn(()=>{throw Error("Unexpected database query");});
    const key = "test-only-" + "x".repeat(50);
    const env = { DB: {prepare}, RELEASE_COMPARISON_TOKEN:key, LUNA_COMPARISON_TOKEN:key,
      PAIRED_LUNA_TOKEN:key, LUNA_RELIABILITY_TOKEN:key, OPENAI_API_KEY:"fixture" };
    const ctx = { waitUntil() {}, passThroughOnException() {} };
    for (const [path, slot] of [["release-comparison","0"], ["luna-qualification","prepare"], ["luna-qualification","8"], ["luna-qualification","15"],
      ["paired-luna","16"], ["paired-luna","31"], ["luna-reliability","32"], ["luna-reliability","351"]]) {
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
}
