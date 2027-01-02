/* Devori — live catalogue overlay.

   Product edits made in the admin panel live in Supabase. This file reads them
   and applies them on top of the prebuilt pages, so a changed price, name,
   description, category, photo or visibility shows up without a rebuild.

   It never blocks the page: if Supabase cannot be reached, or returns nothing,
   the pages stay exactly as they are and products.json keeps working. */
(function () {
  'use strict';

  var API = 'https://fhxkxqmuhucsmydbicsn.supabase.co';
  var KEY = 'sb_publishable_U168ErbWs0fp0SvNoAPR3A_6TCQqtOL';
  var SEL = 'id,name,price,cat,description,photos,photo,specs,is_new,is_best,live,sort,has_page';
  var CACHE = 'devori_live_v2';
  /* the order page asks this before it sends anything: ok is true only when
     the catalogue came back from the server in this visit. Cached rows are
     fine for a price, never for whether a product still exists. */
  window.DVLive = { ok: false, count: 0, has: function (id) { var r = byId && byId[id]; return !!r && r.live !== false; } };
  var BASE = /\/(p|c)\//.test(location.pathname) ? '../' : '';

  var CATNAME = {
    kitchen: 'أدوات المطبخ', cups: 'أكواب وزجاجات', serve: 'تقديم وسرفيس',
    storage: 'التخزين والتنظيم', clean: 'النظافة والغسيل', bath: 'الحمام والعناية',
    decor: 'البيت والديكور', other: 'متفرقات', ramadan: 'رمضان والفوانيس'
  };

  var rows = null;          // live rows from Supabase
  var byId = {};            // id -> row
  var ready = null;         // promise of rows (or null on failure)
  var origFetch = window.fetch ? window.fetch.bind(window) : null;
  var baseJson = null, basePromise = null;
  var applying = false;

  /* the struck price always comes from the page's own rule (sell ÷ 0.8), so a
     price edited in the panel never leaves a stale "before" price behind */
  function struck(n, r) {
    n = +n || 0;
    if (!n) { return n; }
    var o = r && r.specs ? +r.specs.old_price : 0;
    if (o && o > n) { return o; }
    return window.dvOld ? window.dvOld(n, r && r.id) : Math.floor(n*1.25+0.5);
  }

  /* ---------- helpers ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
    });
  }
  function isUrl(p) { return /^https?:\/\//.test(p || ''); }
  function imgSrc(p) {
    if (!p) { return ''; }
    if (isUrl(p)) { return p; }
    return BASE + 'assets/photos/' + p;
  }
  /* a card draws a thumbnail: give it the small file at 480w and the full one at
     1200w, so a phone downloads the thumb instead of the photograph. The product
     page and the gallery keep the full size. */
  function thumbOf(p) {
    return p.replace(/\.jpe?g$/i, '.webp');
  }
  function imgSet(p) {
    if (!p || isUrl(p)) { return ''; }
    return BASE + 'assets/photos/s/' + thumbOf(p) + ' 480w, ' + imgSrc(p) + ' 1200w';
  }
  function priceHTML(existing, price, r) {
    var p = parseInt(price, 10);
    if (isNaN(p)) { return existing; }
    var txt = p + ' جنيه';
    if (!existing) { return txt; }
    /* keep showing a struck price wherever the page shows one, on the site's rule */
    var m = /<s>([^<]*)<\/s>/.exec(existing);
    if (m) { return '<s>' + struck(p, r) + ' جنيه</s> ' + txt; }
    return txt;
  }
  function index() {
    byId = {};
    for (var i = 0; i < rows.length; i++) { byId[rows[i].id] = rows[i]; }
  }

  /* ---------- data ---------- */
  function readCache() {
    try {
      var c = JSON.parse(localStorage.getItem(CACHE) || 'null');
      return (c && c.rows && c.rows.length) ? c.rows : null;
    } catch (e) { return null; }
  }
  function writeCache(list) {
    try { localStorage.setItem(CACHE, JSON.stringify({ t: Date.now(), rows: list })); } catch (e) {}
  }
  /* the products table answers at most 1000 rows per request, so the catalogue
     is fetched a page at a time: a short page means the end of the list */
  function fetchRows() {
    var PAGE = 1000, MAX = 20, all = [];
    function page(offset) {
      var url = API + '/rest/v1/products?select=' + SEL + '&order=sort.asc&limit=' + PAGE + '&offset=' + offset;
      return origFetch(url, { headers: { apikey: KEY, Accept: 'application/json' } })
        .then(function (r) { if (!r.ok) { throw new Error('http ' + r.status); } return r.json(); })
        .then(function (list) {
          if (!list || !list.length) { return all; }
          all = all.concat(list);
          if (list.length < PAGE || offset / PAGE + 1 >= MAX) { return all; }
          return page(offset + PAGE);
        });
    }
    return page(0).then(function (list) {
      if (!list || !list.length) { throw new Error('empty'); }
      return list;
    });
  }
  function catalog() {
    if (ready) { return ready; }
    var cached = readCache();
    if (cached) { rows = cached; index(); applySoon(); }
    ready = fetchRows().then(function (list) {
      rows = list; index(); writeCache(list); applySoon();
      window.DVLive.ok = true; window.DVLive.count = list.length;
      return list;
    }).catch(function () {
      window.DVLive.ok = false;
      return rows;
    });
    return ready;
  }
  function base() {
    if (baseJson) { return Promise.resolve(baseJson); }
    if (!basePromise) {
      basePromise = origFetch(BASE + 'assets/products.json', { cache: 'no-cache' })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          baseJson = j;
          (((j && j.products) || [])).forEach(function (q) {
            if (q.variants && q.variants.length) { VARIANTS[q.id] = q.variants; }
          });
          applySoon();
          syncSizePick();
          return j;
        });
    }
    return basePromise;
  }
  function overlay(p, r) {
    var q = {};
    for (var k in p) { if (Object.prototype.hasOwnProperty.call(p, k)) { q[k] = p[k]; } }
    if (r.name) { q.name = r.name; }
    if (r.cat) { q.cat = r.cat; }
    var rp = parseInt(r.price, 10);
    if (!isNaN(rp) && rp > 0) { q.price = rp; q.priceText = rp + ' جنيه'; }
    if (r.photos && r.photos.length) {
      q.photos = r.photos;
      q.photo = r.photo || r.photos[0];
    }
    if (r.specs && Object.keys(r.specs).length) { q.specs = r.specs; }
    q.new = !!r.is_new;
    q.best = !!r.is_best;
    if (r.description) { q.desc = r.description; }
    return q;
  }
  /* one price, one place: the products table is what the admin panel writes,
     so the row's price is the number the shop shows, on the page, on the cards
     and in the buy bar. products.json stays behind it for the first paint and
     for anything that fails to load, so a blocked request or a slow connection
     still shows a price instead of a blank. */
  function basePriceOf(id) {
    var j = baseJson;
    if (!j) { return null; }
    var list = j.products || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) { return list[i].price; }
    }
    return null;
  }
  function priceFor(r) {
    var rp = r ? parseInt(r.price, 10) : NaN;
    if (!isNaN(rp) && rp > 0) { return rp; }
    return basePriceOf(r.id);
  }

  function fromRow(r) {
    return {
      id: r.id, name: r.name, price: r.price, priceText: r.price + ' جنيه',
      cat: r.cat, date: '', new: !!r.is_new, best: !!r.is_best,
      specs: r.specs || {}, photos: r.photos || [],
      photo: r.photo || (r.photos && r.photos[0]) || ''
    };
  }
  function mergedCatalog() {
    return Promise.all([catalog(), base()]).then(function (res) {
      var list = res[0], j = res[1];
      if (!list) { return j; }
      var baseList = (j && j.products) || [];
      var inBase = {};
      var out = [];
      baseList.forEach(function (p) {
        inBase[p.id] = 1;
        var r = byId[p.id];
        if (!r) { out.push(p); return; }
        if (r.live === false) { return; }
        out.push(overlay(p, r));
      });
      list.forEach(function (r) {
        if (inBase[r.id] || r.live === false) { return; }
        out.push(fromRow(r));
      });
      return { products: out };
    });
  }

  /* ---------- fetch bridge: app.js and ui.js get the live catalogue ---------- */
  if (origFetch) {
    window.fetch = function (input, init) {
      var url = (typeof input === 'string') ? input : ((input && input.url) || '');
      if (/assets\/products\.json(\?|$)/.test(url)) {
        return mergedCatalog().then(function (j) {
          return new Response(JSON.stringify(j), {
            status: 200, headers: { 'Content-Type': 'application/json' }
          });
        }).catch(function () { return origFetch(input, init); });
      }
      return origFetch(input, init);
    };
  }

  /* ---------- DOM ---------- */
  function patchCard(card) {
    var id = card.getAttribute('data-id');
    var r = byId[id];
    if (!r) { return; }
    if (r.live === false) {
      if (card.parentNode) { card.parentNode.removeChild(card); }
      return;
    }
    card.setAttribute('data-live-done', '1');
    var isRange = card.hasAttribute('data-range');
    var nm = card.querySelector('.name');
    if (nm && r.name && nm.textContent !== r.name) { nm.textContent = r.name; }
    if (rangeOf(id)) {
      var prr = card.querySelector('.price');
      var rp = priceFor(r);
      if (prr && rp != null) { prr.textContent = 'من ' + fromPrice(r) + ' جنيه'; }
      var ab = card.querySelector('[data-add]');
      if (ab && ab.parentNode) { ab.parentNode.removeChild(ab); }
      return;
    }
    var pr = card.querySelector('.price');
    var cp = priceFor(r);
    if (pr && !isRange && cp != null) {
      var h = priceHTML(pr.innerHTML, cp, r);
      if (pr.innerHTML !== h) { pr.innerHTML = h; }
    }
    var img = card.querySelector('.thumb img');
    if (img && (r.photo || (r.photos && r.photos[0]))) {
      var ph0 = r.photo || r.photos[0];
      var src = imgSrc(ph0);
      if (img.getAttribute('src') !== src) {
        /* srcset first, then a src that is the small file too: setting the full
           photo first starts a download the browser then throws away, which cost
           a second copy of every card image on a cold visit */
        var set = imgSet(ph0);
        if (set) {
          img.setAttribute('srcset', set);
          if (!img.getAttribute('sizes')) { img.setAttribute('sizes', '(max-width:520px) 46vw, 220px'); }
          img.setAttribute('src', BASE + 'assets/photos/s/' + thumbOf(ph0));
        } else {
          img.setAttribute('src', src);
        }
      }
    }
    var link = card.querySelector('a.tile');
    if (link && r.has_page === false) {
      var href = BASE + 'p.html?id=' + encodeURIComponent(r.id);
      if (link.getAttribute('href') !== href) { link.setAttribute('href', href); }
    }
    var btn = card.querySelector('[data-add]');
    if (btn) {
      if (r.name) { btn.setAttribute('data-name', r.name); }
      var gp = priceFor(r);
      if (gp != null && !isRange) {
        btn.setAttribute('data-price', gp);
        btn.setAttribute('data-pricetext', gp + ' جنيه');
      }
      if (r.photo || (r.photos && r.photos[0])) {
        btn.setAttribute('data-photo', imgSrc(r.photo || r.photos[0]));
      }
    }
  }

  function patchGrids() {
    var cards = document.querySelectorAll('.card[data-id]');
    for (var i = 0; i < cards.length; i++) { patchCard(cards[i]); }
  }

  function pageCat() {
    var m = /\/c\/([a-z]+)\.html$/.exec(location.pathname);
    return m ? m[1] : '';
  }
  /* one page, many sizes: a product whose base entry carries a variants list
     shows the lowest price on its card and no add button. The list itself
     lives in products.json, so a new size range is data, not code. */
  var VARIANTS = {};
  window.DV_VARIANTS = VARIANTS;
  function rangeOf(id) { return VARIANTS[id] || null; }
  /* a card for a product with variants shows the lowest a buyer can actually pay */
  function fromPrice(r) {
    var p = (r.price == null ? 0 : Number(r.price));
    var vs = r.variants || VARIANTS[r.id] || null;
    if (vs) { for (var i = 0; i < vs.length; i++) { var v = Number(vs[i] && vs[i].price); if (v > 0 && v < p) { p = v; } } }
    return p;
  }

  /* alt text never repeats a count the photo contradicts (David, 2026-12-22) */
  var ALT = { n1118: 'طقم بولات امبيرو زجاج كريستال برجل',
              n1123: 'طقم توابل برطمانات زجاج بغطاء خشب' };
  window.DV_ALT = ALT;
  function altOf(id, nm) { return ALT[id] || nm; }

  function cardHTML(r) {
    var href = (r.has_page === false)
      ? BASE + 'p.html?id=' + encodeURIComponent(r.id)
      : BASE + 'p/' + r.id + '.html';
    var ph = imgSrc(r.photo || (r.photos && r.photos[0]));
    var price = (r.price == null ? 0 : r.price);
    if (rangeOf(r.id)) {
      return '<li class="card" data-id="' + r.id + '" data-range="1" data-live-new="1">'
        + (r.is_new ? '<span class="newtag">جديد</span>' : '')
        + '<a class="tile" href="' + href + '"><span class="thumb"><img src="' + ph + '" srcset="' + imgSet(r.photo || (r.photos && r.photos[0])) + '" sizes="(max-width:520px) 46vw, 220px" alt="' + esc(altOf(r.id, r.name)) + '" loading="lazy" decoding="async"></span>'
        + '<span class="name">' + esc(r.name) + '</span><span class="price">من ' + fromPrice(r) + ' جنيه</span></a>'
        + '<button class="fav" type="button" data-fav="' + r.id + '" aria-label="ضيف للمفضلة">♡</button></li>';
    }
    var old = '<s>' + struck(price, r) + ' جنيه</s> ';
    return '<li class="card" data-id="' + r.id + '" data-live-new="1">'
      + (r.is_new ? '<span class="newtag">جديد</span>' : '')
      + '<a class="tile" href="' + href + '"><span class="thumb"><img src="' + ph + '" srcset="' + imgSet(r.photo || (r.photos && r.photos[0])) + '" sizes="(max-width:520px) 46vw, 220px" alt="' + esc(altOf(r.id, r.name)) + '" loading="lazy" decoding="async"></span>'
      + '<span class="name">' + esc(r.name) + '</span><span class="price">' + old + price + ' جنيه</span></a>'
      + '<button class="fav" type="button" data-fav="' + r.id + '" aria-label="ضيف للمفضلة">♡</button>'
      + '<button class="addbtn" type="button" data-add="' + r.id + '" data-name="' + esc(r.name) + '" data-price="' + price
      + '" data-pricetext="' + price + ' جنيه" data-photo="' + ph + '">أضف للسلة</button></li>';
  }

  /* category pages are prebuilt: show products added in the panel, and drop
     products that have been moved to another category */
  function injectCategory() {
    var cat = pageCat();
    if (!cat) { return; }
    var grid = document.getElementById('grid');
    if (!grid) { return; }
    /* app.js owns the grid once a chip, band, search or price filter is on:
       adding the missing products back would undo the filter just applied.
       The next unfiltered paint tops the grid up again. */
    if (window.__DVFilterState) { return; }
    /* a chunked grid declares its own order and appends as she scrolls: topping
       it back up here would paint the whole catalogue on the first screen */
    if (window.DV_MORE) { return; }
    var cards = grid.querySelectorAll('.card[data-id]');
    var have = {};
    for (var i = 0; i < cards.length; i++) {
      var cid = cards[i].getAttribute('data-id');
      have[cid] = 1;
      var r0 = byId[cid];
      if (r0 && r0.cat && r0.cat !== cat && r0.live !== false && cards[i].parentNode) {
        cards[i].parentNode.removeChild(cards[i]);
      }
    }
    /* a size-range product shows its lowest price and no add button on the card.
       A card drawn before the range list arrived would offer the base price as a
       single size, so redraw it in place once the list is known. */
    for (var i2 = 0; i2 < cards.length; i2++) {
      var card = cards[i2];
      var rid = card.getAttribute('data-id');
      var rr = byId[rid];
      if (rr && rangeOf(rid) && !card.hasAttribute('data-range') && card.parentNode) {
        card.insertAdjacentHTML('afterend', cardHTML(rr));
        card.parentNode.removeChild(card);
      }
    }
    var add = [];
    for (var k = 0; k < rows.length; k++) {
      var r = rows[k];
      if (r.live === false || r.cat !== cat || have[r.id]) { continue; }
      add.push(r);
    }
    if (!add.length) { return; }
    add.sort(function (a, b) { return (a.sort || 0) - (b.sort || 0); });
    grid.insertAdjacentHTML('afterbegin', add.map(cardHTML).join(''));
  }

  function syncPhotos(r, pid) {
    var slider = document.getElementById('pslider');
    if (!slider) { return; }
    var slides = slider.querySelectorAll('img.photo');
    var want = r.photos.map(imgSrc);
    var cur = [];
    for (var i = 0; i < slides.length; i++) { cur.push(slides[i].getAttribute('src')); }
    if (cur.join('|') === want.join('|')) { return; }

    var chips = document.querySelectorAll('.colourpick .cchip');
    var dots = document.querySelectorAll('.pdots .pdot');
    if (slides.length === want.length) {
      /* same number of photos: swap in place so the existing slider keeps working */
      for (var k = 0; k < slides.length; k++) { slides[k].setAttribute('src', want[k]); }
      for (var c = 0; c < chips.length; c++) {
        if (want[c]) { chips[c].setAttribute('data-photo', want[c]); }
      }
      var adders = document.querySelectorAll('[data-add="' + pid + '"]');
      for (var a = 0; a < adders.length; a++) { adders[a].setAttribute('data-photo', want[0]); }
      return;
    }

    /* different number of photos: rebuild the gallery, drop the colour chips */
    var name = r.name || '';
    slider.innerHTML = want.map(function (s) {
      return '<figure class="pslide"><img class="photo" src="' + s + '" alt="' + esc(altOf(pid, name)) + '" data-zoom></figure>';
    }).join('');
    if (dots.length) {
      var dotsWrap = dots[0].parentNode;
      dotsWrap.innerHTML = want.map(function (_, n) {
        return '<button class="pdot' + (n === 0 ? ' is-on' : '') + '" type="button" aria-label="صورة ' + (n + 1) + '"></button>';
      }).join('');
      dotsWrap.onclick = function (ev) {
        var b = ev.target.closest ? ev.target.closest('.pdot') : null;
        if (!b) { return; }
        var all = dotsWrap.querySelectorAll('.pdot');
        for (var n = 0; n < all.length; n++) {
          if (all[n] === b && slider.children[n]) {
            slider.children[n].scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
          }
        }
      };
    }
    var pick = document.querySelector('.colourpick');
    if (pick) { pick.hidden = true; }
    var add2 = document.querySelectorAll('[data-add="' + pid + '"]');
    for (var a2 = 0; a2 < add2.length; a2++) { add2[a2].setAttribute('data-photo', want[0]); }
  }

  function patchProduct() {
    var pid = document.body.getAttribute('data-pid');
    if (!pid) { return; }
    var r = byId[pid];
    if (!r) { return; }
    var name = r.name || '';
    var hasSizes = !!document.querySelector('.sizepick');

    if (name) {
      /* the page's own heading is the name: a rename lands on the row and the
         page in the same pass, so only a page with no heading takes the row's
         name here. A cached catalogue must never write an old name back over
         a page that already carries the new one. */
      var h1 = document.querySelector('main h1');
      if (h1 && !h1.textContent.trim()) {
        h1.textContent = name;
        if (document.title.indexOf(name) !== 0) { document.title = name + ' — ديفوري'; }
      }
    }
    var pp = priceFor(r);
    /* a page that runs packs (DVPack) owns the sticky bar and the add buttons:
       it derives every pack price from the catalogue base, which we hand it here */
    var packOwns = !!(window.DVPack && window.DVPack.sync);
    /* when a size or colour chip is chosen, that chip's price is the base: the
       catalogue figure is the cheapest variant, and writing it back here made
       the pack sync reset the sticky bar to the first chip a moment after the
       shopper picked a dearer one */
    var onChip = document.querySelector('.cchip.is-on');
    var chipPrice = onChip ? (parseInt(onChip.getAttribute('data-price'), 10) || 0) : 0;
    if (pp != null) { document.body.setAttribute('data-base', chipPrice || pp); }
    var pr = document.querySelector('.price');
    if (pr && !hasSizes && pp != null) {
      var h = priceHTML(pr.innerHTML, pp, r);
      if (pr.innerHTML !== h) { pr.innerHTML = h; }
    }
    var bp = document.querySelector('.barprice');
    if (bp && !hasSizes && pp != null && !packOwns) {
      var hb = priceHTML(bp.innerHTML, pp, r);
      if (bp.innerHTML !== hb) { bp.innerHTML = hb; }
    }
    if (r.description) {
      var d = document.querySelector('.desc');
      if (d && d.textContent.trim() !== r.description.trim()) { d.textContent = r.description; }
      var meta = document.querySelector('meta[name="description"]');
      if (meta) { meta.setAttribute('content', (name ? name + ' — ' : '') + r.description); }
    }
    if (r.photos && r.photos.length) { syncPhotos(r, pid); }

    var adders = document.querySelectorAll('[data-add="' + pid + '"]');
    for (var i = 0; i < adders.length; i++) {
      if (name) { adders[i].setAttribute('data-name', name); }
      if (pp != null && !hasSizes && !packOwns) {
        adders[i].setAttribute('data-price', pp);
        adders[i].setAttribute('data-pricetext', pp + ' جنيه');
      }
    }
    if (packOwns) { try { window.DVPack.sync(); } catch (e) {} }

    if (r.cat) {
      var crumb = document.querySelector('.crumb a');
      if (crumb) {
        var m = /c\/([a-z]+)\.html/.exec(crumb.getAttribute('href') || '');
        if (m && m[1] !== r.cat) {
          crumb.setAttribute('href', BASE + 'c/' + r.cat + '.html');
          if (CATNAME[r.cat]) { crumb.textContent = CATNAME[r.cat]; }
        }
      }
    }

    if (r.live === false) {
      var stock = document.querySelector('.stock');
      if (stock) { stock.innerHTML = '<span class="dot"></span>غير متاح دلوقتي'; }
      for (var j = 0; j < adders.length; j++) {
        adders[j].setAttribute('disabled', 'disabled');
        adders[j].textContent = 'غير متاح';
        adders[j].style.opacity = '0.5';
        adders[j].style.pointerEvents = 'none';
      }
    }
  }

  function apply() {
    if (!rows || applying) { return; }
    if (!document.body) { return; }
    applying = true;
    try {
      patchGrids();
      injectCategory();
      if (document.body.classList.contains('product')) { patchProduct(); }
    } catch (e) {
    } finally {
      applying = false;
    }
  }

  var pending = null;
  function applySoon() {
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', applySoon);
      return;
    }
    if (pending) { return; }
    pending = setTimeout(function () { pending = null; apply(); }, 30);
  }

  /* grids re-render on search and sort: patch the new cards as they appear */
  function watch() {
    if (!window.MutationObserver || !document.body) { return; }
    var t = null;
    var mo = new MutationObserver(function (muts) {
      var relevant = false;
      for (var i = 0; i < muts.length; i++) {
        if (muts[i].addedNodes && muts[i].addedNodes.length) { relevant = true; break; }
      }
      if (!relevant) { return; }
      if (t) { clearTimeout(t); }
      t = setTimeout(function () { t = null; apply(); }, 120);
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }

  /* ---------- cart: a saved line must not keep a price the panel changed ----
     the same number the product page shows is the one the cart holds, so what
     is charged cannot drift from what was shown. products.json answers only
     for a line whose row could not be read. */
  var CART = 'devori_cart_v1', CARTNOTE = 'devori_cart_note', CARTSYNC = 'devori_cart_sync';
  function readCart() { try { return JSON.parse(localStorage.getItem(CART) || '[]'); } catch (e) { return []; } }
  function writeCart(v) { try { localStorage.setItem(CART, JSON.stringify(v)); } catch (e) {} }
  function onBuyingPage() {
    return /\/(cart|order)\.html$/.test(location.pathname);
  }
  function cartNote() {
    var raw = null;
    try { raw = sessionStorage.getItem(CARTNOTE); sessionStorage.removeItem(CARTNOTE); } catch (e) { return; }
    if (!raw) { return; }
    var gone = [];
    try { gone = JSON.parse(raw) || []; } catch (e) { return; }
    if (!gone.length) { return; }
    var p = document.createElement('p');
    p.className = 'note';
    p.setAttribute('data-cartnote', '1');
    p.textContent = 'شيلنا من سلتك: ' + gone.join('، ') + ' — مش متاح على الموقع دلوقتي.';
    var wrap = document.getElementById('cartwrap');
    if (wrap && wrap.parentNode) { wrap.parentNode.insertBefore(p, wrap); }
    else if (document.body) { document.body.insertBefore(p, document.body.firstChild); }
  }
  function syncCart() {
    if (!onBuyingPage()) { return; }
    cartNote();
    var cart = readCart();
    if (!cart.length) { return; }
    var tries = 0;
    try { tries = +(sessionStorage.getItem(CARTSYNC) || 0); } catch (e) {}
    if (tries > 2) { return; }
    Promise.all([catalog(), base()]).then(function (res) {
      var list = res[0], j = res[1];
      if (!list) { return; }
      var live = {};
      list.forEach(function (r) { if (r.live !== false) { live[r.id] = r; } });
      /* products.json is the second source of truth: a product that is missing
         from the fetched page is still on sale, so its line is kept, not dropped */
      var baseById = {}, vmap = {}, retired = {};
      (((j && j.products) || [])).forEach(function (p) {
        baseById[p.id] = p;
        if (p.variants && p.variants.length) {
          var m = {};
          p.variants.forEach(function (v) { m[v.size] = Number(v.price); });
          vmap[p.id] = m;
        }
        if (p.retired) {
          Object.keys(p.retired).forEach(function (oldId) {
            var size = p.retired[oldId];
            retired[oldId] = { id: p.id, size: size, price: (vmap[p.id] && vmap[p.id][size]) || Number(p.price), name: p.name };
          });
        }
      });
      var changed = false, gone = [], next = [];
      cart.forEach(function (it) {
        var r = live[it.id];
        var bp = baseById[it.id];
        if (!r && !bp && retired[it.id]) {
          /* a line saved before its size rows were merged into one product */
          var mv = retired[it.id];
          it.id = mv.id;
          it.size = mv.size;
          it.price = mv.price;
          it.priceText = mv.price + ' جنيه';
          it.name = mv.name + ' ' + mv.size;
          it.k = mv.id + '|' + mv.size;
          changed = true;
          next.push(it);
          return;
        }
        if (!r && !bp) { changed = true; gone.push(it.name || it.id); return; }
        /* a size the product does not offer is not a price we can honour: drop the
           line the same way we drop a product that is gone */
        if (it.size && vmap[it.id] && vmap[it.id][it.size] == null) {
          changed = true; gone.push(it.name || it.id); return;
        }
        var want = (r && Number(r.price) > 0) ? Number(r.price) : (bp ? Number(bp.price) : NaN);
        if (it.size && vmap[it.id] && vmap[it.id][it.size] != null) { want = vmap[it.id][it.size]; }
        if (want !== Number(it.price)) {
          it.price = want;
          it.priceText = want + ' جنيه';
          changed = true;
        }
        /* a size line carries its size in the name: never overwrite it with the bare product name */
        if (!it.size && r && r.name && r.name !== it.name) { it.name = r.name; changed = true; }
        if (!it.size && !r && bp && bp.name && bp.name !== it.name) { it.name = bp.name; changed = true; }
        next.push(it);
      });
      try { sessionStorage.setItem(CARTSYNC, changed ? String(tries + 1) : '0'); } catch (e) {}
      if (!changed) { return; }
      writeCart(next);
      try { sessionStorage.setItem(CARTNOTE, JSON.stringify(gone)); } catch (e) {}
      location.reload();
    }).catch(function () {});
  }

  /* the size buttons come from the product's variants list, so a price or a size
     change is one edit in products.json and nothing here */
  function syncSizePick() {
    var pick = document.querySelector('.sizepick');
    if (!pick) { return; }
    var pid = document.body.getAttribute('data-pid') || '';
    var vs = VARIANTS[pid];
    if (!vs || !vs.length) { return; }
    var want = vs.map(function (v) { return v.size + '|' + v.price + '|' + (v.strike || ''); }).join(',');
    var have = [].slice.call(pick.querySelectorAll('.cchip')).map(function (c) {
      return c.getAttribute('data-size') + '|' + c.getAttribute('data-price') + '|' + (c.getAttribute('data-strike') || '');
    }).join(',');
    if (want === have) { return; }
    var on = pick.querySelector('.cchip.is-on');
    var keep = on ? on.getAttribute('data-size') : '';
    var chips = vs.map(function (v, i) {
      var sel = (v.size === keep) || (!keep && i === 0);
      return '<button type="button" class="cchip' + (sel ? ' is-on' : '') + '" data-size="' + v.size
        + '" data-price="' + v.price + '" data-strike="' + (v.strike || '') + '">' + v.size + '</button>';
    }).join('');
    var label = pick.querySelector('.clabel');
    pick.innerHTML = (label ? label.outerHTML : '<span class="clabel">المقاس</span>') + chips;
    var act = pick.querySelector('.cchip.is-on');
    if (act && window.DVApplySize) { window.DVApplySize(act); }
  }

  /* a colour chip brings that colour's own shot into view, so a buyer who
     picks a colour is looking at that colour and not the first photo */
  function wireColourPick() {
    var pick = document.querySelector('.colourpick');
    var slider = document.getElementById('pslider');
    if (!pick || !slider || pick.getAttribute('data-cwired')) { return; }
    pick.setAttribute('data-cwired', '1');
    var chips = [].slice.call(pick.querySelectorAll('.cchip'));
    if (chips.length < 2) { return; }
    var dots = document.querySelector('.pdots');
    function slideFor(k) {
      var ph = chips[k] ? chips[k].getAttribute('data-photo') : '';
      var figs = [].slice.call(slider.children);
      if (ph) {
        for (var i = 0; i < figs.length; i++) {
          var im = figs[i].querySelector('img');
          if (!im) { continue; }
          /* the chip may carry the resolved url while the slide keeps the relative one */
          if (im.getAttribute('src') === ph || im.src === ph || im.currentSrc === ph) { return i; }
        }
        return -1;
      }
      return k;
    }
    pick.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('.cchip') : null;
      if (!b) { return; }
      var i = slideFor(chips.indexOf(b));
      if (i < 0) { return; }
      var dot = dots && dots.children[i];
      if (dot) { dot.click(); return; }
      var fig = slider.children[i];
      if (fig) { fig.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }
    });
  }

  /* the wide-screen gallery takes the first photo's own shape */
  function sizeGallery() {
    var wrap = document.querySelector('.photowrap');
    if (!wrap) { return; }
    var im = wrap.querySelector('img.photo');
    if (!im) { return; }
    var w = +im.getAttribute('width') || im.naturalWidth || 0;
    var h = +im.getAttribute('height') || im.naturalHeight || 0;
    if (w > 0 && h > 0) { wrap.style.setProperty('--ar', (w / h).toFixed(4)); }
  }

  function start() {
    applySoon();
    wireColourPick();
    syncSizePick();
    sizeGallery();
    watch();
    catalog();
    syncCart();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();

/* ---------- categories: names, order and hidden, from the panel ---------- */
(function () {
  var CAT_API = 'https://fhxkxqmuhucsmydbicsn.supabase.co';
  var CAT_KEY = 'sb_publishable_U168ErbWs0fp0SvNoAPR3A_6TCQqtOL';
  var CAT_CACHE = 'devori_cats_v1';
  var cats = null;

  function catRead() {
    try { var c = JSON.parse(localStorage.getItem(CAT_CACHE) || 'null'); return (c && c.length) ? c : null; } catch (e) { return null; }
  }
  function catSave(l) { try { localStorage.setItem(CAT_CACHE, JSON.stringify(l)); } catch (e) {} }
  function catId(href) { var m = /(?:^|\/)c\/([A-Za-z0-9_-]+)\.html/.exec(href || ''); return m ? m[1] : ''; }
  function firstText(el, val) {
    for (var n = el.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 3 && /\S/.test(n.textContent)) { n.textContent = val; return true; }
    }
    return false;
  }
  function catApply() {
    if (!cats || !cats.length) { return; }
    var name = {}, live = {}, tag = {};
    for (var i = 0; i < cats.length; i++) {
      name[cats[i].id] = cats[i].name;
      live[cats[i].id] = cats[i].live !== false;
      tag[cats[i].id] = cats[i].tagline || '';
    }
    window.__dvCatName = function (id) { return name[id] || ''; };

    var links = document.querySelectorAll('.menulist a, .chip, .footcats a');
    for (var j = 0; j < links.length; j++) {
      var a = links[j], id = catId(a.getAttribute('href'));
      if (!id || name[id] === undefined) { continue; }
      if (live[id] === false) { if (a.parentNode) { a.parentNode.removeChild(a); } continue; }
      var sp = a.querySelector('span'), b = a.querySelector('b');
      if (a.classList.contains('chip') && sp && !b) {
        firstText(a, name[id] + ' ');
      } else if (sp) {
        firstText(sp, name[id]);
      } else {
        a.textContent = name[id];
      }
    }

    var ul = document.querySelector('.cattiles');
    if (!ul) { return; }
    var lis = [].slice.call(ul.children), map = {};
    for (var k = 0; k < lis.length; k++) {
      var la = lis[k].querySelector('a'), lid = catId(la && la.getAttribute('href'));
      if (lid) { map[lid] = lis[k]; }
    }
    for (var m = 0; m < cats.length; m++) {
      if (map[cats[m].id]) { ul.appendChild(map[cats[m].id]); }
    }
    for (var q = 0; q < lis.length; q++) {
      var li = lis[q], a2 = li.querySelector('a'), cid = catId(a2 && a2.getAttribute('href'));
      if (!cid || name[cid] === undefined) { continue; }
      if (live[cid] === false) { if (li.parentNode) { li.parentNode.removeChild(li); } continue; }
      var span = li.querySelector('span');
      if (span) { firstText(span, name[cid]); }
      var d = li.querySelector('em.d');
      if (d && tag[cid]) { d.textContent = tag[cid]; }
      var img = li.querySelector('img');
      if (img) { img.alt = altOf(cid, name[cid]); }
    }
  }
  function catLoad() {
    var cached = catRead();
    if (cached) { cats = cached; catApply(); }
    if (!window.fetch) { return; }
    window.fetch(CAT_API + '/rest/v1/categories?select=id,name,tagline,image,sort,live&order=sort.asc', { headers: { apikey: CAT_KEY, Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) { throw new Error('http ' + r.status); } return r.json(); })
      .then(function (l) { if (!l || !l.length) { return; } cats = l; catSave(l); catApply(); })
      .catch(function () {});
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', catLoad);
  } else {
    catLoad();
  }
})();


