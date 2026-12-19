// Bloque 1 — "no perder datos": ventas que llegan a la nube, dos móviles a la
// vez, ventas sin conexión y cierres de pestaña con cambios pendientes.
const { test, expect } = require('@playwright/test');
const { FakeRTDB } = require('./fake/servidor');
const { RUTA, semilla } = require('./fake/semilla');
const { abrir, vender, esperarSubida, sedeNube, producto, lista, CAPTURAS } = require('./fake/ayuda');

function nuevaBD() { const db = new FakeRTDB(); db.set(RUTA, semilla()); return db; }

test('una venta desde el móvil llega a la nube y descuenta stock', async ({ browser }) => {
  const db = nuevaBD();
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  const num = await vender(page, { captura: '01-pedido-antes-de-confirmar' });
  expect(num).toBe('VTA-007');
  await esperarSubida(page);
  await page.screenshot({ path: `${CAPTURAS}/02-venta-hecha.png` });
  const doc = db.get(RUTA);
  const ventas = lista(doc.sedes.cc.ventas);
  expect(ventas.map((v) => v.ventaNum)).toContain('VTA-007');
  expect(ventas).toHaveLength(7);
  expect(producto(doc, 'p-batido').stock).toBe(9);
  expect(doc.sedes.cc.ventaCounter).toBe(8);
  expect(page.__errores).toEqual([]);
  await ctx.close();
});

test('dos móviles venden a la vez: no se pierde ninguna venta ni se repite número', async ({ browser }) => {
  const db = nuevaBD();
  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();
  const a = await abrir(ctxA, db);
  const b = await abrir(ctxB, db);
  // Ambos venden "a la vez" (sin haber visto la venta del otro)
  db.offline.add(b); await b.evaluate(() => window.__fakeFb.setOnline(false));
  await vender(a, { cliente: 'Clienta 1', cantidad: 1 });
  await vender(b, { cliente: 'Clienta 2', cantidad: 2 });
  await esperarSubida(a);
  db.offline.delete(b); await b.evaluate(() => window.__fakeFb.setOnline(true));
  await esperarSubida(b);
  // Dar tiempo a que A reciba lo de B
  await expect.poll(async () => a.evaluate(() => sd().ventas.length), { timeout: 15000 }).toBe(8);
  const doc = db.get(RUTA);
  const nums = lista(doc.sedes.cc.ventas).map((v) => v.ventaNum);
  expect(nums).toHaveLength(8);
  expect(new Set(nums).size).toBe(8);
  expect(producto(doc, 'p-batido').stock).toBe(7); // 10 − 1 − 2
  expect(doc.sedes.cc.ventaCounter).toBe(9);
  // Ningún producto duplicado (los servicios que añade la app tienen id fijo)
  const nombres = lista(doc.products).map((p) => p.name);
  expect(new Set(nombres).size).toBe(nombres.length);
  // Lo que ve cada móvil coincide con la nube
  for (const p of [a, b]) {
    const local = await p.evaluate(() => ({ n: sd().ventas.map((v) => v.ventaNum).sort(), s: data.products.find((x) => x.id === 'p-batido').stock }));
    expect(local.n).toEqual([...nums].sort());
    expect(local.s).toBe(7);
    expect(await p.evaluate(() => data.products.length)).toBe(nombres.length);
  }
  await b.click('#nav-ventas');
  await b.screenshot({ path: `${CAPTURAS}/03-segundo-movil-tras-sincronizar.png` });
  expect(a.__errores.concat(b.__errores)).toEqual([]);
  await ctxA.close(); await ctxB.close();
});

test('venta sin conexión: se guarda en el móvil, sobrevive al cerrar y se sube al volver', async ({ browser }) => {
  const db = nuevaBD();
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  db.offline.add(page); await page.evaluate(() => window.__fakeFb.setOnline(false));
  await vender(page, { cliente: 'Clienta 3' });
  // El indicador avisa de que hay cambios pendientes
  await expect.poll(() => page.evaluate(() => _syncPendingCount())).toBeGreaterThan(0);
  const titulo = await page.locator('#syncDot2').getAttribute('title');
  expect(titulo || '').toMatch(/pendientes de subir/);
  await page.screenshot({ path: `${CAPTURAS}/04-venta-sin-conexion.png` });
  expect(lista(sedeNube(db, RUTA).ventas)).toHaveLength(6); // aún no está en la nube
  await page.close(); // la dueña cierra la app sin conexión

  const page2 = await abrir(ctx, db); // vuelve a abrirla ya con conexión
  await esperarSubida(page2);
  const doc = db.get(RUTA);
  expect(lista(doc.sedes.cc.ventas).map((v) => v.ventaNum)).toContain('VTA-007');
  expect(producto(doc, 'p-batido').stock).toBe(9);
  expect(await page2.evaluate(() => sd().ventas.length)).toBe(7);
  expect(page2.__errores).toEqual([]);
  await ctx.close();
});

test('crear un bono y cerrar enseguida: el bono no se pierde', async ({ browser }) => {
  const db = nuevaBD();
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  // El bono se guarda con espera (debounce): antes se perdía al cerrar enseguida
  await page.evaluate(() => openBonoModal());
  await page.selectOption('#bn_client', 'c4');
  await page.selectOption('#bn_service', 'Masaje relajante');
  await page.fill('#bn_total', '5');
  await page.fill('#bn_price', '150');
  await page.locator('button[onclick^="saveBono"]').click();
  await expect(page.locator('text=/Bono creado/').first()).toBeVisible();
  await page.close(); // cierre inmediato

  const page2 = await abrir(ctx, db);
  await esperarSubida(page2);
  const cc = sedeNube(db, RUTA);
  const bonos = lista(cc.bonos);
  expect(bonos).toHaveLength(1);
  expect(bonos[0]).toMatchObject({ clientName: 'Clienta 4', total: 5, price: 150 });
  expect(lista(cc.ventas).some((v) => /^B-/.test(v.ventaNum) && v.totalRevenue === 150)).toBe(true);
  expect(page2.__errores).toEqual([]);
  await ctx.close();
});
