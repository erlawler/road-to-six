// Late health and weather reads can shift sections below them. Correct only
// the first direct visit. A visitor who has interacted owns the scroll position.
const sections = new Set(["fantasy","what-if","forecast","selection-results","agent-results","forward-record","model",
  "runtime-evidence","case-study","trust","game-day","fantasy-impact","reliability"]);
export function watchEvidenceLink(browser) {
  const id = browser.location.hash.slice(1);
  if (!sections.has(id) || browser.performance.getEntriesByType("navigation")[0]?.type === "back_forward") return null;
  const events = ["pointerdown", "wheel", "touchstart", "keydown", "hashchange", "pagehide"];
  let pending = true, frame = null;
  function cancel() {
    if (!pending) return;
    pending = false;
    if (frame !== null) browser.cancelAnimationFrame(frame);
    for (const event of events) browser.removeEventListener(event, cancel, true);
  }
  for (const event of events) browser.addEventListener(event, cancel, {capture:true,passive:true});
  function align() {
    if (!pending || frame !== null) return;
    frame = browser.requestAnimationFrame(()=>{
      if (!pending) return;
      if (browser.location.hash === "#"+id) {
        browser.document.getElementById(id)?.scrollIntoView({behavior:"instant",block:"start"});
      }
      cancel();
    });
  }
  return { cancel, align };
}