/* ---------- fixed page text from the panel: shipping, faq, returns, privacy, terms ---------- */
(function () {
  var KEYS = { shipping: 'page_shipping', faq: 'page_faq', returns: 'page_returns', privacy: 'page_privacy', terms: 'page_terms' };
  var PCLS = { shipping: '', faq: '', returns: 'desc', privacy: 'desc', terms: 'desc' };

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function inline(s) {
    return esc(s)
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>');
  }
  function render(raw, pcls) {
    var html = '', tbl = [], ul = [], det = null, detbuf = [];
    var pc = pcls ? ' class="' + pcls + '"' : '';
    function push(s) { if (det !== null) { detbuf.push(s); } else { html += s; } }
    function closeTable() { if (tbl.length) { html += '<table class="govtable">' + tbl.join('') + '</table>'; tbl = []; } }
    function closeList() { if (ul.length) { html += '<ul>' + ul.join('') + '</ul>'; ul = []; } }
    function closeDet() {
      if (det !== null) {
        html += '<details class="fq"><summary>' + inline(det) + '</summary>' + detbuf.join('') + '</details>';
        det = null; detbuf = [];
      }
    }
    function closeAll() { closeTable(); closeList(); closeDet(); }
    var lines = String(raw).replace(/\r/g, '').split('\n');
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i].replace(/\s+$/, '');
      if (!ln.replace(/\s/g, '')) { closeTable(); closeList(); continue; }
      var c = ln.charAt(0);
      if (c === '#' && ln.charAt(1) === '#') { closeAll(); html += '<h2>' + inline(ln.slice(2).replace(/^\s+/, '')) + '</h2>'; }
      else if (c === '#') { closeAll(); html += '<h1>' + inline(ln.slice(1).replace(/^\s+/, '')) + '</h1>'; }
      else if (c === '?') { closeAll(); det = ln.slice(1).replace(/^\s+/, ''); }
      else if (c === '>') { closeTable(); closeList(); push('<p class="freenote">' + inline(ln.slice(1).replace(/^\s+/, '')) + '</p>'); }
      else if (c === '!') {
        closeTable(); closeList();
        var rest = ln.slice(1).replace(/^\s+/, ''), k = rest.indexOf('|');
        var amt = k >= 0 ? rest.slice(0, k) : rest;
        var txt = k >= 0 ? rest.slice(k + 1).replace(/^\s+/, '') : '';
        push('<p class="feeg"><b>' + inline(amt.replace(/\*\*/g, '')) + '</b>' + inline(txt) + '</p>');
      }
      else if (c === '-') { closeTable(); closeDet(); ul.push('<li>' + inline(ln.slice(1).replace(/^\s+/, '')) + '</li>'); }
      else if (c === '|') {
        closeList(); closeDet();
        var cells = ln.replace(/^\|/, '').replace(/\|$/, '').split('|');
        var cell = tbl.length ? 'td' : 'th';
        var row = '<tr>';
        for (var j = 0; j < cells.length; j++) { row += '<' + cell + '>' + inline(cells[j].trim()) + '</' + cell + '>'; }
        tbl.push(row + '</tr>');
      }
      else { closeTable(); closeList(); push('<p' + pc + '>' + inline(ln) + '</p>'); }
    }
    closeAll();
    return html;
  }
  function pageApply(cfg) {
    if (!cfg) { return; }
    var nodes = document.querySelectorAll('[data-txt]');
    for (var i = 0; i < nodes.length; i++) {
      var k = nodes[i].getAttribute('data-txt');
      var raw = cfg[KEYS[k]];
      if (typeof raw === 'string' && raw.replace(/\s/g, '')) {
        nodes[i].innerHTML = render(raw, PCLS[k] || '');
      }
    }
  }
  window.dvPageApply = pageApply;
})();

