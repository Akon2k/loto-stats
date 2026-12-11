# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Delegado: HTML/CSS/JS estático sin framework ni build step, mismo modelo que Kino Stats. Python 3 (solo librería estándar) para el scraper. Cloudflare Worker + assets para publicar. Se abre también con doble clic vía `file://`.

## Users

Jugador y analista del Loto chileno que revisa el historial antes de un sorteo (martes, jueves y domingo, 21:00 de Chile). Uso principal en escritorio y móvil, sesiones cortas y recurrentes. Dos perfiles: quien quiere entender sus probabilidades reales y quien quiere una combinación con criterio, sin humo.

## Product Purpose

Dashboard de estadísticas y probabilidades del Loto de Polla Chilena (6 de 41 + comodín) construido sobre el historial oficial desde el sorteo #3803 (enero 2016). Debe responder en segundos: qué números han salido, qué tan lejos están del azar, cuánto se repite cada patrón y qué combinación cubre mejor el tablero. Éxito: una lectura completa y honesta antes de jugar, sin promesas de predicción.

## Positioning

Es el único analizador del Loto chileno con historial oficial completo desde 2016, motor combinatorio exacto y un generador que explica cada número y mide el riesgo de compartir pozo. No vende pronósticos: separa lo que el azar permite afirmar de lo que no.

## Operating Context

- Sorteos martes, jueves y domingo a las 21:00 (hora de Chile); resultados publicados esa misma noche.
- El usuario consulta antes de comprar su cartón, a menudo desde el teléfono.
- Datos oficiales vía la API interna de polla.cl; sin dependencia de espejos para el histórico.
- Actualización automática cada 2 horas vía GitHub Actions; el sitio se publica en Cloudflare.
- Interfaz 100% en español.

## Capabilities and Constraints

- Vistas: Resumen, Frecuencias, Atrasos, Pares, Forma del sorteo, Buscador, Generador y Probabilidades.
- Resumen con último sorteo, próximo sorteo estimado y combinación sugerida.
- Frecuencias con observado vs esperado, desviación e intervalo de confianza.
- Bondad de ajuste χ² con p-valor: el sitio debe poder decir “no hay evidencia de sesgo”.
- Atrasos actual, medio y máximo por número.
- Pares y tríos con lift respecto al azar.
- Forma: suma, par/impar, bajos/altos, decenas, consecutivos.
- Generador con filtros y explicación por número; muestra las odds reales al lado.
- Probabilidades exactas: 6/41 = 1 en 4.496.388; premios por categoría con y sin comodín.
- Premios del último sorteo: ganadores, monto por ganador y total por categoría (8 categorías), tomados de la misma respuesta oficial.
- Tema claro y oscuro sobre el mismo sistema visual: sigue la preferencia del sistema, se cambia con un interruptor en la barra superior y se recuerda en el navegador (`?theme=light` / `?theme=dark` fuerza uno para compartir).
- **Restricción dura:** cero dependencias externas en runtime; sin CDN ni Google Fonts. Fuentes e iconos locales.
- Datos en `data/draws.js` (`window.LOTO_DATA` / `window.LOTO_META`), regenerado por `scripts/fetch_data.py`.
- Historial empieza en #3803 (2016); no inventar datos anteriores.
- El comodín se guarda aparte y no se suma a la frecuencia principal sin explicarlo.
- Aviso de juego responsable +18 permanente.
- Sin promesas de predicción: los sorteos son independientes y el sitio lo dice.

## Brand Commitments

- Nombre: **Loto Stats**.
- Idioma: español.
- Tono: analítico, directo, sin hype ni gamificación.
- Aviso +18 y juego responsable, visible.
- Identidad visual propia, deliberadamente distinta de Kino Stats (que usa estética de tabloide en papel).
- El nombre del producto es **Loto Stats**, pero el juego siempre se nombra como **Loto de Chile** (Polla Chilena de Beneficencia) para que no se confunda con otros lotos.

## Evidence on Hand

- `scripts/fetch_data.py` y `data/draws.js`: historial oficial de polla.cl, #3803 → último sorteo.
- `tests/`: pruebas del motor estadístico y de la integridad de los datos.
- `README.md`: cobertura, fuentes y límites.
- Ausencias que no deben inventarse: sin logo oficial de Polla, sin resultados en vivo, sin datos previos a 2016, sin promesas de premios.

## Product Principles

1. Honestidad estadística: siempre esperado vs real, y ninguna afirmación que el azar no permita.
2. Mostrar el cálculo: cada número sugerido expone su razón y su límite.
3. Datos oficiales y verificables, con fecha y número de sorteo.
4. Cobertura antes que “suerte”: optimizar el tablero y el riesgo de compartir, no fingir probabilidad.
5. Respuesta inmediata: filtros y vistas recalculan en el navegador, sin recargas.

## Accessibility & Inclusion

Foco visible para teclado, `prefers-reduced-motion` respetado, contraste ≥4.5:1, información nunca solo por color, responsive 375/768/1024/1440, controles de 44×44 px, navegación por teclado en todas las vistas.
