/* Devori gift: fixed amount off, and the server decides whether this phone
   already took it. The applied code lives in memory for this page only: nothing
   is written to storage, so a gift can never be pre-applied for someone who has
   not typed the code in this checkout. */
(function () {
  var P = window.DEVORI_PROMO || {};
  var CODE = P.code || '', AMT = P.amt || 0;
  var STATE = null;   /* set only by apply(), cleared on reload or on clear() */

  /* 012… , +2012… , 2012… and 002012… all end up the same */
  function normPhone(v) {
    var d = (v || '').toString().replace(/[^\d+]/g, '').replace(/^\+/, '');
    if (d.indexOf('00') === 0) { d = d.slice(2); }
    if (d.indexOf('20') === 0) { d = d.slice(2); }
    return d.replace(/^0+/, '');
  }

  /* the only source of truth: has this phone already used the gift? */
  function remoteUsed(phone) {
    var api = P.api, key = P.key;
    if (!api || !phone) { return Promise.resolve(false); }
    return fetch(api + '/rest/v1/rpc/is_code_used', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': key },
      body: JSON.stringify({ p_phone: phone })
    })
      .then(function (r) { if (!r.ok) { throw new Error('rpc ' + r.status); } return r.json(); })
      .then(function (j) { return j === true || j === 'true'; })
      .catch(function () { return false; });   /* the order call re-checks anyway */
  }

  function state() { return (STATE && STATE.code) ? STATE : null; }
  function setState(s) { STATE = (s && s.code) ? s : null; }
  window.DVPromo = {
    code: CODE,
    amount: AMT,
    normalize: normPhone,
    on: function () { return !!state(); },
    phone: function () { var s = state(); return s ? (s.phone || '') : ''; },
    shown: function () { var s = state(); return s ? (s.shown || s.phone || '') : ''; },
    used: function (phone) { return remoteUsed(phone); },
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
