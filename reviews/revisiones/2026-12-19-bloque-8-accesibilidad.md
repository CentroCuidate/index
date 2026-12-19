# Revisión — Bloque 8: accesibilidad (consejo 2, grupo 1)

Fecha: 2026-12-19 · Rama: `claude/bloque-8-accesibilidad`

## Medición con axe (WCAG 2.1 AA + buenas prácticas)
Las pantallas medidas son Inicio, Ventas, Stock, Citas, Contabilidad, Más y Ajustes, más la ventana de Nueva cita, en claro y en oscuro:
- **Antes:** unos 230 nodos con contraste insuficiente (192 en Ventas), 6 campos sin nombre y listas mal marcadas. Tampoco había títulos de pantalla ni un destino válido para el enlace «Saltar al contenido».
- **Después:** 0 fallos. Se añaden además las ventanas de Nueva venta, Producto y Nueva clienta, y la web de reservas (lista y formulario) en claro y en oscuro, todas con 0 fallos.

## Qué cambia
**Web de reservas**
- La hoja de reserva es un diálogo:
  - se anuncia y el foco entra en ella;
  - el tabulador no sale de la hoja y el fondo queda inerte;
  - Escape la cierra y el foco vuelve al botón del taller.
- Errores con `role="alert"`. El campo que falla queda marcado (`aria-invalid`) y recibe el foco; si falta el consentimiento, el foco va a la casilla.
- Foco visible con teclado en toda la página.
- En modo oscuro, verdes y dorados claros para que se lean. El botón principal lleva un verde que admite texto blanco.
- Etiqueta `<main>`, texto del pie y días de la semana más legibles.

**App**
- Campos con nombre: la etiqueta visible pasa a ser su nombre (sin emojis). Si no hay etiqueta, se usa el texto de ejemplo. También se aplica a lo que se pinta después.
- Teclado: las filas y tarjetas pulsables (agenda, clientas en Nueva venta, Contabilidad…) se enfocan y se abren con Enter o Espacio. Al abrir una cita, el foco vuelve a la misma cita.
- Título (h1) en cada pantalla. Los títulos de ventana y de sección se anuncian como encabezados.
- **Estado de guardado con palabra**: «Guardando…», «Sin conexión» o «Sin guardar», además del color. El nombre accesible cambia con el estado.
- Avisos:
  - una sola región «educada», y los errores van a otra urgente (antes había dos con el mismo id y todo interrumpía);
  - «Deshacer» dura al menos 10 s y no caduca mientras el puntero o el foco están encima;
  - Ctrl/Cmd+Z lo ejecuta.
- Contraste: el texto verde usa el verde de texto. Coral, rojo y azul se ajustan para leerse en claro y en oscuro.
- El catálogo sin clienta ya no se atenúa entero: solo se desactiva el carrito.
- Los botones del PIN, de recuperación y del informe mensual tienen texto blanco legible.
- Botones de solo icono con nombre: −/+/✎ de cada producto, traspasar, carrito con el nombre del producto y quitar recomendadora.
- Objetivos táctiles más grandes: traspasar, quitar recomendadora y estado de guardado.
- Barra inferior y etiquetas de KPI a 11 px. Nombres de pantalla en español. Un único enlace «Saltar al contenido», que lleva a la pantalla abierta. Las listas ya no se marcan como `role=list` sin elementos.

## Pruebas
- `npm run verificar`: **51/51** (9 nuevas en `tests/e2e/08-accesibilidad.spec.js`). axe-core se añade como dependencia de pruebas.
- La prueba de axe espera a que acabe la animación de entrada (1,5 s): a mitad de la animación el texto está semitransparente.

## No comprobado
- VoiceOver real en iPhone ni TalkBack. Solo se mide con axe y con el árbol de accesibilidad de Chromium.
- Control por voz ni teclado Bluetooth en un iPad.
- Tamaños de texto: no se ha migrado a `rem`, así que el «Tamaño del texto» del sistema sigue sin aplicarse. Hay textos de 10–11 px que siguen pequeños. Queda para el Bloque 12 (sistema de diseño).
- Aviso antes del bloqueo por inactividad (P3-5). Queda pendiente.
