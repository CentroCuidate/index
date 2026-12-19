# Revisión — Bloque 9: flujos de la dueña (consejo 2, grupo 2)

Fecha: 2026-12-19 · Rama: `claude/bloque-9-flujos`

## Qué cambia
**Cita hecha → cobrar o bono en el mismo paso**
- El botón de la agenda pasa de «✓ Marcar» a «✓ Hecha». «✓ Conf.» pasa a «👍 Confirmada», con otro icono para no confundirlos.
- Al cerrar la sesión aparece «¿Cobrar la sesión?» con tres opciones:
  - **Descontar del bono**: solo bonos de esa clienta con sesiones y sin caducar, el del mismo servicio primero. Resta una sesión, la apunta en el historial del bono con la cita y marca la cita como cobrada con bono. Durante 10 s se puede **deshacer** (devuelve la sesión y deja la cita sin cobrar).
  - **Cobrar «servicio»**: abre Ventas con la clienta ya puesta y la ventana de precio del servicio. Al terminar la venta, la cita queda enlazada a ella («Cobrada»).
  - **Ahora no**: las citas hechas sin cobrar muestran «💶 Cobrar» en la agenda para hacerlo después.
- Las citas muestran la etiqueta «Bono» o «Cobrada».

**Citas que se pisan**
- Antes solo avisaba si dos citas empezaban a la misma hora. Ahora tiene en cuenta lo que dura cada una: «Se solapa con Clienta 1 (10:00–11:00)».
- El aviso aparece dentro del formulario, sin perder lo escrito. Ofrece «Mover a las 11:00» (el primer hueco libre, sin pasar de las 22:00) o «Guardar igualmente».

**Menos ventanas del navegador, más «Deshacer»**
- Borrar una cita suelta, borrar un producto o limpiar clientes se hace al momento y se puede deshacer durante 10 s. En la cita, Google Calendar solo se toca cuando ya no se puede deshacer.
- Estas preguntas usan ya la ventana propia de la app, no la del navegador: devolver un traspaso al stock, borrar la clave de la IA, bajar datos de la nube, borrar una dieta, nuevo ciclo, quitar el PIN y cambiar el nombre.
- La ventana de texto propia ya no pierde un Enter pulsado nada más abrirla (fallo encontrado por las pruebas).

**Otros**
- Confirmaciones: la función de «confirmada» estaba escrita dos veces (la segunda pisaba a la primera). Queda una sola, que también refresca el Inicio.
- **Stock** en la barra de abajo, en el hueco libre que ya tenía.
- Botón del carrito de 44 px (antes 32).
- **Contabilidad** se abre en «Este mes» y no en «Todas».
- Al cobrar se propone el **último método de pago** usado.
- El **ticket** ya no enseña el beneficio a la vista de la clienta: aparece al pulsar «Ver beneficio». El estilo de la fila ganaba al «oculto»; esto también lo encontraron las pruebas.
- **Ajustes**: «Mi centro» arriba (stock mínimo, cuenta, sede, tema, PIN, copias). «Avanzado» va plegado: reposición, clave de la IA, reglas y diagnóstico.
- **Primer uso**: guía de 3 pasos en Inicio mientras falten productos, clientas o citas/ventas. Se puede ocultar.
- Textos:
  - reloj sin segundos;
  - «¡Hola, Mari!» en lugar de «Hola! Mari»;
  - «cada semana» en lugar de «(weekly)»;
  - «1 unidad disponible» en lugar de «1 unidades».

## Pruebas
- `npm run verificar`: script OK, 12 unitarias y **57/57** de navegador. Son las 51 anteriores y 6 nuevas en `tests/e2e/09-flujos.spec.js`:
  1. Cita hecha → descontar del bono. Comprueba el bono caducado no ofrecido, el historial, la etiqueta y «Deshacer». Además, axe sin fallos en la ventana.
  2. Cita hecha → cobrar. Comprueba la venta con clienta, servicio y tarjeta, la cita enlazada, el beneficio oculto en el ticket y el método de pago recordado.
  3. Solapes:
     - aviso con la hora;
     - «Mover a las 11:00» y «Guardar igualmente»;
     - una cita justo al terminar otra no avisa;
     - axe sin fallos.
  4. Deshacer al borrar cita, producto y clientes. Ninguna ventana del navegador; el nombre se cambia con la ventana propia.
  5. Stock en la barra, carrito ≥ 44 px, Contabilidad en «Este mes», Ajustes con «Avanzado» plegado, reloj HH:MM.
  6. Guía de primer uso: aparece con la cuenta vacía, se oculta y no sale con datos.

## Revisión visual (capturas 70–75, iPhone 13)
- 70 «¿Cobrar la sesión?»: clara, con la opción del bono primero y botones grandes.
- 71 ticket: sin beneficio, con «Ver beneficio» discreto.
- 72 aviso de solape: dentro del formulario, encima de Guardar.
- 73 barra con 5 pestañas, sin apreturas.
- 74 Ajustes: «Mi centro» y «Avanzado» plegado. La flecha caía en otra línea y se ha corregido.
- 75 guía de primer uso: tenía menos margen que las demás tarjetas y se ha corregido.

## Qué NO se ha hecho o no se ha podido comprobar
- **Cancelar una cita** sigue pidiendo confirmación (con detalle), sin «Deshacer». Al cancelar se libera la plaza en la web y se borra de Google Calendar, y deshacer eso con garantías necesita más trabajo.
- Las contraseñas de las copias cifradas siguen usando la ventana del navegador. La ventana propia mostraría la contraseña en claro.
- Quedan otras dos preguntas del navegador:
  - el freno de seguridad del guardado, que es un aviso de emergencia;
  - el conflicto al aprobar una solicitud de reserva.
- No se han unificado las dos ventanas de confirmaciones («mañana» y general): solo la función duplicada.
- «No avisar de productos que nunca tuvieron stock» no se ha hecho: cambia cómo se calcula el stock en toda la app.
- Ficha de clienta con «Cobrar/Cita» arriba y botón fijo de «Cobrar X €» al pie: pendientes.
- No probado en un iPhone real, ni con VoiceOver, ni con Google Calendar real.
