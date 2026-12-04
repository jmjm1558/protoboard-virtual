// Los guardados viejos (formato 1: pestañas de proto-tabs-v1, montajes exportados y los ejemplos) cargan en la
// placa B1 con los mismos nodos, voltajes, avisos y chequeos que calculaba el código viejo (fixtures/esperado-v1.json).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { L, root } from './core.js';
const { sanitize, simulate, check1, check2, check3, check4, sanScope } = L;
const fx = path.join(root, 'tests/fixtures/esperado-v1.json'), exp = JSON.parse(fs.readFileSync(fx, 'utf8'));
// 0) el fixture sale del código de producción: si hay git, se regenera con el index.html del commit 15d74b0 y se compara
{
  const PROD = '15d74b0', g = spawnSync('git', ['show', PROD + ':index.html'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
  if (g.status !== 0) console.log('--  sin git o sin el commit', PROD, ': se usa el fixture guardado');
  else {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proto-')), old = path.join(dir, 'viejo.html'), out = path.join(dir, 'esperado.json');
    fs.writeFileSync(old, g.stdout);
    const r = spawnSync(process.execPath, [path.join(root, 'tests/fixtures/generar-esperado-v1.cjs'), old, path.join(root, 'tests/fixtures/punto-2-montaje-real.v1.json'), out], { encoding: 'utf8' });
    const same = r.status === 0 && fs.readFileSync(out, 'utf8') === fs.readFileSync(fx, 'utf8');
    console.log(`${same ? 'OK ' : 'XX '} fixture regenerado con el código de producción (git ${PROD}:index.html) ${same ? 'idéntico al guardado' : 'DISTINTO: ' + r.stderr}`);
    fs.rmSync(dir, { recursive: true, force: true }); if (!same) process.exitCode = 1;
  }
}
const real = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/punto-2-montaje-real.v1.json'), 'utf8'));
function summary(st) {
  const s = simulate(st); const nets = s.nets.map(n => ({ v: +s.volt[n].toFixed(9), m: s.pins.filter(p => p.net === n).map(p => p.label + (p.pin ? '#' : '')).sort() })).sort((a, b) => a.m.join('|').localeCompare(b.m.join('|')));
  const hasLed = st.comps.some(c => c.type === 'led'), c4 = check4(st, s), c1 = c4 ? null : check1(st, s), c2 = hasLed ? check2(st, s) : null, c3 = hasLed ? null : check3(st, s);
  return { nets, warns: s.warns, checks: { c1, c2, c3, c4 }, led: [...s.ledI].map(([id, I]) => [st.comps.find(k => k.id === id).name, +I.toFixed(12)]) }
}
let fail = 0;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function cmp(name, got, want) {
  const parts = ['nets', 'warns', 'checks', 'led'].map(k => [k, same(got[k], want[k])]);
  const ok = parts.every(p => p[1]); if (!ok) fail++;
  const ch = Object.values(got.checks).filter(Boolean).flat(), nOk = ch.filter(c => c[0] === true).length, nAll = ch.filter(c => c[0] !== null).length;
  console.log(`${ok ? 'OK ' : 'XX '} ${name}: ${got.nets.length} nodos, ${got.warns.length} avisos, chequeo ${nOk} de ${nAll}${ok ? ', igual al código viejo' : ' DISTINTO en ' + parts.filter(p => !p[1]).map(p => p[0]).join(', ')}`);
}
// 1) el guardado de pestañas viejo tal como estaba en localStorage (proto-tabs-v1)
const payload = JSON.parse(JSON.stringify(exp.payload));
console.log('== localStorage proto-tabs-v1 (formato', payload.v + ')');
payload.tabs.forEach((t, i) => {
  const st = sanitize(t.st);
  if (st.boards.length !== 1 || st.boards[0].id !== 'B1' || st.boards[0].type !== 'bb830' || st.boards[0].rot !== 0) { fail++; console.log('XX placa B1 mal') }
  if (st.comps.length !== (t.st.comps || []).length) { fail++; console.log('XX se perdieron piezas', st.comps.length, t.st.comps.length) }
  cmp(t.name, summary(st), exp.tabs[i]);
  if (t.sc) { const sc = sanScope(t.sc, st); console.log('    sondas', t.sc.p1, '→', sc.p1, '·', t.sc.p2, '→', sc.p2); if (sc.p1 !== 'B1:' + t.sc.p1) fail++ }
});
// 2) el montaje real exportado de la Práctica 6, con el potenciómetro en varias posiciones
console.log('== montaje real punto-2-montaje-real.json');
for (const e of exp.realPos) { const st = sanitize(real); st.comps.find(k => k.type === 'pot').pos = e.pos; cmp(`giro ${e.pos}`, summary(st), e) }
{ const st = sanitize(real), s = simulate(st), v = h => s.volt[s.nd(h)].toFixed(3); console.log('    giro 0: U1 pin 4 =', v(L.chipLegs(st.comps[0])[3]), 'V, pin 11 =', v(L.chipLegs(st.comps[0])[10]), 'V, cursor h16 =', v('B1:h16'), 'V'); }
// 3) guardar y volver a cargar el formato 2 no cambia nada
{ const st = sanitize(real), again = sanitize(JSON.parse(JSON.stringify(st))); const ok = same(summary(st), summary(again)) && same(st, again); if (!ok) fail++; console.log(`${ok ? 'OK ' : 'XX '} formato 2 guardado y recargado: idéntico`) }
// 4) tolerante: basura, piezas rotas y placas desconocidas no tumban la carga
{ const st = sanitize({ v: 2, boards: [{ id: 'B1', type: 'bb830', x: 0, y: 0, rot: 45 }, { id: 'B1', type: 'bb400' }, { id: 'B9', type: 'nada' }, null], comps: [null, { type: 'res', legs: ['B1:a1', 'B1:zz9'], r: 1000 }, { type: 'res', legs: ['a1', 'a5'], r: 1000 }, { type: 'chip', kind: 'XYZ' }] });
  const ok = st.boards.length === 1 && st.boards[0].rot === 0 && st.comps.length === 1 && st.comps[0].legs[0] === 'B1:a1'; if (!ok) fail++; console.log(`${ok ? 'OK ' : 'XX '} sanitize tolerante: ${st.boards.length} placa, ${st.comps.length} pieza válida (hueco sin placa "a1" → ${st.comps[0]?.legs[0]})`) }
console.log(fail || process.exitCode ? 'FALLAS ' + (fail || 1) : 'TODO OK'); if (fail) process.exitCode = 1;
