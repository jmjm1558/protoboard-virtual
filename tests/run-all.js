// Corre todas las pruebas del núcleo. Las de navegador (tests/e2e.mjs) van aparte: necesitan Playwright.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = path.dirname(fileURLToPath(import.meta.url));
let bad = 0;
for (const t of ['punto1', 'punto2', 'transitorio', 'migracion', 'mesa', 'seguridad']) {
  const r = spawnSync(process.execPath, [path.join(dir, t + '.test.js')], { encoding: 'utf8' });
  const out = r.stdout.trim().split('\n'), fails = out.filter(l => /^XX|FALLAS/.test(l));
  console.log(`${r.status === 0 && !fails.length ? 'ok  ' : 'MAL '} ${t}  (${out.length} líneas)${fails.length ? '\n  ' + fails.join('\n  ') : ''}${r.stderr ? '\n' + r.stderr : ''}`);
  if (r.status !== 0 || fails.length) bad++;
}
process.exitCode = bad ? 1 : 0;
