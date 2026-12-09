#!/usr/bin/env bash
# Deploy the storefront to Cloudflare Pages.
# Reads the API token from .cf-token and the Stripe key from .stripe-key so neither
# ever appears in argv, shell history, or a transcript.
set -euo pipefail
cd "$(dirname "$0")/.."

PROJECT=miko-miko

if [ ! -f .cf-token ]; then
  echo "missing .cf-token — see DEPLOY.md" >&2
  exit 1
fi

export CLOUDFLARE_API_TOKEN="$(tr -d '\r\n' < .cf-token)"

echo "==> build"
npm run build --silent

echo "==> project"
npx wrangler pages project create "$PROJECT" --production-branch main 2>/dev/null \
  || echo "    project already exists"

if [ -f .stripe-key ]; then
  echo "==> stripe secret"
  npx wrangler pages secret put STRIPE_SECRET_KEY --project-name "$PROJECT" < .stripe-key
else
  echo "==> stripe secret: skipped (no .stripe-key yet)"
fi

echo "==> deploy"
npx wrangler pages deploy dist --project-name "$PROJECT" --branch main --commit-dirty=true

echo
echo "done — open the *.pages.dev URL above and place a test order before attaching the domain"
