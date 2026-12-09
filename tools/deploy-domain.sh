#!/usr/bin/env bash
# Deploy the site to a custom domain on YOUR Cloudflare account.
#
#   bash tools/deploy-domain.sh                      # staging: new.mikomikonails.com
#   HOSTS="mikomikonails.com www.mikomikonails.com" bash tools/deploy-domain.sh
#
# Requires .cf-token — a Cloudflare API token with:
#   Zone:Workers Routes:Edit, Account:Workers Scripts:Edit, Zone:Zone:Read, Zone:DNS:Edit
# (Dashboard → My Profile → API Tokens → Create Token → "Edit Cloudflare Workers")
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -f .cf-token ]; then
  export CLOUDFLARE_API_TOKEN="$(tr -d '\r\n' < .cf-token)"
  echo "==> auth: .cf-token"
elif npx wrangler whoami 2>/dev/null | grep -q "You are not authenticated"; then
  echo "==> auth: starting wrangler login — approve in the browser"
  npx wrangler login
else
  echo "==> auth: existing wrangler session"
fi

HOSTS="${HOSTS:-new.mikomikonails.com}"
export SITE_URL="https://${HOSTS%% *}"
echo "==> build (SITE_URL=$SITE_URL)"
npm run build --silent

# routes with custom_domain=true make Cloudflare create the DNS record and the cert
ROUTES=$(python3 - "$HOSTS" <<'PY'
import json, sys
hosts = sys.argv[1].split()
print(json.dumps([{"pattern": h, "custom_domain": True} for h in hosts], indent=2))
PY
)

cat > .wrangler-domain.jsonc <<JSONC
{
  "name": "miko-miko",
  "main": "worker.js",
  "compatibility_date": "2026-11-01",
  "assets": { "directory": "./dist", "binding": "ASSETS", "not_found_handling": "404-page", "run_worker_first": true },
  "send_email": [ { "name": "EMAIL" } ],
  "observability": { "enabled": true },
  "routes": $ROUTES
}
JSONC

echo "==> deploy to: $HOSTS"
npx wrangler deploy -c .wrangler-domain.jsonc

echo
echo "==> verify"
for h in $HOSTS; do
  printf "%-32s " "https://$h/"
  curl -sS -o /dev/null -w "%{http_code}\n" --max-time 30 "https://$h/" || echo "not answering yet (DNS/cert can take 1-2 min)"
done
