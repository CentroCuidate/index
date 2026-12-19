// Pasos de usuaria reutilizables para las pruebas de Playwright.
const { expect } = require('@playwright/test');
const { prepararPagina } = require('./servidor');
const { mkdirSync } = require('node:fs');

const CAPTURAS = 'test-results/capturas';
mkdirSync(CAPTURAS, { recursive: true });

// Abre la app en una pestaña nueva del contexto y entra hasta el inicio.
async function abrir(ctx, db, { errores } = {}) {
  const page = await ctx.newPage();
  const lista = errores || [];
  page.on('pageerror', (e) => lista.push(e.message));
  await prepararPagina(page, db);
  await page.goto('index.html');
  await entrar(page);
  page.__errores = lista;
  return page;
}

async function entrar(page) {
  // Según el estado guardado, la app pide entrar, elegir centro o va directa.
  const login = page.locator('#loginEmail:visible');
  const sede = page.locator('[onclick="pickSedeAndGo(\'cc\')"]:visible');
  const fin = Date.now() + 40000;
  let entrado = false;
  while (Date.now() < fin) {
    if (!entrado && await login.count()) {
      await login.fill('dueña@centrocuidate.test');
      await page.fill('#loginPass', 'clave-de-prueba');
      await page.click('#loginBtn');
      entrado = true;
    } else if (await sede.count()) {
      await sede.click({ timeout: 3000 }).catch(() => {}); // puede estar animándose
    } else if (await page.evaluate(() => window._initialLoadComplete === true &&
        getComputedStyle(document.getElementById('sedePicker')).display === 'none' &&
        !!document.querySelector('#nav-ventas')?.offsetParent)) {
      await page.waitForTimeout(300); // que termine la animación de entrada
      if (!(await sede.count())) return;
    }
    await page.waitForTimeout(250);
  }
  throw new Error('No se pudo entrar en la app');
}

// Vende un producto desde la pantalla de Ventas, como lo haría la dueña.
async function vender(page, { cliente = 'Clienta 1', producto = 'p-batido', cantidad = 1, captura } = {}) {
  await page.click('#nav-ventas');
  await page.locator('button[onclick="openNewClientModal()"]').first().click();
  await page.locator('#ncClientList div[onclick^="selectSavedClient"]', { hasText: cliente }).first().click();
  await page.locator(`.cs-cart[data-pid="${producto}"]`).click();
  await expect(page.locator('#pmConfirmBtn')).toBeVisible();
  for (let i = 1; i < cantidad; i++) await page.click('button[aria-label="Aumentar cantidad"]');
  await page.click('#pmConfirmBtn');
  await page.locator('#cartFab:visible, button.nc-act-btn[onclick="openFinalizeModal()"]:visible').first().click();
  const confirmar = page.locator('button[onclick="confirmVenta()"]');
  await expect(confirmar).toBeVisible();
  if (captura) await page.screenshot({ path: `${CAPTURAS}/${captura}.png` });
  await confirmar.click();
  const toast = page.locator('text=/VTA-\\d{3}/').first();
  await expect(toast).toBeVisible();
  const num = (await toast.textContent()).match(/VTA-\d{3}/)[0];
  // Tras confirmar se abre el ticket: cerrarlo como haría la dueña
  const cerrar = page.locator('.tkt-btn.close');
  await expect(cerrar).toBeVisible();
  await cerrar.click();
  await expect(cerrar).toHaveCount(0);
  return num;
}

// Espera a que no quede nada pendiente de subir.
async function esperarSubida(page, ms = 30000) {
  await page.waitForFunction(() => typeof _syncPendingCount === 'function' && _syncPendingCount() === 0 && !_syncInFlight, null, { timeout: ms });
}

const sedeNube = (db, ruta) => (db.get(ruta) || {}).sedes.cc;
const producto = (doc, id) => {
  const ps = Array.isArray(doc.products) ? doc.products : Object.values(doc.products || {});
  return ps.find((p) => p && p.id === id);
};
const lista = (v) => (Array.isArray(v) ? v : Object.values(v || {})).filter(Boolean);

module.exports = { abrir, entrar, vender, esperarSubida, sedeNube, producto, lista, CAPTURAS };
