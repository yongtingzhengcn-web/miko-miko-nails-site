// Runs the real checkout handler with a stubbed Stripe, so the request we send
// can be asserted without a live key.
import test from 'node:test';
import assert from 'node:assert/strict';
import { handleCheckout } from '../shared/checkout.js';

function capture() {
  const calls = [];
  globalThis.fetch = async (url, opts) => {
    const params = new URLSearchParams(opts.body);
    calls.push({ url, params, headers: opts.headers });
    if (String(url).endsWith('/v1/coupons')) {
      return new Response(JSON.stringify({ id: 'coupon_test_123' }), { status: 200 });
    }
    return new Response(JSON.stringify({ id: 'cs_test_x', url: 'https://checkout.stripe.com/c/pay/cs_test_x' }), { status: 200 });
  };
  return calls;
}

const env = { STRIPE_SECRET_KEY: 'sk_test_dummy' };

function post(body) {
  return new Request('https://mikomikonails.com/api/checkout', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const ATHENA = { slug: 'athena-relief', size: 'M', shape: 'Medium almond', qty: 1 };

test('three sets: one free, coupon for the cheapest', async () => {
  const calls = capture();
  const res = await handleCheckout(post({
    items: [{ ...ATHENA, qty: 3 }],
    idem: 'test-3sets',
  }), env);
  const body = await res.json();

  assert.equal(res.status, 200);
  assert.equal(body.discount, 3499);           // one $34.99 set free
  assert.equal(body.total, 6998);              // 3 × 34.99 − 34.99
  assert.ok(body.ref.startsWith('MM-'));

  const coupon = calls.find((c) => c.url.endsWith('/v1/coupons'));
  assert.equal(coupon.params.get('amount_off'), '3499');
  assert.equal(coupon.params.get('duration'), 'once');

  const session = calls.at(-1);
  assert.equal(session.params.get('discounts[0][coupon]'), 'coupon_test_123');
  assert.equal(session.headers['idempotency-key'], 'test-3sets');
});

test('one set: paid express shipping and no coupon', async () => {
  const calls = capture();
  const res = await handleCheckout(post({ items: [ATHENA] }), env);
  assert.equal(res.status, 200);

  assert.equal(calls.find((c) => c.url.endsWith('/v1/coupons')), undefined);
  const session = calls.at(-1);
  assert.equal(session.params.get('shipping_options[0][shipping_rate_data][fixed_amount][amount]'), '499');
  assert.equal(session.params.get('client_reference_id').startsWith('MM-'), true);
});

test('three sets ship free', async () => {
  const calls = capture();
  await handleCheckout(post({ items: [{ ...ATHENA, qty: 3 }] }), env);
  const session = calls.at(-1);
  assert.equal(session.params.get('shipping_options[0][shipping_rate_data][fixed_amount][amount]'), null);
});

test('urls point at the pretty routes', async () => {
  const calls = capture();
  await handleCheckout(post({ items: [ATHENA] }), env);
  const p = calls.at(-1).params;
  assert.equal(p.get('success_url'), 'https://mikomikonails.com/success?session_id={CHECKOUT_SESSION_ID}');
  assert.equal(p.get('cancel_url'), 'https://mikomikonails.com/bag');
  assert.equal(p.get('mode'), 'payment');
});

test('prices come from the catalog, not the client', async () => {
  const calls = capture();
  await handleCheckout(post({ items: [{ ...ATHENA, price: 1, qty: 1 }] }), env);
  const p = calls.at(-1).params;
  assert.equal(p.get('line_items[0][price_data][unit_amount]'), '3499');
});

test('rejects unknown set, bad qty, bad size', async () => {
  capture();
  assert.equal((await handleCheckout(post({ items: [{ ...ATHENA, slug: 'nope' }] }), env)).status, 400);
  assert.equal((await handleCheckout(post({ items: [{ ...ATHENA, qty: 99 }] }), env)).status, 400);
  assert.equal((await handleCheckout(post({ items: [{ ...ATHENA, size: 'XXL' }] }), env)).status, 400);
  assert.equal((await handleCheckout(post({ items: [] }), env)).status, 400);
});

test('no key means 503 so the bag can offer the email fallback', async () => {
  capture();
  const res = await handleCheckout(post({ items: [ATHENA] }), {});
  assert.equal(res.status, 503);
});

test('stripe failure surfaces as 502 with the message', async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({ error: { message: 'card_declined' } }), { status: 402 });
  const res = await handleCheckout(post({ items: [ATHENA] }), env);
  assert.equal(res.status, 502);
  assert.match((await res.json()).error, /card_declined/);
});
