#!/usr/bin/env bash
# Keeps one tracking issue in step with the live smoke result.
#   failing: open "Live smoke check failing", or comment on the open one
#   passing: if that issue is open, comment and close it
# Needs: gh (GH_TOKEN with issues: write), GITHUB_REPOSITORY, RUN_URL.
# Usage: scripts/live-smoke-issue.sh <failing|passing> [report-file]
set -euo pipefail

state="${1:?usage: live-smoke-issue.sh failing|passing [report-file]}"
report="${2:-}"
title="Live smoke check failing"
repo="${GITHUB_REPOSITORY:?}"
run_url="${RUN_URL:?}"

# REST only (no GraphQL). Open issues, newest first; pull requests also appear in
# this list, so they are filtered out. First 100 is plenty for one repo.
number="$(gh api "repos/$repo/issues?state=open&per_page=100" \
  --jq "[.[] | select(.pull_request == null and .title == \"$title\")] | first | .number // empty")"

comment() { gh api -X POST "repos/$repo/issues/$1/comments" -f body="$2" >/dev/null; }

case "$state" in
  failing)
    body="$(printf 'The hourly read-only check of production failed.\n\n%s\n\nRun: %s\n' "$(cat "$report")" "$run_url")"
    if [ -n "$number" ]; then
      comment "$number" "$body"
      echo "Commented on issue #$number"
    else
      gh api -X POST "repos/$repo/issues" -f title="$title" -f body="$body" --jq '"Opened issue #\(.number)"'
    fi
    ;;
  passing)
    if [ -n "$number" ]; then
      comment "$number" "All live smoke checks pass again. Closing. Run: $run_url"
      gh api -X PATCH "repos/$repo/issues/$number" -f state=closed -f state_reason=completed >/dev/null
      echo "Closed issue #$number"
    fi
    ;;
  *) echo "unknown state: $state" >&2; exit 2 ;;
esac
