#!/usr/bin/env node
/**
 * Build the deployable Cloudflare Pages artifact.
 *
 *   node tools/build.mjs
 *
 * - copies the static site into dist/
 * - renames index-v13-chanel.html -> index.html and rewrites links to it
 * - generates functions/_catalog.js from assets/sets.js (server-authoritative prices)
 */
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync, existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const DIST = join(ROOT, 'dist');

// Canonical origin for canonicals, og:url, JSON-LD, sitemap and robots.
const SITE = process.env.SITE_URL || 'https://mikomikonails.com';

// ---- catalog (parsed once; used for static rendering, category pages and product pages) ----
function loadSets() {
  const src = readFileSync(join(ROOT, 'assets', 'sets.js'), 'utf8');
  const rows = [];
  for (const m of src.matchAll(/[{]slug:'([^']+)',\s*cat:'([^']+)',\s*n:'([0-9]+)', name:'([^']+)', price:([0-9.]+), img:'([^']+)'(?:, images:\[([^\]]*)\])?, finish:'([^']*)', lede:'([^']*)'/g)) {
    const imgs = (m[7] || '').match(/'([^']+)'/g)?.map(s => s.slice(1, -1)) || [];
    const altImg = imgs[1] || '';
    rows.push({ slug: m[1], cat: m[2], n: m[3], name: m[4], price: parseFloat(m[5]), img: m[6], altImg, finish: m[8], lede: m[9] });
  }
  return rows;
}
const SETS = loadSets();
// Holiday capsule first: Christmas (23-27,30) + NYE (28,29,31), then year-round sets, then Halloween sets last.
const HOLIDAY_NUMS = new Set(['23','24','25','26','27','28','29','30','31']);
const HALLOWEEN_NUMS = new Set(['01','02','03','04','05','06','07','08','49','50','51']);
SETS.sort((a,b) => {
  const rank = (p) => HOLIDAY_NUMS.has(p.n) ? 0 : HALLOWEEN_NUMS.has(p.n) ? 2 : 1;
  return (rank(a) - rank(b)) || (parseInt(a.n) - parseInt(b.n));
});
const money = (n) => '$' + (Math.round(n * 100) / 100).toFixed(2).replace(/\.00$/, '');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const haystack = (p) => (p.name + ' ' + p.finish + ' ' + p.lede + ' ' + p.cat + ' ' + p.n + ' ' + p.slug).toLowerCase();

// Keyword landing pages (SEO item 8) — matched by cat/finish/set-number so they stay in sync
// with the catalog without a second hand-maintained list.
const CATEGORIES = [
  { slug: 'cat-eye-press-on-nails', cat: 'cat', h1: 'Cat-eye press-on nails.', intro: 'Magnetic cat-eye sets — hand-painted velvet shimmer, $26.99–$34.99. Buy 2, get 1 free.', title: 'Cat Eye Press-On Nails — Hand-Painted Gel | Miko Miko', desc: 'Magnetic cat-eye gel press-on nails — hand-painted, $26.99–$34.99. Buy 2, get 1 free. Free express on 3+ sets.' },
  { slug: 'french-tip-press-on-nails', finish: 'French tip', h1: 'French tip press-on nails.', intro: 'French tip sets — polka dot, micro French, silk French. $29.99–$31.99. Buy 2, get 1 free.', title: 'French Tip Press-On Nails — Hand-Painted Gel | Miko Miko', desc: 'Hand-painted French tip press-on nails, $29.99–$31.99. Buy 2, get 1 free. Free express on 3+ sets.' },
  { slug: 'christmas-press-on-nails', nums: ['23', '24', '25', '26', '27', '30'], h1: 'Christmas press-on nails.', intro: 'Christmas capsule — Snowfall Noel, Santa Red Velvet, Holiday Gold and more. $29.99–$32.99. Buy 2, get 1 free.', title: 'Christmas Press-On Nails — Hand-Painted Gel | Miko Miko', desc: 'Christmas press-on nails — Snowfall Noel, Santa Red Velvet, Holiday Gold and more. Buy 2, get 1 free. Free express on 3+ sets.' },
  { slug: 'new-years-eve-press-on-nails', nums: ['28', '29', '31'], h1: 'New Year’s Eve press-on nails.', intro: 'New Year’s Eve capsule — Champagne NYE Chrome, Champagne Shimmer French, Black Gold Party. Buy 2, get 1 free.', title: 'New Year’s Eve Press-On Nails — Hand-Painted Gel | Miko Miko', desc: 'NYE press-on nails — Champagne NYE Chrome, Champagne Shimmer French and Black Gold Party. Buy 2, get 1 free. Free express on 3+ sets.' },
  { slug: 'mocha-cat-eye-press-on-nails', nums: ['09', '46', '47'], h1: 'Mocha cat-eye press-on nails.', intro: 'Mocha cat-eye trio — Mocha Muse, Iced Mocha, Golden Mocha. Warm coffee-brown magnetic glow. Buy 2, get 1 free.', title: 'Mocha Cat Eye Press-On Nails — Hand-Painted Gel | Miko Miko', desc: 'Mocha cat-eye press-on nails — Mocha Muse, Iced Mocha and Golden Mocha. $28.99–$32.99. Buy 2, get 1 free.' },
];
function catMatch(cat, p) {
  if (cat.cat) return p.cat === cat.cat;
  if (cat.finish) return p.finish === cat.finish;
  if (cat.nums) return cat.nums.includes(p.n);
  return false;
}
function catSets(cat) { return SETS.filter((p) => catMatch(cat, p)); }

