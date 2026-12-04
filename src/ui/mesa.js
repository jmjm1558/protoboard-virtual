// La mesa: un lienzo infinito (mover y zoom) con las placas, la mesa de la fuente y el generador, las piezas,
// las puntas y las sondas. Aquí viven las herramientas que se usan tocando la mesa: seleccionar, cable de dos
// clics, lápiz, mover mesa, girar placa, unir buses, sondas y poner piezas.
import { A, $, $$, render, redrawWorld, setDrawWorld, push, setStatus, prompt, setSel, clearSel, selList, toggleSel, emit, toast } from './app.js';
import {
  P, TERMS, BENCH, BOARD_TYPES, CHIPS, BB_ROWS, RAILS4, BB_RY, bbSY, PERF_ROWS, esc, genOf, SHAPES, fmtHz, capCode, capOf, bands, WCOL,
  pos, legsOf, chipLegs, boardHoles, localPos, localSize, boardTransform, boardRect, railCol, nodeOf, nodeName, holeLabel, nearestHole, benchOf, termPos,
  occupied, worldBBox, addBoard, rotateBoard, removeBoard, railJumpers, placeable, autoName, autoWireColor, parseR, parseC,
  fromRel, toRel, strokeToPts, insertIndex, orthoSnap, polyPath, smoothPath, fV,
} from '../core/index.js';
import { chipAt, moved } from './ops.js';
import { netInfo } from './info.js';

const svg = $('#board'), world = $('#world'), over = $('#overlay'), NS = 'http://www.w3.org/2000/svg';
const wpt = e => { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(world.getScreenCTM().inverse()) };
const f1 = v => +v.toFixed(1);

/* ---------- vista: mover y zoom ---------- */
export function applyView() {
  const v = A.view, t = `translate(${f1(v.x)} ${f1(v.y)}) scale(${+v.z.toFixed(4)})`; world.setAttribute('transform', t); over.setAttribute('transform', t);
  svg.style.backgroundSize = `${18 * v.z}px ${18 * v.z}px`; svg.style.backgroundPosition = `${v.x}px ${v.y}px`;
  $('#zl').textContent = Math.round(v.z * 100) + ' %'; rescaleHandles(); drawMini(); emit('view')
}
export function zoomAt(f, cx, cy) {
  const v = A.view, r = svg.getBoundingClientRect(), z = Math.min(4, Math.max(.12, v.z * f)); if (cx === undefined) { cx = r.left + r.width / 2; cy = r.top + r.height / 2 }
  const sx = cx - r.left, sy = cy - r.top; v.x = sx - (sx - v.x) * z / v.z; v.y = sy - (sy - v.y) * z / v.z; v.z = z; A.fit = false; applyView()
}
// parte de la mesa que no tapan los paneles flotantes
function freeRect() {
  const r = svg.getBoundingClientRect(); let l = 0, t = 0, R = r.width, B = r.height;
  const vis = e => e && !e.hidden && e.offsetWidth > 0 && getComputedStyle(e).position !== 'fixed' && !e.closest('.focus-on');
  const lib = $('#lib'), inst = $('#inst'), tb = $('#tb'), stw = $('#stwrap');
  if (vis(lib) && !lib.classList.contains('sheet')) l = lib.getBoundingClientRect().right - r.left + 10;
  if (vis(inst) && !inst.classList.contains('sheet')) R = Math.min(R, inst.getBoundingClientRect().left - r.left - 10);
  if (vis(tb)) B = tb.getBoundingClientRect().top - r.top - 10;
  if (vis(stw)) t = Math.max(t, stw.getBoundingClientRect().bottom - r.top + 6);
  if (R - l < 200) { l = 0; R = r.width } if (B - t < 160) { t = 0; B = r.height }
  return { l, t, w: R - l, h: B - t }
}
function contentBox() { const b = worldBBox(A.st); return { x: b.x - 24, y: b.y - 44, w: b.w + 48, h: b.h + 68 } }
export function fitView() {
  const f = freeRect(), b = contentBox(), z = Math.max(.12, Math.min(1.4, f.w / b.w, f.h / b.h)), v = A.view;
  v.z = z; v.x = f.l + (f.w - b.w * z) / 2 - b.x * z; v.y = f.t + (f.h - b.h * z) / 2 - b.y * z; A.fit = true; applyView()
}
// que un rectángulo de la mesa quede a la vista (sin cambiar el zoom si ya cabe)
function reveal(x, y, w, h) {
  if (A.fit) return fitView(); const f = freeRect(), v = A.view;
  const sx = x * v.z + v.x, sy = y * v.z + v.y, sw = w * v.z, sh = h * v.z;
  if (sx >= f.l && sy >= f.t && sx + sw <= f.l + f.w && sy + sh <= f.t + f.h) return;
  if (sw > f.w || sh > f.h) return fitView();
  v.x += f.l + (f.w - sw) / 2 - sx; v.y += f.t + (f.h - sh) / 2 - sy; applyView()
}

