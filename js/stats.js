/*
 * stats.js — Motor estadístico del Loto chileno (6 de 41 + comodín).
 * Sin dependencias. Funciones puras sobre window.LOTO_DATA.
 * Los sorteos son independientes: este motor describe, no predice.
 */
"use strict";

var LotoStats = (function () {
  var MAX = 41;
  var PICK = 6;
  var TOTAL = 4496388; // C(41,6)

  var MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  var DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

  /* ------------------------------------------------------------------ */
  /* Utilidades                                                          */
  /* ------------------------------------------------------------------ */

  function combinations(n, k) {
    if (k < 0 || k > n) return 0;
    k = Math.min(k, n - k);
    var out = 1;
    for (var i = 1; i <= k; i++) out = (out * (n - k + i)) / i;
    return Math.round(out);
  }

  function numbers() {
    var out = [];
    for (var i = 1; i <= MAX; i++) out.push(i);
    return out;
  }

  function sum(a) {
    return a.reduce(function (s, v) { return s + v; }, 0);
  }

  function mean(a) {
    return a.length ? sum(a) / a.length : 0;
  }

  function median(a) {
    if (!a.length) return 0;
    var s = a.slice().sort(function (x, y) { return x - y; });
    var m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }

  function percentile(a, p) {
    if (!a.length) return 0;
    var s = a.slice().sort(function (x, y) { return x - y; });
    var idx = (s.length - 1) * p;
    var lo = Math.floor(idx), hi = Math.ceil(idx);
    return s[lo] + (s[hi] - s[lo]) * (idx - lo);
  }

  function stdev(a) {
    if (a.length < 2) return 0;
    var m = mean(a);
    var v = a.reduce(function (s, x) { return s + (x - m) * (x - m); }, 0) / (a.length - 1);
    return Math.sqrt(v);
  }

  function clamp(n, lo, hi) {
    return Math.max(lo, Math.min(hi, n));
  }

  function filterDraws(draws, range) {
    if (!draws || !draws.length) return [];
    if (range === "all" || range == null) return draws.slice();
    var n = parseInt(range, 10);
    if (!isFinite(n) || n <= 0) return draws.slice();
    return draws.slice(Math.max(0, draws.length - n));
  }

  function formatDate(iso) {
    if (!iso) return "—";
    var p = iso.split("-");
    return parseInt(p[2], 10) + " " + MESES[parseInt(p[1], 10) - 1] + " " + p[0];
  }

  function formatInt(n) {
    return Number(n).toLocaleString("es-CL");
  }

  function formatPct(x, digits) {
    if (!isFinite(x)) return "—";
    return (x * 100).toFixed(digits == null ? 1 : digits).replace(".", ",") + "%";
  }

  function formatOdds(p) {
    if (!isFinite(p) || p <= 0) return "—";
    var one = 1 / p;
    if (one >= 1000) return "1 en " + formatInt(Math.round(one));
    return "1 en " + one.toFixed(one < 10 ? 2 : 0).replace(".", ",");
  }

  function weekdayName(iso) {
    var p = iso.split("-");
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return DIAS[d.getDay()];
  }

  /* ------------------------------------------------------------------ */
  /* Frecuencias y atrasos                                               */
  /* ------------------------------------------------------------------ */

  function frequency(draws) {
    var N = draws.length;
    var p = PICK / MAX;
    var expected = N * p;
    var sd = Math.sqrt(N * p * (1 - p));
    var counts = {};
    var lastIndex = {};
    var appearances = {};

    for (var i = 1; i <= MAX; i++) {
      counts[i] = 0;
      appearances[i] = [];
    }

    draws.forEach(function (d, idx) {
      (d.x || []).forEach(function (n) {
        if (n < 1 || n > MAX) return;
        counts[n]++;
        appearances[n].push(idx);
        lastIndex[n] = idx;
      });
    });

    var list = numbers().map(function (n) {
      var c = counts[n];
      var app = appearances[n];
      var gaps = [];
      for (var j = 1; j < app.length; j++) gaps.push(app[j] - app[j - 1]);
      var currentGap = app.length ? N - 1 - app[app.length - 1] : N;
      var maxGap = gaps.length ? Math.max.apply(null, gaps.concat([currentGap])) : currentGap;
      var avgGap = gaps.length ? mean(gaps) : null;
      var lastDraw = app.length ? draws[app[app.length - 1]] : null;
      return {
        n: n,
        count: c,
        share: N ? c / (N * PICK) : 0,
        expected: expected,
        deviation: c - expected,
        z: sd ? (c - expected) / sd : 0,
        ci: 1.96 * sd,
        gap: currentGap,
        avgGap: avgGap,
        maxGap: maxGap,
        last: lastDraw,
        lastDate: lastDraw ? lastDraw.d : null,
        hot: sd ? (c - expected) / sd : 0
      };
    });

    var totalBalls = list.reduce(function (s, x) { return s + x.count; }, 0);
    return {
      totalDraws: N,
      totalBalls: totalBalls,
      expected: expected,
      sd: sd,
      list: list
    };
  }

  function chiSquare(freq) {
    if (!freq || !freq.totalDraws) return { chi: 0, df: MAX - 1, p: 1 };
    var chi = 0;
    freq.list.forEach(function (x) {
      var e = freq.expected;
      if (e > 0) chi += ((x.count - e) * (x.count - e)) / e;
    });
    var df = MAX - 1;
    return { chi: chi, df: df, p: gammaQ(df / 2, chi / 2) };
  }

  /* ------------------------------------------------------------------ */
  /* Gamma incompleta (p-valor de chi-cuadrado)                          */
  /* ------------------------------------------------------------------ */

  function logGamma(z) {
    var c = [
      76.18009172947146, -86.50532032941677, 24.01409824083091,
      -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5
    ];
    var x = z, y = z, tmp = x + 5.5;
    tmp -= (x + 0.5) * Math.log(tmp);
    var ser = 1.000000000190015;
    for (var j = 0; j < 6; j++) ser += c[j] / ++y;
    return -tmp + Math.log(2.5066282746310005 * ser / x);
  }

  function gammaSeries(a, x) {
    var ap = a, sum = 1 / a, del = sum;
    for (var n = 0; n < 300; n++) {
      ap++;
      del *= x / ap;
      sum += del;
      if (Math.abs(del) < Math.abs(sum) * 1e-13) break;
    }
    return sum * Math.exp(-x + a * Math.log(x) - logGamma(a));
  }

  function gammaCF(a, x) {
    var FPMIN = 1e-300;
    var b = x + 1 - a, c = 1 / FPMIN, d = 1 / b, h = d;
    for (var i = 1; i <= 300; i++) {
      var an = -i * (i - a);
      b += 2;
      d = an * d + b;
      if (Math.abs(d) < FPMIN) d = FPMIN;
      c = b + an / c;
      if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d;
      var del = d * c;
      h *= del;
      if (Math.abs(del - 1) < 1e-13) break;
    }
    return Math.exp(-x + a * Math.log(x) - logGamma(a)) * h;
  }

  function gammaQ(a, x) {
    if (x < 0 || a <= 0) return NaN;
    if (x === 0) return 1;
    if (x < a + 1) return 1 - gammaSeries(a, x);
    return gammaCF(a, x);
  }

  /* ------------------------------------------------------------------ */
  /* Forma del sorteo                                                    */
  /* ------------------------------------------------------------------ */

  function comboShape(x) {
    var sorted = x.slice().sort(function (a, b) { return a - b; });
    var odd = sorted.filter(function (n) { return n % 2 === 1; }).length;
    var low = sorted.filter(function (n) { return n <= 20; }).length;
    var decades = [0, 0, 0, 0, 0];
    sorted.forEach(function (n) {
      if (n <= 9) decades[0]++;
      else if (n <= 19) decades[1]++;
      else if (n <= 29) decades[2]++;
      else if (n <= 39) decades[3]++;
      else decades[4]++;
    });
    var consec = 0;
    for (var i = 1; i < sorted.length; i++) if (sorted[i] - sorted[i - 1] === 1) consec++;
    return {
      numbers: sorted,
      sum: sum(sorted),
      odd: odd,
      even: PICK - odd,
      low: low,
      high: PICK - low,
      decades: decades,
      distinctDecades: decades.filter(function (c) { return c > 0; }).length,
      consec: consec
    };
  }

  function shape(draws) {
    var N = draws.length;
    var combos = draws.map(function (d) { return comboShape(d.x); });
    var sums = combos.map(function (c) { return c.sum; });
    var oddDist = [0, 0, 0, 0, 0, 0, 0];
    var lowDist = [0, 0, 0, 0, 0, 0, 0];
    var decadeTotals = [0, 0, 0, 0, 0];
    var consecDist = [0, 0, 0, 0, 0, 0];
    var repeats = [];

    combos.forEach(function (c, i) {
      oddDist[c.odd]++;
      lowDist[c.low]++;
      c.decades.forEach(function (v, k) { decadeTotals[k] += v; });
      if (c.consec < consecDist.length) consecDist[c.consec]++;
      if (i > 0) {
        var prev = draws[i - 1].x;
        var rep = c.numbers.filter(function (n) { return prev.indexOf(n) !== -1; }).length;
        repeats.push(rep);
      }
    });

    var allBalls = draws.reduce(function (a, d) { return a.concat(d.x); }, []);
    var counts = {};
    allBalls.forEach(function (n) { counts[n] = (counts[n] || 0) + 1; });
    var H = 0;
    var total = allBalls.length;
    Object.keys(counts).forEach(function (k) {
      var pr = counts[k] / total;
      if (pr > 0) H -= pr * Math.log2(pr);
    });

    return {
      totalDraws: N,
      sums: sums,
      sumStats: {
        min: sums.length ? Math.min.apply(null, sums) : 0,
        max: sums.length ? Math.max.apply(null, sums) : 0,
        mean: mean(sums),
        median: median(sums),
        sd: stdev(sums),
        p10: percentile(sums, 0.1),
        p90: percentile(sums, 0.9)
      },
      oddDist: oddDist,
      lowDist: lowDist,
      decadeTotals: decadeTotals,
      consecDist: consecDist,
      repeats: repeats,
      repeatMean: mean(repeats),
      entropy: H,
      entropyMax: Math.log2(MAX),
      latest: combos.length ? combos[combos.length - 1] : null
    };
  }

  /* ------------------------------------------------------------------ */
  /* Pares                                                               */
  /* ------------------------------------------------------------------ */

  function pairs(draws) {
    var N = draws.length;
    var matrix = [];
    for (var i = 0; i <= MAX; i++) {
      matrix[i] = [];
      for (var j = 0; j <= MAX; j++) matrix[i][j] = 0;
    }

    draws.forEach(function (d) {
      var x = d.x.slice().sort(function (a, b) { return a - b; });
      for (var a = 0; a < x.length; a++) {
        for (var b = a + 1; b < x.length; b++) {
          matrix[x[a]][x[b]]++;
          matrix[x[b]][x[a]]++;
        }
      }
    });

    var expected = N * (combinations(PICK, 2) / combinations(MAX, 2));
    var list = [];
    for (var a = 1; a <= MAX; a++) {
      for (var b = a + 1; b <= MAX; b++) {
        var c = matrix[a][b];
        list.push({ a: a, b: b, count: c, expected: expected, lift: expected ? c / expected : 0 });
      }
    }
    list.sort(function (p, q) {
      return q.count - p.count || q.lift - p.lift || p.a - q.a || p.b - q.b;
    });

    return {
      totalDraws: N,
      expected: expected,
      list: list,
      matrix: matrix,
      top: list.slice(0, 25),
      best: list[0] || null
    };
  }

  function partners(pairData, n, limit) {
    var out = [];
    for (var b = 1; b <= MAX; b++) {
      if (b === n) continue;
      var c = pairData.matrix[n][b] || 0;
      out.push({ n: b, count: c, lift: pairData.expected ? c / pairData.expected : 0 });
    }
    out.sort(function (p, q) { return q.count - p.count || p.n - q.n; });
    return out.slice(0, limit || 5);
  }

  /* ------------------------------------------------------------------ */
  /* Combinación sugerida                                                */
  /* ------------------------------------------------------------------ */

  function rng(seed) {
    var t = seed >>> 0;
    return function () {
      t += 0x6D2B79F5;
      var r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pickWeighted(items, weights, random) {
    var total = weights.reduce(function (s, w) { return s + w; }, 0);
    var r = random() * total;
    for (var i = 0; i < items.length; i++) {
      r -= weights[i];
      if (r <= 0) return items[i];
    }
    return items[items.length - 1];
  }

  function rankMap(freqList, key, reverse) {
    var sorted = freqList.slice().sort(function (a, b) {
      return reverse ? b[key] - a[key] : a[key] - b[key];
    });
    var map = {};
    sorted.forEach(function (x, i) { map[x.n] = i; });
    return map;
  }

  function comboScore(combo, ctx) {
    var shape = comboShape(combo);
    var s = 0;    // Equilibrio clásico: suma centrada, 3 pares/3 impares, 3 bajos/3 altos.
    s -= Math.abs(shape.sum - 126) / 5;
    s -= Math.abs(shape.odd - 3) * 1.8;
    s -= Math.abs(shape.low - 3) * 1.4;
    // Cobertura de decenios: premia no amontonar.
    s += shape.distinctDecades * 1.1;
    s -= Math.max(0, 4 - shape.distinctDecades) * 2.2;
    // Secuencias y repetición del sorteo anterior.
    s -= shape.consec * 1.6;
    var overlap = combo.filter(function (n) { return ctx.lastNumbers.indexOf(n) !== -1; }).length;
    s -= overlap * 1.2;
    if (ctx.avoid && ctx.avoid.length) {
      var maxOverlap = 0;
      ctx.avoid.forEach(function (prev) {
        var o = combo.filter(function (n) { return prev.indexOf(n) !== -1; }).length;
        if (o > maxOverlap) maxOverlap = o;
      });
      s -= maxOverlap * 4.2;
    }
    // Sesgo de cumpleaños: muchos jugadores eligen 1..31.
    var birthday = combo.filter(function (n) { return n <= 31; }).length;
    s -= Math.max(0, birthday - 4) * 1.1;
    // Los números muy bajos (1..12) son los más populares.
    var lowPop = combo.filter(function (n) { return n <= 12; }).length;
    s -= Math.max(0, lowPop - 2) * 0.7;

    if (ctx.strategy === "calientes") {
      s += combo.reduce(function (a, n) { return a + ctx.freq[n].z; }, 0) * 0.9;
    } else if (ctx.strategy === "frios") {
      s += combo.reduce(function (a, n) { return a + Math.min(40, ctx.freq[n].gap); }, 0) * 0.12;
    } else if (ctx.strategy === "mixta") {
      var hot = combo.filter(function (n) { return ctx.hotRank[n] < 14; }).length;
      var cold = combo.filter(function (n) { return ctx.coldRank[n] < 14; }).length;
      s += Math.min(3, hot) * 1.1 + Math.min(3, cold) * 1.1;
      s -= Math.abs(hot - 3) * 0.8 + Math.abs(cold - 3) * 0.8;
    } else {
      // Cobertura: premia que cada número aporte un decenio distinto y que
      // la combinación no sea un patrón obvio.
      s += shape.distinctDecades * 0.6;
      s -= combo.reduce(function (a, n) { return a + Math.abs(ctx.freq[n].z) * 0.15; }, 0);
    }
    return s;
  }

  function suggest(draws, opts) {
    opts = opts || {};
    var strategy = opts.strategy || "cobertura";
    var seed = opts.seed == null ? (draws.length ? draws[draws.length - 1].n * 7919 : 7919) : opts.seed;
    var random = rng(seed);
    var freqData = frequency(draws);
    var freq = {};
    freqData.list.forEach(function (x) { freq[x.n] = x; });
    var hotRank = rankMap(freqData.list, "z", true);
    var coldRank = rankMap(freqData.list, "gap", true);
    var last = draws.length ? draws[draws.length - 1] : { x: [], n: 0 };
    var exclude = (opts.exclude || []).filter(function (n) { return n >= 1 && n <= MAX; });
    var include = (opts.include || []).filter(function (n) { return n >= 1 && n <= MAX; });
    var pool = numbers().filter(function (n) { return exclude.indexOf(n) === -1; });
    if (pool.length < PICK) pool = numbers().slice();

    var ctx = {
      strategy: strategy,
      freq: freq,
      hotRank: hotRank,
      coldRank: coldRank,
      lastNumbers: last.x || [],
      avoid: opts.avoid || []
    };

    var best = null;
    var bestScore = -Infinity;
    var candidates = 3200;

    function consider(combo) {
      var uniq = {};
      var clean = combo.filter(function (n) {
        if (uniq[n] || n < 1 || n > MAX || exclude.indexOf(n) !== -1) return false;
        uniq[n] = true;
        return true;
      });
      if (clean.length !== PICK) return;
      var sc = comboScore(clean, ctx);
      if (include.length) {
        var hit = clean.filter(function (n) { return include.indexOf(n) !== -1; }).length;
        sc += hit * 4;
      }
      if (sc > bestScore) {
        bestScore = sc;
        best = clean.slice();
      }
    }

    // Semillas deterministas: el mejor de cada familia.
    var byHot = freqData.list.slice().sort(function (a, b) { return b.z - a.z; }).slice(0, 12);
    var byCold = freqData.list.slice().sort(function (a, b) { return b.gap - a.gap; }).slice(0, 12);
    var byFreq = freqData.list.slice().sort(function (a, b) { return b.count - a.count; }).slice(0, 12);
    var seeds = [
      byHot.slice(0, 6).map(function (x) { return x.n; }),
      byCold.slice(0, 6).map(function (x) { return x.n; }),
      byFreq.slice(0, 6).map(function (x) { return x.n; }),
      [3, 10, 17, 24, 31, 38],
      [7, 14, 21, 28, 35, 41]
    ];
    seeds.forEach(consider);

    // Búsqueda aleatoria sesgada por estrategia.
    for (var i = 0; i < candidates; i++) {
      var combo = [];
      var localPool = pool.slice();
      var weights = localPool.map(function (n) {
        if (strategy === "calientes") return Math.max(0.4, 1 + freq[n].z * 0.8);
        if (strategy === "frios") return Math.max(0.4, 1 + Math.min(40, freq[n].gap) * 0.06);
        if (strategy === "mixta") {
          var w = 1;
          if (hotRank[n] < 14) w += 0.8;
          if (coldRank[n] < 14) w += 0.8;
          return w;
        }
        return 1 + Math.abs(freq[n].z) * 0.25;
      });

      while (combo.length < PICK) {
        var chosen = pickWeighted(localPool, weights, random);
        combo.push(chosen);
        var at = localPool.indexOf(chosen);
        localPool.splice(at, 1);
        weights.splice(at, 1);
        if (!localPool.length) break;
      }
      consider(combo);
    }

    if (!best) best = [1, 2, 3, 4, 5, 6];
    best.sort(function (a, b) { return a - b; });

    var shapeBest = comboShape(best);
    var remaining = numbers().filter(function (n) { return best.indexOf(n) === -1; });
    var gapSorted = remaining.slice().sort(function (a, b) { return freq[b].gap - freq[a].gap; });
    var offset = Math.max(0, Math.min(gapSorted.length - 1, opts.comodinOffset || 0));
    var comodin = gapSorted[offset];
    var ord = offset === 0
      ? "el mayor atraso fuera de la combinación"
      : "el " + (offset + 1) + "º atraso más alto fuera de la combinación";
    var comodinReason = "Comodín " + comodin + ": " + freq[comodin].gap +
      (freq[comodin].gap === 1 ? " sorteo" : " sorteos") + " sin salir, " + ord + ".";

    var reasons = best.map(function (n) {
      var f = freq[n];
      var tags = [];
      if (f.z >= 0.8) tags.push("sobre el esperado");
      if (f.z <= -0.8) tags.push("bajo el esperado");
      if (f.gap >= 10) tags.push("atraso alto");
      return {
        n: n,
        text: "Salió " + f.count + " veces (esperado " + freqData.expected.toFixed(1).replace(".", ",") + "); " +
          (f.gap === 0 ? "apareció en el último sorteo." : "lleva " + f.gap + (f.gap === 1 ? " sorteo" : " sorteos") + " sin salir."),
        tags: tags
      };
    });

    return {
      numbers: best,
      comodin: comodin,
      comodinReason: comodinReason,
      strategy: strategy,
      score: bestScore,
      shape: shapeBest,
      reasons: reasons,
      odds: 1 / TOTAL,
      expectedMatches: PICK * PICK / MAX,
      freqData: freqData
    };
  }

  /* ------------------------------------------------------------------ */
  /* Backtest honesto                                                    */
  /* ------------------------------------------------------------------ */

  function hits(combo, draw) {
    return combo.filter(function (n) { return draw.x.indexOf(n) !== -1; }).length;
  }

  function backtestCombo(combo, draws, windowSize) {
    var sample = draws.slice(Math.max(0, draws.length - (windowSize || 100)));
    var dist = [0, 0, 0, 0, 0, 0, 0];
    var total = 0;
    sample.forEach(function (d) {
      var h = hits(combo, d);
      dist[h]++;
      total += h;
    });
    return {
      draws: sample.length,
      dist: dist,
      mean: sample.length ? total / sample.length : 0,
      expected: PICK * PICK / MAX
    };
  }

  function backtestHot(draws, windowSize, lookback) {
    var windowN = windowSize || 200;
    var look = lookback || 100;
    var start = Math.max(look, draws.length - windowN);
    var total = 0, n = 0;
    for (var i = start; i < draws.length; i++) {
      var past = draws.slice(Math.max(0, i - look), i);
      if (past.length < 30) continue;
      var f = frequency(past);
      var top = f.list.slice().sort(function (a, b) { return b.z - a.z; }).slice(0, PICK)
        .map(function (x) { return x.n; });
      total += hits(top, draws[i]);
      n++;
    }
    return { draws: n, mean: n ? total / n : 0, expected: PICK * PICK / MAX };
  }

  /* ------------------------------------------------------------------ */
  /* Probabilidades exactas                                              */
  /* ------------------------------------------------------------------ */

  function probabilityTable() {
    var rows = [];
    for (var k = PICK; k >= 1; k--) {
      var ways = combinations(PICK, k) * combinations(MAX - PICK, PICK - k);
      var p = ways / TOTAL;
      var pC = k < PICK ? p * ((PICK - k) / (MAX - PICK)) : null;
      rows.push({
        k: k,
        ways: ways,
        p: p,
        odds: p ? 1 / p : Infinity,
        pComodin: pC,
        oddsComodin: pC ? 1 / pC : Infinity
      });
    }
    var atLeast2 = rows.filter(function (r) { return r.k >= 2; })
      .reduce(function (s, r) { return s + r.p; }, 0);
    var atLeast1 = rows.filter(function (r) { return r.k >= 1; })
      .reduce(function (s, r) { return s + r.p; }, 0);
    return {
      total: TOTAL,
      rows: rows,
      atLeast2: atLeast2,
      atLeast1: atLeast1,
      anyPrizeNote: "Depende de las categorías vigentes; se muestra el cálculo, no la tabla de premios."
    };
  }

  /* ------------------------------------------------------------------ */
  /* Próximo sorteo (martes, jueves, domingo 21:00 Chile)                */
  /* ------------------------------------------------------------------ */

  function chileParts(date) {
    var fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Santiago",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hour12: false,
      weekday: "short"
    });
    var parts = {};
    fmt.formatToParts(date).forEach(function (p) { parts[p.type] = p.value; });
    return parts;
  }

  function tzOffsetMs(date, tz) {
    var fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: tz, hour12: false,
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit"
    });
    var p = {};
    fmt.formatToParts(date).forEach(function (x) { p[x.type] = x.value; });
    var asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
    return asUTC - date.getTime();
  }

  function chileLocalToUtc(y, m, d, hh, mm) {
    var guess = Date.UTC(y, m - 1, d, hh, mm, 0);
    var off = tzOffsetMs(new Date(guess), "America/Santiago");
    var utc = guess - off;
    // Verifica el offset en el instante calculado (cambio de hora).
    var off2 = tzOffsetMs(new Date(utc), "America/Santiago");
    if (off2 !== off) utc = guess - off2;
    return new Date(utc);
  }

  function nextDraw(now) {
    now = now || new Date();
    var cp = chileParts(now);
    var y = +cp.year, m = +cp.month, d = +cp.day;
    var base = new Date(Date.UTC(y, m - 1, d));
    for (var i = 0; i < 12; i++) {
      var cand = new Date(base.getTime() + i * 86400000);
      var day = cand.getUTCDay();
      if (day !== 0 && day !== 2 && day !== 4) continue;
      var utc = chileLocalToUtc(cand.getUTCFullYear(), cand.getUTCMonth() + 1, cand.getUTCDate(), 21, 0);
      if (utc.getTime() > now.getTime()) {
        var iso = cand.getUTCFullYear() + "-" +
          String(cand.getUTCMonth() + 1).padStart(2, "0") + "-" +
          String(cand.getUTCDate()).padStart(2, "0");
        return {
          date: iso,
          weekday: DIAS[day],
          utc: utc,
          label: DIAS[day] + " " + cand.getUTCDate() + " " + MESES[cand.getUTCMonth()] + ", 21:00"
        };
      }
    }
    return null;
  }

  /* ------------------------------------------------------------------ */
  /* API pública                                                        */
  /* ------------------------------------------------------------------ */

  return {
    MAX: MAX,
    PICK: PICK,
    TOTAL: TOTAL,
    numbers: numbers,
    combinations: combinations,
    filterDraws: filterDraws,
    formatDate: formatDate,
    formatInt: formatInt,
    formatPct: formatPct,
    formatOdds: formatOdds,
    weekdayName: weekdayName,
    frequency: frequency,
    chiSquare: chiSquare,
    shape: shape,
    comboShape: comboShape,
    pairs: pairs,
    partners: partners,
    suggest: suggest,
    hits: hits,
    backtestCombo: backtestCombo,
    backtestHot: backtestHot,
    probabilityTable: probabilityTable,
    nextDraw: nextDraw,
    mean: mean,
    median: median,
    stdev: stdev,
    percentile: percentile
  };
})();

if (typeof window !== "undefined") window.LotoStats = LotoStats;
if (typeof module !== "undefined" && module.exports) module.exports = LotoStats;
