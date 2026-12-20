# Bloque 10 (web que consigue reservas) y repaso visual (2026-12-20)

## Web de reservas
- **«Mi página web» en la app** (Más → Reservas online → Mi página web → Editar). La dueña sube hasta 6 fotos (se reducen solas), escribe «Sobre el centro», el horario, la dirección, su Instagram y, si quiere, los precios. «Ver mi web» la abre.
- **Portada**: título y texto según lo que haya (citas online o solo servicios), botón principal («Pedir cita», «Ver servicios» o «Ver talleres») y botón de WhatsApp.
- **Galería** de fotos deslizable con su descripción.
- **Servicios con precio**. Si las citas online están apagadas, cada servicio tiene «WhatsApp» con el mensaje ya escrito.
- **«El centro»**: descripción, horario, dirección, «Cómo llegar» (Google Maps), WhatsApp, Instagram y «Reseñas en Google».
- **Google**: título y descripción nuevos, enlace canónico y datos de negocio local (dirección, teléfono, Instagram).
- Arreglado: el botón verde de WhatsApp que sale cuando no hay talleres no tenía contraste suficiente (texto blanco sobre verde claro).

## Repaso visual de la app
- Inicio: un solo saludo (la tarjeta de arriba); debajo queda el centro y la lupa con icono. El nombre del saludo ahora se protege (`esc`). «Citas hoy» ya no cuenta las de Google Calendar, igual que el resto de Inicio.
- Resúmenes (Stock, Ventas, Clientas, Contabilidad): iconos de línea en lugar de emojis.
- Productos sin foto: la inicial del producto en lugar de la cámara.
- Mi jornada sin emojis; desplegables sin guiones («Elige un servicio», «Elige una clienta»…).

## Privacidad y reglas
- En la parte pública solo van textos del centro, precios y fotos que sube la dueña. La prueba comprueba que no va ningún dato de clientas.
- **Reglas de Firebase**: nueva zona `booking/{sede}/fotos` (lectura pública, escritura solo de la dueña). Sin publicarla, los textos funcionan pero las fotos no se guardan (la app lo avisa).

## Pruebas
- `npm run verificar`: 69/69 en verde (66 anteriores + 3 nuevas).
- Nueva `tests/e2e/13-web.spec.js`:
  - la dueña rellena su web y la clienta la ve en claro y oscuro (axe sin fallos);
  - el texto con HTML se muestra tal cual, sin interpretarlo;
  - los enlaces, el JSON-LD y el error de Instagram mal escrito;
  - con citas online activas sale «Pedir cita» con el precio;
  - la web sin configurar no se rompe;
  - Inicio con un solo saludo y sin XSS en el nombre, iconos en los resúmenes y la inicial en los productos sin foto.
- Capturas revisadas: 100–105.

## Lo que no se pudo comprobar
- Las fotos reales del centro (las pruebas usan una imagen de ejemplo) ni cómo se ven en un iPhone real.
- Que Google muestre los datos: tarda días y depende de Google.
- La regla nueva de fotos en la Firebase real: hay que publicarla a mano.