/* ---------- dibujo ---------- */
function benchSvg(st) {
  const b = benchOf(st), g = genOf(st.gen), x = b.x, y = b.y;
  let s = `<g class="bench"><rect class="benchbg" x="${x}" y="${y}" width="${BENCH.w}" height="216" rx="10" fill="#2f3237"/><text x="${x + 12}" y="${y + 20}" fill="#fff" font-size="13" font-weight="600" pointer-events="none">FUENTE</text>`
    + `<rect class="benchbg" x="${x}" y="${y + 224}" width="${BENCH.w}" height="121" rx="10" fill="#2f3237"/><text x="${x + 12}" y="${y + 243}" fill="#fff" font-size="13" font-weight="600" pointer-events="none">GENERADOR</text>`
    + `<text x="${x + 12}" y="${y + 260}" fill="#c3c8d4" font-size="10" pointer-events="none">${esc(SHAPES[g.shape])}, ${g.vpp} Vpp</text><text x="${x + 12}" y="${y + 274}" fill="#c3c8d4" font-size="10" pointer-events="none">${esc(fmtHz(g.f))}, offset ${g.off} V</text>`;
  const tl = { 'CH1+': ['CH1 +', '#d62828', `${st.v1} V`], 'CH1-': ['CH1 −', '#222', ''], 'CH2+': ['CH2 +', '#d62828', `${st.v2} V`], 'CH2-': ['CH2 −', '#222', ''], '5V+': ['5 V +', '#d62828', 'fija'], '5V-': ['5 V −', '#222', ''], 'GEN+': ['GEN +', '#d62828', ''], 'GEN-': ['GEN −', '#222', ''] };
  for (const t of TERMS) { const [tx, ty] = termPos(st, t), [l, c, v] = tl[t]; s += `<g class="term${A.pend.includes(t) ? ' pend' : ''}" data-h="${t}"><text x="${x + 12}" y="${ty + 4}" fill="#fff" font-size="12">${l}</text><text x="${x + 62}" y="${ty + 4}" fill="#c3c8d4" font-size="10">${v}</text><circle cx="${tx}" cy="${ty}" r="9" fill="${c}" stroke="#ccc" stroke-width="2"/></g>` }
  return s + '</g>'
}
function boardSvg(b, occ, sim) {
  const def = BOARD_TYPES[b.type], [w, h] = localSize(def), pre = b.id + ':', pend = new Set(A.pend);
  let s = `<g class="brd" data-board="${b.id}" transform="${boardTransform(b)}">`;
  const hole = (hp, x, y, pad) => { const id = pre + hp.l, cl = `hole${pad ? ' pad' : ''}${occ.has(id) ? ' occ' : ''}${pend.has(id) ? ' pend' : ''}`, n = esc(sim.nd(id)); return pad ? `<circle class="${cl}" data-h="${id}" data-n="${n}" cx="${x}" cy="${y}" r="5.2"/>` : `<rect class="${cl}" data-h="${id}" data-n="${n}" x="${x - 4.5}" y="${y - 4.5}" width="9" height="9" rx="1.5"/>` };
  if (def.kind === 'breadboard') {
    s += `<rect class="bbody" width="${w}" height="${h}" rx="8" fill="#fbfbf9" stroke="#d6d4cc"/><rect x="0" y="165" width="${w}" height="10" fill="#ecebe6"/>`;
    for (const [r, c, y] of [['tp', '#d62828', 9], ['tn', '#1f5fd1', 49], ['bn', '#1f5fd1', 291], ['bp', '#d62828', 331]]) {
      s += `<line x1="14" x2="${w - 10}" y1="${y}" y2="${y}" stroke="${c}" stroke-width="2"/><text x="7" y="${BB_RY[r] + 4}" font-size="12" font-weight="700" fill="${c}" text-anchor="middle">${r[1] === 'p' ? '+' : '−'}</text>`;
      if (A.st.split && def.splitRails) { const x = 20 + (Math.floor((def.cols - 1) / 2) - .5) * P; s += `<line x1="${x}" x2="${x}" y1="${BB_RY[r] - 7}" y2="${BB_RY[r] + 7}" stroke="#999" stroke-dasharray="2 2"/>` }
    }
    for (let c = 1; c <= def.cols; c++) if (c === 1 || c % 5 === 0) { const x = 20 + (c - 1) * P; s += `<text class="bnum" x="${x}" y="66" text-anchor="middle">${c}</text><text class="bnum" x="${x}" y="281" text-anchor="middle">${c}</text>` }
    for (const r of BB_ROWS) s += `<text class="bnum" x="7" y="${bbSY(r) + 3}" text-anchor="middle">${r}</text>`;
    for (const hp of boardHoles(def)) { const [x, y] = localPos(def, hp); s += hole(hp, x, y, false) }
  } else {
    s += `<rect class="bbody" width="${w}" height="${h}" rx="6" fill="#2f7a4f" stroke="#245f3d"/>`;
    for (let c = 1; c <= def.cols; c++) if (c === 1 || c % 5 === 0) s += `<text class="bnum perf" x="${24 + (c - 1) * P}" y="12" text-anchor="middle">${c}</text>`;
    for (let r = 0; r < def.rows; r++) s += `<text class="bnum perf" x="9" y="${24 + r * P + 3}" text-anchor="middle">${PERF_ROWS[r]}</text>`;
    for (const hp of boardHoles(def)) { const [x, y] = localPos(def, hp); s += hole(hp, x, y, true) }
  }
  return s + '</g>'
}
const lead = (a, b) => `<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}" stroke="#2a2c30" stroke-width="4.2" stroke-linecap="round"/><line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}" stroke="#d4d8de" stroke-width="2.2" stroke-linecap="round"/>`;
// puntos de control del cable en la mesa: punta, puntos intermedios (relativos a las puntas) y punta
export function wirePts(k, st = A.st) { const a = pos(k.legs[0], st), b = pos(k.legs[1], st); return [a, ...(k.pts || []).map(p => fromRel(a, b, p)), b] }
export function wireShown(k, st = A.st) { const Q = wirePts(k, st); return k.shape === 'recta' && Q.length > 2 ? orthoSnap(Q) : Q }
// punto medio del cable tal como se dibuja: en un cable curvo sin puntos es el punto medio del arco
function curveMid(a, b) { const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, bow = Math.min(40, Math.max(8, len / 5)), nx = (a[1] - b[1]) / len, ny = (b[0] - a[0]) / len, sg = ny > 0 ? -1 : 1, c = [(a[0] + b[0]) / 2 + sg * nx * bow, (a[1] + b[1]) / 2 + sg * ny * bow]; return [.25 * a[0] + .5 * c[0] + .25 * b[0], .25 * a[1] + .5 * c[1] + .25 * b[1]] }
// "Sobre los huecos": los puntos de forma caen en el centro del hueco más cercano, como un cable que se apoya en la placa
export function snapPt(x, y) { if (A.wire.snap !== 'huecos') return [x, y]; const h = nearestHole(A.st, x, y, P * 1.5); return h ? pos(h, A.st) : [x, y] }
function snapRel(k, rel) { if (A.wire.snap !== 'huecos') return rel; const a = pos(k.legs[0], A.st), b = pos(k.legs[1], A.st), q = snapPt(...fromRel(a, b, rel)); return toRel(a, b, q).map(v => +Math.max(-50, Math.min(50, v)).toFixed(4)) }
// pone todos los puntos de un cable sobre los huecos y quita los repetidos
export function snapWire(k) { if (!k.pts || !k.pts.length) return; const out = []; for (const r of k.pts.map(r => snapRel(k, r))) { const l = out.at(-1); if (!l || Math.abs(l[0] - r[0]) > 1e-4 || Math.abs(l[1] - r[1]) > 1e-4) out.push(r) } k.pts = out }
// nombres de las piezas y etiquetas de las placas: se esconden todos juntos
export function setNames(v) { A.names = !!v; $('#board').classList.toggle('names-off', !A.names); redrawWorld(); emit('names') }
function wirePath(k) {
  const Q = wireShown(k);
  if (k.shape === 'recta') return polyPath(Q);
  if (Q.length > 2) return smoothPath(Q);
  const [a, b] = Q, len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, bow = Math.min(40, Math.max(8, len / 5)), nx = (a[1] - b[1]) / len, ny = (b[0] - a[0]) / len, sg = ny > 0 ? -1 : 1;
  return `M${f1(a[0])} ${f1(a[1])} Q${f1((a[0] + b[0]) / 2 + sg * nx * bow)} ${f1((a[1] + b[1]) / 2 + sg * ny * bow)} ${f1(b[0])} ${f1(b[1])}`
}
function chipSvg(k, cls) {
  const st = A.st, L = chipLegs(k).map(h => pos(h, st)), n = L.length, hh = n / 2, p1 = L[0], ph = L[hh - 1], pn = L[n - 1];
  const len = Math.hypot(ph[0] - p1[0], ph[1] - p1[1]) || 1, u = [(ph[0] - p1[0]) / len, (ph[1] - p1[1]) / len], wv = Math.hypot(pn[0] - p1[0], pn[1] - p1[1]) || 1, v = [(pn[0] - p1[0]) / wv, (pn[1] - p1[1]) / wv];
  const at = (a, b) => [p1[0] + a * u[0] + b * v[0], p1[1] + a * u[1] + b * v[1]], c = [at(-9, -8), at(len + 9, -8), at(len + 9, wv + 8), at(-9, wv + 8)].map(q => q.map(f1).join(',')).join(' ');
  const m = at(-9, wv / 2), m1 = [m[0] - 6 * v[0], m[1] - 6 * v[1]], m2 = [m[0] + 6 * v[0], m[1] + 6 * v[1]], sweep = u[0] * v[1] - u[1] * v[0] > 0 ? 1 : 0, ctr = at(len / 2, wv / 2);
  let ang = Math.atan2(u[1], u[0]) * 180 / Math.PI; if (ang > 90.5 || ang < -89.5) ang += 180;
  let s = `<g class="${cls}" data-id="${k.id}"><polygon points="${c}" fill="#1b1b1d" stroke="#1b1b1d" stroke-width="5" stroke-linejoin="round"/><path d="M${f1(m1[0])} ${f1(m1[1])} A6 6 0 0 ${sweep} ${f1(m2[0])} ${f1(m2[1])}" fill="#555"/>`
    + `<text x="${f1(ctr[0])}" y="${f1(ctr[1])}" transform="rotate(${f1(ang)} ${f1(ctr[0])} ${f1(ctr[1])})" fill="#ddd" font-size="11" text-anchor="middle" dominant-baseline="middle" class="chipname">${esc(k.name)} ${esc(k.kind)}</text>`;
  L.forEach((p, i) => { const sg = i < hh ? 1 : -1, q = [p[0] + sg * 10 * v[0], p[1] + sg * 10 * v[1]]; s += `<text x="${f1(q[0])}" y="${f1(q[1])}" fill="#ffd23f" font-size="9" text-anchor="middle" dominant-baseline="middle" pointer-events="none">${i + 1}</text>` });
  return s + '</g>'
}
// centro de la perilla del potenciómetro, el mismo que usa el dibujo
function potKnob(k) { const L = legsOf(k).map(h => pos(h, A.st)); return [(L[0][0] + L[2][0]) / 2, Math.min(...L.map(p => p[1])) - 30] }
// girar el potenciómetro desde la mesa: el giro va de 0 (extremo 1) a 1 en 270°, como uno real
function setPot(k, v) { v = +Math.max(0, Math.min(1, v)).toFixed(3); if (v === k.pos) return; k.pos = v; render(); setStatus(`${k.name}: giro ${Math.round(v * 100)} %. Arrastra en círculo o usa la rueda; Deshacer vuelve atrás.`) }
function compSvg(k, ledI) {
  const st = A.st, cls = `comp${A.msel.has(k.id) ? ' sel' : ''}`;
  if (k.type === 'chip') return chipSvg(k, cls);
  const L = legsOf(k).map(h => pos(h, st));
  if (k.type === 'wire') {
    const d = wirePath(k);
    // seleccionado: contorno dibujado como un trazo más (un filtro CSS aquí deja rayas en Chrome con zoom)
    const halo = A.msel.has(k.id) ? `<path class="whalo" d="${d}" fill="none" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>` : '';
    return `<g class="${cls} wire" data-id="${k.id}">${halo}<path d="${d}" transform="translate(1.5 3)" fill="none" stroke="#000" stroke-opacity=".22" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/><path d="${d}" fill="none" stroke="#0007" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${esc(k.color)}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/><path class="whit" d="${d}" fill="none" stroke="transparent" stroke-width="14" stroke-linecap="round"/></g>`
  }
  if (k.type === 'pot') {
    const cx = (L[0][0] + L[2][0]) / 2, cy = Math.min(...L.map(p => p[1])) - 30; let t = `<g class="${cls}" data-id="${k.id}">`; L.forEach(p => t += lead(p, [cx + (p[0] - cx) * .3, cy + 10]));
    return t + `<g class="knob" data-knob="${k.id}"><title>Gira la perilla: arrastra en círculo o usa la rueda del mouse</title><circle cx="${f1(cx)}" cy="${f1(cy)}" r="17" fill="#b98d2b" stroke="#6b5014" stroke-width="2"/><circle cx="${f1(cx)}" cy="${f1(cy)}" r="8" fill="#c7c9cc"/><line x1="${f1(cx)}" y1="${f1(cy)}" x2="${f1(cx + 8 * Math.cos(Math.PI * (.75 + 1.5 * k.pos)))}" y2="${f1(cy + 8 * Math.sin(Math.PI * (.75 + 1.5 * k.pos)))}" stroke="#333" stroke-width="2"/></g><text x="${f1(cx + 20)}" y="${f1(cy - 8)}" font-size="11" fill="#222" class="lbl">${esc(k.name)}</text></g>`
  }
  const [a, b] = L, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
  if (k.type === 'res') { const bs = bands(k.r); return `<g class="${cls}" data-id="${k.id}">${lead(a, b)}<g transform="translate(${f1(mx)} ${f1(my)}) rotate(${f1(ang)})"><rect x="-14" y="-5" width="28" height="10" rx="4" fill="#d9c39a" stroke="#9c8660"/>${bs.map((c, i) => `<rect x="${-9 + i * 5}" y="-5" width="3" height="10" fill="${c}"/>`).join('')}<rect x="8" y="-5" width="2.5" height="10" fill="#c9a227"/></g>${Math.abs(a[1] - b[1]) < 2 ? `<text x="${f1(Math.min(a[0], b[0]) - 7)}" y="${f1(my + 3.5)}" font-size="10" text-anchor="end" fill="#222" class="lbl">${esc(k.name)}</text>` : `<text x="${f1(mx)}" y="${f1(my - 9)}" font-size="10" text-anchor="middle" fill="#222" class="lbl">${esc(k.name)}</text>`}</g>` }
  if (k.type === 'cap') return `<g class="${cls}" data-id="${k.id}">${lead(a, b)}<circle cx="${f1(mx)}" cy="${f1(my)}" r="8" fill="#e08a1e" stroke="#8a4c00"/><text x="${f1(mx)}" y="${f1(my + 3)}" font-size="7" text-anchor="middle" fill="#222">${esc(capCode(capOf(k)))}</text></g>`;
  if (k.type === 'led') { const I = ledI.get(k.id) || 0, on = I > 1e-4; return `<g class="${cls}" data-id="${k.id}">${lead(a, b)}<circle class="glow" data-led="${k.id}" cx="${f1(mx)}" cy="${f1(my)}" r="16" fill="#ff3020" opacity="${on ? Math.min(.75, .25 + I / .012) : 0}" pointer-events="none" filter="url(#glowf)"/><circle class="ledb" data-led="${k.id}" cx="${f1(mx)}" cy="${f1(my)}" r="8.5" fill="${on ? '#ff4a3a' : '#a8231b'}" stroke="#6d120c"/><text x="${f1(a[0])}" y="${f1(a[1] - 6)}" font-size="11" font-weight="700" text-anchor="middle" fill="#d62828" pointer-events="none">+</text><text x="${f1(mx)}" y="${f1(my - 12)}" font-size="10" text-anchor="middle" fill="#222" class="lbl">${esc(k.name)}</text></g>` }
  return ''
}
const ORDER = { chip: 0, res: 1, cap: 1, led: 1, pot: 1, wire: 2 };
const zOrder = list => [...list].sort((a, b) => (a.z || 0) - (b.z || 0) || ORDER[a.type] - ORDER[b.type]);
function probesSvg() {
  let s = '';
  for (const [h, c, l] of [[A.mm.r, '#d62828', 'V'], [A.mm.b, '#111', 'COM']]) if (h) { const [x, y] = pos(h, A.st); s += `<g pointer-events="none"><line x1="${x}" y1="${y}" x2="${x + 14}" y2="${y - 34}" stroke="${c}" stroke-width="7" stroke-linecap="round"/><line x1="${x}" y1="${y}" x2="${x + 3}" y2="${y - 7}" stroke="#ccc" stroke-width="2"/><circle cx="${x}" cy="${y}" r="7" fill="none" stroke="${c}" stroke-width="2.5"/><text x="${x + 18}" y="${y - 36}" font-size="11" font-weight="700" fill="${c}" class="lbl">${l}</text></g>` }
  for (const [h, c, l] of [[A.sc.p1, '#e0b400', 'CH1'], [A.sc.p2, '#17a9c9', 'CH2']]) if (h) { const [x, y] = pos(h, A.st); s += `<g pointer-events="none" class="probe" data-ch="${l}"><line x1="${x}" y1="${y}" x2="${x - 15}" y2="${y - 34}" stroke="#1b1b1d" stroke-width="9" stroke-linecap="round"/><line x1="${x}" y1="${y}" x2="${x - 15}" y2="${y - 34}" stroke="${c}" stroke-width="5.5" stroke-linecap="round"/><line x1="${x}" y1="${y}" x2="${x - 3}" y2="${y - 7}" stroke="#ccc" stroke-width="2"/><circle cx="${x}" cy="${y}" r="7" fill="none" stroke="${c}" stroke-width="2.5"/><rect x="${x - 50}" y="${y - 48}" width="31" height="15" rx="4" fill="${c}" stroke="#1b1b1d" stroke-width="1"/><text x="${x - 34.5}" y="${y - 37}" font-size="10.5" font-weight="700" text-anchor="middle" fill="#111">${l}</text></g>` }
  return s
}
// la etiqueta de cada placa y los puntos del cable se ven del mismo tamaño con cualquier zoom
const handleT = (x, y) => `translate(${x} ${y}) scale(${+(1 / A.view.z).toFixed(4)})`, handleR = () => Math.max(3, 6 / A.view.z);
function rescaleHandles() {
  for (const h of world.querySelectorAll('.bhandle')) h.setAttribute('transform', handleT(+h.dataset.x, +h.dataset.y));
  const r = handleR(); for (const c of world.querySelectorAll('.whandle')) c.setAttribute('r', f1(c.classList.contains('end') ? r * .85 : c.classList.contains('ghost') ? r * .75 : r))
}
function handlesSvg() {
  let s = '';
  for (const b of A.st.boards) {
    const r = boardRect(b), def = BOARD_TYPES[b.type], sel = A.selBoard === b.id, first = A.joinFirst === b.id, txt = A.names ? `${b.id} · ${def.name}${b.rot ? ` · ${b.rot}°` : ''}` : b.id, tw = txt.length * 6.4 + 22 + 18;
    if (sel || first) s += `<rect class="bsel${first ? ' first' : ''}" x="${r.x - 5}" y="${r.y - 5}" width="${r.w + 10}" height="${r.h + 10}" rx="10" pointer-events="none"/>`;
    s += `<g class="bhandle${sel ? ' on' : ''}" data-board="${b.id}" data-x="${r.x}" data-y="${r.y}" transform="${handleT(r.x, r.y)}"><rect x="0" y="-27" width="${f1(tw)}" height="22" rx="6"/><text x="11" y="-12">${esc(txt)}</text><g class="bnames" transform="translate(${f1(tw - 14)} -16)"><title>${A.names ? 'Esconder' : 'Mostrar'} los nombres de las piezas y las placas (N)</title><rect x="-9" y="-9" width="18" height="18" rx="4"/><path d="${A.names ? 'M2 -4 L-2 0 L2 4' : 'M-2 -4 L2 0 L-2 4'}"/></g></g>`
  }
  const k = A.sel; if (k && k.type === 'wire' && A.tool === 'sel') {
    const Q = wireShown(k), r = handleR();
    // agarraderas a la mitad de cada tramo: al arrastrar una nace un punto nuevo y el cable cambia de forma
    const C = wirePts(k); if ((k.pts || []).length < 20) for (let j = 0; j < C.length - 1; j++) { const m = C.length === 2 && k.shape !== 'recta' ? curveMid(C[0], C[1]) : [(C[j][0] + C[j + 1][0]) / 2, (C[j][1] + C[j + 1][1]) / 2]; s += `<circle class="whandle ghost" data-ins="${j}" cx="${f1(m[0])}" cy="${f1(m[1])}" r="${f1(r * .75)}"><title>Arrastra para darle forma al cable</title></circle>` }
    Q.forEach((q, i) => { const end = i === 0 || i === Q.length - 1; s += `<circle class="whandle${end ? ' end' : ''}" data-i="${end ? (i ? 'b' : 'a') : i - 1}" cx="${f1(q[0])}" cy="${f1(q[1])}" r="${f1(end ? r * .85 : r)}"/>` })
  }
  return s
}
function drawWorld() {
  const st = A.st, sim = A.sim, occ = occupied(st);
  svg.classList.toggle('placing', A.tool !== 'sel'); svg.dataset.tool = A.tool;
  let s = benchSvg(st);
  for (const b of st.boards) if (BOARD_TYPES[b.type]) s += boardSvg(b, occ, sim);
  for (const k of zOrder(st.comps)) s += compSvg(k, sim.ledI);
  // punta metálica de cada cable encima de todo: siempre se ve en qué hueco entra, aunque otro cable pase por encima
  for (const k of st.comps) if (k.type === 'wire') for (const h of k.legs) { if (TERMS.includes(h)) continue; const q = pos(h, st); s += `<circle class="wtip" cx="${f1(q[0])}" cy="${f1(q[1])}" r="2.4"/>` }
  s += probesSvg() + handlesSvg();
  world.innerHTML = s; drawMini()
}
setDrawWorld(drawWorld);

