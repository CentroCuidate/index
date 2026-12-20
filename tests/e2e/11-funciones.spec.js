// Bloque 11 — funciones nuevas: tratamientos que la clienta pide desde la web y la
// dueña aprueba; «Para escribir hoy» (recompras de producto y bonos por renovar);
// tarjeta regalo; consentimiento firmado en pantalla; pedir reseña de Google.
const { test, expect } = require('@playwright/test');
const { FakeRTDB, prepararPagina } = require('./fake/servidor');
const { RUTA, semilla } = require('./fake/semilla');
const { abrir, CAPTURAS } = require('./fake/ayuda');

const AXE = require.resolve('axe-core/axe.min.js');
async function axe(page, selector) {
  await page.addScriptTag({ path: AXE });
  // Medir el estado final: esperar a que acaben las animaciones/transiciones con fin (no las infinitas)
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter((a) => a.playState === 'running' && Number.isFinite(a.effect && a.effect.getComputedTiming().endTime))
    .map((a) => a.finished.catch(() => {}))));
  return page.evaluate(async (sel) => {
    const r = await window.axe.run(document.querySelector(sel), { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
    return r.violations.filter((v) => v.impact !== 'minor').map((v) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  }, selector);
}
// Fechas en la zona del navegador de las pruebas (Europe/Madrid)
function diaISO(desplazamiento = 0) {
  const d = new Date(Date.now() + desplazamiento * 86400000);
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid' }).format(d);
}
function nuevaBD(cambiar) {
  const db = new FakeRTDB();
  const d = semilla();
  // Las ventas de la semilla, antiguas: que no aparezcan como recompras según el día
  d.sedes.cc.ventas.forEach((v) => { v.date = '2020-01-0' + v.ventaNum.slice(-1); });
  if (cambiar) cambiar(d);
  db.set(RUTA, d);
  return db;
}
const cc = (db) => db.get(RUTA).sedes.cc;
const cliente = (db, id) => cc(db).clients.find((c) => c.id === id);
async function espiarWhatsApp(page) {
  await page.evaluate(() => { window.__abiertos = []; window.open = (u) => { window.__abiertos.push(String(u)); return null; }; });
}

test('tratamientos online: la dueña los activa, la clienta pide hora libre y la dueña la aprueba', async ({ browser }) => {
  const manana = diaISO(1);
  // Mañana a las 10:00 ya hay una cita en la agenda
  const db = nuevaBD((d) => d.sedes.cc.appointments.push({ id: 'a-ocupa', date: manana, time: '10:00', duration: 30, serviceId: 'skincare',
    clientId: 'c0', clientName: 'Clienta 0', service: 'Skin Care Personalizado', status: 'pending' }));
  const ctx = await browser.newContext();
  const app = await abrir(ctx, db);

  // 1. La dueña activa los tratamientos online en «Reservas online»
  await app.evaluate(() => openBookingConfigModal());
  await expect(app.locator('#trOn')).toBeVisible();
  await app.check('#trOn');
  // Todos los días (así la prueba no depende del día de la semana)
  for (let d = 0; d < 7; d++) {
    if (!(await app.locator('#trDia' + d).isChecked())) await app.locator(`label.tr-dia:has(#trDia${d})`).click();
  }
  await app.fill('#trIni', '10:00');
  await app.fill('#trFin', '13:00');
  await app.uncheck('#trSvc_spa_facial');
  await app.locator('#trOn').scrollIntoViewIfNeeded();
  await app.screenshot({ path: `${CAPTURAS}/80-config-tratamientos.png` });
  expect(await axe(app, '#modRoot')).toEqual([]);
  // Error claro si el horario no tiene sentido
  await app.fill('#trFin', '09:00');
  await app.getByRole('button', { name: /Guardar/ }).last().click();
  await expect(app.locator('text=La hora de fin debe ser posterior')).toBeVisible();
  await app.fill('#trFin', '13:00');
  await app.getByRole('button', { name: /Guardar/ }).last().click();
  const cfgRuta = 'centrocuidate/booking/cc/config/treatments';
  await expect.poll(() => db.get(cfgRuta), { timeout: 15000 }).toMatchObject({ enabled: true, start: '10:00', end: '13:00' });
  const cfg = db.get(cfgRuta);
  expect(cfg.services.map((s) => s.id)).not.toContain('spa_facial');
  // En la parte pública no va ningún dato de clientas
  expect(JSON.stringify(db.get('centrocuidate/booking/cc/config'))).not.toMatch(/Clienta|60000000/);

  await expect.poll(() => db.get(`centrocuidate/booking/cc/takenSlots/${manana}_10:00`), { timeout: 15000 }).toBe(true);

  // 2. La clienta entra en la web pública
  const web = await ctx.newPage();
  const errWeb = [];
  web.on('pageerror', (e) => errWeb.push(e.message));
  await prepararPagina(web, db);
  await web.goto('booking.html?sede=cc');
  await expect(web.locator('#trGrid .tr-card').first()).toBeVisible();
  await expect(web.locator('.hero-title')).toContainText('cita');
  await web.waitForTimeout(900); // animación de entrada
  await web.screenshot({ path: `${CAPTURAS}/81-web-tratamientos.png`, fullPage: true });
  await web.getByRole('button', { name: 'Pedir cita: Skin Care Personalizado' }).click();
  await web.locator(`#trDias button[onclick*="${manana}"]`).click();
  await expect(web.locator('#trHoras .tr-chip', { hasText: '10:30' })).toBeVisible();
  await expect(web.locator('#trHoras .tr-chip', { hasText: /^10:00$/ })).toHaveCount(0); // ocupada
  // Sin hora no deja enviar
  await web.fill('#bkName', 'Lucía Prueba');
  await web.fill('#bkPhone', '600 123 456');
  await web.check('#bkGdpr');
  await web.click('#payBtn');
  await expect(web.locator('#bkErr')).toContainText('Elige la hora');
  await web.locator('#trHoras .tr-chip', { hasText: '11:00' }).click();
  await expect(web.locator('#bkErr')).not.toBeVisible();
  await expect(web.locator('#trHoras .tr-chip', { hasText: '11:00' })).toHaveAttribute('aria-pressed', 'true');
  await web.screenshot({ path: `${CAPTURAS}/82-web-pedir-cita.png` });
  expect(await axe(web, '#ovl')).toEqual([]);
  await web.click('#payBtn');
  await expect(web.locator('text=¡Solicitud enviada!')).toBeVisible();
  await expect(web.locator('.success-card')).toContainText('Tratamiento');
  await web.screenshot({ path: `${CAPTURAS}/83-web-solicitud-enviada.png` });
  const reqs = Object.values(db.get('centrocuidate/booking/cc/requests') || {});
  expect(reqs).toHaveLength(1);
  expect(reqs[0]).toMatchObject({ isWorkshop: false, serviceId: 'skincare', date: manana, time: '11:00', status: 'pending', paid: false, dur: 30, clientPhone: '600123456' });
  expect(errWeb).toEqual([]);

  // 3. La dueña la aprueba: se crea la cita y el hueco deja de ofrecerse
  await app.evaluate(() => openBookingRequests());
  await expect(app.locator('#modRoot')).toContainText('Lucía Prueba');
  await app.getByRole('button', { name: /Aprobar cita/ }).first().click();
  await expect.poll(() => (cc(db).appointments || []).find((a) => a.clientName === 'Lucía Prueba'), { timeout: 15000 })
    .toMatchObject({ date: manana, time: '11:00', online: true });
  await expect.poll(() => db.get(`centrocuidate/booking/cc/takenSlots/${manana}_11:00`), { timeout: 15000 }).toBe(true);
  // La clienta nueva se crea una sola vez
  expect(cc(db).clients.filter((c) => c.name === 'Lucía Prueba')).toHaveLength(1);
  await web.goto('booking.html?sede=cc');
  await web.getByRole('button', { name: 'Pedir cita: Skin Care Personalizado' }).click();
  await web.locator(`#trDias button[onclick*="${manana}"]`).click();
  await expect(web.locator('#trHoras .tr-chip', { hasText: '10:30' })).toBeVisible();
  await expect(web.locator('#trHoras .tr-chip', { hasText: '11:00' })).toHaveCount(0);
  expect(app.__errores).toEqual([]);
  await ctx.close();
});

test('«Para escribir hoy»: recompra de producto y bono por renovar, con WhatsApp y «Hecho»', async ({ browser }) => {
  const db = nuevaBD((d) => {
    // Clienta 1 compró un batido hace 27 días: se le acaba en 3 (30 días por defecto en nutrición)
    d.sedes.cc.ventas.push({ id: 'v-rec', ventaNum: 'VTA-010', date: diaISO(-27), time: '10:00', clientId: 'c1', clientName: 'Clienta 1', clientPhone: '600000001',
      items: [{ productId: 'p-batido', productName: 'Batido vainilla', cat: 'nutricion', qty: 1, sellPrice: 45, costPrice: 30, revenue: 45, cost: 30, profit: 15 }],
      totalRevenue: 45, totalProfit: 15, totalCost: 30, payMethod: 'Efectivo' });
    // Clienta 2 compró un té marcado «no avisar» (0 días)
    d.products.find((p) => p.id === 'p-te').diasDura = 0;
    d.sedes.cc.ventas.push({ id: 'v-te', ventaNum: 'VTA-011', date: diaISO(-28), time: '10:00', clientId: 'c2', clientName: 'Clienta 2',
      items: [{ productId: 'p-te', productName: 'Té concentrado', cat: 'nutricion', qty: 1, sellPrice: 32, costPrice: 20, revenue: 32, cost: 20, profit: 12 }],
      totalRevenue: 32, totalProfit: 12, totalCost: 20, payMethod: 'Efectivo' });
    d.sedes.cc.bonos.push({ id: 'b1', clientId: 'c3', clientName: 'Clienta 3', service: 'Masaje relajante', total: 5, remaining: 1, price: 150, history: [] });
  });
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  const tarjeta = page.locator('.seg-card');
  await expect(tarjeta).toBeVisible();
  await expect(tarjeta.locator('.seg-item')).toHaveCount(2);
  await expect(tarjeta).toContainText('Batido vainilla');
  await expect(tarjeta).not.toContainText('Té concentrado');
  await expect(tarjeta).toContainText('le queda 1 sesión');
  await tarjeta.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${CAPTURAS}/84-para-escribir-hoy.png` });
  expect(await axe(page, '.seg-card')).toEqual([]);

  await espiarWhatsApp(page);
  await page.getByRole('button', { name: 'WhatsApp a Clienta 3' }).click();
  const enlace = decodeURIComponent((await page.evaluate(() => window.__abiertos))[0]);
  expect(enlace).toContain('600000003');
  expect(enlace).toContain('queda 1 sesión');
  await expect.poll(() => cc(db).bonos[0].renovacionAvisada, { timeout: 15000 }).toBeTruthy();
  await expect(page.locator('.seg-card .seg-item')).toHaveCount(1);

  await page.getByRole('button', { name: 'Hecho: quitar de la lista a Clienta 1' }).click();
  await expect(page.locator('.seg-card')).toHaveCount(0);
  await expect.poll(() => (cliente(db, 'c1').recompraAvisada || {})['p-batido'], { timeout: 15000 }).toBeTruthy();

  // En oscuro también se lee bien
  await page.evaluate(() => {
    (sd().bonos || []).forEach((b) => { delete b.renovacionAvisada; });
    setThemeMode('dark'); renderDashboard();
  });
  await expect(page.locator('.seg-card')).toBeVisible();
  expect(await axe(page, '.seg-card')).toEqual([]);
  await page.locator('.seg-card').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${CAPTURAS}/85-para-escribir-hoy-oscuro.png` });
  expect(page.__errores).toEqual([]);
  await ctx.close();
});

