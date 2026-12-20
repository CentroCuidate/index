// Bloque 4 — reservas fiables: éxito solo si se guarda (A9), pendientes de
// pago visibles y sin borrado automático (A10), aforo atómico (A11),
// cancelar taller conservando inscritas (A12) y citas a Google Calendar (A18).
const { test, expect } = require('@playwright/test');
const { FakeRTDB, prepararPagina } = require('./fake/servidor');
const { RUTA, semilla } = require('./fake/semilla');
const { abrir, CAPTURAS } = require('./fake/ayuda');

const WS = 'centrocuidate/booking/cc/workshops';
function taller(db, id, extra = {}) {
  db.set(`${WS}/${id}`, { id, name: 'Taller Piel', date: '2099-05-10', time: '18:00', dur: 90, maxAttendees: 8, price: 0, ...extra });
}
function nuevaBD() {
  const db = new FakeRTDB();
  db.set(RUTA, semilla());
  return db;
}
async function abrirWeb(ctx, db) {
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await prepararPagina(page, db);
  await page.goto('booking.html?sede=cc');
  page.__errores = errores;
  return page;
}
async function rellenar(page, nombre) {
  await page.locator('.ws-card .ws-cta').first().click();
  await page.fill('#bkName', nombre);
  await page.fill('#bkPhone', '600111222');
  await page.check('#bkGdpr');
}

test('si Firebase rechaza la reserva, la clienta NO ve «reservada» y puede reintentar', async ({ browser }) => {
  const db = nuevaBD();
  taller(db, 'w1', { price: 20, sumupLink: 'https://pay.sumup.com/b2c/x' });
  db.rechazar = (m, p) => m !== 'GET' && p.includes('/requests/');
  const ctx = await browser.newContext();
  const page = await abrirWeb(ctx, db);
  await rellenar(page, 'Laura');
  await page.click('#payBtn');
  await expect(page.locator('#bkErr')).toContainText('No se ha podido guardar');
  await expect(page.locator('text=Plaza reservada')).toHaveCount(0);
  await expect(page.locator('#payBtn')).toBeEnabled();
  await page.screenshot({ path: `${CAPTURAS}/30-reserva-rechazada.png` });
  // Vuelve la conexión normal: el segundo intento sí funciona
  db.rechazar = null;
  await page.click('#payBtn');
  await expect(page.locator('text=Plaza reservada')).toBeVisible();
  await expect(page.locator('.pay-note')).toContainText('48 horas');
  await expect(page.locator('.pay-note')).toContainText('Laura');
  await page.screenshot({ path: `${CAPTURAS}/31-pantalla-pago.png` });
  expect(Object.keys(db.get(`${WS}/w1/attendees`) || {}).length).toBe(1);
  expect(page.__errores).toEqual([]);
  await ctx.close();
});

test('dos clientas a la vez por la última plaza: solo entra una', async ({ browser }) => {
  const db = nuevaBD();
  taller(db, 'w1', { maxAttendees: 1 });
  const ctx = await browser.newContext();
  const a = await abrirWeb(ctx, db);
  const b = await abrirWeb(ctx, db);
  await rellenar(a, 'Ana');
  await rellenar(b, 'Bea');
  await Promise.all([a.click('#payBtn'), b.click('#payBtn')]);
  const cuenta = async (txt, sel) => (await a.locator(sel, { hasText: txt }).count()) + (await b.locator(sel, { hasText: txt }).count());
  await expect.poll(() => cuenta('Reserva enviada', 'h2'), { timeout: 15000 }).toBe(1);
  await expect.poll(() => cuenta('completar', '#bkErr'), { timeout: 15000 }).toBe(1);
  await a.screenshot({ path: `${CAPTURAS}/34-ultima-plaza-a.png` });
  await b.screenshot({ path: `${CAPTURAS}/34-ultima-plaza-b.png` });
  expect(Object.keys(db.get(`${WS}/w1/attendees`) || {}).length).toBe(1);
  expect(db.get('centrocuidate/booking/cc/ocupadas/w1')).toBe(1);
  await ctx.close();
});

