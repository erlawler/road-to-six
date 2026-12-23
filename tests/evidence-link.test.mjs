import assert from "node:assert/strict";
import test from "node:test";
import {watchEvidenceLink} from "../lib/evidence-link.mjs";

function fixture(hash="#selection-results", type="navigate") {
  const listeners = new Map(), positions=[];
  let tick = null;
  const browser = {
    location:{ hash }, performance:{ getEntriesByType:()=>[{type}] },
    document:{getElementById:id=>({scrollIntoView:options=>positions.push({id,...options})})},
    addEventListener:(event,handler)=>listeners.set(event,handler),
    removeEventListener:(event,handler)=>{if(listeners.get(event)===handler) listeners.delete(event);},
    requestAnimationFrame:cb=>{tick=cb;return 1;},
    cancelAnimationFrame:()=>{tick=null;},
  };
  const watcher = watchEvidenceLink(browser);
  return {browser, watcher, positions, listeners, render:()=>tick?.()};
}

test("direct evidence links realign once after the first data read without an animated jump",()=>{
  for (const id of ["fantasy","what-if","forecast","game-day","fantasy-impact","reliability","selection-results","agent-results","forward-record","model"]) {
    const {watcher,positions,listeners,render}=fixture("#"+id);
    watcher.align(); watcher.align();
    assert.deepEqual(positions,[]);
    render(); watcher.align(); render();
    assert.deepEqual(positions,[{id,behavior:"instant",block:"start"}]);
    assert.equal(listeners.size,0);
  }
});

test("input, history, a new hash, and refreshes cannot pull a reader back",()=>{
  for (const event of ["pointerdown","wheel","touchstart","keydown","hashchange","pagehide"]) {
    const {watcher,listeners,positions,render}=fixture();
    watcher.align(); listeners.get(event)(); render(); watcher.align(); render();
    assert.deepEqual(positions,[]);
    assert.equal(listeners.size,0);
  }
  for (const hash of ["","#top","#unknown","#ask-scenario"]) assert.equal(fixture(hash).watcher,null);
  assert.equal(fixture("#agent-results","back_forward").watcher,null);
  const {watcher,browser,positions,render}=fixture();
  browser.location.hash="#forward-record"; watcher.align(); render();
  assert.deepEqual(positions,[]);
});
