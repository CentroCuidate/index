// Bloque 9 — flujos de la dueña: al marcar una cita como hecha se cobra o se descuenta
// del bono en el mismo paso; aviso de citas que se solapan según lo que duran;
// «Deshacer» en lugar de ventanas del navegador; Stock en la barra; Contabilidad en el
// mes; Ajustes con «Avanzado» plegado; ticket sin beneficio a la vista; primer uso.
const { test, expect } = require('@playwright/test');
const { FakeRTDB } = require('./fake/servidor');
const { RUTA, semilla } = require('./fake/semilla');
const { abrir, CAPTURAS } = require('./fake/ayuda');

const AXE = require.resolve('axe-core/axe.min.js');
async function axe(page) {
  await page.addScriptTag({ path: AXE });
  // Medir el estado final: esperar a que acaben las animaciones/transiciones con fin (no las infinitas)
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter((a) => a.playState === 'running' && Number.isFinite(a.effect && a.effect.getComputedTiming().endTime))
    .map((a) => a.finished.catch(() => {}))));
  return page.evaluate(async () => {
    const r = await window.axe.run(document.getElementById('modRoot'), { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
    return r.violations.filter((v) => v.impact !== 'minor').map((v) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  });
}
// «Hoy» en la zona del navegador de las pruebas (Europe/Madrid), no en la del ordenador
// que las lanza: cerca de medianoche UTC ya es otro día en Madrid.
function hoyISO() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid' }).format(new Date());
}
function nuevaBD(cambiar) {
  const db = new FakeRTDB();
  const d = semilla();
  if (cambiar) cambiar(d);
  db.set(RUTA, d);
  return db;
}
const cc = (db) => db.get(RUTA).sedes.cc;
async function esperaNube(page, db, cond) {
  await expect.poll(() => cond(cc(db)), { timeout: 15000 }).toBeTruthy();
}
function conCita(d, extra = {}) {
  d.sedes.cc.appointments.push({ id: 'a1', date: hoyISO(), time: '10:00', duration: 60, clientId: 'c1', clientName: 'Clienta 1', service: 'Masaje relajante', status: 'pending', ...extra });
}
async function abrirAgenda(page) {
  await page.evaluate((f) => { agendaSelectedDate = f; goPage('citas'); try { setAgendaView('dia'); } catch (e) {} renderAgenda(); }, hoyISO());
  await page.waitForTimeout(400);
}
async function marcarHecha(page) {
  await abrirAgenda(page);
  await page.locator('.ag-tl-card', { hasText: 'Clienta 1' }).first().click();
  await page.getByRole('button', { name: 'Marcar la cita como hecha' }).first().click();
  await expect(page.locator('#modRoot')).toContainText('Cerrar sesión');
  await page.getByRole('button', { name: /Marcar como hecha/ }).click();
  await expect(page.locator('#modRoot')).toContainText('¿Cobrar la sesión?');
}

test('cita hecha → descontar del bono en el mismo paso, y se puede deshacer', async ({ browser }) => {
  const db = nuevaBD((d) => {
    conCita(d);
    d.sedes.cc.bonos.push({ id: 'b1', clientId: 'c1', clientName: 'Clienta 1', service: 'Masaje relajante', total: 5, remaining: 3, price: 150, history: [] });
    d.sedes.cc.bonos.push({ id: 'b2', clientId: 'c1', clientName: 'Clienta 1', service: 'Otro', total: 5, remaining: 2, price: 100, expiresAt: '2020-01-01', history: [] });
  });
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  await marcarHecha(page);
  // El bono caducado no se ofrece; el del mismo servicio va primero
  await expect(page.locator('.cobro-cita-opts button', { hasText: 'Descontar del bono' })).toHaveCount(1);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${CAPTURAS}/70-cita-hecha-cobrar-o-bono.png` });
  expect(await axe(page)).toEqual([]);
  await page.locator('.cobro-cita-opts button', { hasText: 'quedan 3' }).click();
  await esperaNube(page, db, (s) => s.bonos.find((b) => b.id === 'b1').remaining === 2);
  let s = cc(db);
  const a = s.appointments.find((x) => x.id === 'a1');
  expect(a.status).toBe('done');
  expect(a.cobro).toBe('bono');
  expect(a.bonoId).toBe('b1');
  const hist = Object.values(s.bonos.find((b) => b.id === 'b1').history || {});
  expect(hist.some((h) => h.apptId === 'a1' && h.action === 'sesion')).toBe(true);
  await expect(page.locator('.ag-tl-card', { hasText: 'Clienta 1' })).toContainText('Bono');
  // Deshacer devuelve la sesión al bono y deja la cita sin cobrar
  await page.locator('.mdc-toast button', { hasText: 'Deshacer' }).click();
  await esperaNube(page, db, (x) => x.bonos.find((b) => b.id === 'b1').remaining === 3);
  s = cc(db);
  expect(s.appointments.find((x) => x.id === 'a1').cobro).toBeUndefined();
  expect(page.__errores).toEqual([]);
  await ctx.close();
});

test('cita hecha → «Cobrar» abre la venta con la clienta y el servicio, y la deja enlazada', async ({ browser }) => {
  const db = nuevaBD((d) => conCita(d));
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  await marcarHecha(page);
  await expect(page.locator('.cobro-cita-opts button', { hasText: 'Descontar del bono' })).toHaveCount(0);
  await page.locator('.cobro-cita-opts button', { hasText: 'Cobrar Masaje relajante' }).click();
  // Ventana del precio del servicio, ya con la clienta elegida
  await expect(page.locator('#pmConfirmBtn')).toBeVisible();
  await expect(page.locator('#modRoot')).toContainText('Masaje relajante');
  await page.click('#pmConfirmBtn');
  // Los servicios preguntan qué productos se han gastado; aquí ninguno
  await page.locator('button[onclick^="confirmSvcProducts"]').click();
  await page.locator('#cartFab:visible, button.nc-act-btn[onclick="openFinalizeModal()"]:visible').first().click();
  await page.click('#pm_Tarjeta');
  await page.click('button[onclick="confirmVenta()"]');
  await esperaNube(page, db, (s) => (s.ventas || []).length === 7);
  let s = cc(db);
  const venta = s.ventas[s.ventas.length - 1];
  expect(venta.clientId).toBe('c1');
  expect(venta.payMethod).toBe('Tarjeta');
  expect(venta.items[0].productName).toBe('Masaje relajante');
  const a = s.appointments.find((x) => x.id === 'a1');
  expect(a.cobro).toBe('venta');
  expect(a.ventaId).toBe(venta.id);
  // El ticket no enseña el beneficio hasta pulsar
  const ver = page.getByRole('button', { name: 'Ver beneficio' });
  await expect(ver).toBeVisible();
  await expect(page.locator('#tktProfit')).toBeHidden();
  await page.screenshot({ path: `${CAPTURAS}/71-ticket-sin-beneficio.png` });
  await ver.click();
  await expect(page.locator('#tktProfit')).toBeVisible();
  // La próxima venta propone el último método de pago
  await page.evaluate(() => { closeModInstant(); activeClient = { id: 'c2', name: 'Clienta 2', phone: '' }; cart = [{ productId: 'p-te', productName: 'Té concentrado', qty: 1, sellPrice: 32, costPrice: 20, cat: 'nutricion' }]; openFinalizeModal(); });
  await expect(page.locator('#pm_Tarjeta')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#checkoutPayMethod')).toHaveValue('Tarjeta');
  expect(page.__errores).toEqual([]);
  await ctx.close();
});

test('una cita que se pisa con otra avisa, propone hueco y permite guardar igualmente', async ({ browser }) => {
  const db = nuevaBD((d) => conCita(d));
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  await abrirAgenda(page);
  const nueva = async (hora) => {
    await page.evaluate((f) => openAppointmentModal(f), hoyISO());
    await page.fill('#apptTime', hora);
    await page.evaluate(() => { const c = document.getElementById('apptClient'); c.value = 'c2'; });
    await page.selectOption('#apptDuration', '60').catch(() => {});
    await page.getByRole('button', { name: /Guardar/ }).last().click();
  };
  // 10:30 con 60 min se pisa con la de 10:00–11:00 (antes solo avisaba si era la misma hora)
  await nueva('10:30');
  const aviso = page.locator('#apptSolape');
  await expect(aviso).toContainText('Se solapa con Clienta 1 (10:00–11:00)');
  await aviso.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${CAPTURAS}/72-cita-solapada.png` });
  expect(await axe(page)).toEqual([]);
  await aviso.getByRole('button', { name: 'Mover a las 11:00' }).click();
  await expect(page.locator('#apptTime')).toHaveValue('11:00');
  await page.getByRole('button', { name: /Guardar/ }).last().click();
  await esperaNube(page, db, (s) => s.appointments.some((a) => a.clientId === 'c2' && a.time === '11:00'));
  // Guardar igualmente
  await nueva('10:15');
  await expect(page.locator('#apptSolape')).toBeVisible();
  await page.locator('#apptSolape').getByRole('button', { name: 'Guardar igualmente' }).click();
  await esperaNube(page, db, (s) => s.appointments.some((a) => a.clientId === 'c2' && a.time === '10:15'));
  // Una cita a las 11:00 después de la de 10:00 de 60 min no se pisa (justo al terminar)
  expect(await page.evaluate((f) => _buscarSolape(f, '12:00', 60, null), hoyISO())).toBeNull();
  expect(page.__errores).toEqual([]);
  await ctx.close();
});

