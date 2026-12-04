// El montaje como datos: formato 2 (con placas), migración de los guardados viejos, validación
// tolerante (sanitize) y operaciones sobre la mesa que no dependen de la pantalla.
import { CHIPS, BOARD_TYPES, placeable } from './catalog.js';
import { P, TERMS, isTerm, RAILS4, legsOf, validHole, chipRows, boardMap, boardHoles, localPos, toWorld, boardSize, BENCH, benchOf, pos } from './geometry.js';
import { genOf } from './format.js';
import { simulate } from './dc.js';
import { VDIVS, TDIVS } from './tran.js';

export const FORMAT = 2;
// la placa de todos los montajes viejos: Protoboard 830 sin girar, donde siempre estuvo
export const B1 = () => ({ id: 'B1', type: 'bb830', x: 150, y: 20, rot: 0 });
export const blank = () => ({ v: FORMAT, boards: [B1()], bench: { x: 8, y: 20 }, comps: [], v1: 12, v2: 12, lim1: 100, lim2: 100, split: false, gen: genOf(), seq: 1 });

// formato 1 (sin placas, huecos "a12") → formato 2: todo va a la placa B1 con los mismos nodos
export function migrate(o) {
  if (!o || typeof o !== 'object') return { boards: [B1()], comps: [] };
  if (Array.isArray(o.boards)) return o;
  const pre = h => { h = String(h); return isTerm(h) || h.includes(':') ? h : 'B1:' + h };
  return { ...o, boards: [B1()], comps: (Array.isArray(o.comps) ? o.comps : []).map(k => !k || typeof k !== 'object' ? k : k.type === 'chip' ? { ...k, b: 'B1' } : Array.isArray(k.legs) ? { ...k, legs: k.legs.map(pre) } : k) }
}

export function autoName(c, list) { const pre = { res: 'R', led: 'D', cap: 'C', pot: 'RV', chip: 'U', wire: 'W' }[c.type]; let i = 1; while (list.some(k => k.name === pre + i)) i++; return pre + i }

