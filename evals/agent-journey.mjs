import assert from "node:assert/strict";
import pregame from "../app/data/pregame-first.json" with {type:"json"};

// Each trace exercised the entire public read surface. Calls within a phase
// may run together. A usage read for one side cannot stand in for the other.
export const calls = [
  ["get_source_health", {}], ["get_current_matchup", {}], ["compare_players", {}],
  ["get_player_usage", { team:"DAL" }], ["get_player_usage", {team:"opponent"}], ["get_game_day_context", {}],
];

export function checkTrace(trace, phase) {
  const before = phase === "before";
  assert.ok(before || phase === "after");
  assert.deepEqual([trace.snapshot, trace.verifiedAt, trace.game, trace.kickoffAt],
    [pregame.dataVersion, pregame.sourceChecked, pregame.gameId, pregame.kickoffAt]);
  assert.equal(trace.sitesVersion, before ? 33 : 36);
  const kickoff = Date.parse(trace.kickoffAt), observed = Date.parse(trace.observedAt);
  assert.ok(Date.parse(trace.verifiedAt) <= observed && (before ? observed < kickoff : observed >= kickoff));
  assert.equal(trace.coverage, "passed");
  assert.equal(trace.attempts, trace.validated + trace.fallbacks);
  assert.deepEqual(trace.record, {wins:5,losses:8,ties:0});
  assert.equal(trace.calls.length, calls.length);
  const status = before ? ["current","verified","available","available","available","current"]
    : ["degraded","unavailable","unavailable","unavailable","unavailable","unavailable"];
  assert.deepEqual([trace.health,trace.matchStatus,trace.usage,...trace.teamChecks.map(t=>t.status),trace.weather.status],status);
  for (const [i,[name,args]] of calls.entries()) {
    const call = trace.calls[i];
    assert.deepEqual([call.name,call.args,call.err,call.status], [name,args,false,status[i]]);
    const at = Date.parse(call.at.replace(" UTC","Z").replace(" ","T"));
    assert.ok(Number.isSafeInteger(call.ms) && call.ms > 0 && at >= Date.parse(trace.verifiedAt));
    assert.ok(before ? at + call.ms < kickoff : at >= kickoff);
    assert.ok(Math.abs(at-observed)<60_000);
  }
  const weather = trace.weather;
  if (before) {
    assert.equal(trace.calls[1].gameObject,trace.game);
    assert.equal(trace.lookback,3);
    assert.equal(trace.usageSource,"https://github.com/nflverse/nflverse-data/releases/download/stats_player/stats_player_week_2026.csv");
    assert.deepEqual(trace.teamChecks.map(t=>[t.team,t.weeks,t.players,t.match]),
      [["DAL",[11,12,13],14,true],["LA",[12,13,14],15,true]]);
    assert.deepEqual(trace.leaders.map(t=>[t.team,t.name,t.totalPpr]),trace.teamChecks.map(t=>[t.team,t.leader,t.maxPpr]));
    assert.deepEqual(trace.leaders.map(t=>[t.name,t.totalPpr]),[["CeeDee Lamb",71.5],["Blake Corum",53.6]]);
    assert.deepEqual([weather.game,weather.venue,weather.roof,weather.forecast,weather.alerts],
      [trace.game,"SoFi Stadium","fixed canopy","current","current"]);
    assert.ok(Date.parse(weather.periodStart)<=kickoff && kickoff<Date.parse(weather.periodEnd));
  } else {
    for (const {status:availability,...rest} of trace.teamChecks) {
      assert.equal(availability,"unavailable");
      assert.ok(Object.values(rest).every(value=>value === null));
    }
    assert.ok(!trace.leaders?.length && trace.lookback === undefined);
    assert.ok(Object.entries(weather).every(([key,v])=>key==="status" || v===null));
    assert.ok(trace.calls.every(c=>!c.gameObject || c.gameObject===pregame.gameId));
  }
  // Keep historical metadata exposure visible even when all status checks pass.
  const staleObjects = trace.calls.filter(c=>c.status==="unavailable" && c.gameObject!==null);
  return { responses:trace.calls.length, residualGames:staleObjects.length };
}
