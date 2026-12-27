#!/usr/bin/env bash
# Run only from a trusted checkout. Never commit or push from this command.
set -euo pipefail
cd "$(dirname "$0")/.."
if (( $# > 1 )) || [[ ${1:-} != "" && ${1:-} != --setup ]]; then
  echo "Usage: bash scripts/cloud-check.sh [--setup]" >&2
  exit 2
fi
git rev-parse --verify HEAD
test -s AGENTS.md
for skill in .agents/skills/*/SKILL.md; do
  alias_path=".claude/skills/${skill#.agents/skills/}"
  if [[ ! -s $skill || ! "$skill" -ef "$alias_path" ]]; then
    echo "Missing shared skill or broken Claude link: $skill" >&2
    exit 1
  fi
done
node -e 'const [maj,min] = process.versions.node.split(".").map(Number)
if (maj < 22 || (maj === 22 && min < 19)) {
  console.error("Use Node 22.19 or newer.")
  process.exit(1)
}'
node --version
npm --version
export NEXT_TELEMETRY_DISABLED=1 WRANGLER_SEND_METRICS=false
if [[ ! -e node_modules && ! -L node_modules ]]; then
  npm ci --no-fund --no-audit
fi
if [[ ! -f node_modules/.package-lock.json ]] || ! npm ls --depth=0 >/dev/null; then
  echo "Dependencies look incomplete. Use a fresh checkout to preserve this one." >&2
  exit 1
fi
if [[ ${1:-} == --setup ]]; then exit 0; fi

# This project rebuilds dist during the test suite. Never follow a linked output path.
if [[ -L dist ]]; then
  echo "Use a checkout without a linked dist directory." >&2
  exit 1
fi
npm run typecheck
npm run lint
npm run data:validate
npm run eval
npm run eval:selection
npm test
npm run eval:agent
npm audit --audit-level=high
