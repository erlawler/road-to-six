import assert from "node:assert/strict";
import { access, lstat, readFile, readdir, readlink, realpath } from "node:fs/promises";
import { dirname, isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = fileURLToPath(new URL("..", import.meta.url));

function localTargets(markdown) {
  return [...markdown.matchAll(/!?\[[^\]]*]\(([^)]+)\)/g)]
    .map((match) => match[1].trim().replace(/^<|>$/g, ""))
    .filter((target) => (
      !target.startsWith("#")
      && !target.startsWith("http://")
      && !target.startsWith("https://")
      && !target.startsWith("mailto:")
    ))
    .map((target) => decodeURIComponent(target.split("#")[0]));
}

test("showcase overview exposes the technical product management story", async () => {
  const readme = await readFile(resolve(root, "README.md"), "utf8");

  assert.match(readme, /## Technical product management and frontier AI showcase/);
  assert.match(readme, /docs\/flagship-reviewer-guide\.md/);
  assert.match(readme, /## What I owned/);
  assert.match(readme, /## Key product decisions and tradeoffs/);
  assert.match(readme, /historical evidence/i);
  assert.match(readme, /undeployed.*candidate/i);
  assert.match(readme, /## Frontier AI product judgment/);
  assert.match(readme, /public\/og-market-context\.png/);
  assert.match(readme, /Twenty-one product, architecture, positioning, and release-governance decisions/);
  assert.match(readme, /deployed runtime uses the OpenAI Responses API/);
  assert.match(readme, /Anthropic is not integrated in v1\.0\.0/);
  assert.match(readme, /reliability receipt/i);
});

test("Claude review entry point stays manual, local and linked to the common rules", async () => {
  const guide = await readFile(resolve(root, "AGENTS.md"), "utf8");
  const skill = await readFile(resolve(root, ".claude/skills/review-road-to-six/SKILL.md"), "utf8");
  await assert.rejects(lstat(resolve(root, "CLAUDE.md")), { code: "ENOENT" });
  assert.match(skill, /Read `AGENTS\.md`/);
  assert.match(guide, /\/review-road-to-six/);
  assert.match(skill, /^name: review-road-to-six$/m);
  assert.match(skill, /^disable-model-invocation: true$/m);
  assert.doesNotMatch(skill, /^(allowed-tools|hooks|agent|context|model):/m);
  assert.match(skill, /read-only/);
  assert.match(skill, /do not install/i);
});

test("both agents use the same skill files via relative symlinks", async () => {
  const shared = resolve(root, ".agents/skills");
  const entries = await readdir(shared, { withFileTypes: true });
  const names = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  assert.ok(names.includes("review-road-to-six"));
  assert.ok(names.includes("road-to-six-release-review"));
  for (const name of names) {
    const alias = resolve(root, ".claude/skills", name);
    const file = resolve(alias, "SKILL.md");
    const link = (await lstat(alias)).isSymbolicLink() ? alias : file;
    assert.equal(isAbsolute(await readlink(link)), false, name);
    assert.equal(await realpath(file), resolve(shared, name, "SKILL.md"), name);
  }
});

test("every local showcase documentation link and image resolves", async () => {
  const docs = (await readdir(resolve(root, "docs")))
    .filter((name) => name.endsWith(".md"))
    .map((name) => `docs/${name}`);
  for (const relativePath of ["README.md", "AGENTS.md", "RELEASE_NOTES.md", ...docs]) {
    const documentPath = resolve(root, relativePath);
    const markdown = await readFile(documentPath, "utf8");
    for (const target of localTargets(markdown)) {
      await assert.doesNotReject(
        access(resolve(dirname(documentPath), target)),
        `${relativePath} target does not exist: ${target}`,
      );
    }
  }
});

test("NFL snapshot exposes explicit and consistent freshness metadata", async () => {
  const snapshot = JSON.parse(
    await readFile(resolve(root, "app/data/nfl-snapshot.json"), "utf8"),
  );

  assert.match(snapshot.asOf, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(Number.isNaN(Date.parse(`${snapshot.asOf}T00:00:00Z`)), false);
  assert.equal(snapshot.schedule.length, 17);
  assert.equal(
    snapshot.schedule.every((game) => (
      game.validatedAt === snapshot.asOf
      && game.sourceUpdatedAt === snapshot.manifest.inputs.games.sourceUpdatedAt
    )),
    true,
  );
});

test("showcase evidence set is complete and free of prohibited dash characters", async () => {
  const requiredArtifacts = [
    "CHANGELOG.md",
    "RELEASE_NOTES.md",
    ".github/dependabot.yml",
    ".github/workflows/codeql.yml",
    "docs/ai-evaluation.md",
    "docs/codex-collaboration.md",
    "docs/demo-media.md",
    "docs/dependabot-review-2026-07-30.md",
    "docs/figma-flow.md",
    "docs/flagship-reviewer-guide.md",
    "docs/flagship-candidate-2026-09-07.md",
    "docs/data-freshness-policy.md",
    "docs/data-provenance.md",
    "docs/model-card.md",
    "docs/frontier-ai-architecture.md",
    "docs/live-ai-scorecard.md",
    "docs/showcase-case-study.md",
    "docs/repository-launch-checklist.md",
    "docs/synthetic-persona-sessions.md",
    "docs/usability-research.md",
    "docs/usability-session-kit.md",
    "evals/live/2026-07-27-gpt-5.6-luna.json",
    "docs/media/01-owner-preview-hero.png",
    "docs/media/02-runtime-ai-receipt.png",
    "docs/media/03-weekly-opponent-evidence.png",
    "docs/media/04-model-audit.png",
    "docs/media/05-product-governance.png",
    "docs/media/road-to-six-demo.webp",
    "public/og-market-context.png",
    "public/og-market-context.jpg",
  ];

  for (const artifact of requiredArtifacts) {
    await assert.doesNotReject(access(resolve(root, artifact)), `Missing showcase artifact: ${artifact}`);
  }

  const docs = (await readdir(resolve(root, "docs")))
    .filter((name) => name.endsWith(".md"))
    .map((name) => `docs/${name}`);
  const presentationFiles = [
    "README.md",
    "CHANGELOG.md",
    "RELEASE_NOTES.md",
    "app/layout.tsx",
    "app/page.tsx",
    ...docs,
  ];
  const excludedPositioning = [
    ["recr", "uiter"].join(""),
    ["hir", "ing"].join(""),
    ["job", "-seeking"].join(""),
    ["job", " search"].join(""),
    ["care", "er-seeking"].join(""),
    ["re", "sume"].join(""),
    ["inter", "view talking"].join(""),
    ["Link", "edIn"].join(""),
  ];

  for (const relativePath of presentationFiles) {
    const content = await readFile(resolve(root, relativePath), "utf8");
    assert.doesNotMatch(content, /[\u2013\u2014]/, `${relativePath} contains a prohibited dash character`);
    for (const phrase of excludedPositioning) {
      assert.doesNotMatch(
        content,
        new RegExp(phrase, "i"),
        `${relativePath} contains excluded employment or social-publishing positioning`,
      );
    }
  }

  const removedPublishingKit = resolve(
    root,
    "docs",
    `${["link", "edin"].join("")}-launch-kit.md`,
  );
  await assert.rejects(access(removedPublishingKit));
});

test("v1 release package keeps claims and launch authority bounded", async () => {
  const packageJson = JSON.parse(await readFile(resolve(root, "package.json"), "utf8"));
  const liveScorecard = JSON.parse(
    await readFile(resolve(root, "evals/live/2026-07-27-gpt-5.6-luna.json"), "utf8"),
  );
  const releaseNotes = await readFile(resolve(root, "RELEASE_NOTES.md"), "utf8");
  const changelog = await readFile(resolve(root, "CHANGELOG.md"), "utf8");
  const productBrief = await readFile(resolve(root, "docs/product-brief.md"), "utf8");
  const architecture = await readFile(resolve(root, "docs/architecture.md"), "utf8");
  const frontierArchitecture = await readFile(
    resolve(root, "docs/frontier-ai-architecture.md"),
    "utf8",
  );
  const backlog = await readFile(resolve(root, "docs/mvp-backlog.md"), "utf8");

  assert.equal(packageJson.version, "1.0.0");
  assert.equal(packageJson.scripts["eval:live"], "node scripts/run-live-ai-scorecard.mjs");
  assert.match(releaseNotes, /Public hosting:.*Published/);
  assert.match(releaseNotes, /Git tag and GitHub release:.*(?:Authorized|Created)/);
  assert.match(changelog, /## \[1\.0\.0\] - 2026-07-29/);
  const runtime = liveScorecard.scorecard.find((row) => row.mode === "runtime");
  const deterministic = liveScorecard.scorecard.find((row) => row.mode === "deterministic");
  assert.equal(runtime?.cases, 4);
  assert.equal(runtime?.passed, 4);
  assert.equal(runtime?.passRate, 1);
  assert.equal(
    typeof runtime?.averageLatencyMs === "number" && runtime.averageLatencyMs > 0,
    true,
  );
  assert.equal(
    typeof runtime?.totalEstimatedCostUsd === "number"
      && runtime.totalEstimatedCostUsd > 0
      && runtime.totalEstimatedCostUsd < 0.1,
    true,
  );
  assert.equal(deterministic?.passed, 4);
  assert.equal(deterministic?.totalEstimatedCostUsd, 0);
  assert.match(frontierArchitecture, /Anthropic is not integrated or tested in v1\.0\.0/);
  assert.equal(
    liveScorecard.scenarios.every((scenario) => (
      scenario.runtime.mode === "ai"
      && scenario.runtime.validationStatus === "passed"
      && scenario.runtime.fallbackReasonCode === null
    )),
    true,
  );
  for (const [name, content] of [
    ["product brief", productBrief],
    ["architecture", architecture],
    ["backlog", backlog],
  ]) {
    assert.doesNotMatch(content, /Market Bias Lab/, `${name} contains stale Market Bias Lab positioning`);
  }
  for (const [name, content] of [
    ["release notes", releaseNotes],
    ["product brief", productBrief],
    ["architecture", architecture],
    ["backlog", backlog],
  ]) {
    assert.doesNotMatch(
      content,
      /(?:public hosting|public access).*(?:blocked|pending)/i,
      `${name} contains stale public launch status`,
    );
  }
});

test("GitHub completion evidence records security controls and dependency review", async () => {
  const launch = await readFile(resolve(root, "docs/repository-launch-checklist.md"), "utf8");
  const releaseReview = await readFile(resolve(root, "docs/release-review.md"), "utf8");
  const dependabotReview = await readFile(
    resolve(root, "docs/dependabot-review-2026-07-30.md"),
    "utf8",
  );

  assert.match(launch, /\[x\] Pin the repository on Eric Lawler's GitHub profile/);
  assert.match(launch, /\[x\] Upload the optimized .* as the repository social preview/);
  assert.match(launch, /\[x\] Enable Dependabot alerts and Dependabot security updates/);
  assert.match(launch, /\[x\] Enable secret scanning and push protection/);
  assert.match(launch, /\[x\] Review the first seven Dependabot pull requests without merging/);
  assert.match(releaseReview, /\| GitHub \| COMPLETE \|/);
  assert.match(releaseReview, /GitHub serves the custom Market Context Lab repository social preview/);
  assert.match(dependabotReview, /No dependency pull request was merged, closed, or modified/);
  assert.match(dependabotReview, /Open Dependabot vulnerability alerts \| 0/);
  assert.match(dependabotReview, /Open secret-scanning alerts \| 0/);
  assert.match(dependabotReview, /TypeScript 5\.9\.3 to 7\.0\.2/);
  assert.match(dependabotReview, /Defer until the lint toolchain supports TypeScript 7/);
});

test("AI persona validation is complete without claiming human research", async () => {
  const research = await readFile(resolve(root, "docs/usability-research.md"), "utf8");
  const simulations = await readFile(resolve(root, "docs/synthetic-persona-sessions.md"), "utf8");
  const sessionKit = await readFile(resolve(root, "docs/usability-session-kit.md"), "utf8");
  const flow = await readFile(resolve(root, "docs/figma-flow.md"), "utf8");
  const launch = await readFile(resolve(root, "docs/repository-launch-checklist.md"), "utf8");

  assert.match(research, /Showcase evidence gate:\*\* COMPLETE/);
  assert.match(research, /No human usability testing has been conducted or claimed/);
  assert.match(research, /Moderated human research may be pursued later, but it is not required/);
  assert.match(research, /do not support claims of human usability testing/);
  assert.match(research, /Owner review feedback to shipped outcome/);
  assert.match(simulations, /SYNTHETIC PERSONA SIMULATION\. NOT HUMAN RESEARCH\./);
  assert.match(simulations, /Showcase gate status:\*\* COMPLETE/);
  assert.match(simulations, /Human testing:\*\* Not conducted or claimed/);
  assert.match(simulations, /52 of 60/);
  assert.match(simulations, /do not represent observed participant behavior/);
  assert.match(sessionKit, /No recruitment, sessions, consent collection, or human results have occurred/);
  assert.match(sessionKit, /five voluntary sessions/i);
  assert.match(sessionKit, /separate consent.*notes, recording/);
  assert.match(sessionKit, /does not.*alter a probability/);
  assert.match(sessionKit, /Raw recordings or identifiable records must not enter this repository/);
  assert.match(flow, /flowchart TD/);
  assert.match(flow, /not presented as a Figma screenshot/);
  assert.match(launch, /20-second animated hosted walkthrough/);
  assert.match(
    launch,
    /\[x\] Confirm no external social post, profile update, publishing draft, API, or posting automation is included or authorized/,
  );
  assert.doesNotMatch(research, /\[NEEDS INPUT\].*(human|moderated|participant)/i);
  assert.doesNotMatch(launch, /\[NEEDS INPUT\].*(human|moderated|usability session)/i);
});
