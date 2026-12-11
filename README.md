# Loto Stats

Dashboard de estadísticas y probabilidades del **Loto de Chile** (6 de 41 + comodín, Polla Chilena de Beneficencia), construido sobre los resultados oficiales de [polla.cl](https://www.polla.cl/es/view/resultados) desde el sorteo **#3803 (enero 2016)**.

**En línea:** https://loto.kamus.site

No predice. Mide, compara contra el azar y explica cada número.

## Qué incluye

- **Resumen**: último sorteo, próximo sorteo, mapa de constelaciones de los 41 números y combinación sugerida con su razonamiento.
- **Premios del sorteo**: ganadores y monto por ganador en las 8 categorías del Loto, con el total repartido.
- **Frecuencias**: observado vs esperado, desviación en σ y contraste χ² con p-valor.
- **Atrasos**: sorteos sin salir, atraso medio y máximo.
- **Pares**: matriz de co-ocurrencia y lift frente al azar.
- **Forma del sorteo**: suma, par/impar, bajos/altos, decenios, consecutivos y entropía.
- **Historial**: búsqueda por número, sorteo o fecha.
- **Generador**: combinaciones con cobertura, balance y penalización de patrones populares; muestra las odds reales y un backtest honesto.
- **Probabilidades**: tabla exacta por categoría, con y sin comodín.
- **Tema claro y oscuro**: sigue la preferencia del sistema, se cambia con el interruptor de la barra superior y se recuerda en el navegador. `?theme=light` o `?theme=dark` fuerza uno para compartir una vista.

## Datos

La fuente es la API interna que usa la propia página de resultados de Polla:

```
POST https://www.polla.cl/es/get/draw/results
{"gameId": "5271", "drawId": 5514}
```

- Cobertura: **#3803 (2016-01-03) → último sorteo publicado**.
- Los sorteos anteriores a 2016 existen en la API pero sin números; se omiten a propósito.
- La fecha se guarda en horario de Chile (`America/Santiago`), no en UTC.
- El `drawDate` de la API viene a medianoche UTC del día siguiente; el script lo convierte.
- Los espejos públicos se usaron solo para verificar el formato, no como fuente del histórico.

Formato de `data/draws.js`:

```js
window.LOTO_META = { total, first_draw, last_draw, fetched_at, ... };
window.LOTO_DATA = [
  { n: 5514, d: "2026-12-08", x: [7, 8, 15, 17, 28, 41], c: 38 }
];
```

`x` son los 6 números principales; `c` es el comodín.

### Actualización

Hay dos vías independientes, para que el sitio no quede atrasado si una falla:

1. **GitHub Actions** (`.github/workflows/update-data.yml`) corre cada 20 minutos, ejecuta el scraper y hace commit de `data/draws.*` cuando hay sorteos nuevos. Es la fuente del historial versionado.
2. **Worker de Cloudflare** (`_worker.js`): un cron cada 15 minutos consulta la misma API y guarda en KV los sorteos posteriores al último de `data/draws.js`. El navegador pide `/api/tail` al cargar y fusiona lo que falte antes de pintar. Si KV está vacío o falla, la página usa el archivo tal cual.

`/api/health` responde `{"ok":true}` y `/api/tail` devuelve `{updated, draws}` con la cola (vacía si el archivo ya está al día).

## Uso local

```bash
python scripts/fetch_data.py --full   # primera vez: backfill 3803 → hoy
python scripts/fetch_data.py          # incremental: solo sorteos nuevos
```

Luego abre `index.html` con doble clic. El sitio funciona bajo `file://` porque los datos viven en un `.js`, no en un `.json` que el navegador bloquearía.

En Windows también puedes usar `update.bat` (descarga y abre el sitio).

Para servirlo por HTTP:

```bash
python -m http.server 8080
# http://localhost:8080
```

## Pruebas

```bash
node --test tests/
```

Verifican integridad de los datos (6 números únicos, rango 1–41, fechas ordenadas), que las frecuencias sumen 6 por sorteo, que los 820 pares sumen 15 por sorteo, que la tabla de probabilidades cierre en 1 y que el próximo sorteo caiga en martes, jueves o domingo a las 21:00 de Chile.

## Publicación

El sitio se publica como **Cloudflare Worker con assets** (sin build step):

```bash
npx wrangler deploy
```

- `wrangler.toml` sirve el directorio raíz con `ASSETS`.
- `_worker.js` redirige `kamus.site` → `loto.kamus.site` y expone `/api/health`.
- `_headers` fija cabeceras de seguridad y caché.
- El dominio se configura en Cloudflare: `loto.kamus.site`.

Actualización automática: `.github/workflows/update-data.yml` corre cada 2 horas, descarga sorteos nuevos y hace commit solo si `data/draws.js` o `data/draws.json` cambiaron.

## Estructura

```
index.html
css/styles.css          Tokens, layout, responsive
js/stats.js             Motor puro: frecuencias, χ², pares, forma, generador, odds
js/charts.js            SVG sin librerías
js/app.js               Router por hash, vistas, eventos
scripts/fetch_data.py   Scraper oficial con caché y validación
data/draws.js           Datos para el navegador (window.LOTO_DATA)
data/draws.json         Misma data, canónica para tests
tests/stats.test.js     Pruebas del motor y de los datos
_worker.js              Worker de Cloudflare
wrangler.toml           Configuración de despliegue
```

## Límites y honestidad

- Los sorteos son independientes. **Ninguna combinación tiene más probabilidad que otra**: 6/41 = **1 en 4.496.388**.
- El generador optimiza **cobertura** y reduce el riesgo de compartir pozo (evita cumpleaños, secuencias y patrones obvios). No aumenta la probabilidad de acertar.
- Un atraso alto no es una deuda. El χ² mide el conjunto del rango; un p-valor bajo no prueba un bombo sesgado.
- El sitio no está afiliado a Polla Chilena de Beneficencia. Los datos son de consulta; para cobrar un premio vale la fuente oficial.
- +18. Juega solo lo que puedas perder.

## Licencia

Código bajo MIT. Los datos pertenecen a sus fuentes originales.
