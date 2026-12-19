# Revisión — Bloque 3: seguridad

**Fecha:** 2026-12-19 · **Rama:** `claude/bloque-3-seguridad`

## Qué cambia

**Reservas públicas (A14)**
- Al aprobar una solicitud se normaliza:
  - fecha y hora con formato fijo; si no lo cumplen, no se crea la cita y se avisa;
  - duraciones acotadas;
  - textos sin `<` `>` y con longitud máxima;
  - teléfono solo con números;
  - el nombre del taller sale del propio taller.
- Agenda, inicio, recordatorios, buscador, ficha imprimible, listados de clientas, dietas e importación de calendario muestran los datos como texto (escapados).
- Los botones de WhatsApp solo reciben números.
- Página de talleres (`booking.html`):
  - escape completo;
  - ids de taller validados;
  - política de seguridad de contenidos (CSP);
  - el nombre y el teléfono ya no se escriben nunca en la zona pública del taller (antes había un «formato antiguo» de reserva).
- La app de la dueña tampoco escribe ya datos personales en la zona pública si falla la privada.

**Huella y cierre de sesión (A16)**
- Ya no se guarda la contraseña en el móvil, y se borra la que hubiera de versiones anteriores.
- El botón «Face ID / Huella» de la pantalla de entrada desaparece. La sesión sigue abierta sola. Tras cerrar sesión, el gestor de contraseñas del teléfono (que ya pide Face ID o huella) rellena el formulario.
- «Cerrar sesión» ahora es una hoja con tres opciones:
  - cerrar sesión: borra las claves guardadas (Anthropic, Google Calendar) y las copias locales de asistentes;
  - cerrar sesión y borrar datos de este dispositivo: lo borra todo menos las preferencias;
  - cancelar.
- Si hay cambios sin subir, lo destacado es «Cancelar y esperar a que se suban».

**Eliminar cuenta (A17)**
- Para eliminar hace falta:
  - descargar antes una copia completa, o marcar expresamente «No quiero copia»;
  - escribir ELIMINAR;
  - escribir la contraseña.
- Al terminar se borra todo lo guardado en el dispositivo.

**Reglas de Firebase (`database.rules.json`, hay que publicarlas a mano)**
- En solicitudes, asistentes y zona privada, lo que escribe el público solo puede tener los campos previstos, con tipo y longitud.
- La fecha y la hora deben tener el formato correcto.
- La dueña sigue pudiendo escribir sus campos.

## Pruebas (`npm run verificar`)
- Sintaxis, unitarias y Playwright móvil.
- 5 pruebas nuevas:
  - una solicitud con código no se ejecuta ni al verla, ni al aprobarla, ni en la agenda o la ficha;
  - una hora manipulada no crea cita;
  - no queda contraseña guardada;
  - los dos tipos de cierre de sesión;
  - eliminar cuenta con sus tres requisitos;
  - una reserva pública no deja nombre ni teléfono en la zona pública.
- La prueba del Bloque 1 «cerrar sesión con cambios sin subir» se ha adaptado a la nueva hoja. Sigue comprobando el aviso y que cancelar te deja dentro.

## Revisión visual
- Capturas revisadas: 08 y 20–24.
- Se cambió la hoja de cierre con cambios pendientes, para que el botón principal sea esperar y no cerrar.

## No comprobado / pendiente
- Firebase real y móviles reales, porque la Firebase de las pruebas es simulada.
- Las reglas nuevas no se han probado contra el emulador oficial: solo se ha revisado su formato.
- La CSP de `booking.html` no se ha probado con la Firebase real. Si la página de talleres dejara de cargar tras publicar, es lo primero que hay que mirar.
- No se ha añadido CSP a la app principal (usa muchos servicios externos; queda para más adelante).
- La clave de Anthropic sigue en el navegador (A15): pendiente de decidir dónde moverla.
- El fichaje con huella (jornada) no se ha tocado. Es una confirmación, no un acceso.
