// Pruebas del motor de sincronización por cambios (bloque SYNC de index.html).
// Se extrae el código REAL de index.html y se ejecuta en Node sin navegador.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = readFileSync(join(raiz, 'index.html'), 'utf8');

function bloque(ini, fin) {
  const i = SRC.indexOf(ini), j = SRC.indexOf(fin);
  assert.ok(i >= 0 && j > i, 'no encuentro el bloque ' + ini);
  return SRC.slice(i, j + fin.length);
}
function funcion(nombre) {
  const m = new RegExp('\\nfunction ' + nombre + '\\(').exec(SRC);
  assert.ok(m, 'no encuentro ' + nombre);
  let i = SRC.indexOf('{', m.index), d = 0, j = i, str = null, esc = false;
  for (; j < SRC.length; j++) {
    const c = SRC[j];
    if (str) { if (esc) { esc = false; continue; } if (c === '\\') { esc = true; continue; } if (c === str) str = null; continue; }
    if (c === '"' || c === "'" || c === '`') { str = c; continue; }
    if (c === '/' && SRC[j + 1] === '/') { j = SRC.indexOf('\n', j); continue; }
    if (c === '/' && SRC[j + 1] === '*') { j = SRC.indexOf('*/', j) + 1; continue; }
    if (c === '{') d++; else if (c === '}') { d--; if (d === 0) break; }
  }
  return SRC.slice(m.index + 1, j + 1);
}

const CODE = bloque('/* SYNC:INICIO', '/* SYNC:FIN */') + '\n' +
  ['fbObjToArr', 'normalizeFBData', 'makeSedeData', 'computeDataFingerprint'].map(funcion).join('\n');

function motor() {
  const ctx = { console, JSON, Math, Date, Object, Array, String, Number, isFinite, parseInt, parseFloat,
    fbAuth: null, data: {}, _initialLoadComplete: true, _fbSaveTimer: null, dlog() {} };
  vm.createContext(ctx);
  vm.runInContext(CODE, ctx);
  return ctx;
}
const M = motor();
const clone = (x) => JSON.parse(JSON.stringify(x));
const diff = (a, b) => { const ops = []; M._syncDiff(clone(a), clone(b), [], ops); return ops; };
const nube = () => ({
  _ts: 1, globalMin: 2, products: [
    { id: 'p1', name: 'Batido', stock: 10, sales: [{ date: '2026-12-01', qty: 1 }] },
    { id: 'p2', name: 'Té', stock: 5, sales: [] },
    { id: 's1', name: 'Masaje', stock: -1, isService: true, sales: [] }],
  stockMovements: [],
  sedes: { cc: { ventas: Array.from({ length: 6 }, (_, i) => ({ id: 'v' + i, ventaNum: 'VTA-00' + (i + 1), totalRevenue: 10 })),
    ventaCounter: 7, clients: Array.from({ length: 6 }, (_, i) => ({ id: 'c' + i, name: 'Clienta ' + i })),
    appointments: [], gastos: [], bonos: [], cheques: [], promociones: [], waitingList: [], packBundles: {}, objetivoMes: 0 } },
});
function vender(d, id, num, prodId, qty) {
  const s = d.sedes.cc;
  s.ventas.push({ id, ventaNum: num, items: [{ productId: prodId, qty }], totalRevenue: 10 * qty });
  s.ventaCounter++;
  const p = d.products.find((x) => x.id === prodId); p.stock -= qty;
  d.stockMovements.push({ id: 'm-' + id, type: 'venta', productId: prodId, qty: -qty, ventaNum: num, note: 'Venta ' + num });
}
const commit = (cur, ops) => { const info = {}; const r = M._syncBuildCommit(clone(cur), ops, info, null); return { r, info }; };
const sinMeta = (d) => { const x = clone(d); delete x._ts; delete x._syncInc; return x; };

test('aplicar las diferencias reproduce exactamente los datos nuevos', () => {
  const a = nube(), b = nube();
  vender(b, 'vx', 'VTA-007', 'p1', 2);
  b.sedes.cc.clients[2].name = 'Ana María';
  b.sedes.cc.clients.splice(4, 1);
  b.products[1].sales.push({ date: '2026-12-19', qty: 1 }, { date: '2026-12-19', qty: 1 });
  b.sedes.cc.objetivoMes = 900; b.ownerPhone = '600000000';
  delete b.globalMin;
  const ops = diff(a, b);
  const r = M._syncApply(clone(a), ops, true);
  assert.deepEqual(clone(r), b);
});

