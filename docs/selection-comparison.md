# Selecting evidence under a three-fact limit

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

The local default takes the first three available IDs. A single run per case and model uses the existing two-step forecast tool, contract validation, rate limit, timeouts and monthly budget. Luna and Sol each have four immutable slots, alternating by case. No user text or model choice is accepted. The one-time route requires a separate expiring server secret. Claims are atomic before paid work. An in-flight duplicate cannot spend again and completed receipts are reusable.

Maximum reservations at the checked-in rates total $0.32 across eight slots, below the $1 experiment ceiling. An uncertain response retains the full reservation. Provider price changes and invoice adjustments remain outside the app estimate. The table stores a fixed slot and a bounded receipt without raw model text. This traffic counts toward the shared budget but stays out of the visitor metrics.

A single trial per cell is a feasibility check. Use elapsed time and totals, never infer p95 from four runs or select a winner on speed alone. Compare the two remote paths with the local cost of zero. Report failed calls and fallback explicitly. Never substitute the historical July scorecard for this comparison.
