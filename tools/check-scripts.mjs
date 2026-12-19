// Comprueba la sintaxis de todos los <script> en línea de index.html y
// booking.html, y de sw.js, con `node --check`. Sale con error si alguno falla.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = mkdtempSync(join(tmpdir(), 'cc-check-'));
let fallos = 0, total = 0;
function comprobar(nombre, codigo) {
  total++;
  const f = join(tmp, `s${total}.js`);
  writeFileSync(f, codigo);
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); }
  catch (e) { fallos++; console.error(`✗ ${nombre}\n${e.stderr}`); }
}
for (const html of ['index.html', 'booking.html']) {
  const src = readFileSync(join(raiz, html), 'utf8');
  const re = /<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi;
  let m, n = 0;
  while ((m = re.exec(src))) {
    const attrs = m[1] || '';
    if (/\bsrc\s*=/.test(attrs) || /type\s*=\s*["'](?!text\/javascript)/i.test(attrs)) continue;
    n++;
    comprobar(`${html} · script ${n}`, m[2]);
  }
}
comprobar('sw.js', readFileSync(join(raiz, 'sw.js'), 'utf8'));
rmSync(tmp, { recursive: true, force: true });
console.log(fallos ? `✗ ${fallos} de ${total} scripts con errores` : `✓ ${total} scripts sin errores de sintaxis`);
process.exit(fallos ? 1 : 0);
