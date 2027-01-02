/* Devori language switch: Arabic (default) / English.
   Arabic stays in the HTML; English is applied on top by this file, so a
   visitor without JavaScript always sees Arabic. */
(function () {
  var KEY = 'devori_lang';
  var DATA_V = '7ab79983';
  var BASE = (function () {
    var el = document.currentScript;
    var src = el && el.src ? el.src : '';
    return src.replace(/assets\/i18n\.js.*$/, '');
  })();
  var UI = window.DVI18N_UI || {};
  var NAMES = {}, SENT = {}, DATA_READY = false;

  function stored() {
    try { return localStorage.getItem(KEY) === 'en' ? 'en' : 'ar'; } catch (e) { return 'ar'; }
  }
  function store(l) { try { localStorage.setItem(KEY, l); } catch (e) {} }

  var lang = stored();
  try {
    var q = (location.search.match(/[?&]lang=(en|ar)(?:&|$)/) || [])[1];
    if (q) { lang = q; store(q); }
  } catch (e) {}

  /* ---------- header switch ---------- */
  function switchButton() {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'langsw';
    b.setAttribute('data-langsw', '');
    b.textContent = lang === 'en' ? 'AR' : 'EN';
    b.setAttribute('aria-label', lang === 'en' ? 'العربية' : 'English');
    b.addEventListener('click', function () { store(lang === 'en' ? 'ar' : 'en'); location.reload(); });
    return b;
  }
  function placeSwitch() {
    var h = document.querySelector('header.stick') || document.querySelector('header');
    if (!h || h.querySelector('[data-langsw]')) return;
    var cart = h.querySelector('.cartlink');
    var b = switchButton();
    if (cart) h.insertBefore(b, cart); else h.appendChild(b);
  }

  if (lang !== 'en') {
    document.addEventListener('DOMContentLoaded', placeSwitch);
    window.DVI18N = { lang: 'ar', t: function (s) { return s; } };
    return;
  }

  /* ---------- English mode ---------- */
  document.documentElement.lang = 'en';
  document.documentElement.dir = 'ltr';
  document.documentElement.setAttribute('data-lang', 'en');

  var AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  function digits(s) {
    return s.replace(/[٠-٩]/g, function (c) { return String(AR_DIGITS.indexOf(c)); })
            .replace(/٪/g, '%');
  }
  var MONTHS = { 'يناير': 'January', 'فبراير': 'February', 'مارس': 'March', 'أبريل': 'April', 'مايو': 'May', 'يونيو': 'June', 'يوليو': 'July', 'أغسطس': 'August', 'سبتمبر': 'September', 'أكتوبر': 'October', 'نوفمبر': 'November', 'ديسمبر': 'December' };
  var GOVS = {
    'القاهرة': 'Cairo', 'الجيزة': 'Giza', 'الإسكندرية': 'Alexandria', 'القليوبية': 'Qalyubia',
    'الدقهلية': 'Dakahlia', 'الشرقية': 'Sharqia', 'الغربية': 'Gharbia', 'المنوفية': 'Monufia',
    'البحيرة': 'Beheira', 'كفر الشيخ': 'Kafr El Sheikh', 'دمياط': 'Damietta', 'بورسعيد': 'Port Said',
    'الإسماعيلية': 'Ismailia', 'السويس': 'Suez', 'الفيوم': 'Fayoum', 'بني سويف': 'Beni Suef',
    'المنيا': 'Minya', 'أسيوط': 'Asyut', 'سوهاج': 'Sohag', 'قنا': 'Qena', 'الأقصر': 'Luxor',
    'أسوان': 'Aswan', 'شمال سيناء': 'North Sinai', 'جنوب سيناء': 'South Sinai',
    'البحر الأحمر': 'Red Sea', 'الوادي الجديد': 'New Valley', 'مطروح': 'Matrouh'
  };
  var GOV_ALIAS = { 'البحرالأحمر': 'البحر الأحمر', 'الواديالجديد': 'الوادي الجديد', 'شمالسيناء': 'شمال سيناء', 'جنوبسيناء': 'جنوب سيناء', 'كفرالشيخ': 'كفر الشيخ', 'بني سويف': 'بني سويف', 'بنيسويف': 'بني سويف' };

  function money(s) {
    return s.replace(/([٠-٩0-9][٠-٩0-9,\.]*)\s*جنيه/g, function (_, n) {
      var v = digits(n).replace(/,/g, '');
      var num = Number(v);
      var txt = isNaN(num) ? v : num.toLocaleString('en-US');
      return txt + ' EGP';
    });
  }
  function govText(s) {
    return s.replace(/[\u0621-\u064A ]+/g, function (w) { return w; });
  }

  var RULES = [
    [/^خصم\s*([٠-٩0-9]+)\s*٪$/, function (m) { return digits(m[1]) + '% off'; }],
    [/^([٠-٩0-9]+)\s*منتج$/, function (m) { return digits(m[1]) + ' products'; }],
    [/^باقي\s*(?:لك\s*)?(.+?)\s*وتوصلك\s*مجان\S*$/, function (m) { return money(m[1]) + ' more for free delivery'; }],
    [/^للشحن المجاني$/, function () { return 'for free delivery'; }],
    [/^الشحن لمحافظة\s*(.+?):\s*(.+)$/, function (m) { return 'Shipping to ' + gov(m[1]) + ': ' + money(m[2]); }],
    [/^اطلب دلوقتي واستلم قبل\s*(.+)$/, function (m) { return 'Order now, receive before ' + date(m[1]); }],
    [/^الشحن من\s*(.+?)\s*حسب المحافظة$/, function (m) { return 'Shipping from ' + money(m[1]) + ' by governorate'; }],
    [/^الشحن من\s*(.+?)\s*حسب المحافظة، ومجاني فوق\s*(.+)$/, function (m) { return 'Shipping from ' + money(m[1]) + ' by governorate, free over ' + money(m[2]); }],
    [/^من\s*(.+?)\s*لـ\s*(.+?)\s*أيام عمل$/, function (m) { return digits(m[1]) + ' to ' + digits(m[2]) + ' working days'; }],
    [/^من\s*(.+?)\s*لـ\s*(.+)$/, function (m) { return digits(m[1]) + ' to ' + digits(m[2]); }],
    [/^هدية\s*(.+?)\s*على أول أوردر$/, function (m) { return money(m[1]) + ' gift on your first order'; }],
    [/^هدية\s*(.+?)\s*على أول أوردر بكود\s*(\S+)$/, function (m) { return money(m[1]) + ' gift on your first order with code ' + m[2]; }],
    [/^هدية\s*(.+?)\s*على أول أوردر: -(.+)$/, function (m) { return money(m[1]) + ' gift on your first order: -' + money(m[2]); }],
    [/^هدية\s*(.+?)\s*على أول أوردر متطبقة على الرقم$/, function (m) { return money(m[1]) + ' first-order gift applied to this number'; }],
    [/^شحن مجاني للطلبات من\s*(.+)$/, function (m) { return 'Free shipping on orders from ' + money(m[1]); }],
    [/^الشحن مجاني لأن طلبك فوق\s*([^،]+?)$/, function (m) { return 'Free shipping because your order is over ' + money(m[1]); }],
    [/^ومن\s*(.+?)\s*الشحن علينا\.?$/, function (m) { return 'Free shipping from ' + money(m[1]) + '.'; }],
    [/^لو ده أول أوردر ليكي، اكتب كود\s*(\S+)$/, function (m) { return 'If this is your first order, enter code ' + m[1]; }],
    [/^مثال:\s*(.*)$/, function (m) { return 'Example: ' + m[1]; }],
    [/^رقم الأوردر:\s*(.*)$/, function (m) { return 'Order number: ' + digits(m[1]); }],
    [/^رقم موبايل تاني$/, function () { return 'Second mobile number'; }],
    [/^([٠-٩0-9]+)\s*قطع(ة|ه)?$/, function (m) { return digits(m[1]) + ' pieces'; }],
    [/^([٠-٩0-9][٠-٩0-9,\.]*)\s*جنيه\s*للقطعة$/, function (m) { return money(m[1] + ' جنيه') + ' each'; }],
    [/^من\s*([٠-٩0-9][٠-٩0-9,\.]*)\s*جنيه$/, function (m) { return 'From ' + money(m[1] + ' جنيه'); }],
    [/^([٠-٩0-9][٠-٩0-9,\.]*)\s*جنيه$/, function (m) { return money(m[0]); }],
    [/^هدية\s*([٠-٩0-9]+)\s*جنيه$/, function (m) { return digits(m[1]) + ' EGP gift'; }],
    [/^الشحن لمحافظة\s*(.+)$/, function (m) { return 'Shipping to ' + gov(m[1]); }],
    [/^التوصيل\s*([٠-٩0-9]+)\s*[–\-]\s*([٠-٩0-9]+)\s*أيام عمل\.?$/, function (m) { return 'Delivery in ' + digits(m[1]) + '–' + digits(m[2]) + ' working days.'; }],
    [/^([٠-٩0-9]+)\s*[–\-]\s*([٠-٩0-9]+)\s*أيام عمل$/, function (m) { return digits(m[1]) + '–' + digits(m[2]) + ' working days'; }],
    [/^شاهد المزيد\s*\(\s*([٠-٩0-9]+)\s*\)$/, function (m) { return 'See more (' + digits(m[1]) + ')'; }],
    [/^شاهد المزيد$/, function () { return 'See more'; }],
    [/^شاهد أقل$/, function () { return 'See less'; }]
  ];

  function gov(s) {
    s = s.trim();
    var k = GOV_ALIAS[s] || s;
    return GOVS[k] || s;
  }
  function date(s) {
    s = digits(s.trim());
    var parts = s.split(/\s+/);
    if (parts.length === 2 && MONTHS[parts[1]]) return parts[0] + ' ' + MONTHS[parts[1]];
    return s;
  }

  /* the dictionary keys are the Arabic page text as it was written, and many carry
   Arabic-Indic digits while the pages now print Latin ones. Try the key as-is,
   then again with its digits in the other script, so an English reader gets
   English instead of falling through to Arabic. */
  function arDigits(s) {
    var D = '\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669';
    return s.replace(/[0-9]/g, function (c) { return D.charAt(+c); }).replace(/%/g, '\u066a');
  }
  function latDigits(s) {
    return s.replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); }).replace(/\u066a/g, '%');
  }
  function lookup(s) {
    if (UI[s] != null) return UI[s];
    if (NAMES[s] != null) return NAMES[s];
    if (SENT[s] != null) return SENT[s];
    var t2 = s.replace(/\.{2,}$/, '.');
    if (t2 !== s) {
      if (UI[t2] != null) return UI[t2];
      if (NAMES[t2] != null) return NAMES[t2];
      if (SENT[t2] != null) return SENT[t2];
    }
    return null;
  }
  function dict(s) {
    var r = lookup(s);
    if (r != null) { return r; }
    var alt = arDigits(s);
    if (alt !== s) { r = lookup(alt); if (r != null) { return r; } }
    var alt2 = latDigits(s);
    if (alt2 !== s) { r = lookup(alt2); if (r != null) { return r; } }
    return null;
  }
  function hasAr(s) { return /[\u0621-\u064A]/.test(s); }

  function t(raw, depth) {
    depth = depth || 0;
    if (depth > 4) return null;
    var s = raw.trim();
    if (!s) return null;
    /* nothing Arabic left in it: leave it alone. Without this a string that is
       only separators or only sentences comes back unchanged from the split
       paths below, gets written back, and rewrites itself forever. */
    if (!/[\u0621-\u064A\u0660-\u0669]/.test(s)) return null;
    var hit = dict(s);
    if (hit != null) return digits(money(hit));
    for (var i = 0; i < RULES.length; i++) {
      var m = s.match(RULES[i][0]);
      if (m) return digits(RULES[i][1](m));
    }
    /* composed strings: split on separators, translate each piece */
    var sep = /\s+·\s+|\s+—\s+|\s+–\s+/;
    if (sep.test(s)) {
      var pieces = s.split(sep), out = [], ok = false;
      if (pieces.length > 1) {
        for (var j = 0; j < pieces.length; j++) {
          var p = pieces[j].trim(), q = p ? t(p, depth + 1) : '';
          if (q == null && p && !hasAr(p)) q = p;
          if (q == null) { if (p) { ok = false; break; } q = ''; }
          if (p) ok = true;
          out.push(q);
        }
        if (ok) return out.join(' · ');
      }
    }
    /* several sentences in one node: try each sentence whole first, so a
       sentence that is in the dictionary as written wins over its comma
       pieces. The comma-aware pass below stays as the fallback. */
    if (/[.؟!]/.test(s)) {
      var whole = s.split(/(?<=[.؟!])\s+/), wout = [], wok = false;
      if (whole.length > 1) {
        for (var w = 0; w < whole.length; w++) {
          var sent = whole[w].trim();
          if (!sent) continue;
          if (!hasAr(sent)) { wout.push(sent); wok = true; continue; }
          var we = t(sent, depth + 1);
          if (we == null) { wok = false; break; }
          wok = true; wout.push(we);
        }
        if (wok && wout.length) return wout.join(' ');
      }
    }
    /* several sentences in one node */
    if (/[.؟!]/.test(s)) {
      var ss = s.split(/(?<=[.؟!])\s+|(?<=،)\s*/), outs = [], good = false;
      if (ss.length > 1) {
        for (var k = 0; k < ss.length; k++) {
          var one = ss[k].trim(), trail = '';
          if (!one) continue;
          /* a split on the Arabic comma leaves the comma on the end of the piece */
          if (/،$/.test(one)) { trail = ','; one = one.replace(/،$/, '').trim(); }
          if (!one) continue;
          if (!hasAr(one)) { outs.push(one + trail); good = true; continue; }
          var e = t(one, depth + 1);
          if (e == null) { good = false; break; }
          good = true; outs.push(e + trail);
        }
        if (good && outs.length) return outs.join(' ');
      }
    }
    return null;
  }

  var ATTRS = ['placeholder', 'aria-label', 'title', 'alt', 'content'];

  function doText(node) {
    if (node.__dv) return;
    var cur = node.nodeValue, out = t(cur);
    if (out == null) return;
    node.__dv = 1;
    var next = cur.replace(cur.trim(), out);
    if (next !== cur) node.nodeValue = next;
  }
  function doAttrs(el) {
    for (var i = 0; i < ATTRS.length; i++) {
      var a = ATTRS[i];
      if (!el.hasAttribute || !el.hasAttribute(a)) continue;
      var v = el.getAttribute(a);
      if (!v || !/[\u0621-\u064A]/.test(v)) continue;
      var key = a + '::' + v;
      if (el.__dvA === key) continue;
      var out = t(v);
      if (out == null) continue;
      el.setAttribute(a, out);
      el.__dvA = a + '::' + out;
    }
  }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { doText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9) return;
    if (root.nodeType === 1) {
      if (root.tagName === 'SCRIPT' || root.tagName === 'STYLE' || root.tagName === 'TITLE') return;
      doAttrs(root);
    }
    var kids = root.childNodes || [];
    for (var i = 0; i < kids.length; i++) walk(kids[i]);
  }

  function head() {
    if (document.title) {
      var tt = t(document.title.replace(/\s*—\s*ديفوري\s*$/, ''));
      if (tt != null) document.title = tt + ' — Devori';
    }
  }

  function boot() {
    placeSwitch();
    head();
    walk(document.documentElement);
    var mo = new MutationObserver(function (recs) {
      for (var i = 0; i < recs.length; i++) {
        var r = recs[i];
        if (r.type === 'characterData') {
          if (/[\u0621-\u064A]/.test(r.target.nodeValue || '')) { r.target.__dv = 0; doText(r.target); }
        }
        else if (r.type === 'attributes') { if (r.target.nodeType === 1) doAttrs(r.target); }
        else { for (var j = 0; j < r.addedNodes.length; j++) walk(r.addedNodes[j]); }
      }
    });
    mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }

  function loadData(cb) {
    if (DATA_READY) return cb();
    var s = document.createElement('script');
    s.src = BASE + 'assets/i18n-data.js?v=' + DATA_V;
    s.onload = function () {
      NAMES = window.DVI18N_NAMES || {};
      SENT = window.DVI18N_SENT || {};
      DATA_READY = true; cb();
    };
    s.onerror = function () { DATA_READY = true; cb(); };
    document.head.appendChild(s);
  }

  window.DVI18N = { lang: 'en', t: t };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { loadData(boot); });
  } else {
    loadData(boot);
  }
})();
