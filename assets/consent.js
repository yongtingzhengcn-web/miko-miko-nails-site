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
    '.mm-consent{position:fixed;left:0;right:0;bottom:0;z-index:130;padding:12px clamp(16px,5vw,48px);background:rgba(20,17,15,.95);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);color:#FBF9F4;border-top:1px solid rgba(251,249,244,.14);display:flex;align-items:center;justify-content:space-between;gap:14px 20px;flex-wrap:wrap}',
    '.mm-consent p{font-family:"Jost","Helvetica Neue",Arial,sans-serif;font-size:12px;line-height:1.5;letter-spacing:.02em;margin:0;color:rgba(251,249,244,.88)}',
    '.mm-consent a{color:#FBF9F4;border-bottom:1px solid rgba(251,249,244,.45)}',
    '.mm-consent .row{display:flex;gap:8px;flex-wrap:nowrap;flex:none}',
    '.mm-consent button{font-family:"Jost","Helvetica Neue",Arial,sans-serif;padding:8px 14px;font-size:9.5px;letter-spacing:.2em;text-transform:uppercase;border:1px solid rgba(251,249,244,.45);cursor:pointer;background:none;color:#FBF9F4;white-space:nowrap}',
    '.mm-consent button.ok{background:#FBF9F4;color:#14110F;border-color:#FBF9F4}',
    '.mm-consent button.ok:hover{background:#fff}',
    '.mm-consent button.no:hover{border-color:#fff}',
    '@media(max-width:700px){.mm-consent{padding:12px 14px;gap:10px}.mm-consent .row{width:100%}.mm-consent button{flex:1}}'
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
  document.body.classList.add('mm-has-consent');

  function decide(v) {
    try { localStorage.setItem(KEY, v); } catch (e) {}
    bar.remove();
    document.body.classList.remove('mm-has-consent');
    if (v === 'granted' && window.MM_TRACKING_CONSENT) window.MM_TRACKING_CONSENT.boot();
  }
  bar.querySelector('#mmConsentOk').addEventListener('click', function () { decide('granted'); });
  bar.querySelector('#mmConsentNo').addEventListener('click', function () { decide('declined'); });
})();