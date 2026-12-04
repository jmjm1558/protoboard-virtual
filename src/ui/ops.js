// Operaciones sobre las piezas que dependen de la mesa (placas, giros, huecos libres): poner un chip,
// mover, girar y duplicar. No dibujan nada; devuelven la pieza nueva o null si no cabe.
import { A } from './app.js';
import { CHIPS, BOARD_TYPES, TERMS, PERF_ROWS, P, pos, parseHole, validHole, chipLegs, legsOf, nearestHole } from '../core/index.js';

const clone = k => JSON.parse(JSON.stringify(k));
// chip con el pin 1 en el hueco h: en la protoboard va sobre la canaleta (filas e y f), en la perforada
// el pin 1 queda en la fila tocada y la otra hilera tres filas más arriba (o más abajo con la muesca a la derecha)
export function chipAt(kind, flip, h, st = A.st) {
  const p = parseHole(h, st); if (!p || p.t === 'term') return { why: 'El chip va en los huecos de una placa, no en los bornes.' };
  const n = CHIPS[kind].n / 2;
  if (p.def.kind === 'breadboard') {
    if (p.t !== 'strip') return { why: 'El chip va en las filas, no en los buses.' };
    const k = { type: 'chip', kind, b: p.b, c: flip ? p.c - (n - 1) : p.c, flip, top: 'e', bot: 'f' };
    return chipLegs(k).every(x => validHole(x, st)) ? { k } : { why: 'No cabe ahí: alguna pata quedaría fuera de la placa.' }
  }
  const ri = p.ri, top = flip ? ri : ri - 3; if (top < 0 || top + 3 >= p.def.rows) return { why: 'No cabe ahí: la otra hilera del chip quedaría fuera de la placa.' };
  const k = { type: 'chip', kind, b: p.b, c: flip ? p.c - (n - 1) : p.c, flip, top: PERF_ROWS[top], bot: PERF_ROWS[top + 3] };
  return chipLegs(k).every(x => validHole(x, st)) ? { k } : { why: 'No cabe ahí: alguna pata quedaría fuera de la placa.' }
}
// la pieza corrida (dx, dy) en la mesa; las patas caen en el hueco más cercano (los bornes no se mueven)
export function moved(k, dx, dy, st = A.st) {
  if (k.type === 'chip') {
    const L = chipLegs(k), [x, y] = pos(L[0], st), h = nearestHole(st, x + dx, y + dy); if (!h) return null;
    const r = chipAt(k.kind, k.flip, h, st); if (!r.k) return null;
    return { ...clone(k), b: r.k.b, c: r.k.c, top: r.k.top, bot: r.k.bot }
  }
  const n = clone(k);
  n.legs = k.legs.map(h => { if (TERMS.includes(h)) return h; const [x, y] = pos(h, st); return nearestHole(st, x + dx, y + dy) });
  if (n.legs.some(h => !h) || new Set(n.legs).size < n.legs.length) return null;
  return n
}
// girar 90°: el chip invierte su muesca; lo demás gira alrededor de su primera pata (el cursor en el potenciómetro)
export function rotated(k, st = A.st) {
  if (k.type === 'chip') { const n = { ...clone(k), flip: !k.flip }; return chipLegs(n).every(h => validHole(h, st)) ? n : null }
  if (k.legs.some(h => TERMS.includes(h))) return null;
  const pv = k.type === 'pot' ? 1 : 0, [px, py] = pos(k.legs[pv], st), n = clone(k);
  n.legs = k.legs.map((h, i) => { if (i === pv) return h; const [x, y] = pos(h, st); return nearestHole(st, px - (y - py), py + (x - px)) });
  delete n.pts;
  return n.legs.some(h => !h) || new Set(n.legs).size < n.legs.length ? null : n
}
function extent(list, st) {
  const P2 = list.flatMap(k => legsOf(k).filter(h => !TERMS.includes(h)).map(h => pos(h, st))); if (!P2.length) return null;
  const xs = P2.map(p => p[0]), ys = P2.map(p => p[1]); return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }
}
// copia al lado: se prueba a la derecha, a la izquierda, abajo y arriba, y todo el grupo se corre igual
export function dupGroup(list, st = A.st) {
  const e = extent(list, st); if (!e) return null; const sx = e.w + 2 * P, sy = e.h + 2 * P;
  for (const [dx, dy] of [[sx, 0], [-sx, 0], [0, sy], [0, -sy], [2 * sx, 0], [-2 * sx, 0], [sx, P], [sx, -P]]) {
    const n = list.map(k => moved(k, dx, dy, st)); if (n.every(Boolean)) return n
  }
  return null
}
export const boardDef = id => BOARD_TYPES[A.st.boards.find(b => b.id === id)?.type];
