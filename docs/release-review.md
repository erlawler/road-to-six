# Release Review

This is a historical release record. The [December 23 review](showcase-audit-2026-12-23.md) covers subsequent changes to projections, weather, authenticated reads and the football update schedule.

For December, see the [release record](../RELEASE_NOTES.md), [tool evaluation](mcp-agent-evaluation.md) and [paid model comparison](selection-comparison.md). The remaining content is archived.

**Evidence boundary:** This is the historical July 30, 2026 release review. Statuses and live measurements below refer to that release window. Production later advanced to Sites version 16 at main commit `57b170f`. The September 7 candidate is undeployed and has a [separate review and validation record](flagship-candidate-2026-09-07.md). Historical approval does not release the candidate.

**Current review procedure:** Require `npm run typecheck`, `npm run lint`, `npm run eval`, `npm test`, `npm run build`, and `npm audit --audit-level=high`. Record the tested commit, run timestamp, result, and any unresolved dependency finding. Follow the repository release-review skill for data, AI, browser, accessibility, and publication gates.

**Review date:** July 30, 2026

**Release candidate:** V1.0.0 RELEASED ON GITHUB

**Public source repository:** COMPLETE

**Hosted release:** COMPLETE, SITES VERSION 14

**Public hosting:** COMPLETE

## Decision

The release candidate passes the documented product, accessibility, security, privacy, responsible-use, data-rights, trademark, live-odds, live Runtime AI, build, lint, test, AI-evaluation, dependency-audit, and owner-authenticated hosted-smoke gates. Data-rights and trademark risks are accepted with documented limitations in the [Public Use Review](public-use-review.md); this acceptance is not legal clearance.

The showcase evidence gate is complete. Five labeled AI proxy and expert pretests plus five transparent synthetic ideal-persona simulations were accepted by Eric Lawler as the showcase validation scope on July 30, 2026. This evidence identifies design risks and verifies artifact coverage, but it does not represent observed human behavior. No human usability testing has been conducted or claimed. Moderated human research is optional future work and is not a release or showcase completion gate.

The public framing is a skills showcase for technical product management and frontier AI practice. The repository contains no external social-posting or profile-update workflow. OpenAI Responses API is the deployed Runtime AI integration. Anthropic is documented only as a provider-portability example and would require a separate adapter, allowlist, pricing rules, contract tests, live evaluation, and release approval before use.

