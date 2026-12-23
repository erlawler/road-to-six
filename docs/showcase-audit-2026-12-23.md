# Road to Six review | December 23, 2026

**Decision.** Advance the educational showcase to independent review. Keep the free calculation first. Show visitors how to inspect assumptions, how often an estimate missed in replay and when evidence is insufficient. Reserve judgments about reader benefit, prospective performance and the value of paid explanations until there is evidence.

[Product walkthrough](flagship-reviewer-guide.md) · [Player lab](https://road-to-six-erl.erlrickylre.chatgpt.site/#fantasy) · [Reliability](https://road-to-six-erl.erlrickylre.chatgpt.site/#reliability) · [Claude Code review](claude-code-review.md)

## Release findings

| Priority | Finding and impact | Resolution in this change |
|---|---|---|
| High | Historical scores and workload scenarios did not answer who is projected to lead this week. Ranking partial or fabricated inputs could mislead readers. | [RT6-PPR-1](player-projection.md) ranks qualified players on both teams, discloses exclusions, roster week and all ties, compares with a simple average and expires at the first source deadline or kickoff. Recorded leaders, scenario arithmetic and the game model remain separate. |
| High | A stored player row could disappear after validation. A late weather response or a verified final could leave a consumer with the wrong game. | [Snapshot reads](../lib/football-store.mjs) verify the saved material digest. Damaged rows require fresh validation, while database read errors block publication. [Matchup checks](../lib/source-health.mjs) clear unavailable games. [Dashboard reads](../worker/showcase.ts) check again after asynchronous work. |
| Medium | Three reviewed venues left other U.S. road games unsupported. A bulletin can expire before the weather event ends. | [Weather](../lib/game-weather.mjs) covers all nine domestic stadiums in the 2026 Dallas regular season, representing 16 games. It separates bulletin expiry and event end, validates the kickoff hour, identifies roof uncertainty and omits weather adjustments. Rio is outside NWS coverage. |
| Medium | A deep link could stop under the header, a hovered link could lose contrast and a failed refresh could arrive between two reads. | The page aligns anchors, preserves focus, respects navigation interruptions and suppresses current rankings on a newer failed refresh or a conflicting dashboard read. Scenarios reset to full precision. |
| Review | The authenticated tool catalog and project entry point were unclear. | The five names remain stable. Read the nested projection status separately. [CLAUDE.md](../CLAUDE.md) imports the shared rules and supplies a manual, read-only [review command](../.claude/skills/review-road-to-six/SKILL.md). |

## Observations and their limits

**Production baseline, 04:23 UTC.** Sites version 44, source `cc6fc82cd472772b98442bace6eb321b89688e31` and [GitHub main](https://github.com/erlawler/road-to-six/commit/2a5df47700481872aee23d445dc2ed9df583272f) had the same tree, `f5fad1971331ef0daa47e9c9089a6f21bd4b81bf`. They are separate repositories. Compare the final candidate tree and deployment receipt before attributing a change to production. See [release notes](../RELEASE_NOTES.md).

- The authenticated owner status and public snapshot agreed on `nflverse-2026-12-22-7ad26fc83310`. The last successful check on December 22 finished at 13:59:47 UTC in 1,383 ms. The saved digest matched the recomputed content. Coverage included 17 games, 8 featured players, 14 opponents, 56 opponent leaders and 15 usage teams. Dallas was 5-9 entering Week 16 against Jacksonville on December 27 at 7:20 p.m. Central. The [current public snapshot](https://road-to-six-erl.erlrickylre.chatgpt.site/api/football) changes over time.
- The linked [daily update](weekly-football-updates.md) was enabled for 08:00 America/Chicago through January 15, 2027. This audit did not trigger a refresh or change the schedule. The [nflverse update schedule](https://nflreadr.nflverse.com/articles/nflverse_data_schedule.html) allows later corrections. A saved schedule cannot guarantee an execution.
- The five authenticated reads succeeded, including both team choices for `get_player_usage`. Tool reads are deterministic. The [December 20 evaluation](mcp-agent-evaluation.md) recorded 12 expected statuses but exposed five responses with misleading residual game data. Those dated results remain separate from the repaired Worker suite. Anonymous MCP requests should still receive HTTP 401. Public browser exploration remains anonymous.
- The seven-day ledger at 04:23 UTC showed two validated AI responses, zero fallbacks and 7,478 ms mean latency. That sample cannot support a latency percentile, uptime promise or quality claim. The [pregame game-model record](prospective-forecast.md) had two frozen games and one result. It cannot establish live player accuracy.
- The 52 simulated reliability checks and the 17 explanation-contract cases with 136 binary evaluations use controlled inputs. The [selector experiment](selection-comparison.md) is dated evidence. No new paid AI or odds request was made. The application cutoff remains $9.50 against a planned $10 monthly cap. Provider billing settings were outside this read-only audit.

**Candidate against the verified snapshot.** The model ranked 11 of 13 Dallas and 15 of 16 Jacksonville active-roster players at the four eligible positions. Dak Prescott led Dallas at 18.9 projected PPR points and Jakobi Meyers led Jacksonville at 12.9. The inputs included Dallas Weeks 12, 13 and 15 around its bye and Jacksonville Weeks 13, 14 and 15. Week 15 was the latest eligible roster. A newer preliminary Week 16 export changed membership but left these two leaders unchanged in a separate check. The roster cutoff advances only after the league's first kickoff that week. These estimates do not certify availability.

The [model card](player-projection.md) documents the 2024 fit, the held-out 2025 replay, the baseline and input hashes. An independent calculation reproduced the featured estimates and replay totals. RT6-PPR-1 selected a leading scorer in 138 of 448 team games, compared with 129 for the recent mean. The featured player's average absolute error was 7.23 PPR points. Retrospective data can contain corrections. Track future estimates before making performance claims.

**Weather checks.** The [2026 schedule](https://www.nfl.com/schedules/2026/by-team/dallas-cowboys) and fixed registry were checked together. Eight live [NWS point lookups](https://www.weather.gov/documentation/services-web-api) returned a matching time zone and grid. SoFi timed out twice during this check. Automated venue tests include SoFi. The published Week 16 matchup was at AT&T Stadium with a retractable roof and unknown game-day position. Active alerts describe the time of the check. Never infer conditions inside the stadium.

## Rollout checks

The first release of this change, version 45, went live at 05:03 UTC. Its first public dashboard response retained the earlier schema while the authenticated comparison already returned the new rankings. At 05:04:17 UTC the full public comparison matched the tool and a fresh calculation over the saved snapshot. The follow-up check compares the model, matchup, rankings and leaders before combining dashboard results with the page. This handles mixed releases even if their football data versions are identical.

CodeQL flagged unescaped periods in a test for archive URLs. The follow-up test checks all five URLs exactly. The live model also requires the approved season-stat URL and the exact schedule commit path. The alert was in a test, separate from runtime fetching.

## Release controls

- Desktop, tablet and phone checks covered widths of 1280, 768, 390 and 320 pixels. Checked labels, focus, Escape, sticky navigation, interrupted links, repeated reads, expanded rankings and scoring. Tested blank and out-of-range inputs, repeated edits, scoring changes and exact reset. Simulated failed and dated snapshots locally, checked the forecast anchor and recovered without writing to production. This does not certify screen-reader usability.
- The [product brief](product-brief.md) scores impact 5, effort 2, debt 3 and urgency 5. The total of 15/20 clears the unchanged 12-point threshold. Keep the unofficial disclaimer, zero-cost sources, [attribution](data-provenance.md), original artwork and responsible-use limits. The model uses no FantasyPros, FTN, medical data or player images.
- Check the [verification commands](claude-code-review.md#separate-verification-by-a-maintainer) on the exact tree. Review the CI, dependency audit and CodeQL results in the draft review. Confirm the deployed version, public URL, authenticated reads, anonymous boundary and unchanged task independently. Do not count an offline test as a production observation.
- If a release regresses, restore the previous application version through Sites, retain the verified football state, then check the public page and authenticated status. No schema change, permission grant, new updater or paid trial is needed.

## What remains to learn

The owner can use the [usability session kit](usability-session-kit.md) to test whether readers can distinguish estimates, past scores and workload scenarios, explain why an answer was withheld and find the source. The [measurement plan](measurement-plan.md) separates those questions from system checks. Broader seasons or venues require a new source review. A paid explanation needs evidence of reader benefit before any expansion.
