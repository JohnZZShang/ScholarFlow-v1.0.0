#!/usr/bin/env bash
# Starts the ScholarFlow web app inside a GitHub Codespace.
# postStartCommand runs this on every start; it is idempotent.
set -euo pipefail

cd "$(dirname "$0")/.."

if [ ! -f dist/index.html ]; then
  echo "Building frontend ..."
  npm run build
fi

if curl -fsS http://127.0.0.1:5178/api/health >/dev/null 2>&1; then
  echo "ScholarFlow is already running on http://localhost:5178"
  exit 0
fi

setsid nohup npm start > /tmp/scholarflow.log 2>&1 < /dev/null &
echo "ScholarFlow starting ..."

for _ in $(seq 1 45); do
  if curl -fsS http://127.0.0.1:5178/api/health >/dev/null 2>&1; then
    echo "ScholarFlow is ready: http://localhost:5178"
    exit 0
  fi
  sleep 1
done

echo "ScholarFlow did not start in time. Last lines of /tmp/scholarflow.log:" >&2
tail -n 40 /tmp/scholarflow.log >&2 || true
exit 1
