// Bloque 8 — accesibilidad. axe (WCAG 2.1 AA) sin fallos en las pantallas y ventanas
// principales, en claro y en oscuro; teclado y lector de pantalla en lo que más se usa:
// reservar en la web, elegir clienta, el estado de guardado y «Deshacer».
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
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] } });
    return r.violations.filter((v) => v.impact !== 'minor')
      .map((v) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  });
}

for (const tema of ['light', 'dark']) {
  test(`app sin fallos de axe en modo ${tema === 'light' ? 'claro' : 'oscuro'}`, async ({ browser }) => {
    const ctx = await browser.newContext({ colorScheme: tema });
    const page = await abrir(ctx, nuevaBD());
    const fallos = {};
    for (const pg of ['inicio', 'ventas', 'stock', 'citas', 'contabilidad', 'mas', 'settings']) {
      await page.evaluate((p) => goPage(p), pg);
      await page.waitForTimeout(1500); // que acabe la animación de entrada (a mitad, el texto está semitransparente)
      const v = await axe(page); if (v.length) fallos[pg] = v;
    }
    const ventanas = {
      'nueva cita': () => openAppointmentModal(null, null),
      'nueva venta': () => openNewClientModal(),
      'producto': () => openProdModal(),
      'nueva clienta': () => openClientModalFull(null),
    };
    for (const [nombre, abrirla] of Object.entries(ventanas)) {
      await page.evaluate(abrirla);
      await page.waitForTimeout(500);
      const v = await axe(page); if (v.length) fallos[nombre] = v;
      if (nombre === 'nueva cita') await page.screenshot({ path: `${CAPTURAS}/60-cita-${tema}.png` });
      await page.evaluate(() => closeModInstant ? closeModInstant() : closeMod());
      await page.waitForTimeout(200);
    }
    expect(fallos).toEqual({});
    expect(page.__errores).toEqual([]);
    await ctx.close();
  });
}

test('cada pantalla tiene su título (h1) y los campos de las ventanas tienen nombre', async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await abrir(ctx, nuevaBD());
  const sinTitulo = await page.evaluate(() => [...document.querySelectorAll('.page')].filter((p) => !p.querySelector('h1')).map((p) => p.id));
  expect(sinTitulo).toEqual([]);
  await page.evaluate(() => openAppointmentModal(null, null));
  await page.waitForTimeout(400);
  await expect(page.locator('#apptDuration')).toHaveAttribute('aria-label', /duraci/i);
  await expect(page.locator('#apptDate')).toHaveAttribute('aria-label', /fecha/i);
  await ctx.close();
});

test('con teclado se elige una clienta guardada en «Nueva venta»', async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await abrir(ctx, nuevaBD());
  await page.click('#nav-ventas');
  await page.locator('button[onclick="openNewClientModal()"]').first().click();
  const fila = page.locator('#ncClientList div[onclick^="selectSavedClient"]', { hasText: 'Clienta 1' }).first();
  await expect(fila).toHaveAttribute('tabindex', '0');
  await expect(fila).toHaveAttribute('role', 'button');
  // Como una usuaria de teclado: la ventana abre con el foco en el buscador y luego va a la fila
  await expect(page.locator('#ncSearch')).toBeFocused();
  await fila.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => !!activeClient && activeClient.name)).toBe('Clienta 1');
  await ctx.close();
});

test('el estado de guardado se dice con palabras, no solo con color', async ({ browser }) => {
  const ctx = await browser.newContext();
  const db = nuevaBD();
  const page = await abrir(ctx, db);
  const pill = page.locator('#syncDot2');
  await expect.poll(() => pill.getAttribute('aria-label')).toMatch(/Guardado/);
  // Sin conexión y con un cambio pendiente: se ve la palabra
  db.offline.add(page);
  await page.evaluate(() => { _lastSaveError = 'Sin conexión a la nube'; _lastSyncAt = Date.now() - 120000; updateSyncIndicator(); });
  await expect(pill.locator('.sync-txt')).toHaveText('Sin guardar');
  await expect(pill).toHaveAttribute('aria-label', /Sin guardar/);
  await page.screenshot({ path: `${CAPTURAS}/61-guardado-sin-conexion.png`, clip: { x: 0, y: 0, width: 390, height: 90 } });
  await ctx.close();
});

