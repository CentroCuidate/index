# Revisión — Bloque 4: reservas fiables (2026-12-19)

## Qué cambia
- **A9 · Éxito solo si se guarda.** La web de talleres ya no muestra «¡Plaza reservada!» hasta que la reserva está guardada de verdad. Si falla (o tarda más de 20 s), la clienta ve un aviso claro («No se ha podido guardar tu reserva. No se ha hecho ningún cargo…») y puede reintentar.
- **A10 · Pendientes de pago visibles.** Las reservas sin pagar ya **no se borran solas a las 48 h**. Aparecen en «Solicitudes» con el aviso «Pendiente de pago» (y «más de 48 h» si toca), con botón «✓ Cobrado». Al abrir la app sale un aviso si hay alguna con más de 48 h. La pantalla de pago pide a la clienta escribir su nombre en el concepto y le dice que la plaza se guarda 48 horas.
- **A11 · Aforo sin sobreventa.** Un contador de plazas ocupadas por taller se actualiza de forma atómica: si dos clientas reservan a la vez la última plaza, solo entra una; la otra ve «Lo sentimos, este taller se acaba de completar». Editar un taller ya no pisa las reservas que entren mientras tanto. Si las reglas nuevas aún no están publicadas, la reserva sigue funcionando como antes.
- **A12 · Cancelar taller.** Un taller con inscritas ya no se puede eliminar: se **cancela** (desaparece de la web, conserva la lista, etiqueta CANCELADO, opción «Reactivar»).
- **A18 · Google Calendar.** Las citas creadas o editadas a mano vuelven a llegar a Google Calendar (antes fallaba en silencio). Si se cambia fecha, hora, servicio o duración, se borra el evento antiguo y se crea uno nuevo.

## Pruebas
`npm run verificar`: **27/27 en verde** (sintaxis, unitarias y Playwright móvil). Nuevas en `tests/e2e/05-reservas.spec.js` (6):
1. Firebase rechaza la reserva → no se muestra éxito, se puede reintentar; nota de pago con nombre y 48 horas.
2. Dos clientas a la vez por la última plaza → solo entra una.
3. Con reglas antiguas la reserva sigue funcionando.
4. Reserva sin pagar de hace 3 días → no se borra, avisa, «Cobrado» la marca como pagada.
5. Cancelar taller con inscritas → conserva lista, CANCELADO, no aparece en la web.
6. Cita creada a mano → se envía a Google Calendar y guarda su identificador.

## Revisión visual (capturas 30–34)
- 30 aviso de error en rojo, claro, formulario conservado. OK.
- 31 pantalla de pago con instrucciones de concepto y plazo de 48 h. OK.
- 32 solicitud pendiente de pago con aviso y «Cobrado» destacado. OK.
- 33 taller cancelado: etiqueta, lista conservada e instrucciones. Detalle menor: sigue mostrando «7 libres» en un taller cancelado.
- 34 segunda clienta: «este taller se acaba de completar». OK.

## Lo que NO se ha podido comprobar
- Las **reglas de Firebase** no se pueden probar aquí (no hay emulador). Hay que publicarlas a mano.
- El contador protege frente a reservas simultáneas normales; no impide por sí solo un abuso deliberado de la web pública (eso requeriría App Check u otra protección adicional).
- La conexión real con Google Calendar (Apps Script) solo se ha simulado.
- El texto de la política de privacidad aún menciona el borrado a las 48 h: hay que revisarlo (A13).
- Prueba en el móvil real: pendiente de la dueña.