/* ---------- home banner and fixed footer text, from the panel ---------- */
(function () {
  var S_API = 'https://fhxkxqmuhucsmydbicsn.supabase.co';
  var S_KEY = 'sb_publishable_U168ErbWs0fp0SvNoAPR3A_6TCQqtOL';
  var S_CACHE = 'devori_site_v1';

  function imgUrl(p) {
    if (!p) { return ''; }
    if (/^https?:/.test(p)) { return p; }
    return (/\/(p|c)\//.test(location.pathname) ? '../' : '') + p;
  }
  function setText(el, v) { if (el && v && el.textContent !== v) { el.textContent = v; } }

  function siteApply(cfg) {
    if (!cfg) { return; }
    var hero = cfg.hero || {}, text = cfg.text || {};
    var sec = document.querySelector('.hero');
    if (sec) {
      var link = sec.querySelector('a.heroimg');
      if (link && hero.code) { link.setAttribute('href', 'p/' + hero.code + '.html'); }
      var img = sec.querySelector('a.heroimg img');
      if (img && hero.img) {
        var src = imgUrl(hero.img);
        if (img.getAttribute('src') !== src) { img.removeAttribute('srcset'); img.setAttribute('src', src); }
        if (hero.title) { img.alt = hero.title; }
      }
      setText(sec.querySelector('h1'), hero.title);
      setText(sec.querySelector('.lede'), hero.lede);
      setText(sec.querySelector('.herocta'), hero.cta);
    }
    if (text.about) {
      var hs = document.querySelectorAll('.footgrid h3');
      for (var i = 0; i < hs.length; i++) {
        if (hs[i].textContent.replace(/\s+/g, '') === 'مينإحنا') {
          var p = hs[i].nextElementSibling;
          setText(p, text.about);
          break;
        }
      }
    }
    if (window.dvPageApply) { window.dvPageApply(cfg); }
  }
  function siteRead() {
    try { return JSON.parse(localStorage.getItem(S_CACHE) || 'null'); } catch (e) { return null; }
  }
  function siteLoad() {
    var cached = siteRead();
    if (cached) { siteApply(cached); }
    if (!window.fetch) { return; }
    window.fetch(S_API + '/rest/v1/site?select=key,value', { headers: { apikey: S_KEY, Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) { throw new Error('http ' + r.status); } return r.json(); })
      .then(function (rows) {
        if (!rows || !rows.length) { return; }
        var cfg = {};
        for (var i = 0; i < rows.length; i++) { cfg[rows[i].key] = rows[i].value; }
        try { localStorage.setItem(S_CACHE, JSON.stringify(cfg)); } catch (e) {}
        siteApply(cfg);
      })
      .catch(function () {});
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', siteLoad);
  } else {
    siteLoad();
  }
})();
