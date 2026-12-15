#!/usr/bin/env bash
# Org-Bot v2: Klasse bestimmen, Branch nachziehen, mergen.
# Vorlage: nimmsel23/vos cto/tools/org-bot-classify.sh (in jedes Repo nach
# .github/scripts/org-bot-classify.sh). Doku: vos cto/ORG-BOT.md und
# cto/wissen/merge-und-pin-automatik.md.
#
# PR-Metadaten, Update-Branch und Merge laufen mit dem Org-Bot-Token, und nur
# gegen Code aus dem Default-Branch (pull_request_target checkt den PR nicht
# aus). Check-Runs und Commit-Status liest das Skript zuerst mit CHECKS_TOKEN
# (Workflow-GITHUB_TOKEN, Rechte checks: read und statuses: read) und bei
# Fehler mit dem App-Token. Beide Fehler -> unknown, kein Merge.
#
# Regel seit 24.11.2026 (Owner Daniel, 10:33 Wien): keine Zweitfreigabe mehr,
# kein peer-ok, kein Approval-Agent-Ersatz. Agenten-PRs auf erlaubten Branches
# mergen automatisch, sobald die Checks grün sind, Klasse A und B gleich.
#   A  keine sensiblen Pfade                  -> Squash bei grünen Checks
#   B  sensible Pfade (.github/*, cto/tools/*, org/DECISIONS/*, Firebase,
#      Secrets, Privacy)                      -> ebenso, ohne Label; Klasse nur
#                                                für Label merge:B und Protokoll
#   owner-gate (Label)                        -> nie
#   Grün = mindestens ein lesbarer, erfolgreicher Check, keiner rot/offen
#   (fail-closed). Basis mit Branch-Schutz/Rulesets -> Auto-Merge, GitHub
#   erzwingt die Pflicht-Checks; sonst direkter Squash.
#   Vercel-Commit-Status (Kontext "Vercel – <Projekt>"): zählt nur, wenn der
#   PR einen gemappten Pfad des Projekts anfasst. Karte in
#   vercel-status-scope.sh. vos-coo steht in Vercel auf Repo-Root, wird aber
#   auf Assemble-Skript und Dashboard-/Board-Quellen gemappt, nicht auf jeden
#   Pfad. Ungemappte Vercel-Projekte zählen weiter (fail-closed).
#   Jeder Merge mit --match-head-commit <geprüfter Head>: ein neuerer,
#   ungeprüfter Head wird nie gemergt.
#   Dependabot (Owner-Freigabe im Chat 2026-12-03): PRs von dependabot[bot] auf
#   dependabot/**, nur Semver-minor/-patch (inkl. GitHub-Actions-Updates und
#   Gruppe minor-and-patch), nur Manifest/Lockfile (Workflow-Dateien nur mit
#   uses:-Zeilen) -> wie A/B bei grünen Checks. Major, Downgrade, unlesbare
#   Version, fremde Dateien: kein Merge, der Org-Sweep meldet. Entscheidung in
#   org-bot-dependabot.sh (gleiche Datei nutzt der Sweep). Fehlt die Datei, gilt
#   Dependabot wie bisher als "kein Agenten-Branch".
#   Pin-Bump (nur wenn .github/scripts/pin-bump-policy.sh existiert, z. B. vitalos)
#                                             -> wie A, Fehler ins Pin-Issue
#
# Liegt der PR hinter der Basis oder hat er Konflikte, zieht der Bot die
# Basis per "Update branch" nach (Merge-Commit, kein Force-Push). Bleibt ein
# Konflikt, meldet ihn der Org-Sweep in vos in genau einem Issue.
set -euo pipefail

: "${REPO:?}" "${PR:?}"

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ -f "$HERE/pin-bump-policy.sh" ]; then
  # shellcheck source=/dev/null
  source "$HERE/pin-bump-policy.sh"
else
  pin_files_ok() { return 1; }
  pin_actor_ok() { return 1; }
