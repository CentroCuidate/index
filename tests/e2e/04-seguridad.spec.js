// Bloque 3 — seguridad: reservas públicas con contenido malicioso (A14),
// huella y cierre de sesión (A16), eliminar cuenta (A17) y página pública.
const { test, expect } = require('@playwright/test');
const { FakeRTDB, prepararPagina } = require('./fake/servidor');
const { RUTA, semilla } = require('./fake/semilla');
const { abrir, entrar, sedeNube, lista, CAPTURAS } = require('./fake/ayuda');

function nuevaBD(cambiar) {
  const db = new FakeRTDB();
  const doc = semilla();
  if (cambiar) cambiar(doc);
  db.set(RUTA, doc);
  return db;
}

// Texto que, si se pintara sin escapar, ejecutaría código en la app.
const TRAMPA = (n) => `<img src=x onerror="window.__xss=${n}">`;

test('una reserva pública con código no se ejecuta al verla ni al aprobarla', async ({ browser }) => {
  const db = nuevaBD();
  const base = { center: 'cc', status: 'pending', paid: false, createdAt: new Date().toISOString(), serviceId: 'spa_facial' };
  db.set('centrocuidate/booking/cc/requests/req_1_mala', { ...base, id: 'req_1_mala',
    clientName: 'Ana ' + TRAMPA(1), clientPhone: '600 123 456', note: 'Hola ' + TRAMPA(2),
    service: 'Facial ' + TRAMPA(3), date: '2027-03-15', time: '10:00', dur: '45', prepBefore: 'x' });
  db.set('centrocuidate/booking/cc/requests/req_2_hora', { ...base, id: 'req_2_hora',
    clientName: 'Bea', clientPhone: '600999888', service: 'Facial', date: '2027-03-15', time: '10:00">' + TRAMPA(4) });
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);

  // La dueña abre las solicitudes: el nombre se ve como texto, no se ejecuta
  await page.evaluate(() => openBookingRequests());
  const tarjeta = page.locator('.bk-card-wrap[data-req-id="req_1_mala"]');
  await expect(tarjeta).toBeVisible();
  await expect(tarjeta).toContainText('<img src=x');
  await page.screenshot({ path: `${CAPTURAS}/20-solicitud-maliciosa.png` });

  // Aprueba la buena: la cita se guarda con textos limpios y números acotados
  await tarjeta.locator('button[onclick^="approveBooking"]').click();
  await expect(page.locator('text=/Cita aprobada/').first()).toBeVisible();
  const cita = await page.evaluate(() => sd().appointments.find((a) => a.id === 'bk_req_1_mala'));
  expect(cita.clientName).not.toMatch(/[<>]/);
  expect(cita.note).not.toMatch(/[<>]/);
  expect(cita.service).not.toMatch(/[<>]/);
  expect(cita.dur).toBe(45);
  expect(cita.prepBefore).toBe(0);
  expect(cita.clientPhone).toBe('600123456');

  // La de hora manipulada no se convierte en cita
  await page.evaluate(() => openBookingRequests());
  await page.locator('.bk-card-wrap[data-req-id="req_2_hora"] button[onclick^="approveBooking"]').click();
  await expect(page.locator('text=/hora no v.lida/').first()).toBeVisible();
  expect(await page.evaluate(() => !!sd().appointments.find((a) => a.id === 'bk_req_2_hora'))).toBe(false);
  await page.evaluate(() => closeModInstant());

  // Aunque una cita antigua tenga código guardado, la agenda, el inicio y la
  // ficha imprimible lo muestran como texto.
  await page.evaluate((t) => {
    sd().appointments.push({ id: 'old1', date: '2027-03-15', time: '11:00' + t, clientName: 'Vieja', service: 'S ' + t, note: t, status: 'pending' });
    sd().clients[0].objetivo = 'Bajar ' + t;
    sd().clients[0].phone = '600' + t;
    agendaSelectedDate = '2027-03-15'; goPage('citas'); renderAgenda();
  }, TRAMPA(5));
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${CAPTURAS}/21-agenda-texto-escapado.png` });
  await page.evaluate(() => goPage('inicio'));
  await page.waitForTimeout(300);
  const [ficha] = await Promise.all([
    page.waitForEvent('popup'),
    page.evaluate(() => { window.print = () => {}; exportClientPDF('c0'); }),
  ]);
  await ficha.waitForLoadState();
  await ficha.waitForTimeout(300);
  expect(await ficha.evaluate(() => window.__xss)).toBeUndefined();
  await expect(ficha.locator('.tag')).toContainText('<img');

  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  expect(page.__errores).toEqual([]);
  await ctx.close();
});

test('huella: ya no se guarda la contraseña y se borran las antiguas', async ({ browser }) => {
  const db = nuevaBD();
  const ctx = await browser.newContext();
  // Simula un móvil que tenía la contraseña guardada por la versión anterior
  await ctx.addInitScript(() => {
    if (!sessionStorage.getItem('__sembrado')) {
      localStorage.setItem('ccuida_creds_v2', 'abcdef0123');
      localStorage.setItem('ccuida_creds', 'ZHVlw7FhOjpjbGF2ZQ==');
      sessionStorage.setItem('__sembrado', '1');
    }
  });
  const page = await abrir(ctx, db);
  const claves = await page.evaluate(() => Object.keys(localStorage));
  expect(claves).not.toContain('ccuida_creds_v2');
  expect(claves).not.toContain('ccuida_creds');
  // Tras entrar con contraseña no se guarda nada parecido a la contraseña
  const todo = await page.evaluate(() => JSON.stringify(Object.assign({}, localStorage)));
  expect(todo).not.toContain('clave-de-prueba');
  expect(await page.locator('#lgBioBtn').count()).toBe(0);
  await ctx.close();
});

test('cerrar sesión borra las claves; la opción completa borra también los datos', async ({ browser }) => {
  const db = nuevaBD();
  const ctx = await browser.newContext();
  const page = await abrir(ctx, db);
  await page.evaluate(() => {
    localStorage.setItem('ccuida_theme', 'light');
    localStorage.setItem('ccuida_anthropic_key', 'secreta');
    localStorage.setItem('ccuida_gcal_key', 'otra');
    localStorage.setItem('mdc_attpriv_backup', '{"w":{"a":{"name":"Laura"}}}');
  });
  await page.locator('#logoutBtn').click({ force: true }).catch(() => page.evaluate(() => doLogout()));
  if (!(await page.locator('#loBtnSalir').count())) await page.evaluate(() => doLogout());
  await page.screenshot({ path: `${CAPTURAS}/22-cerrar-sesion.png` });
  await page.locator('#loBtnSalir').click();
  await expect(page.locator('#loginEmail')).toBeVisible();
  let claves = await page.evaluate(() => Object.keys(localStorage));
  expect(claves).not.toContain('ccuida_anthropic_key');
  expect(claves).not.toContain('ccuida_gcal_key');
  expect(claves).not.toContain('mdc_attpriv_backup');
  expect(claves).toContain('ccuida_theme');

  // Vuelve a entrar y cierra con "borrar datos de este dispositivo"
  await entrar(page);
  await page.evaluate(() => { localStorage.setItem('ccuida_autobackup', '{"x":1}'); doLogout(); });
  await page.locator('#loBtnBorrar').click();
  await expect(page.locator('#loginEmail')).toBeVisible();
  claves = await page.evaluate(() => Object.keys(localStorage));
  expect(claves.filter((k) => /^(ccuida_|mdc_)/.test(k) && !['ccuida_theme', 'ccuida_onboarded', 'mdc_refScan_v1_done', 'mdc_notif_expanded'].includes(k))).toEqual([]);
  // La nube sigue intacta
  expect(lista(sedeNube(db, RUTA).ventas).length).toBe(6);
  await ctx.close();
});

test('eliminar cuenta exige copia (o renuncia) y escribir ELIMINAR', async ({ browser }) => {
  const db = nuevaBD();
  const ctx = await browser.newContext({ acceptDownloads: true });
  const page = await abrir(ctx, db);
  await page.evaluate(() => openDeleteAccount());
  await page.fill('#delAccPass', 'clave-de-prueba');
  await page.click('#delAccBtn');
  await expect(page.locator('#delAccMsg')).toContainText('Descarga primero la copia');
  await page.fill('#delAccConfirm', 'eliminar ya');
  const [descarga] = await Promise.all([page.waitForEvent('download'), page.click('#delAccCopiaBtn')]);
  expect(descarga.suggestedFilename()).toMatch(/centrocuidate_copia_/);
  await expect(page.locator('#delAccCopiaBtn')).toHaveText(/Copia descargada/);
  await page.click('#delAccBtn');
  await expect(page.locator('#delAccMsg')).toContainText('Escribe ELIMINAR');
  await page.screenshot({ path: `${CAPTURAS}/23-eliminar-cuenta.png` });
  // Hasta aquí no se ha borrado nada
  expect(lista(sedeNube(db, RUTA).ventas).length).toBe(6);
  await page.fill('#delAccConfirm', 'ELIMINAR');
  await page.click('#delAccBtn');
  await expect(page.locator('text=Hasta pronto')).toBeVisible();
  await ctx.close();
});

test('página pública de talleres: no publica datos personales y escapa el contenido', async ({ browser }) => {
  const db = new FakeRTDB();
  db.set('centrocuidate/booking/cc/workshops/w1', { id: 'w1', name: 'Taller ' + TRAMPA(7), date: '2099-05-10', time: '18:00', dur: 90, maxAttendees: 8, price: 0 });
  db.set('centrocuidate/booking/cc/workshops/w2"x', { id: 'w2"x', name: 'Raro', date: '2099-05-11', time: '18:00', maxAttendees: 8 });
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await prepararPagina(page, db);
  await page.goto('booking.html?sede=cc');
  const tarjeta = page.locator('.ws-card').first();
  await expect(tarjeta).toBeVisible();
  await expect(page.locator('.ws-card')).toHaveCount(1); // el id raro se ignora
  await tarjeta.locator('.ws-cta').click();
  await page.fill('#bkName', 'Laura Pública');
  await page.fill('#bkPhone', '600111222');
  await page.check('#bkGdpr');
  await page.locator('#payBtn').click();
  await expect(page.locator('text=/Reserva enviada|Plaza reservada/').first()).toBeVisible();
  await page.screenshot({ path: `${CAPTURAS}/24-reserva-publica.png` });
  const ws = db.get('centrocuidate/booking/cc/workshops/w1');
  const asis = Object.values(ws.attendees || {});
  expect(asis.length).toBe(1);
  expect(JSON.stringify(asis)).not.toContain('Laura');
  expect(JSON.stringify(asis)).not.toContain('600111222');
  const reqs = Object.values(db.get('centrocuidate/booking/cc/requests') || {});
  expect(reqs[0].service.length).toBeLessThanOrEqual(100);
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  expect(errores).toEqual([]);
  await ctx.close();
});
