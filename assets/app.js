(function () {
  var BASE = document.documentElement.getAttribute('data-base') || '';
  var grid = document.getElementById('grid');
  var PAGECAT = document.documentElement.getAttribute('data-cat') || '';
  var PAGESCOPE = document.documentElement.getAttribute('data-scope') || '';
  /* the Arabic names a customer types for a category and a subcategory */
  var CATLABEL = { ramadan: 'رمضان والفوانيس', cups: 'أكواب وزجاجات', serve: 'تقديم وسرفيس',
    storage: 'التخزين والتنظيم', clean: 'النظافة والغسيل', bath: 'الحمام والعناية',
    kitchen: 'أدوات المطبخ', decor: 'البيت والديكور', other: 'متفرقات', furnish: 'مفروشات' };
  var TYPELABEL = { bottle: 'زجاجات وترمس', box: 'علب وبرطمانات', cook: 'حلل وصواني',
    glass: 'كاسات وأكواب عصير', mug: 'مج حراري', org: 'منظمات وشماعات',
    prep: 'بلانشات وتقطيع', set: 'أطقم', spice: 'توابل', tool: 'فرش وحوامل' };
  /* Subcategory of each product, read off the server-rendered cards before the
     grid is re-painted from the catalogue. Category pages ship the mapping on
     the cards; pages that build their grid from scratch simply get none. */
  var TYPEMAP = {};
  [].forEach.call(document.querySelectorAll('#grid .card[data-id][data-type]'), function (c) {
    var t = c.getAttribute('data-type');
    if (t) { TYPEMAP[c.getAttribute('data-id')] = t; }
  });
  function boot(DATA) {

  function norm(v) {
    return (v || '').toLowerCase()
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
      .replace(/\u0649/g, '\u064A')
      .replace(/\u0629/g, '\u0647')
      .replace(/[^\w\u0600-\u06FF]+/g, ' ')
      .replace(/^\s+|\s+$/g, '');
  }

  /* ---------- light Arabic stemming so «ممسحة» finds «ممسحة دوارة» ---------- */
  var SYN = { 'ممسح': 'مساح', 'مساح': 'ممسح', 'مج': 'كوب', 'كوب': 'مج',
              'برطمان': 'علب', 'علب': 'برطمان', 'شنط': 'حافظ', 'حافظ': 'شنط' };
  function stem(w) {
    w = (w || '').replace(/^ال/, '');
    w = w.replace(/(ها|هم|هما|كم|نا|ات|ين|ون|ية|يه|ة|ه|ي|و)$/, '');
    return SYN[w] || w;
  }
  function stems(txt) {
    return (txt || '').split(' ').filter(Boolean).map(stem).join(' ');
  }

  /* ---------- favourites ---------- */
  var FKEY = 'devori_fav_v1';
  function favs() { try { return JSON.parse(localStorage.getItem(FKEY) || '[]'); } catch (e) { return []; } }
  function saveFavs(v) { try { localStorage.setItem(FKEY, JSON.stringify(v)); } catch (e) {} }
  function isFav(id) { return favs().indexOf(id) !== -1; }
  function toggleFav(id) {
    var v = favs(), i = v.indexOf(id);
    if (i === -1) { v.push(id); } else { v.splice(i, 1); }
    saveFavs(v);
    paintHearts();
    return i === -1;
  }
  function paintHearts() {
    [].forEach.call(document.querySelectorAll('[data-fav]'), function (b) {
      var on = isFav(b.getAttribute('data-fav'));
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.textContent = on ? '♥' : '♡';
    });
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest ? ev.target.closest('[data-fav]') : null;
    if (!b) { return; }
    ev.preventDefault();
    toggleFav(b.getAttribute('data-fav'));
  });

  /* ---------- zoom ---------- */
  var zoom = document.getElementById('zoom');
  document.addEventListener('click', function (ev) {
    var img = ev.target.closest ? ev.target.closest('[data-zoom]') : null;
    if (img && zoom) { zoom.hidden = false; zoom.querySelector('img').src = img.getAttribute('src'); ev.preventDefault(); return; }
    if (ev.target === zoom || (zoom && ev.target.closest && ev.target.closest('.zoomclose'))) { zoom.hidden = true; }
  });

  /* ---------- favourites page ---------- */
  var favwrap = document.getElementById('favlist');
  if (favwrap && DATA) {
    var ids = favs();
    var picked = DATA.products.filter(function (p) { return ids.indexOf(p.id) !== -1; });
    if (!picked.length) {
      favwrap.innerHTML = '<p class="empty">لسه مفيش حاجة في المفضلة. دوسي على القلب في أي منتج وهتلاقيه هنا.</p>';
    } else {
      favwrap.innerHTML = picked.map(tileHTML).join('');
    }
  }

  /* ---------- grid ---------- */
  function tileHTML(p) {
    var altName = (window.DV_ALT && window.DV_ALT[p.id]) || p.name;
    var src = /^https?:\/\//i.test(p.photo || '') ? p.photo : BASE + 'assets/photos/' + (p.photo || '');
    /* the grid draws thumbnails, so the card carries the small file at 480w and
       the photograph only as the 1200w candidate. A phone was downloading the
       full photo for every card on the page. */
    var thumb = (p.photo || '').replace(/\.jpe?g$/i, '.webp');
    var set = /^https?:\/\//i.test(p.photo || '') ? '' : (BASE + 'assets/photos/s/' + thumb + ' 480w, ' + src + ' 1200w');
    var imgTag = '<img src="' + src + '"' + (set ? ' srcset="' + set + '" sizes="(max-width:520px) 46vw, 220px"' : '') + ' alt="';
    var on = isFav(p.id) ? ' on' : '';
    /* the discounts page badges every card with the discount it carries; the
       percentage sits in the card's corner, clear of the struck price */
    var fresh = (PAGESCOPE === 'sale')
      ? '<span class="newtag offtag">20٪</span>'
      : (p.new ? '<span class="newtag">جديد</span>' : '');
    if (p.best) { fresh += '<span class="newtag besttag">الأكثر مبيعًا</span>'; }
    if (p.range) {
      return '<li class="card" data-id="' + p.id + '" data-type="' + (p.type || TYPEMAP[p.id] || '') + '" data-range="1">' + fresh +
        '<a class="tile" href="' + BASE + 'p/' + p.id + '.html">' +
        '<span class="thumb">' + imgTag + altName.replace(/"/g, '&quot;') + '" loading="lazy" decoding="async"></span>' +
        '<span class="name">' + p.name + '</span><span class="price">من ' + p.price + ' جنيه</span></a>' +
        '<button class="fav' + on + '" type="button" data-fav="' + p.id + '" aria-label="ضيف للمفضلة">' + (on ? '♥' : '♡') + '</button></li>';
    }
    return '<li class="card" data-id="' + p.id + '" data-type="' + (p.type || TYPEMAP[p.id] || '') + '">' + fresh +
      '<a class="tile" href="' + BASE + 'p/' + p.id + '.html">' +
      '<span class="thumb">' + imgTag + altName.replace(/"/g, '&quot;') + '" loading="lazy" decoding="async"></span>' +
      '<span class="name">' + p.name + '</span><span class="price">' + (window.dvOld ? '<s>' + dvOld(p.price) + ' جنيه</s> ' : '') + p.priceText + '</span></a>' +
      '<button class="fav' + on + '" type="button" data-fav="' + p.id + '" aria-label="ضيف للمفضلة">' + (on ? '♥' : '♡') + '</button>' +
      '<button class="addbtn" type="button" data-add="' + p.id + '" data-name="' + p.name.replace(/"/g, '&quot;') + '" data-price="' + p.price + '" data-pricetext="' + p.priceText + '" data-photo="' + src + '">أضف للسلة</button></li>';
  }

  if (grid && DATA) {
    var resultsPage = PAGESCOPE === 'search';
    var q = document.getElementById('q');
    if (resultsPage && q) { q.value = (new URLSearchParams(location.search).get('q') || '').trim(); }
    var sort = document.getElementById('sort');
    function hasOption(v) {
      if (!sort || !v) { return false; }
      for (var i = 0; i < sort.options.length; i++) { if (sort.options[i].value === v) { return true; } }
      return false;
    }
    function syncNewTag() {
      /* a menu that shows nothing is a bug: fall back to its own first choice */
      if (sort && !sort.value && sort.options.length) { sort.value = sort.options[0].value; }
      if (sort && grid) { grid.classList.toggle('hide-new', sort.value === 'new'); }
    }
    if (sort) { sort.addEventListener('change', syncNewTag); }
    syncNewTag();
    var pmin = document.getElementById('pmin');
    var pmax = document.getElementById('pmax');
    var empty = document.getElementById('empty');
    var more = document.getElementById('more');
    /* a grid page without its own more button still has to be able to grow: the
       scroll trigger below is what appends the next chunk, so make one */
    if (!more && grid) {
      more = document.createElement('button');
      more.className = 'more';
      more.id = 'more';
      more.type = 'button';
      more.textContent = 'شاهد المزيد';
      more.hidden = true;
      grid.insertAdjacentElement('afterend', more);
    }
    var chips = [].slice.call(document.querySelectorAll('.chip'));
    /* subcategory chips and price bands sit under the header on category pages */
    var tchips = [].slice.call(document.querySelectorAll('.tchip'));
    var bchips = [].slice.call(document.querySelectorAll('.bchip'));
    var ptype = '', band = '', onlyOff = false;
    /* a filtered category is linkable: ?type=set or ?band=lt300 open on that view */
    var sp0 = null;
    try { sp0 = new URLSearchParams(location.search || ''); } catch (e) { sp0 = null; }
    if (sp0) {
      var vt = sp0.get('type') || '';
      if (vt && tchips.some(function (x) { return x.getAttribute('data-type') === vt; })) { ptype = vt; }
      var vb = sp0.get('band') || '';
      if (vb === 'off') { onlyOff = true; }
      else if (vb === 'lt300' || vb === 'mid' || vb === 'gt600') { band = vb; }
      if (ptype || band || onlyOff) {
        tchips.forEach(function (x) { x.classList.toggle('is-on', (x.getAttribute('data-type') || '') === ptype); });
        bchips.forEach(function (x) {
          var bv = x.getAttribute('data-band');
          if (bv === 'off') { x.classList.toggle('is-on', onlyOff); }
          else { x.classList.toggle('is-on', bv === band); }
        });
      }
    }
    /* every grid paints a screenful and appends the rest as she scrolls: the file
       carries the first chunk, the ids of the rest travel in window.DV_MORE, and
       nothing above her moves because cards are only ever added below */
    var PAGE = 24, shown = PAGE, cat = PAGECAT || 'all', order = PAGESCOPE ? 'keep' : 'new';
    if (resultsPage && sort) {
      var savedOrder = new URLSearchParams(location.search).get('sort');
      if (savedOrder === 'asc' || savedOrder === 'desc') { order = sort.value = savedOrder; }
    }
    var NORM = (window.DVMatch && window.DVMatch.norm) || norm;
    var all = DATA.products.map(function (p) {
      return { p: p, hay: NORM(p.name), price: p.price, date: p.date || '' };
    });
    /* "new arrivals" is drawn from the same catalogue as the home page, newest
       first, so the page never needs a manual rebuild when products are added */
    function newestFirst(a, b) {
      if (a.date !== b.date) { return a.date < b.date ? 1 : -1; }
      return a.p.id < b.p.id ? 1 : (a.p.id > b.p.id ? -1 : 0);
    }
    /* the struck price a card would really show, on the site's own rule */
    function struckOf(p) {
      var o = p && p.specs ? +p.specs.old_price : 0;
      if (o && o > p.price) { return o; }
      return window.dvOld ? window.dvOld(p.price, p.id) : Math.floor(p.price * 1.25 + 0.5);
    }
    if (PAGESCOPE === 'new') {
      all.sort(newestFirst);
      all = all.slice(0, 96);
    }
    /* best sellers follow the catalogue's own best-seller flag */
    if (PAGESCOPE === 'best') {
      all = all.filter(function (d) { return d.p.best; }).sort(newestFirst);
    }
    /* a sale page may only carry products that really show a struck price */
    if (PAGESCOPE === 'sale') {
      /* range products show a from-price with no struck price, so they stay off */
      all = all.filter(function (d) {
        var v = window.DV_VARIANTS || {};
        return !v[d.p.id] && struckOf(d.p) > d.price;
      }).sort(newestFirst);
    }
    if (PAGESCOPE === 'static' && grid) {
      var keepIds = [].map.call(grid.querySelectorAll('.card[data-id]'), function (c) { return c.getAttribute('data-id'); })
        .concat(window.DV_MORE || []);
      var byId0 = {};
      all.forEach(function (d) { byId0[d.p.id] = d; });
      all = keepIds.map(function (id) { return byId0[id]; }).filter(Boolean);
    }
    var BEST = ['n443','m049','p04','n189','n252','m091','n044','n136','n168','m102','n326','p44'];
    var recent = all.slice().sort(function (a, b) { return (b.date > a.date) ? 1 : (b.date < a.date ? -1 : 0); });
    /* the results page paints from the cached catalogue first, then swaps in the
       fresh one when it lands: one boot, one set of listeners, no blank wait */
    if (resultsPage) {
      window.__DVSetData = function (D) {
        all = D.products.map(function (p) { return { p: p, hay: NORM(p.name), price: p.price, date: p.date || '' }; });
        paint();
      };
    }

    /* ---------- remember scroll + filters across back navigation ---------- */
    /* one saved position per page: a shared key let the page you landed on
       overwrite the one you left, so back restored the wrong place */
    var SKEY = 'devori_grid_state_v1';
    function stateKey() { return SKEY + '|' + location.pathname; }
    function gridState() {
      return { y: window.pageYOffset || document.documentElement.scrollTop || 0,
               q: q ? q.value : '', lo: pmin ? pmin.value : '', hi: pmax ? pmax.value : '',
               /* "keep" is a page's own order, not a choice: never carry it to
                  another page, where it matches no option and blanks the menu */
               order: (order === 'keep' ? '' : order), cat: cat, shown: shown };
    }
    function saveState() { try { sessionStorage.setItem(stateKey(), JSON.stringify(gridState())); } catch (e) {} }
    function applyState(st) {
      if (!st) { return false; }
      if (q && st.q) { q.value = st.q; }
      var qq = document.getElementById('q2');
      if (qq && st.q) { qq.value = st.q; }
      if (pmin && st.lo) { pmin.value = st.lo; }
      if (pmax && st.hi) { pmax.value = st.hi; }
      if (st.order && (!sort || hasOption(st.order))) { order = st.order; if (sort) { sort.value = st.order; } }
      if (st.cat) {
        cat = st.cat;
        chips.forEach(function (x) { x.classList.toggle('is-on', x.getAttribute('data-cat') === cat); });
      }
      /* never restore a bigger window than one chunk: the grid appends as she
         scrolls, and an old visit could have stored the whole catalogue */
      if (st.shown) { shown = PAGE; }
      return true;
    }
    function scrollBack(y) {
      if (!y) { return; }
      window.scrollTo(0, y);
      requestAnimationFrame(function () { window.scrollTo(0, y); });
      setTimeout(function () { window.scrollTo(0, y); }, 150);
    }

    /* exact and prefix hits first; edit-distance hits go under their own heading */
    function matches() {
      var qv = (q && q.value) || '';
      var strict = [], near = [], desc = [];
      var lo = parseInt(pmin && pmin.value, 10), hi = parseInt(pmax && pmax.value, 10);
      all.forEach(function (d) {
        if (cat !== 'all' && d.p.cat !== cat) { return; }
        if (ptype && (d.p.type || TYPEMAP[d.p.id] || '') !== ptype) { return; }
        if (band === 'lt300' && d.price >= 300) { return; }
        if (band === 'mid' && (d.price < 300 || d.price > 600)) { return; }
        if (band === 'gt600' && d.price <= 600) { return; }
        if (onlyOff && !(struckOf(d.p) > d.price)) { return; }
        if (!isNaN(lo) && d.price < lo) { return; }
        if (!isNaN(hi) && d.price > hi) { return; }
        if (!qv.trim()) { if (!resultsPage) { strict.push(d); } return; }
        if (resultsPage && window.DVMatch && window.DVMatch.scoreFields) {
          var where = window.DVMatch.scoreFields(qv, d.p.name,
            (CATLABEL[d.p.cat] || '') + ' ' + (d.p.cat || ''),
            (TYPELABEL[d.p.type] || '') + ' ' + (d.p.type || ''),
            d.p.desc || '', (window.__DVEN && window.__DVEN[d.p.id]) || '');
          if (where === 9) { return; }
          if (where === 1) { strict.push(d); } else if (where === 2) { near.push(d); } else { desc.push(d); }
          return;
        }
        var sc = (resultsPage && window.DVMatch.scoreProduct) ? window.DVMatch.scoreProduct(qv, d.p, d.hay) : (window.DVMatch ? window.DVMatch.score(qv, d.hay) : 3);
        if (sc === 3) { return; }
        (sc <= 1 ? strict : near).push(d);
      });
      return { strict: strict, near: near, desc: desc };
    }
    function sortList(list) {
      if (order === 'keep') { return list; }
      if (order === 'asc') { return list.sort(function (a, b) { return a.price - b.price; }); }
      if (order === 'desc') { return list.sort(function (a, b) { return b.price - a.price; }); }
      return list.sort(function (a, b) { return (b.date > a.date) ? 1 : (b.date < a.date ? -1 : 0); });
    }
    if (resultsPage) { window.__DVRepaint = function () { paint(); }; }
    function paint() {
      var m = matches();
      var s = sortList(m.strict.slice()), n = sortList(m.near.slice()), dn = sortList((m.desc || []).slice());
      var qv = (q && q.value) || '';
      var html = s.slice(0, shown).map(function (d) { return tileHTML(d.p); }).join('');
      if (qv.trim() && n.length) {
        html += '<div class="gridhead">من نفس القسم</div>';
        html += n.slice(0, resultsPage ? n.length : 6).map(function (d) { return tileHTML(d.p); }).join('');
      }
      if (qv.trim() && dn.length) {
        html += '<div class="gridhead">في وصف المنتج</div>';
        html += dn.slice(0, resultsPage ? dn.length : 6).map(function (d) { return tileHTML(d.p); }).join('');
      }
      var total = s.length + n.length + dn.length;
      if (resultsPage && (order === 'asc' || order === 'desc')) {
        html = sortList(m.strict.concat(m.near, m.desc || [])).map(function (d) { return tileHTML(d.p); }).join('');
      }
      if (resultsPage && !total) {
        if (qv.trim()) {
          var byId2 = {};
          all.forEach(function (d) { byId2[d.p.id] = d; });
          var picks2 = BEST.map(function (id) { return byId2[id]; }).filter(Boolean).slice(0, 4);
          html = '<div class="gridhead">مفيش حاجة بالاسم ده. بس ممكن يعجبك:</div>'
               + picks2.map(function (d) { return tileHTML(d.p); }).join('')
               + '<li class="seemoreli"><a class="seemore" href="' + BASE + 'index.html">شوف كل المنتجات</a></li>';
          if (empty) { empty.textContent = 'مفيش نتايج لكلمة «' + qv.trim() + '».'; }
        } else if (empty) { empty.textContent = 'اكتب كلمة في خانة البحث.'; }
      } else if (!total) {
        /* nothing matched: show four best sellers and a way out instead of a bare no-results line */
        var byId = {};
        all.forEach(function (d) { byId[d.p.id] = d; });
        var picks = BEST.map(function (id) { return byId[id]; }).filter(Boolean).slice(0, 4);
        html = '<div class="gridhead">مفيش حاجة بالاسم ده. بس ممكن يعجبك:</div>'
             + picks.map(function (d) { return tileHTML(d.p); }).join('')
             + '<li class="seemoreli"><a class="seemore" href="' + BASE + 'index.html">شوف كل المنتجات</a></li>';
      }
      grid.innerHTML = html;
      [].forEach.call(grid.querySelectorAll('.thumb img'), function (im, i) {
        if (i < 12) { im.loading = 'eager'; if ('fetchPriority' in im) im.fetchPriority = 'high'; }
        if (im.complete && im.naturalWidth) im.setAttribute('data-ld', '');
        else im.addEventListener('load', function () { im.setAttribute('data-ld', ''); });
      });
      var cntEl = document.getElementById('count');
      if (cntEl) { cntEl.textContent = total + ' منتج'; }
      /* a filtered grid is the answer to a tap: live.js must not top it back up
         with the products the filter just took out */
      window.__DVFilterState = (ptype || band || onlyOff ||
        (q && q.value.trim()) || (pmin && pmin.value) || (pmax && pmax.value)) ? 1 : 0;
      if (empty) { empty.hidden = !(resultsPage && !total); }
      if (more) { more.hidden = s.length <= shown; }
      paintHearts();
    }
    if (q && !resultsPage) { q.addEventListener('input', function () { shown = PAGE; paint(); }); }
    if (sort) { sort.addEventListener('change', function () {
      order = sort.value;
      if (resultsPage) {
        var url = new URL(location.href);
        if (order === 'keep') { url.searchParams.delete('sort'); } else { url.searchParams.set('sort', order); }
        history.replaceState(history.state, '', url);
      }
      paint();
    }); }
    if (pmin) { pmin.addEventListener('input', function () { shown = PAGE; paint(); }); }
    if (pmax) { pmax.addEventListener('input', function () { shown = PAGE; paint(); }); }
    chips.forEach(function (c) {
      c.addEventListener('click', function () {
        chips.forEach(function (x) { x.classList.remove('is-on'); });
        c.classList.add('is-on');
        cat = c.getAttribute('data-cat');
        shown = PAGE;
        paint();
      });
    });
    tchips.forEach(function (c) {
      c.addEventListener('click', function () {
        var v = c.getAttribute('data-type') || '';
        ptype = (ptype === v) ? '' : v;
        tchips.forEach(function (x) {
          x.classList.toggle('is-on', (x.getAttribute('data-type') || '') === ptype);
        });
        shown = PAGE;
        paint();
        saveState();
      });
    });
    bchips.forEach(function (c) {
      c.addEventListener('click', function () {
        var v = c.getAttribute('data-band');
        if (v === 'off') {
          onlyOff = !onlyOff;
          c.classList.toggle('is-on', onlyOff);
        } else {
          band = (band === v) ? '' : v;
          bchips.forEach(function (x) {
            var bv = x.getAttribute('data-band');
            if (bv !== 'off') { x.classList.toggle('is-on', bv === band); }
          });
        }
        shown = PAGE;
        paint();
        saveState();
      });
    });
    /* append the next chunk in place: the cards already on screen are never
       rebuilt, so nothing she is looking at can move */
    function appendMore() {
      var m = matches();
      var s = sortList(m.strict.slice());
      if (shown >= s.length) { return; }
      var next = s.slice(shown, shown + PAGE);
      if (!next.length) { return; }
      var frag = next.map(function (d) { return tileHTML(d.p); }).join('');
      /* the cards belong inside the grid, not next to the button: the button sits
         in main, and cards appended beside it stack as full-width blocks outside
         the grid (that is what made the page 139,956 pixels tall) */
      grid.insertAdjacentHTML('beforeend', frag);
      shown += next.length;
      if (more) { more.hidden = s.length <= shown; }
    }
    if (more) { more.addEventListener('click', function () { appendMore(); }); }
    if (more) {
      window.addEventListener('scroll', function () {
        if (more.hidden) { return; }
        var r = more.getBoundingClientRect();
        if (r.top < (window.innerHeight || 800) + 600) { appendMore(); }
      }, { passive: true });
    }
    var q2 = document.getElementById('q2');
    if (q2 && q) {
      q2.addEventListener('input', function () { q.value = q2.value; shown = PAGE; paint(); });
    }

    /* ---------- search from the sticky header: land on the results ---------- */
    var stick = document.querySelector('.stick');
    function headerH() { return stick ? stick.offsetHeight : 0; }
    function goResults() {
      if (q2 && q) { q.value = q2.value; }
      shown = PAGE;
      paint();
      saveState();
      var mm = matches();
      var list = mm.strict.concat(mm.near);
      var target = list.length ? document.getElementById('grid') : document.getElementById('empty');
      if (!target) { return; }
      var y = target.getBoundingClientRect().top + (window.pageYOffset || document.documentElement.scrollTop || 0) - headerH() - 12;
      if (y < 0) { y = 0; }
      try { window.scrollTo({ top: y, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, y); }
      setTimeout(function () {
        if (Math.abs((window.pageYOffset || 0) - y) > 40) { window.scrollTo(0, y); }
      }, 600);
    }
    var hform = document.querySelector('form.sbar');
    if (hform) { hform.addEventListener('submit', function (ev) { ev.preventDefault(); goResults(); }); }
    if (q2) {
      q2.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.keyCode === 13) { ev.preventDefault(); goResults(); }
      });
    }
    if (q && !q.form) {
      q.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.keyCode === 13) {
          var term = q.value.trim();
          if (term) { ev.preventDefault(); location.href = BASE + 'search.html?q=' + encodeURIComponent(term); }
        }
      });
    }
    if (resultsPage) {
      paint();
      var searchQuery = document.getElementById('q');
      if (searchQuery && searchQuery.form) { searchQuery.form.addEventListener('submit', function (ev) {
        var term = searchQuery.value.trim();
        if (!term) { ev.preventDefault(); searchQuery.focus(); } else { searchQuery.value = term; }
      }); }
      return;
    }
    history.scrollRestoration = 'manual';
    /* a #hash in the URL wins over the remembered scroll position, so a footer
       link like index.html#faq lands on the FAQ and not wherever we left the grid */
    function jumpToHash() {
      var h = location.hash;
      if (!h || h.length < 2) { return false; }
      var el = document.getElementById(h.slice(1));
      if (!el) { return false; }
      var top = el.getBoundingClientRect().top + (window.pageYOffset || document.documentElement.scrollTop || 0) - headerH() - 12;
      window.scrollTo(0, Math.max(0, top));
      return true;
    }
    var saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(stateKey()) || 'null'); } catch (e) {}
    /* the saved position belongs to the back button. A fresh tap on a link is a
       new visit and starts at the top: restoring it there is what made a page
       jump up and then drop back down. */
    var navType = '';
    try {
      var navE = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
      navType = navE ? navE.type : '';
    } catch (e) { navType = ''; }
    var cameBack = navType === 'back_forward';
    if (!PAGECAT && cameBack) { applyState(saved); }
    paint();
    if (cameBack && !jumpToHash() && saved && saved.y) { scrollBack(saved.y); }
    if (location.hash) { setTimeout(jumpToHash, 150); }
    var ticking = false;
    window.addEventListener('scroll', function () {
      if (ticking) { return; }
      ticking = true;
      requestAnimationFrame(function () { ticking = false; saveState(); });
    }, { passive: true });
    window.addEventListener('pagehide', saveState);
    window.addEventListener('beforeunload', saveState);
    document.addEventListener('visibilitychange', function () { if (document.hidden) { saveState(); } });
    window.addEventListener('pageshow', function (ev) {
      if (!ev.persisted) { return; }
      var st = null;
      try { st = JSON.parse(sessionStorage.getItem(stateKey()) || 'null'); } catch (e) {}
      if (!PAGECAT) { applyState(st); }
      paint();
      if (!jumpToHash() && st && st.y) { scrollBack(st.y); }
    });
  }
  paintHearts();

  }
  /* the stored catalogue is only good while it matches the catalogue version on
     the page: an old copy must never paint, or a customer sees last month's
     products and last month's prices until a fresh file happens to land */
  var CAT_CACHE = 'dv_cat_v2';
  var CAT_VER = (function () { var m = /[?&]v=([^&]+)/.exec(window.__DEVORI_URL__ || ''); return m ? m[1] : ''; })();
  function readCache() {
    try {
      var o = JSON.parse(localStorage.getItem(CAT_CACHE) || 'null');
      if (o && o.v === CAT_VER && o.d && o.d.products) { return o.d; }
    } catch (e) {}
    return null;
  }
  function writeCache(D) { try { localStorage.setItem(CAT_CACHE, JSON.stringify({ v: CAT_VER, d: D })); } catch (e) {} }
  /* the English shop needs an English search: the names it shows come from the
     translation file, so the matcher reads them too, on the search page only */
  if (PAGESCOPE === 'search') {
    var enUrl = BASE + 'assets/search-en.json?v=2bfa1aa2';
    fetch(enUrl).then(function (r) { return r.json(); }).then(function (m) {
      window.__DVEN = m;
      if (window.__DVRepaint) { window.__DVRepaint(); }
    }).catch(function () {});
  }
  if (window.__DEVORI__) { boot(window.__DEVORI__); }
  else if (window.__DEVORI_URL__) {
    var warm = PAGESCOPE === 'search' ? readCache() : null;
    var painted = false;
    /* this script runs before the rest of the page is parsed, so the grid's
       controls are not in the document yet: paint from the stored catalogue
       once the DOM is ready, never straight away */
    function bootWarm() {
      if (!warm || !warm.products || !warm.products.length) { return; }
      try { boot(warm); painted = true; } catch (e) { painted = false; }
    }
    if (warm) {
      /* match.js is a deferred script that runs after this one, so the matcher
         is not there yet: wait for DOMContentLoaded, which fires after every
         deferred script has run */
      if (document.readyState === 'complete') { bootWarm(); }
      else { document.addEventListener('DOMContentLoaded', bootWarm); }
    }
    fetch(window.__DEVORI_URL__).then(function (r) { return r.json(); }).then(function (D) {
      if (painted && window.__DVSetData) { window.__DVSetData(D); } else { boot(D); }
      writeCache(D);
    }).catch(function () {});
  }
})();
