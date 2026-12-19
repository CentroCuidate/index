// Bloque 7 — arreglos visibles del consejo 2: contraste con el tema por defecto
// (sin forzar data-theme), CSS sin variables sin definir, escritorio sin la barra
// lateral encima, WhatsApp con prefijo, ticket y Contabilidad sin desbordar, y la
// web pública (sin conexión, taller completo, privacidad sin perder datos).
const { test, expect } = require('@playwright/test');
const { readFileSync } = require('node:fs');
const { FakeRTDB, prepararPagina } = require('./fake/servidor');
const { RUTA, semilla } = require('./fake/semilla');
const { abrir, vender, CAPTURAS } = require('./fake/ayuda');

function nuevaBD() { const db = new FakeRTDB(); db.set(RUTA, semilla()); return db; }

const CONTRASTE = (a, b) => {
  const cs = getComputedStyle(document.documentElement);
  const v = (n) => (n.startsWith('--') ? cs.getPropertyValue(n).trim() : n);
  const hex = (h) => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
  const lum = (c) => { const x = c.map((y) => { y /= 255; return y <= 0.03928 ? y / 12.92 : Math.pow((y + 0.055) / 1.055, 2.4); }); return 0.2126 * x[0] + 0.7152 * x[1] + 0.0722 * x[2]; };
  const p = lum(hex(v(a))), q = lum(hex(v(b)));
  return +((Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05)).toFixed(2);
};

for (const sistema of ['light', 'dark']) {
  test(`texto gris legible con el tema del sistema (${sistema === 'light' ? 'claro' : 'oscuro'}) sin elegir tema`, async ({ browser }) => {
    const ctx = await browser.newContext({ colorScheme: sistema });
    const page = await abrir(ctx, nuevaBD());
    // No se fuerza data-theme: es lo que ve la dueña si nunca tocó el tema
    // (con el sistema en oscuro, la propia app pone data-theme="dark")
    expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe(sistema === 'light' ? null : 'dark');
    const r = await page.evaluate(({ f }) => {
      const fn = new Function('return ' + f)();
      return { t3bg: fn('--text3', '--bg'), t3sf: fn('--text3', '--surface'), t2bg: fn('--text2', '--bg') };
    }, { f: CONTRASTE.toString() });
    for (const [k, v] of Object.entries(r)) expect(v, k).toBeGreaterThanOrEqual(4.5);
    await ctx.close();
  });
}