test('con las reglas antiguas (sin contador) la reserva sigue funcionando', async ({ browser }) => {
  const db = nuevaBD();
  taller(db, 'w1');
  db.rechazar = (m, p) => p.includes('/ocupadas');
  const ctx = await browser.newContext();
  const page = await abrirWeb(ctx, db);
  await rellenar(page, 'Carla');
  await page.click('#payBtn');
  await expect(page.locator('text=Reserva enviada')).toBeVisible();
  expect(Object.keys(db.get(`${WS}/w1/attendees`) || {}).length).toBe(1);
  await ctx.close();
});

test('reserva sin pagar de hace 3 días: no se borra, avisa y se puede cobrar', async ({ browser }) => {
  const db = nuevaBD();
  const hace3 = new Date(Date.now() - 3 * 86400000).toISOString();
  const att = 'req_1700000000000_ab12';
  taller(db, 'w1', { price: 20, sumupLink: 'https://pay.sumup.com/b2c/x',
    attendees: { [att]: { status: 'pending_payment', requestId: att, createdAt: hace3 } } });
  db.set(`centrocuidate/booking/cc/attendeesPrivate/w1/${att}`, { name: 'Marta Pago', phone: '600222333' });
  db.set(`centrocuidate/booking/cc/requests/${att}`, { id: att, status: 'pending_payment', paid: false, isWorkshop: true, workshopId: 'w1',
    service: 'Taller Piel', date: '2099-05-10', time: '18:00', clientName: 'Marta Pago', clientPhone: '600222333', createdAt: hace3 });
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  await expect(page.locator('text=/más de 48 h sin pagar/').first()).toBeVisible({ timeout: 15000 });
  // Otro aviso que llegue a la vez no lo tapa, y «Ver» lleva a Talleres
  await page.evaluate(() => showToast('Otro aviso'));
  const aviso48 = page.locator('.mdc-toast', { hasText: 'más de 48 h sin pagar' });
  await expect(aviso48).toBeVisible();
  await page.screenshot({ path: `${CAPTURAS}/31-aviso-48h-con-ver.png` });
  await aviso48.getByRole('button', { name: 'Ver' }).click();
  await expect(page.locator('#modRoot')).toContainText('Taller Piel');
  await page.evaluate(() => closeMod());
  await page.waitForTimeout(1500);
  // No se ha borrado nada
  expect(db.get(`${WS}/w1/attendees/${att}`)).not.toBeNull();
  expect(db.get(`centrocuidate/booking/cc/requests/${att}/status`)).toBe('pending_payment');
  // Aparece en solicitudes como pendiente de pago
  await page.evaluate(() => openBookingRequests());
  const tarjeta = page.locator(`.bk-card-wrap[data-req-id="${att}"]`);
  await expect(tarjeta).toContainText('Pendiente de pago');
  await page.screenshot({ path: `${CAPTURAS}/32-solicitud-pendiente-pago.png` });
  await tarjeta.locator('button', { hasText: 'Cobrado' }).click();
  await page.locator('#modRoot .sbtn.dan').click();
  await expect.poll(() => db.get(`${WS}/w1/attendees/${att}/paid`), { timeout: 15000 }).toBe(true);
  expect(page.__errores).toEqual([]);
  await ctx.close();
});

