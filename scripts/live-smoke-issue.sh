#!/usr/bin/env bash
# Keeps one tracking issue in step with the live smoke result.
#   failing: open "Live smoke check failing". While it is open, comment only when
#            the set of failing checks changes, or as a reminder once REMIND_AFTER
#            seconds have passed since the last comment (default 21300: 6 hours
#            less 5 minutes, so hourly-schedule jitter does not push it to 7).
#            The last failing set (a hash of the check names, not their detail
#            text) and the time of the last comment live in a hidden marker at the
#            end of the issue body: <!-- live-smoke sig=<hash> at=<epoch> -->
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
issue="$(gh api "repos/$repo/issues?state=open&per_page=100" \
  --jq "[.[] | select(.pull_request == null and .title == \"$title\")] | first // empty")"
number=""; issue_body=""
if [ -n "$issue" ]; then
  number="$(jq -r '.number' <<<"$issue")"
  issue_body="$(jq -r '.body // ""' <<<"$issue")"
fi

remind_after="${REMIND_AFTER:-21300}"
now="${NOW:-$(date +%s)}"
marker_re='<!-- live-smoke sig=[0-9a-f]+ at=[0-9]+ -->'

comment() { gh api -X POST "repos/$repo/issues/$1/comments" -f body="$2" >/dev/null; }

case "$state" in
  failing)
    # Signature = sorted failing check names (text before the first ": "), hashed.
    sig="$(sed -n 's/^- //p' "$report" | sed 's/: .*//' | LC_ALL=C sort -u | sha1sum | cut -c1-12)"
    marker="<!-- live-smoke sig=$sig at=$now -->"
    body="$(printf 'The hourly read-only check of production failed.\n\n%s\n\nRun: %s\n' "$(cat "$report")" "$run_url")"
    if [ -z "$number" ]; then
      gh api -X POST "repos/$repo/issues" -f title="$title" -f body="$(printf '%s\n\n%s\n' "$body" "$marker")" --jq '"Opened issue #\(.number)"'
      exit 0
    fi
    old_marker="$(grep -Eo "$marker_re" <<<"$issue_body" | tail -1 || true)"
    old_sig="$(sed -n 's/.*sig=\([0-9a-f]*\) at=.*/\1/p' <<<"$old_marker")"
    old_at="$(sed -n 's/.*at=\([0-9]*\) .*/\1/p' <<<"$old_marker")"
    if [ "$old_sig" != "$sig" ]; then
      reason="The set of failing checks changed."
    elif [ -z "$old_at" ] || [ $((now - old_at)) -ge "$remind_after" ]; then
      reason="Still failing (reminder)."
    else
      echo "Issue #$number: same failing checks, last comment $((now - old_at))s ago; staying quiet"
      exit 0
    fi
    comment "$number" "$(printf '%s\n\n%s' "$reason" "$body")"
    # Record the new signature and comment time; drop any older marker first.
    new_body="$(grep -Ev "$marker_re" <<<"$issue_body" || true)"
    gh api -X PATCH "repos/$repo/issues/$number" -f body="$(printf '%s\n\n%s\n' "$new_body" "$marker")" >/dev/null
    echo "Commented on issue #$number ($reason)"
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
