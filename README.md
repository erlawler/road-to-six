# Road to Six

[![CI](https://github.com/erlawler/road-to-six/actions/workflows/ci.yml/badge.svg)](https://github.com/erlawler/road-to-six/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-1d6fd1.svg)](LICENSE)

**[Try Road to Six](https://road-to-six-erl.erlrickylre.chatgpt.site) · [90-second guide](docs/flagship-reviewer-guide.md) · [Release evidence](RELEASE_NOTES.md)**

I built an unofficial Dallas football lab to test a product decision. When software already calculates the probability, is a model worth paying to explain it?

The instant answer is the default. Optional AI selects approved facts. It cannot change the number. Every scenario shows the forecast basis and changed assumptions, even when a selector omits them. The product provides educational analysis without wagering advice.

| Evidence | What it changed |
| --- | --- |
| [Weekly PPR estimates](docs/player-projection.md) | Across 448 team games in 2025 the in-house model identified 138 leading scorers versus 129 for the recent average. Featured estimates missed by 7.23 points on average. [Review the current matchup](https://road-to-six-erl.erlrickylre.chatgpt.site/#fantasy) or see why it is withheld. |
| [544 historical games](docs/model-card.md) | The blended Brier score was 0.2068 versus 0.2205 for football and 0.2059 for the market. Lower is better. I kept the market baseline visible and started a [pregame record](docs/prospective-forecast.md). |
| [Five simulated personas](docs/showcase-case-study.md) | Both views reached the rubric ceiling. An audit found the weight missing in 57 multi-control combinations. I moved it out of the ranked facts. Human comprehension remains unmeasured. |
| [Selector comparison](docs/selection-comparison.md) | The free ranking found 8 of 8 target facts on replay, up from 6. I tested three models and four configurations. All 16 responses preserved the forecast. Asking Luna for fact IDs alone cut its estimated cost by 72% on the same four cases. [Replay the decisions](https://road-to-six-erl.erlrickylre.chatgpt.site/#selection-results). |
| [Agent evaluation](docs/mcp-agent-evaluation.md) | Twelve guided reads around kickoff exposed five unavailable responses that retained a game. I cleared that field and tested 48 offline calls across eight states. |
| [Conversational scenarios](https://road-to-six-erl.erlrickylre.chatgpt.site/#ask-scenario) | Try “Dak 50% and Lamb 80%”, then “Why?” and “Compare without market”. A local parser calls the same forecast code. No question text leaves the device. |

July release assets and the [undeployed September candidate](docs/flagship-candidate-2026-09-07.md) are historical evidence. The current release record distinguishes source, deployment and observed runtime behavior.

## Technical product management and frontier AI showcase

| Area | Summary |
|---|---|
| My role | Technical product manager, product decision owner, and release approver |
| Delivery model | I directed Codex as an implementation and review partner while retaining product, architecture, risk, and acceptance decisions |
| Showcase audience | Technical product managers, AI product leaders, platform and engineering partners, analytics practitioners, and product peers |
| Product user | Football fans exploring how named assumptions and market evidence affect an educational forecast |
| Core job | Inspect football and market evidence, change assumptions, and understand a traceable probability and its uncertainty |
| Product scope | Verified football data, market inputs when available, local what-if questions, a model audit and optional AI fact selection |
| Key constraint | $0 sports-data vendor spend and no more than $10 monthly runtime AI spend |
| Release record | [Dated checks and hosting versions](RELEASE_NOTES.md). The July v1.0.0 tag is historical. |

**Ownership:** I owned the product strategy, technical decisions, risk acceptance, and release approval. Codex accelerated implementation, testing, review, and documentation within the boundaries I defined.

## Reviewer path

Start with the [December 23 audit](docs/showcase-audit-2026-12-23.md) for current safeguards, evidence and open questions. For an independent code review, see [Claude Code instructions](docs/claude-code-review.md). The manual `/review-road-to-six` skill needs no deployment access or API keys.

1. **First 30 seconds:** Read [The problem](#the-problem) and [What I owned](#what-i-owned).
2. **Next 30 seconds:** Scan the [key product decisions](#key-product-decisions-and-tradeoffs).
3. **Next 30 seconds:** Review the [historical release evidence](#historical-release-evidence), including the honest model conclusion.
4. **Final 30 seconds:** Inspect the [architecture](#architecture), [frontier AI judgment](#frontier-ai-product-judgment), and [showcase evidence](#showcase-evidence).

For a practical demonstration, use the [90-second reviewer guide](docs/flagship-reviewer-guide.md). For the complete narrative, open the [showcase case study](docs/showcase-case-study.md). The guide separates the public release, candidate behavior, historical engineering evidence, and untested user-value hypotheses.

## The problem

Sports forecasts often present a confident number without showing the evidence, assumptions, uncertainty, market context, or model limitations. That creates a product trust problem, not only a modeling problem.

Road to Six makes the decision path visible:

1. Select a Dallas matchup.
2. Inspect sourced team, player, opponent, and market evidence.
3. Change named scenario assumptions.
4. Compare football-only, market-implied, and market-aware probabilities.
5. Review the forecast drivers, uncertainty, source freshness, and model version.
6. Request a grounded AI explanation that cannot change the calculated probability.

## What I owned

1. **Product strategy:** Defined the user, job to be done, product principles, scope, non-goals, success measures, and release decision.
2. **Prioritization:** Used BETS to advance the concept, then documented major tradeoffs through architecture decision records.
3. **Data product design:** Selected attributed nflverse data and free-tier odds, defined normalization and freshness requirements, and rejected paid bettor-split data.
4. **Forecast governance:** Chose a transparent walk-forward Elo baseline and a predeclared market blend before considering a more complex model.
5. **Frontier AI design:** Assigned probability calculation to a versioned deterministic function and AI to structured explanation, evidence, and uncertainty.
6. **Platform controls:** Defined server-side secrets, an atomic odds-refresh lease, request limits, an approved-model allowlist, schema validation, a six-hour odds cache, a $9.50 AI cutoff, an authenticated aggregate spend view, and deterministic fallback.
7. **Release management:** Made accessibility, security, privacy, data rights, responsible use, and trademark review explicit launch gates.

## Key product decisions and tradeoffs

| Decision | Product rationale | Tradeoff accepted |
|---|---|---|
| Use deterministic code for probability | The result stays testable, reproducible, and versioned | The system is less flexible than asking an LLM to reason freely |
| Restrict AI to supplied evidence | Demonstrates tool orchestration and tests whether selecting relevant facts improves comprehension | Facts remain deterministic; incremental user value is unmeasured |
| Blend 20% football Elo with 80% market probability | Establishes a transparent, predeclared baseline | The baseline does not claim to beat the market |
| Keep exploration anonymous | Reduces friction, privacy risk, and security scope | No saved scenarios or personalization |
| Use free data sources and a six-hour odds cache | Keeps operating cost predictable | Data breadth and refresh frequency are intentionally limited |
| Exclude bettor splits | Avoids unsupported claims about Cowboys popularity | Popularity-driven market bias remains an unvalidated hypothesis |
| Prohibit betting recommendations | Keeps the experience educational and responsible | The product provides analysis, not action |

## Historical release evidence

The [original social preview](public/og-market-context.png) and [July walkthrough](docs/media/road-to-six-demo.webp) document the initial design.

The following results describe the July 2026 release and bounded evaluation samples. Dependency posture, data coverage, and production behavior change over time. Use the [December release record](RELEASE_NOTES.md) for subsequent changes and dated validation. Elo uses prior completed results, but the historical CSV lacks archived quote timestamps. The market comparison is a retrospective historical-price benchmark, not proof of a prospective fixed-lead-time forecast. See the [model card](docs/model-card.md).

| Outcome | Verified evidence |
|---|---|
| Sourced football experience | Versioned 2026 roster and schedule snapshot with 2026 regular-season player totals to date and weekly opponent leaders |
| Transparent model evaluation | 2024 to 2025 walk-forward holdout: football-only Brier 0.220, market-aware Brier 0.207, market baseline Brier 0.206 |
| Honest model conclusion | The market-aware baseline improved on football-only Elo but did not outperform the market baseline |
| Live market integration | The anonymous production refresh returned 17 events from The Odds API, matched 11 Cowboys games, and applied a current Week 2 market with source, retrieval time, cache state, and selected-game applicability preserved |
| Free-tier cost design | Successful six-hour cache persistence models 372 credits in a 31-day month, below the 500-credit allowance; failures remain monitored |
| AI reliability controls | Offline evaluation passed 12 of 12 expected outcomes across seven criteria and 84 binary checks |
| Live AI contract | One AI-mode response preserved the deterministic probability and passed all seven live checks |
| Live AI scorecard | Four of four Runtime AI cases passed with 3,568 ms average latency and $0.013118 total estimated cost; four of four deterministic cases passed at $0 |
| AI operations | A reliability receipt exposes version, latency, token, cost, validation, source, and fallback evidence |
| Product quality | Production build, lint, 76 automated tests, 12-case AI evaluation, and dependency audit passed |
| Dependency security | The July release audit returned zero vulnerabilities; the September audit found high and moderate dependencies, subsequently addressed in the local candidate; see its separate validation |
| Release governance | Accessibility, security, privacy, responsible-use, data-rights, and trademark reviews are documented |

See the [release review](docs/release-review.md) for the full evidence, accepted limitations, and publication verification.

## Architecture

```mermaid
flowchart LR
    visitor[Visitor] --> ui[React experience]
    ui --> api[Scenario API]
    football[nflverse snapshot] --> features[Feature builder]
    odds[The Odds API] --> cache[Six-hour D1 cache]
    cache --> features
    api --> features
    features --> model[Versioned probability function]
    model --> result[Structured forecast]
    result --> ui
    result --> budget[AI budget gate]
    budget --> ai[OpenAI explanation]
    budget --> fallback[Deterministic fallback]
    ai --> validate[Schema and policy validation]
    validate --> ui
    fallback --> ui
```

The architecture keeps credentials and vendor calls server-side. It also keeps the calculation path available when market data, AI, or budget capacity is unavailable.

## Frontier AI product judgment

I limited the model to one decision. Which supplied facts help explain this change?

- **AI integration is inspectable:** The optional Luna response contains fact IDs. The app attaches the verified tool result and supplies all displayed text. Human comprehension remains unmeasured.
- **AI does not calculate:** The versioned probability function owns the number.
- **AI is grounded:** The server supplies a bounded scenario, model result, and cited evidence.
- **AI is evaluated:** The response must preserve probability, model version, source time, required evidence, and uncertainty.
- **AI is constrained:** Production owns the summary and disclaimer and exposes exact validated evidence fields. The selector can rank up to three supplied facts, including the required baseline change. Invalid IDs cause a calculated fallback.
- **AI is observable:** Each run returns a reliability receipt with version, latency, token, cost, source, validation, and fallback evidence.
- **AI can fail safely:** A deterministic explanation preserves the core user job when quota, timeout, budget, or validation blocks AI.
- **AI cost is governed:** A D1 ledger reserves and reconciles estimated use, stops application calls at $9.50, and preserves a margin under the $10 project limit.
- **AI traffic is bounded:** One atomic shared request check runs before market reads or fallback work, without adding identity or profile data.

I also used Codex as a delivery system, not as an ungoverned author. Repository instructions, scoped tasks, automated checks, specialist reviews, and explicit publication approval kept the work auditable.

### Modern LLM portability

The deployed runtime uses the OpenAI Responses API. The product patterns demonstrated here, including a deterministic source of truth, bounded tool contracts, structured outputs, evaluations, observability, cost controls, and deterministic fallback, are vendor-agnostic and transferable to modern LLM platforms such as OpenAI and Anthropic.

Anthropic is not integrated in v1.0.0. Supporting it would require a separate adapter, approved-model allowlist, pricing rules, provider-specific contract tests, and a fresh release evaluation before public use.

## Showcase evidence

| Artifact | What it demonstrates |
|---|---|
| [90-second reviewer guide](docs/flagship-reviewer-guide.md) | A concise demonstration with explicit production and candidate boundaries |
| [December live comparison](docs/selection-comparison.md) | Results, saved receipts, cost accounting and relevance rubric |
| [Agent evaluation](docs/mcp-agent-evaluation.md) | Twelve observed calls, the payload defect and compiled Worker checks |
| [Pregame forecast record](docs/prospective-forecast.md) | Timestamped inputs and rules for scoring verified finals |
| [September candidate review](docs/flagship-candidate-2026-09-07.md) | Audit findings, candidate changes, validation state, and release boundaries |
| [Data freshness policy](docs/data-freshness-policy.md) | Per-source age expectations, coverage gaps, and refresh ownership |
| [Detailed showcase case study](docs/showcase-case-study.md) | Product narrative, ownership, tradeoffs, evidence, and lessons |
| [Product brief](docs/product-brief.md) | Problem framing, users, scope, success measures, and launch decision |
| [Architecture](docs/architecture.md) | Components, trust boundaries, data flow, and AI controls |
| [Frontier AI architecture](docs/frontier-ai-architecture.md) | Deterministic and AI responsibilities, trust boundaries, runtime flow, and failure behavior |
| [Runtime AI evaluation](docs/ai-evaluation.md) | Binary product criteria, positive cases, adversarial cases, and release gate |
| [Live AI scorecard](docs/live-ai-scorecard.md) | Actual-response quality, latency, cost comparison, and bounded interpretation |
| [Demo media](docs/demo-media.md) | Hosted screenshots, animated walkthrough, captions, and privacy review |
| [AI persona validation and owner findings](docs/usability-research.md) | Owner feedback, proxy pretests, synthetic persona evidence, the completed showcase gate, and the explicit no-human-testing boundary |
| [Synthetic persona simulations](docs/synthetic-persona-sessions.md) | Five target-profile simulations, modeled task evidence, prioritized hypotheses, and explicit AI evidence limits |
| [Optional moderated research kit](docs/usability-session-kit.md) | Consent, task script, scoring, notes, and privacy controls if future human research is commissioned |
| [Codex collaboration](docs/codex-collaboration.md) | Eric's ownership, Codex acceleration, governance, and human approval points |
| [Decision log](docs/decision-log.md) | Twenty-one product, architecture, positioning, and release-governance decisions with rationale |
| [MVP backlog](docs/mvp-backlog.md) | Prioritization, sequencing, acceptance criteria, and delivery status |
| [Measurement plan](docs/measurement-plan.md) | Vision, adoption, integrity, model, and platform measures |
| [Data and licensing spike](docs/data-licensing-spike.md) | Source selection, cost model, rights review, and exit criteria |
| [Release review](docs/release-review.md) | Quality gates, validation evidence, blockers, and approval boundary |
| [Public-use review](docs/public-use-review.md) | Responsible use, privacy, data rights, trademark, and accepted limitations |
| [Editable Figma user flow](https://www.figma.com/board/m4Jj2PH2pCWMjcyUFNibyS?utm_source=other&utm_content=edit_in_figjam&oai_id=v1%2FxUmyGVk5KOQTJRulUQKNwQe3yEmxEnoOxDP8Doq1z3TYSWL0h07UaA&request_id=ee641610-369e-4632-a92c-ff043a56fac1) | End-to-end experience and product evolution |
| [Static repository flow](docs/figma-flow.md) | Reviewable Mermaid representation when external Figma access is unavailable |
| [Repository launch checklist](docs/repository-launch-checklist.md) | GitHub presentation, security, media, research, release, hosting, and rollback gates |
| [Dependabot review](docs/dependabot-review-2026-07-30.md) | Seven dependency proposals, compatibility risk, security settings, and merge recommendations |
| [Release record and v1.0.0 archive](RELEASE_NOTES.md) | User-facing capabilities, improvements, evidence, and limitations |
| [Changelog](CHANGELOG.md) | Versioned product and repository changes |

## Run locally

Requirements: Node.js 22.19.0 or newer.

```bash
npm ci
cp .env.example .env.local
npm run dev
```

The application remains usable without external credentials through bundled data and deterministic fallback. Never commit credentials.

Run the quality gates:

```bash
npm run typecheck
npm run lint
npm run data:validate
npm run eval
npm run eval:selection
npm test
npm run eval:agent
npm run build
npm audit --audit-level=high
```

The checks above do not call a model. The separate July-style live scorecard below needs a local server, server-side credentials, explicit spending approval and available budget. It does not rerun the retired December comparison.

```bash
LIVE_EVAL_BASE_URL=http://localhost:3000 \
LIVE_EVAL_OUTPUT=/tmp/road-to-six-live-ai-scorecard.json \
npm run eval:live
```

For a deliberate rebuild, follow the [four-input verification steps](docs/data-provenance.md#reproduce-and-verify). Keep raw inputs outside version control. Use a separate output directory when reproducing an older bundle. Live data follows the [hosted refresh procedure](docs/weekly-football-updates.md).

The public budget endpoint exposes only the coarse runtime posture. Operators can send `Authorization: Bearer $BUDGET_STATUS_TOKEN` to the same endpoint to read the application-metered D1 spend, $9.50 application cutoff, $10 project budget, smoke-test threshold, and whether one standard forecast smoke test is allowed. Configure `BUDGET_STATUS_TOKEN` as a server-side secret with at least 32 characters. Authenticated responses are private and never cached. The scope field distinguishes this ledger from provider-level billing, which requires separate verification.

## Technology

Next.js compatible React, TypeScript, vinext, Cloudflare Workers compatible output, D1 caching and budget ledger, OpenAI Responses API, provider-portable LLM control patterns, Node test runner, ESLint, and GitHub Actions.

## Product boundaries

- No player medical, contract, private, or nonpublic data
- No official Dallas Cowboys or NFL logos, player likenesses, or uniform artwork
- No paid sports-data feeds, bettor splits, or paid historical odds
- No personalized betting advice, picks, stake sizes, payout claims, affiliate links, sportsbook links, or wager placement
- No external social-posting or profile-update workflow
- No affiliation with or endorsement by the Dallas Cowboys, the NFL, or their partners

Original code and documentation are available under the [MIT License](LICENSE). Third-party data and rights are governed by the [Third Party Data and Rights Notice](NOTICE.md).
