#!/usr/bin/env bash
# Path prefixes for Vercel commit-status contexts (org-bot classify-merge).
# A Vercel status only counts when the PR touches one of the prefixes.
# vos-coo is linked at the repo root in Vercel, so it is mapped to the
# assemble script and dashboard/board sources, not to every repo path.
# Unmapped Vercel projects still count (fail-closed).
# Rate-Limit-Ausnahme (03.12.2026): Die plan-dev-Projekte (vos-plan, vos-sixpack, vos-skills,
# vos-video-control) liegen in Vercel auf dem Repo-Root (rootDirectory leer, kein Build-Befehl,
# Git-Deployments aus) und werden von deploy-*.yml gebaut; ein Pfad-Präfix kann sie nicht
# eingrenzen (Lockfiles wirken auf den Build). Ein Status mit der Beschreibung
# "Deployment rate limited" ist dort ein Plattform-Kontingent, kein Build-Urteil: er zählt nicht.
# Gleiches gilt für den Status "Vercel" ohne Projektnamen (journal-dev, fuel-dev, fitness-dev).
# Jeder andere Fehler dieser Projekte zählt weiter.
# Expects: $files = newline-separated PR paths (as in org-bot-classify.sh).

vercel_paths_for_context() {
  case "$1" in
    "Vercel – advent-vitalpaket-prototyp1")
      printf '%s\n' 'pm/angebote/advent-vitalpaket/prototyp1/'
      ;;
    "Vercel – vos-zentrale")
      printf '%s\n' 'cloud/vercel/'
      ;;
    "Vercel – vos-coo")
      printf '%s\n' \
        'scripts/assemble-vercel-dashboards.mjs' \
        'scripts/test-assemble-vercel-dashboards.mjs' \
        'boards/' \
        'ceo/dashboard/' 'coo/dashboard/' 'cpo/dashboard/' 'cto/dashboard/' \
        'cfo/dashboard/' 'cmo/dashboard/' 'cso/dashboard/' 'cro/dashboard/' \
        'org/dashboard/' 'pm/dashboard/' 'research/dashboard/'
      ;;
    *)
      return 1
      ;;
  esac
}

pr_touches_prefix() {
  local prefix="$1" f
  while IFS= read -r f; do
    [ -n "$f" ] || continue
    case "$f" in
      "$prefix"|"$prefix"*) return 0 ;;
    esac
  done <<< "${files:-}"
  return 1
}

# 0 = Status ist nur das Vercel-Rate-Limit eines tolerierten Projekts (zählt nicht).
vercel_status_ratelimited() {
  local context="$1" description="${2:-}"
  case "$context" in
    "Vercel – vos-plan" | "Vercel – vos-sixpack" | "Vercel – vos-skills" | "Vercel – vos-video-control") ;;
    # Status ohne Projektnamen (journal-dev, fuel-dev, fitness-dev): gleiche Regel, nur für das Rate-Limit.
    "Vercel") ;;
    *) return 1 ;;
  esac
  case "$description" in
    "Deployment rate limited"*) return 0 ;;
  esac
  return 1
}

# 0 = this status counts for the PR; 1 = ignore it.
vercel_status_counts() {
  local context="$1" description="${2:-}" prefixes prefix
  if vercel_status_ratelimited "$context" "$description"; then
    return 1
  fi
  if ! prefixes="$(vercel_paths_for_context "$context")"; then
    return 0
  fi
  while IFS= read -r prefix; do
    [ -n "$prefix" ] || continue
    pr_touches_prefix "$prefix" && return 0
  done <<< "$prefixes"
  return 1
}