test('eliminar una reserva sin pagar libera la plaza y borra sus datos', async ({ browser }) => {
  const db = nuevaBD();
  const viejo = new Date(Date.now() - 165 * 86400000).toISOString();
  const att = 'req_1700000000001_cd34';
  taller(db, 'w1', { date: '2026-07-08', time: '17:00', price: 20, sumupLink: 'https://pay.sumup.com/b2c/x',
    attendees: { [att]: { status: 'pending_payment', requestId: att, createdAt: viejo } } });
  db.set('centrocuidate/booking/cc/ocupadas/w1', 1);
  db.set(`centrocuidate/booking/cc/attendeesPrivate/w1/${att}`, { name: 'Prueba Jesús', phone: '600444555' });
  db.set(`centrocuidate/booking/cc/requests/${att}`, { id: att, status: 'pending_payment', paid: false, isWorkshop: true, workshopId: 'w1',
    service: 'Taller Skin Care', date: '2026-07-08', time: '17:00', clientName: 'Prueba Jesús', clientPhone: '600444555', createdAt: viejo });
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  await page.evaluate(() => openBookingRequests());
  const tarjeta = page.locator(`.bk-card-wrap[data-req-id="${att}"]`);
  await expect(tarjeta).toContainText('Pendiente de pago');
  await tarjeta.locator('button', { hasText: 'Eliminar reserva' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${CAPTURAS}/35-eliminar-reserva.png` });
  await tarjeta.locator('button', { hasText: 'Eliminar reserva' }).click();
  await expect(page.locator('#modRoot')).toContainText('Prueba Jesús');
  await page.locator('#modRoot .sbtn.dan').click();
  await expect.poll(() => db.get(`centrocuidate/booking/cc/requests/${att}`), { timeout: 15000 }).toBeNull();
  expect(db.get(`${WS}/w1/attendees/${att}`)).toBeNull();
  expect(db.get(`centrocuidate/booking/cc/attendeesPrivate/w1/${att}`)).toBeNull();
  await expect.poll(() => db.get('centrocuidate/booking/cc/ocupadas/w1')).toBe(0);
  await expect(page.locator('.mdc-toast', { hasText: 'Reserva eliminada' })).toHaveCount(1);
  await expect(page.locator(`.bk-card-wrap[data-req-id="${att}"]`)).toHaveCount(0);
  expect(page.__errores).toEqual([]);
  await ctx.close();
});

test('cancelar un taller con inscritas: conserva la lista y desaparece de la web', async ({ browser }) => {
  const db = nuevaBD();
  const att = 'req_1700000000001_cd34';
  taller(db, 'w1', { attendees: { [att]: { status: 'pending', requestId: att, createdAt: new Date().toISOString() } } });
  db.set(`centrocuidate/booking/cc/attendeesPrivate/w1/${att}`, { name: 'Nuria Lista', phone: '600333444' });
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  await page.evaluate(() => openWorkshopsModal());
  const card = page.locator('#wscard-w1');
  await expect(card).toContainText('Nuria Lista');
  // No hay «Eliminar» mientras tenga inscritas; sí «Cancelar»
  await expect(card.locator('button', { hasText: 'Eliminar' })).toHaveCount(0);
  await card.locator('button', { hasText: 'Cancelar' }).click();
  await page.locator('#modRoot .sbtn.dan', { hasText: 'cancelar' }).click();
  await expect(page.locator('text=/Taller cancelado/').first()).toBeVisible();
  await expect.poll(() => db.get(`${WS}/w1/cancelled`)).toBe(true);
  await page.evaluate(() => openWorkshopsModal());
  await expect(page.locator('#wscard-w1')).toContainText('CANCELADO');
  await expect(page.locator('#wscard-w1')).toContainText('Nuria Lista');
  await page.screenshot({ path: `${CAPTURAS}/33-taller-cancelado.png` });
  expect(db.get(`${WS}/w1/attendees/${att}`)).not.toBeNull();
  // La web pública ya no lo ofrece
  const web = await abrirWeb(ctx, db);
  await expect(web.locator('.ws-card')).toHaveCount(0);
  await ctx.close();
});

test('una cita creada a mano llega a Google Calendar', async ({ browser }) => {
  const db = nuevaBD();
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  const envios = [];
  await page.route('https://script.google.com/**', async (route) => {
    let body = {};
    try { body = JSON.parse(route.request().postData() || '{}'); } catch (e) { body = {}; }
    if (body.action === 'create') envios.push(body);
    await route.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify({ gcalId: 'g-' + envios.length }) });
  });
  await page.evaluate(() => { setGcalUrl('https://script.google.com/macros/s/prueba/exec'); goPage('citas'); });
  // Crear la cita desde el formulario, como lo haría la dueña
  await page.evaluate(() => openAppointmentModal('2099-06-01'));
  await expect(page.locator('#apptDate')).toBeVisible();
  await page.fill('#apptDate', '2099-06-01');
  await page.fill('#apptTime', '11:30');
  await page.evaluate(() => setClientPickerValue('apptClient', 'c1'));
  await page.locator('#modRoot button[onclick^="saveAppointment"]').click();
  await expect.poll(() => envios.length, { timeout: 15000 }).toBe(1);
  await expect.poll(() => page.evaluate(() => (sd().appointments.find((a) => a.date === '2099-06-01') || {}).gcalId)).toBe('g-1');
  expect(envios[0]).toMatchObject({ date: '2099-06-01', startTime: '11:30', clientName: 'Clienta 1' });
  expect(page.__errores).toEqual([]);
  await ctx.close();
});