// validación estricta del montaje importado: tipos, largos, huecos por expresión regular, colores, números
// finitos y nada de claves desconocidas. Una pieza o placa que no cumple se descarta y queda en el reporte;
// el resto del montaje carga igual (tolerante).
export const LIMITS = { comps: 2000, boards: 20, name: 12, coord: 1e5, json: 2e6, notes: 4000, tabs: 40, tabName: 40 };
const TOP_KEYS = new Set(['v', 'boards', 'bench', 'comps', 'v1', 'v2', 'lim1', 'lim2', 'split', 'gen', 'seq', 'notes']);
// texto libre (notas, nombres de pestaña): sin caracteres de control salvo saltos de línea y tabulaciones
export const cleanText = (s, max) => typeof s === 'string' ? s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').slice(0, max) : '';
const COMP_KEYS = new Set(['type', 'id', 'name', 'legs', 'r', 'pos', 'cv', 'color', 'kind', 'b', 'c', 'flip', 'top', 'bot', 'pts', 'shape', 'z']);
const BOARD_KEYS = new Set(['id', 'type', 'x', 'y', 'rot']);
const TYPES = new Set(['wire', 'res', 'led', 'cap', 'pot', 'chip']);
export const HOLE_RE = /^(?:CH1[+-]|CH2[+-]|5V[+-]|GEN[+-]|B\d{1,3}:(?:[a-z]\d{1,3}|(?:tp|tn|bn|bp)\d{1,3})|[a-z]\d{1,3}|(?:tp|tn|bn|bp)\d{1,3})$/;
export const NAME_RE = /^[\p{L}\p{N} _.+\-()#/]{1,12}$/u;
export const COLOR_RE = /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i;
const fin = (x, lo, hi) => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi;
const isBool = x => x === undefined || typeof x === 'boolean' || x === 0 || x === 1;
function compProblem(k) {
  if (!k || typeof k !== 'object' || Array.isArray(k)) return 'no es un objeto';
  const extra = Object.keys(k).filter(x => !COMP_KEYS.has(x)); if (extra.length) return `clave desconocida "${String(extra[0]).slice(0, 20)}"`;
  if (!TYPES.has(k.type)) return 'tipo de pieza desconocido';
  if (k.name !== undefined && (typeof k.name !== 'string' || k.name.length > 40)) return 'nombre inválido';
  if (k.type === 'chip') {
    if (typeof k.kind !== 'string' || !CHIPS[k.kind]) return 'chip desconocido';
    if (!Number.isInteger(+k.c) || typeof k.c === 'boolean' || +k.c < 1 || +k.c > 200) return 'columna del chip inválida';
    if (!isBool(k.flip)) return 'muesca inválida';
    if (k.b !== undefined && (typeof k.b !== 'string' || !/^B\d{1,3}$/.test(k.b))) return 'placa del chip inválida';
    if (k.top !== undefined && (typeof k.top !== 'string' || !/^[a-z]$/.test(k.top))) return 'fila del chip inválida';
    if (k.bot !== undefined && (typeof k.bot !== 'string' || !/^[a-z]$/.test(k.bot))) return 'fila del chip inválida';
  } else {
    if (!Array.isArray(k.legs) || k.legs.length < 2 || k.legs.length > 3) return 'patas inválidas';
    if (!k.legs.every(h => typeof h === 'string' && h.length <= 12 && HOLE_RE.test(h))) return 'hueco inválido';
  }
  if ((k.type === 'res' || k.type === 'pot') && !fin(+k.r, 1e-3, 1e9)) return 'valor de resistencia inválido';
  if (k.r !== undefined && typeof k.r !== 'number' && typeof k.r !== 'string') return 'valor inválido';
  if (k.pos !== undefined && !fin(+k.pos, -1, 2)) return 'giro inválido';
  if (k.cv !== undefined && !fin(+k.cv, 0, 1)) return 'capacidad inválida';
  if (k.color !== undefined && (typeof k.color !== 'string' || !COLOR_RE.test(k.color))) return 'color inválido';
  if (k.shape !== undefined && k.shape !== 'recta' && k.shape !== 'curva') return 'forma inválida';
  if (k.z !== undefined && !(Number.isInteger(k.z) && Math.abs(k.z) < 1e4)) return 'orden inválido';
  if (k.pts !== undefined && !(Array.isArray(k.pts) && k.pts.length <= 24 && k.pts.every(p => Array.isArray(p) && p.length === 2 && p.every(v => fin(v, -50, 50))))) return 'puntos del cable inválidos';
  return null
}
function boardProblem(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return 'no es un objeto';
  const extra = Object.keys(b).filter(x => !BOARD_KEYS.has(x)); if (extra.length) return `clave desconocida "${String(extra[0]).slice(0, 20)}"`;
  if (typeof b.id !== 'string' || !/^B\d{1,3}$/.test(b.id)) return 'id de placa inválido';
  if (!placeable(b.type)) return 'tipo de placa desconocido o en revisión';
  if (!fin(b.x, -LIMITS.coord, LIMITS.coord) || !fin(b.y, -LIMITS.coord, LIMITS.coord)) return 'posición inválida';
  if (b.rot !== undefined && ![0, 90, 180, 270].includes(b.rot)) return 'giro inválido';
  return null
}
const inRange = (x, lo, hi, d) => Number.isFinite(x) && x >= lo && x <= hi ? x : d;
export function sanitizeReport(o0) {
  const rejected = [], o = migrate(o0);
  if (o0 && typeof o0 === 'object' && !Array.isArray(o0)) for (const x of Object.keys(o0)) if (!TOP_KEYS.has(x)) rejected.push(`clave desconocida "${String(x).slice(0, 20)}" (se ignora)`);
  if (o.notes !== undefined && typeof o.notes !== 'string') rejected.push('notas: no es texto (se ignoran)');
  else if (typeof o.notes === 'string' && o.notes.length > LIMITS.notes) rejected.push(`notas: más de ${LIMITS.notes} caracteres (se recortan)`);
  const bx = o.bench && typeof o.bench === 'object' ? o.bench : {};
  const out = { v: FORMAT, boards: [], bench: { x: Math.round(inRange(+bx.x, -LIMITS.coord, LIMITS.coord, 8)), y: Math.round(inRange(+bx.y, -LIMITS.coord, LIMITS.coord, 20)) }, comps: [], v1: inRange(+o.v1 || 12, 0, 30, 12), v2: inRange(+o.v2 || 12, 0, 30, 12), lim1: inRange(+o.lim1 || 100, 0, 3000, 100), lim2: inRange(+o.lim2 || 100, 0, 3000, 100), split: !!o.split, gen: genOf(o.gen && typeof o.gen === 'object' ? o.gen : {}), seq: 1 };
  (Array.isArray(o.boards) ? o.boards : []).slice(0, LIMITS.boards).forEach((b, i) => {
    const why = boardProblem(b) || (out.boards.some(x => x.id === b.id) ? 'id de placa repetido' : null);
    if (why) { rejected.push(`placa ${i + 1}: ${why}`); return }
    out.boards.push({ id: b.id, type: b.type, x: Math.round(b.x), y: Math.round(b.y), rot: b.rot || 0 })
  });
  if (!out.boards.length) out.boards.push(B1());
  const notes = cleanText(o.notes, LIMITS.notes); if (notes) out.notes = notes;
  const first = out.boards[0].id, bm = boardMap(out);
  const list = Array.isArray(o.comps) ? o.comps : [];
  if (list.length > LIMITS.comps) rejected.push(`${list.length - LIMITS.comps} piezas de más (máximo ${LIMITS.comps})`);
  list.slice(0, LIMITS.comps).forEach((k, i) => {
    const why = compProblem(k); if (why) { rejected.push(`pieza ${i + 1}: ${why}`); return }
    const nm = String(k.name || '').trim().slice(0, LIMITS.name);
    const c = { type: k.type, id: out.seq++, name: NAME_RE.test(nm) ? nm : '' };
    if (k.type === 'chip') {
      c.kind = k.kind; c.b = bm.has(k.b) ? k.b : first; c.c = +k.c; c.flip = !!k.flip;
      [c.top, c.bot] = chipRows(BOARD_TYPES[bm.get(c.b).type], k.top)
    } else c.legs = k.legs.map(h => isTerm(h) || h.includes(':') ? h : first + ':' + h); // tolerante: "b35" va a la primera placa
    if (k.type === 'res' || k.type === 'pot') c.r = +k.r;
    if (k.type === 'pot') c.pos = Math.min(1, Math.max(0, +k.pos || 0));
    if (k.type === 'cap') c.cv = +k.cv >= 1e-12 && +k.cv <= 1e-2 ? +k.cv : 1e-7;
    if (k.type === 'wire') {
      c.color = k.color && COLOR_RE.test(k.color) ? k.color : '#13894f';
      if (k.shape) c.shape = k.shape;
      if (k.pts?.length) c.pts = k.pts.map(p => [+p[0].toFixed(4), +p[1].toFixed(4)]);
    }
    if (k.z) c.z = k.z;
    const L = legsOf(c); const need = { wire: 2, res: 2, led: 2, cap: 2, pot: 3, chip: CHIPS[c.kind]?.n };
    if (L.length !== need[c.type]) { rejected.push(`pieza ${i + 1}: número de patas`); out.seq--; return }
    if (!L.every(h => validHole(h, out))) { rejected.push(`pieza ${i + 1} (${c.name || c.type}): un hueco no existe en la mesa`); out.seq--; return }
    if (!c.name) c.name = autoName(c, out.comps); out.comps.push(c)
  });
  return { st: out, rejected }
}
export const sanitize = o => sanitizeReport(o).st;

/* ---------- osciloscopio de cada pestaña ---------- */
export const defSc = () => ({ p1: null, p2: null, vd: [.5, .5], pos: [0, 0], ac: [false, false], td: 1e-3, src: 0, lvl: 0, edge: 1 });
export function sanScope(o, st) {
  const d = defSc(); if (!o || typeof o !== 'object') return d;
  const hole = x => { if (typeof x !== 'string') return null; const h = isTerm(x) || x.includes(':') ? x : 'B1:' + x; return validHole(h, st) ? h : null }, arr = (a, f) => [0, 1].map(i => f(Array.isArray(a) ? a[i] : undefined, i));
  return {
    p1: hole(o.p1), p2: hole(o.p2), vd: arr(o.vd, (x, i) => VDIVS.includes(+x) ? +x : d.vd[i]), pos: arr(o.pos, x => Number.isFinite(+x) ? Math.max(-4, Math.min(4, +x)) : 0), ac: arr(o.ac, x => !!x),
    td: TDIVS.includes(+o.td) ? +o.td : d.td, src: o.src === 1 ? 1 : 0, lvl: Number.isFinite(+o.lvl) ? Math.max(-30, Math.min(30, +o.lvl)) : 0, edge: o.edge === -1 ? -1 : 1
  }
}

/* ---------- operaciones de la mesa ---------- */
export function occupied(st) { const m = new Map(); for (const k of st.comps) for (const h of legsOf(k)) if (!TERMS.includes(h)) m.set(h, k); return m }
export const nextBoardId = st => 'B' + (Math.max(0, ...st.boards.map(b => +b.id.slice(1))) + 1);
// rectángulo que cubre todo lo que hay en la mesa (placas y fuente)
export function worldBBox(st) {
  const bn = benchOf(st); let x1 = bn.x, y1 = bn.y, x2 = bn.x + BENCH.w, y2 = bn.y + BENCH.h;
  for (const b of st.boards) { const [w, h] = boardSize(b); x1 = Math.min(x1, b.x); y1 = Math.min(y1, b.y); x2 = Math.max(x2, b.x + w); y2 = Math.max(y2, b.y + h) }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 }
}
// una placa nueva, debajo de lo que ya hay (o donde se pida), alineada a la rejilla
export function addBoard(st, type, at) {
  if (!placeable(type)) return null; const id = nextBoardId(st), bb = worldBBox(st);
  const b = { id, type, x: at ? Math.round(at[0] / P) * P : bb.x + 142, y: at ? Math.round(at[1] / P) * P : Math.ceil((bb.y + bb.h + 54) / P) * P, rot: 0 };
  st.boards.push(b); return b
}
// girar 90° en sentido horario sin mover el centro
export function rotateBoard(b) {
  const [w, h] = boardSize(b), cx = b.x + w / 2, cy = b.y + h / 2; b.rot = (b.rot + 90) % 360;
  const [w2, h2] = boardSize(b); b.x = Math.round((cx - w2 / 2) / 9) * 9; b.y = Math.round((cy - h2 / 2) / 9) * 9; return b
}
// quitar una placa se lleva las piezas que tienen alguna pata en ella
export function removeBoard(st, id) {
  const on = k => legsOf(k).some(h => h.startsWith(id + ':'));
  const gone = st.comps.filter(on); st.comps = st.comps.filter(k => !on(k)); st.boards = st.boards.filter(b => b.id !== id); return gone
}
// "Unir buses": un puente por cada bus (tp con tp, tn con tn, bn con bn, bp con bp), entre los dos
// huecos libres más cercanos de las dos placas
export function railJumpers(st, ida, idb) {
  const bm = boardMap(st), A = bm.get(ida), B = bm.get(idb); if (!A || !B || ida === idb) return null;
  const da = BOARD_TYPES[A.type], db = BOARD_TYPES[B.type]; if (da.kind !== 'breadboard' || db.kind !== 'breadboard') return null;
  const occ = occupied(st), holes = (b, def, r) => boardHoles(def).filter(h => h.t === 'rail' && h.r === r).map(h => { const id = b.id + ':' + h.l; return [id, ...toWorld(b, ...localPos(def, h))] }).filter(([id]) => !occ.has(id));
  const out = [];
  for (const r of RAILS4) {
    let best = null; const ha = holes(A, da, r), hb = holes(B, db, r);
    for (const a of ha) for (const b of hb) { const d = (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2; if (!best || d < best[0]) best = [d, a[0], b[0]] }
    if (best) out.push({ type: 'wire', legs: [best[1], best[2]], color: r[1] === 'p' ? '#d62828' : '#1f5fd1' })
  }
  return out
}
// "Color automático": rojo si el cable queda en un nodo alimentado por un + de la fuente (CH1+, CH2+, 5 V +),
// negro si queda en GND; si no, el color elegido. Se decide con el cable ya puesto.
export const POS_TERMS = ['CH1+', 'CH2+', '5V+'];
export function autoWireColor(st, legs, chosen) {
  const s = simulate({ ...st, comps: [...st.comps, { type: 'wire', legs, color: chosen, id: -1, name: '·' }] }), n = s.nd(legs[0]);
  if (n === s.ref && s.refT) return '#222';
  if (POS_TERMS.some(t => s.pins.some(p => p.kind === 'term' && p.h === t && p.net === n))) return '#d62828';
  return chosen
}
export { pos };
