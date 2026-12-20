# In-season football update operations

This document defines the approved updater workflow. Code being present does not prove the owner connection or schedule is enabled. Confirm the Site's linked task and a successful hosted update before reporting activation.

## Scope and source evidence

Refresh Dallas Cowboys record, actual completed scores, remaining games, confirmed next kickoff, roster evidence, serving ratings, default scenario, and visible verification/failure state. Preserve the model, current-season player-stat labels, public viewing, $9.50 application cutoff, and existing provider configuration. Do not call `/api/forecast` or `/api/odds`, use paid feeds, change billing, or broaden permissions.

Approved sources are fixed in `lib/football-sources.mjs`: nflverse games at a resolved commit, its weekly roster release and current-season statistics release, the official Cowboys schedule, and the official NFL Cowboys record. Downloads have time and byte limits. Compare published digests, preserve retrieval/publication times and checksums, reconcile every Cowboys final and kickoff, then apply the shared snapshot validator with the actual time. Missing or conflicting source facts fail closed. Season rollover beyond the deployed supported season requires an explicit model/source review.

GitHub metadata comes from the repository's public commit Atom feed and release asset pages. This removes reliance on the anonymous REST metadata requests that returned HTTP 403 in the hosted updater. The first commit entry pins the games download to a full revision. Strict release parsing binds the exact CSV link to its published SHA-256 digest and publication time. Asset `sourcePublishedAt` records that publication time; `sourceUpdatedAt` uses the downloaded file's `Last-Modified` header, with `timestampBasis` recorded explicitly. A missing timestamp, checksum mismatch, duplicate asset, or changed page structure blocks publication. Metadata remains capped at 3 MB, downloads at 16 MB, official pages at 2 MB, and every request at 25 seconds. Public HTML structure is an external maintenance dependency; changes must be reviewed rather than accepted with weaker validation.

## Hosted access and data operations

Use this existing Site's provisioned private MCP plugin through its connected owner OAuth identity. Reopen the linked Site to verify its identity, current version, public audience, and installed connection. Use the platform-returned connection details unchanged. Never put tokens in the task prompt, source files, or logs. The owner allowlist is the server-only `FOOTBALL_UPDATER_OWNER_EMAIL` setting, derived from the confirmed Site owner. Service access without a user identity cannot authorize writes on this public Site.

The tools are:

- `football_update_status`: authenticated, owner-only readback of verification status and season facts.
- `refresh_football`: authenticated, owner-only refresh from fixed sources with no arguments. It cannot accept arbitrary data, URLs, SQL, or configuration changes.

The shared D1 lease prevents overlapping work. Repeated calls within one hour do not refetch sources. A successful candidate replaces the complete payload atomically and returns `published`, its data version, and whether football content changed materially. A timestamp-only recheck returns no material change. If a call reports `already_checked_or_running`, inspect status; do not claim a new update occurred or repeatedly bypass the cooldown. The last successful payload and verified timestamp remain unchanged after a failed source validation. An ambiguous publication/readback must be reported as unverified.

## Each scheduled run

1. Reopen the linked Road to Six Site through Sites and confirm the same identity and connection. This document is retrievable from `https://github.com/erlawler/road-to-six/blob/main/docs/weekly-football-updates.md`; use the connected GitHub source reader if necessary. No local checkout is required.
2. Call the connected `football_update_status` tool, then `refresh_football` once. These use the owner's authorized OAuth connection. Never substitute an anonymous request or invent identity headers.
3. Read status again. Compare the resulting data version, successful-update time, record, final count/scores, remaining count, next matchup, and official verification time. Read the public `/api/football` endpoint and page when supported and confirm they show that version and evidence. A stored update is incomplete until readback succeeds.
4. Notify Eric privately for a new or persistent failure, including any source conflict. Keep routine successful checks silent. Never pause or disable the task because a source lags. Preserve the last good evidence and let the next daily run retry.
5. Keep the existing monthly health check unchanged. Do not create additional schedules, new credentials, or unrelated changes during routine runs.

## Schedule and activation

The existing Site-linked task checks daily at 08:00 `America/Chicago` from December 16, 2026 through January 15, 2027, including a correction window after Week 18. Keep the public site accessible afterward. This does not extend the regular-season model to the playoffs. A delayed feed can still postpone a final.