test('borrar una cita o un producto se deshace, sin ventanas del navegador', async ({ browser }) => {
  const db = nuevaBD((d) => conCita(d, { date: '2099-01-10' }));
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  let dialogos = 0;
  page.on('dialog', (d) => { dialogos++; d.dismiss(); });
  await page.evaluate(() => delAppointment('a1', false));
  await esperaNube(page, db, (s) => !(s.appointments || []).some((a) => a.id === 'a1'));
  await page.locator('.mdc-toast button', { hasText: 'Deshacer' }).click();
  await esperaNube(page, db, (s) => (s.appointments || []).some((a) => a.id === 'a1'));
  await page.evaluate(() => delProd('p-aloe'));
  await expect.poll(() => (db.get(RUTA).products || []).some((p) => p.id === 'p-aloe'), { timeout: 15000 }).toBe(false);
  await page.locator('.mdc-toast', { hasText: 'Aloe mango' }).locator('button', { hasText: 'Deshacer' }).click();
  await expect.poll(() => (db.get(RUTA).products || []).some((p) => p.id === 'p-aloe'), { timeout: 15000 }).toBe(true);
  // Cambiar el nombre y limpiar clientes usan ventanas propias
  await page.evaluate(() => editUserName());
  await page.fill('#mdcPromptInput', 'Mari');
  await page.keyboard.press('Enter');
  await expect(page.locator('#hdrUserEl')).toHaveText('¡Hola, Mari!');
  await page.evaluate(() => { sd().clients.push({ id: 'cx', name: 'Sin tel', phone: '' }); cleanClients('nophone'); });
  await expect(page.locator('.mdc-toast', { hasText: '1 cliente eliminado' })).toBeVisible();
  await page.locator('.mdc-toast', { hasText: '1 cliente eliminado' }).locator('button', { hasText: 'Deshacer' }).click();
  expect(await page.evaluate(() => sd().clients.some((c) => c.id === 'cx'))).toBe(true);
  expect(dialogos).toBe(0);
  expect(page.__errores).toEqual([]);
  await ctx.close();
});