function staticCard(p) {
  const alt = p.altImg ? `<img class="alt" src="${p.altImg}" alt="${esc(p.name)} — detail" loading="lazy" decoding="async">` : '';
  return `<a class="card" href="/p/${p.slug}" data-cat="${p.cat}" data-hay="${esc(haystack(p))}">\n  <div class="ph"><img class="main" src="${p.img}" alt="${esc(p.name)}" loading="lazy" decoding="async">${alt}<button class="add" type="button" data-slug="${p.slug}" data-name="${esc(p.name)}">Add</button></div>\n  <div class="meta"><span>${esc(p.name)}</span><span class="pr">${money(p.price)}</span></div>\n</a>`;
}
function staticSet(p) {
  const alt = p.altImg ? `<img class="alt" src="${p.altImg}" alt="${esc(p.name)} — detail" loading="lazy" decoding="async">` : '';
  return `<li class="set" data-slug="${p.slug}" data-name="${esc(p.name)}" data-hay="${esc(haystack(p))}">\n  <div class="ph"><a href="/p/${p.slug}" aria-label="${esc(p.name)}"><img class="main" src="${p.img}" alt="${esc(p.name)}" loading="lazy" decoding="async">${alt}</a><button class="add" type="button" data-slug="${p.slug}" data-name="${esc(p.name)}">Add</button></div>\n  <div class="set-foot"><a class="name" href="/p/${p.slug}">${esc(p.name)}<small>Set ${p.n} · ${esc(p.finish)}</small></a><span class="price">${money(p.price)}</span></div>\n</li>`;
}

function metaFor(out) {
  const map = {
    'index.html': ['Hand-Painted Gel Press-On Nails | Miko Miko', 'Handmade gel press-on nails, $26.99–$35.99. Buy 2, get 1 free. Free express on 3+ sets.', '/'],
    'collection.html': ['Hand-Painted Gel Press-On Nails — All Sets | Miko Miko', 'Shop all 51 hand-painted gel press-on nail sets, $26.99–$35.99. Buy 2, get 1 free. Free express on 3+ sets.', '/collection'],
    'sizing.html': ['Size Guide — Hand-Painted Gel Press-On Nails | Miko Miko', 'Measure five nail beds in millimetres and read your size. Free fit replacements included.', '/sizing'],
    'box.html': ['Three-Set Gift Box — Hand-Painted Gel Press-On Nails | Miko Miko', 'Pick any three sets: the cheapest is free, express shipping and a glue kit included.', '/box'],
    'care.html': ['Care & Application — Hand-Painted Gel Press-On Nails | Miko Miko', 'Apply in ten minutes, remove with warm water. Wear: 3–5 days with tabs, 2–3 weeks with glue. No lamp, no drill.', '/care'],
    'about.html': ['About the Studio — Miko Miko', 'A small studio painting hand-painted gel press-on nails with real salon gel since 2026.', '/about'],
    'contact.html': ['Contact — Miko Miko', 'Write to the studio about an order, a fit issue, or the first-order code.', '/contact'],
    'bag.html': ['Your Bag — Miko Miko', 'Review the bag and check out.', '/bag'],
    'privacy.html': ['Privacy Policy — Miko Miko', 'What the studio collects, why, and how to have it removed.', '/privacy'],
    'terms.html': ['Terms of Sale — Miko Miko', 'Pricing, shipping, free fit replacements and returns.', '/terms'],
    'success.html': ['Order Received — Miko Miko', 'Thanks — your order is on its way.', '/success'],
    '404.html': ['Page Not Found — Miko Miko', 'That page is gone. Try the shop.', '/404.html'],
    'redesign.html': ['Miko Miko — Atelier Kinetic Flagship Preview', 'Hand-painted salon gel press-on nails, crafted in five cured layers. Buy 2, get 1 free.', '/redesign'],
  };
  for (const cat of CATEGORIES) {
    map[cat.slug + '.html'] = [cat.title, cat.desc, '/' + cat.slug];
  }
  return map[out] || ['Miko Miko', 'Hand-painted gel press-on nails with a real salon gel finish.', '/' + out];
}

