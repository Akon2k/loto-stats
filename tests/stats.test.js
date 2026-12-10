"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const S = require("../js/stats.js");

const dataPath = path.join(__dirname, "..", "data", "draws.json");
const payload = JSON.parse(fs.readFileSync(dataPath, "utf8"));
const draws = payload.draws;
const N = draws.length;

test("datos: cobertura oficial y orden", () => {
  assert.ok(N > 1500, "se esperan más de 1500 sorteos, hay " + N);
  assert.equal(draws[0].n, 3803);
  assert.equal(draws[0].d, "2016-01-03");
  assert.ok(draws[N - 1].n >= 5514, "el último sorteo debe ser 5514 o posterior");
  assert.equal(payload.meta.total, N);
  for (let i = 1; i < N; i++) {
    assert.ok(draws[i].n > draws[i - 1].n, "sorteos desordenados en " + draws[i].n);
    assert.ok(draws[i].d >= draws[i - 1].d, "fechas desordenadas en " + draws[i].n);
  }
});

test("datos: cada sorteo tiene 6 números válidos y comodín", () => {
  for (const d of draws) {
    assert.equal(new Set(d.x).size, 6, "números repetidos en #" + d.n);
    assert.ok(d.x.every((n) => Number.isInteger(n) && n >= 1 && n <= 41), "número fuera de rango en #" + d.n);
    assert.ok(d.c == null || (Number.isInteger(d.c) && d.c >= 1 && d.c <= 41), "comodín inválido en #" + d.n);
    assert.match(d.d, /^\d{4}-\d{2}-\d{2}$/);
  }
});

test("frecuencias: suman exactamente 6 por sorteo", () => {
  const f = S.frequency(draws);
  assert.equal(f.totalDraws, N);
  assert.equal(f.totalBalls, N * 6);
  assert.equal(f.list.length, 41);
  const total = f.list.reduce((s, x) => s + x.count, 0);
  assert.equal(total, N * 6);
  assert.ok(Math.abs(f.expected - (N * 6) / 41) < 1e-9);
  assert.ok(f.list.every((x) => x.gap >= 0 && x.gap <= N));
});

test("chi-cuadrado: rango válido y p-valor interpretable", () => {
  const f = S.frequency(draws);
  const chi = S.chiSquare(f);
  assert.equal(chi.df, 40);
  assert.ok(chi.chi > 0);
  assert.ok(chi.p >= 0 && chi.p <= 1);
});

test("pares: cada sorteo aporta 15 pares únicos", () => {
  const p = S.pairs(draws);
  assert.equal(p.list.length, (41 * 40) / 2);
  const total = p.list.reduce((s, x) => s + x.count, 0);
  assert.equal(total, N * 15);
  for (let i = 1; i <= 41; i++) {
    for (let j = 1; j <= 41; j++) {
      if (i === j) continue;
      assert.equal(p.matrix[i][j], p.matrix[j][i], "matriz asimétrica " + i + "," + j);
    }
  }
});

test("probabilidades: la tabla cierra con el complemento", () => {
  const pt = S.probabilityTable();
  assert.equal(pt.total, 4496388);
  assert.equal(pt.rows.length, 6);
  assert.equal(pt.rows[0].k, 6);
  assert.equal(pt.rows[0].ways, 1);
  assert.ok(Math.abs(pt.rows[0].p - 1 / 4496388) < 1e-15);
  const p0 = S.combinations(35, 6) / 4496388;
  const sum = pt.rows.reduce((s, r) => s + r.p, 0) + p0;
  assert.ok(Math.abs(sum - 1) < 1e-12, "las probabilidades no suman 1: " + sum);
  assert.ok(pt.atLeast1 > pt.atLeast2);
  assert.ok(pt.atLeast2 > 0 && pt.atLeast2 < 1);
  assert.match(S.formatOdds(1 / pt.total), /4\.496\.388/);
});

test("sugerencia: 6 números únicos, válidos y sin excluidos", () => {
  const exclude = [1, 2, 3];
  const sug = S.suggest(draws, { strategy: "cobertura", seed: 12345, exclude });
  assert.equal(sug.numbers.length, 6);
  assert.equal(new Set(sug.numbers).size, 6);
  assert.ok(sug.numbers.every((n) => n >= 1 && n <= 41 && !exclude.includes(n)));
  assert.ok(sug.numbers.every((n) => !sug.comodin || n !== sug.comodin));
  assert.ok(sug.comodin >= 1 && sug.comodin <= 41);
  assert.equal(sug.reasons.length, 6);
});

test("próximo sorteo: siempre martes, jueves o domingo a las 21:00 de Chile", () => {
  const cases = [
    ["2026-12-10T12:00:00Z", "jueves"],
    ["2026-12-14T02:00:00Z", "martes"],
    ["2026-12-16T01:00:00Z", "jueves"],
  ];
  for (const [iso, expected] of cases) {
    const next = S.nextDraw(new Date(iso));
    assert.ok(next, "sin próximo sorteo para " + iso);
    assert.equal(next.weekday, expected);
    const chile = new Intl.DateTimeFormat("en-GB", {
      timeZone: "America/Santiago",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      weekday: "long",
    }).format(next.utc);
    assert.match(chile, /21:00/);
    assert.ok(next.utc.getTime() > new Date(iso).getTime());
  }
});

test("backtest: la distribución cubre la muestra y el azar manda", () => {
  const sug = S.suggest(draws, { strategy: "cobertura", seed: 7 });
  const back = S.backtestCombo(sug.numbers, draws, 100);
  assert.equal(back.draws, 100);
  assert.equal(back.dist.reduce((s, x) => s + x, 0), 100);
  assert.ok(back.mean >= 0 && back.mean <= 6);
  assert.ok(Math.abs(back.expected - 36 / 41) < 1e-12);
  const hot = S.backtestHot(draws, 200, 100);
  assert.ok(hot.draws > 0 && hot.draws <= 200);
  assert.ok(hot.mean >= 0 && hot.mean <= 6);
});