fi
if [ -f "$HERE/shell-pin-issue.sh" ]; then
  # shellcheck source=/dev/null
  source "$HERE/shell-pin-issue.sh"
else
  pin_issue_upsert() { echo "::warning::$1"; }
fi
if [ -f "$HERE/org-bot-dependabot.sh" ]; then
  # shellcheck source=/dev/null
  source "$HERE/org-bot-dependabot.sh"
else
  dep_author_ok() { return 1; }
  dep_decide() { echo "skip: org-bot-dependabot.sh fehlt"; return 1; }
fi
if [ -f "$HERE/vercel-status-scope.sh" ]; then
  # shellcheck source=/dev/null
  source "$HERE/vercel-status-scope.sh"
else
  vercel_status_counts() { return 0; }
fi

MODE="${MODE:-docs}"
EVENT="${EVENT:-pull_request_target}"
DRY_RUN="${DRY_RUN:-}"
PREFIXES="${ORG_BOT_PREFIXES:-codex/ vibe/ claude/ research/ orch/ cursor/}"

ensure_label() {
  gh label create "$1" -R "$REPO" --color "$2" --description "$3" 2>/dev/null || true
}

meta_json="$(gh pr view "$PR" -R "$REPO" --json author,headRefName,baseRefOid,headRefOid,isDraft,state,title,body,isCrossRepository,mergeStateStatus,labels)"
j() { printf '%s' "$meta_json" | jq -r "$1"; }
[ "$(j .state)" = "OPEN" ] || { echo "PR #${PR} ist $(j .state)."; exit 0; }
[ "$(j .isDraft)" = "true" ] && { echo "PR #${PR} ist Draft."; exit 0; }
[ "$(j .isCrossRepository)" = "true" ] && { echo "PR #${PR} kommt aus einem Fork."; exit 0; }

login="$(j .author.login)"
branch="$(j .headRefName)"
base_sha="$(j .baseRefOid)"
head_sha="$(j .headRefOid)"
title="$(j .title)"
merge_state="$(j .mergeStateStatus)"
labels="$(j '.labels[].name')"

covered=0
for p in $PREFIXES; do [[ "$branch" == "$p"* ]] && covered=1; done
dep=0
if dep_author_ok "$login" "$branch"; then dep=1; covered=1; fi
[ "$covered" = 1 ] || { echo "PR #${PR}: Branch ${branch} ist kein Agenten-Branch (${PREFIXES})."; exit 0; }

has_label() { printf '%s\n' "$labels" | grep -qx "$1"; }

if has_label owner-gate; then
  echo "PR #${PR}: Label owner-gate, kein Merge."
  exit 0
fi

# Dependabot: nur minor/patch an Manifest/Lockfile. Alles andere bleibt liegen
# (kein Update-Branch, kein Merge); der Org-Sweep meldet es. Titel und Body sind
# Daten für grep/jq, nie Code.
if [ "$dep" = 1 ]; then
  if ! dep_files_json="$(gh api --paginate "repos/${REPO}/pulls/${PR}/files" --jq '.[]' | jq -s '.')"; then
    echo "::warning::PR #${PR}: Dateiliste nicht lesbar, kein Merge."
    exit 0
  fi
  if dep_verdict="$(printf '%s' "$dep_files_json" \
    | DEP_TITLE="$title" DEP_BODY="$(j .body)" DEP_BRANCH="$branch" dep_decide)"; then
    echo "PR #${PR}: Dependabot ${dep_verdict}."
  else
    echo "PR #${PR}: Dependabot, kein Merge (${dep_verdict}). Org-Sweep meldet."
    exit 0
  fi
fi

