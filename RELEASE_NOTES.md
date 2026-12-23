# Road to Six release record

## December 23, 2026 | Weekly player estimates and review handoff

- [Compare projected PPR leaders](https://road-to-six-erl.erlrickylre.chatgpt.site/#fantasy) for the verified game. The [model card](docs/player-projection.md) gives the held-out errors, recent-average baseline, eligibility, limits and reproduction steps. Historical leaders and scenario math remain separate.
- The five authenticated evidence tools keep their names. A verified final now clears the matchup. Stored content is checked before use and the next valid owner refresh can repair a failed integrity check.
- The weather registry covers every U.S. stadium on the 2026 Dallas schedule. Rio is outside NWS coverage. Bulletin expiry and the event end have distinct labels.
- The [audit](docs/showcase-audit-2026-12-23.md) and [Claude Code guide](docs/claude-code-review.md) distinguish release gates from measured outcomes. No credential, paid tier, database migration or schedule change is required. A rollback can restore the previous application version without rewriting football data.

## December 21, 2026 | Fact selection reliability

- Both compact steps require a completed response. A token limit, incomplete result, refusal or unreadable JSON causes a local fallback and a distinct reason. The server counts usage first and never retries a failed selection.
- The GPT-6 Luna evaluation requests no extra reasoning on either step. The existing 300-token cap, mandatory tool and strict fact IDs remain in force. GPT-6 Luna stays outside the visitor allowlist. The instant ranking and optional GPT-5.6 Luna remain available.
- The [expanded comparison](evals/luna-reliability.mjs) fixes 20 scenarios and balances four request configurations. [Protocol and scoring](docs/ai-evaluation.md#compact-response-checks). Prior scorecards retain their original scope.
- No schema or audience changes are required. If the check causes unexpected fallbacks, keep deterministic explanations available and disable paid calls pending investigation. Preserve the ledger and never restore an experimental route or credential.

## December 20, 2026 | Lower-cost optional explanations

**Keep the free ranking first.** All 16 paid trials preserved the calculated forecast. Four paid configurations selected the same five of eight target facts. The free rule selected six and the revised ranking selected eight on replay. The revised rule was developed after reviewing those examples. No human outcome is inferred.

- [Replay all four scenarios](https://road-to-six-erl.erlrickylre.chatgpt.site/#selection-results). Expand the costs to compare the three models, including the original and shorter GPT-5.6 Luna responses.
- [Review the eight follow-up trials](evals/live/2026-12-20-luna.json). Returning only fact IDs cut the estimated cost of four Luna explanations from $0.003863 to $0.001088, down 71.8%. Median elapsed time went from 6.28 to 2.33 seconds. Each option ran once per case. These are sample results.
- The first eight trials cost an estimated $0.089243 at corrected rates. The next eight added $0.002696. All 16 totaled **$0.091939** after per-trial rounding. [Calculation, limits and sources](docs/selection-comparison.md).
- The mandatory forecast tool stays in place. GPT-5.6 Luna uses a strict IDs-only response, with a 300-token limit on each step. The server supplies the original forecast, drivers, uncertainty, timestamp, summary and disclaimer. Invalid selections fall back locally. GPT-6 Luna remains evaluation only.
- Both one-time comparison routes are absent from the final Worker. The shared budget and visitor access are unchanged. To revert the smaller response, restore the full GPT-5.6 Luna contract with the corrected prices, current accounting fields and both trial handlers disabled. Preserve the stored ledger and trial receipts.

### Free ranking and cost controls

- The instant view highlights the two largest individual effects for crowded scenarios. It keeps control order when a probability limit makes the order unreliable. Across [73,728 scenario variations](docs/selection-comparison.md), the displayed changes matched or improved the original sensitivity coverage.
- Unchanged scenarios skip model, odds and reservation work on the server. GPT-5.6 Luna remains optional. No forecast weights, data sources or access levels changed.
- The [standard rates](docs/selection-comparison.md#cost-correction) correct Sol and its alias, price cache writes and keep the original eight receipts auditable. The operator breakdown separates reported usage from outstanding reserves. Both count toward $9.50.
- Apply the additive [accounting fields](drizzle/0006_ai_cost_basis.sql) before deploying the Worker. The one-time historical adjustment requires all eight matching receipts. Keep these fields on rollback and retain the original receipts. If a release check fails, disable the temporary comparison, preserve the cutoff and serve the local explanation.

## December 20, 2026 | Scenario explorer and AI evaluation

[Open the lab](https://road-to-six-erl.erlrickylre.chatgpt.site/) · [90-second guide](docs/flagship-reviewer-guide.md) · [Evaluation release](https://github.com/erlawler/road-to-six/pull/41) · [Link and storage verification](https://github.com/erlawler/road-to-six/pull/42)

**Product decision.** Keep the instant explanation as the default. Both live models passed the forecast contract but fell one fact short of the free rule on a small, predeclared relevance key. The local explanation now shows the largest offsetting changes. Human comprehension remains unmeasured.

### What changed for visitors

- [Ask a what-if](https://road-to-six-erl.erlrickylre.chatgpt.site/#ask-scenario) with one or more of six participation controls. Follow up with “Why?” or “Compare without market”. The browser rejects ambiguous clauses together, calls the same probability function and keeps question text local. A frozen Week 15 practice matchup works even when current data are unavailable.
- [Compare the selectors](https://road-to-six-erl.erlrickylre.chatgpt.site/#selection-results) on identical inputs. Inspect the facts each selected and omitted, validation, latency and estimated cost. No provider call is needed to replay the evidence. Small net changes use extra precision so -0.04 points no longer appears as negative zero.
- [Inspect agent behavior](docs/mcp-agent-evaluation.md). A blocked matchup now clears the game itself, including nested data. Source failures, a bye and pending results cannot expose a replacement opponent.
- [Check reliability](https://road-to-six-erl.erlrickylre.chatgpt.site/#reliability). The preceding seven days show admitted explanation outcomes, fallbacks, median time and p95 when a day has at least 30 attempts. Aggregate operating cost is restricted to authenticated operators. Simulated checks, visitor requests and qualification trials are separate.
- [Follow the pregame record](docs/prospective-forecast.md). The first entry was captured at 20:47:17 UTC, committed at 20:49:35 UTC and scheduled for 21:25 UTC. It was unscored at release review. Later eligible owner refreshes can append a first observation and settle only matching verified finals.

### Evidence for the decision

| Slice | Observed result | Limitation |
| --- | --- | --- |
| [Forecast replay](docs/model-card.md) | In 544 matched games, Brier scores were 0.2205 for football, 0.2068 for the blend and 0.2059 for the market. Lower is better. | Quotes lack precise historical times. The market baseline beat the blend. |
| [Live comparison](docs/selection-comparison.md) | Eight valid model runs, no fallback, $0.089243 at corrected rates. Original estimate $0.063607. Revised free ranking 8/8 on replay, up from 6/8. Luna and Sol each 5/8. | One run per case and model. Four scenarios do not establish a general ordering. |
| [Agent evaluation](docs/mcp-agent-evaluation.md) | 12 guided public reads. Five blocked results retained game metadata. The revised Worker passed 48 offline calls in eight conditions. | A guided tool test does not measure independent plan selection. |
| [AI contract](docs/ai-evaluation.md) | 17 expected outcomes, including 15 adverse cases. Eight criteria per case, 136 binary checks. | The pass condition includes detecting the intended failures. |
| [Reliability simulation](app/data/reliability-report.json) | 52 synthetic controls passed with zero paid calls. | No claim of uptime or general model quality. |
| [Study materials](docs/usability-session-kit.md) | Two paired tasks use the validated December selections. No people have been tested. | Five-person comparison remains open, separate from the [AI persona pilot](docs/showcase-case-study.md). |

### Source, release and rollback

GitHub and Sites use separate commit histories. The release check compares tracked Git trees. A local commit, merged PR or saved Sites version alone cannot establish production.

| Milestone | GitHub | Sites | Verification |
| --- | --- | --- | --- |
| Initial public baseline | GitHub lagged at `c27aba4` | v33, `694e4bed` | December 17 publication |
| Reconciled snapshot | [64ca2da](https://github.com/erlawler/road-to-six/commit/64ca2da39365ed77969cdf4fc1c2493d355fc9ef) | v34, `76bb4cc4` | December 19 source save only. Identical tree `e0859c65`. |
| Qualification | [#39](https://github.com/erlawler/road-to-six/pull/39), `846ecf2` | v35, `b79b9b41` | Tree `49062cfd`. Deployment succeeded at 21:18 UTC. First comparison request stopped before provider use. |
| Empty-body handling | [#40](https://github.com/erlawler/road-to-six/pull/40), `642e76c` | v36, `adf60db3` | Tree `640bcc99`. Deployment succeeded at 21:25 UTC. Eight fixed trials reconciled. Temporary secret removed from configuration. |
| Scenario explorer, final report and retirement of the one-time route | [#41](https://github.com/erlawler/road-to-six/pull/41), `b576e9b` | v37, `38973b19` | Tree `fd7fd5da`. Deployment succeeded at 21:48 UTC. All 307 tests passed. The public home and dashboard returned 200, the retired handler 404. |
| Direct evidence links and pregame storage | [Verification in #42](https://github.com/erlawler/road-to-six/pull/42) | See the linked deployment record | The new empty table is provisioned with the app, preserving any existing observations. Incoming links realign once when evidence loads unless the reader interacts. |
| Free ranking, cost correction and follow-up trials | [#43](https://github.com/erlawler/road-to-six/pull/43), `6ec3dd3` | v39, `c65d0713` | Tree `2b29acf6`. Deployment succeeded at 23:32 UTC. All 325 tests passed. The original eight receipts stayed intact and all eight new trials reconciled. |
| Optional IDs-only selection and trial retirement | [Release verification](https://github.com/erlawler/road-to-six/pulls?q=is%3Apr+head%3Acodex%2Fluna-results-2026-12-20) | See the merged release record | The release record compares the Git trees and checks public status, model comparison, trial retirement and the projected costs. |

The six v37 readbacks at 21:48 UTC returned the expected pending-final state. No residual game object remained in any of the five blocked responses. The dashboard kept the frozen pregame observation separate from newly captured games. Mobile review identified a layout shift while runtime evidence loaded. The follow-up above covers that finding and the previously uninitialized observation store.

The forecast model stays `elo-market-v1.2.0`. GPT-5.6 Luna uses selection prompt and contract 1.0.0. The full response prompt and contract stay at 1.1.0. Both use evaluator 1.1.1. The application cutoff stays at $9.50 against the $10 monthly budget. Owner-only updater and budget controls remain separate. No additional access, telemetry or schedule is needed.

For local validation, use Node 22.19 or newer with `npm ci`. Run `npm run typecheck`, `npm run lint`, `npm run data:validate`, `npm run eval`, `npm run eval:selection`, `npm test`, `npm run eval:agent`, `npm run build` and `npm audit --audit-level=high`. The test command builds the Worker. The agent check expects this build. The paid experiment cannot be rerun via the retired route.

Stop publication for a changed probability, stale matchup used as current, unsupported data claim, failed gate, lost authorization boundary or increased spend authority. For a regression, restore the last verified application tree with the comparison binding absent, preserve stored football state and ledger history, and repeat public readback. Never restore an experimental credential. Review any new release independently of the historical gates.

### Earlier evidence

The [July review](docs/release-review.md) and [September candidate](docs/flagship-candidate-2026-09-07.md) are archived. The existing v1.0.0 GitHub tag identifies the July package.

## July 2026 archive

### Road to Six 1.0.0

**Historical release notes:** The checks and hosting versions below describe the July 2026 release. The September flagship candidate was undeployed at review and has [separate release notes and validation](docs/flagship-candidate-2026-09-07.md).

**Prepared:** July 27, 2026
**Release state:** Public on GitHub and Sites
**Public hosting:** Published at [Road to Six](https://road-to-six-erl.erlrickylre.chatgpt.site)
**Git tag and GitHub release:** Created

Road to Six 1.0.0 is an evidence-grounded technical product management and frontier AI skills showcase. It combines actual football evidence, current market context, a transparent forecast, and governed Runtime AI without turning the experience into betting advice.

## New capabilities

- **Explore weekly matchups:** Select a Dallas game and compare featured Dallas players with the selected opponent's four highest 2025 PPR producers who remain on its active 2026 roster.
- **Run named scenarios:** Adjust Dallas and opponent participation assumptions and see the deterministic probability update.
- **Inspect the evidence:** Compare football-only, market-implied, and market-aware probabilities with source freshness, model version, and uncertainty.
- **Audit the model:** Review a 544-game walk-forward holdout and the honest finding that the market-aware baseline improved on football-only Elo but did not outperform the market baseline.
- **Request a grounded explanation:** Runtime AI explains the existing probability, drivers, evidence, and uncertainty. It cannot change the calculated number or recommend a bet.
- **Review the reliability receipt:** Inspect model, prompt, output contract, evaluation version, latency, token use, estimated cost, validation status, source freshness, and fallback reason.

## Product improvements

- **More accurate positioning:** Market Context Lab replaces Market Bias Lab. Bias remains an unvalidated hypothesis because bettor-split data is intentionally excluded.
- **Clearer model language:** The audit now describes what is measured without using a contrast-template headline.
- **Safer operations:** External calls are bounded by one atomic pre-work request check, payload validation, an atomic D1 odds-refresh lease, an approved-model allowlist, the $9.50 AI cutoff, closed-set explanation output, and deterministic fallback.
- **Stronger showcase evidence:** Release notes, usability research structure, owner-feedback traceability, a static repository user flow, and a launch checklist make product decisions easier to review.

## Verified release evidence

- Live odds returned normalized Dallas market data through the server-side integration.
- A live Runtime AI response returned HTTP 200 in AI mode with no fallback and preserved probability `0.5531549573107291`.
- The live response identified forecast model `elo-market-v1.1.0`, source date `2026-07-15`, three drivers, and three uncertainty items.
- The same seven-criterion evaluator passed all seven live checks.
- A four-scenario live scorecard passed four of four Runtime AI cases and four of four deterministic cases. Runtime AI averaged 3,568 ms and an estimated $0.013118 total across the bounded sample, with no fallbacks.
- Offline AI evaluation passed 12 of 12 expected outcomes across 84 binary checks.
- The production build, lint, 76 automated tests, and dependency audit passed.
- The product preserves deterministic forecast and explanation behavior when AI is unavailable.
- The July 30 signed-out production smoke test returned HTTP 200 without authentication, refreshed 17 current events from The Odds API, matched 11 Cowboys games, applied the current Week 2 market, and completed a validated Runtime AI explanation with no fallback.
- The public Runtime AI receipt passed with `gpt-5.6-luna`, 5,584 ms latency, 649 input tokens, 370 output tokens, and an estimated request cost of $0.0030.
- Public security headers, source links, social metadata, input rejection, and zero browser-console errors were verified.

## Important limitations

- This is an unofficial educational analytics project, not a betting service or recommendation.
- The prototype does not prove Cowboys popularity or market bias.
- Free data constraints limit historical market depth and refresh frequency.
- Runtime AI quality is bounded by the supplied evidence and evaluation contract.
- Data-rights and trademark review records accepted product limitations, not legal clearance.
- The showcase evidence gate is complete through five labeled AI proxy and expert pretests, five transparent synthetic ideal-persona simulations, owner review, and repository validation. These artifacts are not human research, and the release makes no claim of human usability testing or validation. Moderated human research is optional future work.
- Sites version 13 contains the exact `v1.0.0` release commit and is publicly available. The signed-out production smoke test passed. Public access does not change the documented data-rights, trademark, responsible-use, model, or AI-evidence boundaries.

## Review path

1. Read the [showcase case study](docs/showcase-case-study.md).
2. Run the scenario and inspect the AI reliability receipt.
3. Review the [model and AI evaluation](docs/ai-evaluation.md).
4. Inspect the [decision log](docs/decision-log.md) and [release review](docs/release-review.md).
5. Review the [repository launch checklist](docs/repository-launch-checklist.md) for publication evidence and remaining post-launch work.
