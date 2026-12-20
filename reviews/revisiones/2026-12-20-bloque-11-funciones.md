# Revisión final — Bloque 11: funciones nuevas

Fecha: 2026-12-20 · Rama: `claude/bloque-11-funciones`

## Qué cambia

1. **Tratamientos online (aprueba la dueña).**
   - En «Reservas online» se activan los tratamientos y se eligen los días, el horario, la antelación mínima, hasta cuándo se puede pedir y qué tratamientos se ofrecen.
   - La web pública muestra «Tratamientos» con un botón «Pedir cita». La clienta elige un día y una hora libres. Se ocultan los huecos ocupados por citas de la agenda, por talleres y los que no respetan la antelación.
   - La petición llega como solicitud pendiente. Al aprobarla se crea la cita y el hueco deja de ofrecerse.
   - En la parte pública solo se publica la configuración, sin datos de clientas. Las reglas de Firebase no cambian.
2. **«Para escribir hoy» en Inicio.** Lista dos tipos de avisos, cada uno con botón de WhatsApp (mensaje ya escrito) y botón «Hecho»:
   - Clientas a las que se les acaba un producto: última compra × días que dura. Por defecto son 30 días en nutrición; se puede cambiar en cada producto y 0 desactiva el aviso.
   - Bonos con una sola sesión o que caducan en 14 días o menos.
3. **Tarjeta regalo.**
   - Al crear un bono se puede marcar como regalo e indicar de parte de quién es.
   - Se genera un código y se muestra una tarjeta para enviarla por WhatsApp.
   - La tarjeta también se puede ver desde la ficha de la clienta.
4. **Consentimiento informado.**
   - Se firma en pantalla con el dedo o el ratón. Si la clienta no puede firmar, hay una alternativa que deja constancia con su nombre.
   - La firma se guarda como trazo y no como imagen.
   - La ficha indica si la clienta ha firmado o no. Al cerrar una sesión de una clienta sin firmar, aparece un aviso.
   - El texto del consentimiento se edita en Ajustes.
5. **Reseñas de Google.**
   - El enlace se configura en Ajustes y debe empezar por https://.
   - El ticket ofrece «Pedir reseña» por WhatsApp como mucho una vez cada 6 meses por clienta.
6. **Recordatorios.** Ya existían («Pedir SI/NO» y la ventana de confirmaciones). No se han tocado.

Arreglos que han salido al probar:
- Al aprobar una solicitud se guarda la duración de la cita.
- Ya no se crea una clienta duplicada.
- El texto de error de la web tiene más contraste.
- La firma no puede salirse del lienzo.

## Pruebas

- `npm run verificar`: 62/62 en Playwright con iPhone 13, axe incluido. Compilación y pruebas unitarias en verde.
- La nueva prueba `tests/e2e/11-funciones.spec.js` (5 casos) recorre los flujos como dueña y como clienta. Incluye axe en claro y en oscuro.
- Capturas revisadas: 80–90.

## No comprobado

- iPhone real ni VoiceOver.
- La firma en una pantalla táctil real: se ha probado con el ratón simulado.
- WhatsApp real: se comprueba el enlace que se abre, no el envío.
- El texto del consentimiento es un modelo general. La dueña debe revisarlo con su asesoría.