/* ---------- vista general ---------- */
const mini = $('#minisvg');
function drawMini() {
  const box = $('#mini'); if (!box || box.hidden || box.offsetWidth === 0 || !A.st) return;
  const b = contentBox(), pad = 60, x = b.x - pad, y = b.y - pad, w = b.w + 2 * pad, h = b.h + 2 * pad; mini.setAttribute('viewBox', `${f1(x)} ${f1(y)} ${f1(w)} ${f1(h)}`);
  const bn = benchOf(A.st); let s = `<rect x="${bn.x}" y="${bn.y}" width="${BENCH.w}" height="${BENCH.h}" rx="8" fill="#3f3f46"/>`;
  for (const bd of A.st.boards) { const r = boardRect(bd); s += `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="6" class="${BOARD_TYPES[bd.type]?.kind === 'perfboard' ? 'mperf' : 'mbb'}"/>` }
  const r = svg.getBoundingClientRect(), v = A.view; s += `<rect class="mview" x="${f1(-v.x / v.z)}" y="${f1(-v.y / v.z)}" width="${f1(r.width / v.z)}" height="${f1(r.height / v.z)}" vector-effect="non-scaling-stroke"/>`;
  mini.innerHTML = s
}
function miniGo(e) { const p = mini.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; const q = p.matrixTransform(mini.getScreenCTM().inverse()), r = svg.getBoundingClientRect(), v = A.view; v.x = r.width / 2 - q.x * v.z; v.y = r.height / 2 - q.y * v.z; A.fit = false; applyView() }

