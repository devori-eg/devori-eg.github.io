/* Devori language switch: Arabic (default) / English.
   Arabic stays in the HTML; English is applied on top by this file, so a
   visitor without JavaScript always sees Arabic. */
(function () {
  var KEY = 'devori_lang';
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
    [/^باقي\s*(.+?)\s*وتوصلك مجاناً$/, function (m) { return money(m[1]) + ' more for free delivery'; }],
    [/^للشحن المجاني$/, function () { return 'for free delivery'; }],
    [/^الشحن لمحافظة\s*(.+?):\s*(.+)$/, function (m) { return 'Shipping to ' + gov(m[1]) + ': ' + money(m[2]); }],
    [/^اطلبي دلوقتي واستلم قبل\s*(.+)$/, function (m) { return 'Order now, receive before ' + date(m[1]); }],
    [/^الشحن من\s*(.+?)\s*حسب المحافظة$/, function (m) { return 'Shipping from ' + money(m[1]) + ' by governorate'; }],
    [/^الشحن من\s*(.+?)\s*حسب المحافظة، ومجاني فوق\s*(.+)$/, function (m) { return 'Shipping from ' + money(m[1]) + ' by governorate, free over ' + money(m[2]); }],
    [/^من\s*(.+?)\s*لـ\s*(.+?)\s*أيام عمل$/, function (m) { return digits(m[1]) + ' to ' + digits(m[2]) + ' working days'; }],
    [/^من\s*(.+?)\s*لـ\s*(.+)$/, function (m) { return digits(m[1]) + ' to ' + digits(m[2]); }],
    [/^هدية\s*(.+?)\s*على أول أوردر$/, function (m) { return money(m[1]) + ' gift on your first order'; }],
    [/^هدية\s*(.+?)\s*على أول أوردر بكود\s*(\S+)$/, function (m) { return money(m[1]) + ' gift on your first order with code ' + m[2]; }],
    [/^هدية\s*(.+?)\s*على أول أوردر: -(.+)$/, function (m) { return money(m[1]) + ' gift on your first order: -' + money(m[2]); }],
    [/^هدية\s*(.+?)\s*على أول أوردر متطبقة على الرقم$/, function (m) { return money(m[1]) + ' first-order gift applied to this number'; }],
    [/^شحن مجاني للطلبات من\s*(.+)$/, function (m) { return 'Free shipping on orders from ' + money(m[1]); }],
    [/^الشحن مجاني لأن طلبك فوق\s*(.+?)$/, function (m) { return 'Free shipping because your order is over ' + money(m[1]); }],
    [/^ومن\s*(.+?)\s*الشحن علينا\.?$/, function (m) { return 'Free shipping from ' + money(m[1]) + '.'; }],
    [/^لو ده أول أوردر ليكي، اكتبي كود\s*(\S+)$/, function (m) { return 'If this is your first order, enter code ' + m[1]; }],
    [/^مثال:\s*(.*)$/, function (m) { return 'Example: ' + m[1]; }],
    [/^رقم الأوردر:\s*(.*)$/, function (m) { return 'Order number: ' + digits(m[1]); }],
    [/^رقم موبايل تاني$/, function () { return 'Second mobile number'; }]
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

  function dict(s) {
    if (UI[s] != null) return UI[s];
    if (NAMES[s] != null) return NAMES[s];
    if (SENT[s] != null) return SENT[s];
    return null;
  }

  function t(raw) {
    var s = raw.trim();
    if (!s) return null;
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
      for (var j = 0; j < pieces.length; j++) {
        var p = pieces[j].trim(), q = p ? t(p) : '';
        if (q == null) { if (p) { ok = false; break; } q = ''; }
        if (p) ok = true;
        out.push(q);
      }
      if (ok) return out.join(' · ');
    }
    /* several sentences in one node */
    if (/[.؟!]/.test(s)) {
      var ss = s.split(/(?<=[.؟!])\s+/), outs = [], good = false;
      for (var k = 0; k < ss.length; k++) {
        var one = ss[k].trim();
        if (!one) continue;
        var e = t(one);
        if (e == null) { good = false; break; }
        good = true; outs.push(e);
      }
      if (good) return outs.join(' ');
    }
    /* numbers only text keeps working */
    return null;
  }

  var ATTRS = ['placeholder', 'aria-label', 'title', 'alt', 'content'];

  function doText(node) {
    if (node.__dv) return;
    var out = t(node.nodeValue);
    if (out == null) return;
    node.__dv = 1;
    node.nodeValue = node.nodeValue.replace(node.nodeValue.trim(), out);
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
      if (root.tagName === 'SCRIPT' || root.tagName === 'STYLE') return;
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
    walk(document.body);
    var mo = new MutationObserver(function (recs) {
      for (var i = 0; i < recs.length; i++) {
        var r = recs[i];
        if (r.type === 'characterData') { r.target.__dv = 0; doText(r.target); }
        else if (r.type === 'attributes') { if (r.target.nodeType === 1) doAttrs(r.target); }
        else { for (var j = 0; j < r.addedNodes.length; j++) walk(r.addedNodes[j]); }
      }
    });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }

  function loadData(cb) {
    if (DATA_READY) return cb();
    var s = document.createElement('script');
    s.src = (window.DVI_BASE || '') + 'assets/i18n-data.js';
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
