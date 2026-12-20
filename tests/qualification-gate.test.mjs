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