test('tarjeta regalo: al crear un bono de regalo sale la tarjeta con su código', async ({ browser }) => {
  const db = nuevaBD();
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  await page.evaluate(() => openBonoModal());
  await page.selectOption('#bn_client', 'c1');
  await page.fill('#bn_total', '3');
  await page.check('#bn_regalo');
  await expect(page.locator('#bn_regaloDe')).toBeVisible();
  await page.fill('#bn_regaloDe', 'Su hermana Ana');
  await page.screenshot({ path: `${CAPTURAS}/86-bono-regalo.png` });
  await page.locator('#modRoot .sbtn.pri', { hasText: 'Guardar' }).click();
  await expect(page.locator('.regalo-tarjeta')).toBeVisible();
  await expect(page.locator('.regalo-tarjeta')).toContainText('Para Clienta 1');
  await expect(page.locator('.regalo-tarjeta')).toContainText('De parte de Su hermana Ana');
  await page.screenshot({ path: `${CAPTURAS}/87-tarjeta-regalo.png` });
  expect(await axe(page, '#modRoot')).toEqual([]);
  await expect.poll(() => ((cc(db).bonos || [])[0] || {}).regalo, { timeout: 15000 }).toBeTruthy();
  expect(cc(db).bonos[0].regalo.codigo).toMatch(/^R-[A-Z2-9]{6}$/);
  await espiarWhatsApp(page);
  await page.getByRole('button', { name: /Enviar por WhatsApp/ }).click();
  const enlace = decodeURIComponent((await page.evaluate(() => window.__abiertos))[0]);
  expect(enlace).toContain('Su hermana Ana te regala 3 sesiones');
  expect(enlace).toContain(cc(db).bonos[0].regalo.codigo);
  // Desde la ficha de la clienta se puede volver a abrir
  await page.evaluate(() => { closeModInstant(); openClientDetail('c1'); });
  await page.getByRole('button', { name: 'Ver tarjeta regalo' }).click();
  await expect(page.locator('.regalo-tarjeta')).toBeVisible();
  expect(page.__errores).toEqual([]);
  await ctx.close();
});

