// Verifies a Stripe Checkout session so the success page can show a real status
// instead of assuming the card went through.
const json = (code, obj) =>
  new Response(JSON.stringify(obj), {
    status: code,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

export async function handleOrder(request, env) {
  const key = env.STRIPE_SECRET_KEY;
  if (!key) return json(503, { error: 'Payments are not configured yet.' });

  const id = new URL(request.url).searchParams.get('session_id') || '';
  if (!/^cs_(test|live)_[A-Za-z0-9_]+$/.test(id)) return json(400, { error: 'Bad session id' });

  const res = await fetch('https://api.stripe.com/v1/checkout/sessions/' + encodeURIComponent(id), {
    headers: { authorization: 'Bearer ' + key },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return json(502, { error: data?.error?.message || 'Stripe error ' + res.status });

  const paid = data.payment_status === 'paid';
  return json(200, {
    status: data.payment_status,          // paid | unpaid | no_payment_required
    paid,
    total: (data.amount_total || 0) / 100,
    currency: (data.currency || 'usd').toUpperCase(),
    email: data.customer_details?.email || '',
    sets: Number(data.metadata?.sets || 0),
    ref: data.client_reference_id || '',
  });
}
