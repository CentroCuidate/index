// Bloque 6 — calidad y experiencia: contraste y zoom (A21), diálogos accesibles (A21),
// recordatorios fiables (A19) y peso de la página (A22).
const { test, expect } = require('@playwright/test');
const { readFileSync } = require('node:fs');
const { FakeRTDB } = require('./fake/servidor');
const { RUTA, semilla } = require('./fake/semilla');
const { abrir, CAPTURAS } = require('./fake/ayuda');

function nuevaBD() { const db = new FakeRTDB(); db.set(RUTA, semilla()); return db; }

// Contraste WCAG entre dos variables CSS (o colores) del tema activo.
const CONTRASTES = () => {
  const cs = getComputedStyle(document.documentElement);
  const v = (n) => (n.startsWith('--') ? cs.getPropertyValue(n).trim() : n);
  const hex = (h) => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
  const lum = (c) => { const a = c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; };
  const r = (a, b) => { const x = lum(hex(v(a))), y = lum(hex(v(b))); return +((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)).toFixed(2); };
  return {
    'texto3/fondo': r('--text3', '--bg'),
    'texto2/fondo': r('--text2', '--bg'),
    'blanco/boton1': r('#ffffff', '--btn-g1'),
    'blanco/boton2': r('#ffffff', '--btn-g2'),
    'verdeOscuro/superficie': r('--green-dark', '--surface'),
  };
};

for (const tema of ['light', 'dark']) {
  test(`contraste suficiente en modo ${tema === 'light' ? 'claro' : 'oscuro'}`, async ({ browser }) => {
    const ctx = await browser.newContext({ colorScheme: tema });
    const page = await abrir(ctx, nuevaBD());
    await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), tema);
    const c = await page.evaluate(CONTRASTES);
    for (const [par, valor] of Object.entries(c)) expect(valor, par).toBeGreaterThanOrEqual(4.5);
    await page.evaluate(() => goPage('ventas'));
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${CAPTURAS}/40-contraste-${tema}.png` });
    await ctx.close();
  });
}

test('se puede hacer zoom y la página pesa menos', async () => {
  const html = readFileSync('index.html', 'utf8');
  const vp = html.match(/<meta name="viewport" content="([^"]+)"/)[1];
  expect(vp).not.toMatch(/user-scalable=no|maximum-scale=1/);
  expect(html.length).toBeLessThan(3_500_000);
});

test('las ventanas son diálogos: se anuncian, se cierran con Escape y devuelven el foco', async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await abrir(ctx, nuevaBD());
  await page.evaluate(() => goPage('citas'));
  const abre = page.locator('[title="Nueva cita"]:visible').first();
  await abre.focus();
  await abre.click();
  const dlg = page.locator('#modRoot .sheet[role="dialog"][aria-modal="true"]');
  await expect(dlg).toHaveCount(1);
  await expect(dlg).toHaveAttribute('aria-labelledby', /.+/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#modRoot .sheet')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.activeElement && document.activeElement.getAttribute('title'))).toBe('Nueva cita');
  expect(page.__errores).toEqual([]);
  await ctx.close();
});

test('recordatorios: uno a 30 días no salta ya, y uno perdido se avisa al abrir (una sola vez)', async ({ browser }) => {
  const ctx = await browser.newContext();
  await ctx.grantPermissions(['notifications'], { origin: 'https://cc.test' });
  const page = await abrir(ctx, nuevaBD());
  await page.evaluate(() => { window.__notis = []; const N = window.Notification; window.Notification = function (t, o) { window.__notis.push((o && o.body) || t); }; window.Notification.permission = 'granted'; window.Notification.requestPermission = N.requestPermission; });
  const r = await page.evaluate(async () => {
    const f = new Date(Date.now() + 30 * 86400000);
    const ymd = f.getFullYear() + '-' + String(f.getMonth() + 1).padStart(2, '0') + '-' + String(f.getDate()).padStart(2, '0');
    scheduleNotification('lejano', ymd, '09:00', 'Pedido lejano');
    await new Promise((ok) => setTimeout(ok, 300));
    return { programado: !!(window._remTimeouts && window._remTimeouts.lejano), notis: window.__notis.slice() };
  });
  expect(r.programado).toBe(false);
  expect(r.notis).toEqual([]);
  // Uno de ayer que no llegó a avisarse (app cerrada)
  await page.evaluate(() => {
    const f = new Date(Date.now() - 86400000);
    const ymd = f.getFullYear() + '-' + String(f.getMonth() + 1).padStart(2, '0') + '-' + String(f.getDate()).padStart(2, '0');
    data.reminders = [{ id: 'perdido', date: ymd, time: '09:00', note: 'Llamar a Marta' }];
    rescheduleAllReminders();
  });
  await expect(page.locator('.mdc-toast', { hasText: 'Recordatorio pendiente: Llamar a Marta' })).toHaveCount(1);
  await page.screenshot({ path: `${CAPTURAS}/41-recordatorio-perdido.png` });
  await page.evaluate(() => rescheduleAllReminders());
  await page.waitForTimeout(300);
  await expect(page.locator('.mdc-toast', { hasText: 'Llamar a Marta' })).toHaveCount(1);
  expect(page.__errores).toEqual([]);
  await ctx.close();
});
