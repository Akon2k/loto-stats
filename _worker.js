/*
 * _worker.js — Worker del sitio Loto Stats.
 * Sirve los assets estáticos y redirige la raíz de kamus.site al subdominio.
 * La actualización de datos la hace GitHub Actions; el Worker no scrapea.
 */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const host = url.hostname.toLowerCase();

    if (host === "kamus.site" || host === "www.kamus.site") {
      return Response.redirect("https://loto.kamus.site" + url.pathname + url.search, 301);
    }

    if (url.pathname === "/api/health") {
      return new Response(JSON.stringify({ ok: true, service: "loto-stats" }), {
        headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
      });
    }

    return env.ASSETS.fetch(request);
  },
};