/* ---------- herramientas ---------- */
export function syncTools() {
  $$('[data-tool]').forEach(x => { const on = x.dataset.tool === A.tool || (x.dataset.tool === 'wire' && A.tool === 'pencil') || (x.dataset.tool === 'probes' && /^probe[12s]$/.test(A.tool)); x.classList.toggle('on', on); if (x.matches('button')) x.setAttribute('aria-pressed', on ? 'true' : 'false') });
  $('#pr')?.classList.toggle('on', A.tool === 'probeR'); $('#pb')?.classList.toggle('on', A.tool === 'probeB');
  const pw = $('#wirepop'); if (pw && !['wire', 'pencil'].includes(A.tool)) pw.hidden = true;
  $$('[data-wmode]').forEach(b => b.classList.toggle('on', b.dataset.wmode === A.tool));
  emit('tools')
}
export function setTool(t) {
  if (A.tool === t && t !== 'sel') t = 'sel';
  A.tool = t; A.pend = []; A.joinFirst = null; A.probeStep = 0; clearSel(); syncTools();
  if (t === 'wire' || t === 'pencil') $('#wirepop').hidden = false;
  render(); prompt()
}
// sondas del osciloscopio: CH1 y luego CH2 (o solo un canal); Esc cancela
export function probeTool(which) {
  if (!/^probe/.test(A.tool)) A.prevTool = A.tool === 'probes' ? 'sel' : A.tool;
  if (which === 'probeR' || which === 'probeB') { A.tool = which }
  else { A.tool = 'probes'; A.probeOne = which === 1 || which === 2; A.probeStep = which === 2 ? 1 : 0 }
  A.pend = []; syncTools(); render(); prompt()
}
export function cancelProbes() { if (!/^probe/.test(A.tool)) return false; A.tool = A.prevTool || 'sel'; A.probeStep = 0; syncTools(); render(); prompt(); return true }
function setProbe(h) {
  if (A.tool === 'probeR' || A.tool === 'probeB') { A.mm[A.tool === 'probeR' ? 'r' : 'b'] = h; A.tool = A.prevTool; syncTools(); render(); return prompt() }
  if (A.probeStep === 0) { A.sc.p1 = h; if (A.probeOne) A.tool = A.prevTool; else A.probeStep = 1 } else { A.sc.p2 = h; A.tool = A.prevTool; A.probeStep = 0 }
  A.lastProbes = null; syncTools(); emit('probes'); render();
  if (A.tool === 'probes') prompt(); else setStatus(`Sondas: CH1 en ${A.sc.p1 ? holeLabel(A.sc.p1, A.st) : 'nada'}, CH2 en ${A.sc.p2 ? holeLabel(A.sc.p2, A.st) : 'nada'}.`)
}
function place(h) {
  const st = A.st, tool = A.tool;
  if (tool === 'LM324' || tool === 'LM358') { const r = chipAt(tool, $('#flip').checked, h); if (!r.k) return setStatus(r.why, 'bad'); const k = r.k; push(); k.id = st.seq++; k.name = autoName(k, st.comps); st.comps.push(k); A.pend = []; return done(k) }
  if (TERMS.includes(h) && tool !== 'wire') return setStatus('A los bornes de la fuente y del generador solo llegan cables (caimanes).', 'bad');
  if (A.pend.includes(h)) return setStatus('Esa pieza ya tiene una pata en ese hueco. Elige otro hueco para la siguiente pata.', 'bad');
  A.pend.push(h); const need = { wire: 2, res: 2, led: 2, cap: 2, pot: 3 }[tool];
  if (A.pend.length < need) { redrawWorld(); return prompt() }
  const k = { type: tool, legs: A.pend }; A.pend = [];
  if (tool === 'wire') { k.color = A.wire.auto ? autoWireColor(st, k.legs, A.wire.color) : A.wire.color; k.shape = A.wire.shape }
  if (tool === 'res' || tool === 'pot') { k.r = parseR((tool === 'res' ? $('#rval') : $('#pval')).value); if (!k.r) { render(); return setStatus('No entendí el valor. Escribe algo como 33k, 2k, 820 o 2k2.', 'bad') } }
  if (tool === 'pot') k.pos = 0;
  if (tool === 'cap') { k.cv = parseC($('#cval').value); if (!k.cv) { render(); return setStatus('No entendí el valor del capacitor. Escribe el código (104, 103) o el valor con unidad (100n, 10n, 1u).', 'bad') } }
  push(); k.id = st.seq++; k.name = autoName(k, st.comps); st.comps.push(k); done(k)
}
function done(k) { render(); const p = { wire: 'Primer extremo', res: 'Primera pata', led: 'Pata larga', cap: 'Primera pata', pot: 'Extremo 1', LM324: 'Hueco del pin 1', LM358: 'Hueco del pin 1' }[A.tool]; setStatus(`${k.name} puesto.${p ? ' ' + p + ' para poner otro.' : ''}`, 'go') }
function holeInfo(h) {
  const st = A.st, sim = A.sim, node = nodeOf(h, st), net = sim.nd(h), lbl = holeLabel(h, st);
  if (!(net in sim.volt)) return `${lbl}: ${nodeName(node, st)}, sin nada conectado.`;
  const x = netInfo(net); return `${lbl}: ${nodeName(node, st)} · ${fV(sim.volt[net])} · unido con: ${x.mem.join(', ') || 'nada'}${x.ph.length > 1 ? ' · nodo: ' + x.ph.map(n => nodeName(n, st)).join(' + ') : ''}`
}