# Basis nachziehen: BEHIND oder DIRTY -> GitHub "Update branch" (Merge-Commit).
# Bei echtem Konflikt lehnt GitHub ab; der Org-Sweep meldet das.
if [ "$merge_state" = "BEHIND" ] || [ "$merge_state" = "DIRTY" ]; then
  if [ "$DRY_RUN" = 1 ]; then
    echo "DRY-RUN: würde Basis in #${PR} nachziehen (${merge_state})."
  elif gh api -X PUT "repos/${REPO}/pulls/${PR}/update-branch" -f expected_head_sha="$head_sha" >/dev/null 2>&1; then
    echo "PR #${PR}: Basis nachgezogen (${merge_state}); neue Checks laufen."
    exit 0
  else
    echo "::warning::PR #${PR}: ${merge_state}, Basis nicht automatisch nachziehbar (Konflikt). Org-Sweep meldet."
    exit 0
  fi
fi

files="$(gh api --paginate "repos/${REPO}/pulls/${PR}/files" -q '.[].filename')"

gitlink_ok() {
  local path="$1" sha="$2" typ url
  typ="$(gh api "repos/${REPO}/contents/${path}?ref=${sha}" -q .type 2>/dev/null || echo missing)"
  [ "$typ" = "submodule" ] || return 1
  url="$(gh api "repos/${REPO}/contents/${path}?ref=${sha}" -q .submodule_git_url)"
  # Exakt eine der beiden Org-Grenzen, kein Teilstring: nimmsel23 (privat)
  # oder Vital-OS (Umzug der Shell- und *-dev-Repos am 29.11.2026).
  [[ "$url" =~ ^(https://github\.com/|git@github\.com:|ssh://git@github\.com/)(nimmsel23|Vital-OS)/[A-Za-z0-9._-]+$ ]]
}

pin_gitlinks_ok() {
  local f
  while IFS= read -r f; do
    [ -n "$f" ] || continue
    [ "$f" = "pnpm-lock.yaml" ] && continue
    gitlink_ok "$f" "$base_sha" || return 1
    gitlink_ok "$f" "$head_sha" || return 1
  done <<< "$files"
}

# Neueste Conclusion je Check-Name; die Org-Bot-Jobs selbst zählen nicht
# (classify-merge, open-pr und der secretlose Lauf seen). seen ist nur ein
# Startnachweis und kein Build-Urteil.
# Ausgabe: green | pending | failure | none | unknown
# Fail-closed: API-Fehler -> unknown (kein Merge). green nur mit mindestens
# einem echten erfolgreichen Check (skipped/neutral allein reicht nicht).
# Lesen: CHECKS_TOKEN (Workflow-GITHUB_TOKEN), sonst App-Token (GH_TOKEN).
gh_checks() {
  local detail
  if [ -n "${CHECKS_TOKEN:-}" ]; then
    if GH_TOKEN="$CHECKS_TOKEN" gh "$@" >/tmp/org-checks-read.out 2>/tmp/org-checks-read.err; then
      cat /tmp/org-checks-read.out
      return 0
    fi
    detail="$(tr '\n' ' ' </tmp/org-checks-read.err || true)"
    echo "CHECKS_TOKEN: Checks/Status nicht lesbar (${detail}), Fallback auf App-Token." >&2
  fi
  gh "$@"
}

checks_state() {
  local sha="$1" pending=0 failed=0 seen=0 ok=0 names="" name status conclusion app rows
  if ! rows="$(gh_checks api --paginate "repos/${REPO}/commits/${sha}/check-runs?per_page=100" \
    -q '.check_runs | sort_by(.started_at) | reverse | .[] | [.name, .status, (.conclusion // ""), (.app.slug // "")] | @tsv')"; then
    echo "Checks nicht lesbar (API-Fehler)." >&2; echo unknown; return 0
  fi
  while IFS=$'\t' read -r name status conclusion app; do
    [ -n "$name" ] || continue
    case " $names " in *" $name "*) continue ;; esac
    names="$names $name"
    if [ "$app" = "github-actions" ]; then
      case "$name" in classify-merge | open-pr | seen) continue ;; esac
    fi
    seen=1
    if [ "$status" != "completed" ]; then pending=1; continue; fi
    case "$conclusion" in
      success) ok=1 ;;
      skipped | neutral) ;;
      *) failed=1; printf 'rot: %s (%s)\n' "$name" "$conclusion" >&2 ;;
    esac
  done <<< "$rows"

  # .statuses ist seitenweise (Default 30): alle Seiten lesen, fehlt etwas
  # (weniger Einträge als total_count), fail-closed (unknown). Übernommen aus
  # fitness-dev #151; die Vercel-Sonderregel dort gilt hier nicht, siehe
  # vercel-status-scope.sh (gemappt je Projekt statt pauschal).
  local status_json status_pages count context st total got
  if ! status_pages="$(gh_checks api --paginate --slurp "repos/${REPO}/commits/${sha}/status?per_page=100")"; then
    echo "Commit-Status nicht lesbar (API-Fehler)." >&2; echo unknown; return 0
  fi
  total="$(printf '%s' "$status_pages" | jq -r '.[0].total_count // 0')"
  got="$(printf '%s' "$status_pages" | jq -r '[.[] | .statuses[]?] | length')"
  if [ "$got" -lt "$total" ]; then
    echo "Commit-Status unvollständig (${got} von ${total})." >&2; echo unknown; return 0
  fi
  status_json="$(printf '%s' "$status_pages" | jq -c '{total_count: (.[0].total_count // 0), statuses: [.[] | .statuses[]?]}')"
  count="$total"
  if [ "$count" != "0" ]; then
    # Vercel-Status einzeln werten: irrelevante Projekte nicht als Blocker.
    while IFS=$'\t' read -r context st description; do
      [ -n "$context" ] || continue
      case "$context" in
        Vercel*) vercel_status_counts "$context" "$description" || continue ;;
      esac
      seen=1
      case "$st" in
        failure|error) failed=1; printf 'rot: %s (%s)\n' "$context" "$st" >&2 ;;
        pending) pending=1 ;;
        success) ok=1 ;;
      esac
    done <<< "$(printf '%s' "$status_json" | jq -r '.statuses[] | [.context, .state, (.description // "")] | @tsv')"
  fi
  if [ "$failed" = 1 ]; then echo failure
  elif [ "$pending" = 1 ]; then echo pending
  elif [ "$ok" = 1 ]; then echo green
  elif [ "$seen" = 1 ]; then echo none
  else echo none
  fi
}