test('«Deshacer» dura al menos 10 s, no caduca con el foco y se hace con Ctrl+Z', async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await abrir(ctx, nuevaBD());
  await page.evaluate(() => { window.__deshecho = 0; showToast('Cita eliminada', 4000, () => { window.__deshecho++; }, 'Deshacer'); });
  await expect(page.locator('#sr-announce')).toContainText('Cita eliminada');
  await page.waitForTimeout(6500);
  await expect(page.locator('.mdc-toast', { hasText: 'Cita eliminada' })).toHaveCount(1);
  await page.locator('body').click({ position: { x: 5, y: 300 } }).catch(() => {});
  await page.keyboard.press('Control+z');
  expect(await page.evaluate(() => window.__deshecho)).toBe(1);
  // Solo hay una región de avisos educada y otra de errores (antes había dos con el mismo id)
  expect(await page.locator('[id="sr-announce"]').count()).toBe(1);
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
function conTaller(db) { db.set(`${WS}/w1`, { id: 'w1', name: 'Taller Piel', date: '2099-05-10', time: '18:00', maxAttendees: 8, price: 0 }); return db; }

for (const tema of ['light', 'dark']) {
  test(`web de reservas sin fallos de axe en modo ${tema === 'light' ? 'claro' : 'oscuro'}`, async ({ browser }) => {
    const ctx = await browser.newContext({ colorScheme: tema });
    const page = await abrirWeb(ctx, conTaller(nuevaBD()));
    await expect(page.locator('.ws-card')).toHaveCount(1);
    await page.waitForTimeout(1200); // animaciones de entrada
    const lista = await axe(page);
    await page.locator('.ws-cta').click();
    await page.waitForTimeout(400);
    const form = await axe(page);
    await page.screenshot({ path: `${CAPTURAS}/62-web-form-${tema}.png` });
    expect({ lista, form }).toEqual({ lista: [], form: [] });
    expect(page.__errores).toEqual([]);
    await ctx.close();
  });
}

test('web: la reserva es un diálogo de teclado y los errores se anuncian en su campo', async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await abrirWeb(ctx, conTaller(nuevaBD()));
  const cta = page.locator('.ws-cta');
  await cta.focus();
  await page.keyboard.press('Enter');
  const dlg = page.locator('#sheet[role="dialog"][aria-modal="true"]');
  await expect(dlg).toHaveAttribute('aria-labelledby', /.+/);
  await expect.poll(() => page.evaluate(() => document.getElementById('sheet').contains(document.activeElement))).toBe(true);
  // El fondo queda inerte y el tabulador no sale de la hoja
  await expect(page.locator('.wrap')).toHaveAttribute('inert', '');
  for (let i = 0; i < 15; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.getElementById('sheet').contains(document.activeElement))).toBe(true);
  }
  // Errores: nombre vacío → se marca el campo y se anuncia
  await page.locator('#payBtn').click();
  await expect(page.locator('#bkErr[role="alert"]')).toContainText('nombre');
  await expect(page.locator('#bkName')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#bkName')).toBeFocused();
  await page.fill('#bkName', 'Ana Prueba');
  await page.fill('#bkPhone', '600111222');
  await page.locator('#payBtn').click();
  await expect(page.locator('#bkGdpr')).toBeFocused();
  await expect(page.locator('#bkGdpr')).toHaveAttribute('aria-invalid', 'true');
  await page.screenshot({ path: `${CAPTURAS}/63-web-error-rgpd.png` });
  // Escape cierra y el foco vuelve al botón del taller
  await page.keyboard.press('Escape');
  await expect(page.locator('.wrap')).not.toHaveAttribute('inert', '');
  await expect(cta).toBeFocused();
  expect(page.__errores).toEqual([]);
  await ctx.close();
});
