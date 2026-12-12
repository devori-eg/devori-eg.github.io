/* Devori gift: fixed amount off, and the server decides whether this phone
   already took it. The applied code lives in memory for this page only: nothing
   is written to storage, so a gift can never be pre-applied for someone who has
   not typed the code in this checkout. */
(function () {
  var P = window.DEVORI_PROMO || {};
  var CODE = P.code || '', AMT = P.amt || 0;
  var STATE = null;   /* set only by apply(), cleared on reload or on clear() */
  var AR = '٠١٢٣٤٥٦٧٨٩', FA = '۰۱۲۳۴۵۶۷۸۹';

  /* ٠١٠… typed on an Arabic keyboard is still a number: read it as one */
  function digits(v) {
    return (v == null ? '' : v.toString()).replace(/[٠-٩۰-۹]/g, function (c) {
      var i = AR.indexOf(c); if (i < 0) { i = FA.indexOf(c); }
      return i < 0 ? c : String(i);
    });
  }

  /* 012… , +2012… , 2012… and 002012… all end up the same */
  function normPhone(v) {
    var d = digits(v).replace(/[^\d+]/g, '').replace(/^\+/, '');
    if (d.indexOf('00') === 0) { d = d.slice(2); }
    if (d.indexOf('20') === 0) { d = d.slice(2); }
    return d.replace(/^0+/, '');
  }

  /* the only source of truth: has this phone already used the gift?
     Answers only when the server answers with a real yes or no. Anything else,
     including a slow or failed call, rejects: the page must never claim a gift
     it could not check, and never take one away on a guess. */
  function ask(phone) {
    var api = P.api, key = P.key;
    if (!api || !phone) { return Promise.reject(new Error('no config')); }
    var opts = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': key },
      body: JSON.stringify({ p_phone: phone })
    };
    var ctl = null, timer = null;
    try {
      if (window.AbortController) {
        ctl = new AbortController();
        opts.signal = ctl.signal;
        timer = setTimeout(function () { try { ctl.abort(); } catch (e) {} }, 9000);
      }
    } catch (e) {}
    function stop() { if (timer) { clearTimeout(timer); timer = null; } }
    return fetch(api + '/rest/v1/rpc/is_code_used', opts).then(function (r) {
      if (!r.ok) { throw new Error('rpc ' + r.status); }
      return r.json();
    }).then(function (j) {
      stop();
      if (j === true || j === 'true') { return true; }
      if (j === false || j === 'false') { return false; }
      throw new Error('unexpected answer');
    }, function (e) {
      stop();
      throw e;
    });
  }

  function state() { return (STATE && STATE.code) ? STATE : null; }
  function setState(s) { STATE = (s && s.code) ? s : null; }
  window.DVPromo = {
    code: CODE,
    amount: AMT,
    digits: digits,
    normalize: normPhone,
    on: function () { return !!state(); },
    phone: function () { var s = state(); return s ? (s.phone || '') : ''; },
    shown: function () { var s = state(); return s ? (s.shown || s.phone || '') : ''; },
    /* a failed call rejects instead of quietly answering "not used" */
    check: ask,
    /* kept for older pages: a failed call answers "not used" there because the
       order call re-checks; new code uses check() */
    used: function (phone) { return ask(phone).catch(function () { return false; }); },
    off: function (sub) { return state() ? Math.min(AMT, sub || 0) : 0; },
    apply: function (phone, shown) {
      setState({ code: CODE, phone: phone, shown: shown || phone });
      try { document.dispatchEvent(new CustomEvent('devori:promo')); } catch (e) {}
    },
    clear: function () {
      setState({});
      try { document.dispatchEvent(new CustomEvent('devori:promo')); } catch (e) {}
    }
  };
})();
