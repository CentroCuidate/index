# Revisión — Bloque 7: arreglos visibles (consejo 2)

Fecha: 2026-12-19 · Rama: `claude/bloque-7-arreglos`

## Qué cambia

**App (index.html)**
- Texto gris (`--text3`) legible con el tema por defecto. Antes, si la dueña nunca
  elegía tema, en claro salía #8A9090 (3,2:1). Ahora es #5A6464 en claro y #8FB8A2 en oscuro.
- Bloque de modo oscuro del sistema igualado con el oscuro elegido (morado, turquesa, sombras).
  Se quita una llave `}` que sobraba.
- Se definen 4 variables que se usaban sin existir (`--green2`, `--r`, `--text-muted`, `--gold-dark`).
- Icono de la lupa del buscador: ahora se dibuja.
- **Ordenador:** la barra lateral ya no tapa el contenido (una regla de tableta quitaba el margen).
- **WhatsApp:** función `waNum()` que pone el 34 a los números de España. Corregidos 4 enlaces:
  - el de recompra;
  - el de progreso;
  - el de asistentes;
  - el de confirmar una cita reservada. En el ordenador abría una dirección rota (`&text`).
- Botones verdes de WhatsApp con texto blanco: de #25D366 (2:1) a #0B7A6B (5,2:1).
- Ticket: los botones van en 2 columnas y «Cerrar» va abajo a lo ancho. Ya no se corta «PDF».
- Contabilidad: las 5 pestañas se deslizan dentro de su barra. La página ya no se mueve de lado.
- Agenda: la pestaña marcada al abrir es «Hoy», que es la vista que se muestra.

**Web pública (booking.html)**
- Sin conexión: muestra «No hemos podido cargar los talleres» con «Reintentar».
  Antes decía «Aún no hay talleres» o se quedaba cargando.
- El botón de WhatsApp aparece aunque la configuración llegue después de los talleres.
- Un taller completo muestra «Completo · no quedan plazas» y su botón está desactivado.
- Abrir la política de privacidad o las condiciones desde el formulario ya no borra lo escrito:
  - aparece «← Volver a la reserva»;
  - se recuperan el nombre, el teléfono, la nota y la casilla.
- Avisos flotantes legibles en modo oscuro y anunciados al lector de pantalla.
- Imagen para compartir (`og-talleres.png`) e icono de la pestaña (`favicon.svg`).
- El pie «MDC Leiva · Gestión de Centros» se mantiene.

## Pruebas

- `npm run verificar`: **42/42** (33 anteriores + 9 nuevas en `tests/e2e/07-arreglos.spec.js`).
- La prueba nueva de contraste NO fuerza `data-theme`: usa el tema del sistema, como la dueña.
- Prueba que lee todo el CSS y falla si se usa una variable sin definir.
- Escritorio 1366×800: Ventas, Citas y Contabilidad empiezan a la derecha de la barra lateral.

## Revisión visual (capturas 50–54)
- 50 escritorio: el contenido no queda bajo la barra lateral.
- 51 ticket: los 4 botones caben y se leen.
- 52 Contabilidad: no hay desplazamiento lateral; las pestañas se deslizan.
- 53 web: tras ver la privacidad se vuelve a la reserva con los datos.
- 54 web en oscuro sin conexión: mensaje claro, Reintentar y aviso legible.

## No comprobado
- iPhone/Safari real, VoiceOver y un ordenador real (solo Chromium emulado).
- La vista previa real en WhatsApp/Instagram del enlace (`og:image`): solo se comprueba
  la etiqueta. Se verá cuando esté publicada.
- En Contabilidad, la última pestaña («Inversión») queda oculta hasta deslizar.
  Las 10 pastillas de filtro siguen ocupando 3 filas. Eso se rediseña en el Bloque 9.
