# Review Road to Six with Claude Code

Start Claude Code in plan mode at the root of a checkout that includes [AGENTS.md](../AGENTS.md).

```sh
git status -sb
git log -1 --format="%H %T"
claude --permission-mode plan
```

Ask Claude to read `AGENTS.md` first, then type `/review-road-to-six`. The [manual skill](../.agents/skills/review-road-to-six/SKILL.md) asks for a read-only report. It grants no additional tools, permissions, tokens or access to the production site. Claude Code is a development tool. It is separate from the optional explanation provider in the website. Running your own Claude session may use your normal plan or API allowance.

The shared skills live in `.agents/skills/`. Relative links expose the same files in `.claude/skills/`. If the command is missing, check that your checkout preserves symbolic links and ask Claude to read the manual skill directly. Keep review separate from the verification commands below.

## What to verify

- Read [the project audit](showcase-audit-2026-12-23.md) alongside [the 90-second walkthrough](flagship-reviewer-guide.md). Trace the player estimate, recorded scorer and scenario result independently. Check the [player model card](player-projection.md) against real code.
- Inspect the status and timestamp on every receipt. A past deployment cannot certify the current branch. Use the tracked tree to match a Sites release. The dated October fallback is expected to be stale outside its validation window.
- For review, no source credentials, API key, database access or external calls are required. Raw CSVs, local logs and environment files do not belong in the review context.

## Separate verification by a maintainer

The commands below are outside the read-only skill. In a disposable checkout with Node 22.19+ and dependencies installed from the lockfile, they use local data and mocked providers. Tests rebuild `dist/`, so run them after stopping any preview using the same directory.

```sh
npm run typecheck
npm run lint
npm run data:validate
npm run eval
npm run eval:selection
npm test
npm run eval:agent
```

`npm ci` and `npm audit --audit-level=high` require access to the package registry. The optional [archived replay](player-projection.md#reproduce-the-fit) needs matching public source files. Never substitute a live model trial for an offline check. Record exact source, date, results and skipped steps.
