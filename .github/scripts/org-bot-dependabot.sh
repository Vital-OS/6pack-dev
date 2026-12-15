#!/usr/bin/env bash
# Org-Bot: Dependabot-Regel (Owner-Freigabe im Chat, 2026-12-03).
# Vorlage: nimmsel23/vos cto/tools/org-bot-dependabot.sh (in jedes Repo nach
# .github/scripts/org-bot-dependabot.sh, neben org-bot-classify.sh). Doku:
# cto/ORG-BOT.md, Abschnitt Dependabot.
#
# Wird von org-bot-classify.sh gesourct und vom Org-Sweep (org_sweep.py) per
# bash aufgerufen: eine Quelle für die Entscheidung. Nichts hier wertet
# PR-Inhalt als Code aus; Titel, Body und Dateiliste sind nur Daten (grep/jq).
#
# Merge bei Semver-Major, -minor und -patch (inkl. GitHub-Actions-Updates und
# Gruppen "minor-and-patch"), sobald die Checks grün sind. Die Check-Prüfung
# macht org-bot-classify.sh; hier nur der Update-Typ. Nie: Downgrade, nicht
# lesbare Versionen, Dateien außerhalb von Manifest/Lockfile, Workflow-
# Änderungen jenseits von `uses:`-Zeilen. Der Update-Typ kommt aus Titel/Body
# ("from A to B") per Semver-Vergleich, nicht aus einer Action (kein
# dependabot/fetch-metadata). Major seit 2026-12-15 (z. B. @capacitor/cli 8→9):
# nicht mehr pauschal liegen lassen.
# Pip-/Cargo-Titel ("update x requirement from >=1.2 to >=1.3") werden gleich behandelt:
# ein Vergleichsoperator vor der Version (>=, ~=, ==, ^, ~) wird abgeschnitten.
#
# Eingabe von dep_decide: Umgebung DEP_TITLE, DEP_BODY, DEP_BRANCH; stdin =
# JSON-Array der PR-Dateien ([{filename, patch}], wie GET /pulls/N/files).
# Ausgabe: eine Zeile, "merge: <Art>" (Rückgabe 0) oder "skip: <Grund>" (1).