The final source is on GitHub `main`, CI and CodeQL pass, and the `v1.0.0` tag and GitHub release are published. Sites version 13 was built from the exact tagged commit, first validated owner-only, and then published at [road-to-six-erl.erlrickylre.chatgpt.site](https://road-to-six-erl.erlrickylre.chatgpt.site). Its authenticated smoke test confirmed client hydration, live odds for 11 schedule-matched games, selected-game freshness, matchup updates, deterministic forecast behavior, Runtime AI, a passed reliability receipt, source links, and zero browser-console errors. The release-smoke Runtime AI request used `gpt-5.6-luna`, completed with no fallback in 5,429 ms, used 646 input and 450 output tokens, and had an estimated cost of $0.0035.

The signed-out production smoke test passed on July 30, 2026. An unauthenticated page request returned HTTP 200. The public odds endpoint returned 17 NFL events from The Odds API, with 11 Cowboys games matched in the interface. A Week 2 scenario applied current market data and returned a 63% Dallas probability against a 64% vig-adjusted market probability. Runtime AI returned a validated reliability receipt with no fallback, and an independent anonymous forecast request returned HTTP 200 in AI mode. Invalid game input returned HTTP 400 with zero AI cost. Accessibility markers, security headers, source links, social metadata, and zero browser-console errors were also verified.

Sites version 14 deployed the reviewed post-launch hardening commit `276a923b7fd97969dce877c3e167f8e18a6baf6c` on July 30, 2026. A fresh unauthenticated smoke test returned HTTP 200 for the page, `robots.txt`, `sitemap.xml`, and live odds. Canonical, Open Graph, and Twitter metadata were present. The tightened CSP was active without hydration or browser-console errors. Runtime AI returned a passed reliability receipt with no fallback, 5,657 ms latency, 646 input tokens, 465 output tokens, and $0.0036 estimated cost.

## Gate status

| Gate | Status | Evidence and remaining action |
|---|---|---|
| Product flow | COMPLETE | Game, player, opponent, market, forecast, explanation, uncertainty, and model-audit flows are implemented. Refreshed market source and retrieval time remain visible with the forecast. |
| Accessibility | COMPLETE WITH DOCUMENTED EVIDENCE BOUNDARY | Automated, semantic, responsive, contrast, keyboard, and expert proxy checks passed. No human assistive-technology testing or accessibility certification is claimed. Optional future research may include VoiceOver or NVDA sessions. |
| Data rights | ACCEPTED WITH LIMITATIONS | nflverse attribution, source links, CC BY 4.0 license link, transformation notice, and underlying-rights limitation are documented in `NOTICE.md` and the Public Use Review. |
| Live odds | COMPLETE | The signed-out production adapter returned 17 current NFL events from The Odds API, and the interface matched 11 Cowboys games. Consensus probability is calculated within each contributing sportsbook before taking the median. A six-hour D1 cache and atomic refresh lease protect the free allowance, and the bundled snapshot remains the fallback. The interface distinguishes provider refresh success from selected-game applicability. |
| Runtime AI | COMPLETE | The offline contract gate passes 12 of 12 positive and adversarial cases across seven binary criteria. After billing was enabled, a live response returned HTTP 200 in AI mode with no fallback and passed all seven live checks. A four-scenario scorecard then passed four of four Runtime AI and four of four deterministic cases. The signed-out production receipt passed with model `gpt-5.6-luna`, 5,584 ms latency, 649 input tokens, 370 output tokens, $0.0030 estimated cost, and no fallback. |
| AI operations | COMPLETE | The interface exposes an AI reliability receipt and states that Runtime AI explained the locked probability. One atomic server-side request check limits the anonymous AI path to 20 requests per shared aligned five-minute bucket before market reads, returns `429` with `Retry-After`, and keeps denied or pre-reservation outcomes out of the run ledger. The public budget posture is static and cacheable without D1 access. The integrated build, lint, 12-case AI evaluation, 76-test suite, and dependency audit pass. |
| Cost | COMPLETE | The dedicated OpenAI project budget is confirmed at $10 and the application cutoff remains $9.50. GPT-5.6 Luna is the default. Pricing tests use current standard input and output rates. D1 reserves before each request and reconciles actual use. |
| Security and privacy | COMPLETE WITH DOCUMENTED FRAMEWORK EXCEPTIONS | No credentials were found in the repository. Secrets remain server-side. Client-supplied market prices are ignored, request bytes are stream bounded, provider models are allowlisted, and anonymous AI request capacity is server enforced. The AI run ledger stores no prompt, user identity, wagering history, or raw vendor payload. `npm audit` found zero vulnerabilities after the July 27 dependency update. The CSP now denies unspecified sources, forms, frames, media, workers, inline event-handler scripts, and inline style elements. Compatibility testing confirmed that the current vinext output still requires inline bootstrap scripts and one dynamic probability-ring style attribute, so only those two allowances remain and are documented in ADR 018. |
| Responsible use | COMPLETE | The interface provides probabilities and uncertainty without picks, stakes, payouts, affiliate links, sportsbook links, or wager placement. The server owns the summary and disclaimer and exposes only exact validated evidence fields from Runtime AI. |
| Trademark and public content | ACCEPTED WITH LIMITATIONS | Official logos, player likenesses, uniforms, endorsement claims, and copied NFL content are excluded. Text references identify the subject, educational-use language appears beside the forecast, and the full non-affiliation statement appears in the footer. A rights holder could still object. |
| AI persona showcase validation | COMPLETE | Five labeled AI proxy and expert pretests plus five transparent synthetic ideal-persona simulations are complete and owner accepted as the showcase evidence gate. They identify design risks but do not represent observed human behavior. No human usability testing is claimed. Moderated research is optional future work. |
| Showcase positioning | COMPLETE | Public copy presents the product as evidence of technical product management and frontier AI capabilities for practitioner peers. OpenAI is the live provider. Anthropic is a bounded portability example, not an implemented integration. No external social-posting or profile-update path is included. |
| GitHub | COMPLETE | The public [erlawler/road-to-six](https://github.com/erlawler/road-to-six) repository is current and pinned on Eric Lawler's profile. The `v1.0.0` tag and GitHub release are published. The active `Protect main` ruleset requires an up-to-date pull request, `validate`, CodeQL, resolved review threads, squash merge, and linear history while blocking force pushes and deletion. Dependabot alerts, security-update proposals, secret scanning, and push protection are enabled. GitHub serves the custom Market Context Lab repository social preview. |
| Private hosting | COMPLETE, HISTORICAL | Sites version 13 was first validated owner-only. Provider credentials remained hidden, and the owner-authenticated hosted smoke test passed before access changed. |
| Public hosting | COMPLETE | The [public Road to Six site](https://road-to-six-erl.erlrickylre.chatgpt.site) returns HTTP 200 without authentication. Sites version 14 passed signed-out page, crawler-file, canonical-metadata, live-odds, Runtime AI, CSP, hydration, and browser-console checks. |

## Validation evidence

- Versioned 2026 Dallas schedule and roster snapshot with complete 2025 regular-season player production baselines
- Four opponent leaders updated from the selected weekly matchup
- Walk-forward forecast backtest on the 2024 to 2025 holdout
- Football-only, vig-adjusted market, and market-aware probabilities shown separately
- Live market source and retrieval time remain visible after refresh
- Successful six-hour D1 cache persistence models The Odds API usage at 372 credits in a 31-day month; upstream and persistence failures remain monitored
- Vig is removed within each sportsbook before calculating median consensus probability
- Runtime AI evaluation preserves probability, model version, source time, exact driver labels, evidence, impacts, and uncertainty while rejecting actionable betting guidance
- Offline AI evaluation passed 12 of 12 expected outcomes across two positive and ten adversarial cases, seven criteria, and 84 binary checks
- Duplicate integration requests are disabled in the interface while work is in progress
- Mobile section navigation remains available below the desktop breakpoint
- The owner-authenticated hosted check returned 11 current schedule-matched Cowboys games from The Odds API without exposing the key
- One live Runtime AI response returned HTTP 200 in AI mode with no fallback and passed the same seven contract checks used by the offline evaluation
- The live response preserved probability `0.5531549573107291`, forecast model `elo-market-v1.1.0`, source date `2026-07-15`, three drivers, and three uncertainty items
- The sanitized four-scenario scorecard passed every Runtime AI and deterministic case; Runtime AI averaged 3,568 ms and an estimated $0.013118 total without fallback
- The AI reliability receipt exposes model, prompt, contract, evaluation, forecast, latency, token, estimated-cost, source, validation, and fallback evidence
- The server enforces a shared anonymous limit of 20 AI requests per aligned five-minute bucket and returns `429` with `Retry-After` after exhaustion
- The current owner-authenticated smoke test verified the technical product case, ownership line, visible uncertainty, selected-game freshness, current cached odds source, retrieval timestamp, 11 matched games, scenario reset, and zero browser-console errors
- One current hosted Runtime AI request passed with no fallback, 5,087 ms latency, 649 input tokens, 397 output tokens, and an estimated $0.0032 request cost
- Sites version 13 passed the release smoke test with current odds for 11 schedule-matched games, Week 2 matchup switching, a 63% updated Dallas probability, and zero browser-console errors
- The release-smoke Runtime AI request passed with no fallback, 5,429 ms latency, 646 input tokens, 450 output tokens, and an estimated $0.0035 request cost
- The public root returned HTTP 200 without authentication and rendered the release title, metadata, navigation, skip link, main landmark, and level-one heading
- The signed-out odds endpoint returned HTTP 200 with 17 current NFL events from The Odds API; the interface matched 11 Cowboys games and displayed the six-hour cache posture
- The signed-out Week 2 scenario applied current market data and displayed a 63% Dallas probability against a 64% vig-adjusted market probability
- The public Runtime AI receipt passed with model `gpt-5.6-luna`, 5,584 ms latency, 649 input tokens, 370 output tokens, $0.0030 estimated cost, and no fallback
- An independent signed-out forecast request returned HTTP 200 in AI mode with probability `0.5531549573107291`, forecast model `elo-market-v1.1.0`, passed validation, and no fallback
- Invalid game input returned HTTP 400 in rejected mode with zero AI cost
- Public security headers, source links, Open Graph image, social metadata, and zero browser-console errors were verified
- Sites version 14 returned canonical, `og:type`, `og:url`, Open Graph image alt, Twitter image alt, `robots.txt`, and `sitemap.xml` evidence from an unauthenticated client
- Sites version 14 served the tightened CSP without hydration or browser-console errors; ADR 018 records why the framework bootstrap script and dynamic probability-ring style allowances remain
- Sites version 14 returned 17 current NFL events from The Odds API, exposed 11 schedule-matched games in the interface, and completed one governed Runtime AI explanation with a passed receipt and no fallback
- GitHub CI and CodeQL passed on the release commit
- An earlier public-access attempt was rejected by the workspace internet-publishing policy and returned HTTP 401. The setting was subsequently enabled, public access was applied, and the signed-out production smoke test passed.
- An intermediate private deployment exposed a missing-client-assets packaging error; the full `dist` archive was rebuilt and the succeeding private version passed hydration and interaction checks
- Browser semantic tree and status announcements verified on the updated release candidate
- Security headers verified on the rendered page and API routes
- Current dependency audit returned zero vulnerabilities
- Production build, lint, all 76 automated tests, the 12-case AI evaluation, and the dependency audit passed
- Five synthetic ideal-persona walkthroughs produced 52 of 60 modeled task points and five prioritized hypotheses; the score is accepted as transparent AI persona showcase evidence and is not reported as human evidence
- Skills-first public copy, OpenAI runtime evidence, Anthropic portability boundaries, and the absence of external social-posting or profile-update automation were reviewed together
- GitHub Dependabot alerts, security updates, secret scanning, and push protection are enabled; the alert inventories contain zero open dependency or secret alerts
- Seven Dependabot update pull requests were reviewed and classified in `docs/dependabot-review-2026-07-30.md`; none were merged as part of the review
- Road to Six is pinned on Eric Lawler's public GitHub profile
- GitHub serves the custom Market Context Lab repository social preview from its repository-images CDN
- GitHub ruleset `Protect main`, ruleset ID `20062181`, is active for `refs/heads/main` with no bypass actors

## Remaining checklist

- [x] Eric: add a private free-tier The Odds API key.
- [x] Eric: confirm the dedicated OpenAI project budget is $10.
- [x] Eric: provide its key through secure secret configuration.
- [x] Eric: enable API billing or prepaid credit for the dedicated OpenAI project.
- [x] Codex: validate one live odds response.
- [x] Codex: validate one Runtime AI response after billing became available.
- [x] Codex: deploy the July 27 optimized build to the owner-only site and run its private smoke test.
- [x] Codex: complete the final v1.0.0 integrated regression and record the exact test count.
- [x] Codex: save and deploy the final v1.0.0 private candidate and rerun the owner-authenticated smoke test.
- [x] Codex: complete five labeled AI proxy and expert pretests and incorporate accepted P0 and P1 fixes.
- [x] Codex: complete five transparent synthetic ideal-persona simulations and preserve the no-human-testing claim boundary.
- [x] Codex: capture hosted screenshots, animated walkthrough, captions, and privacy review.
- [x] Eric: accept transparent AI persona validation as the completed showcase evidence gate.
- [x] Codex: preserve the explicit boundary that no human usability testing occurred or is claimed.
- [x] Codex: confirm CI, CodeQL, and Dependabot workflows after the configuration reached the default branch.
- Optional future opportunity: commission moderated human research if additional behavioral evidence becomes valuable.
- [x] Eric: approve the final GitHub push, tag, and release.
- [x] Eric: approve public hosting.
- [x] Workspace administrator: enable internet publishing for Sites.
- [x] Codex: change hosting access to public and run the signed-out success-path production smoke test.
- [x] Codex: deploy Sites version 14 from reviewed commit `276a923b7fd97969dce877c3e167f8e18a6baf6c`.
- [x] Codex: verify canonical and social metadata, crawler files, tightened CSP compatibility, live odds, Runtime AI, hydration, and browser-console health on Sites version 14.
- [x] Codex: protect `main` with an active no-bypass ruleset requiring pull requests, strict CI and CodeQL checks, resolved review threads, squash merges, and linear history.
