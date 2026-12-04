// Geometría de la mesa: placas con posición y giro, huecos con id propio de cada placa
// ("B1:a12", "B1:tp5") y bornes de la fuente y del generador, que son globales ("CH1+").
import { BOARD_TYPES, CHIPS } from './catalog.js';

export const P = 18; // paso entre huecos (2.54 mm) en unidades de la mesa
export const TERMS = ['CH1+', 'CH1-', 'CH2+', 'CH2-', '5V+', '5V-', 'GEN+', 'GEN-'];
export const TERMNAME = { 'CH1+': 'fuente CH1 +', 'CH1-': 'fuente CH1 −', 'CH2+': 'fuente CH2 +', 'CH2-': 'fuente CH2 −', '5V+': 'fuente 5 V +', '5V-': 'fuente 5 V −', 'GEN+': 'generador +', 'GEN-': 'generador −' };
export const RAILNAME = { tp: 'bus + de arriba', tn: 'bus − de arriba', bn: 'bus − de abajo', bp: 'bus + de abajo' };
export const RAILS4 = ['tp', 'tn', 'bn', 'bp'];
export const BB_ROWS = 'abcdefghij';
export const PERF_ROWS = 'abcdefghijklmnopqrstuvwxyz';
export const isTerm = id => TERMS.includes(id);

// mesa de la fuente y el generador: un objeto más de la mesa, con sus bornes
export const BENCH = { w: 135, h: 345, TY: { 'CH1+': 42, 'CH1-': 70, 'CH2+': 106, 'CH2-': 134, '5V+': 170, '5V-': 198, 'GEN+': 298, 'GEN-': 326 }, tx: 114 };

export function splitId(id) { const i = id.indexOf(':'); return i < 0 ? { b: null, l: id } : { b: id.slice(0, i), l: id.slice(i + 1) } }

// índice de placas de un montaje (se recalcula solo si cambian las placas)
const BC = new WeakMap();
export function boardMap(st) {
  const arr = st.boards || [], sig = arr.map(b => b.id + '=' + b.type).join(',');
  let c = BC.get(arr); if (!c || c.sig !== sig) { c = { sig, m: new Map(arr.map(b => [b.id, b])) }; BC.set(arr, c) } return c.m
}
export const typeOf = (st, bid) => BOARD_TYPES[boardMap(st).get(bid)?.type];

export const railCol = (c, def) => c >= 2 && c < 2 + 6 * def.railGroups && (c - 2) % 6 < 5;
// hueco local de una placa: fila y columna, o bus y columna
export function parseLocal(def, l) {
  if (!def) return null;
  if (def.kind === 'breadboard') {
    let m = /^(tp|tn|bn|bp)(\d+)$/.exec(l); if (m) return { t: 'rail', r: m[1], c: +m[2] };
    m = /^([a-j])(\d+)$/.exec(l); if (m) return { t: 'strip', r: m[1], c: +m[2] }; return null
  }
  if (def.kind === 'perfboard') { const m = /^([a-z])(\d+)$/.exec(l); if (m) return { t: 'pad', r: m[1], ri: PERF_ROWS.indexOf(m[1]), c: +m[2] } }
  return null
}
export function parseHole(id, st) {
  if (isTerm(id)) return { t: 'term', id };
  const { b, l } = splitId(id); if (!b) return null; const def = typeOf(st, b), p = parseLocal(def, l);
  return p ? { ...p, b, def } : null
}
export function validHole(id, st) {
  const p = parseHole(id, st); if (!p) return false; if (p.t === 'term') return true;
  if (p.t === 'rail') return railCol(p.c, p.def);
  if (p.t === 'strip') return p.c >= 1 && p.c <= p.def.cols;
  return p.ri >= 0 && p.ri < p.def.rows && p.c >= 1 && p.c <= p.def.cols
}
// nodo eléctrico de un hueco: la fila de 5, el bus (o su mitad), o el pad solo en la perforada
export function nodeOf(id, st) {
  if (isTerm(id)) return id; const p = parseHole(id, st); if (!p) return id;
  if (p.t === 'rail') return `${p.b}:${p.r}${st.split && p.def.splitRails ? (p.c > Math.floor((p.def.cols - 1) / 2) ? 'R' : 'L') : ''}`;
  if (p.t === 'strip') return `${p.b}:S${p.c}${'abcde'.includes(p.r) ? 'u' : 'd'}`;
  return `${p.b}:${p.r}${p.c}`
}
export function nodeName(n, st) {
  if (TERMNAME[n]) return TERMNAME[n];
  const { b, l } = splitId(n), pre = st && (st.boards || []).length > 1 && b ? b + ' · ' : '';
  let m = /^S(\d+)([ud])$/.exec(l); if (m) return pre + `fila ${m[1]} (${m[2] === 'u' ? 'a–e' : 'f–j'})`;
  if (RAILNAME[l.slice(0, 2)] && /^(tp|tn|bn|bp)[LR]?$/.test(l)) { let s = RAILNAME[l.slice(0, 2)]; if (l.length > 2) s += l[2] === 'L' ? ' (mitad izq.)' : ' (mitad der.)'; return pre + s }
  m = /^([a-z])(\d+)$/.exec(l); if (m) return pre + `hueco ${l} de la perforada`;
  return n
}
// el hueco como lo lee una persona: sin el prefijo de placa si en la mesa hay una sola
export function holeLabel(id, st) { if (isTerm(id)) return id; const { b, l } = splitId(id); return (st.boards || []).length > 1 ? `${b}:${l}` : l }