test('consentimiento: se firma en pantalla y queda en la ficha', async ({ browser }) => {
  const db = nuevaBD();
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  await page.evaluate(() => openClientDetail('c1'));
  await expect(page.locator('.consent-ficha')).toContainText('Sin consentimiento firmado');
  await page.getByRole('button', { name: 'Firmar ahora' }).click();
  await expect(page.locator('#cfPad')).toBeVisible();
  // Sin firma no se guarda
  await page.getByRole('button', { name: 'Firmar y guardar' }).click();
  await expect(page.locator('#cfErr')).toContainText('Falta la firma');
  // Firma con el dedo / ratón
  await page.locator('#cfPad').scrollIntoViewIfNeeded();
  const caja = await page.locator('#cfPad').boundingBox();
  await page.mouse.move(caja.x + 30, caja.y + caja.height * 0.6);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(caja.x + 30 + i * 18, caja.y + caja.height * (0.6 + 0.25 * Math.sin(i / 2)));
  await page.mouse.up();
  await page.screenshot({ path: `${CAPTURAS}/88-consentimiento-firma.png` });
  expect(await axe(page, '#modRoot')).toEqual([]);
  await page.getByRole('button', { name: 'Firmar y guardar' }).click();
  await expect(page.locator('.consent-ficha.ok')).toContainText('Consentimiento firmado');
  await expect.poll(() => (cliente(db, 'c1').consentimientos || []).length, { timeout: 15000 }).toBe(1);
  const k = cliente(db, 'c1').consentimientos[0];
  expect(k.nombre).toBe('Clienta 1');
  expect(k.firma).toMatch(/^M\d+ \d+L/);
  expect(k.texto.length).toBeGreaterThan(100);
  await page.locator('.consent-ficha .consent-ver', { hasText: 'Ver' }).click();
  await expect(page.locator('svg.consent-firma')).toBeVisible();
  await page.screenshot({ path: `${CAPTURAS}/89-consentimiento-ver.png` });
  // Al cerrar la sesión de una clienta sin firmar se avisa
  await page.evaluate(() => {
    sd().appointments.push({ id: 'a9', date: _isoLocal(new Date()), time: '10:00', clientId: 'c2', clientName: 'Clienta 2', service: 'Masaje relajante', status: 'pending' });
    closeModInstant(); dashMarkDone('a9');
  });
  await expect(page.locator('#modRoot .consent-ficha')).toContainText('no ha firmado el consentimiento');
  expect(page.__errores).toEqual([]);
  await ctx.close();
});

