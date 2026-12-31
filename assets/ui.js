/* Devori storefront UI: menu drawer, full-screen search, slide-over cart.
   Plain JS, no dependencies. Loaded on every page. */
(function () {
  var BASE = /\/(p|c)\//.test(location.pathname) ? '../' : '';
  var P = window.DEVORI_PROMO || {};
  var FREE = 999, CODE = P.code || '', WA = '201157443823';
  var CKEY = 'devori_cart_v1', PKEY = 'devori_promo_v1', SKEY = 'devori_seen_v1';

  function read(k, d) { try { return JSON.parse(localStorage.getItem(k) || d); } catch (e) { return JSON.parse(d); } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function cart() { var v = read(CKEY, '[]'); return v instanceof Array ? v : []; }
  function money(n) { return n + ' جنيه'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function norm(v) {
    return (v || '').toLowerCase()
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
      .replace(/\u0649/g, '\u064A').replace(/\u0629/g, '\u0647')
      .replace(/[^\w\u0600-\u06FF]+/g, ' ').replace(/^\s+|\s+$/g, '');
  }

  var SYN = { 'ممسح': 'مساح', 'مساح': 'ممسح', 'مج': 'كوب', 'كوب': 'مج',
              'برطمان': 'علب', 'علب': 'برطمان', 'شنط': 'حافظ', 'حافظ': 'شنط' };
  function stem(w) {
    w = (w || '').replace(/^ال/, '');
    w = w.replace(/(ها|هم|هما|كم|نا|ات|ين|ون|ية|يه|ة|ه|ي|و)$/, '');
    return SYN[w] || w;
  }

  /* ---------- product data (lazy, once) ---------- */
  var dataP = null;
  function products() {
    if (!dataP) {
      dataP = fetch(BASE + 'assets/products.json')
        .then(function (r) { return r.json(); })
        .then(function (b) { return (b && b.products) || []; })
        .catch(function () { return []; });
    }
    return dataP;
  }

  function lock(on) {
    document.documentElement.style.overflow = on ? 'hidden' : '';
  }

  /* ---------- menu drawer ---------- */
  var menu = document.getElementById('menu');
  /* jump to the top in one instant move: no animation, and nothing (a restored
     position, a focus, a late layout shift) is allowed to pull the page back */
  function toTop() {
    try { sessionStorage.removeItem('devori_grid_state_v1|' + location.pathname); } catch (e) {}
    window.scrollTo(0, 0);
    requestAnimationFrame(function () {
      window.scrollTo(0, 0);
      setTimeout(function () { window.scrollTo(0, 0); }, 60);
    });
  }
  window.__DVtoTop = toTop;
  function menuOpen(on) {
    if (!menu) { return; }
    menu.hidden = !on;
    lock(on);
    var b = document.querySelector('.menuopen');
    if (b) { b.setAttribute('aria-expanded', on ? 'true' : 'false'); }
    if (on) { toTop(); }
  }
  /* a bottom-bar link that points at the page already open (الرئيسية on the home
     page) must not reload the page: it goes to the top instead */
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest ? ev.target.closest('.botbar a[href]') : null;
    if (!a) { return; }
    var href = a.getAttribute('href');
    if (!href || href === '#') { return; }
    var dest;
    try { dest = new URL(href, location.href); } catch (e) { return; }
    if (dest.pathname === location.pathname && !dest.search && !dest.hash) {
      ev.preventDefault();
      toTop();
    }
  });
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest ? ev.target.closest('.menuopen,[data-menuclose]') : null;
    if (!t) { return; }
    ev.preventDefault();
    menuOpen(t.hasAttribute('data-menuclose') ? false : menu.hidden);
  });

  /* ---------- search overlay ---------- */
  var sov = document.createElement('div');
  sov.className = 'searchov';
  sov.id = 'searchov';
  sov.hidden = true;
  sov.innerHTML = '<div class="sovhead">'
    + '<form class="search-query" action="' + BASE + 'search.html" method="get">'
    + '<input id="sovq" name="q" type="search" inputmode="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="دوّري على منتج" aria-label="ابحثي في المنتجات">'
    + '<button class="search-submit" type="submit">بحث</button></form>'
    + '<button class="sovcancel" type="button" data-searchclose>إلغاء</button></div>'
    + '<div class="sovbody">'
    + '<div data-isroot id="sovis"><div class="isbox">'
    + '<h2>أو دوّري بالصورة</h2>'
    + '<p class="isnote">ارفعي صورة الحاجة اللي بتدوري عليها، وهنجيب لك أقرب المنتجات اللي عندنا. أول مرة بس بتاخد شوية وقت.</p>'
    + '<div class="ispick"><button type="button" class="isbtn">اختر صورة</button><span class="ispreview"></span></div>'
    + '<input type="file" accept="image/*" hidden><p class="isstatus" hidden></p></div>'
    + '<div class="isresults" hidden><h2>أقرب المنتجات لصورتك <button type="button" class="isclear">امسحي الصورة</button></h2>'
    + '<ul class="grid"></ul></div></div>'
    + '<div id="qhist"></div><div id="sovseen"></div><ul class="sovres" id="sovres"></ul>'
    + '<p class="sovempty" id="sovempty" hidden>مفيش منتج بالاسم ده. جرّبي كلمة تانية.</p></div>';
  document.body.appendChild(sov);
  var sovq = sov.querySelector('#sovq');
  var sovres = sov.querySelector('#sovres');
  var sovseen = sov.querySelector('#sovseen');
  var sovempty = sov.querySelector('#sovempty');

  var BEST = ['n443','m049','p04','n189','n252','m091','n044','n136','n168','m102','n326','p44'];
  function resultPhoto(p) { return /^https?:\/\//i.test(p.photo || '') ? p.photo : BASE + 'assets/photos/' + (p.photo || ''); }
  function resultHref(p) { return BASE + (p.has_page === false ? 'p.html?id=' : 'p/') + encodeURIComponent(p.id) + (p.has_page === false ? '' : '.html'); }
  function row(p) {
    return '<li><a href="' + resultHref(p) + '">'
      + '<img src="' + esc(resultPhoto(p)) + '" alt="" loading="lazy" decoding="async">'
      + '<span class="srname">' + esc(p.name) + '</span>'
      + '<span class="srprice">' + (window.dvOld ? '<s>' + dvOld(p.price, p.id) + ' جنيه</s> ' : '') + esc(p.priceText) + '</span></a></li>';
  }
  function paintSeen(list) {
    var ids = read(SKEY, '[]');
    if (!ids || !ids.length) { sovseen.innerHTML = ''; return; }
    var picked = [];
    ids.slice(0, 8).forEach(function (id) {
      for (var i = 0; i < list.length; i++) { if (list[i].id === id) { picked.push(list[i]); return; } }
    });
    if (!picked.length) { sovseen.innerHTML = ''; return; }
    sovseen.innerHTML = '<h3 class="sovh">شوفتيه قبل كده</h3><ul class="sovrow">'
      + picked.map(function (p) {
          return '<li><a href="' + BASE + 'p/' + p.id + '.html">'
            + '<img src="' + esc(resultPhoto(p)) + '" alt="" loading="lazy">'
            + '<span>' + esc(p.name) + '</span></a></li>';
        }).join('') + '</ul>';
  }
  function search(q) {
    products().then(function (list) {
      paintSeen(list);
      if (!q || !q.trim()) { sovres.innerHTML = ''; sovempty.hidden = true; return; }
      var strict = [], near = [];
      list.forEach(function (p) {
        var s = window.DVMatch.scoreProduct(q, p);
        if (s === 3) { return; }
        (s <= 1 ? strict : near).push(p);
      });
      var html = strict.slice(0, 8).map(row).join('');
      if (near.length && strict.length < 8) {
        html += '<li class="sovdiv" role="presentation">قريب من اللي كتبتيه</li>';
        html += near.slice(0, 8 - strict.length).map(row).join('');
      }
      if (!(strict.length + near.length)) {
        /* nothing matched: four best sellers and a way out, not a bare line */
        var byId = {};
        list.forEach(function (p) { byId[p.id] = p; });
        var picks = BEST.map(function (id) { return byId[id]; }).filter(Boolean).slice(0, 4);
        html = '<li class="sovdiv" role="presentation">مفيش حاجة بالاسم ده. بس ممكن يعجبك:</li>'
             + picks.map(row).join('')
             + '<li class="sovmore"><a href="' + BASE + 'index.html">شوف كل المنتجات</a></li>';
      }
      sovres.innerHTML = html;
      sovempty.hidden = true;
    });
  }
  var isLoaded = false;
  function loadImageSearch() {
    if (isLoaded) { return; }
    isLoaded = true;
    var sc = document.createElement('script');
    sc.defer = true;
    sc.src = BASE + 'assets/imgsearch.js?v=d3da75c2';
    sc.onload = function () { if (window.__IS) { window.__IS.init(); } };
    document.head.appendChild(sc);
  }
  function searchOpen(on) {
    sov.hidden = !on;
    if (on) { loadImageSearch(); }
    lock(on);
    var b = document.querySelector('.searchopen');
    if (b) { b.setAttribute('aria-expanded', on ? 'true' : 'false'); }
    if (on) {
      var q = new URLSearchParams(location.search).get('q') || '';
      sovq.value = q;
      search(q);
      setTimeout(function () { try { sovq.focus(); } catch (e) {} }, 60);
    }
  }
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest ? ev.target.closest('.searchopen,[data-searchopen],[data-searchclose]') : null;
    if (!t) { return; }
    ev.preventDefault();
    searchOpen(t.hasAttribute('data-searchclose') ? false : sov.hidden);
  });
  sovq.addEventListener('input', function () { search(sovq.value); });
  var searchForm = sov.querySelector('form');
  searchForm.addEventListener('submit', function (ev) {
    var q = sovq.value.trim();
    if (!q) { ev.preventDefault(); sovq.focus(); return; }
    sovq.value = q;
    try { history.replaceState(Object.assign({}, history.state, { dvSearchOpen: q }), ''); } catch (e) {}
  });
  window.addEventListener('pageshow', function (ev) {
    var nav = performance.getEntriesByType('navigation')[0];
    var st = history.state;
    if ((ev.persisted || (nav && nav.type === 'back_forward')) && st && typeof st.dvSearchOpen === 'string') {
      sov.hidden = false; lock(true);
      var b = document.querySelector('.searchopen');
      if (b) { b.setAttribute('aria-expanded', 'true'); }
      sovq.value = st.dvSearchOpen; search(sovq.value);
      try { var next = Object.assign({}, st); delete next.dvSearchOpen; history.replaceState(next, ''); } catch (e) {}
    }
  });

  /* ---------- cart drawer ---------- */
  var dw = document.createElement('div');
  dw.className = 'cartwrap';
  dw.id = 'cartdrawer';
  dw.hidden = true;
  dw.innerHTML = '<div class="scrim" data-cartclose></div>'
    + '<aside class="cartpanel" role="dialog" aria-modal="true" aria-label="السلة">'
    + '<div class="menuhead"><span>السلة</span>'
    + '<button class="iconbtn" type="button" data-cartclose aria-label="اقفلي">×</button></div>'
    + '<div class="cartbody" id="cartbody"></div></aside>';
  document.body.appendChild(dw);
  var cartbody = dw.querySelector('#cartbody');

  function promoOn() { return !!(window.DVPromo && window.DVPromo.on()); }
  function totals() {
    var v = cart(), sub = 0;
    v.forEach(function (it) { sub += (it.price || 0) * (it.qty || 0); });
    var off = window.DVPromo ? window.DVPromo.off(sub) : 0;
    return { items: v, sub: sub, off: off, total: sub - off };
  }
  function cartCard(p) {
    return '<li class="card"><a class="tile" href="' + BASE + 'p/' + p.id + '.html">'
      + '<span class="thumb"><img src="' + esc(resultPhoto(p)) + '" alt="" loading="lazy" decoding="async"></span>'
      + '<span class="name">' + esc(p.name) + '</span>'
      + '<span class="price">' + (window.dvOld ? '<s>' + dvOld(p.price, p.id) + ' جنيه</s> ' : '') + esc(p.priceText) + '</span></a>'
      + '<button class="addbtn" type="button" data-add="' + p.id + '" data-name="' + esc(p.name) + '" data-price="' + p.price
      + '" data-pricetext="' + esc(p.priceText) + '" data-photo="' + esc(resultPhoto(p)) + '">أضف للسلة</button></li>';
  }
  function paintCart() {
    var t = totals();
    if (!t.items.length) {
      cartbody.innerHTML = '<p class="cempty">السلة فاضية. بس دول أكتر حاجة بتتطلب:</p>'
        + '<ul class="grid small" id="cemptypicks"></ul>'
        + '<a class="order" href="' + BASE + 'index.html">تصفحي المنتجات</a>';
      products().then(function (list) {
        var by = {};
        list.forEach(function (x) { by[x.id] = x; });
        var picks = BEST.map(function (id) { return by[id]; }).filter(Boolean).slice(0, 3);
        var box = document.getElementById('cemptypicks');
        if (!box) { return; }
        box.innerHTML = picks.map(cartCard).join('');
      });
      return;
    }
    var html = '<ul class="cartlist">';
    t.items.forEach(function (it) {
      var lk = it.k || it.id;
      html += '<li class="cartrow"><a class="cthumb" href="' + BASE + 'p/' + it.id + '.html">'
        + '<img src="' + esc(it.photo) + '" alt=""></a>'
        + '<div class="cinfo"><a class="cname" href="' + BASE + 'p/' + it.id + '.html">' + esc(it.name) + '</a>'
        + (it.colour ? '<p class="ccolour">اللون: ' + esc(it.colour) + '</p>' : '')
        + (it.size ? '<p class="ccolour">المقاس: ' + esc(it.size) + '</p>' : '')
        + '<p class="cprice">' + (window.dvOld ? '<s>' + money(dvOld(it.price, it.id)) + '</s> ' : '') + money(it.price) + ' للقطعة</p>'
        + '<div class="qty"><button type="button" data-dec="' + lk + '" aria-label="أقل">−</button>'
        + '<span>' + it.qty + '</span>'
        + '<button type="button" data-inc="' + lk + '" aria-label="أكتر">+</button></div></div>'
        + '<div class="cline"><b>' + money((it.price || 0) * it.qty) + '</b>'
        + '<button class="del" type="button" data-del="' + lk + '">حذف</button></div></li>';
    });
    html += '</ul>';

    /* free shipping progress */
    var pct = Math.max(0, Math.min(100, Math.round(t.total / FREE * 100)));
    html += '<div class="shipbar"><div class="shipbar-t"><span>'
      + (t.total >= FREE ? 'الشحن مجاني' : 'فاضل لك ' + money(FREE - t.total) + ' للشحن المجاني')
      + '</span><span>' + pct + '%</span></div>'
      + '<div class="shipbar-b"><i style="width:' + pct + '%"></i></div></div>';

    /* promo code */
    html += '<form class="promo" id="promoform">'
      + '<input name="code" type="text" autocomplete="off" placeholder="كود الهدية" aria-label="كود الهدية" value="' + (promoOn() ? CODE : '') + '">'
      + '<input name="phone" type="tel" inputmode="tel" autocomplete="off" placeholder="رقم الموبايل" aria-label="رقم الموبايل" value="' + (window.DVPromo ? esc(window.DVPromo.shown()) : '') + '">'
      + '<button type="submit">تطبيق</button></form>';
    if (promoOn()) { html += '<p class="note free">هدية ٥٠ جنيه على أول أوردر: -' + money(t.off) + '</p>'; }
    html += '<p class="promoerr" id="promoerr" hidden></p>';

    html += '<div class="totals"><span>الإجمالي</span><b>' + money(t.total) + '</b></div>';
    if (t.off) { html += '<p class="note">قبل الهدية: ' + money(t.sub) + '</p>'; }
    html += '<p class="note">' + (t.total >= FREE
      ? 'الشحن مجاني لأن طلبك فوق ' + money(FREE) + '.'
      : 'الشحن من ١٠٠ جنيه حسب المحافظة، ومجاني فوق ' + money(FREE) + '.') + '</p>';
    html += '<div id="setrow"></div>';
    html += '<a class="order" href="' + BASE + 'order.html">كمّلي الطلب — ' + money(t.total) + '</a>';
    html += '<p class="note"><a href="' + BASE + 'cart.html">شوف السلة كاملة</a></p>';
    html += '<div id="xsell"></div>';
    cartbody.innerHTML = html;

    /* «كمّلي الطقم»: one more from the same section as what is in the cart,
       sitting right above the order button. Nothing is offered twice. */
    var last = t.items[t.items.length - 1];
    products().then(function (list) {
      var inCart = {}, byId = {};
      t.items.forEach(function (i) { inCart[i.id] = 1; });
      list.forEach(function (p) { byId[p.id] = p; });
      var cat = byId[last.id] ? byId[last.id].cat : '';
      var same = list.filter(function (p) {
        return cat && p.cat === cat && !inCart[p.id];
      });
      var row = document.getElementById('setrow');
      if (row && same.length) {
        var one = same[0];
        row.innerHTML = '<p class="setrow-h">كمّلي الطقم</p><div class="setrow-b">'
          + '<a href="' + BASE + 'p/' + one.id + '.html">'
          + '<img src="' + BASE + 'assets/photos/' + esc(one.photo) + '" alt="" loading="lazy" decoding="async">'
          + '<span class="setrow-n">' + esc(one.name) + '</span>'
          + '<b class="setrow-p">' + (window.dvOld ? '<s>' + dvOld(one.price, one.id) + ' جنيه</s> ' : '') + esc(one.priceText) + '</b></a>'
          + '<button class="setrow-add" type="button" data-add="' + one.id + '" data-name="' + esc(one.name)
          + '" data-price="' + one.price + '" data-pricetext="' + esc(one.priceText)
          + '" data-photo="' + BASE + 'assets/photos/' + esc(one.photo) + '">أضف</button></div>';
      }
      var box = document.getElementById('xsell');
      if (!box) { return; }
      var pick = same.slice(1, 4);
      if (!pick.length) { return; }
      box.innerHTML = '<h3 class="xselh">كمّلي طلبك</h3><ul class="xsell">'
        + pick.map(function (p) {
            return '<li><a href="' + BASE + 'p/' + p.id + '.html">'
              + '<img src="' + esc(resultPhoto(p)) + '" alt="" loading="lazy">'
              + '<span>' + esc(p.name) + '</span><b>' + (window.dvOld ? '<s>' + dvOld(p.price, p.id) + ' جنيه</s> ' : '') + esc(p.priceText) + '</b></a></li>';
          }).join('') + '</ul>';
    });
  }
  function cartOpen(on) {
    dw.hidden = !on;
    lock(on);
    if (on) { paintCart(); }
  }
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest ? ev.target.closest('[data-cartopen],[data-cartclose]') : null;
    if (!t) { return; }
    ev.preventDefault();
    cartOpen(t.hasAttribute('data-cartclose') ? false : dw.hidden);
  });
  function paintCount() {
    var el = document.getElementById('cartn');
    if (!el) { return; }
    var n = 0;
    cart().forEach(function (x) { n += (x.qty || 0); });
    el.textContent = n;
    el.hidden = !n;
  }
  /* every page shows «أضف للسلة», but only index and product pages carry the
     full cart engine. This keeps the button alive everywhere else. */
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest ? ev.target.closest('[data-add]') : null;
    if (!a) { return; }
    if (window.DC && window.DC.add) { return; }
    if (a.hasAttribute('data-buy')) { return; }
    ev.preventDefault();
    var item = {
      id: a.getAttribute('data-add'),
      name: a.getAttribute('data-name'),
      price: parseInt(a.getAttribute('data-price'), 10) || 0,
      priceText: a.getAttribute('data-pricetext') || '',
      photo: a.getAttribute('data-photo') || '',
      qty: 1
    };
    var _sz = a.getAttribute('data-size') || '';
    if (_sz) { item.size = _sz; }
    item.k = item.id + (_sz ? '|' + _sz : '');
    var v = cart(), hit = null;
    v.forEach(function (x) { if ((x.k || x.id) === item.k) { hit = x; } });
    if (hit) { hit.qty = (hit.qty || 1) + 1; } else { v.push(item); }
    write(CKEY, v);
    paintCount();
    try { document.dispatchEvent(new CustomEvent('devori:added', { detail: item })); } catch (e) {}
    try { document.dispatchEvent(new CustomEvent('devori:cart')); } catch (e) {}
  });
  document.addEventListener('DOMContentLoaded', paintCount);
  paintCount();
  document.addEventListener('devori:added', function () { cartOpen(true); });
  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Escape') { return; }
    if (!sov.hidden) { searchOpen(false); }
    if (!dw.hidden) { cartOpen(false); }
    if (menu && !menu.hidden) { menuOpen(false); }
  });

  /* qty + delete + promo inside the drawer */
  dw.addEventListener('click', function (ev) {
    var b = ev.target.closest ? ev.target.closest('[data-inc],[data-dec],[data-del]') : null;
    if (!b) { return; }
    var id = b.getAttribute('data-inc') || b.getAttribute('data-dec') || b.getAttribute('data-del');
    var v = cart(), found = null;
    v.forEach(function (x) { if ((x.k || x.id) === id) { found = x; } });
    if (b.hasAttribute('data-del')) {
      v = v.filter(function (x) { return (x.k || x.id) !== id; });
      write(CKEY, v);
    } else {
      var q = (found ? found.qty : 0) + (b.hasAttribute('data-inc') ? 1 : -1);
      if (q <= 0) { v = v.filter(function (x) { return (x.k || x.id) !== id; }); write(CKEY, v); }
      else { if (found) { found.qty = q; } write(CKEY, v); }
    }
    if (window.DC && window.DC.paint) { window.DC.paint(); }
    paintCount();
    paintCart();
    try { document.dispatchEvent(new CustomEvent('devori:cart')); } catch (e) {}
  });
  dw.addEventListener('submit', function (ev) {
    var f = ev.target.closest ? ev.target.closest('#promoform') : null;
    if (!f) { return; }
    ev.preventDefault();
    var codeEl = f.querySelector('input[name=code]'), phoneEl = f.querySelector('input[name=phone]');
    var val = ((codeEl && codeEl.value) || '').replace(/\s+/g, '').toUpperCase();
    var phone = window.DVPromo ? window.DVPromo.normalize(phoneEl && phoneEl.value) : '';
    function fail(msg) { paintCart(); var e2 = document.getElementById('promoerr'); if (e2) { e2.textContent = msg; e2.hidden = false; } }
    if (val !== CODE) { fail('الكود مش صح.'); return; }
    if (phone.length < 8) { fail('اكتب رقم الموبايل اللي هتستلمي عليه.'); return; }
    window.DVPromo.used(phone).then(function (used) {
      if (used) { fail('إنتِ استخدمتي الكود بتاعك قبل كده'); return; }
      window.DVPromo.apply(phone, (phoneEl && phoneEl.value) || phone);
      paintCart();
    });
  });

  /* ---------- product gallery thumbnails ---------- */
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest ? ev.target.closest('[data-shot]') : null;
    if (!b) { return; }
    ev.preventDefault();
    var img = document.querySelector('.photo[data-zoom]');
    if (img) { img.src = b.getAttribute('data-shot'); }
    [].forEach.call(document.querySelectorAll('.shot'), function (x) {
      x.classList.toggle('is-on', x === b);
    });
  });

  /* ---------- product video: poster plus play, loads only on tap ---------- */
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest ? ev.target.closest('[data-video]') : null;
    if (!b) { return; }
    ev.preventDefault();
    var v = document.createElement('video');
    v.controls = true; v.autoplay = true; v.playsInline = true; v.preload = 'auto';
    v.className = 'clip';
    var src = document.createElement('source');
    src.src = b.getAttribute('data-video'); src.type = 'video/mp4';
    v.appendChild(src);
    b.parentNode.replaceChild(v, b);
    try { v.play(); } catch (e) {}
  });

  /* ---------- remember viewed products ---------- */
  var pid = document.body.getAttribute('data-pid');
  if (pid) {
    var seen = read(SKEY, '[]');
    if (!(seen instanceof Array)) { seen = []; }
    seen = seen.filter(function (x) { return x !== pid; });
    seen.unshift(pid);
    write(SKEY, seen.slice(0, 8));
  }
})();

