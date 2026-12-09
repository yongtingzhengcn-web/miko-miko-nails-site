// Stripe webhook receiver. Verifies the signature, then handles the events we care about.
// Signature: HMAC-SHA256 over "${timestamp}.${rawBody}", keyed by the endpoint's
// whsec_ signing secret. Replay window: 5 minutes.

const MAX_AGE_MS = 5 * 60 * 1000;

function json(code, obj) {
  return new Response(JSON.stringify(obj), {
    status: code,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

function hex(buf) {
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function verifySignature(secret, payload, header) {
  if (!header) return false;
  const parts = Object.fromEntries(
    header.split(',').map((kv) => {
      const i = kv.indexOf('=');
      return [kv.slice(0, i), kv.slice(i + 1)];
    })
  );
  const timestamp = parts['t'];
  const signatures = (header.split(',') || [])
    .filter((kv) => kv.startsWith('v1='))
    .map((kv) => kv.slice(3));
  if (!timestamp || !signatures.length) return false;

  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > MAX_AGE_MS / 1000) return false;

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signed = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(`${timestamp}.${payload}`)
  );
  const expected = hex(signed);
  return signatures.some((s) => s === expected);
}

async function logOrder(event) {
  const session = event?.data?.object;
  if (!session) return;
  // Cloudflare Workers logs capture console.* — structured JSON is easiest to grep.
  console.log(JSON.stringify({
    event: event.type,
    ref: session.client_reference_id || '',
    email: session.customer_details?.email || '',
    sets: Number(session.metadata?.sets || 0),
    free_sets: Number(session.metadata?.free_sets || 0),
    total_cents: session.amount_total || 0,
    currency: (session.currency || 'usd').toUpperCase(),
    payment_status: session.payment_status,
    session_id: session.id,
    created: session.created,
  }));
}

export async function handleWebhook(request, env) {
  const secret = env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return json(503, { error: 'Webhook is not configured yet.' });

  const signature = request.headers.get('stripe-signature');
  const body = await request.text();

  if (!(await verifySignature(secret, body, signature))) {
    return json(400, { error: 'Bad signature' });
  }

  let event;
  try {
    event = JSON.parse(body);
  } catch {
    return json(400, { error: 'Bad JSON' });
  }

  if (event.type === 'checkout.session.completed') {
    await logOrder(event);
  }

  return json(200, { received: true });
}
