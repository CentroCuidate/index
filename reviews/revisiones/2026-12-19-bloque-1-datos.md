# Revisión — Bloque 1: no perder datos

**Fecha:** 2026-12-19 · **Rama:** `claude/bloque-1-datos`

## Qué cambia

- **Guardado por cambios (bandeja de salida).** Cada cambio se apunta en el móvil (persistente) y se sube a la nube con una transacción que *mezcla* en vez de sobrescribir el documento entero. Si no hay conexión, los cambios esperan en el móvil y se suben al volver, aunque se cierre la app.
- **Dos dispositivos a la vez:** se conservan las ventas de ambos; si chocan los números de venta, la segunda se renumera (y sus movimientos de stock) y se avisa. El stock se descuenta sumando, no pisando.
- **Protección contra pérdidas grandes:** si una subida fuera a dejar muchas menos ventas, clientes, citas o productos, se detiene y se pregunta.
- **`fbSave()` devuelve un resultado real** (`{ok, motivo}`) y el indicador de sincronización dice cuántos cambios esperan en el móvil.
- **Restaurar copia:** ahora funciona también con copias cifradas `.enc.json`, se comprueba en la nube y solo dice «comprobada en la nube» si es verdad; si no hay conexión avisa de que aún NO está en la nube.
- **Copias completas:** la copia descargada incluye también fichaje, stock, reservas y dietas (no las fotos) y marca la copia como hecha (recordatorio mensual).
- **Cerrar sesión con cambios sin subir:** avisa antes de perderlos.
- **Servicios por defecto con id fijo:** evitaba que dos móviles los duplicasen al unir cambios (encontrado en esta revisión).
- **Avisos largos** se muestran enteros en varias líneas en vez de cortarse con «…».

## Pruebas (`npm run verificar`, todo en verde)

- Sintaxis de todos los scripts (`tools/check-scripts.mjs`): 6/6.
- Unitarias del motor de sincronización (`tests/unit/sync.test.mjs`): 12/12.
- Playwright en móvil (iPhone 13) con una Firebase simulada: 9/9 (y repetidas 2 veces las de ventas):
  1. Venta desde el móvil → llega a la nube, stock 10→9.
  2. Dos móviles venden a la vez → 8 ventas, sin números repetidos, stock 10→7, sin productos duplicados.
  3. Venta sin conexión → sobrevive a cerrar la app y se sube al reabrir.
  4. Bono y cierre inmediato → no se pierde.
  5. Descargar copia → incluye datos y extras, marca la copia.
  6. Restaurar `.json` → comprobada en la nube.
  7. Restaurar `.enc.json` → funciona (antes fallaba).
  8. Restaurar sin conexión → avisa y se sube al volver.
  9. Cerrar sesión con cambios pendientes → avisa y permite cancelar.

## Revisión visual (capturas en `test-results/capturas/`)

Revisadas como usuaria. Se corrigieron dos cosas vistas en las capturas: avisos importantes cortados con «…» y el aviso «Restaurando…» que seguía visible tras terminar.

## Lo que NO se ha podido comprobar

- **Firebase real:** las pruebas usan una Firebase simulada. No se ha probado contra la base de datos real ni en móviles reales. Hay que probarlo en el móvil tras el despliegue.
- Cambios hechos en el móvil **antes** de esta versión que nunca se subieron no se pueden recuperar.
- Restaurar copia recupera los datos principales; los extras (fichaje, reservas…) se guardan en el archivo pero no se restauran automáticamente.
- Las reglas de Firebase **no cambian** en este bloque.