test('el CSS no usa variables sin definir', async () => {
  const html = readFileSync('index.html', 'utf8');
  const usadas = new Set([...html.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]));
  const definidas = new Set([...html.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  for (const m of html.matchAll(/setProperty\(\s*['"](--[\w-]+)/g)) definidas.add(m[1]);
  const faltan = [...usadas].filter((v) => !definidas.has(v));
  expect(faltan).toEqual([]);
});

test('en el ordenador la barra lateral no tapa el contenido', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1,
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36' });
  const page = await abrir(ctx, nuevaBD());
  expect(await page.evaluate(() => document.documentElement.getAttribute('data-desktop'))).toBe('1');
  for (const pg of ['ventas', 'citas', 'contabilidad']) {
    await page.evaluate((p) => goPage(p), pg);
    await page.waitForTimeout(400);
    const izq = await page.evaluate(() => document.querySelector('.page.active').getBoundingClientRect().left);
    expect(izq, pg).toBeGreaterThanOrEqual(200);
  }
  await page.evaluate(() => goPage('ventas'));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${CAPTURAS}/50-escritorio-ventas.png` });
  expect(page.__errores).toEqual([]);
  await ctx.close();
});

test('WhatsApp: los números llevan el prefijo de España', async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await abrir(ctx, nuevaBD());
  const r = await page.evaluate(() => [waNum('612 345 678'), waNum('+34 612-345-678'), waNum('0034612345678'),
    waNum('34612345678'), waNum('+44 7700 900123'), waNum('')]);
  expect(r).toEqual(['34612345678', '34612345678', '34612345678', '34612345678', '447700900123', '']);
  await ctx.close();
});

test('el ticket cabe en el móvil y Contabilidad no se mueve de lado', async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await abrir(ctx, nuevaBD());
  await vender(page);
  await page.evaluate(() => showVentaTicket(sd().ventas[sd().ventas.length - 1]));
  const ancho = await page.evaluate(() => document.documentElement.clientWidth);
  const botones = page.locator('.ticket-actions .tkt-btn');
  await expect(botones.first()).toBeVisible();
  const lados = await botones.evaluateAll((bs) => bs.map((b) => ({ t: b.textContent.trim(), r: b.getBoundingClientRect().right, sw: b.scrollWidth, cw: b.clientWidth })));
  for (const b of lados) { expect(b.r, b.t).toBeLessThanOrEqual(ancho); expect(b.sw, b.t).toBeLessThanOrEqual(b.cw + 1); }
  await page.screenshot({ path: `${CAPTURAS}/51-ticket-botones.png` });
  await page.evaluate(() => closeMod());
  await page.evaluate(() => goPage('contabilidad'));
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(ancho);
  await page.screenshot({ path: `${CAPTURAS}/52-contabilidad.png` });
  expect(page.__errores).toEqual([]);
  await ctx.close();
});

// ── Web pública ──
const WS = 'centrocuidate/booking/cc/workshops';
async function abrirWeb(ctx, db) {
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await prepararPagina(page, db);
  await page.goto('booking.html?sede=cc');
  page.__errores = errores;
  return page;
}

test('web: un taller completo no ofrece «Reservar» y la privacidad no borra lo escrito', async ({ browser }) => {
  const db = nuevaBD();
  db.set(`${WS}/w1`, { id: 'w1', name: 'Taller Piel', date: '2099-05-10', time: '18:00', maxAttendees: 8, price: 0 });
  db.set(`${WS}/w2`, { id: 'w2', name: 'Taller Lleno', date: '2099-05-11', time: '18:00', maxAttendees: 1, price: 0,
    attendees: { a1: { id: 'a1', status: 'confirmed' } } });
  const ctx = await browser.newContext();
  const page = await abrirWeb(ctx, db);
  const lleno = page.locator('.ws-card', { hasText: 'Taller Lleno' });
  await expect(lleno).toContainText('Completo');
  await expect(lleno.locator('.ws-cta')).toBeDisabled();
  await expect(lleno.locator('.ws-cta')).not.toContainText('Reservar');
  await page.locator('.ws-card', { hasText: 'Taller Piel' }).locator('.ws-cta').click();
  await page.fill('#bkName', 'Ana Prueba');
  await page.fill('#bkPhone', '600111222');
  await page.check('#bkGdpr');
  await page.locator('a', { hasText: 'política de privacidad' }).click();
  await page.locator('button', { hasText: 'Volver a la reserva' }).click();
  await expect(page.locator('#bkName')).toHaveValue('Ana Prueba');
  await expect(page.locator('#bkPhone')).toHaveValue('600111222');
  await expect(page.locator('#bkGdpr')).toBeChecked();
  await page.screenshot({ path: `${CAPTURAS}/53-web-volver-reserva.png` });
  expect(page.__errores).toEqual([]);
  await ctx.close();
});

test('web: sin conexión avisa y ofrece reintentar (no «no hay talleres»)', async ({ browser }) => {
  const db = nuevaBD();
  db.set(`${WS}/w1`, { id: 'w1', name: 'Taller Piel', date: '2099-05-10', time: '18:00', maxAttendees: 8, price: 0 });
  const ctx = await browser.newContext({ colorScheme: 'dark' });
  const page = await ctx.newPage();
  await prepararPagina(page, db);
  db.offline.add(page);
  await page.goto('booking.html?sede=cc');
  await expect(page.locator('#wsGrid')).toContainText('No hemos podido cargar', { timeout: 20000 });
  await expect(page.locator('#wsGrid')).not.toContainText('Aún no hay talleres');
  await expect(page.locator('#wsGrid button', { hasText: 'Reintentar' })).toBeVisible();
  // El aviso flotante se lee en modo oscuro y se anuncia
  await page.evaluate(() => toast('Prueba de aviso'));
  await expect(page.locator('#srLive')).toHaveText('Prueba de aviso');
  await page.screenshot({ path: `${CAPTURAS}/54-web-sin-conexion-oscuro.png` });
  await ctx.close();
});

test('web: se comparte con imagen y tiene icono', async () => {
  const html = readFileSync('booking.html', 'utf8');
  expect(html).toMatch(/property="og:image" content="https:\/\/[^"]+og-talleres\.png"/);
  expect(html).toMatch(/rel="icon"[^>]*favicon\.svg/);
  expect(readFileSync('og-talleres.png').length).toBeGreaterThan(1000);
  expect(readFileSync('favicon.svg', 'utf8')).toMatch(/<svg/);
});
