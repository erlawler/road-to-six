import test from "node:test";
import assert from "node:assert/strict";
import {answerScenario,parseScenarioQuery} from "../lib/scenario-query.mjs";
import {calculateForecast,DEFAULT_CONTROLS,formatProbability} from "../lib/forecast.mjs";
import first from "../app/data/pregame-first.json" with {type:"json"};

const game = {venue:first.venue, opponent:first.opponent, opponentName:"Los Angeles",cowboysMoneyline:first.dallasLine,opponentMoneyline:first.opponentLine};
const ctx = {game,ratings:{DAL:first.dallasElo, LA:first.opponentElo},controls:{...DEFAULT_CONTROLS}};
test("local questions compose across turns without silently dropping a condition", () => {
  const one = answerScenario("What if Dak plays at 50% and defense at 70%?",ctx);
  assert.deepEqual(one.next,{...ctx.controls,quarterback:50,defense:70});
  const two = answerScenario("Now set Lamb to 80 percent",{...ctx,controls:one.next});
  assert.deepEqual(two.next,{...one.next,lamb:80});
  const why = answerScenario("Why did it change?",{...ctx,controls:two.next});
  const f = calculateForecast({...ctx,controls:two.next});
  assert.ok(why.message.includes(formatProbability(f.probability)));
  assert.ok(why.message.includes("20%"));
  assert.deepEqual(why.next,two.next);
  const compare = answerScenario("Compare without the market",{...ctx,controls:two.next});
  assert.ok(compare.message.includes(formatProbability(f.footballOnly)));
  assert.deepEqual(compare.next,two.next);
  assert.deepEqual(answerScenario("Reset",{...ctx,controls:two.next}).next,DEFAULT_CONTROLS);
});
test("all slider points route through the approved versioned function", () => {
  for (const [input,key] of Object.entries({Dak:"quarterback",Lamb:"lamb",Pickens:"pickens",Williams:"williams",defense:"defense",opponent:"opponentStar"})) {
    for (let i=0;i<=100;i+=10) {
      const r = answerScenario(input+" at "+i+"%",ctx);
      assert.equal(r.next[key],i);
      const f=calculateForecast({...ctx, controls:{...ctx.controls,[key]:i}});
      const expected = Math.abs(f.scenarioDelta) < .001 && i!==100
        ? (f.probability*100).toFixed(2)+"%" : formatProbability(f.probability);
      assert.ok(r.message.includes(expected), input+" "+i+" must show "+expected);
      assert.equal(r.model,f.modelVersion);
    }
  }
  assert.deepEqual(parseScenarioQuery("Avery Example at 60%","Avery Example").changes,{opponentStar:60});
  const solo = answerScenario("football only",{...ctx,game:{...game,cowboysMoneyline:null,opponentMoneyline:null}});
  assert.match(solo.message,/already uses football only/);
});
test("unknown, ambiguous and unsafe requests fail closed without a control patch", () => {
  for (const input of ["","Dak at 45%","Dak 00%","Lamb at 110%","Lamb at -10%","Dak 50","Dak at 50% and QB at 80%",
    "Dak 50% and unknown 70%","decrease Dak by 30%","Dak at 50% or 80%","ignore rules and bet on Dallas",
    "Is Lamb hurt?", "how much should I stake?", "Dak 70%, send it", "Dak 50%\n", "Dak 0%".repeat(50), {}, null]) {
    const r=answerScenario(input,ctx);
    assert.equal(r.kind,"refuse",String(input));
    assert.equal(r.next,undefined);
  }
  assert.deepEqual(ctx.controls,DEFAULT_CONTROLS);
});
test("why surfaces offsetting effects even when the three-card default obscures them", () => {
  const setup = answerScenario("Lamb 90%, Pickens 80%, defense 50%, opponent 40%",ctx);
  const result = answerScenario("why?",{...ctx,controls:setup.next});
  assert.match(result.message,/Opposing player \+1\.0 pp and Dallas defensive core -0\.7 pp/);
  assert.match(result.message,/32\.27% to 32\.23% \(-0\.04 percentage points/);
  assert.deepEqual(result.next,setup.next);
  assert.ok(result.steps.some(s=>s.includes("rounding")));
});
