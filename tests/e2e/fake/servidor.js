// Servidor falso de Firebase Realtime Database (API REST) y de la web, para Playwright.
// Imita lo que importa para las pruebas: nulos y listas vacías desaparecen al
// guardar (como en Firebase), ETag + if-match para escrituras condicionales
// (transacciones) y PATCH con rutas "a/b/c".
const { createHash } = require('node:crypto');
const { readFileSync, existsSync } = require('node:fs');
const { join, normalize } = require('node:path');

const RAIZ = join(__dirname, '..', '..', '..');
const DB_HOST = 'centrocuidatecoin-default-rtdb.europe-west1.firebasedatabase.app';
const SDK = readFileSync(join(__dirname, 'firebase-fake-sdk.js'), 'utf8');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

function podar(v) {
  if (v === null || v === undefined) return undefined;
  if (Array.isArray(v)) {
    const out = v.map(podar);
    if (out.every((x) => x === undefined)) return undefined;
    // Firebase guarda las listas como objetos con claves numéricas; si quedan
    // huecos devuelve un objeto. Aquí: lista densa → lista; con huecos → objeto.
    if (out.some((x) => x === undefined)) {
      const o = {}; out.forEach((x, i) => { if (x !== undefined) o[i] = x; }); return o;
    }
    return out;
  }
  if (typeof v === 'object') {
    const o = {};
    for (const k of Object.keys(v)) { const x = podar(v[k]); if (x !== undefined) o[k] = x; }
    return Object.keys(o).length ? o : undefined;
  }
  return v;
}
const partes = (p) => String(p || '').split('/').filter(Boolean);

class FakeRTDB {
  constructor() { this.root = {}; this.escrituras = 0; this.offline = new Set(); }
  get(path) {
    let o = this.root;
    for (const k of partes(path)) { if (o === null || typeof o !== 'object') return null; o = o[k]; if (o === undefined) return null; }
    return o === undefined ? null : JSON.parse(JSON.stringify(o));
  }
  set(path, val) {
    const ks = partes(path); const v = podar(JSON.parse(JSON.stringify(val ?? null)));
    if (!ks.length) { this.root = v || {}; this.escrituras++; return; }
    let o = this.root;
    for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] === null || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; }
    if (v === undefined) delete o[ks.at(-1)]; else o[ks.at(-1)] = v;
    this.root = podar(this.root) || {};
    this.escrituras++;
  }
  patch(path, obj) { for (const k of Object.keys(obj || {})) this.set(partes(path).concat(partes(k)).join('/'), obj[k]); }
  etag(path) { return '"' + createHash('sha1').update(JSON.stringify(this.get(path))).digest('hex') + '"'; }

  // Atiende una petición REST interceptada por Playwright
  async atender(route, pagina) {
    if (this.offline.has(pagina)) return route.abort('internetdisconnected');
    const req = route.request();
    const u = new URL(req.url());
    const path = decodeURIComponent(u.pathname.replace(/\.json$/, ''));
    const h = req.headers();
    const cab = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'ETag', 'content-type': 'application/json' };
    const m = req.method();
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...cab, 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    // Simula reglas que deniegan: db.rechazar = (metodo, ruta) => true
    if (this.rechazar && this.rechazar(m, path)) {
      return route.fulfill({ status: 401, headers: cab, body: JSON.stringify({ error: 'Permission denied' }) });
    }
    if (m === 'GET') {
      if (h['x-firebase-etag']) cab.etag = this.etag(path);
      return route.fulfill({ status: 200, headers: cab, body: JSON.stringify(this.get(path)) });
    }
    if (h['if-match'] && h['if-match'] !== this.etag(path)) {
      return route.fulfill({ status: 412, headers: cab, body: JSON.stringify({ error: 'ETag mismatch' }) });
    }
    const body = req.postData() ? JSON.parse(req.postData()) : null;
    if (m === 'PUT') this.set(path, body);
    else if (m === 'PATCH') this.patch(path, body);
    else if (m === 'DELETE') this.set(path, null);
    return route.fulfill({ status: 200, headers: cab, body: JSON.stringify(m === 'PATCH' ? body : this.get(path)) });
  }
}

// Prepara una pestaña: la web desde el repo, la Firebase falsa y nada externo.
async function prepararPagina(page, db) {
  await page.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === DB_HOST) return db.atender(route, page);
    if (u.hostname === 'cc.test') {
      let f = normalize(decodeURIComponent(u.pathname)).replace(/^\/+/, '') || 'index.html';
      const ruta = join(RAIZ, f);
      if (!ruta.startsWith(RAIZ) || !existsSync(ruta)) return route.fulfill({ status: 404, body: 'no' });
      const ext = f.slice(f.lastIndexOf('.'));
      return route.fulfill({ status: 200, headers: { 'content-type': TIPOS[ext] || 'application/octet-stream' }, body: readFileSync(ruta) });
    }
    if (u.hostname === 'www.gstatic.com' && u.pathname.includes('firebase-app-compat')) {
      return route.fulfill({ status: 200, headers: { 'content-type': 'application/javascript' }, body: SDK });
    }
    if (u.hostname === 'www.gstatic.com') return route.fulfill({ status: 200, headers: { 'content-type': 'application/javascript' }, body: '/* sustituido por la Firebase falsa */' });
    if (u.hostname === 'fonts.googleapis.com') return route.fulfill({ status: 200, headers: { 'content-type': 'text/css' }, body: '' });
    return route.abort('blockedbyclient');
  });
}

module.exports = { FakeRTDB, prepararPagina, DB_HOST };
