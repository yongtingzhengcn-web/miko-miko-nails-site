import { handleCheckout } from './shared/checkout.js';
import { handleOrder } from './shared/order.js';
import { handleWebhook } from './shared/webhook.js';
import { handleSubscribe, handleContact } from './shared/email.js';

const APEX = 'mikomikonails.com';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Canonical host + scheme: everything lands on https://mikomikonails.com
    if (url.hostname.endsWith('.workers.dev')) {
      url.hostname = APEX;
      url.protocol = 'https:';
      return Response.redirect(url.toString(), 301);
    }
    if (url.hostname === 'www.' + APEX) {
      url.hostname = APEX;
      return Response.redirect(url.toString(), 301);
    }
    if (url.protocol === 'http:' && url.hostname === APEX) {
      url.protocol = 'https:';
      return Response.redirect(url.toString(), 301);
    }

    if (url.pathname === '/api/order') {
      return handleOrder(request, env);
    }

    if (url.pathname === '/api/stripe-webhook') {
      if (request.method === 'POST') return handleWebhook(request, env);
      return new Response(JSON.stringify({ error: 'POST only' }), {
        status: 405,
        headers: { 'content-type': 'application/json' },
      });
    }

    if (url.pathname === '/api/checkout') {
      if (request.method === 'POST') return handleCheckout(request, env);
      return new Response(JSON.stringify({ error: 'POST only' }), {
        status: 405,
        headers: { 'content-type': 'application/json' },
      });
    }

    if (url.pathname === '/api/subscribe') {
      return handleSubscribe(request, env);
    }

    if (url.pathname === '/api/contact') {
      return handleContact(request, env);
    }

    const res = await env.ASSETS.fetch(request);
    const type = res.headers.get('content-type') || '';
    if (!type.includes('text/html')) return res;
    const headers = new Headers(res.headers);
    headers.set('cache-control', 'public, max-age=0, must-revalidate');
    headers.set('cdn-cache-control', 'public, max-age=0, must-revalidate');
    return new Response(res.body, { status: res.status, headers });
  },
};
