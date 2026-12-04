// Prueba de punta a punta en Chromium: levanta "python3 -m http.server" en la raíz del repo y usa la página
// como una persona. No es dependencia del repo: necesita el paquete "playwright" instalado aparte.
//   node tests/e2e.mjs
//   PLAYWRIGHT=/ruta/a/node_modules/playwright node tests/e2e.mjs      (si playwright está en otra carpeta)
//   SHOTS=/ruta/capturas node tests/e2e.mjs                            (guarda capturas: claro, oscuro y 390 px)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
async function loadPW() {
  if (process.env.PLAYWRIGHT) return createRequire(import.meta.url)(process.env.PLAYWRIGHT);
  try { return await import('playwright') } catch (e) { console.log('Falta el paquete playwright. Instálalo fuera del repo y pasa su ruta en PLAYWRIGHT=/ruta/a/node_modules/playwright'); process.exit(2) }
}
const freePort = () => new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)) }) });
const { chromium } = await loadPW();
const port = await freePort(), base = `http://127.0.0.1:${port}/`;
const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(base)).ok) break } catch (e) { } await new Promise(r => setTimeout(r, 100)) }
const SHOTS = process.env.SHOTS; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

let fail = 0; const ok = (c, t) => { if (!c) fail++; console.log((c ? 'OK ' : 'XX ') + ' ' + t) };
const browser = await chromium.launch();
const logs = [];
async function newPage(viewport = { width: 1440, height: 900 }, ctx) {
  const c = ctx || await browser.newContext({ viewport });
  const p = await c.newPage();
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`${m.type()}: ${m.text()}`) });
  p.on('pageerror', e => logs.push('pageerror: ' + e.message));
  await p.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', e => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`)) });
  return p
}
const ready = p => p.waitForSelector('html[data-ready="1"]');
const st = async p => JSON.parse(await p.inputValue('#json'));
const center = async (p, sel) => { const b = await p.locator(sel).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] };
async function openEx(p, id) { await p.click('#exs summary'); await p.click('#' + id); await p.waitForTimeout(250) }

