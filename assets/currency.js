/* Currency switcher.
   Prices are stored in USD. This wraps MM.money() so every price on the page converts,
   shows a button in the masthead, and remembers the choice.

   Rates come from open.er-api.com (no key, CORS-enabled) and are cached for 12 hours;
   the built-in table is only an offline fallback. Checkout always charges in USD, so the
   converted figures are indicative — the menu says so. */
(function () {
  'use strict';
  if (!window.MM || !window.MM.money) return;

  var CUR_KEY = 'mm-cur';
  var RATE_KEY = 'mm-rates';
  var TTL = 12 * 60 * 60 * 1000;

  var META = {
    USD: { sym: '$', dp: 2, label: 'USD' },
    EUR: { sym: '€', dp: 2, label: 'EUR' },
    GBP: { sym: '£', dp: 2, label: 'GBP' },
    CAD: { sym: 'CA$', dp: 2, label: 'CAD' },
    AUD: { sym: 'A$', dp: 2, label: 'AUD' },
    CNY: { sym: '¥', dp: 2, label: 'CNY' },
    JPY: { sym: '¥', dp: 0, label: 'JPY' }
  };

  // offline fallback only — the live table replaces it on load
  var FALLBACK = { USD: 1, EUR: 0.92, GBP: 0.79, CAD: 1.37, AUD: 1.52, CNY: 7.2, JPY: 152 };

  function readJSON(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; }
  }
  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  var code = 'USD';
  try { code = localStorage.getItem(CUR_KEY) || 'USD'; } catch (e) {}
  if (!META[code]) code = 'USD';

  var cache = readJSON(RATE_KEY, null);
  var rates = (cache && cache.rates) || FALLBACK;

  function rate(c) {
    var r = rates[c];
    return typeof r === 'number' && r > 0 ? r : 1;
  }

  /* ---- wrap the price formatter ---- */
  var usd = window.MM.money;
  window.MM.money = function (n) {
    if (code === 'USD') return usd(n);
    var m = META[code];
    var v = n * rate(code);
    var s = v.toFixed(m.dp);
    if (m.dp === 0) s = String(Math.round(v));
    return m.sym + s;
  };

  window.MM.currency = {
    get code() { return code; },
    list: function () { return Object.keys(META); }
  };

  function setCurrency(next) {
    if (!META[next]) return;
    try { localStorage.setItem(CUR_KEY, next); } catch (e) {}
    location.reload();
  }

  /* ---- UI ---- */
  function install() {
    var style = document.createElement('style');
    style.textContent = [
      '.cur{position:relative;display:inline-flex;align-items:center}',
      '.cur-btn{display:inline-flex;align-items:center;gap:6px;font-size:10.5px;letter-spacing:.3em;text-transform:uppercase;color:var(--ink-2);padding:0}',
      '.cur-btn:hover{color:var(--ink)}',
      '.cur-btn::after{content:\'\';width:0;height:0;border-left:3px solid transparent;border-right:3px solid transparent;border-top:4px solid currentColor;margin-left:2px;opacity:.7}',
      '.cur-menu{position:absolute;top:calc(100% + 12px);right:0;min-width:172px;background:var(--paper);border:1px solid var(--ink);padding:6px 0;display:none;z-index:120;box-shadow:0 18px 40px rgba(20,17,15,.10)}',
      '.cur.open .cur-menu{display:block}',
      '.cur-menu button{display:flex;justify-content:space-between;gap:16px;width:100%;padding:9px 14px;font-size:10px;letter-spacing:.22em;text-transform:uppercase;color:var(--ink-2);text-align:left}',
      '.cur-menu button:hover{background:var(--paper-2);color:var(--ink)}',
      '.cur-menu button.on{color:var(--ink);font-weight:500}',
      '.cur-menu .fine{padding:8px 14px 6px;margin-top:4px;border-top:1px solid var(--hair);font-size:9px;letter-spacing:.06em;text-transform:none;color:var(--ink-3);line-height:1.5}',
      '@media(max-width:899px){.cur-menu{right:-8px}}'
    ].join('\n');
    document.head.appendChild(style);

    var host = document.querySelector('.mast .r');
    if (!host) return;

    var wrap = document.createElement('div');
    wrap.className = 'cur';
    var options = Object.keys(META).map(function (c) {
      return '<button type="button" data-cur="' + c + '"' + (c === code ? ' class="on"' : '') + '>'
        + '<span>' + META[c].label + '</span><span>' + META[c].sym + '</span></button>';
    }).join('');

    wrap.innerHTML = '<button class="cur-btn" type="button" aria-haspopup="true" aria-expanded="false">'
      + code + '</button>'
      + '<div class="cur-menu" role="menu">' + options
      + '<div class="fine">Converted for reference. Checkout charges in USD.</div></div>';

    var btn = wrap.querySelector('.cur-btn');
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = wrap.classList.toggle('open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    wrap.querySelectorAll('[data-cur]').forEach(function (b) {
      b.addEventListener('click', function () { setCurrency(b.getAttribute('data-cur')); });
    });
    document.addEventListener('click', function () { wrap.classList.remove('open'); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') wrap.classList.remove('open'); });

    host.insertBefore(wrap, host.firstChild);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', install);
  } else {
    install();
  }

  /* ---- refresh rates in the background ---- */
  if (!cache || Date.now() - (cache.ts || 0) > TTL) {
    fetch('https://open.er-api.com/v6/latest/USD')
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || d.result !== 'success' || !d.rates) return;
        var keep = {};
        Object.keys(META).forEach(function (c) { if (d.rates[c]) keep[c] = d.rates[c]; });
        keep.USD = 1;
        rates = keep;
        writeJSON(RATE_KEY, { ts: Date.now(), rates: keep });
      })
      .catch(function () {});
  }
})();
