/* Bag lives in localStorage so every page shares it. Buy-2-get-1 applies to sets only, cheapest unit free. */
(function(){
  'use strict';
  var KEY = 'mm-bag';

  function read(){
    try { return JSON.parse(localStorage.getItem(KEY)) || []; }
    catch (e) { return []; }
  }
  function write(items){
    localStorage.setItem(KEY, JSON.stringify(items));
    paint();
    if (window.MM && window.MM.onChange) window.MM.onChange();
  }
  function same(a, slug, size, shape){
    return a.slug === slug && a.size === size && a.shape === shape;
  }
  function add(slug, size, shape, qty){
    size = size || '';
    shape = slug === 'sizing-kit' ? '' : (shape || 'Medium almond');
    qty = qty || 1;
    var items = read();
    var hit = null;
    for (var i = 0; i < items.length; i++){
      if (same(items[i], slug, size, shape)) hit = items[i];
    }
    if (hit) hit.qty += qty;
    else items.push({slug:slug, size:size, shape:shape, qty:qty});
    write(items);
    return items;
  }
  function setQty(slug, size, shape, qty){
    var items = read().filter(function(i){
      if (!same(i, slug, size, shape)) return true;
      i.qty = qty;
      return qty > 0;
    });
    write(items);
  }
  function remove(slug, size, shape){ setQty(slug, size, shape, 0); }
  function findSet(slug){
    if (slug === 'sizing-kit') return window.MM_KIT;
    var sets = window.MM_SETS || [];
    for (var i = 0; i < sets.length; i++) if (sets[i].slug === slug) return sets[i];
    return null;
  }
  function lines(){
    return read().map(function(i){
      var set = findSet(i.slug);
      return {
        slug:i.slug, size:i.size, shape:i.shape, qty:i.qty,
        name: set ? set.name : i.slug,
        price: set ? set.price : 0,
        img: set ? set.img : ''
      };
    });
  }
  function quote(items){
    var units = [], extras = 0, sets = 0;
    items.forEach(function(i){
      if (i.slug === 'sizing-kit'){ extras += i.price * i.qty; return; }
      sets += i.qty;
      for (var n = 0; n < i.qty; n++) units.push(i.price);
    });
    units.sort(function(a, b){ return a - b; });
    var free = Math.floor(units.length / 3);
    var discount = 0;
    for (var i = 0; i < free; i++) discount += units[i];
    var sub = extras;
    for (var j = 0; j < units.length; j++) sub += units[j];
    return {sub:sub, discount:discount, total:Math.round((sub - discount) * 100) / 100, free:free, sets:sets};
  }
  function count(){
    return read().reduce(function(n, i){ return n + i.qty; }, 0);
  }
  function money(n){
    var s = (Math.round(n * 100) / 100).toFixed(2);
    return '$' + s.replace(/\.00$/, '');
  }
  function paint(){
    var n = count();
    var nodes = document.querySelectorAll('[data-bag-count]');
    for (var i = 0; i < nodes.length; i++) nodes[i].textContent = n;
  }
  function bindNav(){
    var tog = document.getElementById('navTog');
    var nav = document.getElementById('nav');
    if (!tog || !nav || tog.getAttribute('data-bound')) return;
    tog.setAttribute('data-bound', '1');
    tog.addEventListener('click', function(){
      var open = nav.classList.toggle('open');
      tog.setAttribute('aria-expanded', open ? 'true' : 'false');
      tog.textContent = open ? 'Close' : 'Menu';
    });
  }
  function mailtoBody(){
    var ls = lines();
    var q = quote(ls);
    var rows = ls.map(function(i){
      var extra = i.slug === 'sizing-kit' ? '' : (' · ' + i.size + ' · ' + i.shape);
      return i.qty + ' × ' + i.name + extra + ' — ' + money(i.price * i.qty);
    });
    rows.push('');
    rows.push('Subtotal ' + money(q.sub));
    if (q.discount) rows.push('3rd set free −' + money(q.discount));
    rows.push('Total ' + money(q.total));
    if (q.sets >= 3) rows.push('3-set box: free express shipping + resin glue kit.');
    return rows.join('\n');
  }

  function savedSize(){
    try { return localStorage.getItem('mm-size') || ''; } catch (e) { return ''; }
  }

  function url(slug){ return '/p/' + slug; }

  window.MM = {
    add:add, savedSize:savedSize, url:url, setQty:setQty, remove:remove, read:read, lines:lines, quote:quote,
    count:count, money:money, paint:paint, mailtoBody:mailtoBody, findSet:findSet,
    onChange:null
  };

  function boot(){ paint(); bindNav(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
