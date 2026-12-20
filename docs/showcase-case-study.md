# Skills Showcase Case Study: Road to Six

See the [December release record](../RELEASE_NOTES.md) for later changes and the [evidence selection comparison](selection-comparison.md) for the evaluation protocol.

## Executive summary

Road to Six is an unofficial Dallas Cowboys forecasting and market-context lab that demonstrates end-to-end technical product management and frontier AI product judgment. Market bias remains an unvalidated hypothesis because the approved scope excludes bettor-split data.

I designed the product around one question:

> Can a visitor inspect football and market evidence, change assumptions, and understand a traceable probability and its uncertainty in under five minutes without receiving betting advice?

I owned the product strategy, prioritization, data and AI boundaries, acceptance criteria, release governance, and go-live decision. I used Codex as an implementation and review partner. That operating model let me move quickly while preserving explicit human ownership of requirements, risk decisions, and publication approval.

The original v1.0.0 release established a public product with real football data, current odds integration, a transparent probability baseline, a structured Runtime AI pathway, deterministic fallback, quality gates, and production smoke evidence. The July launch sequence validated Sites versions 13 and 14. The [September review](flagship-candidate-2026-09-07.md) describes an earlier undeployed branch. The [December release](../RELEASE_NOTES.md) reconciles GitHub and Sites. Start with the [90-second guide](flagship-reviewer-guide.md).

## December product decision

I compared the free rule with three models under the same three-fact limit. [All 16 live trials](selection-comparison.md) preserved the forecast. The original rule found six of eight priority facts. All four paid options found the same five. I changed the free rule to rank the two largest individual effects. It found all eight on replay. I kept the model optional and added a server check to skip it when all facts fit.

The model was spending most of its output repeating numbers and text the server already knew. I tested a shorter GPT-5.6 Luna response that returned only the selected fact IDs. Across four scenarios, output fell from 2,512 to 319 tokens and estimated cost fell from $0.003863 to $0.001088. The selections stayed identical. I shipped that format and kept the forecast, evidence and limits in code. The measured saving is modest at current scale. The smaller contract also gives the model fewer ways to introduce unsupported claims.

I also [tested the read tools across kickoff](mcp-agent-evaluation.md). The status fields were right, but five unavailable responses still included the prior game. Clearing the object removed an easy path to a misleading answer. Separately, the [pregame record](prospective-forecast.md) preserves what was known before the final score.

## Synthetic research case study: why I kept the instant explanation

**Decision:** Keep selection optional. Always show the model weights and changed players beside the forecast, independent of the three fact slots. Use one decimal for displayed probabilities without rounding the inputs.

**Evidence boundary:** Road to Six Persona Pilot, December 17, 2026, pages 1 and 2. Five separate AI personas, no human participants. This was a keyboard-driven text replay, not live AI, a usability metric, or a production experiment. In the showcase, open `#synthetic-research` to compare the stimuli.

