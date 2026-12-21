import { strict as assert } from "node:assert";
import test from "node:test";
import { DEFAULT_CONTROLS, calculateForecast } from "../lib/forecast.mjs";
import { lunaCases, lunaInput, lunaTrial, scoreLuna, trialCount } from "../evals/luna-reliability.mjs";
import { selectionInput } from "../evals/selection-benchmark.mjs";

test("twenty scenarios preserve the original four, usable evidence, and a fixed independent scoring key", () => {
  assert.equal(lunaCases.length,20);
  assert.equal(lunaCases.filter(c=>c.removeMarket).length,10);
  const inputs = new Set();
  for (const [i,c] of lunaCases.entries()) {
    const {game,controls,forecast,ratings,evidence} = lunaInput(i);
    if (i<4) assert.deepEqual(lunaInput(i),selectionInput(i));
    assert.equal(forecast.marketImplied === null,!!c.removeMarket);
    assert.ok(Object.values(controls).every(x => x>=0 && x<=100 && x%10===0));
    inputs.add(JSON.stringify([controls,game]));
    assert.ok(evidence.length>3);
    const effects = Object.keys(c.values).map(k=>{
      const isolated = calculateForecast({game,ratings,controls:{...DEFAULT_CONTROLS,[k]:controls[k]}});
      return ["control_"+k,Math.abs(isolated.scenarioDelta)];
    }).sort((a,b)=>b[1]-a[1]);
    const expected = effects.slice(0,2).map(r=>r[0]);
    if (expected.length===1) expected.push(c.removeMarket?"football_only":"market_weight");
    if (effects.length>2) assert.ok(effects[1][1]-effects[2][1]>1e-10);
    assert.deepEqual([...c.targets].sort(),expected.sort(),c.id);
    assert.deepEqual(scoreLuna(i,["baseline_change",...c.targets]),{valid:true,matches:2,possible:2});
    for (const bad of [null,c.targets,["baseline_change",c.targets[0],"fake"]]) {
      assert.equal(scoreLuna(i,bad).matches,0);
    }
  }
  assert.equal(inputs.size,20);
});

test("each model and request setting is balanced by round, position and preceding setting", () => {
  assert.equal(trialCount,320);
  for (const n of [-1,0.1,trialCount,"0",NaN]) assert.throws(()=>lunaTrial(n));
  const plan = Array.from({length:trialCount},(_,n)=>lunaTrial(n));
  const key = t=>t.model+"/"+t.effort;
  for (const [i,c] of lunaCases.entries()) {
    const set = plan.filter(t=>t.index===i);
    assert.equal(set.length,16);
    assert.ok(set.every(t=>t.caseId===c.id));
    const transitions = new Set();
    for (let n=0;n<4;n++) {
      const block = set.slice(n*4,n*4+4);
      assert.ok(block.every(t=>t.round===n+1));
      assert.equal(new Set(block.map(key)).size,4);
      assert.equal(new Set(set.filter((_,k)=>k%4===n).map(key)).size,4);
      for (let j=1;j<4;j++) transitions.add(key(block[j-1])+":"+key(block[j]));
    }
    assert.equal(transitions.size,12);
  }
});