function injectMeta(html, out) {
  const [title, desc, path] = metaFor(out);
  const img = SITE + '/assets/gen/hero-social.webp';
  const url = SITE + path;
  // keep <title>/<meta name="description"> in sync with og:* — one source of truth
  html = html.replace(/<title>[^<]*<\/title>/i, '<title>' + title + '</title>');
  const hasDesc = /<meta name="description"/i.test(html);
  if (hasDesc) html = html.replace(/<meta name="description"[^>]*>/i, '<meta name="description" content="' + desc + '">');
  if (html.includes('property="og:title"')) return html.replace('</head>', '<script src="/assets/tracking.js" defer></script>\n<script src="/assets/consent.js" defer></script>\n</head>');
  const tags = [
    '<link rel="icon" href="/assets/favicon.png">',
    '<link rel="apple-touch-icon" href="/assets/favicon.png">',
    '<link rel="canonical" href="' + url + '">',
    ...(hasDesc ? [] : ['<meta name="description" content="' + desc + '">']),
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Miko Miko">',
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${desc}">`,
    `<meta property="og:image" content="${img}">`,
    `<meta property="og:url" content="${url}">`,
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:title" content="${title}">`,
    `<meta name="twitter:description" content="${desc}">`,
    `<meta name="twitter:image" content="${img}">`,
    '<script src="/assets/tracking.js" defer></script>',
    '<script src="/assets/consent.js" defer></script>'
  ].join('\n');
  return html.replace('</head>', tags + '\n</head>');
}

const PAGES = [
  'index-v13-chanel.html', 'redesign.html', 'about.html', 'product.html', 'collection.html',
  'bag.html', 'care.html', 'contact.html', 'success.html',
  'sizing.html', 'box.html', 'privacy.html', 'terms.html', '404.html',
];

rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });

for (const page of PAGES) {
  const src = join(ROOT, page);
  if (!existsSync(src)) throw new Error('missing page: ' + page);
  let html = readFileSync(src, 'utf8');
  const out = page === 'index-v13-chanel.html' ? 'index.html' : page;

  // the homepage now lives at the root
  html = html.replaceAll('index-v13-chanel.html#', '/#').replaceAll('index-v13-chanel.html', '/');

  // absolute asset + page paths (plain string replaces — no quote juggling)
  html = html.replaceAll('src="assets/', 'src="/assets/').replaceAll('href="assets/', 'href="/assets/');
  for (const name of PAGES.map((p) => p.replace('index-v13-chanel.html', 'index.html'))) {
    const target = name === 'index.html' ? '/' : name === '404.html' ? '/404.html' : '/' + name.replace(/\.html$/, '');
    html = html.replaceAll(`href="${name}`, `href="${target}`);
  }

  // server-rendered product links (SEO item 5) — homepage shows the 9 holiday sets; /collection shows all 51
  if (out === 'index.html') {
    const holidaySets = SETS.filter((p) => HOLIDAY_NUMS.has(p.n));
    html = html.replace('<ul class="sets" id="sets"></ul>', '<ul class="sets" id="sets">\n' + holidaySets.map(staticSet).join('\n') + '\n</ul>');
  }
  if (out === 'collection.html') {
    html = html.replace('<div class="grid" id="grid"></div>', '<div class="grid" id="grid">\n' + SETS.map(staticCard).join('\n') + '\n</div>');
    html = html.replace('<span class="search-count" id="searchCount">51 sets</span>', '<span class="search-count" id="searchCount">' + SETS.length + ' sets</span>');
  }

  if (out === 'index.html') {
    const orgLd = {
      '@context': 'https://schema.org/',
      '@graph': [
        { '@type': 'Organization', name: 'Miko Miko', url: SITE, logo: SITE + '/assets/favicon.png',
          description: 'Hand-painted gel press-on nails, made to order in a small studio.',
          sameAs: ['https://www.instagram.com/mikomiko.nails/', 'https://www.tiktok.com/@mikomikonails'] },
        { '@type': 'WebSite', name: 'Miko Miko', url: SITE },
      ],
    };
    html = html.replace('</head>', `<script type="application/ld+json">${JSON.stringify(orgLd)}</script>\n</head>`);
  }

  html = injectMeta(html, out);
  writeFileSync(join(DIST, out), html);
  console.log('page  ', out);
}

