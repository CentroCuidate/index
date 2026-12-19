// Bloque 1 — copias de seguridad: descargar una copia completa, restaurar
// .json y .enc.json comprobándolo en la nube, y avisos al cerrar sesión.
const { test, expect } = require('@playwright/test');
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { FakeRTDB } = require('./fake/servidor');
const { RUTA, semilla } = require('./fake/semilla');
const { abrir, vender, esperarSubida, sedeNube, lista, CAPTURAS } = require('./fake/ayuda');

function nuevaBD() {
  const db = new FakeRTDB();
  db.set(RUTA, semilla());
  db.set('centrocuidate/users/UIDTESTDUENA01/jornada', { '2026-12-18': { entrada: '09:00', salida: '14:00' } });
  return db;
}

async function irAAjustes(page) {
  await page.click('#nav-mas');
  await page.locator('.mas-card[onclick="goPage(\'settings\')"]').click();
  await expect(page.locator('#backupSection')).toBeVisible();
  await page.locator('#backupSection').scrollIntoViewIfNeeded();
}

// Responde a los diálogos (contraseña / confirmación) en orden
function responderDialogos(page, respuestas) {
  const vistos = [];
  page.on('dialog', async (d) => {
    vistos.push(d.message());
    const r = respuestas.shift();
    if (r === false || r === undefined) await d.dismiss(); else await d.accept(r === true ? undefined : r);
  });
  return vistos;
}

test('descargar copia: incluye datos y extras, y marca la copia como hecha', async ({ browser }, info) => {
  const db = nuevaBD();
  const ctx = await browser.newContext({ acceptDownloads: true });
  const page = await abrir(ctx, db);
  await irAAjustes(page);
  await page.screenshot({ path: `${CAPTURAS}/05-ajustes-copia.png` });
  const [descarga] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#backupSection button[onclick="downloadBackup()"]').click(),
  ]);
  expect(descarga.suggestedFilename()).toMatch(/^centrocuidate_copia_\d{4}-\d{2}-\d{2}\.json$/);
  const ruta = info.outputPath('copia.json');
  await descarga.saveAs(ruta);
  const copia = JSON.parse(readFileSync(ruta, 'utf8'));
  expect(copia.data.sedes.cc.ventas).toHaveLength(6);
  expect(copia.data.sedes.cc.clients).toHaveLength(6);
  expect(copia.extra && copia.extra.jornada).toBeTruthy();
  expect(await page.evaluate(() => !!localStorage.getItem('ccuida_last_backup'))).toBe(true);
  await expect(page.locator('text=/Copia descargada/').first()).toBeVisible();
  expect(page.__errores).toEqual([]);
  await ctx.close();
});

test('restaurar una copia .json: queda en la nube y se comprueba', async ({ browser }, info) => {
  const db = nuevaBD();
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  // Copia "antigua" con solo 2 ventas y 3 clientes
  const vieja = semilla();
  vieja.sedes.cc.ventas = vieja.sedes.cc.ventas.slice(0, 2);
  vieja.sedes.cc.clients = vieja.sedes.cc.clients.slice(0, 3);
  const ruta = info.outputPath('copia-vieja.json');
  writeFileSync(ruta, JSON.stringify({ version: 'ccuida-test', data: vieja }));
  await irAAjustes(page);
  const dialogos = responderDialogos(page, [true]);
  await page.locator('#backupSection input[type=file]').setInputFiles(ruta);
  await expect(page.locator('text=/comprobada en la nube/').first()).toBeVisible({ timeout: 30000 });
  await page.screenshot({ path: `${CAPTURAS}/06-restaurada-comprobada.png` });
  expect(dialogos[0]).toMatch(/3 clientes y 2 ventas/);
  const cc = sedeNube(db, RUTA);
  expect(lista(cc.ventas)).toHaveLength(2);
  expect(lista(cc.clients)).toHaveLength(3);
  expect(page.__errores).toEqual([]);
  await ctx.close();
});