/* ---------- placas ---------- */
export function addBoardType(type) {
  const def = BOARD_TYPES[type]; if (!def) return;
  if (!placeable(type)) return setStatus(`${def.name} está en revisión: todavía no se puede poner. Falta revisar su pinout contra la hoja de datos.`, 'bad');
  if (A.st.boards.length >= 20) return setStatus('La mesa ya tiene 20 placas.', 'bad');
  push(); const b = addBoard(A.st, type); A.selBoard = b.id; A.msel = new Set(); A.sel = null; render();
  const r = boardRect(b); reveal(r.x - 20, r.y - 40, r.w + 40, r.h + 60);
  setStatus(`Placa ${b.id} (${def.name}) agregada. Arrastra su etiqueta para moverla; con Girar placa la giras y con Unir buses la conectas a otra.`, 'go')
}
export function rotateB(id) { const b = A.st.boards.find(x => x.id === id); if (!b) return; push(); rotateBoard(b); render(); setStatus(`Placa ${id} girada a ${b.rot}°. Las piezas giran con ella y siguen en los mismos huecos.`, 'go') }
export function deleteBoard(id) {
  const st = A.st; if (st.boards.length < 2) return setStatus('La mesa necesita al menos una placa.', 'bad');
  push(); const gone = removeBoard(st, id), on = h => h && h.startsWith(id + ':');
  if (on(A.mm.r)) A.mm.r = null; if (on(A.mm.b)) A.mm.b = null; if (on(A.sc.p1)) A.sc.p1 = null; if (on(A.sc.p2)) A.sc.p2 = null;
  clearSel(); emit('probes'); render(); setStatus(`Placa ${id} borrada${gone.length ? ` con ${gone.length} pieza${gone.length > 1 ? 's' : ''}` : ''}.`);
  toast(`Placa ${id} borrada.`, [['Deshacer', undo]])
}
function joinClick(id) {
  const def = BOARD_TYPES[A.st.boards.find(b => b.id === id)?.type]; if (!def) return;
  if (def.kind !== 'breadboard') return setStatus('La placa perforada no tiene buses: une sus huecos con cables.', 'bad');
  if (!A.joinFirst) { A.joinFirst = id; redrawWorld(); return prompt() }
  if (A.joinFirst === id) return setStatus('Toca otra placa: esa es la primera.', 'bad');
  const j = railJumpers(A.st, A.joinFirst, id); if (!j || !j.length) { A.joinFirst = null; redrawWorld(); return setStatus('No quedan huecos libres en los buses para los puentes.', 'bad') }
  push(); for (const w of j) { w.id = A.st.seq++; w.shape = 'recta'; w.name = autoName(w, A.st.comps); A.st.comps.push(w) }
  const a = A.joinFirst; A.joinFirst = null; render(); setStatus(`Buses de ${a} y ${id} unidos con ${j.length} puentes: ${j.map(w => w.legs.join('→')).join(', ')}. Deshacer los quita.`, 'go')
}
export function undo() { if (!A.hist.length) return setStatus('No hay nada que deshacer en esta pestaña.'); A.st = JSON.parse(A.hist.pop()); clearSel(); A.pend = []; $('#split').checked = !!A.st.split; emit('probes'); render(); setStatus('Deshecho.') }