dep_author_ok() {
  local login="$1" branch="$2"
  case "$login" in
    "dependabot[bot]" | "app/dependabot" | "dependabot") ;;
    *) return 1 ;;
  esac
  [[ "$branch" == dependabot/* ]]
}

# Versionsteile "M m p" (fehlende = 0); Rückgabe 1, wenn keine Semver-Version.
dep_version_parts() {
  local v="$1"
  v="${v#"${v%%[!<>=~^!]*}"}"  # Vergleichsoperator vorn (>=, ~=, ==, ^, ~) abschneiden
  v="${v#v}"
  v="${v%%[-+]*}"
  [[ "$v" =~ ^[0-9]+(\.[0-9]+){0,2}$ ]] || return 1
  [[ "$v" =~ ^[0-9]{7,}$ ]] && return 1  # CalVer/Datum, kein Semver
  local IFS=.
  # shellcheck disable=SC2206
  local p=($v)
  printf '%s %s %s\n' "${p[0]}" "${p[1]:-0}" "${p[2]:-0}"
}

# Commit-Hash (ohne Punkte, Hex mit mindestens einem Buchstaben): Paar ignorieren.
dep_is_hash() { [[ "$1" =~ ^[0-9a-f]{7,40}$ ]] && [[ "$1" =~ [a-f] ]]; }

# major | minor | patch | down | unknown
dep_bump_kind() {
  local f t
  f="$(dep_version_parts "$1")" || { echo unknown; return 0; }
  t="$(dep_version_parts "$2")" || { echo unknown; return 0; }
  local fM fm fp tM tm tp
  read -r fM fm fp <<< "$f"
  read -r tM tm tp <<< "$t"
  if [ "$tM" -ne "$fM" ]; then
    if [ "$tM" -gt "$fM" ]; then echo major; else echo down; fi
  elif [ "$tm" -ne "$fm" ]; then
    if [ "$tm" -gt "$fm" ]; then echo minor; else echo down; fi
  elif [ "$tp" -ne "$fp" ]; then
    if [ "$tp" -gt "$fp" ]; then echo patch; else echo down; fi
  else
    echo patch  # nur Pre-Release-/Build-Suffix geändert
  fi
}

# "from A to B"-Paare aus Titel und Body (Body nur bis zum ersten <details>:
# danach stehen Release-Notes mit beliebigem Text). Ausgabe: "A<TAB>B" je Zeile.
dep_pairs() {
  local text body_head
  body_head="${DEP_BODY%%<details*}"
  text="${DEP_TITLE}"$'\n'"${body_head}"
  {
    printf '%s\n' "$text" \
      | grep -oE '[Ff]rom[[:space:]]+`?[<>=~^!]{0,2}[A-Za-z0-9._+-]+`?[[:space:]]+to[[:space:]]+`?[<>=~^!]{0,2}[A-Za-z0-9._+-]+`?' \
      | sed -E 's/^[Ff]rom[[:space:]]+`?([<>=~^!]{0,2}[A-Za-z0-9._+-]+)`?[[:space:]]+to[[:space:]]+`?([<>=~^!]{0,2}[A-Za-z0-9._+-]+)`?$/\1\t\2/'
    # Tabellenzeilen: | [name](url) | `1.2.3` | `1.3.0` |
    printf '%s\n' "$text" \
      | grep -oE '\|[[:space:]]*`[^`|]+`[[:space:]]*\|[[:space:]]*`[^`|]+`[[:space:]]*\|' \
      | sed -E 's/^\|[[:space:]]*`([^`|]+)`[[:space:]]*\|[[:space:]]*`([^`|]+)`[[:space:]]*\|$/\1\t\2/'
  } | sed -E 's/\.+$//; s/\.+\t/\t/' | awk 'NF==2' | sort -u
}

# Erlaubte Dateien. $1 = Pfad, $2 = Branch, $3 = Patch (nur für Workflow-Dateien).
dep_file_ok() {
  local path="$1" branch="$2" patch="$3" base="${1##*/}" line
  case "$base" in
    package.json | package-lock.json | npm-shrinkwrap.json | pnpm-lock.yaml | yarn.lock | bun.lock | bun.lockb | \
    requirements*.txt | pyproject.toml | poetry.lock | uv.lock | Pipfile | Pipfile.lock | \
    go.mod | go.sum | Cargo.toml | Cargo.lock | Gemfile | Gemfile.lock | composer.json | composer.lock)
      case "$path" in .github/* | *secret* | *Secret* | *credential*) return 1 ;; esac
      return 0 ;;
  esac
  case "$path" in
    .github/workflows/*.yml | .github/workflows/*.yaml | .github/actions/*/action.yml | .github/actions/*/action.yaml)
      [[ "$branch" == dependabot/github_actions/* ]] || return 1
      [ -n "$patch" ] || return 1
      while IFS= read -r line; do
        case "$line" in @@*) continue ;; esac
        [[ "$line" =~ ^[+-] ]] || continue
        [[ "$line" =~ ^[+-][[:space:]]*(-[[:space:]]+)?uses:[[:space:]]*[A-Za-z0-9_./-]+@[A-Za-z0-9._-]+([[:space:]]+#.*)?$ ]] || return 1
      done <<< "$patch"
      return 0 ;;
  esac
  return 1
}

dep_decide() {
  local files_json pairs from to kind n_ok=0 group=0 f patch reason=""
  files_json="$(cat)"
  [ -n "${DEP_BRANCH:-}" ] || { echo "skip: kein Branch"; return 1; }

  # Dateien: jede muss erlaubt sein, mindestens eine.
  local n_files
  n_files="$(printf '%s' "$files_json" | jq -r 'length' 2>/dev/null)" || { echo "skip: Dateiliste nicht lesbar"; return 1; }
  [ "${n_files:-0}" -gt 0 ] || { echo "skip: keine Dateien"; return 1; }
  while IFS= read -r -d '' f && IFS= read -r -d '' patch; do
    if ! dep_file_ok "$f" "$DEP_BRANCH" "$patch"; then
      echo "skip: Datei ausserhalb Manifest/Lockfile bzw. Workflow-Aenderung jenseits uses: (${f})"
      return 1
    fi
  done < <(printf '%s' "$files_json" | jq -j '.[] | (.filename // ""), "\u0000", (.patch // ""), "\u0000"')

  # Gruppen-PR: Titel nennt oft keine Versionen, nur die Gruppe. Paare im
  # Body (vor <details>) entscheiden mit; eine Gruppe ohne Paar mergt nur,
  # wenn der Name minor-and-patch ist.
  if [[ "$DEP_TITLE" =~ [Bb]ump[[:space:]]+the[[:space:]].*[[:space:]]group ]]; then
    group=1
  fi

  pairs="$(dep_pairs)"
  while IFS=$'\t' read -r from to; do
    [ -n "$from" ] || continue
    if dep_is_hash "$from" && dep_is_hash "$to"; then continue; fi
    kind="$(dep_bump_kind "$from" "$to")"
    case "$kind" in
      major) n_ok=$((n_ok + 1)); reason=major ;;
      down) echo "skip: Downgrade (${from} -> ${to})"; return 1 ;;
      unknown) echo "skip: Version nicht als Semver lesbar (${from} -> ${to})"; return 1 ;;
      minor) n_ok=$((n_ok + 1)); [ "$reason" = major ] || reason=minor ;;
      patch) n_ok=$((n_ok + 1)); [ "$reason" = major ] || [ "$reason" = minor ] || reason=patch ;;
    esac
  done <<< "$pairs"

  if [ "$n_ok" -eq 0 ]; then
    if [ "$group" = 1 ] && [[ "$DEP_TITLE $DEP_BRANCH" == *minor-and-patch* ]]; then
      echo "merge: Gruppe minor-and-patch"
      return 0
    fi
    if [ "$group" = 1 ]; then
      echo "skip: Gruppe ohne minor-and-patch und ohne lesbares Versionspaar"
      return 1
    fi
    echo "skip: kein Versionspaar (from ... to ...) erkannt"
    return 1
  fi
  if [ "$group" = 1 ]; then
    if [[ "$DEP_TITLE $DEP_BRANCH" == *minor-and-patch* ]]; then
      reason="Gruppe minor-and-patch (${reason})"
    else
      reason="Gruppe (${reason})"
    fi
  fi
  echo "merge: ${reason}"
}
