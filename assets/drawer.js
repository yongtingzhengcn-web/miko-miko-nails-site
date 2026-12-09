/* Slide-over bag, matching the original store's drawer.
   The nav Bag link opens it instead of navigating; the drawer has its own "open the bag"
   link for the full page (where checkout lives). */
(function () {
  'use strict';
  if (!window.MM || !window.MM.lines) return;
  if (location.pathname === '/bag' || /bag\.html$/.test(location.pathname)) return;

  var style = document.createElement('style');
  style.textContent = [
    '.dwrap{position:fixed;inset:0;z-index:8000;display:none}',
    '.dwrap.open{display:block}',
    '.dscrim{position:absolute;inset:0;background:rgba(20,17,15,.42);backdrop-filter:blur(2px)}',
    '.dpanel{position:absolute;top:0;right:0;height:100%;width:min(420px,92vw);background:var(--paper);border-left:1px solid var(--ink);display:flex;flex-direction:column;transform:translateX(100%);transition:transform .45s cubic-bezier(.16,1,.3,1)}',
    '.dwrap.open .dpanel{transform:none}',
    '.dhead{display:flex;align-items:center;justify-content:space-between;padding:20px var(--dpad,24px);border-bottom:1px solid var(--hair)}',
    '.dhead span{font-size:10px;letter-spacing:.28em;text-transform:uppercase;color:var(--ink-2)}',
    '.dclose{font-size:13px;line-height:1;color:var(--ink)}',
    '.dbody{flex:1;overflow-y:auto;padding:0 24px}',
    '.dline{display:grid;grid-template-columns:64px 1fr auto;gap:12px;padding:16px 0;border-bottom:1px solid var(--hair);align-items:center}',
    '.dline img{width:64px;height:64px;object-fit:cover;background:var(--paper-2)}',
    '.dline h4{font-family:var(--sans);font-size:13px;font-weight:400;color:var(--ink)}',
    '.dline small{display:block;margin-top:3px;font-size:10.5px;letter-spacing:.14em;text-transform:uppercase;color:var(--ink-3)}',
    '.dqty{display:flex;align-items:center;gap:8px;margin-top:8px;font-size:12px;font-variant-numeric:tabular-nums}',
    '.dqty button{width:22px;height:22px;border:1px solid var(--line);line-height:1}',
    '.dqty button:hover{border-color:var(--ink)}',
    '.drm{margin-top:6px;font-size:9.5px;letter-spacing:.16em;text-transform:uppercase;color:var(--ink-3)}',
    '.drm:hover{color:var(--ink)}',
    '.dprice{font-size:13px;font-variant-numeric:tabular-nums;text-align:right}',
    '.dempty{padding:40px 0;font-size:13px;color:var(--ink-2)}',
    '.dfoot{border-top:1px solid var(--ink);padding:18px 24px 22px}',
    '.drow{display:flex;justify-content:space-between;gap:12px;font-size:13px;font-variant-numeric:tabular-nums;padding:4px 0}',
    '.drow.total{font-size:15px;padding-top:10px;margin-top:6px;border-top:1px solid var(--hair)}',
    '.dcta{display:block;width:100%;margin-top:14px;padding:15px;background:var(--ink);color:var(--paper);text-align:center;font-size:10px;letter-spacing:.24em;text-transform:uppercase}',
    '.dcta:hover{background:var(--wine)}',
    '.dcont{display:block;width:100%;margin-top:10px;text-align:center;font-size:10px;letter-spacing:.24em;text-transform:uppercase;color:var(--ink-3)}',
    '.dcont:hover{color:var(--ink)}',
    '.dnote{margin-top:10px;font-size:11px;color:var(--ink-3);line-height:1.5}'
  ].join('\n');
  document.head.appendChild(style);

  var wrap = document.createElement('div');
  wrap.className = 'dwrap';
  wrap.innerHTML = '<div class="dscrim"></div>'
    + '<aside class="dpanel" role="dialog" aria-label="Bag">'
    + '<div class="dhead"><span>Your bag</span><button class="dclose" type="button" aria-label="Close">✕</button></div>'
    + '<div class="dbody" id="dbody"></div>'
    + '<div class="dfoot">'
    + '<div class="drow"><span>Subtotal</span><span id="dsub">$0</span></div>'
    + '<div class="drow" id="ddiscRow"><span>3rd set free</span><span id="ddisc">−$0</span></div>'
    + '<div class="drow total"><span>Total</span><span id="dtotal">$0</span></div>'
    + '<a class="dcta" href="/bag">Open the bag &amp; check out</a>'
    + '<button class="dcont" type="button" id="dcont">Continue shopping</button>'
    + '<p class="dnote">Shipping and the payment link are handled on the bag page.</p>'
    + '</div></aside>';
  document.body.appendChild(wrap);

  var body = wrap.querySelector('#dbody');

  function close() { wrap.classList.remove('open'); document.documentElement.style.overflow = ''; }
  function open() {
    render();
    wrap.classList.add('open');
    document.documentElement.style.overflow = 'hidden';
  }

  function render() {
    var lines = MM.lines();
    var q = MM.quote(lines);
    body.innerHTML = '';
    if (!lines.length) {
      body.innerHTML = '<p class="dempty">Nothing in it yet. <a href="/collection" style="border-bottom:1px solid var(--line)">Shop the drop</a>.</p>';
    } else {
      lines.forEach(function (l) {
        var row = document.createElement('div');
        row.className = 'dline';
        row.innerHTML = '<img src="' + (l.img || '') + '" alt="">'
          + '<div><h4>' + l.name + '</h4>'
          + '<small>' + (l.slug === 'sizing-kit' ? 'Sizing kit' : l.size + ' · ' + l.shape) + '</small>'
          + '<div class="dqty"><button type="button" data-act="dec">−</button><span>' + l.qty + '</span>'
          + '<button type="button" data-act="inc">+</button></div>'
          + '<button class="drm" type="button" data-act="rm">Remove</button></div>'
          + '<span class="dprice">' + MM.money(l.price * l.qty) + '</span>';
        row.querySelector('[data-act=dec]').addEventListener('click', function () { MM.setQty(l.slug, l.size, l.shape, l.qty - 1); });
        row.querySelector('[data-act=inc]').addEventListener('click', function () { MM.setQty(l.slug, l.size, l.shape, l.qty + 1); });
        row.querySelector('[data-act=rm]').addEventListener('click', function () { MM.remove(l.slug, l.size, l.shape); });
        body.appendChild(row);
      });
    }
    wrap.querySelector('#dsub').textContent = MM.money(q.sub);
    wrap.querySelector('#ddisc').textContent = '−' + MM.money(q.discount);
    wrap.querySelector('#ddiscRow').style.display = q.discount ? 'flex' : 'none';
    wrap.querySelector('#dtotal').textContent = MM.money(q.total);
  }

  MM.onChange = render;

  wrap.querySelector('.dclose').addEventListener('click', close);
  wrap.querySelector('.dscrim').addEventListener('click', close);
  wrap.querySelector('#dcont').addEventListener('click', close);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });

  // the nav Bag link opens the drawer instead of navigating
  document.querySelectorAll('.mast .r a[href$="/bag"], .mast .r a[href$="bag.html"], .mast .r a[href="/bag"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      open();
    });
  });
})();
