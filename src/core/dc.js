// Simulación DC por análisis nodal modificado (MNA): resistencias, potenciómetros, LED por tramos,
// op-amps con A0 = 1e5 y salida limitada, fuentes y generador en su offset.
import { CHIPS } from './catalog.js';
import { TERMS, TERMNAME, legsOf, nodeOf, nodeName } from './geometry.js';
import { pinsOf, makeNets } from './nets.js';
import { genOf, capOf } from './format.js';

export function gauss(A, M) {
  for (let c = 0; c < M; c++) {
    let b = c; for (let r = c + 1; r < M; r++) if (Math.abs(A[r][c]) > Math.abs(A[b][c])) b = r; [A[c], A[b]] = [A[b], A[c]]; const pv = A[c][c]; if (Math.abs(pv) < 1e-15) continue;
    for (let r = 0; r < M; r++) { if (r === c) continue; const fct = A[r][c] / pv; if (!fct) continue; for (let q = c; q <= M; q++)A[r][q] -= fct * A[c][q] }
  }
  return Array.from({ length: M }, (_, i) => Math.abs(A[i][i]) < 1e-15 ? 0 : A[i][M] / A[i][i])
}
export function ohms(st, sim, ha, hb) {
  const a = sim.nd(ha), b = sim.nd(hb); if (a === b) return 0; const R = [];
  for (const k of st.comps) { const ns = legsOf(k).map(sim.nd); if (k.type === 'res') R.push([ns[0], ns[1], k.r]); if (k.type === 'pot') { R.push([ns[0], ns[1], Math.max(.5, k.pos * k.r)]); R.push([ns[1], ns[2], Math.max(.5, (1 - k.pos) * k.r)]) } }
  const nets = [...new Set([a, ...R.flatMap(r => [r[0], r[1]])])].filter(n => n !== b), idx = new Map(nets.map((n, i) => [n, i])), M = nets.length, A = Array.from({ length: M }, () => new Float64Array(M + 1));
  for (let i = 0; i < M; i++)A[i][i] += 1e-12;
  for (const [x, y, r] of R) { const i = idx.get(x), j = idx.get(y), G = 1 / r; if (i !== undefined) A[i][i] += G; if (j !== undefined) A[j][j] += G; if (i !== undefined && j !== undefined) { A[i][j] -= G; A[j][i] -= G } }
  A[idx.get(a)][M] = 1; const v = gauss(A, M)[idx.get(a)]; return v > 1e9 ? Infinity : v
}
export function simulate(st) {
  const nd = makeNets(st);
  const pins = []; for (const k of st.comps) for (const p of pinsOf(k)) pins.push({ ...p, k, net: nd(p.h) });
  const used = new Set(st.comps.filter(k => k.type === 'wire').flatMap(k => k.legs).filter(h => TERMS.includes(h)));
  for (const t of used) pins.push({ h: t, kind: 'term', label: TERMNAME[t], net: nd(t) });
  const warns = [], R = [], D = [], U = [], S = [], C = [];
  for (const k of st.comps) {
    const ns = legsOf(k).map(nd);
    if (k.type === 'res') R.push([ns[0], ns[1], k.r]);
    if (k.type === 'pot') { R.push([ns[0], ns[1], Math.max(.5, k.pos * k.r)]); R.push([ns[1], ns[2], Math.max(.5, (1 - k.pos) * k.r)]) }
    if (k.type === 'led') D.push({ a: ns[0], c: ns[1], k, on: false });
    if (k.type === 'cap') C.push([ns[0], ns[1], capOf(k)]);
    if (k.type === 'chip') { const C = CHIPS[k.kind]; for (const [u, un] of C.units.map((u, i) => [u, i])) U.push({ inv: ns[u[0] - 1], non: ns[u[1] - 1], out: ns[u[2] - 1], vcc: ns[C.vcc - 1], vee: ns[C.vee - 1], k, un, st: 'off', vt: 0 }) }
    if (['res', 'led', 'cap'].includes(k.type) && ns[0] === ns[1]) warns.push(['n', `${k.name}: las dos patas quedaron en el mismo nodo (${nodeName(nodeOf(legsOf(k)[0], st), st)}). Está en corto y no hace nada.`]);
  }
  for (const [p, m, v, name] of [['CH1+', 'CH1-', st.v1, 'CH1'], ['CH2+', 'CH2-', st.v2, 'CH2'], ['5V+', '5V-', 5, '5 V'], ['GEN+', 'GEN-', genOf(st.gen).off, 'GEN']]) {
    if (!used.has(p) && !used.has(m)) continue;
    if (nd(p) === nd(m)) { warns.push(['n', name === 'GEN' ? 'CORTO: el + y el − del generador quedaron unidos.' : `CORTO: el + y el − de ${name} quedaron unidos. La fuente entraría en C.C.`]); continue }
    S.push({ p: nd(p), m: nd(m), v, name, i: 0 })
  }
  let ref = null, refT = false; for (const t of ['CH1-', '5V-', 'CH2-', 'GEN-']) if (used.has(t)) { ref = nd(t); refT = true; break }
  const nets = [...new Set(pins.map(p => p.net))]; if (!ref) ref = nets[0];
  const idx = new Map(); nets.filter(n => n !== ref).forEach((n, i) => idx.set(n, i));
  const AV = 1e5, GO = 1 / 50; let V = n => 0;
  function solve() {
    const n = idx.size, M = n + S.length, A = Array.from({ length: M }, () => new Float64Array(M + 1));
    const I = x => idx.get(x);
    const g = (a, b, G) => { const i = I(a), j = I(b); if (i !== undefined) A[i][i] += G; if (j !== undefined) A[j][j] += G; if (i !== undefined && j !== undefined) { A[i][j] -= G; A[j][i] -= G } };
    const inj = (a, x) => { const i = I(a); if (i !== undefined) A[i][M] += x };
    for (let i = 0; i < n; i++)A[i][i] += 1e-9;
    for (const [a, b, r] of R) g(a, b, 1 / r);
    for (const d of D) { if (d.on) { g(d.a, d.c, 1 / 25); inj(d.a, 1.9 / 25); inj(d.c, -1.9 / 25) } else g(d.a, d.c, 1e-9) }
    for (const u of U) {
      const o = I(u.out); if (o === undefined || u.st === 'off') continue; A[o][o] += GO;
      if (u.st === 'lin') { const p = I(u.non), q = I(u.inv); if (p !== undefined) A[o][p] -= GO * AV; if (q !== undefined) A[o][q] += GO * AV } else A[o][M] += GO * u.vt
    }
    S.forEach((s, k) => { const r = n + k, i = I(s.p), j = I(s.m); if (i !== undefined) { A[i][r] += 1; A[r][i] += 1 } if (j !== undefined) { A[j][r] -= 1; A[r][j] -= 1 } A[r][M] = s.v });
    const x = gauss(A, M);
    S.forEach((s, k) => s.i = -x[n + k]);
    V = net => net === ref ? 0 : (idx.has(net) ? x[idx.get(net)] : 0)
  }
  for (let it = 0; it < 80; it++) {
    solve(); let ch = false;
    for (const d of D) { const vd = V(d.a) - V(d.c); const on = d.on ? (vd - 1.9) / 25 > 0 : vd > 1.9; if (on !== d.on) { d.on = on; ch = true } }
    for (const u of U) {
      const vs = V(u.vcc) - V(u.vee); let ns, vt = 0;
      if (vs < 3) ns = 'off'; else if (u.st === 'off') ns = 'lin'; else { const hi = V(u.vcc) - 1.5, lo = V(u.vee) + .02, dd = AV * (V(u.non) - V(u.inv)); ns = dd > hi ? 'hi' : dd < lo ? 'lo' : 'lin'; vt = ns === 'hi' ? hi : ns === 'lo' ? lo : 0 }
      if (ns !== u.st || Math.abs(vt - u.vt) > 1e-4) { ch = true; u.st = ns; u.vt = vt }
    }
    if (!ch) break
  }
  for (const s of S) s.i = Math.abs(s.i);
  const fed = new Set(); for (const u of U) {
    if (u.st === 'off') continue; const s = S.find(x => x.p === u.vcc); if (!s) continue;
    if (!fed.has(u.k.id)) { fed.add(u.k.id); s.i += .0008 } if (u.st === 'hi') s.i += Math.max(0, (u.vt - V(u.out)) * GO)
  }
  const volt = {}; for (const n of nets) volt[n] = V(n);
  const ledI = new Map(D.map(d => [d.k.id, d.on ? (V(d.a) - V(d.c) - 1.9) / 25 : 0]));
  for (const d of D) if (!d.on && V(d.c) - V(d.a) > 2) warns.push(['n', `${d.k.name} está al revés: su pata corta (−) quedó en el lado de más voltaje. No prende.`]);
  const chipsDone = new Set();
  for (const u of U) {
    if (chipsDone.has(u.k.id)) continue; chipsDone.add(u.k.id); const vs = V(u.vcc) - V(u.vee), C = CHIPS[u.k.kind];
    if (vs < -1) warns.push(['n', `${u.k.name} (${u.k.kind}) tiene la alimentación al revés: pin ${C.vcc} más negativo que pin ${C.vee}. Así se quema.`]);
    else if (vs < 3) warns.push(['n', `${u.k.name} (${u.k.kind}) no está alimentado: entre el pin ${C.vcc} y el pin ${C.vee} hay ${vs.toFixed(2)} V.`])
  }
  const drv = new Set(['res', 'led-a', 'led-c', 'pot-e', 'pot-w', 'chip-out', 'chip-vcc', 'chip-vee', 'term']);
  const driven = n => pins.some(q => q.net === n && drv.has(q.kind)), pinOf = (k, p) => pins.find(q => q.k === k && q.pin === p);
  // una unidad sin usar (entradas al aire y salida sin nada) es normal: se deja sin conectar, como en el esquema
  const idle = new Set(); for (const u of U) {
    const [a, b, o] = CHIPS[u.k.kind].units[u.un].map(p => pinOf(u.k, p));
    if (!driven(a.net) && !driven(b.net) && !pins.some(q => q.net === o.net && q !== o && q.kind !== 'wire')) { idle.add(a); idle.add(b); warns.push(['w', `${u.k.name} (${u.k.kind}): la unidad ${'ABCD'[u.un]} (pines ${CHIPS[u.k.kind].units[u.un].slice().sort((x, y) => x - y).join(', ')}) no se usa y queda sin conectar. No afecta al resto.`]) }
  }
  for (const p of pins) if (p.kind === 'chip-in' && !idle.has(p) && !driven(p.net)) warns.push(['n', `${p.label}: flotante, no le llega nada. Su comparador hace lo que quiera.`]);
  const outs = pins.filter(p => p.kind === 'chip-out');
  for (let i = 0; i < outs.length; i++)for (let j = i + 1; j < outs.length; j++)if (outs[i].net === outs[j].net) warns.push(['n', `${outs[i].label} y ${outs[j].label} están unidas. Dos salidas nunca se unen.`]);
  return { pins, volt, ref, refT, ledI, S, U, warns, nets, nd, R, D, C, idx }
}
