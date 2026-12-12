/* The product video is a slide in the same photo strip. It plays while it is
   the slide on screen and stops as soon as it is not, so the strip behaves the
   same whether the customer is looking at a photo or at the clip. */
(function () {
  var styled = false;
  function css() {
    if (styled) { return; }
    styled = true;
    var st = document.createElement('style');
    st.textContent = '.pslide.pvslide{background:#000}'
      + '.pslide video.clip{width:100%;height:100%;max-height:600px;display:block;'
      + 'object-fit:contain;background:#000}'
      + '.photowrap .pslider .pvslide{flex:0 0 100%}';
    document.head.appendChild(st);
  }

  function paintDots(slider, dots) {
    var w = slider.clientWidth || 1;
    var i = Math.round(Math.abs(slider.scrollLeft) / w);
    if (i < 0) { i = 0; }
    if (i > dots.length - 1) { i = dots.length - 1; }
    for (var k = 0; k < dots.length; k++) {
      dots[k].className = 'pdot' + (k === i ? ' is-on' : '');
    }
  }

  function init() {
    css();
    var slider = document.getElementById('pslider');
    if (!slider) { return; }
    var fig = document.querySelector('.pvslide');

    /* live.js may rebuild the strip from the catalogue: put the clip back at
       the end of it, and keep one dot per slide */
    function place() {
      if (fig && fig.parentNode !== slider) { slider.appendChild(fig); }
      var dotsBox = document.querySelector('.pdots');
      if (!dotsBox) { return; }
      var n = slider.children.length;
      if (dotsBox.children.length !== n) {
        var html = '';
        for (var i = 0; i < n; i++) {
          html += '<button class="pdot' + (i === 0 ? ' is-on' : '') + '" type="button" aria-label="'
            + (slider.children[i] === fig ? 'فيديو المنتج' : 'صورة ' + (i + 1)) + '"></button>';
        }
        dotsBox.innerHTML = html;
      }
      dotsBox.onclick = function (ev) {
        var b = ev.target.closest ? ev.target.closest('.pdot') : null;
        if (!b) { return; }
        var all = [].slice.call(dotsBox.children);
        var idx = all.indexOf(b);
        var slide = slider.children[idx];
        if (slide) { slide.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }
      };
      if (!slider._pgDots) {
        slider._pgDots = true;
        slider.addEventListener('scroll', function () {
          paintDots(slider, [].slice.call(dotsBox.children));
        }, { passive: true });
      }
    }
    place();

    var video = slider.querySelector('video.clip');
    if (!video) { return; }
    var inView = false;

    function play() { if (!inView) { return; } var p = video.play(); if (p && p.catch) { p.catch(function () {}); } }
    function stop() { try { video.pause(); } catch (e) {} }

    if (window.IntersectionObserver) {
      var io = new IntersectionObserver(function (rows) {
        for (var i = 0; i < rows.length; i++) {
          inView = rows[i].isIntersecting && rows[i].intersectionRatio >= 0.6;
        }
        if (inView && !document.hidden) { play(); } else { stop(); }
      }, { root: slider, threshold: [0, 0.6, 1] });
      io.observe(video);
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { stop(); } else { play(); }
    });

    /* a rebuilt strip drops the observer target with it */
    if (window.MutationObserver) {
      new MutationObserver(function () {
        if (fig && fig.parentNode !== slider) { slider.appendChild(fig); }
        place();
      }).observe(slider, { childList: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
