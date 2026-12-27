import { footballContentHash } from "../lib/football-sources.mjs";
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

const templateRoot = new URL("../", import.meta.url);
const snapshot = JSON.parse(await readFile(new URL("../app/data/nfl-snapshot.json", import.meta.url), "utf8"));
test.beforeEach((t) => t.mock.timers.enable({ apis: ["Date"], now: Date.parse(snapshot.manifest.reviewedAt ?? snapshot.manifest.inputs.roster.retrievedBetween.end) + 60_000 }));
const upcomingGame = snapshot.schedule.find((game) => game.status === "scheduled" && game.kickoffAt);

function customProperties(css) {
  return new Map(
    [...css.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/gi)]
      .map(([, name, value]) => [name, value.trim()]),
  );
}

async function serveBuiltAsset(request) {
  const pathname = new URL(request.url).pathname;
  const assetUrl = new URL(`../dist/client${pathname}`, import.meta.url);
  const contentType = pathname.endsWith(".xml")
    ? "application/xml; charset=utf-8"
    : pathname.endsWith(".txt")
      ? "text/plain; charset=utf-8"
      : "application/octet-stream";

  try {
    return new Response(await readFile(assetUrl), {
      status: 200,
      headers: { "content-type": contentType },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}

async function render(pathname = "/", saved = null) {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request(new URL(pathname, "http://localhost/"), {
      headers: { accept: "text/html" },
    }),
    {
      DB: saved ? { prepare: () => ({ first: async () => ({
        payload: JSON.stringify(saved), content_hash: await footballContentHash(saved), data_version: saved.dataVersion,
        last_success_at: saved.season.verifiedAt, last_attempt_at: saved.season.verifiedAt, last_error: null,
      }) }) } : undefined,
      ASSETS: {
        fetch: serveBuiltAsset,
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

function relativeLuminance(hex) {
  const channels = hex.match(/[0-9a-f]{2}/gi).map((channel) => Number.parseInt(channel, 16) / 255);
  const [red, green, blue] = channels.map((channel) => (
    channel <= 0.03928
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4
  ));
  return (0.2126 * red) + (0.7152 * green) + (0.0722 * blue);
}

function contrastRatio(first, second) {
  const firstLuminance = relativeLuminance(first);
  const secondLuminance = relativeLuminance(second);
  return (Math.max(firstLuminance, secondLuminance) + 0.05)
    / (Math.min(firstLuminance, secondLuminance) + 0.05);
}

test("the review panel ships via the global stylesheet and pale hover text stays in the dark header", async () => {
  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /@import "\.\/decision-review\.css";/);
  assert.match(css, /\.site-header nav a:hover/);
  assert.doesNotMatch(css, /^nav a:hover/m);
});

test("light and dark focus colors meet WCAG contrast thresholds", async () => {
  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  const properties = customProperties(css);
  const lightFocus = properties.get("blue-on-light");
  const darkFocus = properties.get("blue-300");

  assert.match(lightFocus ?? "", /^#[0-9a-f]{6}$/i);
  assert.match(darkFocus ?? "", /^#[0-9a-f]{6}$/i);
  assert.match(css, /:focus-visible\s*\{[^}]*outline:\s*3px solid var\(--blue-on-light\)/s);
  assert.match(css, /\.site-header,[^}]+:focus-visible\s*\{[^}]*outline-color:\s*var\(--blue-300\)/s);
  assert.ok(contrastRatio(lightFocus, "ffffff") >= 4.5);
  assert.ok(contrastRatio(lightFocus, "e8edf2") >= 4.5);
  assert.ok(contrastRatio(lightFocus, "f4f6f8") >= 4.5);
  assert.ok(contrastRatio(darkFocus, "020813") >= 3);
  assert.ok(contrastRatio(darkFocus, "061a35") >= 3);
});

test("small section labels meet WCAG normal-text contrast thresholds", async () => {
  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  const properties = customProperties(css);
  const lightLabel = properties.get("blue-on-light");
  const darkLabel = properties.get("blue-300");

  assert.match(css, /\.section-number\s*\{[^}]*color:\s*var\(--blue-on-light\)/s);
  assert.match(css, /\.section-heading\.inverse \.section-number\s*\{[^}]*color:\s*var\(--blue-300\)/s);
  assert.ok(contrastRatio(lightLabel, "ffffff") >= 4.5);
  assert.ok(contrastRatio(lightLabel, "e8edf2") >= 4.5);
  assert.ok(contrastRatio(lightLabel, "f4f6f8") >= 4.5);
  assert.ok(contrastRatio(darkLabel, "061a35") >= 4.5);
});

test("stylesheet custom-property references resolve", async () => {
  const [css, page] = await Promise.all([
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../app/football-lab.tsx", import.meta.url), "utf8"),
  ]);
  const definitions = new Set(customProperties(css).keys());
  const externallyAssigned = new Set(["probability"]);
  const references = [...css.matchAll(/var\(\s*--([a-z0-9-]+)/gi)]
    .map(([, name]) => name);
  const unresolved = [...new Set(references)]
    .filter((name) => !definitions.has(name) && !externallyAssigned.has(name));

  assert.match(page, /"--probability":/);
  assert.deepEqual(unresolved, []);
});

test("expired first render shows the archived replay without flashing a current forecast", async (t) => {
  t.mock.timers.setTime(Date.parse("2026-12-14T17:00:00Z"));
  const html = await (await render()).text();
  assert.match(html, /Forecast paused for verification/);
  assert.doesNotMatch(html, /Selected game forecast summary|id="game-select"|Next scheduled:/);
  assert.equal((html.match(/id="replay"/g) ?? []).length, 1);
  assert.match(html, /30\.0%/);
  assert.match(html, /80% market · 20% football/);
  assert.match(html, /id="synthetic-research"/);
  assert.match(html, /38\.5%/);
  assert.match(html, /LA Chargers/);
  assert.match(html, /Green Bay/);
  assert.doesNotMatch(html, /2024_01_BAL_KC/);
});

test("kickoff removes the started game and permits only a clearly labeled future preview", async (t) => {
  t.mock.timers.setTime(Date.parse(upcomingGame.kickoffAt) + 30_000);
  const html = (await (await render("/", snapshot)).text()).replaceAll("<!-- -->", "");
  const select = html.match(/<select[^>]*id="game-select"[\s\S]*?<\/select>/)?.[0] ?? "";
  assert.match(html, /What-if preview only/);
  assert.match(html, /class="forecast-basis"><strong>Football only<\/strong><span>No market estimate is used\./);
  assert.match(html, /class="hero-mix">Football only</);
  assert.match(html, /Results awaiting verification/);
  assert.match(html, /Market data excluded from preview/);
  assert.doesNotMatch(html, /Refresh odds|Prioritize facts with AI|Run the forecast/);
  assert.ok(!select.includes(upcomingGame.id));
  assert.ok(select.includes(snapshot.schedule.find((g) => g.week === upcomingGame.week + 1).id));
  assert.ok(!select.includes(snapshot.schedule.at(-1).id));
});

test("server renders the Road to Six market lab", async () => {
  const response = await render("/", snapshot);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>Road to Six \| Technical PM and Frontier AI Showcase<\/title>/i);
  assert.match(html, /What shifts Dallas/);
  assert.match(html, /Historical replay/);
  assert.match(html, /Reveal result/);
  assert.equal((html.match(/id="replay"/g) ?? []).length, 1);
  assert.match(html, /Interactive forecast/);
  for (const id of ["forecast", "fantasy", "what-if", "game-day", "fantasy-impact", "reliability", "runtime-evidence"]) assert.match(html, new RegExp(`id="${id}"`));
  assert.match(html, /Player Decision Lab/);
  assert.match(html, /Who leads this week’s PPR projections/);
  assert.match(html, /RT6-PPR-1/);
  assert.match(html, /16\.6<\/strong><span>projected PPR points/);
  assert.match(html, /16\.9<\/strong><span>projected PPR points/);
  assert.match(html, /Recorded leaders have the highest total PPR/);
  assert.match(html, /2025 retrospective/);
  assert.match(html.replaceAll("<!-- -->", ""), /138 of 448 team games/);
  assert.match(html, /Usage what-if lab/);
  assert.match(html, /Change an assumption\. Inspect the arithmetic\./);
  assert.ok(html.includes("Reset usage scenario"));
  assert.ok(html.includes("Recorded workload"));
  assert.ok(html.includes("Math reconciled"));
  assert.ok(html.includes("Local calculation. No AI output used."));
  assert.ok(!html.includes("Waiting for complete player usage"));
  assert.match(html, /National Weather Service forecasts and alerts/);
  assert.match(html, /no invented fantasy-point adjustment/);
  assert.match(html, /AI Reliability Dashboard/);
  assert.match(html, /saved production snapshot and its latest refresh outcome/);
  assert.match(html, /Separate test evidence:/);
  assert.match(html, /Cowboys Fantasy Impact/);
  assert.match(html, /Runtime evidence/);
  assert.doesNotMatch(html, /Last editorial check|Current impact assessment unavailable/);
  assert.doesNotMatch(html, /Synthetic demonstration, not current FantasyPros projections|Fictional player/);
  assert.match(html, /Simulated test/);
  assert.match(html, /Unmeasured/);
  assert.match(html, /Model audit/);
  assert.match(html, /Market Context Lab/);
  assert.match(html, /Measure the forecast against the market/);
  assert.match(html, /Dak Prescott/);
  assert.match(html, /Weekly matchup\. Current-season stats\./);
  assert.match(html, /George Pickens participation/);
  assert.match(html, /Javonte Williams participation/);
  assert.match(html, /New York Giants/);
  assert.match(html, /Tampa Bay Buccaneers/);
  assert.match(html, /Start from the season as played/);
  assert.match(html, /Actual finals, never changed by scenario controls/);
  assert.match(html, /Last official result and schedule verification/);
  assert.match(html, /TBD: kickoff not confirmed/);
  const select = html.match(/<select[^>]*id="game-select"[\s\S]*?<\/select>/)?.[0] ?? "";
  for (const game of snapshot.schedule.filter((game) => game.status === "final" || !game.kickoffAt)) assert.equal(select.includes(game.id), false);
  assert.equal(select.includes(upcomingGame.id), true);
  assert.match(html, new RegExp(snapshot.opponents[upcomingGame.opponent].leaders[0].name));
  assert.match(html, /Refresh odds/);
  assert.match(html, /Uncertainty to keep in view/);
  assert.match(html, /The Odds API current markets/);
  assert.match(html, /Illustrative uncertainty band/);
  assert.match(html, /Eric Lawler · Technical Product Manager/);
  assert.match(html, /chances of winning\?/);
  assert.match(html, /id="ai-decisions"/);
  assert.match(html, /id="explain-unknown"/);
  assert.match(html, /Why code owns the forecast/);
  assert.match(html, /Synthetic examples/);
  const clean = html.replaceAll("<!-- -->", "");
  assert.ok(clean.includes('href="#synthetic-research"'));
  assert.equal(clean.split('id="synthetic-research"').length, 2);
  assert.match(clean, /Synthetic research case study · December 17, 2026 · v33/);
  assert.match(clean, /Five AI personas, no human participants/);
  assert.match(clean, /0 of 5 scored higher with the alternative/);
  assert.match(clean, /Next test with people/);
  assert.match(clean, /<label for="pilot-task">Replay a synthetic task/);
  assert.match(clean, /Jonathan Taylor at 50%/);
  assert.match(clean, /62\.3% to 60\.5% · -1\.8 pp/);
  assert.match(clean, /class="hero-mix">80% market · 20% football</);
  assert.match(clean, /class="forecast-basis"><strong>80% market · 20% football<\/strong>[\s\S]*?<div class="six-diff">/);
  const displayed = clean.match(/class="probability-ring"[^>]*><strong>(\d+\.\d%)<\/strong>/)?.[1];
  assert.ok(displayed);
  assert.ok(clean.includes(displayed + " Dallas win probability"));
  assert.ok(clean.includes("The model assigns Dallas a " + displayed + " win probability"));
  assert.match(html, /My role: product strategy, architecture, risk and release\. Built with Codex\./);
  assert.match(html, /href="#ai-decisions">Review my AI decisions/);
  assert.match(html, /All facts fit the default view/);
  assert.equal((html.match(/name="review-case"/g) ?? []).length, 5);
  assert.match(html, /OpenAI selects comparison context from approved evidence/);
  assert.match(html, /Incremental user value is unmeasured/);
  assert.match(html, /What changed from baseline/);
  assert.match(html, /Contributions below add to a 50\.0% starting point/);
  assert.match(html, /top four active production leaders/);
  assert.doesNotMatch(html, /2025 PPR points|Historical player baseline: 2025/);
  const quarterback = snapshot.players.find((player) => player.name === "Dak Prescott");
  const receiver = snapshot.players.find((player) => player.name === "CeeDee Lamb");
  assert.ok(html.includes(`${quarterback.stats.passingYards.toLocaleString()} pass yds, ${quarterback.stats.passingTds} pass TD in ${quarterback.statsSeason} to date`));
  assert.ok(html.includes(`${receiver.stats.receptions} rec, ${receiver.stats.receivingYards.toLocaleString()} yds in ${receiver.statsSeason} to date`));
  assert.match(html, /#(?:<!-- -->)?1(?:<!-- -->)? rank/);
  assert.match(html, /2024-2025/);
  assert.match(html, /<span class="sr-only">2024 to 2025<\/span>/);
  assert.match(html, /an AI cutoff/);
  assert.match(html, /Road to SB # Six/);
  assert.match(html, /aria-label="Road to Super Bowl Six"/);
  assert.match(html, /Ownership and strategy by Eric Lawler\. Implemented with Codex\./);
  assert.match(html, /What I changed after a live test/);
  assert.match(html, /17 of 17 expected outcomes detected/);
  for (const id of ["ask-scenario", "selection-results", "agent-results", "forward-record"]) {
    assert.ok(html.includes('id="' + id + '"'));
    assert.ok(html.includes('href="#' + id + '"'));
  }
  assert.match(html, /What if the lineup changes/);
  assert.match(html, /Review a decision/);
  assert.match(html, /When should an agent stop answering/);
  assert.match(html, /Human comprehension is still untested/);
  assert.match(html, /The free ranking found 8 of 8 target facts/);
  assert.match(html, /Compare cost and speed across all three models/);
  assert.match(html, /GPT-6 Luna/);
  assert.ok(html.includes("$0.001088") && html.includes("$0.091939") && html.includes("$0.089243"));
  for (const projection of ["$0.27","$0.40","$0.97","$21.35"]) assert.ok(html.includes(projection),projection);
  assert.doesNotMatch(html, /release-comparison|RELEASE_COMPARISON_TOKEN|luna-qualification|LUNA_COMPARISON_TOKEN/);
  assert.match(html, /scorecard passed four of four AI and deterministic cases under the earlier contract/);
  assert.match(html, /Reset scenario/);
  assert.match(html, /Binary checks/);
  assert.match(html, /AI explains but does not invent probability/);
  assert.match(html, /Read the case study/);
  assert.match(html, /Inspect the AI evaluation/);
  assert.doesNotMatch(html, /Monthly runtime AI safety limit/);
  assert.doesNotMatch(html, /Market Bias Lab|benchmark, not an oracle|PPR rank|Review the product case|Weekly matchup\. 2025 baselines/);
  assert.doesNotMatch(html, /live structured response remains a separate provider gate/i);
  assert.doesNotMatch(html, />Cost<|>Brand</);
  assert.match(html, /Educational probability, not a recommended bet/);
  assert.doesNotMatch(html, /All performance data shown is synthetic and illustrative/);
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton|Starter Project/i);
});

test("publishes canonical metadata and a tightened content security policy", async () => {
  const response = await render();
  const csp = response.headers.get("content-security-policy") ?? "";
  const html = await response.text();

  assert.match(
    html,
    /<link rel="canonical" href="https:\/\/road-to-six-erl\.erlrickylre\.chatgpt\.site\/?"\/>/i,
  );
  assert.match(html, /<meta property="og:type" content="website"\/>/i);
  assert.match(
    html,
    /<meta property="og:url" content="https:\/\/road-to-six-erl\.erlrickylre\.chatgpt\.site\/?"\/>/i,
  );
  assert.match(html, /<meta property="og:image:alt" content="Road to Six technical product management and frontier AI skills showcase/i);
  assert.match(html, /<meta name="twitter:image:alt" content="Road to Six technical product management and frontier AI skills showcase/i);

  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /base-uri 'none'/);
  assert.match(csp, /form-action 'none'/);
  assert.match(csp, /frame-src 'none'/);
  assert.match(csp, /img-src 'self'/);
  assert.match(csp, /media-src 'none'/);
  assert.match(csp, /script-src-attr 'none'/);
  assert.match(csp, /style-src 'self'/);
  assert.match(csp, /style-src-elem 'self'/);
  assert.match(csp, /style-src-attr 'unsafe-inline'/);
  assert.match(csp, /worker-src 'none'/);
  assert.doesNotMatch(csp, /img-src 'self' data:/);
  assert.doesNotMatch(csp, /style-src 'self' 'unsafe-inline'/);
});

test("publishes search crawler directives without exposing API routes", async () => {
  const [robotsResponse, sitemapResponse] = await Promise.all([
    render("/robots.txt"),
    render("/sitemap.xml"),
  ]);
  const [robots, sitemap] = await Promise.all([
    robotsResponse.text(),
    sitemapResponse.text(),
  ]);

  assert.equal(robotsResponse.status, 200);
  assert.match(robotsResponse.headers.get("content-type") ?? "", /^text\/plain\b/i);
  assert.equal(sitemapResponse.status, 200);
  assert.match(sitemapResponse.headers.get("content-type") ?? "", /^(?:application|text)\/xml\b/i);

  assert.match(robots, /^User-agent: \*$/m);
  assert.match(robots, /^Allow: \/$/m);
  assert.match(robots, /^Disallow: \/api\/$/m);
  assert.match(
    robots,
    /^Sitemap: https:\/\/road-to-six-erl\.erlrickylre\.chatgpt\.site\/sitemap\.xml$/m,
  );
  assert.match(
    sitemap,
    /<loc>https:\/\/road-to-six-erl\.erlrickylre\.chatgpt\.site\/<\/loc>/,
  );
  assert.match(sitemap, /<lastmod>2026-07-30<\/lastmod>/);
});

test("forecast API fails closed without the shared rate-limit ledger", async () => {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("api-test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  const response = await worker.fetch(
    new Request("http://localhost/api/forecast", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        gameId: upcomingGame.id,
        controls: { quarterback: 50, lamb: 100, pickens: 100, williams: 100, defense: 100, opponentStar: 100 },
        market: { cowboysMoneyline: -10_000, opponentMoneyline: 10_000 },
      }),
    }),
    {
      ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) },
    },
    { waitUntil() {}, passThroughOnException() {} },
  );

  assert.equal(response.status, 503);
  const payload = await response.json();
  assert.equal(payload.explanation.mode, "deterministic");
  assert.equal(payload.forecast.modelVersion, "elo-market-v1.2.0");
  assert.equal(payload.forecast.probability > 0 && payload.forecast.probability < 1, true);
  assert.equal(payload.forecast.marketImplied < 0.9, true);
  assert.equal(payload.marketEvidence.source, "Bundled nflverse market snapshot");
  assert.match(payload.fallbackReason, /rate limit is unavailable/i);
  assert.equal(payload.reliability.mode, "deterministic");
  assert.equal(payload.reliability.validationStatus, "not_run");
  assert.equal(payload.reliability.fallbackReasonCode, "rate_limit_unavailable");
  assert.equal(payload.reliability.forecastVersion, "elo-market-v1.2.0");
  assert.equal(payload.reliability.estimatedCostUsd, 0);
  assert.equal(payload.budget, undefined);
});

test("removes disposable starter content", async () => {
  const [page, layout, packageJson] = await Promise.all([
    readFile(new URL("../app/football-lab.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);

  assert.match(page, /Road to Six/);
  assert.match(page, /AI reliability receipt/);
  assert.match(page, /AIReliabilityReceipt/);
  assert.match(page, /promptVersion/);
  assert.match(page, /fallbackReasonCode/);
  assert.match(page, /estimatedCostUsd/);
  assert.doesNotMatch(page, /type ReliabilityReceipt|totalTokens/);
  assert.match(page, /Responsible use/);
  assert.doesNotMatch(page, /data\.budget|runtimeResult\.budget|Monthly runtime AI safety limit/);
  assert.match(layout, /Road to Six \| Technical PM and Frontier AI Showcase/);
  assert.match(packageJson, /"name": "road-to-six"/);
  assert.doesNotMatch(packageJson, /react-loading-skeleton/);
  await assert.rejects(access(new URL("../app\/_sites-preview", templateRoot)));
});

test("no usage or impact projection is invented without saved game logs", async () => {
  const noLogs = structuredClone(snapshot);
  delete noLogs.usage;
  const html = await (await render("/", noLogs)).text();
  assert.ok(html.includes("Waiting for complete player usage"));
  assert.ok(!html.includes("Recorded workload"));
  assert.ok(!html.includes("Reset usage scenario"));
  assert.ok(!html.includes("projected PPR points"));
  assert.ok(!html.includes("Verified current-week matchup"));
  assert.ok(html.includes("Matchup status"));
});