test('restaurar una copia cifrada .enc.json (antes fallaba)', async ({ browser }, info) => {
  const db = nuevaBD();
  const ctx = await browser.newContext({ acceptDownloads: true });
  const page = await abrir(ctx, db);
  await irAAjustes(page);
  // 1) Descargar la copia cifrada desde la propia app
  responderDialogos(page, ['contraseña-larga-1', true]);
  const [descarga] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('button[onclick="downloadEncryptedBackup()"]').click(),
  ]);
  expect(descarga.suggestedFilename()).toMatch(/\.enc\.json$/);
  const ruta = info.outputPath(descarga.suggestedFilename());
  await descarga.saveAs(ruta);
  expect(readFileSync(ruta, 'utf8')).not.toContain('Clienta'); // no se lee sin la contraseña
  // 2) Cambia algo (una venta más) y luego restaura la copia cifrada
  await vender(page, { cliente: 'Clienta 5' });
  await esperarSubida(page);
  expect(lista(sedeNube(db, RUTA).ventas)).toHaveLength(7);
  await irAAjustes(page);
  page.removeAllListeners('dialog');
  const dialogos = responderDialogos(page, ['contraseña-larga-1', true]);
  await page.locator('#backupSection input[type=file]').setInputFiles(ruta);
  await expect(page.locator('text=/comprobada en la nube/').first()).toBeVisible({ timeout: 30000 });
  expect(dialogos[0]).toMatch(/cifrada/);
  expect(dialogos[1]).toMatch(/6 clientes y 6 ventas/);
  expect(lista(sedeNube(db, RUTA).ventas)).toHaveLength(6);
  expect(page.__errores).toEqual([]);
  await ctx.close();
});

test('restaurar sin conexión: avisa de que aún NO está en la nube y se sube al volver', async ({ browser }, info) => {
  const db = nuevaBD();
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  const vieja = semilla();
  vieja.sedes.cc.ventas = vieja.sedes.cc.ventas.slice(0, 4);
  const ruta = info.outputPath('copia.json');
  writeFileSync(ruta, JSON.stringify({ version: 'ccuida-test', data: vieja }));
  await irAAjustes(page);
  responderDialogos(page, [true]);
  db.offline.add(page); await page.evaluate(() => window.__fakeFb.setOnline(false));
  await page.locator('#backupSection input[type=file]').setInputFiles(ruta);
  await expect(page.locator('text=/aún NO en la nube/').first()).toBeVisible({ timeout: 45000 });
  await page.screenshot({ path: `${CAPTURAS}/07-restaurar-sin-conexion.png` });
  expect(lista(sedeNube(db, RUTA).ventas)).toHaveLength(6); // la nube sigue igual
  db.offline.delete(page); await page.evaluate(() => window.__fakeFb.setOnline(true));
  await esperarSubida(page, 60000);
  expect(lista(sedeNube(db, RUTA).ventas)).toHaveLength(4);
  await ctx.close();
});

test('cerrar sesión con cambios sin subir: avisa y deja cancelar', async ({ browser }) => {
  const db = nuevaBD();
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  db.offline.add(page); await page.evaluate(() => window.__fakeFb.setOnline(false));
  await vender(page, { cliente: 'Clienta 0' });
  await page.evaluate(() => doLogout());
  const hoja = page.locator('#modRoot .sheet');
  await expect(hoja).toContainText(/NO se ha(n)? subido/);
  await page.screenshot({ path: `${CAPTURAS}/08-cerrar-sesion-con-pendientes.png` });
  await hoja.locator('button', { hasText: 'Cancelar' }).click();
  await expect(page.locator('#loBtnSalir')).toHaveCount(0);
  await expect(page.locator('#nav-ventas')).toBeVisible(); // sigue dentro
  expect(await page.evaluate(() => _syncPendingCount())).toBeGreaterThan(0);
  await ctx.close();
});