**Hypothesis:** A different selection of approved facts could help a visitor explain a change. Each agent saw one task per condition. The first two facts always gave the calculation and changed player. The instant third fact explained the 20% football weight. The simulated alternative repeated cautions already visible. Three agents saw the instant view first, two saw the alternative first. Both views used the same [frozen source](https://raw.githubusercontent.com/nflverse/nfldata/71a12ace57c76dd0dbf0397d80e00855375195bf/data/games.csv) and all other controls stayed at 100%.

| Dallas at Indianapolis, snapshot October 29, 2026 | Baseline | Scenario | Change |
|---|---:|---:|---:|
| Dak Prescott at 50% | 62.3% | 60.5% | -1.8 pp |
| Jonathan Taylor at 50% | 62.3% | 63.1% | +0.8 pp |

**Result:** Every answer earned 5/5 on the [original rubric](usability-session-kit.md). None of five scored higher with the simulated selection. No unsupported claim appeared. Both conditions hit the ceiling. All agents preferred the instant view. Five instant answers named the weight, compared with zero alternatives. That was exploratory, not a retrospective change to the rubric.

**Engineering follow-up:** With six controls at either 50% or 100%, the original three slots held the weight in all six single changes but none of 57 multi-control scenarios. The [regression test](../tests/synthetic-pilot.test.mjs) renders the new independent result for all 63 combinations, plus baseline and no-market cases. The original v33 build was `694e4bed5a4d2e39d45d590fc07b0899938fdab9` and the frozen data version was `nflverse-2026-10-29-6f881cc9096d`.

**Decision threshold:** Test with five people, verified AI outputs and harder tasks. Record unprompted weight explanations separately. Reconsider paid selection only if at least three paired scores improve, everyone identifies code as the calculation authority, and no unsupported claims appear. No human research, adoption lift or production quality result is claimed.

## Product context

### Problem

Many sports forecasts hide the path between evidence and prediction. A user sees a percentage but cannot answer basic questions:

1. What data produced this result?
2. How current is the evidence?
3. Which assumptions materially changed the outcome?
4. How does the model compare with the betting market?
5. What uncertainty or missing data should limit confidence?
6. Did an AI calculate the number or merely explain it?

This is a trust and product-design problem. A more sophisticated model would not fix it on its own.

### Product user and showcase audience

**Product user:** A football fan who wants to explore how named assumptions affect a Cowboys forecast.

**Showcase audience:** Technical product managers, AI product leaders, platform and engineering partners, analytics practitioners, and product peers examining the decisions, controls, and evidence behind the product.

### Job to be done

When I question a Cowboys forecast or market narrative, help me inspect the football evidence, market context, assumptions, probability, and uncertainty so I can understand the result without receiving betting advice.

## My role and ownership

I served as the technical product manager and decision owner.

| Product responsibility | What I owned |
|---|---|
| Vision and strategy | Problem framing, target users, product principles, scope, non-goals, and success measures |
| Discovery and prioritization | Assumption identification, data spike, BETS prioritization, staged MVP decisions, and backlog |
| Technical product design | Data contracts, API behavior, source freshness, forecast contract, AI tool boundary, cache, and fallback |
| Vendor and cost management | $0 sports-data target, free-tier odds plan, $10 OpenAI project limit, and $9.50 application cutoff |
| Risk and governance | Accessibility, security, privacy, responsible use, data rights, trademark, and release review |
| Delivery management | Acceptance criteria, Codex task direction, specialist reviews, test gates, documentation, and private deployment approval |
| Release ownership | Used an owner-only preview and blocked public hosting until explicit final approval, validated the live Runtime AI baseline, and completed final regression as a separate gate |

I did not represent Codex-generated implementation as unsupervised product work. I established repository rules, reviewed outputs, challenged assumptions, requested corrections, and accepted or rejected release gates.

## Product strategy

### Product principles

1. **Evidence before prediction:** A forecast must show its source, timestamp, and model version.
2. **Assumptions are controls:** Users can change named inputs and see the resulting probability change.
3. **Deterministic code owns calculation:** A versioned function, not an LLM, produces the probability.
4. **AI explains, people decide:** AI explains evidence and uncertainty without recommending a bet.
5. **Reliability is a product feature:** The core workflow remains available when AI, live data, or budget capacity is unavailable.
6. **Governance is part of delivery:** Accessibility, privacy, security, data rights, and trademark checks are release criteria.

### Success model

The measurement plan separates showcase hypotheses from verified engineering and model evidence.

| Layer | Measure | MVP target |
|---|---|---:|
| Vision | Forecast completion after changing an assumption | 60% |
| Adoption | Scenario start | 70% |
| User value | Time to structured forecast | Under 5 minutes |
| Platform | Probability function fidelity | 100% |
| Integrity | Evidence and freshness traceability | 100% |
| Responsible use | No prohibited betting guidance | 100% |
| Cost | Sports-data vendor spend | $0 monthly |
| Cost | Runtime AI spend | No more than $10 monthly |

These product adoption targets remain hypotheses because analytics are intentionally deferred. Model, quality, security, and release results are reported separately as verified outcomes.

## Scope decisions

### Included

- Versioned 2026 Dallas roster and schedule data
- Complete 2025 regular-season player production baselines
- Four matchup-aware opponent production leaders
- Current moneyline, spread, total, and line-status context
- Football-only, market-implied, and market-aware probabilities
- Named scenarios for Dallas and the selected opponent's top producer
- Walk-forward model audit and visible Brier scores
- Structured Runtime AI explanation of drivers, evidence, and uncertainty
- Runtime reliability receipt with model, prompt, contract, evaluation, latency, token, cost, validation, source, and fallback evidence
- Deterministic explanation when AI is unavailable
- Source, freshness, model-version, and responsible-use labels
- Public product, architecture, backlog, measurement, decision, and release artifacts

### Excluded

- Picks, stake sizing, payout claims, sportsbook links, or wager placement
- Bettor ticket or money percentages
- Player medical, contract, private, or nonpublic data
- Paid sports feeds or paid historical odds
- Accounts, saved scenarios, and personal-data persistence
- Official logos, headshots, uniforms, or endorsement claims

## Key decisions and tradeoffs

### 1. Transparent baseline before model complexity

I selected walk-forward Elo as the football baseline and predeclared a 20% football to 80% vig-adjusted market blend. The 2019 to 2023 window informed development, and the 2024 to 2025 window remained the holdout.

**Why:** The approach is reproducible, understandable, and resistant to hindsight storytelling.

**Tradeoff:** A transparent baseline may be less predictive than a complex model, but it makes leakage, assumptions, and limitations easier to audit.

### 2. Per-book vig removal before consensus

The model removes vig within each sportsbook before taking the median Dallas probability.

**Why:** Combining raw moneylines first could produce a distorted market probability.

**Tradeoff:** This requires additional normalization logic, but it protects forecast integrity.

### 3. AI explains but does not invent the probability

The Runtime AI contract requires the versioned probability result, model version, source time, evidence, uncertainty, and educational notice. Semantic validation rejects a changed probability, unsupported evidence, or actionable betting language.

**Why:** AI can select relevant supplied context while deterministic code remains the source of truth. Whether this improves comprehension is still a user-value hypothesis.

**Tradeoff:** More outputs fail closed, but every accepted explanation preserves the product contract.

### 4. Availability over AI dependency

The deterministic explanation is a first-class product state.

**Why:** A quota issue, timeout, budget cutoff, or invalid AI response should not block the user's core job.

**Tradeoff:** The fallback is less conversational, but reliability and cost predictability improve.

### 5. Anonymous exploration over authentication

Accounts and saved scenarios remain out of scope.

**Why:** Authentication does not improve the core showcase job and would add privacy, security, and maintenance scope.

**Tradeoff:** The product cannot personalize or persist scenarios.

### 6. Free data with a bounded market-context claim

The product uses nflverse and The Odds API free tier. Bettor splits were rejected.

**Why:** The $0 boundary keeps the showcase sustainable and avoids inferring Cowboys popularity without licensed evidence.

**Tradeoff:** The product can compare football and market probabilities, but it cannot claim bettor sentiment explains the difference.

## Experience design

The flow turns model transparency into a usable product experience:

1. The visitor selects a Cowboys game.
2. The interface updates Dallas controls and the opponent's four most impactful rostered producers.
3. The visitor reviews football and market sources and timestamps.
4. The visitor changes participation assumptions.
5. The versioned function calculates football-only and market-aware probabilities.
6. The interface compares those results with the vig-adjusted market probability.
7. The product shows named drivers, evidence, uncertainty, model version, and responsible-use language.
8. Runtime AI may explain the result if quota, budget, and validation gates pass.
9. The deterministic explanation preserves the result when AI is unavailable.

The editable [Figma user flow](https://www.figma.com/board/m4Jj2PH2pCWMjcyUFNibyS?utm_source=other&utm_content=edit_in_figjam&oai_id=v1%2FxUmyGVk5KOQTJRulUQKNwQe3yEmxEnoOxDP8Doq1z3TYSWL0h07UaA&request_id=ee641610-369e-4632-a92c-ff043a56fac1) preserves both the original readiness concept and the evolved Market Context Lab. A static Mermaid representation is checked into [Figma Flow](figma-flow.md) so the experience remains reviewable without external access.

## Technical architecture

```mermaid
flowchart LR
    visitor[Visitor] --> ui[React interface]
    ui --> scenario[Scenario API]
    nfl[nflverse snapshot] --> features[Feature builder]
    odds[The Odds API] --> cache[Six-hour D1 cache]
    cache --> features
    scenario --> features
    features --> probability[Versioned probability function]
    probability --> forecast[Structured forecast]
    forecast --> ui
    forecast --> gate[AI cost and policy gate]
    gate --> openai[OpenAI explanation]
    gate --> fallback[Deterministic explanation]
    openai --> validation[Schema and semantic validation]
    validation --> ui
    fallback --> ui
```

### Trust boundaries

- Vendor and OpenAI credentials remain server-side.
- Client-supplied market prices are ignored.
- Odds responses are normalized and cached, not exposed as a standalone feed.
- Request payloads, prompts, output tokens, and timeouts are bounded.
- The AI receives a bounded scenario and cited evidence, not personal data or raw vendor payloads.
- D1 persists normalized odds cache data, refresh coordination, aggregate monthly AI spend, shared request-window counts, and bounded AI-run metadata. It does not store visitor identity, prompts, wagering history, or raw provider payloads.
- Public exploration collects no profile, wagering history, or personal information.

See the full [architecture](architecture.md) for components and data flow.

## Frontier AI system design

### Why use AI

Forecast evidence can be technically accurate but difficult to interpret. This is the intended AI value hypothesis, not an observed user outcome. The deployed closed-set integration reproduces trusted evidence and uses an application-owned summary; it demonstrates contract enforcement. The candidate explores a bounded AI selection of what-changed evidence, with a [comparison protocol](usability-session-kit.md) to test whether it improves understanding of:

- What moved the probability
- Which evidence supports each driver
- How the model and market differ
- What uncertainty or missing evidence should limit confidence

### Why not let AI calculate

A free-form LLM probability would be hard to reproduce, evaluate, version, and audit. The product therefore assigns calculation to deterministic software and explanation to AI.

### Evaluation contract

An accepted AI response must:

1. Match the deterministic probability.
2. Match the model version.
3. Match the source timestamp.
4. Cite supplied evidence.
5. Include material uncertainty.
6. Avoid picks, stakes, payouts, sportsbook links, and other actionable betting guidance.
7. Fall back safely when any check fails.

### Cost and reliability

The system uses a dedicated OpenAI project with a $10 monthly maximum. The application reserves estimated cost before a request, reconciles actual token use, stops AI calls at $9.50, and serves the deterministic explanation afterward.

After billing was enabled, one live OpenAI response completed in AI mode with no fallback. It preserved probability `0.5531549573107291`, forecast model `elo-market-v1.1.0`, source date `2026-07-15`, three drivers, and three uncertainty items. The same seven-criterion evaluator passed all seven checks. The later July four-scenario scorecard and 76-test regression also passed. The public deployment then passed signed-out current-odds and Runtime AI smoke checks.

## Data and model integrity

### Data lineage

The football snapshot inherits source URLs, attribution, and license labels at the snapshot level. Schedule records carry a validation as-of date; player records do not individually carry the complete provenance schema described in the original data spike. A source validation date is not proof of upstream publication time. Candidate source manifests record upstream evidence, retrieval windows, checksums, and validation results with explicit inheritance. See [data provenance](data-provenance.md), the [model card](model-card.md), and the [data freshness policy](data-freshness-policy.md); do not infer per-record provenance fields that are absent from the artifact.

### Model evidence

| Model | Holdout Brier score | Interpretation |
|---|---:|---|
| Football-only Elo | 0.220 | Transparent football baseline |
| Market-aware blend | 0.207 | Improved on football-only Elo |
| Market baseline | 0.206 | Remained marginally stronger than the blend |

The result supports a narrow retrospective conclusion: market context improved the football baseline in these historical rows, but this prototype did not beat the market. Elo is updated walk-forward from completed results. The historical CSV does not preserve archived quote timestamps, so it cannot prove that every market input was available at a fixed pregame lead time. This comparison is not a prospective performance test. See the [model card](model-card.md) for warm-up, development, holdout, and sensitivity boundaries.

## Delivery and governance

### How Codex was used

I used Codex for implementation, testing, code review, documentation, browser validation, and deployment preparation. I constrained that work through:

- Repository-level product and engineering rules
- Narrow, testable tasks
- Explicit file ownership during parallel work
- Automated build, lint, test, and dependency gates
- Specialist technical, release, and UX reviews
- Human approval before credentials, public access, or publication

This is the same product-management pattern I would use with an engineering team: clarify outcomes, define boundaries, create observable acceptance criteria, review evidence, and retain release accountability.

### Release gates

| Gate | Status |
|---|---|
| Product flow | COMPLETE |
| Automated and expert accessibility review | COMPLETE with an explicit no-human-testing boundary |
| AI persona showcase validation | COMPLETE; transparent synthetic evidence, not human research |
| Live odds | COMPLETE |
| Security and privacy | COMPLETE |
| Responsible use | COMPLETE |
| Data rights | ACCEPTED WITH LIMITATIONS |
| Trademark and public content | ACCEPTED WITH LIMITATIONS |
| Runtime AI live response | COMPLETE for the live baseline |
| v1.0.0 hardening regression | COMPLETE |
| Public hosting | COMPLETE |

## Historical July release outcomes

These results belong to the July release evidence. They do not assert that a later branch or dependency audit passed.

1. The release build and lint checks passed.
2. All 76 release automated tests passed.
3. The July dependency audit reported zero vulnerabilities. The September health check subsequently identified high and moderate findings; follow the candidate review for their current disposition.
4. The authenticated release candidate returned five current Dallas events from The Odds API during its pre-publication review. The signed-out production endpoint later returned 17 current NFL events and the interface matched 11 Cowboys games.
5. Successful six-hour cache persistence models 372 credits in a 31-day month, below the free allowance. Upstream and persistence failures remain monitored separately.
6. Market probability is calculated after removing vig within each sportsbook.
7. The 2024 to 2025 holdout reports all three Brier scores in the interface.
8. The July Runtime AI suite passed 12 of 12 expected outcomes across seven criteria and 84 binary checks, including exact evidence, exact uncertainty, and prohibited-advice cases.
9. A four-scenario live scorecard passed four of four Runtime AI and four of four deterministic cases. Runtime AI averaged 3,568 ms and an estimated $0.013118 total with no fallbacks in this bounded sample.
10. The product remains usable through bundled odds and deterministic explanation when an external dependency fails.
11. Desktop and mobile accessibility and overflow checks passed the documented July showcase review.

## What I learned

1. **Trust is an experience, not a disclaimer.** Source, freshness, assumptions, uncertainty, and limitations must appear in the workflow.
2. **The best AI boundary is often narrower than the first idea.** AI added value as an interpreter, while deterministic code remained the calculation authority.
3. **A fallback can be a product capability.** Treating deterministic output as a normal state improved reliability and made cost limits credible.
4. **Vendor constraints shape product design.** Caching, source selection, and scope decisions made the $0 data target achievable.
5. **A negative model conclusion is still a successful product outcome.** Reporting that the prototype did not beat the market demonstrates integrity.
6. **Frontier AI accelerates delivery only when product ownership stays explicit.** Clear constraints, tests, and approvals converted speed into reliable evidence.
7. **Provider portability starts with contracts, not duplicated integrations.** OpenAI powers the deployed explanation path. The deterministic source of truth, bounded tools, structured outputs, evaluations, observability, cost controls, and fallback pattern can transfer to Anthropic or another modern LLM provider after a separate adapter and provider-specific validation.

## Current limitations and next decisions

1. Product adoption targets remain unmeasured because analytics are not implemented. The next flagship evidence opportunity is the five-session voluntary comparison protocol, not an adoption claim.
2. The original owner-approved showcase evidence gate remains complete through AI proxy pretests and transparent synthetic simulations. No human usability testing has been conducted or claimed. The December synthetic comparison was a protocol rehearsal. No human recruitment or sessions have occurred.
3. The forecast is a transparent showcase baseline, not a production wagering model.
4. Historical odds and bettor splits remain outside the free-data scope.
5. Public hosting and the signed-out success-path smoke test were completed on July 30, 2026.
6. Data and trademark limitations remain accepted risks, not legal clearance.

## Artifact index

- [Showcase overview](../README.md)
- [Product brief](product-brief.md)
- [Architecture](architecture.md)
- [Frontier AI architecture](frontier-ai-architecture.md)
- [Runtime AI evaluation](ai-evaluation.md)
- [Live AI scorecard](live-ai-scorecard.md)
- [Synthetic ideal-persona simulations](synthetic-persona-sessions.md)
- [Codex collaboration](codex-collaboration.md)
- [MVP backlog](mvp-backlog.md)
- [Measurement plan](measurement-plan.md)
- [Decision log](decision-log.md)
- [Data and licensing spike](data-licensing-spike.md)
- [Public-use review](public-use-review.md)
- [Release review](release-review.md)
- [Dependabot review](dependabot-review-2026-07-30.md)
- [Figma flow](figma-flow.md)
- [Usability research](usability-research.md)
- [Moderated usability session kit](usability-session-kit.md)
- [Repository launch checklist](repository-launch-checklist.md)
- [Third Party Data and Rights Notice](../NOTICE.md)
- [Security policy](../SECURITY.md)
