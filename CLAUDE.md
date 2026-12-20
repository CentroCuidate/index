# Centro Cuídate — notas para trabajar en este repo

App de gestión de un centro de bienestar (un único `index.html`) y web pública de reservas (`booking.html`). Se publica sola con GitHub Pages al hacer push a `main`: **cada push va directo a producción**.

## Antes de cada commit a `main`
1. Ejecuta `tools/stamp-version.sh` (sella `APP_BUILD` en `index.html` y `version.json`; la app abierta lo usa para avisar de "nueva versión").
2. Comprueba la sintaxis de todos los bloques `<script>` en línea con `node --check`.
3. Idioma de la interfaz, comentarios y mensajes de commit: español.

## Cómo editar `index.html`
- Pesa más de 4 MB por las imágenes en base64 incrustadas. No lo leas entero: busca con grep y edita con sustituciones exactas (comprobando que el texto a sustituir aparece una sola vez).
- La interfaz se pinta concatenando HTML. Todo dato que venga de un cliente, de una reserva o de un archivo debe pasar por `esc()`. Los identificadores que se insertan en `onclick` deben validarse con `_safeKey()`.
- No pases texto libre dentro de atributos `onclick`.

## Datos y seguridad
- Backend: Firebase Realtime Database (proyecto `centrocuidatecoin`) y Firebase Auth. El registro de cuentas está cerrado en la consola.
- Las reglas se publican a mano en la consola; `database.rules.json` es la copia de referencia. Si cambias la estructura de datos de reservas, cambia código y reglas a la vez y da las reglas nuevas al usuario.
- `booking/{sede}/workshops` es de lectura pública: ahí **nunca** se guardan nombre, teléfono ni notas. Los datos personales de inscritas van en `booking/{sede}/attendeesPrivate`.
- Datos de salud (peso, altura, pesajes, fotos de progreso) están desactivados con `HEALTH_FIELDS_ENABLED=false`. No los reactives sin que lo pida el usuario.
- Nunca subas al repo exportaciones de la base de datos, claves ni el script de Google Calendar con su `SECRET_KEY`. El repo es público.
- Google Calendar se integra con un Apps Script propio que exige clave secreta; la app la guarda en la configuración privada de la usuaria.
- El generador de dietas llama a la API de Anthropic desde el navegador con la clave de la usuaria. No envíes nombre ni teléfono de clientes en el prompt.

## Pruebas
- Pruebas automáticas: `npm run verificar` (sintaxis, unitarias y Playwright con Firebase falsa). Lo que no se pueda verificar con ellas (sesión real, base de datos real), dilo claramente al usuario y pídele que lo pruebe.
- Se puede probar HTML/JS aislado en Chrome sin interfaz con la misma política CSP de la app.

## Sistema de diseño (Bloque 12)
- Letras propias en `vendor/fonts/` (Nunito y Playfair Display, licencia OFL): nunca volver a Google Fonts (la CSP no lo permite).
- Tokens en `:root` (app y web): `--brand`, `--brand-strong`, `--brand-soft`, `--accent`, `--font`, `--font-display`, `--fs-xs…--fs-3xl` (12–34 px), `--s1…--s6` (4–32 px), `--z-nav/--z-sheet/--z-toast/--z-max`. Usa estos en vez de valores sueltos.
- Letra mínima 12 px en todo (la prueba 12 lo comprueba en las pantallas principales).
- Iconos: sprite Lucide al principio del `<body>` (`<symbol id="i-…">`). Uso: `<svg class="ic" aria-hidden="true" focusable="false"><use href="#i-nombre"/></svg>`. Para añadir uno, copia su SVG de lucide-static (ISC). Mosaicos: `.ic-tile.tone-brand|blue|gold|coral|teal|purple`.
- Clases comunes: `.btn` (`.btn-primary`, `.btn-ghost`, `.btn-danger`), `.chip` (`aria-pressed`), `.card`, `.eyebrow`, `.kpi-grid`. El foco visible y los estados hover/active/disabled son comunes.
- Modo oscuro de la app: `[data-theme="dark"]` (nunca `html.dark`). La web usa `prefers-color-scheme`.
- Avisos: `showToast` deja un solo aviso sin acción a la vez; los de «Deshacer» llevan `data-accion` y se mantienen.

## Web pública (Bloque 10)
- «Mi página web» (Reservas online → Editar): textos en `data.bookingConfig.web`; se publican en `booking/{sede}/config/web` con `_cfgWebPublica()` (nunca datos de clientas).
- Fotos aparte en `booking/{sede}/fotos` (`{lista:[{src,alt}],v}`), reducidas a 1200 px / JPEG; solo se escriben al pulsar «Guardar y publicar», no en cada sincronización. Necesita la regla `fotos` (lectura pública, escritura de la dueña).
- La web: portada con botones, galería, servicios con precio, «El centro» (horario, dirección, Cómo llegar, WhatsApp, Instagram, reseñas) y datos LocalBusiness (JSON-LD). Todo lo que viene de la config pasa por `esc()` y los enlaces se validan.

## Facturas en Facturalia (integración)
- Cada venta cobrada con Tarjeta, Transferencia o Bizum se envía a Facturalia (`/api/integraciones/centro-cuidate/ventas`), que emite la factura serie `CC2026-0001` y guarda el PDF en el Drive de la dueña. El efectivo no se factura.
- Configuración privada en `users/{uid}/config/facturalia` (dirección, clave, métodos, «desde», IVA de productos). La clave **nunca** va en `data` ni en `booking`.
- La cola sale de las ventas (`_facCola`): sin `venta.factura`, o en ensayo cuando Facturalia ya está en real. Facturalia no duplica: el id de la venta es la clave.
- Una venta con `factura.estado==='emitida'` no se edita: se rectifica en Facturalia. Los fallos de red no escriben en la venta (solo el aviso «N facturas sin enviar»).
- Líneas: tratamientos y bonos = servicio con IVA 21 %; productos = IVA del producto o el de Ajustes (recargo de equivalencia en Facturalia).
- Datos fiscales opcionales en la caja («Factura con NIF»); sin ellos la factura es simplificada. Se guardan en la ficha (`nombreFiscal`, `nif`, `direccionFiscal`).
- Pruebas: `tests/e2e/14-facturalia.spec.js` simula Facturalia.
