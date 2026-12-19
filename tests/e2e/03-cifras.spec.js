// Bloque 2 — cifras correctas (descuento, anuladas, cheques, stock al anular,
// fechas en hora local, venta al cobrar un taller) y C3 (datos de salud).
const { test, expect } = require('@playwright/test');
const { FakeRTDB } = require('./fake/servidor');
const { RUTA, UID, semilla } = require('./fake/semilla');
const { abrir, vender, esperarSubida, sedeNube, producto, lista, CAPTURAS } = require('./fake/ayuda');

function nuevaBD(cambiar) {
  const db = new FakeRTDB();
  const doc = semilla();
  if (cambiar) cambiar(doc);
  db.set(RUTA, doc);
  return db;
}
const ventasNube = (db) => lista(sedeNube(db, RUTA).ventas);

async function anularUltima(page) {
  await page.evaluate(() => showVentaTicket(sd().ventas[sd().ventas.length - 1]));
  await page.locator('.tkt-btn', { hasText: 'Anular' }).click();
  await page.locator('.sbtn.dan', { hasText: 'Sí, anular' }).click();
  await expect(page.locator('text=/anulada/').first()).toBeVisible();
}

test('descuento: se resta del total, del beneficio y sale en el ticket', async ({ browser }) => {
  const db = nuevaBD();
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  await page.click('#nav-ventas');
  await page.locator('button[onclick="openNewClientModal()"]').first().click();
  await page.locator('#ncClientList div[onclick^="selectSavedClient"]', { hasText: 'Clienta 1' }).first().click();
  await page.locator('.cs-cart[data-pid="p-batido"]').click();
  await page.click('#pmConfirmBtn');
  await page.locator('#cartFab:visible, button.nc-act-btn[onclick="openFinalizeModal()"]:visible').first().click();
  await page.fill('#checkoutDiscount', '10');
  // El total del pedido se actualiza al escribir el descuento
  await expect(page.locator('#coTotalRev')).toHaveText(/40,50/);
  await expect(page.locator('#coTotalProfit')).toHaveText(/10,50/);
  await page.screenshot({ path: `${CAPTURAS}/10-pedido-con-descuento.png` });
  await page.click('button[onclick="confirmVenta()"]');
  await expect(page.locator('text=/VTA-007 · 40,50/').first()).toBeVisible();
  // Ticket: subtotal, descuento y total
  await expect(page.locator('.ticket-totals')).toContainText('Subtotal');
  await expect(page.locator('.ticket-totals')).toContainText('−4,50');
  await expect(page.locator('.ticket-totals .tkt-row.total')).toContainText('40,50');
  await page.screenshot({ path: `${CAPTURAS}/11-ticket-con-descuento.png` });
  await esperarSubida(page);
  const v = ventasNube(db).find((x) => x.ventaNum === 'VTA-007');
  expect(v.totalRevenue).toBe(40.5);
  expect(v.totalProfit).toBe(10.5);
  expect(v.discount).toBe(10);
  expect(v.items[0]).toMatchObject({ gross: 45, revenue: 40.5, profit: 10.5 });
  expect(page.__errores).toEqual([]);
  await ctx.close();
});

test('anular una venta: deja de sumar y devuelve el stock', async ({ browser }) => {
  const db = nuevaBD();
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  await vender(page, { cantidad: 2 });
  await expect(page.locator('#page-ventas')).toContainText('90,00');
  await anularUltima(page);
  await page.click('#nav-ventas');
  // La tarjeta HOY ya no cuenta la venta anulada
  await expect(page.locator('#page-ventas')).toContainText('0,00€');
  await page.screenshot({ path: `${CAPTURAS}/12-tras-anular.png` });
  await esperarSubida(page);
  const doc = db.get(RUTA);
  expect(producto(doc, 'p-batido').stock).toBe(10);
  expect(lista(doc.sedes.cc.ventas).find((x) => x.ventaNum === 'VTA-007').anulada).toBe(true);
  // El informe de inicio y el mes no suman la anulada
  const totalMes = await page.evaluate(() => ventasActivas().filter((v) => v.date.slice(0, 7) === todayISO().slice(0, 7)).reduce((a, v) => a + v.totalRevenue, 0));
  expect(totalMes).toBe(192); // solo las 6 ventas de la semilla: la anulada no suma
  expect(page.__errores).toEqual([]);
  await ctx.close();
});

test('anular un kit devuelve sus componentes, y no más de lo que se descontó', async ({ browser }) => {
  const db = nuevaBD((d) => {
    d.products.push({ id: 'p-kit', name: 'Kit prueba', cat: 'nutricion', stock: 5, minStock: 0, costPrice: 40, sellPrice: 70 });
    d.products.find((p) => p.id === 'p-aloe').stock = 0; // un componente sin stock
    d.sedes.cc.packBundles = { 'Kit prueba': { components: ['Té concentrado', 'Aloe mango'] } };
  });
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  await vender(page, { producto: 'p-kit' });
  await esperarSubida(page);
  let doc = db.get(RUTA);
  expect(producto(doc, 'p-te').stock).toBe(7);
  expect(producto(doc, 'p-aloe').stock).toBe(0);
  await anularUltima(page);
  await esperarSubida(page);
  doc = db.get(RUTA);
  expect(producto(doc, 'p-te').stock).toBe(8); // vuelve el componente
  expect(producto(doc, 'p-aloe').stock).toBe(0); // no se inventa stock que no se descontó
  expect(producto(doc, 'p-kit').stock).toBe(5); // el kit en sí no cambia
  expect(page.__errores).toEqual([]);
  await ctx.close();
});

