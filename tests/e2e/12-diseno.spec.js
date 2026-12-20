// Bloque 12 — sistema de diseño: letras propias (sin Google Fonts), letra mínima de
// 12 px, iconos del sprite, login con la marca, un solo aviso a la vez y nada que
// se salga por los lados. axe en el login en claro y oscuro (el resto de pantallas
// ya lo pasa la prueba 08).
const { test, expect } = require('@playwright/test');
const { FakeRTDB, prepararPagina } = require('./fake/servidor');
const { RUTA, semilla } = require('./fake/semilla');
const { abrir, CAPTURAS } = require('./fake/ayuda');

const AXE = require.resolve('axe-core/axe.min.js');
function nuevaBD() { const db = new FakeRTDB(); db.set(RUTA, semilla()); return db; }
async function axe(page) {
  await page.addScriptTag({ path: AXE });
  // Medir el estado final: esperar a que acaben las animaciones/transiciones con fin (no las infinitas)
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter((a) => a.playState === 'running' && Number.isFinite(a.effect && a.effect.getComputedTiming().endTime))
    .map((a) => a.finished.catch(() => {}))));
  return page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
    return r.violations.filter((v) => v.impact !== 'minor')
      .map((v) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  });
}
// Textos visibles con letra de menos de 12 px
function letraPequena(page) {
  return page.evaluate(() => {
    const malos = [];
    for (const el of document.querySelectorAll('body *')) {
      const propio = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (!propio || !el.checkVisibility({ opacityProperty: false, visibilityProperty: true })) continue;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (fs < 11.9) malos.push(`${el.tagName.toLowerCase()}.${el.className} ${fs}px «${el.textContent.trim().slice(0, 20)}»`);
    }
    return malos.slice(0, 10);
  });
}
const desborde = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const tema of ['light', 'dark']) {
  test(`login con la marca, letras propias y sin fallos de axe (${tema === 'light' ? 'claro' : 'oscuro'})`, async ({ browser }) => {
    const ctx = await browser.newContext({ colorScheme: tema });
    const page = await ctx.newPage();
    const peticiones = [];
    page.on('request', (r) => peticiones.push(r.url()));
    await prepararPagina(page, nuevaBD());
    await page.goto('index.html');
    await expect(page.locator('#loginEmail')).toBeVisible({ timeout: 20000 });
    await page.waitForTimeout(1200); // animación de entrada
    await page.evaluate(() => document.fonts.ready);

    expect(peticiones.filter((u) => /fonts\.(googleapis|gstatic)\.com/.test(u))).toEqual([]);
    expect(peticiones.some((u) => u.includes('vendor/fonts/nunito-latin.woff2'))).toBe(true);
    expect(await page.evaluate(() => document.fonts.check('16px Nunito'))).toBe(true);
    // El login ya no es morado: el botón usa el verde de la marca
    const fondoBoton = await page.locator('#loginBtn').evaluate((b) => getComputedStyle(b).backgroundImage);
    expect(fondoBoton).not.toMatch(/rgb\(1[0-9]{2}, [4-9][0-9], (1[5-9][0-9]|2[0-9]{2})\)/);
    expect(await letraPequena(page)).toEqual([]);
    expect(await desborde(page)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `${CAPTURAS}/${tema === 'light' ? '91' : '92'}-login-${tema === 'light' ? 'claro' : 'oscuro'}.png` });
    expect(await axe(page)).toEqual([]);
    await ctx.close();
  });
}

test('pantallas principales: letra mínima 12 px, iconos que existen y nada se sale por los lados', async ({ browser }) => {
  const ctx = await browser.newContext();
  const peticiones = [];
  ctx.on('request', (r) => peticiones.push(r.url()));
  const page = await abrir(ctx, nuevaBD());

  // Cada icono apunta a un símbolo del sprite
  const rotos = await page.evaluate(() => [...document.querySelectorAll('svg use')]
    .map((u) => u.getAttribute('href') || u.getAttribute('xlink:href'))
    .filter((h) => h && h.startsWith('#') && !document.querySelector(`symbol${h}`)));
  expect(rotos).toEqual([]);
  // Los iconos son decorativos: el texto del botón ya dice qué hace
  expect(await page.locator('svg.ic:not([aria-hidden="true"])').count()).toBe(0);

  const fallos = {};
  const capturas = { inicio: '93-inicio', mas: '94-mas', stock: '95-stock' };
  for (const pg of ['inicio', 'ventas', 'citas', 'stock', 'mas', 'contabilidad', 'settings']) {
    await page.evaluate((p) => goPage(p), pg);
    await page.waitForTimeout(1200);
    const peq = await letraPequena(page);
    const d = await desborde(page);
    if (peq.length || d > 1) fallos[pg] = { peq, desborde: d };
    if (capturas[pg]) await page.screenshot({ path: `${CAPTURAS}/${capturas[pg]}.png`, fullPage: pg === 'mas' });
  }
  expect(fallos).toEqual({});
  // Más: los grupos son encabezados de verdad
  await page.evaluate(() => goPage('mas'));
  await expect(page.locator('#page-mas h2.mas-section-header')).toHaveCount(6);
  expect(peticiones.filter((u) => /fonts\.(googleapis|gstatic)\.com/.test(u))).toEqual([]);

  // Más en oscuro
  await page.evaluate(() => setThemeMode('dark'));
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${CAPTURAS}/96-mas-oscuro.png` });

  // «Selecciona tu centro» con la paleta de la marca (ya no morada) y legible
  await page.evaluate(() => { document.getElementById('sedePicker').style.display = 'flex'; });
  await page.waitForTimeout(400);
  const fondo = await page.locator('#sedePicker').evaluate((e) => getComputedStyle(e).backgroundImage);
  expect(fondo).not.toContain('rgb(45, 20, 88)');
  await page.screenshot({ path: `${CAPTURAS}/98-elegir-centro.png` });
  expect(await axe(page)).toEqual([]);
  await ctx.close();
});

test('avisos: solo uno a la vez (los de «Deshacer» se mantienen)', async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await abrir(ctx, nuevaBD());
  await page.evaluate(() => { showToast('Primero'); showToast('Segundo'); showToast('Tercero'); });
  await page.waitForTimeout(400);
  const visibles = page.locator('.mdc-toast:not([data-accion])');
  await expect(visibles).toHaveCount(1);
  await expect(visibles).toContainText('Tercero');
  await page.screenshot({ path: `${CAPTURAS}/97-aviso-unico.png` });
  await ctx.close();
});