// ---- keyword landing pages (SEO item 8) — generated from the collection template ----
const collectionTemplate = readFileSync(join(ROOT, 'collection.html'), 'utf8');
for (const cat of CATEGORIES) {
  const sets = catSets(cat);
  let html = collectionTemplate;
  html = html.replaceAll('index-v13-chanel.html#', '/#').replaceAll('index-v13-chanel.html', '/');
  html = html.replaceAll('src="assets/', 'src="/assets/').replaceAll('href="assets/', 'href="/assets/');
  for (const name of PAGES.map((p) => p.replace('index-v13-chanel.html', 'index.html'))) {
    const target = name === 'index.html' ? '/' : name === '404.html' ? '/404.html' : '/' + name.replace(/\.html$/, '');
    html = html.replaceAll(`href="${name}`, `href="${target}`);
  }
  html = html.replace('<h1>The sets.</h1>', '<h1>' + esc(cat.h1) + '</h1>');
  html = html.replace(/<p class="lede">[^<]*<\/p>/, '<p class="lede">' + esc(cat.intro) + '</p>');
  html = html.replace('<div class="grid" id="grid"></div>', '<div class="grid" id="grid">\n' + sets.map(staticCard).join('\n') + '\n</div>');
  html = html.replace(/<span class="search-count" id="searchCount">[^<]*<\/span>/, '<span class="search-count" id="searchCount">' + sets.length + ' sets</span>');
  // keep the landing page focused on the keyword: hide the category chips
  html = html.replace('<div class="filters" id="filters" role="tablist" aria-label="Filter sets"></div>', '<div class="filters" id="filters" role="tablist" aria-label="Filter sets" style="display:none"></div>');
  const out = cat.slug + '.html';
  html = injectMeta(html, out);
  writeFileSync(join(DIST, out), html);
  console.log('page  ', out);
}

cpSync(join(ROOT, 'assets'), join(DIST, 'assets'), { recursive: true });
console.log('assets copied');

// ---- cache-bust js/css: /assets/* is immutable, so the URL must change with the content ----
const VERSIONED = ['sets.js', 'cart.js', 'currency.js', 'extras.js', 'drawer.js', 'polish.css', 'polish.js', 'tracking.js', 'consent.js', 'gen/hero-wide.webp', 'gen/hero-social.webp', 'gen/editorial-ritual.webp', 'gen/editorial-craft.webp', 'gen/editorial-keepsake.webp', 'gen/editorial-fit-hand.webp', 'media/brand-film.mp4'];
const stamp = {};
for (const file of VERSIONED) {
  const path = join(DIST, 'assets', file);
  if (!existsSync(path)) continue;
  stamp[file] = createHash('sha1').update(readFileSync(path)).digest('hex').slice(0, 8);
}
for (const name of ['index.html', 'redesign.html', 'about.html', 'product.html', 'collection.html', 'bag.html', 'care.html', 'contact.html', 'success.html', 'sizing.html', 'box.html', 'privacy.html', 'terms.html', '404.html', ...CATEGORIES.map((c) => c.slug + '.html')]) {
  const path = join(DIST, name);
  let html = readFileSync(path, 'utf8');
  let changed = false;
  for (const [file, hash] of Object.entries(stamp)) {
    const before = html;
    html = html.split('/assets/' + file).join('/assets/' + file + '?v=' + hash);
    if (html !== before) changed = true;
  }
  if (changed) writeFileSync(path, html);
}
console.log('cache-bust', JSON.stringify(stamp));

