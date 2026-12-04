#!/usr/bin/env bash
# Checks that the deployed site and its API answer.
#   bash infra/scripts/smoke-test.sh https://<frontend address>
set -euo pipefail

URL="${1:?usage: smoke-test.sh <site url>}"

# Apps scale to zero when idle and the API waits for MongoDB: allow ~3 minutes.
for i in $(seq 1 18); do
  if curl -fsS --max-time 20 "$URL/healthz" >/dev/null &&
     curl -fsS --max-time 20 "$URL/api/health"; then
    echo
    echo "Site is up: $URL"
    exit 0
  fi
  echo "Not ready yet ($i/18), retrying in 10s ..."
  sleep 10
done

echo "Site did not become healthy."
echo "Backend logs: az containerapp logs show -n ca-fooddelivery-backend -g rg-fooddelivery"
exit 1
