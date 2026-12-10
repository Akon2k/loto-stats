/*
 * charts.js — Gráficos SVG del Loto Stats. Sin librerías ni canvas.
 * Cada función devuelve una cadena SVG accesible; los datos también viven
 * en tablas, así que el color nunca es la única fuente de información.
 */
"use strict";

var LotoCharts = (function () {
  var NS = 'xmlns="http://www.w3.org/2000/svg"';

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function fmt(n) {
    return Number(n).toLocaleString("es-CL");
  }

  function empty(msg) {
    return '<div class="chart-empty">' + esc(msg) + "</div>";
  }

  function colorForZ(z) {
    if (z >= 0.4) return "var(--hot)";
    if (z <= -0.4) return "var(--cool)";
    return "var(--chalk-dim)";
  }

  /* ------------------------------------------------------------------ */
  /* Frecuencias: barras con línea de esperado                           */
  /* ------------------------------------------------------------------ */

  function frequencyBars(freq, selected) {
    if (!freq || !freq.list.length) return empty("Sin sorteos en este rango.");
    var W = 860, H = 290, padL = 34, padR = 14, padT = 18, padB = 30;
    var innerW = W - padL - padR, innerH = H - padT - padB;
    var maxCount = Math.max.apply(null, freq.list.map(function (x) { return x.count; }));
    var maxY = Math.max(maxCount, freq.expected) * 1.08 || 1;
    var step = innerW / freq.list.length;
    var barW = Math.max(4, step - 3);
    var y = function (v) { return padT + innerH - (v / maxY) * innerH; };

    var parts = [];
    parts.push('<svg ' + NS + ' viewBox="0 0 ' + W + ' ' + H + '" class="chart chart-bars" role="img" aria-label="Frecuencia de cada número del 1 al 41 en ' + freq.totalDraws + ' sorteos">');

    // Grilla horizontal
    for (var g = 0; g <= 4; g++) {
      var val = (maxY / 4) * g;
      var gy = y(val);
      parts.push('<line x1="' + padL + '" y1="' + gy.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + gy.toFixed(1) + '" class="grid"/>');
      parts.push('<text x="' + (padL - 8) + '" y="' + (gy + 3).toFixed(1) + '" class="axis" text-anchor="end">' + Math.round(val) + "</text>");
    }

    // Línea de esperado
    var ey = y(freq.expected);
    parts.push('<line x1="' + padL + '" y1="' + ey.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + ey.toFixed(1) + '" class="expected-line"/>');
    parts.push('<text x="' + (W - padR) + '" y="' + (ey - 5).toFixed(1) + '" class="axis expected-label" text-anchor="end">esperado ' + freq.expected.toFixed(1).replace(".", ",") + "</text>");

    freq.list.forEach(function (x, i) {
      var bx = padL + i * step + (step - barW) / 2;
      var by = y(x.count);
      var bh = padT + innerH - by;
      var cls = "bar" + (selected === x.n ? " is-selected" : "");
      parts.push('<g class="' + cls + '" data-n="' + x.n + '">');
      parts.push('<rect x="' + bx.toFixed(1) + '" y="' + by.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + Math.max(0, bh).toFixed(1) + '" rx="1" style="fill:' + colorForZ(x.z) + '"><title>Número ' + x.n + ": " + x.count + " veces (esperado " + freq.expected.toFixed(1) + ")</title></rect>");
      parts.push("</g>");
      if (x.n === 1 || x.n % 5 === 0 || x.n === 41) {
        parts.push('<text x="' + (padL + i * step + step / 2).toFixed(1) + '" y="' + (H - 9) + '" class="axis" text-anchor="middle">' + x.n + "</text>");
      }
    });

    parts.push("</svg>");
    return parts.join("");
  }

  /* ------------------------------------------------------------------ */
  /* Atrasos: lollipop horizontal                                        */
  /* ------------------------------------------------------------------ */

  function gapChart(freq, selected, limit) {
    if (!freq || !freq.list.length) return empty("Sin sorteos en este rango.");
    var rows = freq.list.slice().sort(function (a, b) { return b.gap - a.gap; }).slice(0, limit || 12);
    var W = 860, rowH = 30, padL = 40, padR = 68, padT = 12, padB = 14;
    var H = padT + rows.length * rowH + padB;
    var maxGap = Math.max.apply(null, rows.map(function (x) { return x.gap; })) || 1;
    var innerW = W - padL - padR;
    var parts = [];
    parts.push('<svg ' + NS + ' viewBox="0 0 ' + W + ' ' + H + '" class="chart chart-gap" role="img" aria-label="Números con más sorteos sin salir">');
    rows.forEach(function (x, i) {
      var cy = padT + i * rowH + rowH / 2;
      var w = (x.gap / maxGap) * innerW;
      var isSel = selected === x.n;
      parts.push('<g class="gap-row' + (isSel ? " is-selected" : "") + '" data-n="' + x.n + '">');
      parts.push('<text x="0" y="' + (cy + 4) + '" class="gap-num">' + x.n + "</text>");
      parts.push('<line x1="' + padL + '" y1="' + cy + '" x2="' + (padL + innerW) + '" y2="' + cy + '" class="grid"/>');
      parts.push('<line x1="' + padL + '" y1="' + cy + '" x2="' + (padL + w).toFixed(1) + '" y2="' + cy + '" class="gap-line"/>');
      parts.push('<circle cx="' + (padL + w).toFixed(1) + '" cy="' + cy + '" r="4.5" class="gap-dot"/>');
      parts.push('<text x="' + (W - padR + 10) + '" y="' + (cy + 4) + '" class="axis">' + x.gap + " sorteos</text>");
      parts.push("</g>");
    });
    parts.push("</svg>");
    return parts.join("");
  }

  /* ------------------------------------------------------------------ */
  /* Matriz de pares                                                     */
  /* ------------------------------------------------------------------ */

  function pairMatrix(pairData, selected) {
    if (!pairData || !pairData.list.length) return empty("Sin sorteos en este rango.");
    var cell = 11, padL = 26, padT = 26, W = padL + 41 * cell + 8, H = padT + 41 * cell + 8;
    var maxDev = 0;
    for (var i = 1; i <= 41; i++) {
      for (var j = 1; j <= 41; j++) {
        if (i === j) continue;
        maxDev = Math.max(maxDev, Math.abs(pairData.matrix[i][j] - pairData.expected));
      }
    }
    maxDev = maxDev || 1;
    var parts = [];
    parts.push('<svg ' + NS + ' viewBox="0 0 ' + W + ' ' + H + '" class="chart chart-pairs" role="img" aria-label="Matriz de coincidencias entre pares de números">');
    for (var a = 1; a <= 41; a++) {
      for (var b = 1; b <= 41; b++) {
        if (a === b) {
          parts.push('<rect x="' + (padL + (b - 1) * cell) + '" y="' + (padT + (a - 1) * cell) + '" width="' + cell + '" height="' + cell + '" class="pair-self"/>');
          continue;
        }
        var c = pairData.matrix[a][b];
        var dev = c - pairData.expected;
        var op = 0.05 + 0.8 * Math.pow(Math.abs(dev) / maxDev, 0.7);
        var fill = dev >= 0 ? "var(--hot)" : "var(--cool)";
        var sel = (selected === a || selected === b) ? " sel" : "";
        parts.push('<rect x="' + (padL + (b - 1) * cell) + '" y="' + (padT + (a - 1) * cell) + '" width="' + cell + '" height="' + cell + '" class="pair-cell' + sel + '" style="fill:' + fill + ';fill-opacity:' + op.toFixed(3) + '"><title>' + a + " + " + b + ": " + c + " veces (esperado " + pairData.expected.toFixed(1) + ")</title></rect>");
      }
    }
    for (var k = 1; k <= 41; k++) {
      if (k === 1 || k === 41 || (k % 5 === 0 && k !== 40)) {
        parts.push('<text x="' + (padL + (k - 1) * cell + cell / 2) + '" y="' + (padT - 8) + '" class="axis" text-anchor="middle">' + k + "</text>");
        parts.push('<text x="' + (padL - 8) + '" y="' + (padT + (k - 1) * cell + cell - 2) + '" class="axis" text-anchor="end">' + k + "</text>");
      }
    }
    parts.push("</svg>");
    return parts.join("");
  }

  /* ------------------------------------------------------------------ */
  /* Histograma de sumas                                                 */
  /* ------------------------------------------------------------------ */

  function sumHistogram(shape) {
    if (!shape || !shape.sums.length) return empty("Sin sorteos en este rango.");
    var W = 860, H = 260, padL = 36, padR = 14, padT = 18, padB = 28;
    var innerW = W - padL - padR, innerH = H - padT - padB;
    var min = 21, max = 231, bins = 42;
    var size = (max - min) / bins;
    var counts = new Array(bins).fill(0);
    shape.sums.forEach(function (s) {
      var idx = Math.min(bins - 1, Math.max(0, Math.floor((s - min) / size)));
      counts[idx]++;
    });
    var maxC = Math.max.apply(null, counts) || 1;
    var bw = innerW / bins;
    var latestSum = shape.latest ? shape.latest.sum : null;
    var latestIdx = latestSum == null ? -1 : Math.min(bins - 1, Math.max(0, Math.floor((latestSum - min) / size)));
    var parts = [];
    parts.push('<svg ' + NS + ' viewBox="0 0 ' + W + ' ' + H + '" class="chart chart-sum" role="img" aria-label="Distribución de la suma de los seis números">');
    counts.forEach(function (c, i) {
      var h = (c / maxC) * innerH;
      var x = padL + i * bw;
      var cls = i === latestIdx ? "sum-bar is-latest" : "sum-bar";
      parts.push('<rect x="' + x.toFixed(1) + '" y="' + (padT + innerH - h).toFixed(1) + '" width="' + Math.max(1, bw - 1).toFixed(1) + '" height="' + h.toFixed(1) + '" class="' + cls + '"><title>Suma ' + Math.round(min + i * size) + "–" + Math.round(min + (i + 1) * size) + ": " + c + " sorteos</title></rect>");
    });
    var meanX = padL + ((shape.sumStats.mean - min) / (max - min)) * innerW;
    parts.push('<line x1="' + meanX.toFixed(1) + '" y1="' + padT + '" x2="' + meanX.toFixed(1) + '" y2="' + (padT + innerH) + '" class="expected-line"/>');
    parts.push('<text x="' + (meanX + 6).toFixed(1) + '" y="' + (padT + 12) + '" class="axis expected-label">media ' + shape.sumStats.mean.toFixed(1).replace(".", ",") + "</text>");
    [21, 63, 105, 147, 189, 231].forEach(function (v) {
      var x = padL + ((v - min) / (max - min)) * innerW;
      parts.push('<text x="' + x.toFixed(1) + '" y="' + (H - 8) + '" class="axis" text-anchor="middle">' + v + "</text>");
    });
    parts.push("</svg>");
    return parts.join("");
  }

  /* ------------------------------------------------------------------ */
  /* Barras categóricas (pares/impares, decenios)                        */
  /* ------------------------------------------------------------------ */

  function categoryBars(labels, values, highlightIndex, ariaLabel) {
    var W = 860, H = 220, padL = 30, padR = 12, padT = 16, padB = 34;
    var innerW = W - padL - padR, innerH = H - padT - padB;
    var max = Math.max.apply(null, values) || 1;
    var step = innerW / values.length;
    var bw = Math.min(56, step - 10);
    var parts = [];
    parts.push('<svg ' + NS + ' viewBox="0 0 ' + W + ' ' + H + '" class="chart chart-cat" role="img" aria-label="' + esc(ariaLabel) + '">');
    values.forEach(function (v, i) {
      var h = (v / max) * innerH;
      var x = padL + i * step + (step - bw) / 2;
      var cls = i === highlightIndex ? "cat-bar is-latest" : "cat-bar";
      parts.push('<rect x="' + x.toFixed(1) + '" y="' + (padT + innerH - h).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="1" class="' + cls + '"><title>' + esc(labels[i]) + ": " + v + "</title></rect>");
      parts.push('<text x="' + (padL + i * step + step / 2).toFixed(1) + '" y="' + (H - 9) + '" class="axis" text-anchor="middle">' + esc(labels[i]) + "</text>");
      if (v > 0) {
        parts.push('<text x="' + (padL + i * step + step / 2).toFixed(1) + '" y="' + (padT + innerH - h - 6).toFixed(1) + '" class="axis bar-value" text-anchor="middle">' + v + "</text>");
      }
    });
    parts.push("</svg>");
    return parts.join("");
  }

  /* ------------------------------------------------------------------ */
  /* Firma: mapa de constelaciones de los 41 números                     */
  /* ------------------------------------------------------------------ */

  function constellation(freq, pairData, selected) {
    if (!freq || !freq.list.length) return empty("Sin sorteos en este rango.");
    var W = 860, H = 650;
    var cols = 7, rows = 6;
    var cellW = 116, cellH = 96, offX = 62, offY = 54;
    var byN = {};
    freq.list.forEach(function (x) { byN[x.n] = x; });
    var counts = freq.list.map(function (x) { return x.count; });
    var minC = Math.min.apply(null, counts), maxC = Math.max.apply(null, counts);

    var pos = {};
    freq.list.forEach(function (x) {
      var i = x.n - 1;
      var col = i % cols, row = Math.floor(i / cols);
      var jx = ((x.n * 37) % 15) - 7;
      var jy = ((x.n * 53) % 13) - 6;
      pos[x.n] = {
        x: offX + col * cellW + cellW / 2 + jx,
        y: offY + row * cellH + cellH / 2 + jy
      };
    });

    var parts = [];
    parts.push('<svg ' + NS + ' viewBox="0 0 ' + W + ' ' + H + '" class="chart chart-stars" role="group" aria-label="Mapa interactivo de los 41 números: tamaño por frecuencia y constelaciones de pares">');

    // Retícula tenue
    for (var c = 0; c <= cols; c++) {
      parts.push('<line x1="' + (offX + c * cellW) + '" y1="' + offY + '" x2="' + (offX + c * cellW) + '" y2="' + (offY + rows * cellH) + '" class="star-grid"/>');
    }
    for (var r = 0; r <= rows; r++) {
      parts.push('<line x1="' + offX + '" y1="' + (offY + r * cellH) + '" x2="' + (offX + cols * cellW) + '" y2="' + (offY + r * cellH) + '" class="star-grid"/>');
    }

    // Constelación del número seleccionado
    if (selected && pairData) {
      var tops = LotoStats.partners(pairData, selected, 5);
      tops.forEach(function (p, idx) {
        var a = pos[selected], b = pos[p.n];
        if (!a || !b) return;
        parts.push('<line x1="' + a.x.toFixed(1) + '" y1="' + a.y.toFixed(1) + '" x2="' + b.x.toFixed(1) + '" y2="' + b.y.toFixed(1) + '" class="constellation-line" style="animation-delay:' + (idx * 60) + 'ms"/>');
      });
    }

    freq.list.forEach(function (x) {
      var p = pos[x.n];
      var t = maxC > minC ? (x.count - minC) / (maxC - minC) : 0.5;
      var rad = 9 + 15 * t;
      var cls = "star" + (selected === x.n ? " is-selected" : "");
      var fill = colorForZ(x.z);
      parts.push('<g class="' + cls + '" data-n="' + x.n + '" tabindex="0" role="button" aria-label="Número ' + x.n + ', ' + x.count + ' apariciones, atraso ' + x.gap + (x.gap === 1 ? " sorteo" : " sorteos") + '">');
      parts.push('<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + rad.toFixed(1) + '" class="star-halo"/>');
      parts.push('<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + (rad * 0.55).toFixed(1) + '" style="fill:' + fill + '" class="star-dot"/>');
      parts.push('<text x="' + p.x.toFixed(1) + '" y="' + (p.y + rad + 13).toFixed(1) + '" text-anchor="middle" class="star-label">' + x.n + "</text>");
      parts.push("</g>");
    });

    parts.push("</svg>");
    return parts.join("");
  }

  return {
    frequencyBars: frequencyBars,
    gapChart: gapChart,
    pairMatrix: pairMatrix,
    sumHistogram: sumHistogram,
    categoryBars: categoryBars,
    constellation: constellation,
    colorForZ: colorForZ
  };
})();

if (typeof window !== "undefined") window.LotoCharts = LotoCharts;
if (typeof module !== "undefined" && module.exports) module.exports = LotoCharts;
