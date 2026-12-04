// Qué está unido con qué: union-find de nodos (filas, buses, pads y bornes) unidos por cables,
// y las patas de cada pieza con su nodo.
import { CHIPS } from './catalog.js';
import { legsOf, nodeOf } from './geometry.js';
import { fmtR, capCode, capOf } from './format.js';

export function pinsOf(k) {
  const L = legsOf(k), n = k.name;
  if (k.type === 'res') return L.map((h, i) => ({ h, kind: 'res', label: `${n} (${fmtR(k.r)}) pata ${i + 1}` }));
  if (k.type === 'cap') return L.map((h, i) => ({ h, kind: 'cap', label: `${n} (${capCode(capOf(k))}) pata ${i + 1}` }));
  if (k.type === 'led') return [{ h: L[0], kind: 'led-a', label: `${n} pata larga (+)` }, { h: L[1], kind: 'led-c', label: `${n} pata corta (−)` }];
  if (k.type === 'pot') return [{ h: L[0], kind: 'pot-e', label: `${n} extremo 1` }, { h: L[1], kind: 'pot-w', label: `${n} cursor (pata del medio)` }, { h: L[2], kind: 'pot-e', label: `${n} extremo 3` }];
  if (k.type === 'chip') { const C = CHIPS[k.kind]; return L.map((h, i) => { const p = i + 1; let kind = 'chip-in'; if (p === C.vcc) kind = 'chip-vcc'; else if (p === C.vee) kind = 'chip-vee'; else if (C.units.some(u => u[2] === p)) kind = 'chip-out'; return { h, kind, pin: p, label: `${n} pin ${p} (${C.fn[p]})` } }) }
  if (k.type === 'wire') return L.map(h => ({ h, kind: 'wire', label: `cable ${n}` }));
  return []
}

// nd(hueco) → representante de su nodo. Solo los cables unen nodos distintos.
export function makeNets(st) {
  const par = {};
  const f = x => { if (par[x] === undefined) par[x] = x; while (par[x] !== x) { par[x] = par[par[x]]; x = par[x] } return x };
  const nd = h => f(nodeOf(h, st));
  for (const k of st.comps) if (k.type === 'wire') { const a = nd(k.legs[0]), b = nd(k.legs[1]); if (a !== b) par[a] = b }
  return nd
}
