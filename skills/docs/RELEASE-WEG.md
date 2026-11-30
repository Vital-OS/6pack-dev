# Release-Weg (seit 2026-11-30)

Skills-Code in diesem Repo folgt dem 6Pack-Trunk. `master` ist der einzige Hauptbranch.
Agenten-PRs (`codex/`, `vibe/`, `claude/`, `research/`, `orch/`) gehen direkt gegen `master`.
Der Org-Bot mergt bei grünen Checks. Preview nur als PR-Kanal (24h). Der Branch `dev`
bleibt liegen und wird nicht mehr nach `master` promoted. Shell-Pin weiter über
`vos-release` / `vos-ship` auf `origin/master`.