Reuse the existing owner connection and linked task. Verify the timezone, enabled state, linkage and next scheduled occurrence independently of a successful hosted refresh. A saved schedule alone is not evidence of execution.

## Validation and fallback

### December 15 regular-season closeout

When the only remaining kickoff is officially TBD for Week 18, save the 16 verified results but offer no forecast for that game. A started game without a verified final still blocks publication. During one pending result a later confirmed matchup may be explored locally with recent verified ratings only. Exclude live and saved market data and AI from this preview. After 17 verified finals keep results and historical replay available.

### December 15 game-week roster repair

The [December 7 official gamebook](https://static.www.nfl.com/image/upload/v1796730531/gamecenter/ac207eae-4feb-11f1-abca-2c54536568a9.pdf) lists Jake Ferguson as inactive for Week 13. The [Cowboys schedule](https://www.dallascowboys.com/schedule/) shows a Week 14 bye. An inactive row in the latest eligible Dallas roster is not a missing row or a forecast of Week 15 availability.

For a context-only card, `INA` retains current-season totals with the Dallas roster week on the label. `RES` remains non-active. Neither status enters the active usage pool. The four named scenario players still require `ACT`. Missing, ambiguous or unsupported entries still stop publication; the owner error identifies the affected featured names. The writer, source list, hourly cooldown, scheduled cadence and last-good protections are unchanged. Verify the published data version separately from code deployment.

### December 14 verification and replay

The schedule verifier accepts both FINAL and FINAL/OT, including split markup. It still rejects unknown labels, missing feed results, conflicting scores, incorrect outcomes and record mismatches. The parser keeps only needed fields, checks widths including discarded fields, and verifies the schedule during a single build. The latest started roster week is required per team at that team's kickoff. A confirmed reserve may appear only as a non-active context card. Missing records and inactive named scenario inputs still block publication.

On first render use the request clock, not the old review time. A historical replay is always available at /#replay. Only three Dallas home games are sent from the dated 544-game backtest. Their historical market quote times are unknown. The replay is independent of the live forecast, odds service and AI. The football reader checks a version tag that includes refresh failures and freshness even when football results are unchanged. These changes do not activate scheduling or certify a hosted refresh.

### October 29 roster coverage repair

The October 28 refresh failed because the builder selected one league-wide roster week. Washington and Jacksonville had week 7 byes and no week 7 release rows, so their four-player cards became empty and the complete-snapshot gate correctly blocked publication. The repaired builder selects each team's latest eligible roster and checks it against that team's latest scheduled game week. It permits an older week only when schedule coverage supports it. Missing non-bye team coverage, same-week stable-ID conflicts, and absent current-season statistics still fail closed. Newer transfer and inactive records supersede older active records.

A second boundary defect advanced the eligible roster week at UTC midnight on the first game date. Runtime selection now uses the actual Eastern kickoff instant and exact review time. October 29 before the Thursday kickoff therefore remains eligible roster week 7. Date-only historical CLI runs retain an explicit end-of-date cutoff.

The repaired local free-source retrieval passed at `2026-10-29T01:28:01.988Z`, producing `nflverse-2026-10-29-2f49ecb3140a`. The bundled fallback, source manifest, and historical evaluation artifact were rebuilt from checksum-matching input bytes and validated against the current clock at `2026-10-29T01:29:56.942Z`. The 544-game 2024 to 2025 holdout and model parameters are unchanged. This local evidence does not establish a hosted data publication. Preserve the existing one-hour cooldown and verify the owner tool's subsequent publication and public readback separately.

The bundled JSON is a dated recovery artifact; CI validates its consistency as of its recorded verification time. Runtime refresh validation always uses the actual current time. Both paths use the same ingestion and validation functions. Public API and UI expose failed/unavailable state without replacing good data with partial input or advancing successful timestamps. Scenarios pause for missing finals, unconfirmed kickoffs, expired reviews, or failed reads; player totals use the selected season only and never establish game-day availability.

Tests cover official source disagreement, final/bye/TBD behavior, precise weekly freshness, atomic SQLite writes, overlapping calls, idempotency, expired leases, failed-source retention, unavailable storage, owner authorization, and matching server-rendered/public-reader data. Complete the repository release checks and security audit before publication. A new owner or authorization policy requires a separate review and connection verification.
