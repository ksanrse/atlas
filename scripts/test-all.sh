#!/bin/sh
# The whole suite, once in a while, with a hard limit: a hung run is killed
# instead of being waited on for half an hour.
set -u
cd "$(dirname "$0")/../ui" || exit 1
log=/tmp/atlas-test-all.log
nsh="${NSH_BIN:-$HOME/.nsh/bin/nsh}"
[ -x "$nsh" ] || nsh=nsh
perl -e 'alarm 900; exec @ARGV' "$nsh" test >"$log" 2>&1
code=$?
rg "✗|tests:|error" "$log" | head -20
if [ $code -ne 0 ]; then
  echo "--- (exit $code; a 142 means the run was killed at 900 s: the first one builds the runner)" >&2
fi
exit $code
