(function () {
  'use strict';
  var active, trigger;
  function control(tag, label, cls) {
    var el = document.createElement(tag);
    el.textContent = label;
    if (cls) el.className = cls;
    if (tag === 'button') el.type = 'button';
    return el;
  }
  function openShare(button) {
    if (active) return;
    var url = new URL(location.href);
    url.hash = '';
    if (/\/p\.html$/.test(url.pathname)) {
      var id = url.searchParams.get('id');
      url.search = '';
      if (id) url.searchParams.set('id', id);
    } else url.search = '';
    var h1 = document.querySelector('main h1');
    var title = h1 ? h1.textContent.trim() : document.title;
    var payload = {title:title, url:url.href};
    var text = 'شوف ' + title + ' على ديفوري';
    var copy = control('button', 'نسخ الرابط', 'share-primary');
    var dialog = document.createElement('dialog');
    dialog.className = 'product-share-dialog';
    dialog.setAttribute('aria-labelledby', 'product-share-title');
    dialog.dir = 'rtl';
    var top = document.createElement('div');
    top.className = 'share-head';
    var heading = control('h2', 'مشاركة المنتج');
    heading.id = 'product-share-title';
    var close = control('button', '×', 'share-close');
    close.setAttribute('aria-label', 'اقفل المشاركة');
    top.append(heading, close);
    var description = control('p', 'اختار هتبعت الرابط فين.', 'share-hint');
    var options = document.createElement('div');
    options.className = 'share-options';
    var feedback = control('p', '', 'share-feedback');
    feedback.setAttribute('role', 'status');
    feedback.hidden = true;
    var input = document.createElement('input');
    input.type = 'url'; input.readOnly = true; input.hidden = true; input.dir = 'ltr';
    input.value = url.href; input.setAttribute('aria-label', 'رابط المنتج');
    var next = control('a', '', 'share-next');
    next.target = '_blank'; next.rel = 'noopener noreferrer'; next.hidden = true;
    function status(message) { feedback.textContent = message; feedback.hidden = false; }
    async function copyUrl() {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(url.href);
          input.hidden = true;
          return true;
        }
      } catch (_) {}
      input.hidden = false;
      input.focus(); input.select();
      try { if (document.execCommand('copy')) { input.hidden = true; return true; } } catch (_) {}
      return false;
    }
    function link(label, href, blank) {
      var a = control('a', label);
      a.href = href;
      if (blank) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
      options.append(a);
    }
    function app(label, href) {
      var b = control('button', label);
      b.addEventListener('click', async function () {
        var copied = await copyUrl();
        next.textContent = 'افتح ' + label;
        next.href = href; next.hidden = false;
        status(copied ? 'الرابط اتنسخ. افتح التطبيق والصقه في المحادثة.' : 'انسخ الرابط من الخانة وافتح التطبيق عشان تلصقه.');
      });
      options.append(b);
    }
    var native = typeof navigator.share === 'function';
    try { native = native && (!navigator.canShare || navigator.canShare(payload)); } catch (_) { native = false; }
    if (native) {
      var more = control('button', 'مشاركة بتطبيقات الجهاز', 'share-native');
      more.addEventListener('click', async function () {
        try { await navigator.share(payload); dialog.close(); }
        catch (err) { if (err.name !== 'AbortError') status('اختار تطبيق من القائمة أو انسخ الرابط.'); }
      });
      options.append(more);
    }
    var encode = encodeURIComponent;
    link('واتساب', 'https://wa.me/?text=' + encode(text + ': ' + url.href), true);
    link('تيليجرام', 'https://t.me/share/url?url=' + encode(url.href) + '&text=' + encode(text), true);
    app('ماسنجر', 'https://www.messenger.com/');
    app('إنستجرام', 'https://www.instagram.com/direct/inbox/');
    link('البريد الإلكتروني', 'mailto:?subject=' + encode(title) + '&body=' + encode(url.href), false);
    copy.addEventListener('click', async function () {
      next.hidden = true;
      status(await copyUrl() ? 'اتنسخ رابط المنتج.' : 'انسخ الرابط من الخانة.');
    });
    options.append(copy);
    dialog.append(top, description, options, feedback, input, next);
    close.addEventListener('click', function () { dialog.close(); });
    dialog.addEventListener('click', function (event) {
      if (event.target !== dialog) return;
      var r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
    });
    dialog.addEventListener('close', function () {
      active = null;
      dialog.remove();
      if (trigger && trigger.isConnected) trigger.focus();
    });
    active = dialog; trigger = button;
    document.body.append(dialog);
    dialog.showModal();
  }
  document.addEventListener('click', function (event) {
    var button = event.target.closest && event.target.closest('button[data-product-share]');
    if (button) openShare(button);
  });
}());
