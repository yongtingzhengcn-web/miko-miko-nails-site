/* Miko Miko — analytics & ad-pixel loader (consent-gated).
 *
 * Fill in the IDs from the studio's analytics dashboards.
 * Any field left empty is disabled — no script is injected for it.
 * Nothing loads until the visitor accepts the analytics bar: assets/consent.js
 * renders that bar and stores the choice in localStorage 'mm-consent'.
 * The snippet is injected on every page by tools/build.mjs before </head>.
 */
window.MM_TRACKING = {
  ga4: 'G-64RYBNZGWF',  // Google Analytics 4 measurement ID
  meta: '',       // Meta (Facebook) Pixel ID, e.g. '1234567890123456'
  tiktok: '',     // TikTok Pixel ID, e.g. 'C0XXXXXXXXXXXXXXX'
  pinterest: '',  // Pinterest Tag ID, e.g. '1234567890123'
};

(function () {
  var cfg = window.MM_TRACKING || {};
  var d = document;
  var KEY = 'mm-consent';
  var booted = false;

  function load(src, attrs) {
    var s = d.createElement('script');
    s.async = true;
    s.src = src;
    for (var k in attrs) s.setAttribute(k, attrs[k]);
    d.head.appendChild(s);
    return s;
  }

  function boot() {
    if (booted) return;
    var choice = null;
    try { choice = localStorage.getItem(KEY); } catch (e) {}
    if (choice !== 'granted') return; // no analytics before consent
    booted = true;

    // GA4
    if (cfg.ga4) {
      window.dataLayer = window.dataLayer || [];
      function gtag() { window.dataLayer.push(arguments); }
      window.gtag = gtag;
      gtag('js', new Date());
      gtag('config', cfg.ga4);
      load('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(cfg.ga4));
    }

    // Meta Pixel
    if (cfg.meta) {
      (function (f, b, e, v, n, t, s) {
        if (f.fbq) return;
        n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
        if (!f._fbq) f._fbq = n;
        n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
        t = b.createElement('script'); t.async = true;
        t.src = e;
        s = b.getElementsByTagName('script')[0]; s.parentNode.insertBefore(t, s);
      })(window, document, 'https://connect.facebook.net/en_US/fbevents.js');
      window.fbq('init', cfg.meta);
      window.fbq('track', 'PageView');
    }

    // TikTok Pixel
    if (cfg.tiktok) {
      !(function (w, dt, t) {
        w.TiktokAnalyticsObject = t;
        var ttq = w[t] = w[t] || [];
        ttq.methods = ['page', 'track', 'identify', 'instances', 'debug', 'on', 'off', 'once'];
        ttq.setAndDefer = function (a) { ttq[a] = function () { ttq.push([a].concat(Array.prototype.slice.call(arguments, 0))); }; };
        for (var i = 0; i < ttq.methods.length; i++) ttq.setAndDefer(ttq.methods[i]);
        ttq.load = function (id) {
          var url = 'https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=' + id + '&lib=ttq';
          var s = dt.createElement('script'); s.async = true; s.src = url;
          var first = dt.getElementsByTagName('script')[0]; first.parentNode.insertBefore(s, first);
        };
        ttq.load(cfg.tiktok);
        ttq.page();
      })(window, document, 'ttq');
    }

    // Pinterest Tag
    if (cfg.pinterest) {
      window.pintrk = window.pintrk || function () { window.pintrk.queue.push(Array.prototype.slice.call(arguments)); };
      window.pintrk.queue = window.pintrk.queue || [];
      var script = d.createElement('script');
      script.async = true;
      script.src = 'https://s.pinimg.com/ct/core.js?v=3';
      var first = d.getElementsByTagName('script')[0];
      first.parentNode.insertBefore(script, first);
      window.pintrk('load', cfg.pinterest, { em: '1' });
      window.pintrk('page');
    }
  }

  window.MM_TRACKING_CONSENT = {
    boot: boot,
    choice: function () { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  };

  boot(); // fires immediately only when consent was already given
})();