test('reseñas: se guarda el enlace en Ajustes y el ticket ofrece pedirla una vez', async ({ browser }) => {
  const db = nuevaBD();
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  await page.evaluate(() => goPage('settings'));
  await page.fill('#resenasUrlInp', 'http://inseguro.test');
  await page.getByRole('button', { name: 'Guardar enlace' }).click();
  await expect(page.locator('text=El enlace debe empezar por https://')).toBeVisible();
  await page.fill('#resenasUrlInp', 'https://g.page/r/prueba/review');
  await page.getByRole('button', { name: 'Guardar enlace' }).click();
  await expect.poll(() => cc(db).resenasUrl, { timeout: 15000 }).toBe('https://g.page/r/prueba/review');
  await page.locator('#resenasSection').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${CAPTURAS}/90-ajustes-resenas.png` });

  await page.evaluate(() => showVentaTicket(sd().ventas.find((v) => v.id === 'v-ant1')));
  await espiarWhatsApp(page);
  await page.getByRole('button', { name: /Pedir reseña/ }).click();
  const enlace = decodeURIComponent((await page.evaluate(() => window.__abiertos))[0]);
  expect(enlace).toContain('600000001');
  expect(enlace).toContain('https://g.page/r/prueba/review');
  await expect(page.getByRole('button', { name: /Reseña pedida/ })).toBeDisabled();
  await expect.poll(() => cliente(db, 'c1').resenaPedida, { timeout: 15000 }).toBeTruthy();
  // A la misma clienta no se le vuelve a ofrecer
  await page.evaluate(() => { closeModInstant(); showVentaTicket(sd().ventas.find((v) => v.id === 'v-ant1')); });
  await expect(page.locator('.ticket-actions')).toBeVisible();
  await expect(page.locator('#btnResena')).toHaveCount(0);
  expect(page.__errores).toEqual([]);
  await ctx.close();
});
