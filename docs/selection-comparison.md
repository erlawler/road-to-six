# Selecting evidence under a three-fact limit

## December 20 decision

**Show the two largest effects for free.** The original rule filled three slots in control order. It missed two large, opposing changes. I made the instant view use the same calculation as “Why?” when three or more assumptions change. The revised rule found both large changes. It was developed after inspecting these cases. The improvement measures a replay against an authored key. Human comprehension is open.

[Replay all four cases](https://road-to-six-erl.erlrickylre.chatgpt.site/#selection-results) · [Original scoring key](https://github.com/erlawler/road-to-six/blob/642e76ca44b6bdea162c6a454eaa982ff1283882/evals/selection-benchmark.mjs) · [First eight receipts](../evals/live/2026-12-20-selection.json) · [Next eight receipts](../evals/live/2026-12-20-luna.json)

| Path | Valid selections | Target facts | Fallbacks | Median elapsed | Estimated cost for 4 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Instant ranking, retrospective | 4/4 | 8/8 | 0 | Under 1 ms locally | $0 |
| Original order | 4/4 | 6/8 | 0 | Under 1 ms locally | $0 |
| GPT-5.6 Luna, fact IDs only | 4/4 | 5/8 | 0 | 2,329 ms | $0.001088 |
| GPT-6 Luna, full response | 4/4 | 5/8 | 0 | 4,317 ms | $0.001608 |
| GPT-5.6 Luna, full response | 4/4 | 5/8 | 0 | 6,280.5 ms | $0.003863 |
| GPT-5.6 Sol, full response | 4/4 | 5/8 | 0 | 4,158 ms | $0.085380 |

**Keep GPT-5.6 Luna optional and shrink the answer.** All four paid options selected identical facts in every case. Having the model return only IDs reduced the estimated cost of these four Luna explanations by **71.8%**. This also kept the model from returning its own probability, player claims or free text. The server still requires the forecast tool, attaches its exact result and validates the assembled explanation. The smaller response passed every predeclared condition for adoption. GPT-6 Luna was cheaper than the old full response but cost more than the smaller GPT-5.6 Luna response. GPT-6 Luna was evaluated only with the full contract.

Each path had to include the baseline change. The scoring key names the two other facts. Relevance is agreement with that key, independent of whether an answer passes validation.

| Case | Original order | All four paid options | Revised free selection |
| --- | --- | --- | --- |
| Quarterback | Prescott and market weight | Prescott and sensitivity limits | Prescott and market weight |
| Offsetting effects | Defense and opposing player | Defense and opposing player | Defense and opposing player |
| Missing prices | Lamb and football-only basis | Lamb and sensitivity limits | Lamb and football-only basis |
| Crowded | Lamb and Pickens | Defense and sensitivity limits | Opposing player and defense |

Four different cases with one run per configuration cannot establish a stable model ordering. The 20% football weight, missing market data and all changed assumptions stay outside the ranking step as well. Caution about player effects can be worthwhile even when the authored key favors another fact. The [human comparison](usability-session-kit.md) is still open.

## Why the free rule has a limit

The first fact is always the change from baseline. With one or two changed assumptions, the original rule already covers them. Otherwise rank each control by absolute probability change with the other controls at 100%. Keep the control order for ties and if the full scenario, any individual change or any one-control reset reaches the 5% or 95% football limit. The same forecast and market inputs are used throughout. This only selects cards.

[Two offline grids](../tests/instant-ranking.test.mjs) cover nine other scheduled games in the October 29 fixture. Each of the six controls takes four values per grid. To check the ranking independently, reset one displayed assumption at a time while leaving all others as set. Sum the two absolute changes in probability. A larger sum means the highlighted controls move the result more under this test.

| Participation grid | Larger sum | Same sum | Smaller sum | Order kept at a limit |
| --- | ---: | ---: | ---: | ---: |
| 0, 30, 70, 100% | 26,858 | 10,006 | 0 | 2,561 |
| 20, 60, 90, 100% | 28,368 | 8,496 | 0 | 1,099 |

All 73,728 selections passed the evidence check. These synthetic variations share games. They cannot establish forecast accuracy or whether a reader understands more.

## Reproduction and accounting

Run `npm run eval:selection` to rescore the saved trial IDs, prices, token counts and forecast inputs offline and verify the [displayed report](../app/data/selection-report.json). No paid calls occur. The live protocol ran on [GitHub source 642e76c](https://github.com/erlawler/road-to-six/commit/642e76ca44b6bdea162c6a454eaa982ff1283882), Sites v36, from 21:25:20 to 21:26:04 UTC against the frozen pregame record. The prompt and contract were 1.1.0, the evaluator 1.1.1 and the forecast model `elo-market-v1.2.0`. The post-run replay preserves the recorded IDs and gives small offsets two decimals. The two smallest changes were +0.06 and -0.04 percentage points.

Worker timing spans the two-stage provider flow including the mandatory `get_forecast` tool and validation. It excludes browser render time. The [instant ranking measurement](../evals/live/2026-12-20-instant.json) is the median of four per-case means over 10,000 selections each on Node 22.19. The [original timing](../evals/live/2026-12-20-local.json) is preserved. Run `node scripts/score-selection.mjs --time-local` to time that step again. The local timer excludes fact assembly and network work. These timings do not measure user time saved.

## What an explanation costs

| Configuration | Input tokens | Output tokens | Estimated cost per 1,000 |
| --- | ---: | ---: | ---: |
| GPT-5.6 Luna, fact IDs only | 3,520 | 319 | $0.27 |
| GPT-6 Luna, full response | 4,236 | 2,365 | $0.40 |
| GPT-5.6 Luna, full response | 4,236 | 2,512 | $0.97 |
| GPT-5.6 Sol, full response | 4,236 | 2,140 | $21.35 |

The token columns cover four runs each. Multiply each configuration's four-run estimate by 250 for the same mix of 1,000 explanations. Savings on the smaller Luna response equal ($0.003863 minus $0.001088) divided by $0.003863. Median elapsed time fell from 6.28 to 2.33 seconds in this sample. The four paid options each required two provider calls per case. No trial reported a cache read, write or fallback. Projected savings of about $0.69 per 1,000 optional requests are small at low usage. This comparison cannot predict production latency or traffic.

The [follow-up protocol](https://github.com/erlawler/road-to-six/blob/6ec3dd3d247e4da231955d7df9527f8aed65e7db/docs/selection-comparison.md#follow-up-protocol-fixed-before-the-second-run) and scoring criteria were committed before running [Sites v39](https://github.com/erlawler/road-to-six/pull/43). Trials ran from 23:33:03 to 23:33:34 UTC on December 20. The original tool flow used prompt and contract 1.1.0. The IDs-only variant used selection prompt and contract 1.0.0. Both used evaluator 1.1.1. The second run added **$0.002696**. The total across all 16 trials is **$0.091939** using the corrected, rounded estimates.

## Cost correction

The [immutable receipts](../evals/live/2026-12-20-selection.json) recorded **$0.063607**. The original estimate priced Sol at $4 for input and $20 for output per million tokens. Repricing the same 4,236 Sol input and 2,140 output tokens at $5 and $30 gives **$0.085380** for Sol. Luna used 4,236 input and 2,512 output tokens. The combined estimate is $0.0892416 before rounding, or **$0.089243** after rounding up each trial to a microdollar. This adds $0.025636 to the amount counted toward the cutoff. No trial had uncertain usage.

[Rate table](../lib/ai-budget.mjs) `openai-standard-2026-12-20`, USD per million tokens, checked December 20. The published prices support a usage estimate. Provider invoices can differ.

| Source | Input | Cached read | Output | Reservation per explanation |
| --- | ---: | ---: | ---: | ---: |
| [GPT-5.6 Luna](https://developers.openai.com/api/docs/models/gpt-5.6-luna) | $0.20 | $0.02 | $1.20 | $0.025 |
| [GPT-5.6 Sol and alias](https://developers.openai.com/api/docs/models/gpt-5.6-sol) | $5 | $0.50 | $30 | $0.07625 |
| [GPT-5.6 Terra](https://developers.openai.com/api/docs/models/gpt-5.6-terra) | $2 | $0.20 | $12 | $0.0305 |
| [GPT-6 Luna, evaluation only](https://developers.openai.com/api/docs/models/gpt-6-luna) | $0.10 | $0.01 | $0.50 | $0.025 |

Subtract reads and writes from input before pricing ordinary tokens. Price [cache writes](https://developers.openai.com/api/docs/guides/prompt-caching) at 1.25 times input for the standard lifetime or 2.5 times for 12 hours. The app requests no extended lifetime. Sum both steps before rounding. Inconsistent counts keep the conservative reserve. The operator sees metered usage and unverified amounts separately. Together they count toward the $9.50 application cutoff.

## Protocol frozen December 20, 2026

The decision is whether any paid selector earns a default position. Keep the instant rules as the default unless a paid path passes all grounding checks, improves relevance, stays within budget and subsequently improves comprehension in the [human study](usability-session-kit.md). Human testing remains open.

All paths use the same [frozen Week 15 inputs](../app/data/pregame-first.json), forecast code and permissible fact IDs. The no-market scenario removes the two prices. These are historical sensitivity exercises even if the game has started. A trial never changes a forecast. The [scoring key](../evals/selection-benchmark.mjs) is outside the prompt.

| Condition | Changed participation | Two relevance targets besides the required baseline |
| --- | --- | --- |
| Quarterback | Quarterback 50% | Changed quarterback and market weighting |
| Offsetting effects | Defense and opposing player 70% | Both changes |
| Missing prices | Lamb 50% | Changed player and football-only basis |
| Crowded | Lamb 90%, Pickens 80%, defense 50%, opposing player 40% | The two largest absolute isolated effects, defense and opposing player |

Score one point for each target in a valid selection. No credit for invalid outputs or fallbacks. Report validation separately from relevance. The fixed baseline fact is mandatory. Weights remain visible beside every forecast even if omitted from the three selected facts. A selector may reasonably prioritize a different limitation. The reference key measures agreement with an authored preference, not objective truth or human comprehension.

## Controls

The original local rule took the first three IDs. For the two live comparisons, use the same four inputs, relevance key and required forecast tool. Accept only valid evidence. Reject extra fields on the IDs-only path. The server retains the source, drivers, limitations, forecast and canonical language. Invalid, duplicate and missing facts receive no credit. An uncertain response retains the conservative reservation.

Each batch had eight immutable slots, a separate temporary secret, a fixed expiry and atomic single-use claims. The first reserved up to $0.32 under the original rates. The second could reserve at most $0.20. Both counted toward the same monthly cutoff and stayed out of visitor analytics. The final Worker contains neither trial handler. The checked-in records contain bounded facts, version and usage metadata. They omit raw provider text.

The decision rule for changing the response was fixed before the second run. Every case had to pass, keep at least as many target facts individually, reduce total estimated cost and pass the safety checks. The free default remains in place. A broader model change would need evidence at meaningful volume. Keep the [human comparison](usability-session-kit.md) open. Its original stimuli are frozen separately so the free replay cannot silently change the study.
