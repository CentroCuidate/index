# Revisión — Bloque 6: calidad y experiencia (2026-12-19)

## Qué cambia
- **A22 · Peso.** Se quita una copia de las fotos de producto que estaba dentro de un comentario. `index.html` pasa de 4,5 MB a 3,0 MB (1,49 MB comprimido): la app carga antes, sobre todo con datos móviles.
- **A21 · Contraste.** Botones y pestañas activas con texto blanco usan un verde más oscuro (≥ 4,5:1 en claro y oscuro). Los colores de texto verde oscuro, dorado, ámbar, azul, turquesa, rojo y morado se oscurecen en modo claro. Insignias sobre fotos más opacas. Los números de la tarjeta de saludo, en color de texto.
- **A21 · Zoom.** Ya se puede ampliar la pantalla con dos dedos. Los campos de texto tienen 16 px en móvil para que el iPhone no amplíe solo al tocarlos.
- **A21 · Ventanas.** Todas las hojas/ventanas se anuncian como diálogo a los lectores de pantalla, reciben el foco al abrirse, se cierran con Escape (igual que «Cancelar» o tocar fuera) y devuelven el foco al botón que las abrió.
- **A19 · Recordatorios.** Uno programado a más de 24 días ya no salta al instante: se programa solo cuando falta menos (al abrir la app o cada 6 h si está abierta). Reprogramar ya no duplica avisos; borrar un recordatorio lo cancela. Si el aviso se perdió porque el móvil cerró la app, al abrirla aparece «Recordatorio pendiente: …» (una sola vez, últimos 7 días).
- **A23 · Integración continua.** Nueva GitHub Action `Verificar` que pasa `npm run verificar` en cada PR y en cada cambio de `main` (sin secretos ni publicación). Sube las capturas como artefacto.
- **Eliminar reserva** (petición de la dueña tras probar en el móvil): las solicitudes pendientes de pago tienen el botón «🗑 Eliminar reserva». Pide confirmación con el nombre, libera la plaza del taller, borra los datos privados de la inscrita y la solicitud, y solo la quita de la lista cuando Firebase confirma el borrado. El botón «Cobrado» de esa tarjeta pasa al verde accesible.
- Detalle del Bloque 4: un taller cancelado ya no muestra «7 libres», sino las inscritas.
- Textos de privacidad y condiciones de la web de talleres: ya no dicen que la reserva se borra o se libera sola a las 48 h (ahora «el centro puede liberar la plaza»).

## Pruebas
`npm run verificar`: **33/33 en verde**. Nueva en `05-reservas`: eliminar una reserva sin pagar (plaza, datos privados, solicitud y contador). Nuevas en `tests/e2e/06-calidad.spec.js` (5): contraste en claro y oscuro, zoom y peso, ventanas como diálogo (Escape y foco), recordatorios (lejano no salta; perdido se avisa una vez).
Además medí el contraste de todos los textos visibles en Ventas, Stock, Inicio, Citas y Contabilidad en ambos temas; los botones principales pasaron de 2,07:1 a ≥ 4,9:1.

## Revisión visual (capturas 40–41, 33)
- 40 claro/oscuro: pestaña «Todos» y contadores de stock legibles; el aspecto general se mantiene.
- 41 inicio con aviso de recordatorio pendiente; números de la tarjeta de saludo legibles.
- 33 taller cancelado: «1/8 inscritas» en gris.
- 35 tarjeta pendiente de pago con «Eliminar reserva» en rojo, separado de «Cobrado».

## Lo que NO se ha podido comprobar
- Contraste: se han revisado las pantallas principales; puede quedar algún texto de poco contraste en pantallas menos usadas o colores que vienen del centro (p. ej. la etiqueta «Centro Cuídate»).
- Las notificaciones con la app cerrada dependen del navegador: sin un servidor de avisos (push) no se puede garantizar que lleguen; por eso se añade el aviso al abrir.
- La GitHub Action no se ha ejecutado todavía en GitHub; la primera vez será en este PR.
- **Proteger la rama `main`** (exigir que «Verificar» pase antes de fusionar) es un ajuste del repositorio que debe hacer la dueña en GitHub → Settings → Branches.
- Lectores de pantalla reales (VoiceOver) y prueba en el móvil: pendientes.
- El texto legal completo de privacidad sigue pendiente del Bloque 5 (abogado).
