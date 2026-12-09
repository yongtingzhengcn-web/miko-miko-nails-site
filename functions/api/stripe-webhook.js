import { handleWebhook } from '../../shared/webhook.js';

export async function onRequestPost(ctx) {
  return handleWebhook(ctx.request, ctx.env);
}

export async function onRequestGet() {
  return new Response(JSON.stringify({ error: 'POST only' }), {
    status: 405,
    headers: { 'content-type': 'application/json' },
  });
}