/* ---------- what this visitor typed in search before ----------
   Kept in the visitor's own browser only: nothing is sent anywhere. */
(function () {
  var KEY = 'devori_qhist_v1';
  var MAX = 8;

  function list() {
    try {
      var a = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Object.prototype.toString.call(a) === '[object Array]'
        ? a.filter(function (s) { return typeof s === 'string' && s; }) : [];
    } catch (e) { return []; }
  }
  function keep(q) {
    q = String(q == null ? '' : q).replace(/\s+/g, ' ').trim();
    if (q.length < 2) { return; }
    var a = list().filter(function (s) { return s.toLowerCase() !== q.toLowerCase(); });
    a.unshift(q);
    if (a.length > MAX) { a = a.slice(0, MAX); }
    try { localStorage.setItem(KEY, JSON.stringify(a)); } catch (e) {}
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
    });
  }
  function fill(node) {
    if (!node) { return; }
    var a = list();
    if (!a.length) { node.innerHTML = ''; node.hidden = true; return; }
    node.hidden = false;
    node.innerHTML = '<h3 class="sovh">بحثك الأخير</h3><ul class="qrow">'
      + a.map(function (q) {
          return '<li><button type="button" class="qchip" data-q="' + esc(q) + '">' + esc(q) + '</button></li>';
        }).join('')
      + '</ul><button type="button" class="qclear">امسحي</button>';
  }
  function paintPanel() { fill(document.getElementById('qhist')); }
  function paintPage() { fill(document.getElementById('qhistpage')); }
  function paint() { paintPanel(); paintPage(); }

  /* a submitted search is a search this visitor made */
  document.addEventListener('submit', function (ev) {
    var f = ev.target;
    var i = f && f.querySelector ? f.querySelector('#sovq, #q') : null;
    if (!i) { return; }
    keep(i.value);
    setTimeout(paint, 0);
  }, true);

  /* opening a result from the panel counts too: the panel searches as you type */
  document.addEventListener('click', function (ev) {
    var t = ev.target;
    if (!t || !t.closest) { return; }

    var chip = t.closest('.qchip');
    if (chip) {
      var q = chip.getAttribute('data-q') || '';
      var sovq = document.getElementById('sovq');
      if (sovq) {
        sovq.value = q;
        sovq.dispatchEvent(new Event('input', { bubbles: true }));
        paintPanel();
      } else {
        location.href = 'search.html?q=' + encodeURIComponent(q);
      }
      return;
    }

    if (t.closest('.qclear')) {
      try { localStorage.removeItem(KEY); } catch (e) {}
      paint();
      return;
    }

    if (t.closest('#sovres a')) {
      var inp = document.getElementById('sovq');
      if (inp) { keep(inp.value); }
    }
  });

  /* the panel is built the first time it opens */
  document.addEventListener('click', function () { setTimeout(paintPanel, 60); }, true);

  /* search.html: the term in the address bar is a search this visitor made */
  function page() {
    var form = document.querySelector('form.search-query');
    if (!form || document.getElementById('qhistpage')) { return; }
    var wrap = document.createElement('div');
    wrap.id = 'qhistpage';
    wrap.className = 'qhist';
    form.parentNode.insertBefore(wrap, form.nextSibling);
    var q = '';
    try { q = (location.search.match(/[?&]q=([^&]*)/) || [])[1] || ''; } catch (e) {}
    if (q) {
      try { q = decodeURIComponent(q.replace(/\+/g, ' ')); } catch (e) {}
      keep(q);
    }
    paintPage();
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', page); } else { page(); }
})();

/* the gallery dots follow the strip: whatever slide is in view is the lit dot */
(function () {
  function init() {
    var sl = document.getElementById('pslider');
    if (!sl) { return; }
    function upd() {
      var box = document.querySelector('.pdots');
      if (!box) { return; }
      var dots = box.querySelectorAll('.pdot');
      if (!dots.length) { return; }
      var w = sl.clientWidth || 1;
      var idx = Math.round(Math.abs(sl.scrollLeft) / w);
      if (idx < 0) { idx = 0; }
      if (idx > dots.length - 1) { idx = dots.length - 1; }
      for (var i = 0; i < dots.length; i++) {
        if (i === idx) { dots[i].classList.add('is-on'); } else { dots[i].classList.remove('is-on'); }
      }
    }
    var t = null;
    sl.addEventListener('scroll', function () {
      if (t) { clearTimeout(t); }
      t = setTimeout(upd, 60);
    }, { passive: true });
    window.addEventListener('resize', upd);
    upd();
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', init); } else { init(); }
})();
