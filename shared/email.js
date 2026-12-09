/* Email handlers.
 *
 * /api/subscribe — Resend (env.RESEND_API_KEY). Workers free plan can only send
 *   to verified addresses, so the subscribe mail goes through Resend.
 * /api/contact — Cloudflare Email Sending (env.EMAIL), unchanged.
 *
 * Requires (user-side, before real delivery):
 *   1. Domain mikomikonails.com Verified in Resend (DKIM resend._domainkey +
 *      send.mikomikonails.com MX/A/TXT — both present in DNS, do not delete).
 *   2. A send-only Resend API key stored via `npx wrangler secret put RESEND_API_KEY`.
 *   3. Cloudflare Email Sending onboarded + sender verified (contact only).
 */

const EMAIL = {
  // From-address must belong to an onboarded Email Service domain.
  from: 'Miko Miko <support@mikomikonails.com>',
  // First-order code sent by /api/subscribe. Replace with the real Stripe promo
  // code once the coupon is created in the studio's Stripe dashboard.
  promoCode: 'FIRST15',
  // Studio inbox — where contact-form messages land.
  inbox: 'support@mikomikonails.com',
};

const escapeHtml = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const json = (code, obj) =>
  new Response(JSON.stringify(obj), {
    status: code,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function send(env, message) {
  if (!env.EMAIL) {
    return { ok: false, error: 'Email sending is not configured yet (missing EMAIL binding).' };
  }
  try {
    await env.EMAIL.send(message);
    return { ok: true };
  } catch (err) {
    const code = err && err.code ? String(err.code) : '';
    // Never leak the raw provider error to the client; log it server-side.
    console.error('email send failed', code, err && err.message ? err.message : err);
    return { ok: false, error: 'Email could not be sent. Please try again or write to ' + EMAIL.inbox + ' directly.' };
  }
}

export async function handleSubscribe(request, env) {
  if (request.method !== 'POST') return json(405, { error: 'POST only' });

  let payload;
  try {
    payload = await request.json();
  } catch {
    return json(400, { error: 'Invalid request.' });
  }

  const email = String(payload && payload.email ? payload.email : '').trim();
  if (!EMAIL_RE.test(email)) return json(400, { error: 'Please enter a valid email.' });

  // CAN-SPAM: commercial mail must show the sender's physical postal address.
  // STUDIO_ADDRESS is not a secret — once it is set (wrangler secret put
  // STUDIO_ADDRESS), it appears in every email automatically. Empty = omit.
  const address = String(env.STUDIO_ADDRESS || '').trim();
  const addressHtml = address ? '<p style="color: #6B655E; font-size: 12px; margin-top: 18px;">Miko Miko · ' + address + '</p>' : '';
  const addressText = address ? '\n\nMiko Miko · ' + address : '';

  const html =
    '<div style="font-family: Georgia, serif; max-width: 520px; margin: 0 auto; color: #14110F;">' +
    '<h1 style="font-size: 28px; font-weight: 400;">Your 15% code.</h1>' +
    '<p>Use this code on the first box:</p>' +
    '<p style="font-size: 22px; font-weight: 700; letter-spacing: .08em; padding: 14px 18px; border: 1px solid #14110F; display: inline-block;">' +
    EMAIL.promoCode +
    '</p>' +
    '<p style="color: #6B655E; font-size: 13px;">One mail per drop, nothing else. If you did not ask for this, reply "unsubscribe" and we will remove you within 3 days.</p>' +
    '<p style="color: #6B655E; font-size: 13px;">— Miko Miko</p>' +
    addressHtml +
    '</div>';

  const text =
    'Hi,\n\nHere is your 15% first-order code:\n\n' +
    EMAIL.promoCode +
    '\n\nUse it at checkout on the first box. One mail per drop, nothing else.\n\n' +
    'If you did not ask for this, just ignore it — reply "unsubscribe" and we will remove you.\n\n' +
    '— Miko Miko' +
    addressText;

  // Resend — /api/subscribe only. Cloudflare Email Sending is still used by
  // /api/contact (see handleContact below). Workers free plan can only send to
  // verified addresses, so the subscribe mail goes through Resend.
  let emailed = false;
  if (!env.RESEND_API_KEY) {
    console.error('RESEND_API_KEY is not set — subscribe email not sent.');
  } else {
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + env.RESEND_API_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: 'Miko Miko <support@mikomikonails.com>',
          to: [email],
          reply_to: 'support@mikomikonails.com',
          subject: 'Your 15% first-order code — Miko Miko',
          text: text,
          html: html,
        }),
      });
      emailed = r.ok;
      if (!r.ok) console.error('resend failed', r.status, await r.text());
    } catch (err) {
      console.error('resend fetch failed', err && err.message ? err.message : err);
    }
  }

  // The code is always returned so the page can show it even when the email
  // can't be delivered. Email is a convenience on top of the on-screen code,
  // never a gate.
  return json(200, { ok: true, emailed: emailed, promoCode: EMAIL.promoCode });
}

export async function handleContact(request, env) {
  if (request.method !== 'POST') return json(405, { error: 'POST only' });

  let payload;
  try {
    payload = await request.json();
  } catch {
    return json(400, { error: 'Invalid request.' });
  }

  const name = String(payload && payload.name ? payload.name : '').trim().slice(0, 120);
  const email = String(payload && payload.email ? payload.email : '').trim();
  const message = String(payload && payload.message ? payload.message : '').trim().slice(0, 5000);

  if (!name) return json(400, { error: 'Please enter your name.' });
  if (!EMAIL_RE.test(email)) return json(400, { error: 'Please enter a valid email.' });
  if (!message) return json(400, { error: 'Please enter a message.' });

  const result = await send(env, {
    from: EMAIL.from,
    to: EMAIL.inbox,
    replyTo: email,
    subject: 'Studio — ' + name,
    text: 'Name: ' + name + '\nEmail: ' + email + '\n\n' + message,
    html:
      '<div style="font-family: Georgia, serif; max-width: 520px; margin: 0 auto; color: #14110F;">' +
      '<h2 style="font-size: 22px; font-weight: 400;">New message from the site</h2>' +
      '<p><b>Name:</b> ' + escapeHtml(name) + '<br><b>Email:</b> ' + escapeHtml(email) + '</p>' +
      '<p style="white-space: pre-wrap; color: #3A3532;">' + escapeHtml(message) + '</p>' +
      '</div>',
  });

  if (!result.ok) return json(503, { error: result.error });
  return json(200, { ok: true, message: 'Message sent. We reply within 2 business days.' });
}
