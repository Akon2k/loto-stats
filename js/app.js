/*
 * app.js — Interfaz del Loto Stats.
 * Router por hash, vistas renderizadas en el cliente, sin dependencias.
 */
"use strict";

(function () {
  var S = window.LotoStats;
  var C = window.LotoCharts;
  var DATA = window.LOTO_DATA || [];
  var META = window.LOTO_META || {};

  var VIEWS = {
    resumen: { title: "Resumen", sub: "El último sorteo del Loto de Chile, el pulso del historial y una combinación con su razonamiento." },
    frecuencias: { title: "Frecuencias", sub: "Cuántas veces salió cada número frente a lo que el azar explica." },
    atrasos: { title: "Atrasos", sub: "Sorteos desde la última aparición, con su media y su máximo." },
    pares: { title: "Pares", sub: "Qué números aparecen juntos más de lo que el azar justifica." },
    forma: { title: "Forma del sorteo", sub: "Suma, par/impar, bajos/altos, decenios y repeticiones." },
    historial: { title: "Historial", sub: "Los sorteos oficiales desde 2016, buscables por número, fecha o sorteo." },
    generador: { title: "Generador", sub: "Combinaciones con cobertura, balance y el costo de compartir pozo a la vista." },
    probabilidades: { title: "Probabilidades", sub: "Las cuentas exactas, sin promesas y sin humo." }
  };

  var state = {
    view: "resumen",
    range: "all",
    selected: null,
    freqSort: "n",
    freqDir: 1,
    histLimit: 60,
    histQuery: "",
    pairNumber: null,
    genStrategy: "cobertura",
    genSeed: null,
    genResults: [],
    exclude: [],
    lastRendered: null
  };

  /* ------------------------------------------------------------------ */
  /* Utilidades                                                          */
  /* ------------------------------------------------------------------ */

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function fmt(n) { return Number(n).toLocaleString("es-CL"); }
  var CLP = new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 });
  function money(n) { return CLP.format(Number(n) || 0); }
  function pct(x, d) { return S.formatPct(x, d == null ? 1 : d); }
  function odds(p) { return S.formatOdds(p); }
  function date(iso) { return S.formatDate(iso); }

  function filtered() {
    return S.filterDraws(DATA, state.range);
  }

  function latest() {
    return DATA.length ? DATA[DATA.length - 1] : null;
  }

  /* ------------------------------------------------------------------ */
  /* Premios por categoría                                               */
  /* ------------------------------------------------------------------ */

  // Orden oficial de las 8 categorías del Loto (polla.cl).
  var PRIZE_CATS = [
    { name: "Loto", hits: "6 aciertos" },
    { name: "Súper Quina", hits: "5 aciertos + comodín" },
    { name: "Quina", hits: "5 aciertos" },
    { name: "Súper Cuaterna", hits: "4 aciertos + comodín" },
    { name: "Cuaterna", hits: "4 aciertos" },
    { name: "Súper Terna", hits: "3 aciertos + comodín" },
    { name: "Terna", hits: "3 aciertos" },
    { name: "Súper Dupla", hits: "2 aciertos + comodín" }
  ];

  function prizePanel(draw) {
    var p = draw && draw.p;
    if (!p || p.length < PRIZE_CATS.length) return "";

    var total = 0;
    var winners = 0;
    p.forEach(function (e) {
      var w = e[0] || 0;
      var d = e[1] || 0;
      winners += w;
      total += w * d;
    });

    var rows = p.slice(0, PRIZE_CATS.length).map(function (e, i) {
      var cat = PRIZE_CATS[i];
      var w = e[0] || 0;
      var d = e[1] || 0;
      var j = e[2] || 0;
      var amount;
      if (w > 0) {
        amount = '<strong>' + money(d) + '</strong>';
      } else if (j > 0) {
        amount = '<span class="prize-none">Sin ganadores</span><span class="prize-extra">Acumula ' + money(j) + '</span>';
      } else {
        amount = '<span class="prize-none">Sin ganadores</span>';
      }
      return '<tr' + (i === 0 ? ' class="is-top"' : "") + '>' +
        '<td><span class="prize-name">' + cat.name + '</span><span class="prize-hits">' + cat.hits + '</span></td>' +
        '<td class="num">' + (w > 0 ? fmt(w) : '<span class="prize-none">0</span>') + '</td>' +
        '<td class="num prize-amount">' + amount + '</td>' +
        '<td class="num prize-total">' + (w > 0 ? money(w * d) : '<span class="prize-none">—</span>') + '</td>' +
      '</tr>';
    }).join("");

    return '<section class="panel panel-prizes" aria-labelledby="prizes-title">' +
      '<div class="panel-head">' +
        '<div>' +
          '<h2 id="prizes-title">Premios del sorteo #' + draw.n + '</h2>' +
          '<p class="panel-sub">Montos oficiales por categoría. Cada cifra es por combinación ganadora: el pozo de la categoría se reparte entre sus aciertos.</p>' +
        '</div>' +
        '<div class="prize-summary">' +
          '<span class="mono-label">Repartido en el Loto</span>' +
          '<strong>' + money(total) + '</strong>' +
          '<span class="prize-summary-note">' + fmt(winners) + (winners === 1 ? ' combinación ganadora' : ' combinaciones ganadoras') + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="table-wrap">' +
        '<table class="data-table prize-table">' +
          '<thead><tr>' +
            '<th scope="col">Categoría</th>' +
            '<th scope="col">Ganadores</th>' +
            '<th scope="col">Premio por ganador</th>' +
            '<th scope="col">Total de la categoría</th>' +
          '</tr></thead>' +
          '<tbody>' + rows + '</tbody>' +
        '</table>' +
      '</div>' +
      '<p class="prizes-note">Cifras en pesos chilenos según la publicación oficial de Polla Chilena de Beneficencia. Si una categoría queda sin ganadores, su pozo acumula para el sorteo siguiente.</p>' +
    '</section>';
  }

  function ball(n, extra) {
    return '<span class="ball ' + (extra || "") + '">' + n + "</span>";
  }

  function ballRow(nums, comodin, small) {
    var cls = small ? " balls-sm" : "";
    return '<div class="balls' + cls + '">' +
      nums.map(function (n) { return ball(n); }).join("") +
      (comodin != null ? '<span class="comodin-wrap"><span class="ball ball-c">' + comodin + '</span><span class="comodin-label">comodín</span></span>' : "") +
      "</div>";
  }

  function chip(n, active, action) {
    return '<button type="button" class="chip' + (active ? " is-active" : "") + '" data-action="' + action + '" data-n="' + n + '" aria-pressed="' + (active ? "true" : "false") + '">' + n + "</button>";
  }

  function delta(n, digits) {
    var v = Number(n);
    var s = v > 0 ? "+" : "";
    return s + v.toFixed(digits == null ? 1 : digits).replace(".", ",");
  }

  function toast(msg) {
    var t = $("#toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("is-on");
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.classList.remove("is-on"); }, 2200);
  }

  /* ------------------------------------------------------------------ */
  /* Router y shell                                                      */
  /* ------------------------------------------------------------------ */

  function setView(view, push) {
    if (!VIEWS[view]) view = "resumen";
    state.view = view;
    state.lastRendered = null;
    $$(".nav-item").forEach(function (a) {
      var on = a.getAttribute("data-view") === view;
      a.classList.toggle("active", on);
      if (on) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    var meta = VIEWS[view];
    $("#view-title").textContent = meta.title;
    $("#view-sub").textContent = meta.sub;
    if (push !== false && location.hash !== "#" + view) {
      history.replaceState(null, "", "#" + view);
    }
    render();
    var main = $("#main");
    if (main) main.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function render() {
    var draws = filtered();
    if (!draws.length) {
      $("#main").innerHTML = emptyState();
      return;
    }
    var fn = {
      resumen: renderResumen,
      frecuencias: renderFrecuencias,
      atrasos: renderAtrasos,
      pares: renderPares,
      forma: renderForma,
      historial: renderHistorial,
      generador: renderGenerador,
      probabilidades: renderProbabilidades
    }[state.view];
    $("#main").innerHTML = fn(draws);
    state.lastRendered = state.view;
    if (state.view === "resumen") updateCountdown();
  }

  function emptyState() {
    return '<section class="panel empty-panel"><h2>No hay datos cargados</h2>' +
      '<p>El archivo <code>data/draws.js</code> está vacío o no se pudo leer. Ejecuta:</p>' +
      '<pre><code>python scripts/fetch_data.py --full</code></pre>' +
      '<p>y vuelve a abrir el sitio.</p></section>';
  }

  /* ------------------------------------------------------------------ */
  /* Resumen                                                             */
  /* ------------------------------------------------------------------ */

  function renderResumen(draws) {
    var last = draws[draws.length - 1];
    var freq = S.frequency(draws);
    var pairs = S.pairs(draws);
    var shape = S.shape(draws);
    var chi = S.chiSquare(freq);
    var sug = S.suggest(draws, { strategy: "cobertura", seed: state.genSeed || last.n });
    var next = S.nextDraw(new Date());
    var maxGap = freq.list.slice().sort(function (a, b) { return b.gap - a.gap; })[0];
    var sel = state.selected;
    var readout = sel ? starReadout(freq, pairs, sel) : starPrompt();

    return '' +
      '<div class="hero-grid">' +
        '<section class="panel panel-latest" aria-labelledby="latest-title">' +
          '<div class="panel-top">' +
            '<div>' +
              '<h2 id="latest-title" class="draw-title">#' + last.n + ' <span class="draw-date">' + date(last.d) + '</span></h2>' +
              '<p class="panel-sub">Último sorteo publicado del Loto de Chile</p>' +
            '</div>' +
            '<div class="next-draw">' +
              '<p class="mono-label">Próximo sorteo</p>' +
              (next ? '<p class="next-when">' + esc(next.label) + '</p><p class="countdown" data-countdown>—</p>' : '<p class="next-when">—</p>') +
            '</div>' +
          '</div>' +
          '<div class="latest-balls">' +
            ballRow(last.x, last.c, false) +
          '</div>' +
          '<div class="latest-meta">' +
            '<span>Suma <strong>' + S.comboShape(last.x).sum + '</strong></span>' +
            '<span>Pares <strong>' + S.comboShape(last.x).odd + ' / ' + S.comboShape(last.x).even + '</strong></span>' +
            '<span>Bajos / altos <strong>' + S.comboShape(last.x).low + ' / ' + S.comboShape(last.x).high + '</strong></span>' +
            '<span>Repite del anterior <strong>' + (shape.repeats.length ? shape.repeats[shape.repeats.length - 1] : 0) + '</strong></span>' +
          '</div>' +
        '</section>' +

        '<aside class="panel panel-suggest" aria-labelledby="suggest-title">' +
          '<div class="panel-top">' +
            '<div>' +
              '<h2 id="suggest-title">Combinación sugerida</h2>' +
              '<p class="panel-sub">Cobertura, no pronóstico</p>' +
            '</div>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-action="regen">Otra</button>' +
          '</div>' +
          ballRow(sug.numbers, sug.comodin, true) +
          '<p class="suggest-note">Suma ' + sug.shape.sum + ' · ' + sug.shape.odd + ' pares / ' + sug.shape.even + ' impares · ' + sug.shape.distinctDecades + ' decenios. La probabilidad no cambia: ' + odds(sug.odds) + '.</p>' +
          '<p class="comodin-reason">' + esc(sug.comodinReason) + '</p>' +
          '<ul class="reason-list">' +
            sug.reasons.slice(0, 3).map(function (r) {
              return '<li><span class="reason-n">' + r.n + '</span><span>' + esc(r.text) + '</span></li>';
            }).join("") +
          '</ul>' +
          '<div class="suggest-actions">' +
            '<button type="button" class="btn btn-primary" data-action="copy-suggest">Copiar</button>' +
            '<a class="btn btn-ghost" href="#generador">Abrir generador</a>' +
          '</div>' +
        '</aside>' +
      '</div>' +
      prizePanel(last) +
      '<section class="panel panel-stars" aria-labelledby="stars-title">' +
        '<div class="panel-head">' +
          '<div>' +
            '<h2 id="stars-title">El cielo de los 41 números</h2>' +
            '<p class="panel-sub">Tamaño = frecuencia. Color = desvío respecto al azar. Selecciona un número para ver su constelación de pares.</p>' +
          '</div>' +
          '<div class="legend">' +
            '<span class="legend-item"><i class="dot dot-hot"></i>sobre el esperado</span>' +
            '<span class="legend-item"><i class="dot dot-cold"></i>bajo el esperado</span>' +
            '<span class="legend-item"><i class="dot dot-sel"></i>seleccionado</span>' +
          '</div>' +
        '</div>' +
        '<div class="stars-layout">' +
          '<div class="chart-wrap js-star-wrap">' + C.constellation(freq, pairs, sel) + '</div>' +
          '<div class="star-readout js-star-readout">' + readout + '</div>' +
        '</div>' +
      '</section>' +

      '<section class="kpi-strip" aria-label="Indicadores del rango">' +
        kpi("Sorteos analizados", fmt(freq.totalDraws), "de #" + draws[0].n + " a #" + last.n) +
        kpi("p-valor del χ²", "p = " + chi.p.toFixed(3).replace(".", ","), "χ² = " + chi.chi.toFixed(1).replace(".", ",") + " · 40 gl") +
        kpi("Suma media", shape.sumStats.mean.toFixed(1).replace(".", ","), "mediana " + shape.sumStats.median.toFixed(0)) +
        kpi("Mayor atraso", maxGap.n + " · " + maxGap.gap, "sorteos sin salir") +
      '</section>' +

      '<section class="panel panel-note">' +
        '<div class="note-icon" aria-hidden="true">i</div>' +
        '<div><h2>Qué puedes concluir —y qué no</h2>' +
        '<p>Con ' + fmt(freq.totalDraws) + ' sorteos, las diferencias de frecuencia son las que el azar produce. El contraste χ² da <strong>p = ' + chi.p.toFixed(3).replace(".", ",") + '</strong>: ' +
        (chi.p >= 0.05 ? 'no hay evidencia de un bombo sesgado en este rango.' : 'el patrón se aparta de lo esperado; conviene repetir el análisis en otro rango antes de concluir algo.') +
        ' Un atraso alto no aumenta la probabilidad del próximo sorteo: cada bola se extrae de nuevo, sin memoria.</p></div>' +
      '</section>';
  }

  function kpi(label, value, note) {
    return '<div class="kpi"><span class="mono-label">' + esc(label) + '</span><strong class="kpi-value">' + esc(value) + '</strong><span class="kpi-note">' + esc(note) + '</span></div>';
  }

  function starPrompt() {
    return '<p class="mono-label">Lectura</p>' +
      '<p class="star-big">41</p>' +
      '<p class="star-copy">Cada punto es un número. Los más grandes han salido más veces; los ámbar están sobre el esperado y los azules bajo el esperado. Elige uno para ver con quién aparece y cuánto lleva sin salir.</p>';
  }

  function starReadout(freq, pairs, n) {
    var f = freq.list[n - 1];
    var tops = S.partners(pairs, n, 5);
    return '<p class="mono-label">Número</p>' +
      '<p class="star-big">' + n + '</p>' +
      '<dl class="readout-list">' +
        '<div><dt>Apariciones</dt><dd>' + f.count + ' <span class="muted">/ esperado ' + f.expected.toFixed(1).replace(".", ",") + '</span></dd></div>' +
        '<div><dt>Desvío</dt><dd>' + delta(f.deviation) + ' <span class="muted">(' + (f.z >= 0 ? "+" : "") + f.z.toFixed(2).replace(".", ",") + ' σ)</span></dd></div>' +
        '<div><dt>Atraso</dt><dd>' + f.gap + (f.gap === 1 ? " sorteo" : " sorteos") + ' <span class="muted">· medio ' + (f.avgGap == null ? "—" : f.avgGap.toFixed(1).replace(".", ",")) + '</span></dd></div>' +
        '<div><dt>Última vez</dt><dd>' + (f.lastDate ? date(f.lastDate) : "—") + '</dd></div>' +
      '</dl>' +
      '<p class="mono-label partner-label">Aparece con</p>' +
      '<ul class="partner-list">' + tops.map(function (p) {
        return '<li><button type="button" class="partner" data-action="select-star" data-n="' + p.n + '">' + p.n + '<span>' + p.count + ' veces</span></button></li>';
      }).join("") + '</ul>' +
      '<p class="star-foot">Los pares no son una regla: son coincidencias frente a un esperado de ' + pairs.expected.toFixed(1).replace(".", ",") + '.</p>';
  }

  /* ------------------------------------------------------------------ */
  /* Frecuencias                                                         */
  /* ------------------------------------------------------------------ */

  function renderFrecuencias(draws) {
    var freq = S.frequency(draws);
    var chi = S.chiSquare(freq);
    var list = freq.list.slice();
    var key = state.freqSort, dir = state.freqDir;
    list.sort(function (a, b) {
      var va = a[key], vb = b[key];
      if (typeof va === "string") return va.localeCompare(vb) * dir;
      return (va - vb) * dir || a.n - b.n;
    });
    var arrow = function (k) {
      if (state.freqSort !== k) return '<span class="sort-mark">↕</span>';
      return '<span class="sort-mark is-on">' + (state.freqDir > 0 ? "↑" : "↓") + "</span>";
    };
    var max = freq.list.slice().sort(function (a, b) { return b.gap - a.gap; })[0];

    return '' +
      '<section class="panel">' +
        '<div class="panel-head">' +
          '<div><h2>Observado frente a esperado</h2>' +
          '<p class="panel-sub">' + fmt(freq.totalDraws) + ' sorteos · ' + fmt(freq.totalBalls) + ' bolas extraídas · esperado por número: ' + freq.expected.toFixed(1).replace(".", ",") + '</p>' +
          '<p class="chart-legend"><span><i class="dot dot-hot"></i>sobre el esperado</span><span><i class="dot dot-cold"></i>bajo el esperado</span><span><i class="dot dot-neutral"></i>dentro de lo esperado</span><span><i class="swatch-expected"></i>esperado ' + freq.expected.toFixed(1).replace(".", ",") + '</span></p></div>' +
          '<div class="stat-inline"><strong>' + chi.chi.toFixed(1).replace(".", ",") + '</strong><span>χ² · 40 gl</span></div>' +
        '</div>' +
        '<div class="chart-wrap">' + C.frequencyBars(freq, state.selected) + '</div>' +
        '<div class="prose-callout">' +
          '<strong>p = ' + chi.p.toFixed(3).replace(".", ",") + '.</strong> ' +
          (chi.p >= 0.05
            ? 'No hay evidencia de sesgo: las diferencias caben dentro de lo que produce un sorteo justo.'
            : 'El contraste es bajo. Con 41 números, un resultado así puede aparecer por azar; míralo en otro rango antes de concluir que hay sesgo.') +
        '</div>' +
      '</section>' +
      '<section class="panel">' +
        '<div class="panel-head"><div><h2>Tabla completa</h2><p class="panel-sub">Ordena por cualquier columna. El desvío en σ compara con la variación esperada.</p></div></div>' +
        '<div class="table-wrap">' +
          '<table class="data-table" id="freq-table">' +
            '<thead><tr>' +
              '<th scope="col"><button class="th-sort" data-action="sort" data-key="n">Número ' + arrow("n") + '</button></th>' +
              '<th scope="col"><button class="th-sort" data-action="sort" data-key="count">Veces ' + arrow("count") + '</button></th>' +
              '<th scope="col">Esperado</th>' +
              '<th scope="col"><button class="th-sort" data-action="sort" data-key="deviation">Desvío ' + arrow("deviation") + '</button></th>' +
              '<th scope="col"><button class="th-sort" data-action="sort" data-key="z">z ' + arrow("z") + '</button></th>' +
              '<th scope="col"><button class="th-sort" data-action="sort" data-key="gap">Atraso ' + arrow("gap") + '</button></th>' +
              '<th scope="col">Última vez</th>' +
            '</tr></thead>' +
            '<tbody>' + list.map(function (x) {
              return '<tr' + (state.selected === x.n ? ' class="is-selected"' : "") + '>' +
                '<td><button class="num-link" data-action="select-star" data-n="' + x.n + '">' + x.n + '</button></td>' +
                '<td class="num">' + x.count + '</td>' +
                '<td class="num muted">' + x.expected.toFixed(1).replace(".", ",") + '</td>' +
                '<td class="num ' + (x.deviation >= 0 ? "pos" : "neg") + '">' + delta(x.deviation) + '</td>' +
                '<td class="num">' + (x.z >= 0 ? "+" : "") + x.z.toFixed(2).replace(".", ",") + '</td>' +
                '<td class="num">' + x.gap + '</td>' +
                '<td class="muted">' + (x.lastDate ? date(x.lastDate) : "—") + '</td>' +
              '</tr>';
            }).join("") + '</tbody>' +
          '</table>' +
        '</div>' +
      '</section>';
  }

  /* ------------------------------------------------------------------ */
  /* Atrasos                                                             */
  /* ------------------------------------------------------------------ */

  function renderAtrasos(draws) {
    var freq = S.frequency(draws);
    var rows = freq.list.slice().sort(function (a, b) { return b.gap - a.gap; });
    var top = rows.slice(0, 20);

    return '' +
      '<section class="panel">' +
        '<div class="panel-head"><div><h2>Los que llevan más tiempo sin salir</h2>' +
        '<p class="panel-sub">Un atraso alto no es una deuda: la probabilidad del próximo sorteo sigue siendo 6/41 por bola.</p></div></div>' +
        '<div class="chart-wrap">' + C.gapChart(freq, state.selected, 12) + '</div>' +
      '</section>' +
      '<section class="panel">' +
        '<div class="panel-head"><div><h2>Atraso actual, medio y máximo</h2>' +
        '<p class="panel-sub">El máximo incluye el atraso actual. El medio mide los intervalos entre apariciones.</p></div></div>' +
        '<div class="table-wrap"><table class="data-table">' +
          '<thead><tr><th scope="col">Número</th><th scope="col">Atraso actual</th><th scope="col">Atraso medio</th><th scope="col">Atraso máximo</th><th scope="col">Apariciones</th><th scope="col">Última vez</th></tr></thead>' +
          '<tbody>' + top.map(function (x) {
            return '<tr' + (state.selected === x.n ? ' class="is-selected"' : "") + '>' +
              '<td><button class="num-link" data-action="select-star" data-n="' + x.n + '">' + x.n + '</button></td>' +
              '<td class="num strong">' + x.gap + '</td>' +
              '<td class="num">' + (x.avgGap == null ? "—" : x.avgGap.toFixed(1).replace(".", ",")) + '</td>' +
              '<td class="num">' + x.maxGap + '</td>' +
              '<td class="num">' + x.count + '</td>' +
              '<td class="muted">' + (x.lastDate ? date(x.lastDate) : "—") + '</td>' +
            '</tr>';
          }).join("") + '</tbody>' +
        '</table></div>' +
        '<div class="prose-callout"><strong>Lectura correcta:</strong> el atraso describe el pasado. Si el sorteo es justo, la probabilidad de que un número salga en el próximo sorteo es la misma, haya salido ayer o hace 40 sorteos.</div>' +
      '</section>';
  }

  /* ------------------------------------------------------------------ */
  /* Pares                                                               */
  /* ------------------------------------------------------------------ */

  function renderPares(draws) {
    var pairs = S.pairs(draws);
    var selected = state.pairNumber || state.selected;
    var top = pairs.list.slice(0, 20);
    var partnerList = selected ? S.partners(pairs, selected, 10) : null;

    return '' +
      '<section class="panel">' +
        '<div class="panel-head">' +
          '<div><h2>Coincidencias entre pares</h2><p class="panel-sub">Cada par tiene un esperado de ' + pairs.expected.toFixed(1).replace(".", ",") + ' apariciones. El lift es observado / esperado.</p><p class="chart-legend"><span><i class="dot dot-hot"></i>más de lo esperado</span><span><i class="dot dot-cold"></i>menos de lo esperado</span></p></div>' +
          '<label class="field"><span>Número</span><select id="pair-number"><option value="">Todos</option>' +
            S.numbers().map(function (n) { return '<option value="' + n + '"' + (selected === n ? " selected" : "") + '>' + n + '</option>'; }).join("") +
          '</select></label>' +
        '</div>' +
        '<div class="pairs-layout">' +
          '<div class="chart-wrap chart-scroll">' + C.pairMatrix(pairs, selected) + '</div>' +
          '<div class="pairs-side">' +
            (selected
              ? '<p class="mono-label">Parejas de ' + selected + '</p><ul class="partner-list is-column">' + partnerList.map(function (p) {
                  return '<li><span class="partner-static"><strong>' + p.n + '</strong><span>' + p.count + ' veces · lift ' + p.lift.toFixed(2).replace(".", ",") + '×</span></span></li>';
                }).join("") + '</ul>'
              : '<p class="mono-label">Cómo leer</p><p class="star-copy">La diagonal está vacía. Cada celda cuenta cuántas veces salieron juntos esos dos números. Un lift de 1,00× significa exactamente lo esperado; 1,20× es 20% más de lo esperado. Con 820 pares, algunos van a destacar por azar.</p>') +
          '</div>' +
        '</div>' +
      '</section>' +
      '<section class="panel">' +
        '<div class="panel-head"><div><h2>Pares más repetidos</h2><p class="panel-sub">Ordenados por apariciones conjuntas. El lift ayuda a separar volumen de sorpresa.</p></div></div>' +
        '<div class="table-wrap"><table class="data-table">' +
          '<thead><tr><th scope="col">Par</th><th scope="col">Veces</th><th scope="col">Esperado</th><th scope="col">Lift</th></tr></thead>' +
          '<tbody>' + top.map(function (p) {
            return '<tr><td><button class="num-link" data-action="select-pair" data-n="' + p.a + '">' + p.a + '</button> <span class="muted">+</span> <button class="num-link" data-action="select-pair" data-n="' + p.b + '">' + p.b + '</button></td>' +
              '<td class="num strong">' + p.count + '</td><td class="num muted">' + p.expected.toFixed(1).replace(".", ",") + '</td>' +
              '<td class="num">' + p.lift.toFixed(2).replace(".", ",") + '×</td></tr>';
          }).join("") + '</tbody>' +
        '</table></div>' +
      '</section>';
  }

  /* ------------------------------------------------------------------ */
  /* Forma                                                               */
  /* ------------------------------------------------------------------ */

  function renderForma(draws) {
    var shape = S.shape(draws);
    var latestShape = shape.latest;
    var oddsLabels = ["0", "1", "2", "3", "4", "5", "6"];
    var lowLabels = ["0", "1", "2", "3", "4", "5", "6"];
    var decadeLabels = ["1–9", "10–19", "20–29", "30–39", "40–41"];

    return '' +
      '<div class="two-col">' +
        '<section class="panel">' +
          '<div class="panel-head"><div><h2>Suma de los seis números</h2><p class="panel-sub">La media teórica es 126. La distribución observada se parece a una campana.</p></div></div>' +
          '<div class="chart-wrap">' + C.sumHistogram(shape) + '</div>' +
          '<p class="chart-note">Barra roja: último sorteo. Línea punteada: media del rango.</p>' +
          '<dl class="stat-grid">' +
            stat("Mínimo", shape.sumStats.min) + stat("Mediana", shape.sumStats.median.toFixed(0)) +
            stat("Media", shape.sumStats.mean.toFixed(1).replace(".", ",")) + stat("Máximo", shape.sumStats.max) +
            stat("P10", shape.sumStats.p10.toFixed(0)) + stat("P90", shape.sumStats.p90.toFixed(0)) +
          '</dl>' +
        '</section>' +
        '<section class="panel">' +
          '<div class="panel-head"><div><h2>Último sorteo</h2><p class="panel-sub">Su forma frente a lo típico.</p></div></div>' +
          '<div class="latest-shape">' +
            '<div><span class="mono-label">Suma</span><strong>' + latestShape.sum + '</strong><span class="muted">media ' + shape.sumStats.mean.toFixed(0) + '</span></div>' +
            '<div><span class="mono-label">Pares / impares</span><strong>' + latestShape.odd + " / " + latestShape.even + '</strong><span class="muted">lo típico: 3 / 3</span></div>' +
            '<div><span class="mono-label">Bajos / altos</span><strong>' + latestShape.low + " / " + latestShape.high + '</strong><span class="muted">1–20 / 21–41</span></div>' +
            '<div><span class="mono-label">Decenios</span><strong>' + latestShape.distinctDecades + '</strong><span class="muted">distintos</span></div>' +
            '<div><span class="mono-label">Consecutivos</span><strong>' + latestShape.consec + '</strong><span class="muted">pares seguidos</span></div>' +
          '</div>' +
          '<div class="prose-callout"><strong>Entropía:</strong> ' + shape.entropy.toFixed(2).replace(".", ",") + ' de ' + shape.entropyMax.toFixed(2).replace(".", ",") + ' bits (' + pct(shape.entropy / shape.entropyMax, 1) + ' del máximo). Un valor alto indica un reparto parejo entre los 41 números.</div>' +
        '</section>' +
      '</div>' +
      '<div class="two-col">' +
        '<section class="panel">' +
          '<div class="panel-head"><div><h2>Pares e impares</h2><p class="panel-sub">Cuántos números pares salieron en cada sorteo.</p></div></div>' +
          '<div class="chart-wrap">' + C.categoryBars(oddsLabels, shape.oddDist, latestShape ? latestShape.odd : -1, "Distribución de números pares por sorteo") + '</div>' +
          '<p class="chart-note">Barra roja: último sorteo.</p>' +
        '</section>' +
        '<section class="panel">' +
          '<div class="panel-head"><div><h2>Bajos y altos</h2><p class="panel-sub">Bajos: 1–20. Altos: 21–41.</p></div></div>' +
          '<div class="chart-wrap">' + C.categoryBars(lowLabels, shape.lowDist, latestShape ? latestShape.low : -1, "Distribución de números bajos por sorteo") + '</div>' +
          '<p class="chart-note">Barra roja: último sorteo.</p>' +
        '</section>' +
      '</div>' +
      '<section class="panel">' +
        '<div class="panel-head"><div><h2>Reparto por decenios</h2><p class="panel-sub">Total de bolas en cada tramo. El tramo 40–41 tiene solo dos números, así que su conteo bajo es normal.</p></div></div>' +
        '<div class="chart-wrap">' + C.categoryBars(decadeLabels, shape.decadeTotals, latestShape ? latestShape.decades.indexOf(Math.max.apply(null, latestShape.decades)) : -1, "Reparto de bolas por decenio") + '</div>' +
        '<p class="chart-note">Barra roja: el decenio con más bolas en el último sorteo.</p>' +
        '<div class="prose-callout"><strong>No hay una forma “ganadora”.</strong> Una suma de 126 no es más probable que una de 100; solo hay muchas más combinaciones que suman 126. Eso es lo que muestra la campana.</div>' +
      '</section>';
  }

  function stat(label, value) {
    return '<div><dt>' + esc(label) + '</dt><dd>' + esc(value) + '</dd></div>';
  }

  /* ------------------------------------------------------------------ */
  /* Historial                                                           */
  /* ------------------------------------------------------------------ */

  function filterHistory(draws) {
    var q = state.histQuery.trim();
    if (!q) return draws.slice().reverse();
    var num = parseInt(q, 10);
    if (isFinite(num) && num >= 1 && num <= 41) {
      return draws.filter(function (d) { return d.x.indexOf(num) !== -1; }).reverse();
    }
    return draws.filter(function (d) {
      return String(d.n).indexOf(q) !== -1 || d.d.indexOf(q) !== -1;
    }).reverse();
  }

  function renderHistorial(draws) {
    var list = filterHistory(draws);
    var shown = list.slice(0, state.histLimit);
    var total = list.length;

    return '' +
      '<section class="panel">' +
        '<div class="panel-head">' +
          '<div><h2>Buscar en el historial</h2><p class="panel-sub">Escribe un número (1–41), un sorteo o una fecha (AAAA-MM-DD).</p></div>' +
          '<div class="search-wrap">' +
            '<input id="hist-search" type="search" inputmode="search" placeholder="7, 5506 o 2026-12-08" value="' + esc(state.histQuery) + '" aria-label="Buscar sorteo o número">' +
            (state.histQuery ? '<button type="button" class="btn btn-ghost btn-sm" data-action="clear-search">Limpiar</button>' : "") +
          '</div>' +
        '</div>' +
        '<p class="result-count" id="hist-count">' + (total ? (total === 1 ? "1 sorteo" : fmt(total) + " sorteos") : "Sin resultados") + '</p>' +
        '<div id="hist-table-wrap">' + historyTable(shown, total) + '</div>' +
      '</section>';
  }

  function historyTable(shown, total) {
    if (!shown.length) {
      return '<div class="empty-inline"><p>No hay sorteos que coincidan.</p><button type="button" class="btn btn-ghost" data-action="clear-search">Limpiar búsqueda</button></div>';
    }
    return '<div class="table-wrap"><table class="data-table history-table">' +
      '<thead><tr><th scope="col">Sorteo</th><th scope="col">Fecha</th><th scope="col">Números</th><th scope="col">Comodín</th><th scope="col">Suma</th><th scope="col">Pares</th></tr></thead>' +
      '<tbody>' + shown.map(function (d) {
        var sh = S.comboShape(d.x);
        return '<tr><td class="num strong">#' + d.n + '</td><td class="muted">' + date(d.d) + '</td>' +
          '<td>' + ballRow(d.x, null, true) + '</td><td class="num">' + (d.c == null ? "—" : d.c) + '</td>' +
          '<td class="num">' + sh.sum + '</td><td class="num">' + sh.odd + ' / ' + sh.even + '</td></tr>';
      }).join("") + '</tbody></table></div>' +
      (total > shown.length ? '<div class="more-wrap"><button type="button" class="btn btn-ghost" data-action="more">Mostrar ' + Math.min(60, total - shown.length) + ' más</button><span class="muted">' + fmt(shown.length) + ' de ' + fmt(total) + '</span></div>' : "");
  }

  /* ------------------------------------------------------------------ */
  /* Generador                                                           */
  /* ------------------------------------------------------------------ */

  function ensureGenerated(draws) {
    if (state.genResults.length) return;
    state.genResults = generateSet(draws);
  }

  function generateSet(draws) {
    var seed = state.genSeed || (latest() ? latest().n : 1);
    var out = [];
    for (var i = 0; i < 3; i++) {
      out.push(S.suggest(draws, {
        strategy: state.genStrategy,
        seed: seed + i * 977,
        exclude: state.exclude,
        avoid: out.map(function (r) { return r.numbers; }),
        comodinOffset: i
      }));
    }
    return out;
  }

  function renderGenerador(draws) {
    ensureGenerated(draws);
    var results = state.genResults;
    var first = results[0];
    var back = S.backtestCombo(first.numbers, draws, 100);
    var hot = S.backtestHot(draws, 200, 100);

    return '' +
      '<section class="panel gen-controls">' +
        '<div class="panel-head"><div><h2>Reglas de la búsqueda</h2><p class="panel-sub">El motor genera miles de combinaciones y se queda con las que mejor cubren el tablero. No cambia las odds.</p></div></div>' +
        '<div class="control-row">' +
          '<label class="field"><span>Estrategia</span><select id="gen-strategy">' +
            '<option value="cobertura"' + (state.genStrategy === "cobertura" ? " selected" : "") + '>Cobertura equilibrada</option>' +
            '<option value="calientes"' + (state.genStrategy === "calientes" ? " selected" : "") + '>Más frecuentes</option>' +
            '<option value="frios"' + (state.genStrategy === "frios" ? " selected" : "") + '>Más atrasados</option>' +
            '<option value="mixta"' + (state.genStrategy === "mixta" ? " selected" : "") + '>Mixta: 3 y 3</option>' +
          '</select></label>' +
          '<div class="field field-grow"><span>Excluir números <em class="muted">(toca para excluir)</em></span>' +
            '<div class="chip-grid">' + S.numbers().map(function (n) {
              return chip(n, state.exclude.indexOf(n) !== -1, "exclude");
            }).join("") + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="gen-actions">' +
          '<button type="button" class="btn btn-primary" data-action="generate">Generar 3 combinaciones</button>' +
          '<button type="button" class="btn btn-ghost" data-action="clear-exclude">Limpiar exclusiones</button>' +
          '<span class="muted">' + (state.exclude.length ? state.exclude.length + " excluidos" : "Sin exclusiones") + '</span>' +
        '</div>' +
      '</section>' +

      '<div class="gen-results">' + results.map(function (r, i) {
        return '<article class="panel gen-card">' +
          '<div class="gen-card-head"><span class="mono-label">Opción ' + (i + 1) + '</span>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-action="copy-combo" data-i="' + i + '">Copiar</button></div>' +
          ballRow(r.numbers, r.comodin, true) +
          '<dl class="mini-stats">' +
            '<div><dt>Suma</dt><dd>' + r.shape.sum + '</dd></div>' +
            '<div><dt>Pares</dt><dd>' + r.shape.odd + '/' + r.shape.even + '</dd></div>' +
            '<div><dt>Decenios</dt><dd>' + r.shape.distinctDecades + '</dd></div>' +
          '</dl>' +
          '<ul class="reason-list is-tight">' + r.reasons.slice(0, 4).map(function (x) {
            return '<li><span class="reason-n">' + x.n + '</span><span>' + esc(x.text) + '</span></li>';
          }).join("") + '</ul>' +
          '<p class="odds-line">Probabilidad: ' + odds(r.odds) + ' · igual que cualquier otra combinación.</p>' +
        '</article>';
      }).join("") + '</div>' +

      '<div class="two-col">' +
        '<section class="panel">' +
          '<div class="panel-head"><div><h2>Si hubieras jugado la opción 1</h2><p class="panel-sub">Aciertos en los últimos 100 sorteos del rango.</p></div></div>' +
          '<div class="hits">' +
            back.dist.map(function (c, k) {
              var w = back.draws ? (c / back.draws) * 100 : 0;
              return '<div class="hit-row"><span class="hit-k">' + k + (k === 1 ? " acierto" : " aciertos") + '</span><span class="hit-bar"><i style="width:' + w.toFixed(1) + '%"></i></span><span class="hit-c">' + c + '</span></div>';
            }).join("") +
          '</div>' +
          '<p class="prose-callout">Media: <strong>' + back.mean.toFixed(2).replace(".", ",") + '</strong> aciertos por sorteo. El valor esperado de cualquier ticket de 6 números es <strong>' + back.expected.toFixed(2).replace(".", ",") + '</strong>. La diferencia es ruido, no una ventaja.</p>' +
        '</section>' +
        '<section class="panel">' +
          '<div class="panel-head"><div><h2>La estrategia “calientes”, medida</h2><p class="panel-sub">Elegir los 6 más frecuentes de los 100 sorteos previos, aplicado a los últimos 200.</p></div></div>' +
          '<div class="compare">' +
            '<div><span class="mono-label">Estrategia caliente</span><strong>' + hot.mean.toFixed(2).replace(".", ",") + '</strong><span>aciertos / sorteo</span></div>' +
            '<div><span class="mono-label">Azar esperado</span><strong>' + hot.expected.toFixed(2).replace(".", ",") + '</strong><span>aciertos / sorteo</span></div>' +
          '</div>' +
          '<p class="prose-callout">La estrategia no supera al azar de forma sostenida. Sirve para explorar el historial, no para predecir.</p>' +
        '</section>' +
      '</div>' +

      '<section class="panel panel-note"><div class="note-icon" aria-hidden="true">+18</div><div><h2>Juego responsable</h2>' +
      '<p>Ninguna combinación aumenta tu probabilidad de ganar. Este generador optimiza cobertura y reduce el riesgo de compartir un premio con muchas personas (evita cumpleaños y secuencias obvias). Juega solo lo que puedas perder.</p></div></section>';
  }

  /* ------------------------------------------------------------------ */
  /* Probabilidades                                                      */
  /* ------------------------------------------------------------------ */

  function probPct(p) {
    if (p == null) return "—";
    var v = p * 100;
    return (v < 0.0001 ? v.toFixed(6) : v.toFixed(4)).replace(".", ",") + "%";
  }

  function renderProbabilidades(draws) {
    var pt = S.probabilityTable();
    var rows = pt.rows;
    var latestDraw = draws[draws.length - 1];

    return '' +
      '<div class="prob-grid">' +
        '<section class="panel panel-prob">' +
          '<div class="panel-head"><div><h2>Las cuentas exactas</h2><p class="panel-sub">6 números de 41. Las odds no dependen del historial ni de la estrategia.</p></div></div>' +
          '<div class="prob-hero"><strong>' + odds(1 / pt.total) + '</strong><span>de acertar los 6 números</span></div>' +
          '<div class="table-wrap"><table class="data-table">' +
            '<thead><tr><th scope="col">Aciertos</th><th scope="col">Combinaciones</th><th scope="col">Probabilidad</th><th scope="col">1 en</th><th scope="col">+ comodín</th><th scope="col">1 en (comodín)</th></tr></thead>' +
            '<tbody>' + rows.map(function (r) {
              return '<tr><td class="num strong">' + r.k + ' de 6</td>' +
                '<td class="num">' + fmt(r.ways) + '</td>' +
                '<td class="num">' + probPct(r.p) + '</td>' +
                '<td class="num">' + odds(r.p) + '</td>' +
                '<td class="num">' + probPct(r.pComodin) + '</td>' +
                '<td class="num">' + (r.oddsComodin === Infinity ? "—" : odds(r.pComodin)) + '</td></tr>';
            }).join("") + '</tbody>' +
          '</table></div>' +
          '<p class="prose-callout">El comodín solo entra cuando aciertas entre 1 y 5 números: reemplaza uno de los que no acertaste. Por eso “5 + comodín” es más probable que “6”, pero mucho menos que “5”.</p>' +
        '</section>' +
        '<aside class="panel">' +
          '<div class="panel-head"><div><h2>Cómo se calcula</h2></div></div>' +
          '<div class="panel-body">' +
          '<p class="prose">Hay <strong>' + fmt(pt.total) + '</strong> combinaciones posibles de 6 números entre 41. Si aciertas <strong>k</strong>, eliges k de los 6 sorteados y 6−k de los 35 no sorteados:</p>' +
          '<pre class="formula">P(k) = C(6,k) · C(35,6−k) / C(41,6)</pre>' +
          '<p class="prose">El comodín es una séptima bola. Si te faltan 6−k números, la probabilidad de que el comodín coincida con uno de ellos es (6−k)/35.</p>' +
          '<div class="divider"></div>' +
          '<dl class="readout-list">' +
            '<div><dt>Al menos 2 aciertos</dt><dd>' + pct(pt.atLeast2, 2) + ' <span class="muted">(' + odds(pt.atLeast2) + ')</span></dd></div>' +
            '<div><dt>Al menos 1 acierto</dt><dd>' + pct(pt.atLeast1, 2) + ' <span class="muted">(' + odds(pt.atLeast1) + ')</span></dd></div>' +
            '<div><dt>Aciertos esperados</dt><dd>6 × 6/41 = <strong>0,88</strong></dd></div>' +
            '<div><dt>Sorteos analizados</dt><dd>' + fmt(draws.length) + ' · último #' + latestDraw.n + '</dd></div>' +
          '</dl>' +
          '</div>' +
        '</aside>' +
      '</div>' +

      '<section class="panel panel-note">' +
        '<div class="note-icon" aria-hidden="true">i</div>' +
        '<div><h2>El mito del número caliente</h2>' +
        '<p>Si el sorteo es justo, cada bola tiene la misma probabilidad en cada extracción y los sorteos no se influyen entre sí. Que un número haya salido 40 veces más en 10 años no lo hace más probable mañana: es la diferencia normal entre una muestra y su esperado. Lo que sí puedes elegir es <strong>qué combinación jugar</strong>: evitar cumpleaños, secuencias y patrones populares reduce el riesgo de repartir el premio, no la probabilidad de acertar.</p></div>' +
      '</section>' +

      '<section class="panel">' +
        '<div class="panel-head"><div><h2>Riesgo de compartir pozo</h2><p class="panel-sub">No cambia tus odds; cambia cuánto te llevas si ganas.</p></div></div>' +
        '<div class="share-grid">' +
          '<div><span class="mono-label">Evita</span><p>Combinaciones 1–31 (cumpleaños), secuencias como 1-2-3-4-5-6, y los mismos números de la lotería de la semana pasada.</p></div>' +
          '<div><span class="mono-label">Prefiere</span><p>Mezcla decenios, incluye números altos y no concentres todo en el rango de fechas. El generador ya lo hace.</p></div>' +
          '<div><span class="mono-label">Recuerda</span><p>El pozo se reparte entre los ganadores de la categoría. Elegir números poco populares no te hace ganar más seguido, pero puede mejorar el monto si ganas.</p></div>' +
        '</div>' +
      '</section>';
  }

  /* ------------------------------------------------------------------ */
  /* Eventos                                                             */
  /* ------------------------------------------------------------------ */

  function currentSuggest() {
    var draws = filtered();
    return S.suggest(draws, { strategy: "cobertura", seed: state.genSeed || (latest() ? latest().n : 1) });
  }

  function copyText(text, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg); }, function () { fallbackCopy(text, okMsg); });
    } else {
      fallbackCopy(text, okMsg);
    }
  }

  function fallbackCopy(text, okMsg) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); toast(okMsg); } catch (e) { toast("No se pudo copiar"); }
    document.body.removeChild(ta);
  }

  function updateCountdown() {
    var el = document.querySelector("[data-countdown]");
    if (!el) return;
    var next = S.nextDraw(new Date());
    if (!next) { el.textContent = "—"; return; }
    var diff = next.utc.getTime() - Date.now();
    if (diff <= 0) { el.textContent = "sorteo en curso"; return; }
    var d = Math.floor(diff / 86400000);
    var h = Math.floor((diff % 86400000) / 3600000);
    var m = Math.floor((diff % 3600000) / 60000);
    var s = Math.floor((diff % 60000) / 1000);
    el.textContent = d + "d " + String(h).padStart(2, "0") + "h " + String(m).padStart(2, "0") + "m " + String(s).padStart(2, "0") + "s";
  }

  document.addEventListener("click", function (ev) {
    var t = ev.target.closest("[data-action]");
    var star = ev.target.closest(".chart-stars .star");
    if (star) {
      var n = parseInt(star.getAttribute("data-n"), 10);
      if (n >= 1 && n <= 41) { selectStar(n); return; }
    }
    if (!t) return;
    var action = t.getAttribute("data-action");
    var n = parseInt(t.getAttribute("data-n"), 10);

    if (action === "regen") {
      state.genSeed = Date.now() % 100000;
      render();
    } else if (action === "select-star" || action === "select-pair") {
      if (!isNaN(n)) {
        selectStar(n);
        if (state.view === "pares") {
          state.pairNumber = n;
          render();
        }
      }
    } else if (action === "sort") {
      var key = t.getAttribute("data-key");
      if (state.freqSort === key) {
        state.freqDir *= -1;
      } else {
        state.freqSort = key;
        state.freqDir = key === "n" ? 1 : -1;
      }
      render();
    } else if (action === "copy-suggest") {
      var sug = currentSuggest();
      copyText(sug.numbers.join(" - ") + "  |  comodín: " + sug.comodin, "Combinación copiada");
    } else if (action === "copy-combo") {
      var i = parseInt(t.getAttribute("data-i"), 10);
      var r = state.genResults[i];
      if (r) copyText(r.numbers.join(" - ") + "  |  comodín: " + r.comodin, "Combinación copiada");
    } else if (action === "more") {
      state.histLimit += 60;
      render();
    } else if (action === "clear-search") {
      state.histQuery = "";
      state.histLimit = 60;
      render();
    } else if (action === "exclude") {
      if (!isNaN(n)) {
        var idx = state.exclude.indexOf(n);
        if (idx === -1) {
          if (state.exclude.length >= 35) {
            toast("Deja al menos 6 números disponibles");
            return;
          }
          state.exclude.push(n);
        } else {
          state.exclude.splice(idx, 1);
        }
        state.genResults = [];
        render();
      }
    } else if (action === "clear-exclude") {
      state.exclude = [];
      state.genResults = [];
      render();
    } else if (action === "generate") {
      var draws = filtered();
      state.genSeed = Date.now() % 100000;
      state.genResults = generateSet(draws);
      render();
    }
  });

  document.addEventListener("keydown", function (ev) {
    if ((ev.key === "Enter" || ev.key === " ") && ev.target.classList && ev.target.classList.contains("star")) {
      ev.preventDefault();
      var n = parseInt(ev.target.getAttribute("data-n"), 10);
      if (n) selectStar(n);
    }
  });

  document.addEventListener("change", function (ev) {
    if (ev.target.id === "range-select") {
      state.range = ev.target.value;
      state.genResults = [];
      render();
    } else if (ev.target.id === "pair-number") {
      state.pairNumber = ev.target.value ? parseInt(ev.target.value, 10) : null;
      state.selected = state.pairNumber;
      render();
    } else if (ev.target.id === "gen-strategy") {
      state.genStrategy = ev.target.value;
      state.genResults = [];
      render();
    }
  });

  var searchTimer = null;
  document.addEventListener("input", function (ev) {
    if (ev.target.id === "hist-search") {
      clearTimeout(searchTimer);
      var value = ev.target.value;
      searchTimer = setTimeout(function () {
        state.histQuery = value;
        state.histLimit = 60;
        var list = filterHistory(filtered());
        var shown = list.slice(0, state.histLimit);
        var wrap = $("#hist-table-wrap");
        if (wrap) wrap.innerHTML = historyTable(shown, list.length);
        var count = $("#hist-count");
        if (count) count.textContent = list.length ? (list.length === 1 ? "1 sorteo" : fmt(list.length) + " sorteos") : "Sin resultados";
      }, 140);
    }
  });

  function selectStar(n) {
    state.selected = state.selected === n ? null : n;
    if (state.view === "resumen") {
      var draws = filtered();
      var freq = S.frequency(draws);
      var pairs = S.pairs(draws);
      var wrap = $(".js-star-wrap");
      var readout = $(".js-star-readout");
      var scrollLeft = wrap ? wrap.scrollLeft : 0;
      if (wrap) wrap.innerHTML = C.constellation(freq, pairs, state.selected);
      if (wrap) wrap.scrollLeft = scrollLeft;
      if (readout) readout.innerHTML = state.selected ? starReadout(freq, pairs, state.selected) : starPrompt();
    } else {
      render();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Tema                                                                */
  /* ------------------------------------------------------------------ */

  var THEME_KEY = "loto-theme";
  var THEME_COLOR = { dark: "#060B16", light: "#F4F1E9" };

  function currentTheme() {
    return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
    syncThemeButton();
    var meta = $("#meta-theme-color");
    if (meta) meta.setAttribute("content", THEME_COLOR[theme]);
  }

  function syncThemeButton() {
    var btn = $("#theme-toggle");
    if (!btn) return;
    var light = currentTheme() === "light";
    btn.setAttribute("aria-pressed", light ? "true" : "false");
    btn.title = light ? "Activar tema oscuro" : "Activar tema claro";
  }

  /* ------------------------------------------------------------------ */
  /* Cola de respaldo (Worker)                                           */
  /* ------------------------------------------------------------------ */

  /**
   * Fusiona los sorteos que el Worker guardó en KV cuando GitHub Actions
   * todavía no ha actualizado data/draws.js. Si el archivo ya los trae,
   * no se duplica nada.
   */
  function mergeTail(payload) {
    var tail = payload && payload.draws;
    if (!tail || !tail.length || !DATA.length) return;
    var seen = {};
    DATA.forEach(function (d) { seen[d.n] = 1; });
    var added = 0;
    tail.forEach(function (d) {
      if (!d || !d.n || seen[d.n]) return;
      if (!Array.isArray(d.x) || d.x.length !== 6) return;
      DATA.push({
        n: d.n,
        d: d.d,
        x: d.x,
        c: d.c == null ? null : d.c,
        p: Array.isArray(d.p) ? d.p : undefined
      });
      seen[d.n] = 1;
      added++;
    });
    if (!added) return;
    DATA.sort(function (a, b) { return a.n - b.n; });
    var last = DATA[DATA.length - 1];
    META.total = DATA.length;
    META.last_draw = last.n;
    META.last_date = last.d;
    if (payload.updated) META.fetched_at = payload.updated;
  }

  /* ------------------------------------------------------------------ */
  /* Arranque                                                            */
  /* ------------------------------------------------------------------ */

  function boot() {
    syncThemeButton();
    if (!DATA.length) {
      $("#main").innerHTML = emptyState();
      return;
    }
    var metaUpdated = $("#meta-updated");
    if (metaUpdated) {
      metaUpdated.textContent = META.fetched_at ? META.fetched_at.slice(0, 10) : "—";
      metaUpdated.title = "Última actualización de los datos";
    }
    var metaSource = $("#meta-source");
    if (metaSource && META.total) metaSource.textContent = "#" + META.first_draw + "–#" + META.last_draw + " · " + fmt(META.total) + " sorteos";

    var hash = (location.hash || "").replace("#", "");
    var initial = VIEWS[hash] ? hash : "resumen";
    setView(initial, false);

    window.addEventListener("hashchange", function () {
      var v = (location.hash || "").replace("#", "");
      if (VIEWS[v] && v !== state.view) setView(v, false);
    });

    var themeBtn = $("#theme-toggle");
    if (themeBtn) {
      themeBtn.addEventListener("click", function () {
        applyTheme(currentTheme() === "light" ? "dark" : "light");
      });
    }

    setInterval(updateCountdown, 1000);
    updateCountdown();
  }

  function start() {
    var launched = false;
    function go() {
      if (launched) return;
      launched = true;
      boot();
    }

    var timer = setTimeout(go, 1500);
    if (!window.fetch) {
      go();
      return;
    }
    fetch("/api/tail")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (payload) { mergeTail(payload); })
      .catch(function () {})
      .then(function () { clearTimeout(timer); go(); });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
