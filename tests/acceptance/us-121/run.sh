#!/usr/bin/env bash
# US-121 acceptance tests: docs/railway.md (deployment on Railway from the Dockerfile) and the README link to it.
# Only reads files (node): no app start, no build, no network, no Railway account.
# Criteria (from the story):
#  1. docs/railway.md exists and has the seven ## sections, in order.
#  2. It contains the strings /health, $PORT, Dockerfile and railway logs.
#  3. Every variable of the docs/architecture.md configuration table appears in backticks in docs/railway.md.
#  4. README.md contains a Markdown link to docs/railway.md.
#  5. Boundary: the Settings section uses $PORT and never hard-codes 8080; the Variables table has its header;
#     the volume path is /app/data (Dockerfile WORKDIR /app + ./data); no TODO/TBD/FIXME placeholder.
# Not tested by run.sh: "git diff --stat main touches only docs/railway.md, README.md and the new acceptance test"
# depends on the branch against main; the reviewer checks it.
set -euo pipefail
cd "$(dirname "$0")/../../.."
node --test --test-concurrency=1 tests/acceptance/us-121/docs.test.mjs