test('Stock en la barra, Contabilidad en el mes, Ajustes ordenados y reloj sin segundos', async ({ browser }) => {
  const db = nuevaBD();
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  await expect(page.locator('#nav-stock')).toBeVisible();
  await page.click('#nav-stock');
  await expect(page.locator('#page-stock')).toHaveClass(/active/);
  await expect(page.locator('#nav-stock')).toHaveAttribute('aria-current', 'page');
  // El botón del carrito mide al menos 44 px
  await page.click('#nav-ventas');
  // (medida de diseño, sin la animación de entrada de la tarjeta)
  const caja = await page.locator('.cs-cart').first().evaluate((b) => ({ width: b.offsetWidth, height: b.offsetHeight }));
  expect(caja.width).toBeGreaterThanOrEqual(44);
  expect(caja.height).toBeGreaterThanOrEqual(44);
  await page.screenshot({ path: `${CAPTURAS}/73-barra-con-stock.png` });
  // Contabilidad: abre en «Este mes»
  await page.evaluate(() => goPage('contabilidad'));
  await expect(page.locator('.vd-filter-btn.on', { hasText: 'Este mes' })).toBeVisible();
  // Ajustes: «Mi centro» arriba y «Avanzado» plegado
  await page.evaluate(() => goPage('settings'));
  await expect(page.locator('#page-settings .set-grupo-tit')).toHaveText('Mi centro');
  const av = page.locator('#setAvanzado');
  await expect(av).not.toHaveAttribute('open', '');
  await expect(page.locator('#apiKeySection')).toBeHidden();
  await page.waitForTimeout(1500); // que termine la animación de entrada
  await page.screenshot({ path: `${CAPTURAS}/74-ajustes.png`, fullPage: true });
  await page.locator('#setAvanzado summary').click();
  await expect(page.locator('#syncDiagnosticSection')).toBeVisible();
  expect(await page.locator('#clockEl').textContent()).toMatch(/^\d{2}:\d{2}$/);
  expect(page.__errores).toEqual([]);
  await ctx.close();
});

test('primer uso: guía de 3 pasos que se puede ocultar', async ({ browser }) => {
  const db = nuevaBD((d) => { d.products = []; d.sedes.cc.clients = []; d.sedes.cc.ventas = []; d.sedes.cc.ventaCounter = 1; });
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  await page.evaluate(() => goPage('inicio'));
  const guia = page.locator('.guia-primer-uso');
  await expect(guia).toBeVisible();
  await expect(guia.locator('.guia-paso')).toHaveCount(3);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${CAPTURAS}/75-primer-uso.png` });
  await guia.getByRole('button', { name: 'Ocultar la guía' }).click();
  await expect(page.locator('.guia-primer-uso')).toHaveCount(0);
  // Con datos de verdad no aparece
  const db2 = nuevaBD((d) => conCita(d));
  const p2 = await abrir(await browser.newContext(), db2);
  await p2.evaluate(() => goPage('inicio'));
  await expect(p2.locator('.guia-primer-uso')).toHaveCount(0);
  expect(page.__errores).toEqual([]);
  await ctx.close();
});
