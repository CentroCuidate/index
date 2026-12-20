// Bloque 10 — web que consigue reservas: la dueña rellena «Mi página web» en la app
// (fotos, sobre el centro, horario, Instagram, precios) y la clienta lo ve en la web,
// con botones para pedir cita y escribir por WhatsApp. Más el repaso visual de Inicio.
const { test, expect } = require('@playwright/test');
const { FakeRTDB, prepararPagina } = require('./fake/servidor');
const { RUTA, semilla } = require('./fake/semilla');
const { abrir, CAPTURAS } = require('./fake/ayuda');
const { readFileSync } = require('node:fs');

const AXE = require.resolve('axe-core/axe.min.js');
async function axe(page, selector = 'body') {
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
const FOTO = { name: 'cabina.png', mimeType: 'image/png', buffer: readFileSync('og-talleres.png') };

test('la dueña publica su web (fotos, horario, precios) y la clienta la ve y puede escribir', async ({ browser }) => {
  const db = new FakeRTDB();
  db.set(RUTA, semilla());
  const ctx = await browser.newContext();
  const app = await abrir(ctx, db);
  await app.evaluate(() => { data.ownerPhone = '687 000 111'; sd().resenasUrl = 'https://g.page/r/prueba/review'; });

  // 1. Desde «Reservas online» → «Mi página web»
  await app.evaluate(() => openBookingConfigModal());
  await app.locator('.web-cta-cfg button', { hasText: 'Editar' }).click();
  await expect(app.getByRole('dialog', { name: 'Mi página web' })).toBeVisible();
  await expect(app.locator('#webFotos')).toContainText('Aún no hay fotos');
  await app.setInputFiles('#webFotoInp', [FOTO, { ...FOTO, name: 'fachada.png' }]);
  await expect(app.locator('.web-foto img')).toHaveCount(2);
  await app.fill('.web-foto input >> nth=0', 'Cabina de tratamientos');
  await app.fill('#webAbout', 'Cuidado facial y nutrición <b>personalizados</b> en el centro de Coín.');
  await app.fill('#webHorario', 'Lunes a viernes: 10:00–14:00 y 17:00–20:00\nSábados: 10:00–14:00');
  await app.fill('#webInsta', 'https://www.instagram.com/mal nombre/');
  await app.check('#webPrecios');
  await app.fill('#webP_skincare', '35');
  await app.getByRole('button', { name: 'Guardar y publicar' }).click();
  await expect(app.locator('text=Revisa el Instagram')).toBeVisible(); // error claro, no se guarda
  await app.fill('#webInsta', '@centro.cuidate');
  await app.locator('#webAbout').scrollIntoViewIfNeeded();
  await app.screenshot({ path: `${CAPTURAS}/100-mi-web.png` });
  expect(await axe(app, '#modRoot')).toEqual([]);
  await app.getByRole('button', { name: 'Guardar y publicar' }).click();
  // Al publicar se cierra la ventana (el aviso dura poco: no se espera a verlo)
  await expect(app.getByRole('dialog', { name: 'Mi página web' })).toBeHidden({ timeout: 15000 });

  const cfgRuta = 'centrocuidate/booking/cc/config/web';
  await expect.poll(() => db.get(cfgRuta), { timeout: 15000 }).toMatchObject({ instagram: 'centro.cuidate', resenasUrl: 'https://g.page/r/prueba/review' });
  const web = db.get(cfgRuta);
  expect(web.servicios.find((s) => s.id === 'skincare').price).toBe(35);
  expect(web.servicios.find((s) => s.id === 'spa_facial').price).toBeUndefined();
  const fotos = db.get('centrocuidate/booking/cc/fotos');
  expect(fotos.lista).toHaveLength(2);
  expect(fotos.lista[0].src).toMatch(/^data:image\/jpeg;base64,/);
  expect(fotos.lista[0].src.length).toBeLessThan(300000); // reducida
  expect(fotos.lista[0].alt).toBe('Cabina de tratamientos');
  // En la parte pública no va ningún dato de clientas
  expect(JSON.stringify(db.get('centrocuidate/booking/cc/config'))).not.toMatch(/Clienta|60000000/);

  // 2. La clienta abre la web
  for (const tema of ['light', 'dark']) {
    const vctx = await browser.newContext({ colorScheme: tema });
    const w = await vctx.newPage();
    const errores = [];
    w.on('pageerror', (e) => errores.push(e.message));
    await prepararPagina(w, db);
    await w.goto('booking.html?sede=cc');
    await expect(w.locator('#galTrack img')).toHaveCount(2);
    await expect(w.locator('#galTrack img').first()).toHaveAttribute('alt', 'Cabina de tratamientos');
    await expect(w.locator('#infoCard')).toContainText('Sábados: 10:00–14:00');
    // El texto se muestra tal cual, sin interpretar HTML
    await expect(w.locator('.info-about')).toContainText('<b>personalizados</b>');
    await expect(w.locator('.info-about b')).toHaveCount(0);
    await expect(w.getByRole('link', { name: 'Cómo llegar' })).toHaveAttribute('href', /google\.com\/maps\/search\/\?api=1&query=Centro/);
    await expect(w.getByRole('link', { name: 'Instagram' })).toHaveAttribute('href', 'https://www.instagram.com/centro.cuidate/');
    await expect(w.getByRole('link', { name: 'Reseñas en Google' })).toHaveAttribute('href', 'https://g.page/r/prueba/review');
    await expect(w.locator('#heroCta a', { hasText: 'WhatsApp' })).toHaveAttribute('href', /wa\.me\/34687000111/);
    // Sin citas online: lista de servicios con precio y botón de WhatsApp
    await expect(w.locator('#trLabel h2')).toHaveText('Servicios');
    await expect(w.locator('.tr-card', { hasText: 'Skin Care Personalizado' })).toContainText('35 €');
    await expect(w.getByRole('link', { name: 'Pedir cita por WhatsApp: Skin Care Personalizado' })).toHaveAttribute('href', /wa\.me\/34687000111\?text=Hola/);
    // Datos para Google
    const ld = JSON.parse(await w.locator('#ldjson').textContent());
    expect(ld).toMatchObject({ '@type': 'HealthAndBeautyBusiness', name: 'Centro Cuídate', telephone: '+34687000111' });
    expect(await w.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    await w.waitForTimeout(900); // animación de entrada
    await w.screenshot({ path: `${CAPTURAS}/${tema === 'light' ? '101-web-portada' : '103-web-oscuro'}.png` });
    if (tema === 'light') {
      await w.locator('#infoSec').scrollIntoViewIfNeeded();
      await w.screenshot({ path: `${CAPTURAS}/102-web-el-centro.png` });
    }
    expect(await axe(w)).toEqual([]);
    expect(errores).toEqual([]);
    await vctx.close();
  }

  // 3. Con citas online activadas: «Pedir cita» en la portada y el precio en la tarjeta
  await app.evaluate(() => { _cfgTratamientos().enabled = true; save(); syncBookingSlots('cc'); });
  await expect.poll(() => db.get('centrocuidate/booking/cc/config/treatments/enabled'), { timeout: 15000 }).toBe(true);
  const w2 = await ctx.newPage();
  await prepararPagina(w2, db);
  await w2.goto('booking.html?sede=cc');
  await expect(w2.locator('#heroCta a', { hasText: 'Pedir cita' })).toHaveAttribute('href', '#trLabel');
  await expect(w2.locator('.tr-card', { hasText: 'Skin Care Personalizado' })).toContainText('35 €');
  await expect(w2.getByRole('button', { name: 'Pedir cita: Skin Care Personalizado' })).toBeVisible();
  expect(app.__errores).toEqual([]);
  await ctx.close();
});

test('web sin configurar: sale la dirección conocida y no se rompe sin fotos', async ({ browser }) => {
  const db = new FakeRTDB();
  db.set(RUTA, semilla());
  const ctx = await browser.newContext();
  const w = await ctx.newPage();
  const errores = [];
  w.on('pageerror', (e) => errores.push(e.message));
  await prepararPagina(w, db);
  await w.goto('booking.html?sede=cc');
  await expect(w.locator('#footAddr')).toContainText('Calle Arquímedes 32');
  await expect(w.locator('#galeria')).toBeHidden();
  await w.waitForTimeout(1500);
  expect(errores).toEqual([]);
  await ctx.close();
});

test('Inicio: un solo saludo, iconos en los resúmenes y la inicial cuando no hay foto', async ({ browser }) => {
  const db = new FakeRTDB();
  db.set(RUTA, semilla());
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  await page.evaluate(() => { sd().userName = '<img src=x onerror=window.__xss=1>María'; renderDashboard(); });
  await page.waitForTimeout(300);
  const saludos = await page.locator('#dashboardContent').getByText(/Buen(os|as) (días|tardes|noches)/).count();
  expect(saludos).toBe(1);
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  await page.screenshot({ path: `${CAPTURAS}/104-inicio-un-saludo.png` });

  await page.evaluate(() => goPage('stock'));
  await page.waitForTimeout(800);
  // Ningún emoji en los resúmenes: iconos del sprite
  expect(await page.locator('#kpiEl .kpi-icon svg use').count()).toBe(4);
  // Producto sin foto: su inicial en lugar de la cámara
  const sinFoto = page.locator('.no-img-placeholder .pi-ini').first();
  await expect(sinFoto).toBeVisible();
  await sinFoto.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${CAPTURAS}/105-stock-sin-foto.png` });
  // Desplegables sin guiones
  expect(await page.evaluate(() => document.documentElement.innerHTML.includes('<option value="">--'))).toBe(false);
  expect(page.__errores).toEqual([]);
  await ctx.close();
});
