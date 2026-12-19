# Revisión — C3 y Bloque 2: cifras correctas

**Fecha:** 2026-12-19 · **Rama:** `claude/bloque-2-cifras`

## Qué cambia

**C3 · Datos de salud**
- El enlace de progreso ya no publica peso, altura, historial de peso ni fotos.
- Con las fichas de salud desactivadas, la app borra al arrancar el progreso que estuviera publicado y olvida el enlace; también al borrar una clienta.
- Reglas de referencia: `public` deja de ser legible (hay que publicarlas a mano).

**Bloque 2 · Cifras**
- **Descuento:** se resta de verdad del total, del beneficio y de la facturación. El pedido muestra el total con descuento al escribirlo y el ticket (pantalla y PDF) muestra subtotal, descuento y total.
- **Ventas anuladas:** dejan de sumar en todas las cifras (hoy, mes, informes, estadísticas de clientas, resúmenes, gráficas).
- **Cheques HBL:** en el balance solo cuentan los del año que se ve y entran en el resultado; los totales históricos también los incluyen.
- **Stock al anular:** se devuelve exactamente lo que se descontó (componentes de kits, productos de servicios, sin inventar stock que estaba a 0).
- **Fechas en hora local** en toda la app y en la web de reservas (antes, de 0 a 1 h se guardaba el día anterior).
- **Taller cobrado:** al pulsar «Cobrado» se apunta la venta (una sola vez).
- PDF del ticket: ahora sale el nombre de cada producto (antes salía vacío).

## Pruebas (`npm run verificar`, todo en verde)
- Sintaxis 6/6 · unitarias 12/12 · Playwright móvil 16/16 (9 del bloque 1 + 7 nuevas):
  descuento, anular (totales y stock), anular kit con componente a 0, balance con cheques de dos años, venta a las 0:30 del 1 de enero, C3 (borrado del progreso público), cobro de taller sin duplicar.

## Revisión visual
Capturas 10–14 revisadas. Se corrigió «-0,00 €» en gastos y que los totales históricos no incluyeran los cheques.

## No comprobado / decisiones
- Firebase real y móviles reales (Firebase simulada).
- **Ventas antiguas con descuento** no se recalculan: su total sigue siendo el precio completo (para no cambiar cifras ya pasadas a la gestora sin su visto bueno).
- Si las reglas reales no permiten escribir en `public`, el borrado del progreso fallará en silencio (y entonces tampoco se publicó nunca).
- Las reservas pendientes de pago sin fecha se liberan solas (A10): se verá en el Bloque 4.
