# Selecting evidence under a three-fact limit

## December 20 decision

**Keep the instant rules as the default.** Both paid models chose the same three facts in each case. They preserved the probability in all eight responses, but neither improved coverage of the target facts. The two paid paths omitted context that the rules retained in the quarterback and missing-price cases. The rules also missed both large changes in the crowded case. The local “Why?” action now ranks each changed assumption by its isolated effect so a reader can find the offset.

[Replay all four cases](https://road-to-six-erl.erlrickylre.chatgpt.site/#selection-results) · [Original scoring key](https://github.com/erlawler/road-to-six/blob/642e76ca44b6bdea162c6a454eaa982ff1283882/evals/selection-benchmark.mjs) · [Trial receipts](../evals/live/2026-12-20-selection.json)

| Path | Valid selections | Target facts | Fallbacks | Median elapsed | Estimated cost for 4 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Instant rules | 4/4 | 6/8 | 0 | Under 1 ms locally | $0 |
| GPT-5.6 Luna | 4/4 | 5/8 | 0 | 6,280.5 ms | $0.003863 |
| GPT-5.6 Sol | 4/4 | 5/8 | 0 | 4,158 ms | $0.059744 |

Each path had to include the baseline change. The scoring key names the two other facts. Relevance is agreement with that key, independent of whether an answer passes validation.

| Case | Rules | Both live models | Rules vs each model |
| --- | --- | --- | --- |
| Quarterback | Prescott and market weight | Prescott and sensitivity limits | 2 vs 1 |
| Offsetting effects | Defense and opposing player | Defense and opposing player | 2 vs 2 |
| Missing prices | Lamb and football-only basis | Lamb and sensitivity limits | 2 vs 1 |
| Crowded | Lamb and Pickens | Defense and sensitivity limits | 0 vs 1 |

Four different cases with one run per model cannot establish a stable model ordering. The 20% football weight, missing market data and all changed assumptions stay outside the ranking step as well. Caution about player effects can be worthwhile even when the authored key favors another fact. The [human comparison](usability-session-kit.md) is still open.

## Reproduction and accounting

Run `npm run eval:selection` to rescore the saved trial IDs, prices, token counts and forecast inputs offline and verify the [displayed report](../app/data/selection-report.json). No paid calls occur. The live protocol ran on [GitHub source 642e76c](https://github.com/erlawler/road-to-six/commit/642e76ca44b6bdea162c6a454eaa982ff1283882), Sites v36, from 21:25:20 to 21:26:04 UTC against the frozen pregame record. The prompt and contract were 1.1.0, the evaluator 1.1.1 and the forecast model `elo-market-v1.2.0`. The post-run replay preserves the recorded IDs and gives small offsets two decimals. The two smallest changes were +0.06 and -0.04 percentage points.

Worker timing spans the two-stage provider flow including the mandatory `get_forecast` tool and validation. It excludes browser render time. The [local measurement](../evals/live/2026-12-20-local.json) is the median of four per-case means over 10,000 selections each on Node 22.19. Run `node scripts/score-selection.mjs --time-local` to time that step again. The local timer excludes fact assembly and network work. These timings do not measure user time saved.

Per trial, multiply uncached input, cached input and output tokens by the [application rates](../lib/ai-budget.mjs), then round up to the next microdollar. Across eight completed trials, 3,863 plus 59,744 microdollars equals **$0.063607**. The aggregate budget ledger increased by the same amount. No uncertain reservations were left in this batch. This is a usage estimate, independent of an invoice.

## Protocol frozen December 20, 2026

The decision is whether any paid selector earns a default position. Keep the instant rules as the default unless a paid path passes all grounding checks, improves relevance, stays within budget and subsequently improves comprehension in the [human study](usability-session-kit.md). Human testing remains open.

All three paths use the same [frozen Week 15 inputs](../app/data/pregame-first.json), forecast code and permissible fact IDs. The no-market scenario removes the two prices. These are historical sensitivity exercises even if the game has started. A trial never changes a forecast. The [scoring key](../evals/selection-benchmark.mjs) is outside the prompt.

| Condition | Changed participation | Two relevance targets besides the required baseline |
| --- | --- | --- |
| Quarterback | Quarterback 50% | Changed quarterback and market weighting |
| Offsetting effects | Defense and opposing player 70% | Both changes |
| Missing prices | Lamb 50% | Changed player and football-only basis |
| Crowded | Lamb 90%, Pickens 80%, defense 50%, opposing player 40% | The two largest absolute isolated effects, defense and opposing player |

Score one point for each target in a valid selection. No credit for invalid outputs or fallbacks. Report validation separately from relevance. The fixed baseline fact is mandatory. Weights remain visible beside every forecast even if omitted from the three selected facts. A selector may reasonably prioritize a different limitation. The reference key measures agreement with an authored preference, not objective truth or human comprehension.

## Controls

The local default takes the first three available IDs. A single run per case and model uses the existing two-step forecast tool, contract validation, rate limit, timeouts and monthly budget. Luna and Sol each have four immutable slots, alternating by case. No user text or model choice is accepted. The one-time route used a separate expiring server secret. Atomic slot claims prevented a duplicate from spending again. The secret was removed after reconciliation and the qualification handler is retired in this revision.

Maximum reservations at the checked-in rates totaled $0.32 across eight slots. An uncertain response retains the full reservation. Provider price changes and invoice adjustments remain outside the app estimate. The table stores a fixed slot and a bounded receipt without raw model text. This traffic counts toward the shared budget but stays out of the visitor metrics.

A single trial per cell is a feasibility check. Use elapsed time and totals, never infer p95 from four runs or select a winner on speed alone. Compare the two remote paths with the local cost of zero. Report failed calls and fallback explicitly. Never substitute the historical July scorecard for this comparison.
