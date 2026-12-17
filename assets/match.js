/* Arabic-tolerant matcher shared by the grid filter and the search overlay.
   Normalises the common Arabic spelling variants, then ranks each word:
   0 exact, 1 prefix/substring, 2 close (edit distance), 3 no match. */
(function () {
  function norm(v) {
    return (v || '').toString().toLowerCase()
      .replace(/[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/g, '')
      .replace(/[\u0623\u0625\u0622\u0671\u0672\u0673\u06C0-\u06C3]/g, '\u0627')
      .replace(/\u0624/g, '\u0648')
      .replace(/\u0626/g, '\u064A')
      .replace(/\u0649/g, '\u064A')
      .replace(/\u0629/g, '\u0647')
      .replace(/\u0621/g, '')
      .replace(/[^\w\u0600-\u06FF]+/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^\s+|\s+$/g, '');
  }

  function stem(w) {
    w = (w || '').replace(/^ال/, '');
    w = w.replace(/(ها|هم|هما|كم|نا|ات|ين|ون|ية|يه|ه)$/, '');
    return w;
  }

  /* bounded Levenshtein: gives up once the distance passes max */
  function lev(a, b, max) {
    var i, j, la = a.length, lb = b.length;
    if (Math.abs(la - lb) > max) { return max + 1; }
    var prev = new Array(lb + 1), cur = new Array(lb + 1);
    for (j = 0; j <= lb; j++) { prev[j] = j; }
    for (i = 1; i <= la; i++) {
      cur[0] = i;
      var best = cur[0];
      for (j = 1; j <= lb; j++) {
        var cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
        if (cur[j] < best) { best = cur[j]; }
      }
      if (best > max) { return max + 1; }
      var t = prev; prev = cur; cur = t;
    }
    return prev[lb];
  }

  /* a distance-2 match only counts for typos and letter variants:
     same first and last letter, and neither word shorter than 4 */
  function bigrams(v) {
    var out = [];
    for (var i = 0; i < v.length - 1; i++) { out.push(v.substr(i, 2)); }
    return out;
  }

  function closeOk(q, w) {
    var sq = stem(q), sw = stem(w);
    if (sq.length < 3 || sw.length < 3) { return false; }
    if (sq.length !== sw.length) { return false; }
    if (sq.charAt(0) !== sw.charAt(0)) { return false; }
    if (lev(sq, sw, 2) > 2) { return false; }
    var a = bigrams(sq), b = bigrams(sw), i;
    for (i = 0; i < a.length; i++) {
      /* a doubled letter on its own is not evidence of the same word */
      if (a[i].charAt(0) === a[i].charAt(1)) { continue; }
      if (b.indexOf(a[i]) !== -1) { return true; }
    }
    return false;
  }

  function wordRank(q, w) {
    if (!q || !w) { return 3; }
    if (w === q) { return 0; }
    if (w.indexOf(q) === 0) { return 1; }
    if (q.length >= 3 && w.indexOf(q) !== -1) { return 1; }
    if (lev(q, w, 1) <= 1) { return 2; }
    return closeOk(q, w) ? 2 : 3;
  }

  /* rank of one query term against a normalised haystack */
  function rank(term, hay) {
    var words = hay.split(' '), i, r, best = 3;
    for (i = 0; i < words.length; i++) {
      r = wordRank(term, words[i]);
      if (r < best) { best = r; }
      if (best === 0) { return 0; }
    }
    var st = stem(term);
    if (st && st !== term) {
      for (i = 0; i < words.length; i++) {
        r = wordRank(st, stem(words[i]));
        if (r < best) { best = r; }
        if (best === 0) { return 0; }
      }
    }
    return best;
  }

  /* 0-1: show with the exact results, 2: show under the "close to what you typed" heading, 3: no match */
  function score(query, hay) {
    var terms = norm(query).split(' ').filter(Boolean);
    if (!terms.length) { return 0; }
    var worst = 0;
    for (var i = 0; i < terms.length; i++) {
      var r = rank(terms[i], hay);
      if (r === 3) { return 3; }
      if (r > worst) { worst = r; }
    }
    return worst;
  }

  function scoreProduct(query, product, normalizedName) {
    var s = score(query, normalizedName == null ? norm(product.name) : normalizedName);
    var desc = product.desc || product.description;
    if (s === 3 && desc) { var d = score(query, norm(desc)); if (d !== 3) { s = Math.max(d, 1); } }
    return s;
  }
  /* same scoring, but says where the hit came from: a name match outranks a
     hit buried in a description, which is what keeps a folding desk out of the
     first results for «علب تخزين» */
  function scoreProductParts(query, product, normalizedName) {
    var s = score(query, normalizedName == null ? norm(product.name) : normalizedName);
    if (s !== 3) { return { rank: s, where: 'name' }; }
    var desc = product.desc || product.description;
    if (desc) {
      var d = score(query, norm(desc));
      if (d !== 3) { return { rank: Math.max(d, 1), where: 'desc' }; }
    }
    return { rank: 3, where: 'none' };
  }
  /* where a word hits matters more than how close it is: a name hit beats a
     category hit, and a category hit beats a word buried in the description.
     Every word has to land somewhere, but two words may land in two different
     fields, which is how «علب تخزين» finds the storage boxes. */
  function fieldWords(s) { return norm(s).split(' ').filter(Boolean); }
  function termInField(term, fieldWordsList) {
    var st = stem(term);
    for (var i = 0; i < fieldWordsList.length; i++) {
      var w = fieldWordsList[i];
      if (w === term || w === st || stem(w) === st) { return true; }
      if (st.length >= 3 && w.indexOf(st) === 0) { return true; }
    }
    return false;
  }
  function scoreFields(query, name, catLabel, typeLabel, desc, nameEn) {
    var terms = fieldWords(query);
    if (!terms.length) { return 1; }
    var fields = [[1, fieldWords(name)], [1, fieldWords(nameEn || '')], [2, fieldWords(catLabel)], [2, fieldWords(typeLabel)], [3, fieldWords(desc)]];
    var worst = 0;
    for (var i = 0; i < terms.length; i++) {
      var best = 9;
      for (var j = 0; j < fields.length; j++) {
        if (fields[j][1].length && termInField(terms[i], fields[j][1]) && fields[j][0] < best) { best = fields[j][0]; }
      }
      if (best === 9) { return 9; }
      if (best > worst) { worst = best; }
    }
    return worst || 1;
  }
  window.DVMatch = { norm: norm, stem: stem, rank: rank, score: score,
                     scoreProduct: scoreProduct, scoreProductParts: scoreProductParts, scoreFields: scoreFields };
})();
