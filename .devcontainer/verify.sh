#!/usr/bin/env bash
# Mirrors what Codespaces does after the container is created:
# install dependencies, build the frontend, start the server and probe it.
set -euo pipefail

echo "node: $(node -v)"
python3 - <<'PY'
import pandas
import numpy
import matplotlib
import seaborn
print("python plotting stack ok")
PY

npm ci --no-audit --no-fund
npm run build
bash .devcontainer/start.sh

curl -fsS http://127.0.0.1:5178/api/health
echo

curl -fsS http://127.0.0.1:5178/api/workspace -o /tmp/scholarflow-workspace.json
node -e "const d=require('/tmp/scholarflow-workspace.json'); if(!Array.isArray(d.modules)) process.exit(1); console.log('workspace api ok:', d.modules.length, 'modules')"

curl -fsS http://127.0.0.1:5178/ -o /tmp/scholarflow-index.html
grep -q "ScholarFlow" /tmp/scholarflow-index.html
echo "frontend served ok"

node .devcontainer/verify-api.mjs
echo "devcontainer verification passed"
