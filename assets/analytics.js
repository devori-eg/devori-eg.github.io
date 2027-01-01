/* Traffic counter: first-party, no cookie, no third party, no identifier.
   One row per page load plus a heartbeat for time on the page. The anon key can
   only insert; nothing in the browser can read the table back. */
(function () {
  try {
    var API = 'https://fhxkxqmuhucsmydbicsn.supabase.co';
    var KEY = 'sb_publishable_U168ErbWs0fp0SvNoAPR3A_6TCQqtOL';
    var ENDPOINT = API + '/rest/v1/traffic_events';
    var MARK = 'dv_internal';

    /* one visit with ?dv_internal=1 turns counting off for that browser for good,
       so our own checks never land in the numbers */
    try {
      if (/[?&]dv_internal=1(&|$)/.test(location.search)) {
        try { localStorage.setItem(MARK, '1'); } catch (e) {}
        try { sessionStorage.setItem(MARK, '1'); } catch (e) {}
      }
    } catch (e) {}
    var off = false;
    try { off = localStorage.getItem(MARK) === '1' || sessionStorage.getItem(MARK) === '1'; } catch (e) { off = false; }
    if (off) { return; }

    /* the shop's own panel is not a customer page: never counted, at any stage */
    if (/admin|devori-preview/i.test(location.pathname || '')) { return; }

    /* an automated browser is not a visitor */
    if (navigator.webdriver) { return; }
    var UA = navigator.userAgent || '';
    if (/bot|crawl|spider|slurp|bingpreview|headless|lighthouse|pingdom|uptime|monitor|preview|facebookexternalhit|whatsapp/i.test(UA)) { return; }

    function sid() {
      var v = '';
      try { v = sessionStorage.getItem('dv_sid') || ''; } catch (e) {}
      if (!v) {
        v = (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
          : 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
        try { sessionStorage.setItem('dv_sid', v); } catch (e) {}
      }
      return v;
    }
    var SID = sid();

    /* the referring host only: no path, no query, and nothing from our own pages */
    function refHost() {
      var r = document.referrer || '';
      if (!r) { return ''; }
      try {
        var h = new URL(r).hostname.replace(/^www\./, '');
        return h === location.hostname.replace(/^www\./, '') ? '' : h.slice(0, 60);
      } catch (e) { return ''; }
    }
    /* a rough width bucket, not a fingerprint */
    function bucket() {
      var w = window.innerWidth || 0;
      return w < 420 ? 's' : (w < 768 ? 'm' : (w < 1200 ? 'l' : 'xl'));
    }
    function send(ev, dwell) {
      if (/admin|devori-preview/i.test(location.pathname || '')) { return null; }
      var body = JSON.stringify([{
        path: (location.pathname || '/').slice(0, 180),
        sid: SID,
        ref_host: refHost(),
        vw: bucket(),
        ev: ev,
        dwell: dwell == null ? null : dwell
      }]);
      try {
        return fetch(ENDPOINT, {
          method: 'POST',
          keepalive: true,
          headers: {
            'apikey': KEY,
            'Authorization': 'Bearer ' + KEY,
            'Content-Type': 'application/json',
            'Prefer': 'return=minimal'
          },
          body: body
        }).catch(function () {});
      } catch (e) { return null; }
    }

    var t0 = Date.now();      /* start of the current visible stretch */
    var acc = 0;              /* seconds already counted while the tab was in front */
    var lastBeat = 0;
    var gone = false;
    var hidden = false;
    var CAP = 1800;           /* 30 minutes: a tab left open does not become time on the page */

    /* seconds this page has been in front, capped */
    function onPage() {
      var s = acc + (hidden ? 0 : (Date.now() - t0) / 1000);
      return Math.min(CAP, Math.max(1, Math.round(s)));
    }
    /* stop the clock when the tab goes behind, so background hours are never counted */
    function freeze() {
      if (hidden) { return; }
      acc += (Date.now() - t0) / 1000;
      hidden = true;
    }
    function resume() {
      if (!hidden) { return; }
      hidden = false;
      t0 = Date.now();
    }
    function beat() {
      var d = onPage();
      if (d - lastBeat < 3) { return; }
      lastBeat = d;
      send('beat', d);
    }
    function leaving() {
      beat();
      if (gone) { return; }
      gone = true;
      freeze();
    }
    function start() {
      send('view', null);
      setTimeout(function () { if (!gone) { beat(); } }, 30000);
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) { leaving(); } else { gone = false; resume(); }
      });
      window.addEventListener('pagehide', leaving);
      window.addEventListener('beforeunload', leaving);
    }
    /* never in the way of the first paint: the counter waits for the page */
    if (document.readyState === 'complete') { setTimeout(start, 0); }
    else { window.addEventListener('load', function () { setTimeout(start, 0); }); }
  } catch (e) {}
})();
