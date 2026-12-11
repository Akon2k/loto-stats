/*
 * _worker.js — Worker del sitio Loto Stats.
 *
 * Sirve los assets estáticos, redirige la raíz de kamus.site al subdominio y
 * mantiene una capa de respaldo para los sorteos recién publicados:
 *
 *   - Un cron cada 15 minutos consulta la API oficial de Polla y guarda en KV
 *     los sorteos posteriores al último que está en data/draws.js.
 *   - GET /api/tail entrega esos sorteos y el navegador los fusiona antes de
 *     pintar la página.
 *
 * GitHub Actions sigue siendo la fuente del historial versionado; esta capa
 * solo evita que el sitio quede atrasado si el cron de GitHub se retrasa.
 */

const API_URL = "https://www.polla.cl/es/get/draw/results";
const GAME_ID = "5271";
const MAIN_COUNT = 6;
const MAX_DRAWS = 41;
const TAIL_KEY = "tail";
const LAST_KEY = "last_draw";
const CHILE_TZ = "America/Santiago";

const API_HEADERS = {
  "user-agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
  accept: "application/json, text/javascript, */*; q=0.01",
  "accept-language": "es-CL,es;q=0.9,en;q=0.8",
  "content-type": "application/json; charset=utf-8",
  origin: "https://www.polla.cl",
  referer: "https://www.polla.cl/es/view/resultados",
  "x-requested-with": "XMLHttpRequest",
};

const dateFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: CHILE_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Montos de las 8 categorías del Loto: [ganadores, premio, acumulado?]. */
export function parsePrizes(payload) {
  const prizes = payload?.prizes || [];
  const byCat = {};
  for (const item of prizes) {
    const cid = item?.id?.categoryCd;
    if (!Number.isInteger(cid) || cid < 1 || cid > 8) continue;
    const winners = Number(item.winners) || 0;
    const divident = Number(item.divident) || 0;
    const jackpot = Number(item.jackpot) || 0;
    byCat[cid] = jackpot > 0 ? [winners, divident, jackpot] : [winners, divident];
  }
  if (Object.keys(byCat).length < 8) return null;
  const out = [];
  for (let i = 1; i <= 8; i++) out.push(byCat[i]);
  return out;
}

/** Extrae {n,d,x,c} del JSON oficial. Devuelve null si no hay números. */
export function parseDraw(payload) {
  if (!payload) return null;
  const results = payload.results || [];
  if (results.length < MAIN_COUNT) return null;

  const ordered = results
    .slice()
    .sort((a, b) => (a.order || 0) - (b.order || 0))
    .filter((r) => r.number !== null && r.number !== "");

  const main = ordered.slice(0, MAIN_COUNT).map((r) => Number(r.number));
  let comodin = ordered.length > MAIN_COUNT ? Number(ordered[MAIN_COUNT].number) : null;

  if (main.length !== MAIN_COUNT || new Set(main).size !== MAIN_COUNT) return null;
  if (main.some((v) => !Number.isInteger(v) || v < 1 || v > MAX_DRAWS)) return null;
  if (comodin !== null && (!Number.isInteger(comodin) || comodin < 1 || comodin > MAX_DRAWS)) {
    comodin = null;
  }

  const ms = Number(payload.drawDate);
  if (!ms) return null;

  // drawDate es medianoche UTC del día siguiente al sorteo local.
  const date = dateFmt.format(new Date(ms));

  const n = Number(payload.drawNumber) || 0;
  if (n <= 0) return null;

  const draw = { n, d: date, x: main.sort((a, b) => a - b), c: comodin };
  const prizes = parsePrizes(payload);
  if (prizes) draw.p = prizes;
  return draw;
}

async function fetchDraw(n) {
  try {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: API_HEADERS,
      body: JSON.stringify({ gameId: GAME_ID, drawId: n }),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;
    return parseDraw(await res.json());
  } catch {
    return null;
  }
}

async function baseLastDraw(env) {
  try {
    const res = await env.ASSETS.fetch(new Request("https://loto.kamus.site/data/draws.json"));
    if (!res.ok) return 0;
    const data = await res.json();
    return Number(data?.meta?.last_draw) || 0;
  } catch {
    return 0;
  }
}

async function readTail(env) {
  try {
    const { value, metadata } = await env.DRAWS.getWithMetadata(TAIL_KEY, "json");
    return {
      draws: Array.isArray(value) ? value : [],
      updated: metadata?.updated || null,
    };
  } catch {
    return { draws: [], updated: null };
  }
}

/** Consulta los sorteos que faltan y deja la cola en KV. */
export async function updateTail(env) {
  const baseLast = await baseLastDraw(env);
  const tail = (await readTail(env)).draws;
  const storedLast = Number(await env.DRAWS.get(LAST_KEY)) || 0;
  const tailLast = tail.reduce((max, d) => Math.max(max, d.n), 0);
  const last = Math.max(baseLast, storedLast, tailLast);

  const found = [];
  for (let n = last + 1; n <= last + 4; n++) {
    const draw = await fetchDraw(n);
    if (draw && draw.n === n) found.push(draw);
  }

  const merged = tail
    .concat(found)
    .filter((d) => d && d.n > baseLast)
    .reduce((acc, d) => {
      if (!acc.some((x) => x.n === d.n)) acc.push(d);
      return acc;
    }, [])
    .sort((a, b) => a.n - b.n);

  const updated = new Date().toISOString();
  await env.DRAWS.put(TAIL_KEY, JSON.stringify(merged), { metadata: { updated } });
  await env.DRAWS.put(LAST_KEY, String(Math.max(last, ...found.map((d) => d.n))));

  return { baseLast, last, added: found.length, tail: merged.length, updated };
}

function json(body, maxAge) {
  return new Response(JSON.stringify(body), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": maxAge ? `public, max-age=${maxAge}, s-maxage=${maxAge}` : "no-store",
      "access-control-allow-origin": "*",
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const host = url.hostname.toLowerCase();

    if (host === "kamus.site" || host === "www.kamus.site") {
      return Response.redirect("https://loto.kamus.site" + url.pathname + url.search, 301);
    }

    if (url.pathname === "/api/health") {
      return json({ ok: true, service: "loto-stats" });
    }

    if (url.pathname === "/api/tail") {
      const { draws, updated } = await readTail(env);
      return json({ updated, draws }, 120);
    }

    return env.ASSETS.fetch(request);
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(updateTail(env));
  },
};
