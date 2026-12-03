#!/usr/bin/env bash
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=vercel-status-scope.sh
source "$HERE/vercel-status-scope.sh"

fail=0
check() {
  local want="$1"; shift
  if "$@"; then
    [ "$want" = ok ] || { echo "FAIL: expected fail: $*"; fail=1; }
  else
    [ "$want" = fail ] || { echo "FAIL: expected ok: $*"; fail=1; }
  fi
}

files=$'pm/angebote/advent-vitalpaket/prototyp1/src/config.js'
check ok   vercel_status_counts 'Vercel – advent-vitalpaket-prototyp1'
check fail vercel_status_counts 'Vercel – vos-zentrale'
check fail vercel_status_counts 'Vercel – vos-coo'
check ok   vercel_status_counts 'Vercel – unknown-project'

files=$'cloud/vercel/build.mjs'
check ok   vercel_status_counts 'Vercel – vos-zentrale'
check fail vercel_status_counts 'Vercel – vos-coo'
check fail vercel_status_counts 'Vercel – advent-vitalpaket-prototyp1'

files=$'cloud/supabase/migrations/20261203000100_business_workflow_schema.sql'
check fail vercel_status_counts 'Vercel – vos-zentrale'
check fail vercel_status_counts 'Vercel – vos-coo'
check fail vercel_status_counts 'Vercel – advent-vitalpaket-prototyp1'

files=$'cloud/sdk/core-api.mjs'
check fail vercel_status_counts 'Vercel – vos-zentrale'

files=$'cloud/vercel/api/workspace.mjs'
check ok   vercel_status_counts 'Vercel – vos-zentrale'

files=$'scripts/assemble-vercel-dashboards.mjs'
check ok   vercel_status_counts 'Vercel – vos-coo'
check fail vercel_status_counts 'Vercel – vos-zentrale'

files=$'cto/dashboard/dist/index.html'
check ok   vercel_status_counts 'Vercel – vos-coo'

files=$'cto/ORG-BOT.md'
check fail vercel_status_counts 'Vercel – vos-coo'

# Rate-Limit-Ausnahme: nur die plan-dev-Projekte, nur bei dieser Beschreibung.
files=$'pnpm-lock.yaml'
check fail vercel_status_counts 'Vercel – vos-plan' 'Deployment rate limited — retry in 24 hours.'
check fail vercel_status_counts 'Vercel – vos-video-control' 'Deployment rate limited — retry in 24 hours.'
check ok   vercel_status_counts 'Vercel – vos-plan' 'Build failed'
check ok   vercel_status_counts 'Vercel – vos-plan' ''
check ok   vercel_status_counts 'Vercel – vos-coach' 'Deployment rate limited — retry in 24 hours.'
check ok   vercel_status_counts 'Vercel – unknown-project' 'Deployment rate limited — retry in 24 hours.'
check fail vercel_status_counts 'Vercel' 'Deployment rate limited — retry in 24 hours.'
check ok   vercel_status_counts 'Vercel' 'Deployment has failed — run this Vercel CLI command: npx vercel inspect'
check ok   vercel_status_counts 'Vercel' ''

if [ "$fail" != 0 ]; then
  echo "vercel-status-scope tests failed"
  exit 1
fi
echo "vercel-status-scope tests ok"
