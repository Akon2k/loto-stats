---
name: Loto Stats
description: Observatorio de probabilidad del Loto de Chile — los 41 números como un cielo que se mide, no como un tablero de pronósticos. Dos luces, un mismo atlas: noche de observación y día de papel.
colors:
  bg: "#060B16"
  bg-2: "#080F1D"
  panel: "#0B1424"
  panel-2: "#0E192B"
  rule: "#1E2C44"
  rule-soft: "rgba(233,238,247,0.08)"
  chalk: "#E9EEF7"
  chalk-dim: "#B9C6D8"
  muted: "#8FA0B7"
  data-neutral: "#B9C6D8"
  hot: "#F0A35E"
  cool: "#7E9EC4"
  cold: "#4F6C94"
  red: "#FF5A4E"
  gold: "#E9B85C"
light:
  bg: "#F4F1E9"
  bg-2: "#EAE6DB"
  panel: "#FCFBF7"
  panel-2: "#F0EDE3"
  rule: "#D9D3C4"
  rule-soft: "rgba(21,26,34,0.10)"
  chalk: "#151A22"
  chalk-dim: "#3C4552"
  muted: "#5C6673"
  data-neutral: "#7F8894"
  hot: "#A34A09"
  cool: "#2F608F"
  cold: "#7C90A8"
  red: "#BE3226"
  gold: "#8A5A0D"
typography:
  display:
    fontFamily: "Archivo, Segoe UI, system-ui, sans-serif"
    fontWeight: 600
    letterSpacing: "-0.02em"
    lineHeight: 1.05
  body:
    fontFamily: "Archivo, Segoe UI, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  mono:
    fontFamily: "Azeret Mono, Cascadia Mono, monospace"
    fontSize: "10px"
    fontWeight: 500
    letterSpacing: "0.02em"
  label:
    fontFamily: "Azeret Mono, Cascadia Mono, monospace"
    fontSize: "9.5px"
    fontWeight: 500
    letterSpacing: "0.12em"
    textTransform: "uppercase"
rounded:
  base: "2px"
  full: "50%"
spacing:
  xxs: "4px"
  xs: "6px"
  sm: "9px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  xxl: "28px"
components:
  panel:
    background: "#0B1424"
    border: "1px solid #1E2C44"
    radius: "2px"
  ball:
    size: "46px"
    background: "#E9EEF7"
    color: "#060B16"
    font: "Azeret Mono 600"
  primary:
    background: "#FF5A4E"
    color: "#060B16"
  secondary:
    background: "transparent"
    border: "1px solid #1E2C44"
    color: "#B9C6D8"
---

# Loto Stats — sistema visual

## Mundo

Un observatorio de probabilidad, no una hoja de pronósticos. La página trata los 41 números como un cielo: cada punto tiene un tamaño (frecuencia) y un color (desvío frente al azar), y las constelaciones muestran qué pares aparecen juntos. El resto del dashboard es una herramienta de consulta: rail, barra de rango, paneles de datos y tablas. El mundo entra por tipografía, paleta, densidad y el mapa de constelaciones; nunca por la organización de la página ni por controles con forma de artefacto.

## Paleta

Dos luces sobre el mismo atlas. La noche es la identidad; el día es la misma sala con la luz encendida. El tema sigue la preferencia del sistema, se cambia con el interruptor de la barra superior y se recuerda en `localStorage`; `?theme=light` o `?theme=dark` lo fuerza para compartir una vista.

- **Noche (por defecto).** Fondo tinta `#060B16`: sala de observación con poca luz. Los paneles suben un escalón (`#0B1424`) y las hairlines (`#1E2C44`) separan sin decorar. Marfil `#E9EEF7` para dato principal y bolas; secundario `#B9C6D8`; terciario `#8FA0B7`.
- **Día.** Papel marfil `#F4F1E9`; paneles `#FCFBF7` y `#F0EDE3`; hairlines `#D9D3C4`; tinta `#151A22` como dato principal. No es la noche invertida: los colores de dato se oscurecen para conservar contraste sobre papel (ámbar `#A34A09`, azul `#2F608F`, rojo `#BE3226`, oro `#8A5A0D`).
- **Ámbar**: números por sobre el esperado. **Azul**: números bajo el esperado. **Gris `#B9C6D8` / `#7F8894`**: dentro de lo esperado; es el color que debe retroceder, nunca el que más pesa.
- **Rojo linterna `#FF5A4E` / `#BE3226`**: selección, foco, errores y la barra del último sorteo. No se usa como color de dato genérico.
- **Oro**: anotaciones, línea de esperado, cifras de probabilidad. El color nunca es la única señal: todo dato tiene su valor escrito en tabla o etiqueta.
- Las bolas son marfil con tinta en la noche y papel con borde hairline en el día; el comodín siempre es un círculo hueco con borde punteado rojo.

## Tipografía

- **Archivo** (400–700, self-hosted) para titulares, cifras grandes y UI. Los titulares usan tracking negativo contenido; las cifras son tabulares.
- **Azeret Mono** (400–600, self-hosted) para etiquetas, coordenadas, odds y datos. Las etiquetas van en mayúsculas con tracking amplio; el mono no es un disfraz técnico: se usa donde hay una medida.
- El cuerpo va a 15 px con medida máxima de 68–74 caracteres. Las tablas usan 12 px y números tabulares.

## Layout

