import CATALOG from '../functions/_catalog.js';

const SIZES = new Set(['XS', 'S', 'M', 'L']);
const SHAPES = new Set(['Medium almond', 'Short almond', 'Medium coffin', 'Short squoval', 'Classic oval']);
const SHIPPING_CENTS = 499;
const MAX_QTY = 10;

const json = (code, obj) =>
  new Response(JSON.stringify(obj), {
    status: code,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

function quote(priced) {
  const units = [];
  let extras = 0;
  let sets = 0;
  for (const item of priced) {
    if (item.kit) {
      extras += item.cents * item.qty;
    } else {
      sets += item.qty;
      for (let i = 0; i < item.qty; i++) units.push(item.cents);
    }
  }
  units.sort((a, b) => a - b);
  const free = Math.floor(units.length / 3);
  const discount = units.slice(0, free).reduce((a, b) => a + b, 0);
  const sub = extras + units.reduce((a, b) => a + b, 0);
  return { sub, discount, total: sub - discount, free, sets };
}

async function stripe(path, fields, key, idempotencyKey) {
  const body = new URLSearchParams();
  for (const [k, v] of fields) body.append(k, String(v));
  const headers = {
    authorization: 'Bearer ' + key,
    'content-type': 'application/x-www-form-urlencoded',
  };
  if (idempotencyKey) headers['idempotency-key'] = idempotencyKey;
  const res = await fetch('https://api.stripe.com' + path, {
    method: 'POST',
    headers,
    body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || 'Stripe error ' + res.status);
  return data;
}

export async function handleCheckout(request, env) {
  const key = env.STRIPE_SECRET_KEY;
  if (!key) {
    return json(503, { error: 'Payments are not configured yet.' });
  }

  let payload;
  try {
    payload = await request.json();
  } catch {
    return json(400, { error: 'Bad JSON' });
  }

  const items = Array.isArray(payload?.items) ? payload.items : [];
  if (!items.length) return json(400, { error: 'Bag is empty' });
  if (items.length > 30) return json(400, { error: 'Too many lines' });

  const priced = [];
  const fields = [];

  for (let i = 0; i < items.length; i++) {
    const raw = items[i] || {};
    const slug = String(raw.slug || '');
    const product = CATALOG[slug];
    if (!product) return json(400, { error: 'Unknown set' });

    const qty = Number.parseInt(raw.qty, 10);
    if (!Number.isFinite(qty) || qty < 1 || qty > MAX_QTY) {
      return json(400, { error: 'Quantity must be 1–' + MAX_QTY });
    }

    const kit = slug === 'sizing-kit';
    const size = kit ? '' : String(raw.size || 'S');
    const shape = kit ? '' : String(raw.shape || 'Medium almond');
    if (!kit && (!SIZES.has(size) || !SHAPES.has(shape))) {
      return json(400, { error: 'Unknown size or shape' });
    }

    priced.push({ cents: product.cents, qty, kit });
    fields.push(
      [`line_items[${i}][quantity]`, qty],
      [`line_items[${i}][price_data][currency]`, 'usd'],
      [`line_items[${i}][price_data][unit_amount]`, product.cents],
      [`line_items[${i}][price_data][product_data][name]`, product.name],
      [`line_items[${i}][price_data][product_data][description]`, kit ? 'Sizing kit' : size + ' · ' + shape],
    );
  }

  const { discount, total, free, sets } = quote(priced);
  if (total < 50) return json(400, { error: 'Order is below the $0.50 minimum' });

  const origin = new URL(request.url).origin;

  try {
  let discountIdx = 0;
  if (discount) {
    const coupon = await stripe('/v1/coupons', [
      ['amount_off', discount],
      ['currency', 'usd'],
      ['duration', 'once'],
      ['name', '3rd set free'],
    ], key);
    fields.push(['discounts[0][coupon]', coupon.id]);
    discountIdx = 1;
  }

  // First-order promo code (e.g. FIRST15): matched against env.PROMO_CODE,
  // applied as a 15%-off coupon stacked on top of the 3rd-set-free discount.
  const promoRaw = String(payload.promo || '').trim().toUpperCase();
  let promo = '';
  if (promoRaw) {
    const expected = String(env.PROMO_CODE || 'FIRST15').trim().toUpperCase();
    if (promoRaw !== expected) return json(400, { error: 'That code is not valid.' });
    const coupon = await stripe('/v1/coupons', [
      ['percent_off', '15'],
      ['duration', 'once'],
      ['name', 'First order 15%'],
    ], key);
    fields.push([`discounts[${discountIdx}][coupon]`, coupon.id]);
    promo = promoRaw;
  }

  const ref = 'MM-' + Date.now().toString(36).toUpperCase().slice(-6)
    + Math.random().toString(36).toUpperCase().slice(2, 5);
  fields.push(['client_reference_id', ref]);

  const email = String(payload.email || '').trim().slice(0, 120);
  const name = String(payload.name || '').trim().slice(0, 80);
  if (email) fields.push(['customer_email', email]);

  fields.push(
    ['mode', 'payment'],
    ['success_url', origin + '/success?session_id={CHECKOUT_SESSION_ID}'],
    ['cancel_url', origin + '/bag'],
    ['shipping_address_collection[allowed_countries][0]', 'US'],
    ['shipping_address_collection[allowed_countries][1]', 'GB'],
    ['shipping_address_collection[allowed_countries][2]', 'CA'],
    ['shipping_address_collection[allowed_countries][3]', 'AU'],
    ['metadata[customer_name]', name],
    ['metadata[sets]', sets],
    ['metadata[free_sets]', free],
    ['metadata[express]', sets >= 3 ? 'included' : String(SHIPPING_CENTS)],
    ['metadata[promo]', promo],
  );

  if (sets > 0 && sets < 3) {
    fields.push(
      ['shipping_options[0][shipping_rate_data][type]', 'fixed_amount'],
      ['shipping_options[0][shipping_rate_data][display_name]', 'Tracked express'],
      ['shipping_options[0][shipping_rate_data][fixed_amount][amount]', SHIPPING_CENTS],
      ['shipping_options[0][shipping_rate_data][fixed_amount][currency]', 'usd'],
    );
  }

  const idem = String(payload.idem || '').slice(0, 64) || ref;
  const session = await stripe('/v1/checkout/sessions', fields, key, idem);
  return json(200, { url: session.url, total, discount, promo: promo || null, ref });
  } catch (err) {
    return json(502, { error: err.message || 'Checkout failed' });
  }
}
