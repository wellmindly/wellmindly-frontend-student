#!/usr/bin/env bash
# Read-only smoke check of production. GET requests only: no logins, no POSTs,
# no secrets, and response bodies are never printed (only status codes and
# counts), so nothing from the API or its logs lands in workflow output.
#
# Usage: scripts/live-smoke.sh [report-file]
#   Exit 0: every check passed. Exit 1: at least one failed; the failing checks
#   are written (markdown list) to report-file when one is given.
#
# Overrides, for testing the failure path locally:
#   API_BASE, MIN_HOTLINES, CRISIS_TITLE, SITES (space-separated URLs)
set -u

API_BASE="${API_BASE:-https://api.wellmindly.com}"
CRISIS_URL="${CRISIS_URL:-https://wellmindly.com/crisis}"
# The static <title> that wellmindly.com/crisis ships (see PAGE_META.crisis in src/lib/pageMeta.ts).
CRISIS_TITLE="${CRISIS_TITLE:-Crisis support and helplines — WellMindly}"
MIN_HOTLINES="${MIN_HOTLINES:-150}"
SITES="${SITES:-https://wellmindly.com/ https://admin.wellmindly.com/ https://counselor.wellmindly.com/ https://university.wellmindly.com/}"
REPORT="${1:-}"

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
failures=()

# Retries cover a blip on the runner or a single 5xx; a real outage fails all attempts.
CURL=(curl -sS --max-time 20 --retry 2 --retry-delay 5 --retry-connrefused
      -A "wellmindly-live-smoke/1.0 (+GitHub Actions)")

pass() { echo "PASS  $1"; }
fail() { echo "FAIL  $1: $2"; failures+=("$1: $2"); }

# get <name> <url>: fetches into $tmp/body, sets $status and $ctype.
get() {
  local meta
  meta="$("${CURL[@]}" -o "$tmp/body" -w '%{http_code} %{content_type}' "$2" 2>"$tmp/err")" || {
    status=000; ctype=""
    return 1
  }
  status="${meta%% *}"
  ctype="${meta#* }"
}

# 1. API health
if get health "$API_BASE/health"; then
  if [ "$status" = 200 ]; then pass "API health ($API_BASE/health)"
  else fail "API health" "$API_BASE/health returned HTTP $status"; fi
else
  fail "API health" "$API_BASE/health unreachable ($(head -c 200 "$tmp/err" | tr '\n' ' '))"
fi

# 2. Hotlines: enough entries, and the US 988 line is among them
if get hotlines "$API_BASE/api/students/hotlines"; then
  if [ "$status" != 200 ]; then
    fail "Hotlines API" "$API_BASE/api/students/hotlines returned HTTP $status"
  elif ! count="$(jq -e '.hotlines | length' "$tmp/body" 2>/dev/null)"; then
    fail "Hotlines API" "response is not JSON with a .hotlines array"
  else
    if [ "$count" -ge "$MIN_HOTLINES" ]; then pass "Hotlines count ($count >= $MIN_HOTLINES)"
    else fail "Hotlines count" "$count hotlines, expected at least $MIN_HOTLINES"; fi
    if jq -e 'any(.hotlines[]; .country == "United States" and .phone == "988")' "$tmp/body" >/dev/null 2>&1; then
      pass "Hotlines include US 988"
    else
      fail "Hotlines include US 988" "no United States entry with phone 988"
    fi
  fi
else
  fail "Hotlines API" "$API_BASE/api/students/hotlines unreachable"
fi

# 3. /crisis: 200, HTML, expected title
if get crisis "$CRISIS_URL"; then
  if [ "$status" != 200 ]; then
    fail "Crisis page" "$CRISIS_URL returned HTTP $status"
  elif [[ "$ctype" != text/html* ]]; then
    fail "Crisis page" "$CRISIS_URL content-type is '$ctype', expected text/html"
  elif grep -qF "<title>$CRISIS_TITLE</title>" "$tmp/body"; then
    pass "Crisis page ($CRISIS_URL, title ok)"
  else
    fail "Crisis page" "$CRISIS_URL <title> is not '$CRISIS_TITLE'"
  fi
else
  fail "Crisis page" "$CRISIS_URL unreachable"
fi

# 4. The five front doors
for url in $SITES; do
  if get site "$url"; then
    if [ "$status" = 200 ]; then pass "Site $url"
    else fail "Site $url" "HTTP $status"; fi
  else
    fail "Site $url" "unreachable"
  fi
done

echo
if [ "${#failures[@]}" -eq 0 ]; then
  echo "All checks passed."
  [ -n "$REPORT" ] && : > "$REPORT"
  exit 0
fi
echo "${#failures[@]} check(s) failed."
if [ -n "$REPORT" ]; then
  for f in "${failures[@]}"; do printf -- '- %s\n' "$f"; done > "$REPORT"
fi
exit 1
