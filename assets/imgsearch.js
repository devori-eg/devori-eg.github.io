/* Devori: search by image. Plain JS, no build step.
   Nothing here loads until the visitor chooses a photo: the model, the vectors
   and the index are all fetched on the first pick, then cached by the browser.
   One file serves every place that offers the control: each box is a
   [data-isroot] wrapper holding its own button, status and results grid. */
(function () {
  var ORT_VER = '1.22.0';
  var ORT_BASE = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@' + ORT_VER + '/dist/';
  /* the same file runs on the search page and inside the panel on every other
     page, so every path is resolved from where this script itself sits */
  var BASE = (function () {
    var sc = document.currentScript;
    if (!sc || !sc.src) {
      var all = document.querySelectorAll('script[src*="imgsearch.js"]');
      sc = all[all.length - 1];
    }
    return sc && sc.src ? sc.src.replace(/assets\/imgsearch\.js.*$/, '') : '';
  })();
  var MODEL = BASE + 'assets/models/mobileclip-s0/vision_model.onnx';
  var DIM = 512, TOPK = 24;
  var session = null, ort = null, vecs = null, index = null, prodList = null;
  var busy = {};

  var CSS = '.isbox{background:#fff;border:1px solid var(--hairline);border-radius:14px;padding:14px;margin:0 0 14px}'
    + '.isbox h2{margin:0 0 6px;font-size:15px}'
    + '.isnote{margin:0 0 12px;font-size:13px;color:#6b6259;line-height:1.6}'
    + '.ispick{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap}'
    + '.isbtn{min-height:44px;padding:0 16px;font:inherit;font-size:14px;font-weight:600;color:#fff;background:var(--accent);border:0;border-radius:10px}'
    + '.ispreview img{width:72px;height:72px;object-fit:cover;border-radius:10px;border:1px solid var(--hairline);display:block}'
    + '.isstatus{margin:12px 0 0;font-size:13px;color:#6b6259}'
    + '.isresults h2{margin:18px 0 10px;font-size:16px}'
    + '.isclear{background:none;border:0;padding:0;font:inherit;font-size:13px;color:var(--accent);text-decoration:underline}'
    + 'body.isimg .result-tools,body.isimg #grid,body.isimg #empty{display:none}'
    + 'body.isimg .sovres,body.isimg #sovseen{display:none}'
    + '.searchov .isbox{border:0;border-bottom:1px solid var(--hairline);border-radius:0;padding:0 0 12px;margin:0 0 12px;background:transparent}'
    + '.searchov .isbox h2{font-size:14px}'
    + '.searchov .isresults{margin:0 0 8px}'
    + '.searchov .isresults h2{font-size:15px;margin:6px 0 10px}';
  function css() {
    if (document.getElementById('iscss')) { return; }
    var st = document.createElement('style');
    st.id = 'iscss'; st.textContent = CSS;
    document.head.appendChild(st);
  }

  function pick(root, sel) { return root.querySelector(sel); }
  function say(root, s, tail) {
    var e = pick(root, '.isstatus'); if (!e) { return; }
    if (!s) { e.hidden = true; return; }
    e.hidden = false; e.textContent = s;
    if (tail) { var b = document.createElement('b'); b.style.fontWeight = '400'; b.textContent = tail; e.appendChild(b); }
  }

  function fetchProgress(url, onBytes) {
    return fetch(url).then(function (r) {
      if (!r.ok) { throw new Error(r.status); }
      var total = +(r.headers.get('content-length') || 0), len = 0;
      if (!r.body || !r.body.getReader) { return r.arrayBuffer(); }
      var reader = r.body.getReader(), chunks = [];
      function pump() {
        return reader.read().then(function (res) {
          if (res.done) {
            var out = new Uint8Array(len), off = 0;
            chunks.forEach(function (c) { out.set(c, off); off += c.length; });
            return out.buffer;
          }
          chunks.push(res.value); len += res.value.length;
          onBytes(len, total);
          return pump();
        });
      }
      return pump();
    });
  }

  function loadIndex() {
    if (index) { return Promise.resolve(); }
    return fetch(BASE + 'assets/imgindex.json').then(function (r) { return r.json(); }).then(function (j) {
      index = j;
      return fetch(BASE + 'assets/imgvecs.bin').then(function (r) { return r.arrayBuffer(); }).then(function (buf) {
        var q = new Int8Array(buf), n = j.photos.length, f = new Float32Array(n * DIM);
        for (var i = 0; i < n; i++) {
          var s = j.photos[i].s, base = i * DIM;
          for (var d = 0; d < DIM; d++) { f[base + d] = q[base + d] * s; }
        }
        vecs = f;
      });
    });
  }

  function loadModel(root) {
    if (session) { return Promise.resolve(); }
    return import(ORT_BASE + 'ort.wasm.min.mjs').then(function (m) {
      ort = m;
      ort.env.wasm.wasmPaths = ORT_BASE;
      ort.env.wasm.numThreads = 1;  /* GitHub Pages cannot send COOP/COEP, so no threads */
      return fetchProgress(MODEL, function (got, total) {
        say(root, 'بنجهّز البحث بالصورة...', total ? ' ' + Math.min(100, Math.round(100 * got / total)) + '%' : '');
      });
    }).then(function (buf) {
      return ort.InferenceSession.create(new Uint8Array(buf), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
    }).then(function (s) { session = s; });
  }

  function preprocess(file) {
    return createImageBitmap(file).then(function (bmp) {
      var s = 256 / Math.min(bmp.width, bmp.height);
      var w = Math.max(256, Math.round(bmp.width * s)), h = Math.max(256, Math.round(bmp.height * s));
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      var ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bmp, 0, 0, w, h);
      var d = ctx.getImageData((w - 256) >> 1, (h - 256) >> 1, 256, 256).data;
      var f = new Float32Array(3 * 65536), pl = 65536;
      for (var i = 0, p = 0; p < pl; p++, i += 4) {
        f[p] = d[i] / 255; f[pl + p] = d[i + 1] / 255; f[2 * pl + p] = d[i + 2] / 255;
      }
      return new ort.Tensor('float32', f, [1, 3, 256, 256]);
    });
  }

  function embed(file) {
    return preprocess(file).then(function (t) { return session.run({ pixel_values: t }); }).then(function (out) {
      var v = out.image_embeds.data, n = 0, i;
      for (i = 0; i < v.length; i++) { n += v[i] * v[i]; }
      n = Math.sqrt(n) || 1;
      var u = new Float32Array(v.length);
      for (i = 0; i < v.length; i++) { u[i] = v[i] / n; }
      return u;
    });
  }

  function search(u) {
    var n = index.photos.length, best = {}, order = [];
    for (var i = 0; i < n; i++) {
      var base = i * DIM, dot = 0;
      for (var d = 0; d < DIM; d++) { dot += u[d] * vecs[base + d]; }
      var pid = index.photos[i].p;
      if (!(pid in best)) { best[pid] = dot; order.push(pid); }
      else if (dot > best[pid]) { best[pid] = dot; }
    }
    order.sort(function (a, b) { return best[b] - best[a]; });
    return order;
  }

  function photoSrc(photo) {
    return /^https?:\/\//i.test(photo || '') ? photo : BASE + 'assets/photos/' + photo;
  }
  function card(prod) {
    var photo = (prod.photos && prod.photos[0]) || prod.photo;
    var name = String(prod.name || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
    var href = BASE + (prod.has_page === false ? 'p.html?id=' + encodeURIComponent(prod.id) : 'p/' + prod.id + '.html');
    return '<li class="card"><a class="tile" href="' + href + '">'
      + '<span class="thumb"><img src="' + photoSrc(photo) + '" alt="' + name + '" loading="lazy" decoding="async"></span>'
      + '<span class="name">' + name + '</span><span class="price">' + (prod.priceText || (prod.price + ' جنيه')) + '</span></a></li>';
  }

  function clearResults(root) {
    var g = pick(root, '.isresults ul'); if (g) { g.innerHTML = ''; }
    var box = pick(root, '.isresults'); if (box) { box.hidden = true; }
    var pre = pick(root, '.ispreview'); if (pre) { pre.innerHTML = ''; }
    var f = pick(root, 'input[type=file]'); if (f) { f.value = ''; }
    document.body.classList.remove('isimg');
    say(root, '');
  }

  function run(root, file) {
    if (busy[root.id] ) { return Promise.resolve(); }
    busy[root.id] = true;
    var pre = pick(root, '.ispreview');
    if (pre) { pre.innerHTML = ''; var im = document.createElement('img'); im.src = URL.createObjectURL(file); pre.appendChild(im); }
    say(root, 'بنقرا الصورة...');
    return loadIndex().then(function () { return loadModel(root); }).then(function () {
      say(root, 'بندوّر على أقرب حاجة...');
      return embed(file);
    }).then(function (u) {
      var get = prodList ? Promise.resolve(prodList) : fetch(BASE + 'assets/products.json').then(function (r) { return r.json(); }).then(function (j) { prodList = j; return j; });
      return get.then(function (j) {
        var byId = {};
        j.products.forEach(function (p) { if (p.live !== false) { byId[p.id] = p; } });
        /* only products the shop is actually showing take a slot */
        var hits = search(u).filter(function (id) { return !!byId[id]; }).slice(0, TOPK);
        var grid = pick(root, '.isresults ul');
        if (grid) { grid.innerHTML = hits.map(function (id) { return byId[id] ? card(byId[id]) : ''; }).join(''); }
        var box = pick(root, '.isresults');
        if (box) { box.hidden = false; }
        document.body.classList.add('isimg');
        say(root, '');
        busy[root.id] = false;
        return hits;
      });
    }).catch(function (e) {
      busy[root.id] = false;
      say(root, 'معلش، مقدرناش نقرا الصورة دي. جرّبي صورة تانية.');
      throw e;
    });
  }

  function wire(root) {
    if (root.__iswired) { return; }
    root.__iswired = true;
    var btn = pick(root, '.isbtn'), input = pick(root, 'input[type=file]'), clr = pick(root, '.isclear');
    if (!btn || !input) { return; }
    btn.addEventListener('click', function () { input.click(); });
    input.addEventListener('change', function () { if (input.files && input.files[0]) { run(root, input.files[0]); } });
    if (clr) { clr.addEventListener('click', function () { clearResults(root); }); }
  }

  function init() {
    css();
    var roots = document.querySelectorAll('[data-isroot]');
    for (var i = 0; i < roots.length; i++) { wire(roots[i]); }
  }

  window.__IS = { init: init, run: run, clear: clearResults };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
