import { handleCheckout } from '../../shared/checkout.js';

export async function onRequestPost(ctx) {
  return handleCheckout(ctx.request, ctx.env);
}

export async function onRequestGet() {
  return new Response(JSON.stringify({ error: 'POST only' }), {
    status: 405,
    headers: { 'content-type': 'application/json' },
  });
}
