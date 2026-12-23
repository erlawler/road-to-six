---
name: review-road-to-six
description: Review the Road to Six changes and evidence for product quality, reliability and release readiness. Return findings only.
disable-model-invocation: true
---

Read `CLAUDE.md`, `AGENTS.md` and `.agents/skills/road-to-six-release-review/SKILL.md`. Apply the release criteria as a reviewer. Keep this task read-only. Do not install packages, build, edit files, run scripts, call network services, access ignored files, commit, publish or run the updater. Do not accept permissions on anyone's behalf.

1. Identify the branch, full commit and tree. Inspect tracked changes and the local diff from `origin/main` if present. If the diff is empty, review the current implementation. Record unavailable comparisons.
2. Trace a player estimate from the verified roster and three prior team games through the ranking, page, dashboard and `compare_players.projection`. Check missing lines, stable ties, byes, kickoff, failed refresh, differing source versions and a verified final. Keep historical production, a workload scenario, a pregame estimate and a game-win probability distinct.
3. Check the NWS allowlist, cache, roof, alert timing and unavailable state. Check that the five authenticated reads do not require owner writes or an AI call. Verify the instant explanation, optional fact selector, spend cutoff, fallback and input restrictions against code and tests.
4. Compare the visible portfolio claims with the dated evidence. Look for false certainty, evaluation leakage, stale documentation, misleading live labels, inaccessible controls and privacy or rights issues. Use `docs/showcase-audit-2026-12-23.md` as a dated starting point, never as proof of a later build.
5. Report severity-ordered findings with file and line, reproducible trigger, impact and suggested remedy. Then state coverage, missing checks, residual risks and a release recommendation. Separate observed results from inferred behavior. When there are no findings, say so and explain which checks were unavailable.