# Direkt nach dem Öffnen sind noch nicht alle Checks angemeldet: auf PR-Events
# kurz warten und "keine Checks" als "laufen noch" werten. Der Stunden-Sweep
# und die Check-Events mergen danach.
settled_checks() {
  local st
  st="$(checks_state "$head_sha" 2>/tmp/org-checks.txt || true)"
  if [ "$EVENT" = "pull_request_target" ]; then
    if [ "$st" = "green" ] || [ "$st" = "none" ]; then
      sleep "${PIN_CHECK_SETTLE_SECONDS:-25}"
      st="$(checks_state "$head_sha" 2>/tmp/org-checks.txt || true)"
    fi
    # Direkt nach dem Öffnen: "keine Checks" heißt "noch nicht angemeldet".
    [ "$st" = "none" ] && st=pending
  fi
  echo "$st"
}

squash() {
  local cls="$1"
  if [ "$DRY_RUN" = 1 ]; then echo "DRY-RUN: würde #${PR} squash-mergen (Klasse ${cls})."; return 0; fi
  ensure_label "merge:$cls" C2E0C6 "Vom Org-Bot gemergt (Klasse $cls)"
  gh pr edit "$PR" -R "$REPO" --add-label "merge:$cls" >/dev/null 2>&1 || true
  gh pr merge "$PR" -R "$REPO" --squash --match-head-commit "$head_sha" --delete-branch && return 0
  [ "$(gh pr view "$PR" -R "$REPO" --json state -q .state)" = "MERGED" ]
}

