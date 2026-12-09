/* Two things the original store does that a static page does not: a film lightbox and a
   first-order offer popup. Both inject their own markup so pages stay plain HTML.
   The offer form posts to /api/subscribe (same endpoint as the homepage newsletter) and
   shows the code on screen; the claimed code is saved to localStorage 'mm-promo' so the
   bag page pre-fills it at checkout. */
(function () {
  'use strict';

  /* ---------- shared modal plumbing ---------- */
  var style = document.createElement('style');
  style.textContent = [
    '.mm-modal{position:fixed;inset:0;z-index:9000;display:none;align-items:center;justify-content:center;padding:clamp(16px,4vw,48px);background:rgba(20,17,15,.82);backdrop-filter:blur(6px)}',
    '.mm-modal.open{display:flex}',
    '.mm-modal .frame{position:relative;width:min(1080px,100%);background:var(--paper,#FBF9F4);border:1px solid var(--ink,#14110F)}',
    '.mm-modal .frame.narrow{width:min(460px,100%);max-width:100%;border:1px solid var(--ink,#14110F);background:var(--paper,#FBF9F4);box-shadow:0 24px 64px rgba(20,17,15,.42)}',
    '.frame.narrow .mm-close{top:14px;right:14px}',
    '.offer-card{padding:clamp(28px,4.5vw,44px) clamp(24px,4vw,40px);color:var(--ink,#14110F);background:var(--paper,#FBF9F4)}',
    '.offer-card .eyebrow2{font-family:var(--sans,"Jost",sans-serif);font-size:9.5px;letter-spacing:.3em;text-transform:uppercase;color:var(--ink-3,#8B837B);margin-bottom:10px}',
    '.offer-card h3{font-family:var(--serif,"Cormorant Garamond",Georgia,serif);font-weight:400;font-size:clamp(28px,3.6vw,40px);line-height:1.06;color:var(--ink,#14110F);margin:0}',
    '.offer-card h3 em{font-style:italic;color:var(--wine,#4A1420)}',
    '.offer-card p{margin-top:12px;font-family:var(--sans,"Jost",sans-serif);font-size:13.5px;line-height:1.65;color:var(--ink-2,#3A3532)}',
    '.offer-card form{display:flex;flex-direction:column;gap:10px;margin-top:20px}',
    '.offer-card input[type=email]{width:100%;padding:13px 14px;border:1px solid var(--line,rgba(20,17,15,.22));background:#fff;color:var(--ink,#14110F);font-family:var(--sans,"Jost",sans-serif);font-size:13.5px;outline:none;transition:border-color .25s}',
    '.offer-card input[type=email]:focus{border-color:var(--ink,#14110F)}',
    '.offer-card button[type=submit]{width:100%;padding:14px 20px;background:var(--ink,#14110F);color:var(--paper,#FBF9F4);border:0;font-family:var(--sans,"Jost",sans-serif);font-size:10px;letter-spacing:.26em;text-transform:uppercase;cursor:pointer;transition:background .3s}',
    '.offer-card button[type=submit]:hover{background:var(--wine,#4A1420)}',
    '.offer-card button[type=submit]:disabled{opacity:.5;cursor:not-allowed}',
    '.offer-card .skip{display:inline-block;margin-top:14px;padding:4px 0;background:none;border:0;border-bottom:1px solid var(--line,rgba(20,17,15,.22));color:var(--ink-3,#8B837B);font-family:var(--sans,"Jost",sans-serif);font-size:10px;letter-spacing:.22em;text-transform:uppercase;cursor:pointer}',
    '.offer-card .skip:hover{color:var(--ink,#14110F);border-color:var(--ink,#14110F)}',
    '.mm-modal video{display:block;width:100%;height:auto;background:#000}',
    '.mm-close{position:absolute;top:-14px;right:-14px;width:34px;height:34px;border-radius:50%;background:var(--paper,#FBF9F4);border:1px solid var(--ink,#14110F);font-size:13px;line-height:1;color:var(--ink,#14110F);cursor:pointer;display:grid;place-items:center}',
    '.mm-close:hover{background:var(--ink,#14110F);color:var(--paper,#FBF9F4)}',
    '@media(max-width:700px){.mm-close{top:10px;right:10px}}',

    '.offer-wrap{position:fixed;right:20px;bottom:20px;z-index:120;display:flex;align-items:center;gap:6px;transition:opacity .3s,transform .3s,bottom .3s}',
    'body.mm-has-consent .offer-wrap{bottom:76px}',
    '.offer-wrap.hide{opacity:0;transform:translateY(8px);pointer-events:none}',
    '.offer-btn{display:inline-flex;align-items:center;gap:8px;padding:12px 18px;background:var(--ink,#14110F);color:var(--paper,#FBF9F4);font-size:9.5px;letter-spacing:.22em;text-transform:uppercase;border-radius:999px;box-shadow:0 12px 28px rgba(20,17,15,.22);transition:background .3s,transform .3s}',
    '.offer-btn:hover{background:var(--wine,#4A1420);transform:translateY(-1px)}',
    '.offer-x{flex:none;width:26px;height:26px;border-radius:50%;background:var(--paper,#FBF9F4);border:1px solid var(--line,rgba(20,17,15,.18));color:var(--ink-2,#3A3532);font-size:11px;line-height:1;box-shadow:0 6px 16px rgba(20,17,15,.15)}',
    '.offer-x:hover{background:var(--ink,#14110F);color:var(--paper,#FBF9F4)}',
    '.offer-err{margin-top:10px;font-size:12px;color:#B23A48}',
    '.offer-card .done-btn{margin-top:18px;padding:12px 22px;border:1px solid var(--ink,#14110F);background:transparent;color:var(--ink,#14110F);font-size:10px;letter-spacing:.22em;text-transform:uppercase;cursor:pointer}',
    '.offer-card .done-btn:hover{background:var(--ink,#14110F);color:var(--paper,#FBF9F4)}',
    '@media(max-width:700px){.offer-wrap{right:12px;bottom:16px}body.mm-has-consent .offer-wrap{bottom:108px}}'
  ].join('\n');
  document.head.appendChild(style);

  function modal(inner, frameClass) {
    var m = document.createElement('div');
    m.className = 'mm-modal';
    m.innerHTML = '<div class="frame' + (frameClass ? ' ' + frameClass : '') + '"><button class="mm-close" type="button" aria-label="Close">✕</button>' + inner + '</div>';
    document.body.appendChild(m);
    function close() { m.classList.remove('open'); document.documentElement.style.overflow = ''; }
    m.querySelector('.mm-close').addEventListener('click', close);
    m.addEventListener('click', function (e) { if (e.target === m) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    return {
      open: function () { m.classList.add('open'); document.documentElement.style.overflow = 'hidden'; },
      close: close
    };
  }

  /* ---------- film lightbox ---------- */
  var filmBtns = document.querySelectorAll('[data-film]');
  if (filmBtns.length) {
    var player = modal('<video src="/assets/media/brand-film.mp4?v=flow2026b" controls playsinline preload="none"></video>');
    var videoEl = player && document.querySelector('.mm-modal video');
    filmBtns.forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        player.open();
        if (videoEl && videoEl.readyState < 1) videoEl.load();
      });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && videoEl && !videoEl.paused) videoEl.pause();
    });
    document.addEventListener('click', function (e) {
      var m = e.target.closest && e.target.closest('.mm-modal');
      if (!m && videoEl && !videoEl.paused) videoEl.pause();
    });
  }

  /* ---------- first-order offer ---------- */
  var KEY = 'mm-offer';
  var state = null;
  try { state = localStorage.getItem(KEY); } catch (e) {}
  if (state === 'done' || state === 'closed') return;

  var offer = modal(
    '<div class="offer-card" id="offerCard">'
    + '<div class="eyebrow2">First order</div>'
    + '<h3>Unlock <em>15%</em> on the first box.</h3>'
    + '<p>Leave your email — the code shows right away, and lands in your inbox.</p>'
    + '<form id="offerForm"><input id="offerEmail" type="email" required placeholder="name@mail.com" aria-label="Email address">'
    + '<button type="submit">Get 15% code</button></form>'
    + '<p class="offer-err" id="offerErr" hidden></p>'
    + '<button class="skip" type="button" id="offerSkip">No thanks</button>'
    + '</div>',
    'narrow'
  );

  // The pill gets its own dismiss button, and hides while the buy box is on
  // screen so it never covers the size / shape / add-to-bag controls.
  var wrapEl = document.createElement('div');
  wrapEl.className = 'offer-wrap';
  var pill = document.createElement('button');
  pill.type = 'button';
  pill.className = 'offer-btn';
  pill.textContent = '🎁 Claim 15% off';
  pill.addEventListener('click', function () { offer.open(); });
  var pillX = document.createElement('button');
  pillX.type = 'button';
  pillX.className = 'offer-x';
  pillX.setAttribute('aria-label', 'Dismiss offer');
  pillX.textContent = '✕';
  wrapEl.appendChild(pill);
  wrapEl.appendChild(pillX);
  document.body.appendChild(wrapEl);

  function forgetPill() {
    try { localStorage.setItem(KEY, 'closed'); } catch (err) {}
    wrapEl.remove();
  }
  pillX.addEventListener('click', forgetPill);

  // Scroll-based (not IntersectionObserver): fires reliably in every context,
  // and matches how the rest of this file watches the viewport.
  var buyBox = document.querySelector('.buy') || document.getElementById('addBtn');
  var hasHero = !!document.querySelector('.hero');
  function pillCheck() {
    var hideForHero = hasHero && window.scrollY < 160;
    var hideForBuy = false;
    if (buyBox) {
      var r = buyBox.getBoundingClientRect();
      hideForBuy = r.top < window.innerHeight * 0.95 && r.bottom > 0;
    }
    wrapEl.classList.toggle('hide', hideForHero || hideForBuy);
  }
  window.addEventListener('scroll', pillCheck, { passive: true });
  window.addEventListener('resize', pillCheck);
  pillCheck();

  document.body.addEventListener('click', function (e) {
    if (e.target && e.target.id === 'offerSkip') {
      forgetPill();
      offer.close();
    }
  });

  document.addEventListener('submit', function (e) {
    if (!e.target || e.target.id !== 'offerForm') return;
    e.preventDefault();
    var em = document.getElementById('offerEmail').value.trim();
    var errEl = document.getElementById('offerErr');
    var btn = e.target.querySelector('button[type=submit]');
    btn.disabled = true;
    errEl.hidden = true;
    fetch('/api/subscribe', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: em })
    })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (res) {
        if (!res.ok || !res.j || !res.j.promoCode) {
          throw new Error((res.j && res.j.error) || 'Could not get the code — try again in a moment.');
        }
        try { localStorage.setItem('mm-promo', res.j.promoCode); } catch (err) {}
        try { localStorage.setItem(KEY, 'done'); } catch (err) {}
        wrapEl.remove();
        document.getElementById('offerCard').innerHTML =
          '<div class="eyebrow2">First order</div>'
          + '<h3>Your code: <em>' + res.j.promoCode + '</em></h3>'
          + '<p>' + (res.j.emailed
            ? 'Saved — we also sent it to your inbox. It is pre-filled in your bag at checkout.'
            : 'Saved. It is pre-filled in your bag at checkout; inbox delivery may be delayed.') + '</p>'
          + '<button class="done-btn" type="button" id="offerDone">Back to the shop</button>';
        var doneBtn = document.getElementById('offerDone');
        if (doneBtn) doneBtn.addEventListener('click', function () { offer.close(); });
      })
      .catch(function (ex) {
        btn.disabled = false;
        errEl.hidden = false;
        errEl.textContent = (ex && ex.message) || 'Something went wrong — try again.';
      });
  });

  // show once, after the visitor has engaged a little
  var shown = false;
  function maybeShow() {
    if (shown) return;
    if (window.scrollY > window.innerHeight * 0.6) {
      shown = true;
      offer.open();
      window.removeEventListener('scroll', maybeShow);
    }
  }
  window.addEventListener('scroll', maybeShow, { passive: true });
})();