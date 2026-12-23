import { matchesShowcase } from "../lib/showcase-read.mjs";
import { footballContentHash } from "../lib/football-sources.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { calls, checkTrace } from "../evals/agent-journey.mjs";
import traces from "../evals/live/2026-12-20-agent.json" with { type:"json" };
import snapshot from "../app/data/nfl-snapshot.json" with {type:"json"};

test("two live guided traces cover all five public tools and both usage arguments", () => {
  assert.equal(traces.length, 2);
  assert.deepEqual(checkTrace(traces[0],"before"), { responses:6, residualGames:0 });
  assert.deepEqual(checkTrace(traces[1],"after"), { responses:6, residualGames:5 });
});

test("the scorer catches wrong tools, mismatched dates, numbers, data source and unsupported reuse", () => {
  for (const [i,alter] of [
    [0,r=>{ r.calls[0].name="refresh_football"; }],
    [0,r=>{ r.calls[4].args.team="DAL"; }],
    [0,r=>{ r.calls[2].err=true; }],
    [0,r=>{ r.verifiedAt=r.kickoffAt; }],
    [0,r=>{ r.weather.periodEnd=r.kickoffAt; }],
    [0,r=>{ r.usageSource="https://invalid.example"; }],
    [0,r=>{ r.leaders[0].totalPpr++; }],
    [0,r=>{ r.teamChecks[0].weeks[2]=14; }],
    [1,r=>{ r.leaders=traces[0].leaders; }],
    [1,r=>{ r.teamChecks[1].players=0; }],
    [1,r=>{ r.weather.venue="Old venue"; }],
    [1,r=>{ r.calls[1].gameObject="next game"; }],
  ]) {
    const sample = structuredClone(traces[i]);
    alter(sample);
    assert.throws(()=>checkTrace(sample, i===0?"before":"after"));
  }
});

// Exercise the actual JSON-RPC boundary of the built Worker. The only DB read
// allowed to succeed is a fixture snapshot. In particular, the weather cache
// is intentionally down, so a forecast must be withheld even on a healthy day.
const game = snapshot.schedule.find(g=>g.status==="scheduled");
const kickoff = Date.parse(game.kickoffAt);
const ready = Date.parse(snapshot.season.verifiedAt)+60000;
const closed = ["unavailable","unavailable","unavailable","unavailable","unavailable"];
const matrix = [
  ["one millisecond before kickoff",kickoff-1,["current","verified","available","available","available","unavailable"]],
  ["kickoff without a final",kickoff,["degraded",...closed]],
  ["bye",ready,["current","bye",...closed.slice(1)]],
  ["failed refresh",ready,["degraded",...closed]],
  ["stale source",ready+8*86400000,["degraded",...closed]],
  ["empty store",ready,["degraded",...closed]],
  ["missing opponent",ready,["degraded","verified","unavailable","available","unavailable","unavailable"]],
  ["unavailable store",ready,["unavailable",...closed]],
];
const ctx = { waitUntil() {}, passThroughOnException() {} };
for (const [scenario,now,statuses] of matrix) {
  test("six Worker calls · "+scenario,async t=>{
    t.mock.timers.enable({apis:["Date"],now});
    const app = (await import("../dist/server/index.js")).default;
    const source = structuredClone(snapshot);
    if (scenario==="bye") source.season.byeWeeks.push(game.week);
    if (scenario==="missing opponent") delete source.usage.teams[game.opponent];
    const row = {payload:JSON.stringify(source),content_hash:await footballContentHash(source),data_version:source.dataVersion,
      last_success_at:source.season.verifiedAt,last_attempt_at:source.season.verifiedAt,
      last_error:scenario==="failed refresh"?"football_refresh_failed":null};
    const env = { DB:{ prepare(sql) {
      if (!sql.includes("FROM football_state") || scenario==="unavailable store") throw Error("Storage unavailable");
      return { first:async()=>scenario==="empty store"?null:row };
    } } };
    const fetcher = t.mock.method(globalThis,"fetch",async()=>{throw Error("No network permitted");});
    for (const [i,[name,args]] of calls.entries()) {
      const req = new Request("https://site.example/mcp", {method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({jsonrpc:"2.0",id:i+1,method:"tools/call",params:{name,arguments:args}})});
      const response = await app.fetch(req,env,ctx);
      assert.equal(response.status,200);
      const {result,id} = await response.json();
      const data = result.structuredContent;
      assert.equal(id,i+1);
      assert.deepEqual(data,JSON.parse(result.content[0].text));
      assert.equal(data.status,statuses[i],name);
      if (i===0) {
        assert.equal(data.runtime,null);
        assert.equal(data.metrics.uptime,null);
        assert.equal(data.metrics.modelAccuracy,null);
      } else if (statuses[1]!=="verified") {
        const match = i===1 ? data : data.matchup;
        assert.equal(match.status,statuses[1]);
        assert.equal(match.game,null);
        assert.ok(match.reason);
        if(scenario==="kickoff without a final") assert.match(match.reason,/final score/);
        for (const k of ["leaders","team","teams","forecast","venue"]) assert.ok(!(k in data));
      } else if (i===1) {
        assert.equal(data.game.id,game.id);
        assert.equal(data.verifiedAt,source.season.verifiedAt);
      } else if (i===2) {
        if (scenario==="missing opponent") {
          assert.deepEqual(data.teams,[]);
          assert.deepEqual(data.leaders,[]);
          assert.equal(data.matchup,null);
          assert.deepEqual(data.projection.teams,[]);
        } else {
          assert.deepEqual(data.teams.map(x=>x.team),["DAL",game.opponent]);
          assert.deepEqual(data.leaders.map(l=>[l.name,l.totalPpr]),[["George Pickens",57],["Trey McBride",61]]);
          assert.equal(data.projection.status,"available");
          assert.deepEqual(data.projection.teams.map(side => side.leaders[0].points), [16.6, 16.9]);
          assert.match(data.notice,/historical|actual recent/i);
        }
      } else if (i===5) {
        assert.equal(data.forecast.period,null);
        assert.equal(data.alerts.activeCount,null);
      } else if(statuses[i]==="available") {
        assert.equal(data.team.team,args.team==="DAL"?"DAL":game.opponent);
        assert.equal(data.team.games.length,3);
        assert.equal(data.source.url,source.manifest.inputs.weeklyStats.url);
        assert.equal(data.source.reviewedAt,source.manifest.reviewedAt);
      } else assert.equal(data.team,null);
    }
    if (statuses[1]!=="verified") {
      const dashboard = await (await app.fetch(new Request("https://site.example/api/showcase"),env,ctx)).json();
      assert.ok(matchesShowcase(dashboard,source), scenario);
      assert.equal(dashboard.matchup.game,null);
      assert.equal(dashboard.usage.matchup,null);
      assert.equal(dashboard.usage.projection.status,"unavailable");
      assert.deepEqual(dashboard.usage.projection.teams,[]);
      assert.equal(dashboard.weather.matchup,null);
    }
    assert.equal(fetcher.mock.callCount(),0);
  });
}