# --- Pin-Bump (nur Repos mit pin-bump-policy.sh) ---------------------------
if [ "$dep" = 0 ] && pin_files_ok "$files" && pin_actor_ok "$login" "$branch" && pin_gitlinks_ok; then
  echo "PR #${PR}: Pin-Bump Klasse A (${login}, ${branch})."
  state="$(settled_checks)"
  case "$state" in
    green) squash A || pin_issue_upsert "$(printf 'PR #%s konnte nicht gemergt werden (%s).\n%s' "$PR" "$title" "https://github.com/${REPO}/pull/${PR}")" ;;
    pending) echo "PR #${PR}: Checks laufen noch." ;;
    none|unknown) echo "PR #${PR}: keine erfolgreichen Checks (${state}); kein Merge. Org-Sweep meldet." ;;
    *) pin_issue_upsert "$(printf 'PR #%s (%s) hat rote Checks.\n%s\n%s\n' "$PR" "$title" "https://github.com/${REPO}/pull/${PR}" "$(cat /tmp/org-checks.txt 2>/dev/null || true)")" ;;
  esac
  exit 0
fi

# --- Klassen A/B -------------------------------------------------------------
class=A
[ "$MODE" = "code" ] && class=B
reason=""
while IFS= read -r f; do
  [ -n "$f" ] || continue
  case "$f" in
    .github/*|cto/tools/*|org/DECISIONS/*|firebase.json|.firebaserc|*/firebase.json|*/.firebaserc|\
    *.env|*.env.*|*secret*|*Secret*|*credential*|*.pem|*.key|*keystore*|*.jks|\
    AGENTS.md|org/OWNER-CONTRACT.md|dashboard/publish.sh|*datenschutz*|*privacy*)
      class=B; reason="$reason $f" ;;
  esac
done <<< "$files"

state="$(settled_checks)"
echo "PR #${PR}: Klasse ${class}, Checks ${state}."
case "$state" in
  green) ;;
  pending) echo "Checks laufen noch; der nächste Check-Event oder der Stunden-Sweep merged."; exit 0 ;;
  failure) cat /tmp/org-checks.txt >&2 || true; echo "Checks rot: kein Merge."; exit 0 ;;
  *) cat /tmp/org-checks.txt >&2 || true
     echo "::warning::PR #${PR}: kein erfolgreicher Check (${state}). Kein Merge; Repo braucht check.yml (Org-Sweep meldet)."; exit 0 ;;
esac

# Basis mit Branch-Schutz oder Rulesets: Auto-Merge (GitHub erzwingt Pflicht-
# Checks). Nachweislich ungeschützt: direkter Squash nach grünen Checks.
base_ref="$(gh pr view "$PR" -R "$REPO" --json baseRefName -q .baseRefName)"
base_unprotected() {
  local out rules
  out="$(gh api "repos/${REPO}/branches/${base_ref}/protection" 2>&1 >/dev/null)" && return 1
  [[ "$out" == *"Branch not protected"* ]] || return 1
  rules="$(gh api "repos/${REPO}/rules/branches/${base_ref}" -q 'length')" || return 1
  [ "$rules" = "0" ]
}
if [ "$DRY_RUN" = 1 ]; then echo "DRY-RUN: würde #${PR} mergen (Klasse ${class})."; exit 0; fi
if has_label needs-peer; then gh pr edit "$PR" -R "$REPO" --remove-label needs-peer >/dev/null 2>&1 || true; fi
if base_unprotected; then
  squash "$class"
  exit 0
fi
if gh pr merge "$PR" -R "$REPO" --squash --auto --match-head-commit "$head_sha" --delete-branch; then
  ensure_label "merge:$class" C2E0C6 "Vom Org-Bot gemergt (Klasse $class)"
  gh pr edit "$PR" -R "$REPO" --add-label "merge:$class" >/dev/null 2>&1 || true
  echo "PR #${PR}: Auto-Merge eingereiht (Branch-Schutz aktiv)."
else
  echo "::warning::PR #${PR}: Auto-Merge nicht möglich, Branch-Schutz aktiv. Kein direkter Merge (Org-Sweep meldet)."
fi