test('balance: solo cuenta los cheques del año y entran en el resultado', async ({ browser }) => {
  const db = nuevaBD((d) => {
    d.sedes.cc.cheques = [
      { id: 'ch1', amount: 100, date: '2025-06-10', note: 'año anterior' },
      { id: 'ch2', amount: 200, date: '2026-11-10', note: 'este año' },
    ];
  });
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  await page.click('#nav-mas');
  await page.locator('.mas-card[onclick="goPage(\'contabilidad\')"]:visible').click();
  await page.locator('#cstab-balance:visible').click();
  const bal = page.locator('#balanceContent:visible');
  // Ventas 2026: 6 × 32 € = 192 € (beneficio 72 €) + cheque 2026 de 200 €
  await expect(bal.locator('.bk-gold .bk-val')).toHaveText(/392,00/);
  await expect(bal.locator('.bk-blue .bk-val')).toHaveText(/272,00/);
  await page.screenshot({ path: `${CAPTURAS}/13-balance-cheques.png` });
  expect(page.__errores).toEqual([]);
  await ctx.close();
});

test('venta a las 0:30 del 1 de enero se guarda con el día 1 (hora local)', async ({ browser }) => {
  const db = nuevaBD();
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2027-01-01T00:30:00+01:00'));
  await page.close();
  const p2 = await abrir(ctx, db, {});
  await p2.clock.setFixedTime(new Date('2027-01-01T00:30:00+01:00'));
  await vender(p2);
  await esperarSubida(p2);
  expect(ventasNube(db).find((x) => x.ventaNum === 'VTA-007').date).toBe('2027-01-01');
  await ctx.close();
});

test('C3: el progreso público con peso y fotos se borra y no se vuelve a publicar', async ({ browser }) => {
  const TOKEN = 'TOKENPRUEBA1234567890abc';
  const db = nuevaBD((d) => { d.sedes.cc.clients[1].progressToken = TOKEN; });
  db.set('centrocuidate/public/clientProgress/' + TOKEN, { name: 'Clienta 1', pesoActual: 70, altura: 165, photos: { antes: 'x' } });
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  await expect.poll(() => db.get('centrocuidate/public/clientProgress/' + TOKEN), { timeout: 20000 }).toBeNull();
  await esperarSubida(page);
  await expect.poll(() => lista(sedeNube(db, RUTA).clients).find((c) => c.id === 'c1').progressToken, { timeout: 15000 }).toBeUndefined();
  // Una venta a esa clienta no vuelve a publicar nada
  await vender(page, { cliente: 'Clienta 1' });
  await esperarSubida(page);
  await page.waitForTimeout(1500);
  expect(db.get('centrocuidate/public/clientProgress')).toBeNull();
  expect(page.__errores).toEqual([]);
  await ctx.close();
});

test('cobrar una plaza de taller crea la venta una sola vez', async ({ browser }) => {
  const db = nuevaBD();
  const att = 'req_1766000000000_abc';
  db.set('centrocuidate/booking/cc/workshops/w1', {
    name: 'Taller Skin Care', date: '2026-12-28', time: '18:00', price: 25, maxAttendees: 8, dur: 90,
    attendees: { [att]: { requestId: att, status: 'pending_payment', createdAt: new Date().toISOString() } },
  });
  db.set('centrocuidate/booking/cc/attendeesPrivate/w1/' + att, { name: 'Laura Prueba', phone: '600111222' });
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  await page.click('#nav-mas');
  await page.locator('.mas-card[onclick="openWorkshopsModal()"]:visible').click();
  const cobrar = page.locator(`button[onclick*="confirmWorkshopPayment('w1','${att}')"]`);
  if (!(await cobrar.isVisible().catch(() => false))) {
    await page.locator('#workshopsList [onclick]', { hasText: 'Taller Skin Care' }).first().click().catch(() => {});
  }
  await expect(cobrar).toBeVisible({ timeout: 15000 });
  await page.screenshot({ path: `${CAPTURAS}/14-taller-pendiente-de-cobro.png` });
  await cobrar.click();
  await page.locator('.sbtn.dan', { hasText: 'cobrado' }).click();
  await esperarSubida(page);
  let ventas = ventasNube(db).filter((v) => v.tallerRef === 'w1/' + att);
  expect(ventas).toHaveLength(1);
  expect(ventas[0]).toMatchObject({ totalRevenue: 25, payMethod: 'Tarjeta', ventaNum: 'VTA-007' });
  // Si se vuelve a confirmar, no se duplica
  await page.evaluate((a) => _ventaDeTaller(_workshopsCache.w1, 'w1', a, { name: 'Laura Prueba' }, 'Taller Skin Care'), att);
  await esperarSubida(page);
  ventas = ventasNube(db).filter((v) => v.tallerRef === 'w1/' + att);
  expect(ventas).toHaveLength(1);
  await ctx.close();
});
