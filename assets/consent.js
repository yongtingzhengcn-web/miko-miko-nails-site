/* Miko Miko — analytics consent bar.
 * GA4 (and any future pixel) loads only after "Accept": the choice is stored in
 * localStorage 'mm-consent' and assets/tracking.js gates every pixel on it.
 * Declining sets 'declined' — nothing is tracked, and the bar never shows again.
 * Injected on every page by tools/build.mjs (defer, right after tracking.js).
 */
(function () {
  'use strict';
  var KEY = 'mm-consent';
  var cur = null;
  try { cur = localStorage.getItem(KEY); } catch (e) {}
  if (cur === 'granted' || cur === 'declined') return;

  var css = document.createElement('style');
  css.textContent = [
    '.mm-consent{position:fixed;left:20px;bottom:20px;z-index:130;max-width:340px;padding:16px 18px;background:#14110F;color:#FBF9F4;box-shadow:0 12px 28px rgba(20,17,15,.25)}',
    '.mm-consent p{font-family:"Jost","Helvetica Neue",Arial,sans-serif;font-size:12px;line-height:1.6;letter-spacing:.02em}',
    '.mm-consent a{border-bottom:1px solid rgba(251,249,244,.4)}',
    '.mm-consent .row{display:flex;gap:10px;margin-top:12px;flex-wrap:wrap}',
    '.mm-consent button{font-family:"Jost","Helvetica Neue",Arial,sans-serif;padding:9px 14px;font-size:9.5px;letter-spacing:.2em;text-transform:uppercase;border:1px solid rgba(251,249,244,.5);cursor:pointer;background:none;color:inherit}',
    '.mm-consent button.ok{background:#FBF9F4;color:#14110F;border-color:#FBF9F4}',
    '.mm-consent button.ok:hover{background:#fff}',
    '.mm-consent button.no:hover{border-color:#fff}',
    '@media(max-width:700px){.mm-consent{left:12px;right:12px;bottom:12px;max-width:none}}'
  ].join('\n');
  document.head.appendChild(css);

  var bar = document.createElement('div');
  bar.className = 'mm-consent';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Analytics consent');
  bar.innerHTML = '<p>We use Google Analytics to see which pages work. Nothing loads until you say yes. <a href="/privacy">Privacy</a>.</p>'
    + '<div class="row"><button class="ok" type="button" id="mmConsentOk">Accept</button>'
    + '<button class="no" type="button" id="mmConsentNo">No thanks</button></div>';
  document.body.appendChild(bar);

  function decide(v) {
    try { localStorage.setItem(KEY, v); } catch (e) {}
    bar.remove();
    if (v === 'granted' && window.MM_TRACKING_CONSENT) window.MM_TRACKING_CONSENT.boot();
  }
  bar.querySelector('#mmConsentOk').addEventListener('click', function () { decide('granted'); });
  bar.querySelector('#mmConsentNo').addEventListener('click', function () { decide('declined'); });
})();