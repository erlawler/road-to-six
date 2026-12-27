# Road to Six in 90 seconds

[Open the lab](https://road-to-six-erl.erlrickylre.chatgpt.site/) · [Release evidence](../RELEASE_NOTES.md) · [Model card](model-card.md)

| Time | Action | What to look for |
| --- | --- | --- |
| First 20 seconds | [Ask a what-if](https://road-to-six-erl.erlrickylre.chatgpt.site/#ask-scenario). Use the frozen Week 15 practice matchup. Choose “Replay four changes” and then “Why?” | The largest impacts partly cancel. The net movement is -0.04 percentage points. The model weights and assumptions stay visible. |
| Next 20 seconds | [Compare selectors](https://road-to-six-erl.erlrickylre.chatgpt.site/#selection-results). Switch from “Four lineup changes” to “Missing prices”. | The free rule kept the missing-market explanation. All four paid options omitted it. Expand the costs to see why returning just fact IDs cut the Luna estimate by 72%. See the exact [scores, latency and cost](selection-comparison.md). |
| Next 15 seconds | [Check the agent results](https://road-to-six-erl.erlrickylre.chatgpt.site/#agent-results). | See why 12 correct statuses still led to a production fix. [Trace and tests](mcp-agent-evaluation.md). |
| Next 15 seconds | [Inspect the model](https://road-to-six-erl.erlrickylre.chatgpt.site/#model) and the [pregame record](https://road-to-six-erl.erlrickylre.chatgpt.site/#forward-record). | The blend trailed the market in the 544-game backtest. Only separately captured, verified pregame observations count toward the forward evaluation. |
| Final 20 seconds | [Try a contract violation](https://road-to-six-erl.erlrickylre.chatgpt.site/#ai-decisions) and [review the pilot](https://road-to-six-erl.erlrickylre.chatgpt.site/#synthetic-research). | A bad explanation cannot overwrite the forecast. Five AI personas did not establish human comprehension. |

The route above uses stored evidence and local calculations. It requires no paid explanation or sign-in. The model can select facts only when explicitly requested and eligible. This is an unofficial educational project.


## An alternate 60-second player tour

1. Open the [player lab](https://road-to-six-erl.erlrickylre.chatgpt.site/#fantasy) and expand the two rankings. Compare a pregame estimate with the recorded PPR leader. If the game has started, inspect the reason for withholding the estimate.
2. Change carries and target share in the [what-if lab](https://road-to-six-erl.erlrickylre.chatgpt.site/#what-if), then reset. The pregame estimates stay independent.
3. Inspect the [source trace](https://road-to-six-erl.erlrickylre.chatgpt.site/#reliability) and [venue context](https://road-to-six-erl.erlrickylre.chatgpt.site/#game-day). Check the roster week, last successful refresh, roof and forecast window before drawing conclusions.

For engineering review, start with [the audit](showcase-audit-2026-12-23.md), the [PPR model card](player-projection.md) and the [Claude Code guide](claude-code-review.md).
