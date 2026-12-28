#!/usr/bin/env bash
# End-to-end check of the revalidation and cache behaviour of the kit's src/ code.
# Builds a temporary Next app, runs it against tests/next/cms.mjs, and prints one
# ok/FAIL line per check. Needs KIT/node_modules (npm ci).
set -Eeuo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
KIT="$(cd "$HERE/../.." && pwd)"
NEXT="$KIT/node_modules/.bin/next"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/wp-headless-test.XXXXXX")"
APP="$WORK/project"
LOG="$WORK/logs"
SECRET="test-secret-0123456789" # gitleaks:allow
PIDS=()
FAILS=0

cleanup() {
  local pid
  for pid in "${PIDS[@]}"; do
    kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
  done
  rm -rf "$WORK"
}
trap cleanup EXIT

ok() { echo "ok    $1"; }
fail() { echo "FAIL  $1"; FAILS=$((FAILS + 1)); }
check() {
  local name=$1
  shift
  if "$@"; then ok "$name"; else fail "$name"; fi
}

free_port() {
  node -e 'const s = require("node:net").createServer(); s.listen(0, "127.0.0.1", () => { console.log(s.address().port); s.close(); });'
}

wait_http() { # url seconds
  local deadline=$((SECONDS + $2)) code
  while (( SECONDS < deadline )); do
    code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 "$1" || true)"
    if [[ "$code" != "000" && -n "$code" ]]; then return 0; fi
    sleep 0.5
  done
  return 1
}

CMS_PORT="$(free_port)"
APP_PORT="$(free_port)"
BASE="http://127.0.0.1:$APP_PORT"
CMS="http://127.0.0.1:$CMS_PORT"

export NEXT_PUBLIC_CANONICAL_SITE_URL=https://a.test
export HEADLESS_WP_URL="$CMS/graphql"
export REVALIDATE_SECRET="$SECRET"
export WP_HAS_VIZUH_CMS=true
export REVALIDATE_SECONDS=3600
export NEXT_TELEMETRY_DISABLED=1
export CMS_PORT

mkdir -p "$LOG" "$APP/src"
cp -R "$KIT/src/." "$APP/src/"
cp -R "$HERE/app/." "$APP/src/app/"
cp "$KIT/tsconfig.json" "$APP/tsconfig.json"
printf '{"name":"wp-headless-test","private":true}\n' > "$APP/package.json"
ln -s "$KIT/node_modules" "$APP/node_modules"
cd "$APP"

cms_state() { curl -s --max-time 5 "$CMS/state" | jq -r .version; }
cms_do() { curl -s --max-time 5 "$CMS/$1" >/dev/null; }
body() { curl -s --max-time 15 "$BASE$1" || true; }
list_is() { grep -qF "<p>title-v$1</p>" <<<"$(body /list)"; }
post_is() { grep -qF "<p>title-v$1|src-v$1</p>" <<<"$(body /blog/alpha)"; }
both_are() { list_is "$1" && post_is "$1"; }
poll_for() { # seconds, command...
  local limit=$1 deadline
  shift
  deadline=$((SECONDS + limit))
  while (( SECONDS < deadline )); do
    if "$@"; then return 0; fi
    sleep 0.5
  done
  "$@"
}
webhook() { # body, extra curl args...
  local payload=$1
  shift
  curl -s -o /dev/null -w '%{http_code}' --max-time 15 -X POST \
    -H 'content-type: application/json' --data "$payload" "$@" "$BASE/api/revalidate" || true
}
secret_header=(-H "x-revalidate-secret: $SECRET")
is_200() { [[ "$1" == "200" ]]; }
is_401() { [[ "$1" == "401" ]]; }
status_is_200() { [[ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "$BASE$1" || true)" == "200" ]]; }

# Fake CMS
setsid node "$HERE/cms.mjs" >"$LOG/cms.log" 2>&1 &
PIDS+=("$!")
if ! wait_http "$CMS/state" 15; then
  fail "fake CMS started"
  cat "$LOG/cms.log"
  exit 1
fi

# Build
if timeout 900 "$NEXT" build --webpack >"$LOG/build.log" 2>&1; then
  ok "next build"
else
  fail "next build"
  cat "$LOG/build.log"
  exit 1
fi

# Start
setsid "$NEXT" start -p "$APP_PORT" >"$LOG/next.log" 2>&1 &
PIDS+=("$!")
if wait_http "$BASE/api/revalidate" 60; then
  ok "next start ready"
else
  fail "next start ready"
  cat "$LOG/next.log"
  exit 1
fi

# Initial state
check "both pages show v1" both_are 1

# Bump without webhook: cache holds
cms_do bump
check "pages stay on v1 without webhook" both_are 1

# Webhook refreshes both pages
for payload in '{"slug":"alpha"}' '{"type":"faq"}' '{}'; do
  cms_do bump
  version="$(cms_state)"
  code="$(webhook "$payload" "${secret_header[@]}")"
  check "webhook $payload returns 200" is_200 "$code"
  check "webhook $payload: both pages show v$version within 10s" poll_for 10 both_are "$version"
done

# Wrong secret and null body without secret
code="$(webhook '{"slug":"alpha"}' -H 'x-revalidate-secret: wrong-secret-0123456789')" # gitleaks:allow
check "wrong secret returns 401" is_401 "$code"
code="$(webhook 'null')"
check "null body without secret returns 401" is_401 "$code"

# Broken CMS: the tagged list keeps the old copy
old="$(cms_state)"
cms_do bump
cms_do break
code="$(webhook '{"type":"faq"}' "${secret_header[@]}")"
check "webhook during CMS break returns 200" is_200 "$code"
for _ in 1 2 3 4 5; do body /list >/dev/null; sleep 1; done
check "list still answers 200 after failed refresh" status_is_200 /list
check "list keeps v$old after failed refresh" list_is "$old"

# Repaired CMS: the next webhook brings the list up to date
new="$(cms_state)"
cms_do repair
code="$(webhook '{"type":"faq"}' "${secret_header[@]}")"
check "webhook after repair returns 200" is_200 "$code"
check "list shows v$new within 10s after repair" poll_for 10 list_is "$new"

if (( FAILS > 0 )); then
  echo
  echo "== cms.log"; cat "$LOG/cms.log"
  echo "== build.log"; cat "$LOG/build.log"
  echo "== next.log"; cat "$LOG/next.log"
  echo
  echo "$FAILS check(s) failed"
  exit 1
fi
echo "all checks passed"
