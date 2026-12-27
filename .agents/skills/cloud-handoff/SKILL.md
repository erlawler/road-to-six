---
name: cloud-handoff
description: Check a GitHub handoff between Codex and Claude Code, including the branch, commit, pull request and work that still exists only in one checkout.
disable-model-invocation: true
---

# Check a handoff

Use this skill for a read-only report. Do not install packages, edit files, commit, push, open a pull request, merge or release anything. Read `AGENTS.md` first. The two agents have separate workspaces and chat histories.

1. Identify the intended repository and pull request from the request. If starting new work, the reference is the current GitHub `main`. For review, use the pull request's actual base and head. A follow-up pull request can target another branch.
2. Read the local commit with `git rev-parse HEAD` and the branch with `git branch --show-current`. Count local changes using `git status --porcelain --untracked-files=normal`. An empty branch name means a detached checkout.
3. Read the remote branch tip using GitHub or `git ls-remote --exit-code origin "refs/heads/$branch"` after setting `branch` to the intended branch. Use the trusted repository remote only. Compare the full commit IDs. Never infer a match from a local tracking ref. If access fails, report **unverified**.
4. Check the pull request description, current check results and any active claim in shared agent memory. Distinguish a test run on the current head from earlier runs. Report any unavailable source. Do not publish personal data, internal links or credentials.
5. Return the repository, PR and base, local and remote commit IDs, local change count, checks with evidence and the next action. State whether the other agent can reproduce this checkout from GitHub. If the remote differs or local edits remain, ask the current writer to preserve the work on their own branch before anyone switches.

For an independent test run, leave this read-only review and use the verification steps in `AGENTS.md` in a separate clean checkout of the agreed commit.
