#!/usr/bin/env bash
# Smoke test for a running deployment (Docker, own server or shared hosting).
#
#   deploy/smoke-test.sh                          http://localhost:8080, app and API
#   deploy/smoke-test.sh https://example.org --static-only
#
# Checks the app shell, client-side routes, artifacts, 404s for missing files, compression,
# caching and security headers, and (unless --static-only) the API behind /api/.
set -uo pipefail

BASE="${1:-http://localhost:8080}"
BASE="${BASE%/}"
STATIC_ONLY=0
[[ "${2:-}" == "--static-only" ]] && STATIC_ONLY=1
failed=0

check() {
  local name=$1
  shift
  if "$@" >/dev/null 2>&1; then
    echo "ok   $name"
  else
    echo "FAIL $name"
    failed=1
  fi
}
status() { curl -s -o /dev/null -w '%{http_code}' "$BASE$1"; }
headers() { curl -s -D - -o /dev/null -H 'Accept-Encoding: gzip' "$BASE$1"; }

shell=$(curl -fsS "$BASE/") || { echo "FAIL $BASE/ is not reachable"; exit 1; }
entry="/$(grep -o 'assets/index-[A-Za-z0-9_-]*\.js' <<<"$shell" | head -n1)"

check "app shell at /" grep -q '<div id="root">' <<<"$shell"
for route in /data /methods/knn; do
  check "client-side route $route serves the app shell" \
    bash -c "curl -fsS '$BASE$route' | grep -q '<div id=\"root\">'"
done
check "result artifact /artifacts/v1/manifest.json" \
  bash -c "curl -fsS '$BASE/artifacts/v1/manifest.json' | grep -q '\"git_sha\"'"
check "missing build file answers 404" test "$(status /assets/does-not-exist.js)" = 404
check "dotfiles are not served" grep -qE '^(403|404)$' <<<"$(status /.htaccess)"
check "Content-Security-Policy on the app shell" \
  grep -qi '^content-security-policy:.*script-src .self.' <<<"$(headers /)"
check "X-Content-Type-Options on the app shell" \
  grep -qi '^x-content-type-options: nosniff' <<<"$(headers /)"
check "app shell is revalidated (no-cache)" grep -qi '^cache-control:.*no-cache' <<<"$(headers /)"
check "build files are compressed" grep -qi '^content-encoding: gzip' <<<"$(headers "$entry")"
check "build files are cached as immutable" grep -qi '^cache-control:.*immutable' <<<"$(headers "$entry")"

if [[ $STATIC_ONLY == 0 ]]; then
  check "API health at /api/health" \
    bash -c "curl -fsS '$BASE/api/health' | grep -q '\"status\":\"ok\"'"
  check "API artifact /api/v1/verdict" \
    bash -c "curl -fsS '$BASE/api/v1/verdict' | grep -q '\"label\"'"
  check "API rejects an invalid artifact name (422 or 404)" \
    grep -qE '^(404|422)$' <<<"$(status '/api/v1/artifacts/..%2Fsecret')"
  check "planned scenario namespace is off (404)" test "$(status /api/v1/scenario)" = 404
fi

exit $failed
