# Bloque 12 — sistema de diseño (2026-12-20)

## Qué cambia
- **Letras propias**: Nunito y Playfair Display se sirven desde `vendor/fonts/` (licencia OFL incluida). Ya no se pide nada a Google Fonts: carga más rápido, funciona sin conexión y la CSP es más estricta.
- **Tokens comunes** en la app y la web: color de marca, letras, escala tipográfica (12–34 px), espaciado y capas.
- **Letra mínima de 12 px** en toda la app y la web (antes había textos de 7–11 px).
- **Login, «Selecciona tu centro»**: dejan el morado y usan el verde y dorado de la marca MDC Leiva; el separador «o» sin nada debajo ya no sale.
- **Iconos**: los accesos de Inicio y las tarjetas de Más usan iconos de línea (Lucide) en lugar de emojis; los grupos de Más son encabezados reales (`h2`).
- **Clases comunes** (`.btn`, `.chip`, `.card`, `.eyebrow`, `.kpi-grid`) y estados comunes (foco, hover, pulsado, desactivado).
- **Stock**: el resumen pasa de una fila que se cortaba por la derecha a una cuadrícula 2×2.
- **Avisos**: un solo aviso a la vez (los de «Deshacer» se mantienen).
- **Web**: la cuenta atrás no sale si faltan más de 60 días; el confeti respeta «reducir movimiento» y no tapa la ventana.
- Corregido: el campo de correo del login tenía un `autocomplete` no válido; «Coín» con tilde.

## Pruebas
- `npm run verificar`: 66/66 en verde (62 anteriores + 4 nuevas).
- Nueva `tests/e2e/12-diseno.spec.js` (4 pruebas): sin Google Fonts y letras cargadas desde vendor; axe en el login claro/oscuro y en «Selecciona tu centro»; ninguna letra < 12 px ni desborde lateral en Inicio, Ventas, Citas, Stock, Más, Contabilidad y Ajustes; todos los iconos existen en el sprite; un aviso a la vez.
- Capturas revisadas como usuaria: 91–98 (login claro y oscuro, Inicio, Más claro y oscuro, Stock, aviso, elegir centro).

## Lo que no se pudo comprobar
- El aspecto en un iPhone real y en Safari (las pruebas usan Chromium emulando iPhone 13).
- Quedan emojis en otras partes (KPI de Stock, categorías, botones de jornada): se cambiarán poco a poco.
- En Inicio se repite el saludo («Buenas noches Dueña» dos veces): ya existía; pendiente de decidir cuál se queda.
