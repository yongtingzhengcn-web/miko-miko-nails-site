/* Miko Miko — polish layer: stagger the .rv reveals within each section. */
(function(){
  'use strict';
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var els = document.querySelectorAll('.rv');
  els.forEach(function(el){
    var scope = el.parentElement;
    var siblings = scope ? Array.prototype.slice.call(scope.querySelectorAll(':scope > .rv')) : [];
    var i = siblings.indexOf(el);
    if (i < 0){
      var section = el.closest('section, main, .wrap');
      if (section){
        siblings = Array.prototype.slice.call(section.querySelectorAll(':scope > .rv'));
        i = siblings.indexOf(el);
      }
    }
    if (i > 0) el.style.setProperty('--d', Math.min(i, 6) * 90 + 'ms');
  });
})();
