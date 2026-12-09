#!/usr/bin/env bash
# Wire Stripe into the live Worker on mikomikonails.com.
#
#   1. put the secret key in .stripe-key  (chmod 600 .stripe-key)
#   2. bash tools/stripe-setup.sh
#
# Test mode (sk_test_…) works identically; swich to sk_live_… when ready.
set -euo pipefail
cd "$(dirname "$0")/.."

DOMAIN="mikomikonails.com"
KEY_FILE=".stripe-key"
CONF=".wrangler-domain.jsonc"

if [ -f "$KEY_FILE" ]; then
  KEY="$(tr -d ' \r\n' < "$KEY_FILE")"
elif [ -n "${STRIPE_SECRET_KEY:-}" ]; then
  KEY="$STRIPE_SECRET_KEY"
else
  echo "✘ no key: create $KEY_FILE with the secret key (never paste it into a chat)" >&2
  exit 1
fi

case "$KEY" in
  sk_live_*|rk_live_*) MODE=live ;;
  sk_test_*|rk_test_*|rkcs_test_*) MODE=test ;;
  *) echo "✘ that does not look like a Stripe secret key (sk_test_/sk_live_/rk_test_/rk_live_)" >&2; exit 1 ;;
esac

echo "▸ mode: $MODE"

echo "▸ validating against Stripe"
BAL=$(curl -sS -o /tmp/stripe-bal.json -w '%{http_code}' --max-time 25 \
  -H "Authorization: Bearer $KEY" https://api.stripe.com/v1/balance)
if [ "$BAL" = "200" ]; then
  python3 -c "import json;d=json.load(open('/tmp/stripe-bal.json'));print('  key ok — livemode:',d.get('livemode'))"
elif grep -q "claimable sandbox" /tmp/stripe-bal.json 2>/dev/null; then
  echo "  claimable sandbox key: account read is blocked, checkout+coupons are not — continuing"
else
  echo "✘ Stripe rejected the key (HTTP $BAL)"
  python3 -c "import json;d=json.load(open('/tmp/stripe-bal.json'));print('  ',d.get('error',{}).get('message',''))" 2>/dev/null || true
  exit 1
fi

echo "▸ setting the Worker secret"
printf '%s' "$KEY" | npx wrangler secret put STRIPE_SECRET_KEY -c "$CONF"

echo "▸ smoke test: creating a real checkout session"
RESP=$(curl -sS --max-time 30 -X POST "https://$DOMAIN/api/checkout" \
  -H 'content-type: application/json' \
  -d '{"items":[{"slug":"athena-relief","size":"M","shape":"Medium almond","qty":3}]}')

python3 - "$RESP" <<'PY'
import json, sys
try:
    d = json.loads(sys.argv[1])
except Exception:
    print('  raw:', sys.argv[1][:200]); raise SystemExit(1)
if d.get('url'):
    print('  ✓ session created — total $%.2f, discount $%.2f' % (d['total']/100, d['discount']/100))
    print('  ✓ ref', d.get('ref'))
    print('  ✓', d['url'][:78] + '…')
else:
    print('  ✘', d.get('error'))
    raise SystemExit(1)
PY

cat <<TXT

Done. Checkout on https://$DOMAIN is live in $MODE mode.
  • $([ "$MODE" = test ] && echo 'Test card 4242 4242 4242 4242, any future expiry, any CVC' || echo 'Real cards will be charged — do one $0.50 test order first')
  • Webhook (optional): Dashboard → Developers → Webhooks → add https://$DOMAIN/api/stripe-webhook
TXT