test('dos dispositivos venden a la vez: se conservan las dos ventas y el stock descuenta ambas', () => {
  const base = nube();
  const movil = nube(); vender(movil, 'va', 'VTA-007', 'p1', 1);
  const pc = nube(); vender(pc, 'vb', 'VTA-007', 'p1', 2);
  const opsPc = diff(base, pc), opsMovil = diff(base, movil);
  let { r: tras1 } = commit(base, opsPc);
  const { r: tras2, info } = commit(tras1, opsMovil);
  const ventas = tras2.sedes.cc.ventas;
  assert.equal(ventas.length, 8, 'deben quedar las 6 antiguas + 2 nuevas');
  const nums = ventas.map((v) => v.ventaNum);
  assert.equal(new Set(nums).size, nums.length, 'sin números de venta repetidos');
  assert.deepEqual(clone(info.renamed), [{ antes: 'VTA-007', despues: 'VTA-008' }]);
  assert.equal(tras2.sedes.cc.ventas.find((v) => v.id === 'va').ventaNum, 'VTA-008');
  assert.equal(tras2.stockMovements.find((m) => m.id === 'm-va').ventaNum, 'VTA-008');
  assert.equal(tras2.stockMovements.find((m) => m.id === 'm-va').note, 'Venta VTA-008');
  assert.equal(tras2.sedes.cc.ventaCounter, 9);
  assert.equal(tras2.products[0].stock, 7, '10 − 1 − 2');
});

test('aplicar dos veces el mismo lote (reintento) no descuenta stock dos veces', () => {
  const base = nube(); const movil = nube(); vender(movil, 'va', 'VTA-007', 'p1', 3);
  const ops = diff(base, movil);
  const { r: una } = commit(base, ops);
  const { r: dos } = commit(una, ops);
  assert.equal(dos.products[0].stock, 7);
  assert.equal(dos.sedes.cc.ventas.length, 7);
  assert.deepEqual(sinMeta(dos), sinMeta(una));
});

test('elementos repetidos sin id (ventas por producto) no se pierden', () => {
  const base = nube();
  const a = nube(); a.products[1].sales.push({ date: '2026-12-19', qty: 1 });
  const b = nube(); b.products[1].sales.push({ date: '2026-12-19', qty: 1 });
  const { r: t1 } = commit(base, diff(base, a));
  const { r: t2 } = commit(t1, diff(base, b));
  assert.equal(t2.products[1].sales.length, 2);
});

test('borrar en un dispositivo y editar otro registro en el otro: se respetan los dos', () => {
  const base = nube();
  const a = nube(); a.sedes.cc.clients = a.sedes.cc.clients.filter((c) => c.id !== 'c1');
  const b = nube(); b.sedes.cc.clients[3].phone = '611111111';
  const { r: t1 } = commit(base, diff(base, a));
  const { r: t2 } = commit(t1, diff(base, b));
  const ids = t2.sedes.cc.clients.map((c) => c.id);
  assert.ok(!ids.includes('c1'));
  assert.equal(t2.sedes.cc.clients.find((c) => c.id === 'c3').phone, '611111111');
});

test('la guardia frena un lote que borra más de la mitad de las ventas', () => {
  const base = nube(); const mal = nube(); mal.sedes.cc.ventas = mal.sedes.cc.ventas.slice(0, 1);
  const { r, info } = commit(base, diff(base, mal));
  assert.equal(r, undefined);
  assert.equal(info.abort, 'regresion');
  assert.match(info.detalle, /ventas 6→1/);
});

test('restaurar una copia (cambio "all") sustituye todo aunque tenga menos datos', () => {
  const base = nube(); const copia = nube(); copia.sedes.cc.ventas = copia.sedes.cc.ventas.slice(0, 2);
  const { r } = commit(base, [{ o: 'all', v: copia, n: 1 }]);
  assert.equal(r.sedes.cc.ventas.length, 2);
});

test('la nube vacía solo se crea con los datos completos del dispositivo', () => {
  const info = {};
  assert.equal(M._syncBuildCommit(null, [], info, null), undefined);
  const full = nube();
  const r = M._syncBuildCommit(null, [], {}, full);
  assert.equal(r.sedes.cc.ventas.length, 6);
});

test('las imágenes guardadas solo en el dispositivo (base64) no se suben', () => {
  const d = nube(); d.customImgs = { p1: 'data:image/png;base64,AAAA', p2: 'https://x/y.png' };
  const r = M._syncPrepareUpload(clone(d));
  assert.deepEqual(clone(r.customImgs), { p2: 'https://x/y.png' });
});

test('un cambio sobre un registro que otro dispositivo ya borró no lo resucita a medias', () => {
  const base = nube();
  const a = nube(); a.sedes.cc.clients[0].name = 'Nombre nuevo';
  const borrado = nube(); borrado.sedes.cc.clients.shift();
  const { r: t1 } = commit(base, diff(base, borrado));
  const { r: t2 } = commit(t1, diff(base, a));
  assert.equal(t2.sedes.cc.clients.find((c) => c.id === 'c0'), undefined);
});

test('normaliza listas que Firebase devuelve como objetos antes de aplicar', () => {
  const base = nube(); const fb = clone(base);
  fb.sedes.cc.ventas = Object.fromEntries(fb.sedes.cc.ventas.map((v, i) => [String(i), v]));
  const movil = nube(); vender(movil, 'va', 'VTA-007', 'p1', 1);
  const { r } = commit(fb, diff(base, movil));
  assert.ok(Array.isArray(r.sedes.cc.ventas));
  assert.equal(r.sedes.cc.ventas.length, 7);
});

test('cambiar el orden de una lista se conserva', () => {
  const base = nube(); const b = nube(); b.products.reverse();
  const r = M._syncApply(clone(base), diff(base, b), false);
  assert.deepEqual(clone(r.products.map((p) => p.id)), ['s1', 'p2', 'p1']);
});
