# Revisión — Ventas de Centro Cuídate facturadas en Facturalia (fase 2)

Fecha: 2026-12-20 · Rama: `claude/cc-facturalia`

## Qué cambia para la dueña
- Caja: cuatro formas de cobro (Efectivo, Tarjeta, Transferencia, Bizum) y casilla «Factura con NIF» con nombre, NIF y dirección, que se recuerdan en la ficha de la clienta.
- Las ventas cobradas con tarjeta, transferencia o Bizum (también bonos y talleres) se envían solas a Facturalia. El ticket muestra el número de factura.
- Si Facturalia no responde, la venta se guarda igual y Ventas muestra «N facturas sin enviar a Facturalia» con «Reintentar». Se reintenta sola cada 3 minutos y al volver la conexión.
- Una venta ya facturada no se edita: se rectifica en Facturalia.
- Ajustes › Facturalia: dirección, clave, formas de cobro, fecha «desde», IVA de los productos, «Guardar y probar», «Enviar pendientes» y «Desconectar».
- La caja del día cuenta las transferencias y los bonos por su forma de cobro.

## Verificación
- `npm run verificar`: sintaxis de 8 scripts, unitarias y Playwright (móvil), 71/71 pruebas en verde, con accesibilidad (axe) en claro y oscuro.
- Prueba nueva `14-facturalia.spec.js` con Facturalia simulada:
  - en ensayo no emite, y al pasar a real se emite `CC2026-0001`;
  - el efectivo no se envía;
  - con Facturalia caída sale el aviso y «Reintentar» factura con NIF y producto con IVA 10 %;
  - una venta facturada no se puede editar;
  - la clave queda en la configuración privada;
  - un NIF mal escrito no cierra la venta ni toca el stock.
- Capturas revisadas: Ajustes, aviso de pendientes y caja con NIF.

## No verificado
- Conexión con la Facturalia real y el Drive real: falta desplegar la fase 1 en Facturalia y probarla en modo ensayo con la cuenta real.
- El iPhone real (las pruebas emulan un iPhone 13 en Chromium).
- El criterio de IVA de los servicios lo debe validar la gestora.
