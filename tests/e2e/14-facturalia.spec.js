// Centro Cuídate → Facturalia: cada venta cobrada con tarjeta, transferencia o Bizum se envía
// a Facturalia para emitir su factura (serie CC). Facturalia se simula aquí con las mismas
// reglas que la real: clave Bearer, modo ensayo/real, no duplica una venta, efectivo no.
const { test, expect } = require('@playwright/test');
const { FakeRTDB } = require('./fake/servidor');
const { RUTA, UID, semilla } = require('./fake/semilla');
const { abrir, esperarSubida, sedeNube, lista, CAPTURAS } = require('./fake/ayuda');

const URL_FAC = 'https://facturalia-pruebas.vercel.app';
const CLAVE = 'fcc1.' + 'A'.repeat(40);
const AXE = require.resolve('axe-core/axe.min.js');

// Facturalia simulada
function facturalia() {
  const est = { modo: 'ensayo', caida: false, recibidas: [], emitidas: {}, n: 0 };
  est.atender = async (route) => {
    const req = route.request();
    const cors = { 'access-control-allow-origin': 'https://cc.test', 'access-control-allow-headers': 'Authorization, Content-Type', 'access-control-allow-methods': 'POST, OPTIONS', 'content-type': 'application/json' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (est.caida) return route.abort('connectionrefused');
    if (req.headers().authorization !== 'Bearer ' + CLAVE) return route.fulfill({ status: 401, headers: cors, body: JSON.stringify({ error: 'Clave no válida' }) });
    const b = JSON.parse(req.postData() || '{}');
    const ok = (d) => route.fulfill({ status: 200, headers: cors, body: JSON.stringify({ ok: true, ...d }) });
    if (b.accion === 'probar') return ok({ modo: est.modo, titular: 'MDC Leiva Wellness' });
    const v = b.venta; est.recibidas.push(v);
    if (v.metodo === 'Efectivo') return route.fulfill({ status: 422, headers: cors, body: JSON.stringify({ error: 'Las ventas en efectivo no se facturan automáticamente.' }) });
    if (est.modo === 'ensayo') return ok({ modo: 'ensayo', numeroProvisional: 'CC2026-' + String(est.n + 1).padStart(4, '0'), total: v.total, simplificada: !v.cliente });
    if (!est.emitidas[v.id]) est.emitidas[v.id] = 'CC2026-' + String(++est.n).padStart(4, '0');
    return ok({ modo: 'real', numero: est.emitidas[v.id], fecha: v.fecha, total: v.total, simplificada: !v.cliente });
  };
  return est;
}

async function venderCon(page, { cliente = 'Clienta 1', producto, metodo, nif, captura }) {
  await page.click('#nav-ventas');
  await page.locator('button[onclick="openNewClientModal()"]').first().click();
  await page.locator('#ncClientList div[onclick^="selectSavedClient"]', { hasText: cliente }).first().click();
  await page.locator(`.cs-cart[data-pid="${producto}"]`).click();
  await expect(page.locator('#pmConfirmBtn')).toBeVisible();
  await page.click('#pmConfirmBtn');
  // Los servicios abren «Productos del pack»: se añade sin productos asociados
  const pack = page.locator('button[onclick^="confirmSvcProducts"]');
  if (await pack.isVisible({ timeout: 1500 }).catch(() => false)) await pack.click();
  await page.locator('#cartFab:visible, button.nc-act-btn[onclick="openFinalizeModal()"]:visible').first().click();
  await expect(page.locator('button[onclick="confirmVenta()"]')).toBeVisible();
  await page.click(`#pm_${metodo}`);
  if (nif) {
    await page.getByLabel('Factura con NIF (empresa o la clienta la pide)').check();
    await page.fill('#coFacNombre', nif.nombre);
    await page.fill('#coFacNif', nif.nif);
    await page.fill('#coFacDir', nif.direccion);
    if (captura) await page.screenshot({ path: `${CAPTURAS}/${captura}.png` });
  }
  await page.click('button[onclick="confirmVenta()"]');
}
const cerrarTicket = async (page) => { await page.locator('.tkt-btn.close').click(); await expect(page.locator('.tkt-btn.close')).toHaveCount(0); };

test('ventas con tarjeta, transferencia o Bizum se facturan en Facturalia; el efectivo no', async ({ browser }) => {
  const db = new FakeRTDB();
  db.set(RUTA, semilla());
  const fac = facturalia();
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  await page.route(URL_FAC + '/**', fac.atender);

  // 1. Ajustes › Facturalia: pegar dirección y clave, probar
  await page.evaluate(() => goPage('settings'));
  const card = page.locator('#facturaliaSection');
  await card.scrollIntoViewIfNeeded();
  await page.fill('#facClave', CLAVE);
  await page.fill('#facUrl', 'https://otra-web.example.com');
  await card.getByRole('button', { name: 'Guardar y probar' }).click();
  await expect(page.locator('span', { hasText: /debe ser la de Vercel/ }).first()).toBeVisible();
  await page.fill('#facUrl', URL_FAC + '/');
  await card.getByRole('button', { name: 'Guardar y probar' }).click();
  await expect(page.locator('span', { hasText: /Facturalia conectada/ }).first()).toBeVisible();
  await expect(card.locator('.fac-est.ok')).toContainText('ensayo');
  await card.screenshot({ path: `${CAPTURAS}/14-ajustes-facturalia.png` });
  // La clave va a la config privada de la cuenta, nunca a los datos
  await expect.poll(() => (db.get(`centrocuidate/users/${UID}/config/facturalia`) || {}).clave).toBe(CLAVE);
  expect(JSON.stringify(db.get(RUTA))).not.toContain(CLAVE);
  await page.addScriptTag({ path: AXE });
  // Medir el estado final: esperar a que acaben las animaciones/transiciones con fin (no las infinitas)
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter((a) => a.playState === 'running' && Number.isFinite(a.effect && a.effect.getComputedTiming().endTime))
    .map((a) => a.finished.catch(() => {}))));
  const fallos = await page.evaluate(async () => (await window.axe.run(document.getElementById('facturaliaSection'), { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } })).violations.filter((v) => v.impact !== 'minor').map((v) => v.id));
  expect(fallos).toEqual([]);

  // 2. Ensayo: una venta con tarjeta se envía y queda como «ensayo»
  await venderCon(page, { producto: 's-masaje', metodo: 'Tarjeta' });
  await expect(page.locator('.fac-tkt')).toContainText(/pendiente|ensayo/);
  await expect.poll(() => fac.recibidas.length).toBe(1);
  expect(fac.recibidas[0]).toMatchObject({ metodo: 'Tarjeta', total: 40, lineas: [{ concepto: 'Masaje relajante', importe: 40, tipo: 'servicio' }] });
  await cerrarTicket(page);
  await expect.poll(() => page.evaluate(() => (sd().ventas.find((v) => v.factura) || {}).factura?.estado)).toBe('ensayo');

  // 3. Efectivo: no se envía
  await venderCon(page, { producto: 'p-te', metodo: 'Efectivo' });
  await cerrarTicket(page);
  await page.waitForTimeout(2000);
  expect(fac.recibidas.length).toBe(1);

  // 4. Facturalia pasa a REAL: la venta del ensayo se factura de verdad
  fac.modo = 'real';
  await page.evaluate(() => facturaliaProcesar(true));
  await expect.poll(() => page.evaluate(() => sd().ventas.filter((v) => v.factura && v.factura.estado === 'emitida').map((v) => v.factura.numero))).toEqual(['CC2026-0001']);

  // 5. Facturalia caída: la venta espera con aviso y se envía al reintentar (con NIF y producto al 10 %)
  fac.caida = true;
  await venderCon(page, { cliente: 'Clienta 2', producto: 'p-batido', metodo: 'Transferencia', nif: { nombre: 'Clienta Dos SL', nif: 'B12345674', direccion: 'C/ Real 3, Coín' }, captura: '14-pedido-factura-nif' });
  await cerrarTicket(page);
  const aviso = page.locator('#facAvisoVentas .fac-aviso');
  await expect(aviso).toContainText('1 factura sin enviar a Facturalia');
  // Esperar a que el envío automático (1,2 s después de la venta) haya fallado de verdad
  await expect.poll(() => page.evaluate(() => !_facEnviando && !!_facError)).toBe(true);
  await expect(aviso).toContainText('1 factura sin enviar a Facturalia');
  await page.screenshot({ path: `${CAPTURAS}/14-aviso-pendientes.png` });
  fac.caida = false;
  await aviso.getByRole('button', { name: 'Reintentar' }).click();
  await expect(aviso).toHaveCount(0);
  const ultima = fac.recibidas.at(-1);
  expect(ultima).toMatchObject({ metodo: 'Transferencia', cliente: { nombre: 'Clienta Dos SL', nif: 'B12345674', direccion: 'C/ Real 3, Coín' }, lineas: [{ tipo: 'producto', iva: 10, importe: 45 }] });

  // 6. Una venta ya facturada no se edita (se rectifica en Facturalia)
  const id = await page.evaluate(() => sd().ventas.find((v) => v.factura && v.factura.numero === 'CC2026-0002').id);
  await page.evaluate((i) => editVenta(i), id);
  await expect(page.locator('span', { hasText: /ya tiene la factura CC2026-0002/ }).first()).toBeVisible();

  // 7. El resultado queda guardado en la nube (lo ven los demás dispositivos)
  await esperarSubida(page);
  const nube = lista(sedeNube(db, RUTA).ventas).filter((v) => v.factura).map((v) => v.factura.numero).sort();
  expect(nube).toEqual(['CC2026-0001', 'CC2026-0002']);
  // El cliente guarda sus datos fiscales para la próxima vez
  expect(lista(sedeNube(db, RUTA).clients).find((c) => c.name === 'Clienta 2')).toMatchObject({ nif: 'B12345674' });
  expect(page.__errores).toEqual([]);
});

test('un NIF mal escrito no deja cerrar la venta ni toca el stock', async ({ browser }) => {
  const db = new FakeRTDB();
  db.set(RUTA, semilla());
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  const antes = await page.evaluate(() => data.products.find((p) => p.id === 'p-batido').stock);
  await venderCon(page, { producto: 'p-batido', metodo: 'Tarjeta', nif: { nombre: 'Ana', nif: '1234567', direccion: 'x' } });
  await expect(page.locator('span', { hasText: /DNI\/NIF de la clienta no es válido/ }).first()).toBeVisible();
  expect(await page.evaluate(() => data.products.find((p) => p.id === 'p-batido').stock)).toBe(antes);
  expect(await page.evaluate(() => sd().ventas.length)).toBe(6);
});