- **Desktop:** rail fijo de 96 px con ocho vistas; barra superior sticky con título, rango y cobertura; main de hasta 1540 px.
- **Resumen:** hero de dos columnas (último sorteo + combinación sugerida), mapa de constelaciones a ancho completo, tira de cuatro KPIs y nota de interpretación.
- **Vistas de análisis:** panel de gráfico + tabla; dos columnas para forma; matriz + panel lateral para pares.
- **Móvil:** el rail se convierte en una barra horizontal scrolleable; el hero se apila; los gráficos conservan un ancho mínimo y se desplazan dentro de su contenedor, nunca a costa de la página.
- El espacio sobre un título es mayor que debajo; los grupos densos se separan con reglas, no con cajas anidadas.

## Visualización de datos

- **Constelación:** 41 puntos en una retícula 7×6 con jitter determinista; radio 9–24 px según frecuencia; color por desvío; etiqueta debajo. Al seleccionar, se dibujan las cinco parejas más frecuentes como líneas rojas punteadas y el panel lateral cambia a la lectura del número.
- **Barras de frecuencia:** una barra por número, línea de esperado punteada en oro, eje desde cero. La tabla da el valor exacto y el z.
- **Atrasos:** lollipop ordenado; el número y los sorteos se imprimen a la derecha.
- **Pares:** matriz 41×41 divergente: ámbar por sobre el esperado, azul por debajo, opacidad por magnitud. La diagonal queda vacía.
- **Suma:** histograma con la media marcada y la barra del último sorteo en rojo.
- **Categorías:** barras con el valor impreso; la barra roja es el último sorteo.
- Sin sparklines, sin donuts, sin medidores. Cada gráfico tiene una tabla o etiqueta que lo respalda.

## Componentes

- **Bola:** círculo marfil de 46 px (64 px en el hero, 38 px en móvil); mono 600; el comodín es un círculo hueco con borde punteado rojo y etiqueta.
- **Panel:** fondo panel, borde 1 px, radio 2 px. El header lleva título y subtítulo; el cuerpo puede ser tabla, gráfico o prosa.
- **Botón primario:** rojo linterna con texto tinta (en el día, rojo profundo con texto papel). **Ghost:** borde hairline, texto marfil atenuado. Altura mínima 38 px; en móvil, 44 px.
- **Interruptor de tema:** cuadrado de 38 px (44 px en móvil) con borde hairline, a la derecha del selector de rango; muestra el sol en la noche y la luna en el día, es decir, el destino del cambio.
- **Chip de exclusión:** 31 px, borde hairline; activo en rojo con tachado.
- **Tabla:** cabecera sticky en mono 9 px, filas hairline, hover tenue, primera columna a la izquierda y cifras a la derecha.
- **Tabla de premios:** cuatro columnas (categoría, ganadores, premio por ganador, total). La fila de 6 aciertos lleva el monto en oro; las categorías sin ganadores muestran “Sin ganadores” y el pozo que acumulan. En móvil se oculta la columna de total y la tabla no se desplaza.
- **Etiqueta mono:** 9,5 px, mayúsculas, tracking 0.12em, color muted.
- **Toast:** marfil sobre tinta; en el día, tinta sobre papel. Aparece abajo al copiar.

## Movimiento

- Una sola entrada orquestada: el hero y el mapa suben 8 px con ease-out exponencial (480 ms), el mapa 60 ms después.
- Las líneas de constelación se dibujan con `stroke-dashoffset` (700 ms) al seleccionar.
- Hover y foco: 140–180 ms. Nada de animaciones infinitas ni de movimiento que oculte datos.
- `prefers-reduced-motion` desactiva entrada, dibujo, retardo de entrada y transiciones.

## Accesibilidad

- Contraste ≥4.5:1 en texto; los ejes y etiquetas pequeñas se acompañan de tablas.
- Foco visible rojo de 2 px con offset 3 px; el foco nunca se elimina.
- Los 41 puntos son `role="button"`, `tabindex="0"`, con `aria-label` de número, apariciones y atraso; Enter/Espacio seleccionan.
- El mapa usa `role="group"` para no ocultar sus botones al árbol de accesibilidad.
- Las bolas y los estados no dependen solo del color: hay valores, etiquetas y texto.
- Navegación por hash con `aria-current="page"`; `main` recibe foco al cambiar de vista; el toast es `aria-live`.
- El interruptor de tema es un `button` con `aria-pressed` y nombre fijo “Tema claro”; el `title` describe el destino del cambio. `color-scheme` y `theme-color` acompañan al tema activo.
- Responsive 375/768/1024/1440; controles de 44×44 px en táctil; sin scroll horizontal de página.

## Voz

Español de Chile, directo y analítico. Se dice “probabilidad”, no “suerte”; “cobertura”, no “pronóstico”; “el azar explica”, no “el sistema detecta”. Las odds se muestran siempre junto a la advertencia de independencia. +18 y juego responsable visibles.

## Anti-patrones

- Tablero de casino, números “calientes” con llamas, promesas de premio.
- Fondo negro con neón y glow; gradientes decorativos; cristal.
- Invertir la noche para fabricar el día: el tema claro es papel con tinta propia, no `filter: invert`.
- Tarjetas dentro de tarjetas; kickers sobre titulares.
- Gráficos que sugieren una tendencia donde solo hay ruido.
- Ocultar la tabla o el valor exacto detrás del color.