// drop editorial images the built pages never reference (keeps the upload small)
const builtHtml = PAGES.map((p) => {
  const out = p === 'index-v13-chanel.html' ? 'index.html' : p;
  return readFileSync(join(DIST, out), 'utf8');
}).join('\n');
const genDir = join(DIST, 'assets', 'gen');
let pruned = 0;
for (const file of readdirSync(genDir)) {
  if (!builtHtml.includes('gen/' + file)) {
    rmSync(join(genDir, file), { force: true });
    pruned++;
  }
}
console.log('pruned', pruned, 'unused editorial images');

// drop unreferenced product images (old png sources; sets.js only references webp)
const setsRefs = readFileSync(join(ROOT, 'assets', 'sets.js'), 'utf8');
const referenced = new Set();
for (const m of setsRefs.matchAll(/'(\/assets\/products\/[^']+)'/g)) referenced.add(m[1]);
const prodDir = join(DIST, 'assets', 'products');
if (existsSync(prodDir)) {
  for (const file of readdirSync(prodDir)) {
    if (!referenced.has('/assets/products/' + file)) {
      rmSync(join(prodDir, file), { force: true });
      pruned++;
    }
  }
}
console.log('pruned', pruned, 'unreferenced product/editorial images total');

// ---- server-side catalog, generated from the client catalog ----
const setsSrc = readFileSync(join(ROOT, 'assets', 'sets.js'), 'utf8');
const catalog = {};
for (const m of setsSrc.matchAll(/\{slug:'([^']+)',[^}]*?name:'([^']+)',\s*price:([0-9.]+)/g)) {
  catalog[m[1]] = { name: m[2], cents: Math.round(parseFloat(m[3]) * 100) };
}
const kit = setsSrc.match(/MM_KIT = \{slug:'sizing-kit', name:'([^']+)', price:([0-9.]+)/);
if (kit) catalog['sizing-kit'] = { name: kit[1], cents: Math.round(parseFloat(kit[2]) * 100) };

const fnDir = join(ROOT, 'functions');
mkdirSync(fnDir, { recursive: true });
writeFileSync(
  join(fnDir, '_catalog.js'),
  '// generated by tools/build.mjs — do not edit\nexport default ' + JSON.stringify(catalog, null, 2) + ';\n'
);
console.log('catalog', Object.keys(catalog).length, 'items');

// ---- Pages headers / redirects ----
writeFileSync(join(DIST, '_headers'), `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: DENY
  Strict-Transport-Security: max-age=31536000
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://www.google-analytics.com https://connect.facebook.net https://analytics.tiktok.com https://s.pinimg.com https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https://www.google-analytics.com https://*.google-analytics.com https://*.tiktok.com https://www.facebook.com; font-src 'self' https://fonts.gstatic.com; connect-src 'self' https://open.er-api.com https://www.google-analytics.com https://*.google-analytics.com https://analytics.google.com https://*.tiktok.com https://www.facebook.com https://cloudflareinsights.com; media-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'; worker-src 'self' blob:; upgrade-insecure-requests

/assets/*
  Cache-Control: public, max-age=31536000, immutable

/*.html
  Cache-Control: public, max-age=0, must-revalidate
`);

writeFileSync(join(DIST, '_redirects'), `/shop          /collection   301
/sets          /collection   301
/help          /care         301
/index-v13-chanel.html  /  301
/index.html  /  301
/product.html  /p/gothic-rose-noir  301
/about.html  /about  301
/bag.html  /bag  301
/box.html  /box  301
/care.html  /care  301
/collection.html  /collection  301
/contact.html  /contact  301
/privacy.html  /privacy  301
/sizing.html  /sizing  301
/success.html  /success  301
/terms.html  /terms  301
`);


// ---- static product pages: /p/<slug> with their own head + structured data ----
const productTemplate = readFileSync(join(DIST, 'product.html'), 'utf8');
mkdirSync(join(DIST, 'p'), { recursive: true });
const productRows = SETS.map((p) => ({ slug: p.slug, n: p.n, name: p.name, price: p.price, img: p.img, finish: p.finish, lede: p.lede }));
let generated = 0;
for (const p of productRows) {
  let html = productTemplate;
  // the template's injectMeta canonical is wrong for this page — the product loop adds its own
  html = html.replace(/<link rel="canonical" href="[^"]*">/g, '');
  const url = `${SITE}/p/${p.slug}`;
  const img = `${SITE}${p.img}`;
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${p.name} — Miko Miko</title>`);
  html = html.replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${p.lede}">`);
  html = html.replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${p.name} — Miko Miko">`);
  html = html.replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${p.lede}">`);
  html = html.replace(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${img}">`);
  html = html.replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${url}">`);
  html = html.replace(/<meta name="twitter:title" content="[^"]*">/, `<meta name="twitter:title" content="${p.name} — Miko Miko">`);
  html = html.replace(/<meta name="twitter:description" content="[^"]*">/, `<meta name="twitter:description" content="${p.lede}">`);
  html = html.replace(/<meta name="twitter:image" content="[^"]*">/, `<meta name="twitter:image" content="${img}">`);

  const ld = {
    '@context': 'https://schema.org/',
    '@type': 'Product',
    name: p.name,
    description: p.lede,
    image: [img],
    sku: p.slug,
    brand: { '@type': 'Brand', name: 'Miko Miko' },
    offers: {
      '@type': 'Offer',
      url,
      priceCurrency: 'USD',
      price: p.price.toFixed(2),
      availability: 'https://schema.org/InStock',
      itemCondition: 'https://schema.org/NewCondition',
    },
  };
  html = html.replace('</head>',
    `<link rel="canonical" href="${url}">\n<script type="application/ld+json">${JSON.stringify(ld)}</script>\n</head>`);
  html = html.replace('<body>', `<body>\n<script>window.MM_FIXED_SET=${JSON.stringify(p.slug)};</script>`);
  const eyebrow = HOLIDAY_NUMS.has(p.n) ? `Holiday drop — set ${p.n}` : `The collection — set ${p.n}`;
  html = html.replace(/(<div class="eyebrow" id="eyebrow">)[^<]*(<\/div>)/, `$1${eyebrow}$2`);

  writeFileSync(join(DIST, 'p', p.slug + '.html'), html);
  generated++;
}
console.log('product pages', generated);

const urls = ['/', '/collection', '/sizing', '/box', '/care', '/about', '/contact', '/privacy', '/terms', ...CATEGORIES.map((c) => '/' + c.slug)];
// honest lastmod: source file content mtime; products and category pages follow the catalog
const mtimeOf = (f) => { try { return statSync(join(ROOT, f)).mtime.toISOString().slice(0, 10); } catch { return ''; } };
const setsLM = mtimeOf('assets/sets.js');
const pageLM = {
  '/': mtimeOf('index-v13-chanel.html'), '/collection': mtimeOf('collection.html'), '/sizing': mtimeOf('sizing.html'),
  '/box': mtimeOf('box.html'), '/care': mtimeOf('care.html'), '/about': mtimeOf('about.html'), '/contact': mtimeOf('contact.html'),
  '/privacy': mtimeOf('privacy.html'), '/terms': mtimeOf('terms.html'),
};
const lm = (u) => { const dt = pageLM[u] || setsLM; return dt ? `<lastmod>${dt}</lastmod>` : ''; };
writeFileSync(join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /bag\nDisallow: /success\n\nSitemap: ${SITE}/sitemap.xml\n`);
writeFileSync(join(DIST, 'sitemap.xml'),
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
  + urls.map((u) => `  <url><loc>${SITE}${u}</loc>${lm(u)}</url>`).join('\n')
  + '\n' + productRows.map((p) => `  <url><loc>${SITE}/p/${p.slug}</loc>${lm('/p/' + p.slug)}</url>`).join('\n')
  + '\n</urlset>\n');
console.log('robots.txt + sitemap.xml written');

console.log('\ndist ready:', DIST);
