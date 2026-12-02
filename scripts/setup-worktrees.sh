#!/usr/bin/env bash
set -euo pipefail
if [[ ! -d .git && ! -f .git ]]; then echo 'Run from a Git working tree root' >&2; exit 2; fi
base="$(pwd)"
for spec in 'quick-experience' 'bma-session' 'context-tools' 'approval-enforcement'; do
  branch="feat/$spec"
  path="${base}/../promptlock-$spec"
  if [[ -e "$path" ]]; then echo "SKIP existing $path"; continue; fi
  if git show-ref --verify --quiet "refs/heads/$branch"; then
    git worktree add "$path" "$branch"
  else
    git worktree add -b "$branch" "$path" main
  fi
  echo "READY $branch -> $path"
done