// filas donde quedan las dos hileras de pines de un chip: en la protoboard e (arriba) y f (abajo),
// sobre la canaleta; en la perforada, la fila elegida y tres más abajo (DIP de 300 mil)
export function chipRows(def, top) {
  if (def?.kind === 'breadboard') return ['e', 'f'];
  const i = PERF_ROWS.indexOf(top || 'h'); return [PERF_ROWS[i], PERF_ROWS[i + 3]]
}
export function chipLegs(k) {
  const n = CHIPS[k.kind].n, h = n / 2, c = k.c, top = k.top || 'e', bot = k.bot || 'f', L = [], pre = k.b ? k.b + ':' : '';
  for (let i = 1; i <= n; i++) L.push(pre + (!k.flip ? (i <= h ? bot + (c + i - 1) : top + (c + n - i)) : (i <= h ? top + (c + h - i) : bot + (c + i - h - 1))));
  return L
}
export const legsOf = k => k.type === 'chip' ? chipLegs(k) : k.legs;

/* ---------- posiciones en la mesa ---------- */
export function localSize(def) {
  if (def.kind === 'breadboard') return [18 * def.cols + 18, 345];
  if (def.kind === 'perfboard') return [48 + (def.cols - 1) * P, 48 + (def.rows - 1) * P];
  return [230, 120]
}
export const BB_RY = { tp: 20, tn: 38, bn: 302, bp: 320 };
export const bbSY = r => 'abcde'.includes(r) ? 80 + 'abcde'.indexOf(r) * P : 188 + 'fghij'.indexOf(r) * P;
export function localPos(def, p) {
  if (def.kind === 'breadboard') { const x = 20 + (p.c - 1) * P; return [x, p.t === 'rail' ? BB_RY[p.r] : bbSY(p.r)] }
  return [24 + (p.c - 1) * P, 24 + p.ri * P]
}
// tamaño de la placa ya girada
export function boardSize(b) { const [w, h] = localSize(BOARD_TYPES[b.type]); return b.rot % 180 ? [h, w] : [w, h] }
// de coordenadas de la placa a coordenadas de la mesa (giro en sentido horario)
export function toWorld(b, lx, ly) {
  const [w, h] = localSize(BOARD_TYPES[b.type]);
  switch (b.rot) { case 90: return [b.x + h - ly, b.y + lx]; case 180: return [b.x + w - lx, b.y + h - ly]; case 270: return [b.x + ly, b.y + w - lx]; default: return [b.x + lx, b.y + ly] }
}
export function boardTransform(b) {
  const [w, h] = localSize(BOARD_TYPES[b.type]);
  return { 0: `translate(${b.x} ${b.y})`, 90: `translate(${b.x + h} ${b.y}) rotate(90)`, 180: `translate(${b.x + w} ${b.y + h}) rotate(180)`, 270: `translate(${b.x} ${b.y + w}) rotate(270)` }[b.rot || 0]
}
export const benchOf = st => st.bench || { x: 8, y: 20 };
// BENCH.TY se mide desde el borde de arriba de la mesa de instrumentos
export function termPos(st, t) { const b = benchOf(st); return [b.x + BENCH.tx, b.y + BENCH.TY[t]] }
export function pos(id, st) {
  if (isTerm(id)) return termPos(st, id);
  const p = parseHole(id, st); if (!p) return [0, 0]; const b = boardMap(st).get(p.b);
  const [lx, ly] = localPos(p.def, p); return toWorld(b, lx, ly)
}
// todos los huecos de una placa, con su id local
export function boardHoles(def) {
  const L = [];
  if (def.kind === 'breadboard') for (let c = 1; c <= def.cols; c++) { for (const r of BB_ROWS) L.push({ l: r + c, t: 'strip', r, c }); if (railCol(c, def)) for (const r of RAILS4) L.push({ l: r + c, t: 'rail', r, c }) }
  if (def.kind === 'perfboard') for (let ri = 0; ri < def.rows; ri++) for (let c = 1; c <= def.cols; c++) L.push({ l: PERF_ROWS[ri] + c, t: 'pad', r: PERF_ROWS[ri], ri, c });
  return L
}
// todos los huecos de la mesa en coordenadas de la mesa: [id, x, y]
const HC = new WeakMap();
export function allHoles(st) {
  const arr = st.boards || [], sig = arr.map(b => `${b.id}=${b.type}@${b.x},${b.y},${b.rot}`).join(';');
  let c = HC.get(arr); if (c && c.sig === sig) return c.L;
  const L = [];
  for (const b of arr) { const def = BOARD_TYPES[b.type]; if (!def) continue; for (const h of boardHoles(def)) { const [lx, ly] = localPos(def, h); L.push([b.id + ':' + h.l, ...toWorld(b, lx, ly)]) } }
  HC.set(arr, { sig, L }); return L
}
export function nearestHole(st, x, y, maxD = P * .8, withTerms = false) {
  let best = null, bd = maxD * maxD;
  for (const [h, hx, hy] of allHoles(st)) { const d = (hx - x) ** 2 + (hy - y) ** 2; if (d <= bd) { bd = d; best = h } }
  if (withTerms) for (const t of TERMS) { const [tx, ty] = termPos(st, t), d = (tx - x) ** 2 + (ty - y) ** 2; if (d <= bd) { bd = d; best = t } }
  return best
}
// rectángulo que ocupa una placa en la mesa
export function boardRect(b) { const [w, h] = boardSize(b); return { x: b.x, y: b.y, w, h } }