/* ---------- puntero ---------- */
let knob = null, drag = null, box = null, pan = null, stroke = null, hd = null, bd = null, noClick = false, spaceDown = false, raf = 0;
const touches = new Map(); let pinch = null;
const eatClick = () => { noClick = true; setTimeout(() => noClick = false, 0) };
const far = (e, o) => Math.hypot(e.clientX - o.sx, e.clientY - o.sy) > 5;
const later = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; redrawWorld() }) };
function startPan(e) { pan = { sx: e.clientX, sy: e.clientY, x0: A.view.x, y0: A.view.y, id: e.pointerId, mv: false }; try { svg.setPointerCapture(e.pointerId) } catch (_) { } svg.classList.add('panning') }
function hideHmenu() { $('#hmenu').hidden = true }
function showHmenu(e, k, i) {
  const m = $('#hmenu'), r = $('#ws').getBoundingClientRect(); m.dataset.id = k.id; m.dataset.i = i; m.hidden = false;
  m.style.left = Math.min(r.width - 190, e.clientX - r.left + 8) + 'px'; m.style.top = Math.min(r.height - 90, e.clientY - r.top + 8) + 'px'
}
function initPointer() {
  svg.addEventListener('pointerdown', e => {
    hideHmenu(); if (e.pointerType === 'touch') { touches.set(e.pointerId, [e.clientX, e.clientY]); if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: A.view.z }; drag = box = stroke = hd = bd = null; pan = null; return } }
    const p = wpt(e);
    if (e.button === 1 || (e.button === 0 && (spaceDown || A.tool === 'pan'))) { e.preventDefault(); return startPan(e) }
    if (e.button !== 0) return;
    if (A.tool === 'pencil') {
      const h = nearestHole(A.st, p.x, p.y, P * 1.2, true); if (!h) { if (e.pointerType === 'touch') return startPan(e); return setStatus('Empieza el trazo cerca de un hueco o de un borne.', 'bad') }
      const pl = document.createElementNS(NS, 'polyline'); pl.setAttribute('class', 'stroke'); pl.setAttribute('stroke', A.wire.color); over.append(pl);
      stroke = { pts: [[p.x, p.y]], h, el: pl, id: e.pointerId }; try { svg.setPointerCapture(e.pointerId) } catch (_) { } return
    }
    if (A.tool !== 'sel') { if (e.pointerType === 'touch' && !e.target.closest('[data-h],[data-board]')) startPan(e); return }
    const gh = e.target.closest('.whandle.ghost'); if (gh && A.sel) { const k = A.sel, j = +gh.dataset.ins, C = wirePts(k); push(); k.pts = k.pts || []; k.pts.splice(j, 0, toRel(C[0], C.at(-1), snapPt(p.x, p.y)).map(v => +Math.max(-50, Math.min(50, v)).toFixed(4))); hd = { k, i: String(j), sx: e.clientX, sy: e.clientY, id: e.pointerId, mv: true }; try { svg.setPointerCapture(e.pointerId) } catch (_) { } render(); return }
    const hh = e.target.closest('.whandle'); if (hh && A.sel) { hd = { k: A.sel, i: hh.dataset.i, sx: e.clientX, sy: e.clientY, id: e.pointerId, mv: false }; try { svg.setPointerCapture(e.pointerId) } catch (_) { } return }
    const kn = e.target.closest('.knob'); if (kn) { const k = A.st.comps.find(c => c.id === +kn.dataset.knob); if (k) { const [cx, cy] = potKnob(k); knob = { k, la: Math.atan2(p.y - cy, p.x - cx), acc: 0, p0: k.pos, id: e.pointerId }; try { svg.setPointerCapture(e.pointerId) } catch (_) { } } return }
    const g = e.target.closest('.comp'); if (g) { const k = A.st.comps.find(c => c.id === +g.dataset.id); if (k) drag = { k, g, x0: p.x, y0: p.y, dx: 0, dy: 0, mv: false, id: e.pointerId, sx: e.clientX, sy: e.clientY }; return }
    if (e.target.closest('.bnames')) { setNames(!A.names); eatClick(); return }
    const bh = e.target.closest('.bhandle'), bn = e.target.closest('.benchbg');
    if (bh || bn) { const o = bh ? A.st.boards.find(b => b.id === bh.dataset.board) : benchOf(A.st); if (o) bd = { o, bench: !bh, x0: o.x, y0: o.y, px: p.x, py: p.y, sx: e.clientX, sy: e.clientY, id: e.pointerId, mv: false }; return }
    if (e.pointerType !== 'mouse') { if (!e.target.closest('[data-h]')) startPan(e); return }
    box = { x0: p.x, y0: p.y, x1: p.x, y1: p.y, mv: false, id: e.pointerId, sx: e.clientX, sy: e.clientY, add: e.shiftKey || e.ctrlKey || e.metaKey, el: null }
  });
  svg.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch' && touches.has(e.pointerId)) touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && touches.size === 2) { const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); zoomAt(pinch.z * d / pinch.d / A.view.z, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); return }
    if (knob) { const p = wpt(e), [cx, cy] = potKnob(knob.k), a = Math.atan2(p.y - cy, p.x - cx); let d = a - knob.la; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; knob.la = a; knob.acc += d; const v = Math.max(0, Math.min(1, knob.p0 + knob.acc / (1.5 * Math.PI))); knob.acc = (v - knob.p0) * 1.5 * Math.PI; if (!knob.pu && +v.toFixed(3) !== knob.k.pos) { push(); knob.pu = true } setPot(knob.k, v); return }
    if (pan) { if (far(e, pan)) pan.mv = true; A.view.x = pan.x0 + e.clientX - pan.sx; A.view.y = pan.y0 + e.clientY - pan.sy; A.fit = false; applyView(); return }
    if (stroke) { const p = wpt(e), l = stroke.pts.at(-1); if (Math.hypot(p.x - l[0], p.y - l[1]) > 1.5 / A.view.z) { stroke.pts.push([p.x, p.y]); stroke.el.setAttribute('points', stroke.pts.map(q => q.map(f1).join(',')).join(' ')) } return }
    if (hd) {
      if (!hd.mv && far(e, hd)) { hd.mv = true; push() } if (!hd.mv) return; const p = wpt(e), k = hd.k;
      if (hd.i === 'a' || hd.i === 'b') { let m = over.querySelector('.endmark'); if (!m) { m = document.createElementNS(NS, 'circle'); m.setAttribute('class', 'endmark'); m.setAttribute('r', '7'); over.append(m) } const h = nearestHole(A.st, p.x, p.y, P * .9, true), q = h ? pos(h, A.st) : [p.x, p.y]; m.setAttribute('cx', q[0]); m.setAttribute('cy', q[1]); return }
      const [a, b] = [pos(k.legs[0], A.st), pos(k.legs[1], A.st)]; k.pts[+hd.i] = toRel(a, b, snapPt(p.x, p.y)).map(v => +Math.max(-50, Math.min(50, v)).toFixed(4)); later(); return
    }
    if (bd) {
      if (!bd.mv && far(e, bd)) { bd.mv = true; push() } if (!bd.mv) return; const p = wpt(e);
      bd.o.x = Math.round((bd.x0 + p.x - bd.px) / 9) * 9; bd.o.y = Math.round((bd.y0 + p.y - bd.py) / 9) * 9; if (bd.bench) A.st.bench = bd.o; later(); return
    }
    if (drag) {
      const p = wpt(e); drag.dx = p.x - drag.x0; drag.dy = p.y - drag.y0;
      // la captura empieza solo cuando de verdad arrastra: así un clic normal sigue llegando a la pieza
      if (!drag.mv && far(e, drag)) { drag.mv = true; try { svg.setPointerCapture(drag.id) } catch (_) { } $('#ctx').hidden = true }
      if (drag.mv) drag.g.setAttribute('transform', `translate(${f1(drag.dx)} ${f1(drag.dy)})`); return
    }
    if (box) {
      const p = wpt(e); box.x1 = p.x; box.y1 = p.y;
      if (!box.mv && far(e, box)) { box.mv = true; try { svg.setPointerCapture(box.id) } catch (_) { } box.el = document.createElementNS(NS, 'rect'); box.el.setAttribute('class', 'marq'); over.append(box.el) }
      if (box.mv) { const b = box; b.el.setAttribute('x', Math.min(b.x0, b.x1)); b.el.setAttribute('y', Math.min(b.y0, b.y1)); b.el.setAttribute('width', Math.abs(b.x1 - b.x0)); b.el.setAttribute('height', Math.abs(b.y1 - b.y0)) }
    }
  });
  const up = e => {
    if (e.pointerType === 'touch') { touches.delete(e.pointerId); if (pinch) { if (touches.size < 2) { pinch = null; eatClick() } return } }
    if (knob) { knob = null; eatClick(); return }
    if (pan) { const m = pan.mv; pan = null; svg.classList.remove('panning'); if (m) eatClick(); return }
    if (stroke) { const s = stroke; stroke = null; s.el.remove(); finishStroke(s); return }
    if (hd) {
      const h0 = hd; hd = null; over.querySelector('.endmark')?.remove();
      if (!h0.mv) { if (h0.i !== 'a' && h0.i !== 'b') showHmenu(e, h0.k, h0.i); return }
      eatClick();
      if (h0.i === 'a' || h0.i === 'b') {
        const p = wpt(e), h = nearestHole(A.st, p.x, p.y, P * .9, true), k = h0.k, j = h0.i === 'a' ? 0 : 1;
        if (!h || h === k.legs[1 - j]) { A.hist.pop(); render(); return setStatus('Suelta la punta cerca de un hueco o de un borne distinto al de la otra punta.', 'bad') }
        k.legs[j] = h; render(); return setStatus(`${k.name}: punta ${j + 1} en ${holeLabel(h, A.st)}.`)
      }
      render(); return
    }
    if (bd) { const b = bd; bd = null; if (!b.mv) return; eatClick(); render(); return }
    if (drag) {
      const d = drag; drag = null; if (!d.mv) return; eatClick(); const n = moved(d.k, d.dx, d.dy);
      if (!n) { render(); return setStatus('Ahí no cabe: alguna pata quedaría fuera de la placa.', 'bad') }
      push(); Object.assign(d.k, n); setSel([d.k]); render(); return prompt()
    }
    if (box) {
      const b = box; box = null; if (!b.mv) return; eatClick(); b.el?.remove();
      const x1 = Math.min(b.x0, b.x1), x2 = Math.max(b.x0, b.x1), y1 = Math.min(b.y0, b.y1), y2 = Math.max(b.y0, b.y1), inR = ([x, y]) => x >= x1 && x <= x2 && y >= y1 && y <= y2;
      const hit = A.st.comps.filter(k => { const L = legsOf(k).map(h => pos(h, A.st)); return L.some(inR) || inR([L.reduce((s, p) => s + p[0], 0) / L.length, L.reduce((s, p) => s + p[1], 0) / L.length]) });
      const ids = new Set(b.add ? A.msel : []); hit.forEach(k => ids.add(k.id)); A.msel = ids; const l = selList(); A.sel = l.length === 1 ? l[0] : null; A.selBoard = null; render(); prompt()
    }
  };
  svg.addEventListener('pointerup', up);
  svg.addEventListener('pointercancel', e => { knob = null; touches.delete(e.pointerId); pinch = null; if (box) { box.el?.remove(); box = null } if (stroke) { stroke.el.remove(); stroke = null } if (drag || bd || hd) { drag = bd = hd = null; render() } if (pan) { pan = null; svg.classList.remove('panning') } });
  svg.addEventListener('click', e => {
    if (noClick) return; const tool = A.tool, mod = e.shiftKey || e.ctrlKey || e.metaKey;
    if (/^probe/.test(tool)) { const h = e.target.closest('[data-h]'); if (h) setProbe(h.dataset.h); return }
    if (tool === 'rotb') { const b = e.target.closest('[data-board]'); if (b) rotateB(b.dataset.board); return }
    if (tool === 'join') { const b = e.target.closest('[data-board]'); if (b) joinClick(b.dataset.board); return }
    if (tool === 'pencil' || tool === 'pan') return;
    if (tool === 'sel') {
      const c = e.target.closest('.comp'); if (c) { const k = A.st.comps.find(x => x.id === +c.dataset.id); if (!k) return; if (mod) toggleSel(k); else setSel([k]); render(); return prompt() }
      const bh = e.target.closest('.bhandle'); if (bh) { A.msel = new Set(); A.sel = null; A.selBoard = bh.dataset.board; render(); return prompt() }
      const h = e.target.closest('[data-h]'); if (h) { if (mod) return; clearSel(); render(); return setStatus(holeInfo(h.dataset.h)) }
      if (A.msel.size || A.selBoard) { clearSel(); render(); prompt() } return
    }
    const h = e.target.closest('[data-h]'); if (h) place(h.dataset.h)
  });
  svg.addEventListener('dblclick', e => {
    if (A.tool !== 'sel') return; const c = e.target.closest('.comp.wire'); if (!c) return; const k = A.st.comps.find(x => x.id === +c.dataset.id); if (!k) return;
    const p = wpt(e), Q = wirePts(k); if ((k.pts || []).length >= 20) return setStatus('Ese cable ya tiene 20 puntos.', 'bad');
    push(); const i = insertIndex(Q.length > 2 && k.shape !== 'recta' ? Q : Q, [p.x, p.y]); k.pts = k.pts || []; k.pts.splice(i, 0, toRel(Q[0], Q.at(-1), [p.x, p.y]).map(v => +v.toFixed(4))); setSel([k]); render(); setStatus(`${k.name}: punto agregado. Arrástralo para darle forma; tócalo para quitarlo.`)
  });
  svg.addEventListener('contextmenu', e => { const hh = e.target.closest('.whandle'); if (hh && A.sel && hh.dataset.i !== 'a' && hh.dataset.i !== 'b') { e.preventDefault(); showHmenu(e, A.sel, hh.dataset.i) } });
  svg.addEventListener('mouseover', e => { const t = e.target.closest('.hole'); world.querySelectorAll('.hl').forEach(x => x.classList.remove('hl')); if (!t) return; world.querySelectorAll(`.hole[data-n="${CSS.escape(t.dataset.n)}"]`).forEach(x => x.classList.add('hl')) });
  svg.addEventListener('wheel', e => { e.preventDefault(); const kn = e.target.closest?.('.knob'); if (kn && A.tool === 'sel') { const k = A.st.comps.find(c => c.id === +kn.dataset.knob); if (k) setPot(k, k.pos + (e.deltaY < 0 ? .02 : -.02)); return } if (e.ctrlKey || e.deltaMode === 1 || Math.abs(e.deltaY) >= 40 && !e.deltaX) zoomAt(Math.exp(-e.deltaY * (e.deltaMode === 1 ? .05 : e.ctrlKey ? .01 : .0018)), e.clientX, e.clientY); else { A.view.x -= e.deltaX; A.view.y -= e.deltaY; A.fit = false; applyView() } }, { passive: false });
  $('#hmenu').addEventListener('click', e => {
    const m = $('#hmenu'), k = A.st.comps.find(x => x.id === +m.dataset.id); m.hidden = true; if (!k || !k.pts) return;
    if (e.target.closest('#hdel')) { push(); k.pts.splice(+m.dataset.i, 1); if (!k.pts.length) delete k.pts; render(); setStatus(`${k.name}: punto quitado.`) }
    if (e.target.closest('#hall')) { push(); delete k.pts; render(); setStatus(`${k.name}: sin puntos, vuelve a ir derecho de punta a punta.`) }
  });
  mini.addEventListener('pointerdown', e => { miniGo(e); const mv = ev => miniGo(ev), upm = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', upm) }; addEventListener('pointermove', mv); addEventListener('pointerup', upm) });
}
function finishStroke(s) {
  const st = A.st, end = s.pts.at(-1), b = nearestHole(st, end[0], end[1], P * 1.2, true);
  if (s.pts.length < 3 || !b) return setStatus(!b ? 'Suelta el trazo cerca de un hueco o de un borne: ahí queda la otra punta.' : 'Arrastra para dibujar el cable: empieza en un hueco y suelta en otro.', 'bad');
  if (b === s.h) return setStatus('Las dos puntas cayeron en el mismo hueco. Suelta más lejos.', 'bad');
  const legs = [s.h, b], k = { type: 'wire', legs, color: A.wire.auto ? autoWireColor(st, legs, A.wire.color) : A.wire.color, shape: A.wire.shape };
  const pts = strokeToPts(s.pts, pos(s.h, st), pos(b, st), 6 / Math.max(.5, A.view.z)); if (pts.length) { k.pts = pts; snapWire(k); if (!k.pts.length) delete k.pts }
  push(); k.id = st.seq++; k.name = autoName(k, st.comps); st.comps.push(k); render();
  setStatus(`${k.name} (${WCOL[k.color] || 'cable'}) de ${holeLabel(s.h, st)} a ${holeLabel(b, st)}${pts.length ? `, con ${pts.length} punto${pts.length > 1 ? 's' : ''} de forma` : ''}. Sigue dibujando o vuelve a Seleccionar.`, 'go'); eatClick()
}

/* ---------- teclado de la mesa ---------- */
export function setSpace(v) { spaceDown = v; svg.classList.toggle('spacepan', v) }
export function initMesa() {
  initPointer();
  $('#zi').addEventListener('click', () => zoomAt(1.2)); $('#zo').addEventListener('click', () => zoomAt(1 / 1.2)); $('#zl').addEventListener('click', fitView);
  let rq = 0; new ResizeObserver(() => { cancelAnimationFrame(rq); rq = requestAnimationFrame(() => { if (A.fit) fitView(); else drawMini() }) }).observe(svg);
}
