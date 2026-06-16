#!/usr/bin/env bash
#
# End-to-end demo for the Shopify KSA Shipping MVP.
#
# Prerequisites: the API + database must be running, e.g.:
#   docker compose up -d --build
#   # or locally:  npm run migrate:dev && npm run dev
#
# Usage:
#   ./tests/run-demo.sh
#
# Environment:
#   BASE_URL                 API base URL (default: http://localhost:3000)
#   SHOPIFY_WEBHOOK_SECRET   if set, the webhook request is HMAC-signed
#
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:3000}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FIXTURES="$SCRIPT_DIR/fixtures"

echo "==> Health check ($BASE_URL/health)"
curl -fsS "$BASE_URL/health"; echo

echo
echo "==> Simulating Shopify orders/create webhook"
WEBHOOK_BODY="$(cat "$FIXTURES/sample-order-webhook.json")"
HEADERS=(-H "Content-Type: application/json")
if [[ -n "${SHOPIFY_WEBHOOK_SECRET:-}" ]]; then
  HMAC="$(printf '%s' "$WEBHOOK_BODY" | openssl dgst -sha256 -hmac "$SHOPIFY_WEBHOOK_SECRET" -binary | base64)"
  HEADERS+=(-H "X-Shopify-Hmac-Sha256: $HMAC")
fi
curl -fsS -X POST "$BASE_URL/webhooks/orders/create" "${HEADERS[@]}" --data "$WEBHOOK_BODY"; echo

echo
echo "==> Reconciling Aramex settlement CSV"
curl -fsS -X POST "$BASE_URL/api/reconcile-cod" -F "file=@$FIXTURES/test-aramex-reconcile.csv"; echo

echo
echo "==> Reconciling SMSA settlement CSV"
curl -fsS -X POST "$BASE_URL/api/reconcile-cod" -F "file=@$FIXTURES/test-smsa-reconcile.csv"; echo

echo
echo "==> Demo complete."