try {
  /* 1) carga limpia */
  console.log('== carga');
  let p = await newPage(); await p.goto(base); await ready(p);
  ok(await p.locator('#board .brd[data-board="B1"]').count() === 1, 'la mesa tiene la placa B1');
  ok(/Creada e ideada por Juan Jiménez, estudiante de Ingeniería Física y ML engineer/.test(await p.textContent('#statusbar')), 'crédito visible en la barra de estado');

  /* 2) ejemplos de los puntos 1 a 4 con su chequeo */
  console.log('== ejemplos');
  for (const [id, n] of [['ex1', 8], ['ex2', 14], ['ex2t', 14], ['ex3', 10], ['ex4', 8]]) { await openEx(p, id); const t = await p.textContent('#chkpt'); ok(t === `${n}/${n}`, `${id}: ${t}`) }
  await openEx(p, 'ex1'); await p.waitForTimeout(2500);
  const m1 = await p.textContent('#meas'); ok(/CH1 pico a pico\s*100 mV/.test(m1) && /CH2 pico a pico\s*(99|100)/.test(m1), 'punto 1 simulando: CH1 y CH2 de unos 100 mVpp en el osciloscopio');
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'claro-1440.png') });

  /* 3) lápiz: un trazo torcido queda como cable entre los huecos más cercanos a sus puntas */
  console.log('== lápiz y cable de dos clics');
  await p.click('#tadd'); await p.click('#tb [data-tool="wire"]'); await p.click('[data-wmode="pencil"]');
  ok(await p.$eval('#tb [data-tool="wire"]', e => e.classList.contains('on')) && !(await p.$('#tb [data-tool="pencil"]')), 'un solo botón Cable: queda marcado en el modo Dibujar');
  const [ax, ay] = await center(p, '[data-h="B1:a10"]'), [bx, by] = await center(p, '[data-h="B1:j20"]');
  await p.mouse.move(ax + 3, ay - 2); await p.mouse.down();
  for (let i = 1; i <= 30; i++) { const t = i / 30; await p.mouse.move(ax + 3 + (bx - ax - 5) * t + 25 * Math.sin(Math.PI * t), ay - 2 + (by - ay + 4) * t - 20 * Math.sin(Math.PI * t)) }
  await p.mouse.up(); await p.waitForTimeout(100);
  let s = await st(p), w = s.comps.find(k => k.type === 'wire');
  ok(w && w.legs.join() === 'B1:a10,B1:j20' && w.shape === 'recta', `lápiz: cable ${w?.name} de ${w?.legs.join(' a ')} (forma ${w?.shape}, ${w?.pts?.length || 0} puntos de forma)`);
  await p.click('[data-wmode="wire"]'); await p.click('[data-h="B1:c30"]'); await p.click('[data-h="B1:h40"]');
  s = await st(p); ok(s.comps.some(k => k.type === 'wire' && k.legs.join() === 'B1:c30,B1:h40'), 'cable de dos clics de B1:c30 a B1:h40');
  await p.click('[data-h="CH1+"]'); await p.click('[data-h="B1:tp12"]');
  s = await st(p); ok(s.comps.find(k => k.legs?.join() === 'CH1+,B1:tp12')?.color === '#d62828', 'color automático: el cable de CH1+ al bus sale rojo');
  await p.keyboard.press('Escape');
  // cualquier cable se moldea: al seleccionarlo aparece una agarradera a la mitad de cada tramo
  await p.click('#tb [data-tool="sel"]').catch(() => {}); if (await p.$eval('#tb [data-tool="sel"]', e => !e.classList.contains('on'))) await p.click('#tb [data-tool="sel"]');
  { const wid = (await st(p)).comps.find(k => k.legs?.join() === 'B1:c30,B1:h40').id; await p.evaluate(id => { const g = document.querySelector(`#world .comp.wire[data-id="${id}"] .whit`), r = g.getBoundingClientRect(); window.__w = [r.x, r.y, r.width, r.height] }, wid);
    const n0 = (await st(p)).comps.find(k => k.id === wid).pts?.length || 0; await p.dispatchEvent(`#world .comp.wire[data-id="${wid}"] .whit`, 'click');
    const gb = await p.locator('.whandle.ghost').first().boundingBox(); ok(!!gb, 'cable seleccionado: tiene agarradera a la mitad');
    if (gb) { await p.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2); await p.mouse.down(); await p.mouse.move(gb.x + 40, gb.y - 60, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(100) }
    const w2 = (await st(p)).comps.find(k => k.id === wid); ok((w2.pts?.length || 0) === n0 + 1 && w2.legs.join() === 'B1:c30,B1:h40', `arrastrar la agarradera agrega un punto de forma (${n0} a ${w2.pts?.length || 0}) y las puntas no se mueven`) }
  { const hp = await p.evaluate(id => { const c = document.querySelector('.whandle:not(.ghost):not(.end)'); if (!c) return null; const q = c.getBoundingClientRect(), x = q.x + q.width / 2, y = q.y + q.height / 2; let best = 1e9; for (const h of document.querySelectorAll('[data-h^="B1:"]')) { const r = h.getBoundingClientRect(); best = Math.min(best, Math.hypot(r.x + r.width / 2 - x, r.y + r.height / 2 - y)) } return best }, 0);
    ok(hp !== null && hp < 1, `Sobre los huecos: el punto nuevo quedó en el centro de un hueco (a ${hp?.toFixed(2)} px)`) }
  // nombres: la tecla N los esconde (piezas, chip y etiqueta de la placa) y los vuelve a mostrar
  await p.keyboard.press('Escape'); await p.keyboard.press('n'); await p.waitForTimeout(100);
  ok(await p.evaluate(() => document.querySelector('#board').classList.contains('names-off') && document.querySelector('.bhandle text').textContent === 'B1'), 'tecla N: nombres escondidos y la placa queda como B1');
  await p.keyboard.press('n'); await p.waitForTimeout(100); ok(await p.evaluate(() => !document.querySelector('#board').classList.contains('names-off')), 'tecla N otra vez: nombres visibles');
  await p.keyboard.press('Escape');

  /* 4) segunda placa, girarla y unir buses */
  console.log('== placas');
  await p.click('[data-board-add="bb400"]'); s = await st(p);
  ok(s.boards.length === 2 && s.boards[1].id === 'B2' && s.boards[1].type === 'bb400', 'Protoboard 400 agregada como B2');
  await p.click('#tb [data-tool="rotb"]'); await p.click('.bhandle[data-board="B2"]'); s = await st(p);
  const [x1, y1] = await center(p, '[data-h="B2:a1"]'), [x2, y2] = await center(p, '[data-h="B2:a2"]');
  ok(s.boards[1].rot === 90 && Math.abs(x2 - x1) < 1 && y2 > y1, `B2 girada a ${s.boards[1].rot}°: de a1 a a2 se baja (${(y2 - y1).toFixed(1)} px)`);
  await p.click('#tb [data-tool="join"]'); await p.click('.bhandle[data-board="B1"]'); await p.click('.bhandle[data-board="B2"]'); s = await st(p);
  const J = s.comps.filter(k => k.type === 'wire' && k.legs.some(h => h.startsWith('B1:')) && k.legs.some(h => h.startsWith('B2:')));
  ok(J.length === 4 && J.every(k => k.legs[0].split(':')[1].slice(0, 2) === k.legs[1].split(':')[1].slice(0, 2)), `Unir buses: ${J.length} puentes (${J.map(k => k.legs.join('→')).join(', ')})`);
  await p.keyboard.press('Escape');
  ok(await p.locator('.litem[data-board-add="esp32"][aria-disabled="true"]').count() === 1, 'ESP32 en la biblioteca, en revisión y sin poder ponerse');
  await p.click('[data-board-add="esp32"]', { force: true }); s = await st(p); ok(s.boards.length === 2, 'tocar el ESP32 no agrega nada');

  /* 5) sondas: quitar, deshacer, volver a poner (CH1 y luego CH2), Esc cancela, herramienta Sondas */
  console.log('== sondas');
  await p.click('#tabs .tn:text-is("Punto 1 (2)")'); // el punto 1 que se abrió de último
  await p.click('#ooff');
  ok(await p.isVisible('#probenote') && /Sondas quitadas/.test(await p.textContent('#probenote')), 'aviso "Sondas quitadas" con sus botones');
  ok(await p.isVisible('#np1') && (await p.textContent('#np1')) === 'CH1 sin sonda · Poner sonda', 'el canal sin sonda dice "CH1 sin sonda · Poner sonda"');
  await p.click('#unprobe'); ok((await p.textContent('#w1')).startsWith('g32') && !(await p.isVisible('#np1')), `Deshacer devuelve las sondas (CH1 en ${await p.textContent('#w1')})`);
  await p.click('#ooff'); await p.click('#reprobe'); ok(/CH1/.test(await p.textContent('#status')), 'Volver a poner sondas pide primero CH1');
  await p.click('[data-h="B1:i32"]'); ok(/CH2/.test(await p.textContent('#status')), 'después pide CH2');
  await p.click('[data-h="B1:i30"]'); ok((await p.textContent('#w1')).startsWith('i32') && (await p.textContent('#w2')).startsWith('i30'), `sondas puestas: CH1 ${await p.textContent('#w1')}, CH2 ${await p.textContent('#w2')}`);
  await p.click('#ooff'); await p.click('#reprobe'); await p.keyboard.press('Escape');
  ok(await p.isVisible('#np1') && (await p.getAttribute('#board', 'data-tool')) === 'sel', 'Esc cancela y las sondas siguen quitadas');
  await p.click('#tb [data-tool="probes"]'); await p.click('[data-h="B1:g32"]'); await p.click('[data-h="B1:g30"]');
  ok((await p.textContent('#w1')).startsWith('g32') && (await p.textContent('#w2')).startsWith('g30'), 'herramienta Sondas: CH1 y CH2 puestas');

  /* 6) importar JSON con HTML en nombres y notas: no se ejecuta nada, se ve como texto */
  console.log('== importar JSON hostil');
  const evil = '<img src=x onerror="window.__xss=1">';
  await p.click('.btabs [data-bt="exp"]');
  await p.fill('#json', JSON.stringify({ v: 2, tabs: [{ name: evil, st: { v: 2, boards: [{ id: 'B1', type: 'bb830', x: 150, y: 20, rot: 0 }], notes: evil + '<script>window.__xss=2</script>', comps: [{ type: 'res', name: evil, legs: ['B1:a1', 'B1:a5'], r: 1000 }, { type: 'res', name: 'R9', legs: ['B1:a1', 'B1:zz'], r: 1000 }, { type: 'wire', legs: ['B1:b1', 'B1:b5'], color: 'red;background:url(x)' }] } }] }));
  await p.click('#loadnew'); await p.waitForTimeout(300);
  const tabTxt = await p.textContent('#tabs .tab.on .tn');
  ok(tabTxt === evil.slice(0, 40), `el nombre de la pestaña se ve como texto: ${tabTxt}`);
  ok((await p.inputValue('#notes')).startsWith(evil) && (await p.inputValue('#conn')).includes(evil), 'las notas se ven como texto (en Notas y en Conexiones)');
  ok(/Se descartaron 2/.test(await p.textContent('#jmsg')), `mensaje claro de lo descartado: ${await p.textContent('#jmsg')}`);
  ok(await p.evaluate(() => window.__xss === undefined && document.querySelectorAll('img, script:not([src])').length === 0), 'no se ejecutó nada y no hay <img> ni <script> en línea en la página');
  s = await st(p); ok(s.comps.length === 1 && s.comps[0].name === 'R1', `la resistencia con nombre HTML queda como ${s.comps[0]?.name}`);
  await p.fill('#json', '{"comps": 5'); await p.click('#load'); ok(/no es JSON válido/.test(await p.textContent('#jmsg')), 'JSON roto: mensaje claro');
  await p.fill('#json', 'x'.repeat(2e6 + 10)); await p.click('#load'); ok(/pasa de 2 MB/.test(await p.textContent('#jmsg')), 'JSON de más de 2 MB: no se carga');

  /* 7) modo oscuro y modo enfoque, recordados */
  console.log('== tema y enfoque');
  await openEx(p, 'ex1'); await p.waitForTimeout(1500);
  await p.click('.themeseg [data-theme-set="dark"]');
  ok(await p.evaluate(() => document.documentElement.dataset.theme === 'dark' && getComputedStyle(document.body).backgroundColor === 'rgb(14, 14, 17)'), 'modo oscuro: fondo oscuro');
  ok(await p.evaluate(() => getComputedStyle(document.querySelector('.brd .bbody')).fill === 'rgb(251, 251, 249)'), 'la protoboard sigue blanca en modo oscuro (objeto físico)');
  if (SHOTS) { await p.waitForTimeout(800); await p.screenshot({ path: path.join(SHOTS, 'oscuro-1440.png') }) }
  await p.keyboard.press('f'); ok(await p.isHidden('#lib') && await p.isHidden('#hdr') && await p.isHidden('#bottom') && await p.isVisible('#unfocus'), 'modo enfoque: solo la mesa');
  await p.reload(); await ready(p);
  ok(await p.evaluate(() => document.documentElement.dataset.theme === 'dark') && await p.isVisible('#unfocus') && await p.isHidden('#lib'), 'al recargar: sigue oscuro y en modo enfoque');
  ok((await p.locator('#tabs .tab').count()) >= 8, `las pestañas se recuerdan (${await p.locator('#tabs .tab').count()})`);
  await p.click('#unfocus'); ok(await p.isVisible('#lib') && await p.isVisible('#hdr'), 'Salir del modo enfoque devuelve los paneles');
  await p.click('.themeseg [data-theme-set="light"]');
  ok(await p.evaluate(() => window.__csp.length === 0), 'sin violaciones de CSP');
  await p.context().close();

  /* 8) guardado viejo proto-tabs-v1 (producción): carga en B1 con los mismos chequeos */
  console.log('== guardado viejo proto-tabs-v1');
  const fx = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/esperado-v1.json'), 'utf8'));
  p = await newPage(); await p.addInitScript(v => { if (!localStorage.getItem('proto-tabs-v2')) localStorage.setItem('proto-tabs-v1', v) }, JSON.stringify(fx.payload));
  await p.goto(base); await ready(p);
  const names = await p.locator('#tabs .tab .tn').allTextContents();
  ok(names.join('|') === fx.payload.tabs.map(t => t.name).join('|'), `pestañas viejas abiertas: ${names.join(', ')}`);
  for (const [i, t] of fx.tabs.entries()) {
    await p.click(`#tabs .tab:nth-child(${i + 1}) .tn`); const ch = Object.values(t.checks).filter(Boolean).flat().filter(c => c[0] !== null), n = ch.filter(c => c[0]).length;
    const s2 = await st(p); ok((await p.textContent('#chkpt')) === `${n}/${ch.length}` && s2.boards.length === 1 && s2.boards[0].id === 'B1' && s2.comps.every(k => (k.legs || [k.b + ':']).every(h => /^(B1:|CH|5V|GEN)/.test(h))), `${t.name}: chequeo ${n}/${ch.length} como en producción, todo en B1`)
  }
  ok(await p.evaluate(() => !!localStorage.getItem('proto-tabs-v1') && !!localStorage.getItem('proto-tabs-v2')), 'el guardado viejo sigue intacto y el nuevo se escribe aparte');
  await p.context().close();

  /* 9) 390 px de ancho con el punto 1 y el osciloscopio */
  console.log('== 390 px');
  p = await newPage({ width: 390, height: 844 }); await p.goto(base); await ready(p);
  await openEx(p, 'ex1'); await p.click('#insttg'); await p.waitForTimeout(2000);
  ok(await p.isVisible('#scope') && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.brand, .hacts > *')].filter(b => b.offsetParent).every(b => b.getBoundingClientRect().right <= innerWidth)), 'en 390 px: osciloscopio visible, sin scroll horizontal y con todos los botones del encabezado dentro de la pantalla');
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'movil-390.png') });
  ok(await p.evaluate(() => window.__csp.length === 0), 'sin violaciones de CSP en 390 px');
  await p.context().close();
} catch (e) { fail++; console.log('XX  excepción:', e.message) }
finally {
  ok(logs.length === 0, `consola sin errores ni advertencias${logs.length ? ':\n   ' + logs.join('\n   ') : ''}`);
  await browser.close(); srv.kill();
  console.log(fail ? 'FALLAS ' + fail : 'TODO OK'); process.exitCode = fail ? 1 : 0
}
