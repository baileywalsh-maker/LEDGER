#!/usr/bin/env bash
# Runs every Ledger test the way the handover describes. Usage (from the repo root): bash _source/tests/ci.sh
set -u
REPO="$(cd "$(dirname "$0")/../.." && pwd)"; W="$(mktemp -d)"; fail=0
export NODE_PATH="${NODE_PATH:-$(npm root -g)}"
mkdir -p "$W/app" "$W/app-previous" "$W/shots"
cp "$REPO"/index.html "$REPO"/sw.js "$REPO"/manifest.json "$REPO"/*.png "$REPO"/*.svg "$W/app/"
cp "$W"/app/* "$W/app-previous/"
git -C "$REPO" show HEAD~1:index.html > "$W/app-previous/index.html" 2>/dev/null || echo "note: no previous build, comparing with itself"
cp -r "$REPO/_source/tests" "$W/tests"
run(){ # name dir (retries once: a few tests are timing-sensitive)
  local first; first="$(try "$1" "$2")" && { echo "$first"; return 0; }
  try "$1" "$2" || { fail=1; return 1; }
}
try(){
  out="$(cd "$2" && timeout 600 node "$1" 2>&1)"; code=$?
  if [ $code -ne 0 ] || grep -qE '^\s*FAIL' <<<"$out" || grep -E 'errors:' <<<"$out" | grep -qvE 'errors: *(\[\]|0|none)'; then
    echo "FAIL $1 (exit $code)"; grep -E 'FAIL|errors:|Error' <<<"$out" | head -12; return 1
  else echo "ok   $1 ($(grep -cE '^\s*PASS' <<<"$out") checks)"; fi
}
(cd "$REPO" && node _source/build.js --check) || { echo "FAIL index.html does not match _source/src"; fail=1; }
run privacytest.js "$REPO/_source/tests"
run synctest.js "$REPO/_source/tests"; run cloudtest.js "$REPO/_source/tests"
for t in "$W"/tests/*test.js; do n="$(basename "$t")"; case $n in synctest.js|cloudtest.js|privacytest.js) ;; *) run "$n" "$W/tests";; esac; done
exit $fail
