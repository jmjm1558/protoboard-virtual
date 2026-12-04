// Lo que se lee del montaje: conexiones, chequeo contra el esquema, pines del chip, avisos, exportar,
// guardar y cargar, la lista de piezas, la barra de acciones de la pieza y el editor.
// Todo texto que viene del usuario o de un JSON se pinta con textContent o pasa por esc().
import { A, $, $$, el, render, push, setStatus, prompt, setSel, clearSel, selList, badge, copyTxt, emit } from './app.js';
import {
  TERMS, TERMNAME, CHIPS, BOARD_TYPES, esc, fmtR, fmtC, capCode, capOf, fmtHz, SHAPES, genOf, WCOL, inTxt, parseR, parseC, fV,
  pinsOf, legsOf, nodeOf, nodeName, holeLabel, validHole, chipLegs, check1, check2, check3, check4, autoName, sanitizeReport, cleanText, LIMITS, isTerm,
} from '../core/index.js';
import { moved, rotated, dupGroup } from './ops.js';
import { rotateB, deleteBoard, snapWire } from './mesa.js';
import { allTabsJSON, mkTab, uniq, syncOut, syncIn, renderTabs, openTab, tabName } from './tabs.js';

export function netInfo(net) { const ph = new Set(), mem = []; for (const p of A.sim.pins) if (p.net === net) { ph.add(p.kind !== 'term' ? nodeOf(p.h, A.st) : p.h); if (p.kind !== 'wire') mem.push(p.label) } return { ph: [...ph], mem } }
const where = h => isTerm(h) ? TERMNAME[h] : `${holeLabel(h, A.st)} (${nodeName(nodeOf(h, A.st), A.st)})`;
export { where };
export function descOf(k) {
  const L = legsOf(k), st = A.st; if (k.type === 'chip') return `${k.kind}, pin 1 en ${holeLabel(L[0], st)}${k.flip ? ' (muesca a la derecha)' : ''}`; const w = L.map(h => holeLabel(h, st)).join(' → ');
  return { res: `resistencia ${fmtR(k.r || 0)}`, led: 'LED', cap: `capacitor ${k.type === 'cap' ? capCode(capOf(k)) + ' (' + fmtC(capOf(k)) + ')' : ''}`, pot: `potenciómetro ${fmtR(k.r || 0)}`, wire: `cable ${WCOL[k.color] || ''}` }[k.type] + `: ${w}`
}
export function connText() {
  const st = A.st, sim = A.sim, L = [], ord = { chip: 0, pot: 1, res: 2, led: 3, cap: 4, wire: 5 };
  if (st.boards.length > 1) L.push('PLACAS', ...st.boards.map(b => `${b.id}: ${BOARD_TYPES[b.type].name}${b.rot ? `, girada ${b.rot}°` : ''}`), '');
  L.push('PIEZAS');
  for (const k of [...st.comps].sort((a, b) => ord[a.type] - ord[b.type] || a.name.localeCompare(b.name, 'es', { numeric: true }))) {
    const ps = pinsOf(k).map((p, i) => `${p.pin ? 'pin ' + p.pin : k.type === 'wire' ? 'punta ' + (i + 1) : p.label.replace(k.name + ' ', '').replace(/^\(.*?\) /, '')} en ${holeLabel(p.h, st)}, ${isTerm(p.h) ? TERMNAME[p.h] : nodeName(nodeOf(p.h, st), st)}`);
    const t = { chip: k.kind, res: 'resistencia ' + fmtR(k.r || 0), pot: 'potenciómetro ' + fmtR(k.r || 0) + ', giro ' + Math.round((k.pos || 0) * 100) + ' %', led: 'LED', cap: 'capacitor ' + (k.type === 'cap' ? `${capCode(capOf(k))} (${fmtC(capOf(k))})` : ''), wire: 'cable ' + (WCOL[k.color] || '') }[k.type];
    L.push(`${k.name} (${t}): ${ps.join('; ')}`)
  }
  if (st.comps.some(k => k.type === 'wire' && k.legs.some(h => h.startsWith('GEN')))) { const g = genOf(st.gen); L.push('', `GENERADOR: ${SHAPES[g.shape]}, ${g.vpp} Vpp, ${fmtHz(g.f)}, offset ${g.off} V (los voltajes de abajo son DC, con el generador en su offset)`) }
  L.push('', 'NODOS (lo que queda unido)'); let i = 1;
  for (const n of sim.nets) { const x = netInfo(n); if (!x.mem.length) continue; L.push(`${i++}. ${x.ph.map(p => nodeName(p, st)).join(' + ')}${n === sim.ref && sim.refT ? ' [GND]' : ''} = ${fV(sim.volt[n])}: ${x.mem.join(', ')}`) }
  if (sim.warns.length) { L.push('', 'AVISOS'); sim.warns.forEach(w => L.push('- ' + w[1])) }
  if (st.notes) L.push('', 'NOTAS', st.notes);
  return L.join('\n')
}
const liOf = ([ok, t]) => el('li', { class: ok === null ? 'w' : ok ? 'y' : 'n', text: t });
function table(head, rows, caption) {
  const t = el('table', { class: 'stack' }); if (caption) t.append(el('caption', { text: caption }));
  const tr = el('tr'); head.forEach(([h, c]) => tr.append(el('th', { class: c || null, text: h }))); t.append(el('thead', {}, tr));
  const tb = el('tbody'); for (const r of rows) { const row = el('tr'); r.forEach(([v, c], i) => { const td = el('td', { class: c || null, 'data-l': head[i][0] }); if (v instanceof Node) td.append(v); else td.textContent = v; row.append(td) }); tb.append(row) } t.append(tb); return t
}
export let checkSummary = { ok: 0, all: 0, n: [] };
function renderPanes() {
  const st = A.st, sim = A.sim;
  if (document.activeElement !== $('#conn')) $('#conn').value = connText();
  // avisos
  const ws = sim.warns, nb = ws.filter(w => w[0] === 'n').length, wl = $('#warn'); wl.replaceChildren();
  if (!nb) wl.append(el('li', { class: 'y', text: st.comps.length ? 'Sin cortos, sin pines flotantes y sin piezas al revés.' : 'La mesa está vacía.' }));
  for (const [c, t] of ws) wl.append(el('li', { class: c, text: t }));
  badge($('#warnb'), nb ? `${nb}` : '', nb ? 'bad' : '');
  const sbw = $('#sbw'); sbw.textContent = nb ? `${nb} aviso${nb > 1 ? 's' : ''}` : st.comps.length ? 'Sin avisos' : ''; sbw.className = nb ? 'bad' : '';
  // chequeo
  const hasLed = st.comps.some(c => c.type === 'led'), c4 = check4(st, sim), c1 = c4 ? null : check1(st, sim), c2 = hasLed ? check2(st, sim) : null, c3 = hasLed ? null : check3(st, sim);
  A.isP1 = !!c1; let ok = 0, all = 0; const cnt = l => { for (const [o] of l) if (o !== null) { all++; if (o) ok++ } }, box = $('#chk'); box.replaceChildren();
  const sec = (title, list, extra) => { cnt(list); if (title) box.append(el('h3', { text: title })); const ul = el('ul', { class: 'chk' }, ...list.map(liOf)); if (extra) ul.append(extra); box.append(ul) };
  if (c4) sec(c2 || c3 ? 'Punto 4: integrador con LM358' : null, c4);
  if (c1) sec(c2 ? 'Punto 1: seguidor con LM358' : null, c1);
  if (c2) { const on = st.comps.filter(k => k.type === 'led' && sim.ledI.get(k.id) > 1e-4); sec(c1 ? 'Punto 2: comparadores con LM324' : null, c2, el('li', { class: 'w', text: `LED prendidos ahora: ${on.length ? on.map(k => `${k.name} (${(sim.ledI.get(k.id) * 1000).toFixed(1)} mA)`).join(', ') : 'ninguno'}` })) }
  if (c3) sec(c1 || c4 ? 'Punto 3: etapas A, B y sumador con LM324' : null, c3);
  if (!box.childNodes.length) box.append(el('ul', { class: 'chk' }, el('li', { class: 'w', text: 'Pon un LM358 para ver el chequeo del punto 1 (con un capacitor entre los pines 2 y 1 es el punto 4), o un LM324: con LED es el punto 2 y sin LED el punto 3.' })));
  const n = [c1 && 1, c2 && 2, c3 && 3, c4 && 4].filter(Boolean); $('#chkh').textContent = n.length === 1 ? `Chequeo contra el esquema del punto ${n[0]}` : 'Chequeo contra el esquema';
  badge($('#chkb'), all ? `${ok}/${all}` : '', all ? ok === all ? 'ok' : 'bad' : '');
  checkSummary = { ok, all, n }; const pill = $('#chkpill'); pill.hidden = !all; pill.classList.toggle('bad', ok !== all); $('#chkpt').textContent = all ? `${ok}/${all}` : '';
  pill.title = all ? `Chequeo contra el esquema${n.length === 1 ? ' del punto ' + n[0] : ''}: ${ok} de ${all} bien` : '';
  // pines del chip
  const chips = st.comps.filter(k => k.type === 'chip'), pt = $('#pinsT'); pt.replaceChildren();
  if (!chips.length) pt.append(el('p', { class: 'mute', text: 'Todavía no hay chip.' }));
  // dos tablas por chip, como el chip mismo: pines 1 a 7 de un lado y 14 a 8 enfrente (pin 1 frente al 14)
  const PH = [['Pin'], ['Función'], ['Hueco y fila'], ['Voltaje', 'num'], ['Conectado con']];
  for (const k of chips) {
    const row = p => { const oth = sim.pins.filter(q => q.net === p.net && q !== p && q.kind !== 'wire').map(q => q.label); return [[String(p.pin), 'pn'], [CHIPS[k.kind].fn[p.pin]], [`${holeLabel(p.h, st)} · ${nodeName(nodeOf(p.h, st), st)}`], [fV(sim.volt[p.net]), 'num'], [oth.length ? oth.join(', ') : el('span', { class: 'mute', text: 'nada' })]] }, ps = sim.pins.filter(p => p.k === k), h = ps.length / 2;
    const ladoA = ps.filter(p => p.pin <= h).sort((a, b) => a.pin - b.pin), ladoB = ps.filter(p => p.pin > h).sort((a, b) => b.pin - a.pin);
    pt.append(el('div', { class: 'pinsg' }, table(PH, ladoA.map(row), `${k.name} · ${k.kind} · pines 1 a ${h}`), table(PH, ladoB.map(row), `pines ${2 * h} a ${h + 1} (enfrente)`)))
  }
  // nodos
  const nets = sim.nets.map(n => ({ n, ...netInfo(n) })).filter(x => x.mem.length).sort((a, b) => { const c = x => { const m = /fila (\d+)/.exec(nodeName(x.ph.find(p => /:S\d/.test(p)) || '', st)); return m ? +m[1] : x.ph.some(p => TERMS.includes(p)) ? -1 : 0 }; return c(a) - c(b) });
  const nt = $('#netsT'); nt.replaceChildren(nets.length ? table([['Filas, buses y bornes unidos'], ['Voltaje', 'num'], ['Qué tiene conectado']], nets.map(x => [[x.ph.map(p => nodeName(p, st)).join(' + ') + (x.n === sim.ref && sim.refT ? ' (GND)' : '')], [fV(sim.volt[x.n]), 'num'], [x.mem.join(', ')]])) : el('p', { class: 'mute', text: 'Nada conectado todavía.' }));
  // guardar y notas
  if (document.activeElement !== $('#json')) $('#json').value = JSON.stringify(st);
  if (document.activeElement !== $('#notes')) $('#notes').value = st.notes || '';
  const nb2 = st.boards.length; $('#sbn').textContent = `${nb2} placa${nb2 > 1 ? 's' : ''} · ${st.comps.length} pieza${st.comps.length === 1 ? '' : 's'}`
}

/* ---------- barra de acciones de la pieza y editor ---------- */
export function act(a) {
  if (a === 'brot' && A.selBoard) return rotateB(A.selBoard);
  if (a === 'bdel' && A.selBoard) return deleteBoard(A.selBoard);
  if (!A.msel.size) return; if (a === 'del') return delSel();
  const st = A.st;
  if (a === 'dup' && A.msel.size > 1) { const l = selList(), c = dupGroup(l); if (!c) return setStatus('No hay espacio al lado para copiar el grupo completo.', 'bad'); push(); for (const n of c) { n.id = st.seq++; n.name = autoName(n, st.comps); st.comps.push(n) } setSel(c); render(); return setStatus(`${c.length} piezas copiadas al lado, con las mismas posiciones entre ellas.`) }
  if (a === 'front' || a === 'back') { const zs = st.comps.map(k => k.z || 0), l = selList(); push(); for (const k of l) k.z = a === 'front' ? Math.max(...zs) + 1 : Math.min(...zs) - 1; render(); return setStatus(a === 'front' ? 'Traído al frente.' : 'Enviado atrás.') }
  const sel = A.sel; if (!sel) return;
  if (a === 'edit') { const f = $('#ed'); return f.hidden || +f.dataset.id !== sel.id ? openEd() : (f.hidden = true) }
  if (a === 'rot') { const n = rotated(sel); if (!n) return setStatus(sel.legs?.some(h => TERMS.includes(h)) ? 'Un cable que llega a la fuente no se gira: arrastra la punta para moverla.' : 'Girada no cabe ahí. Muévela primero arrastrándola.', 'bad'); push(); delete sel.pts; Object.assign(sel, n) }
  if (a === 'swap') { if (sel.type === 'chip') return; push(); sel.legs = [...sel.legs].reverse(); if (sel.pts) sel.pts = sel.pts.slice().reverse().map(([t, n]) => [+(1 - t).toFixed(4), +(-n).toFixed(4)]) }
  if (a === 'shape') { if (sel.type !== 'wire') return; push(); sel.shape = sel.shape === 'recta' ? 'curva' : 'recta' }
  if (a === 'snap') { if (sel.type !== 'wire') return; if (!sel.pts || !sel.pts.length) return setStatus(`${sel.name} no tiene puntos de forma: arrastra la agarradera de la mitad para crear uno.`); push(); const old = A.wire.snap; A.wire.snap = 'huecos'; snapWire(sel); A.wire.snap = old; if (!sel.pts.length) delete sel.pts }
  if (a === 'dup') { const c = dupGroup([sel]); if (!c) return setStatus('No hay espacio al lado para la copia.', 'bad'); push(); const n = c[0]; n.id = st.seq++; n.name = autoName(n, st.comps); st.comps.push(n); setSel([n]) }
  render(); prompt()
}
function placeCtx() {
  const c = $('#ctx'), f = $('#ed'), sel = A.sel; if (!sel || +f.dataset.id !== sel.id) f.hidden = true;
  const b = A.tool === 'sel' && !A.msel.size && A.selBoard;
  if ((!A.msel.size && !b) || A.tool !== 'sel') { c.hidden = true; return }
  const one = !!sel, show = (a, v) => { c.querySelector(`[data-a=${a}]`).hidden = !v };
  for (const a of ['rot', 'dup', 'swap', 'shape', 'snap', 'front', 'back', 'edit', 'del']) show(a, !b);
  show('brot', b); show('bdel', b);
  if (!b) {
    c.querySelector('[data-a=rot]').textContent = sel?.type === 'chip' ? 'Girar 180°' : 'Girar 90°'; show('rot', one); show('edit', one);
    show('swap', one && sel.type !== 'chip'); show('shape', one && sel.type === 'wire'); show('snap', one && sel.type === 'wire' && !!(sel.pts && sel.pts.length)); if (one && sel.type === 'wire') c.querySelector('[data-a=shape]').textContent = sel.shape === 'recta' ? 'Forma: curva' : 'Forma: recta';
    c.querySelector('[data-a=dup]').textContent = one ? 'Duplicar' : `Duplicar ${A.msel.size}`; c.querySelector('[data-a=del]').textContent = one ? 'Borrar' : `Borrar ${A.msel.size}`
  }
  c.hidden = false
}
const LEGN = { res: ['Pata 1', 'Pata 2'], cap: ['Pata 1', 'Pata 2'], led: ['Pata larga (+)', 'Pata corta (−)'], pot: ['Extremo 1', 'Cursor (medio)', 'Extremo 3'], wire: ['Punta 1', 'Punta 2'] };
function field(label, input) { return el('label', {}, label, input) }
export function openEd() {
  const k = A.sel, f = $('#ed'), st = A.st; if (!k) return; f.dataset.id = k.id; f.replaceChildren();
  const inp = (id, v, extra = {}) => { const i = el('input', { id, ...extra }); i.value = v; return i };
  f.append(field('Nombre', inp('e-n', k.name, { maxlength: 12 })));
  if (k.type === 'res' || k.type === 'pot') f.append(field('Valor', inp('e-v', inTxt(k.r))));
  if (k.type === 'cap') f.append(field('Valor (104, 103, 10n, 1u)', inp('e-cv', capCode(capOf(k)))));
  if (k.type === 'wire') { const s = el('select', { id: 'e-c' }); for (const [c, n] of Object.entries(WCOL)) { const o = el('option', { value: c, text: n }); if (c === k.color) o.selected = true; s.append(o) } f.append(field('Color', s)) }
  if (k.type === 'chip') {
    const s = el('select', { id: 'e-b' }); for (const b of st.boards) { const o = el('option', { value: b.id, text: `${b.id} · ${BOARD_TYPES[b.type].name}` }); if (b.id === k.b) o.selected = true; s.append(o) } f.append(field('Placa', s));
    f.append(field('Columna del pin 1', inp('e-col', k.flip ? k.c + CHIPS[k.kind].n / 2 - 1 : k.c, { type: 'number', min: 1, max: 200 })));
    const m = el('select', { id: 'e-f' }, el('option', { value: '0', text: 'a la izquierda' }), el('option', { value: '1', text: 'a la derecha' })); m.value = k.flip ? '1' : '0'; f.append(field('Muesca', m))
  } else k.legs.forEach((g, i) => f.append(field(LEGN[k.type][i], inp('e-l' + i, st.boards.length > 1 || isTerm(g) ? g : g.split(':')[1], { placeholder: st.boards.length > 1 ? 'ej. B1:b35, B2:tp12 o CH1+' : 'ej. b35, tp12 o CH1+' }))));
  f.append(el('div', { class: 'full' }, el('span', { class: 'msg', id: 'e-m' }), el('button', { type: 'button', id: 'e-x', text: 'Cancelar' }), el('button', { type: 'submit', class: 'on', text: 'Aplicar' })));
  f.hidden = false; placeCtx(); f.querySelector('input')?.focus()
}
function submitEd(e) {
  e.preventDefault(); const k = A.sel, f = $('#ed'), m = $('#e-m'), st = A.st; if (!k) return; const n = JSON.parse(JSON.stringify(k));
  const nm = $('#e-n').value.trim(); if (!nm) return m.textContent = 'Ponle un nombre.'; if (!/^[\p{L}\p{N} _.+\-()#/]{1,12}$/u.test(nm)) return m.textContent = 'El nombre lleva letras, números, espacios y . _ + - ( ) # /, hasta 12.';
  if (st.comps.some(c => c !== k && c.name === nm)) return m.textContent = `Ya hay otra pieza llamada ${nm}.`; n.name = nm;
  if (k.type === 'res' || k.type === 'pot') { const r = parseR($('#e-v').value); if (!r) return m.textContent = 'No entendí el valor. Ejemplos: 33k, 2k, 820, 4k7.'; n.r = r }
  if (k.type === 'wire') n.color = $('#e-c').value;
  if (k.type === 'cap') { const c = parseC($('#e-cv').value); if (!c) return m.textContent = 'No entendí el valor. Ejemplos: 104, 103, 100n, 10n, 1u.'; n.cv = c }
  if (k.type === 'chip') { const h2 = CHIPS[k.kind].n / 2, c1 = Math.round(+$('#e-col').value), fl = $('#e-f').value === '1'; n.b = $('#e-b').value; n.c = fl ? c1 - (h2 - 1) : c1; n.flip = fl; if (n.b !== k.b) { const d = BOARD_TYPES[st.boards.find(b => b.id === n.b).type]; if (d.kind === 'breadboard') { n.top = 'e'; n.bot = 'f' } else { n.top = 'h'; n.bot = 'k' } } if (!chipLegs(n).every(h => validHole(h, st))) return m.textContent = 'El chip no cabe con el pin 1 en esa columna.' }
  else {
    const first = st.boards[0].id, L = k.legs.map((_, i) => { const v = $('#e-l' + i).value.trim(), t = TERMS.find(x => x.toLowerCase() === v.toLowerCase()); if (t) return t; const s = v.replace(/^b(\d+):/i, 'B$1:'); return s.includes(':') ? s.split(':')[0] + ':' + s.split(':')[1].toLowerCase() : ((k.legs[i].includes(':') ? k.legs[i].split(':')[0] : first) + ':' + s.toLowerCase()) });
    const bad = L.findIndex(h => !validHole(h, st)); if (bad >= 0) return m.textContent = `"${$('#e-l' + bad).value.trim()}" no es un hueco. Usa letra y fila (b35), un bus (tp12, tn12, bn12, bp12), la placa delante si hay varias (B2:b35) o un borne (CH1+, 5V-, GEN+).`;
    if (k.type !== 'wire' && L.some(h => TERMS.includes(h))) return m.textContent = 'A los bornes solo llegan cables.';
    if (new Set(L).size < L.length) return m.textContent = 'Dos patas no pueden ir en el mismo hueco.'; n.legs = L
  }
  push(); Object.assign(k, n); f.hidden = true; render(); setStatus(`${k.name} modificado.`)
}
function delSel() { if (!A.msel.size) return setStatus('Primero toca la pieza que quieres borrar (con Seleccionar).', 'bad'); const n = A.msel.size, nm = A.sel?.name; push(); A.st.comps = A.st.comps.filter(k => !A.msel.has(k.id)); clearSel(); render(); setStatus(n > 1 ? `${n} piezas borradas. Deshacer las recupera todas.` : `${nm} borrado. Deshacer lo recupera.`) }
export { delSel };

/* ---------- lista de piezas ---------- */
const TYPEN = { wire: 'Cables', res: 'Resistencias', led: 'LED', cap: 'Capacitores', pot: 'Potenciómetros', chip: 'Chips' };
function renderList() {
  const ord = { chip: 0, pot: 1, res: 2, led: 3, cap: 4, wire: 5 }, box = $('#plistp'), top = box.scrollTop, st = A.st, n = st.comps.length, m = A.msel.size; $('#pcount').textContent = n;
  box.replaceChildren();
  if (!n) { box.append(el('p', { class: 'mute', text: 'Todavía no hay piezas.' })); return }
  const all = el('input', { type: 'checkbox', id: 'pall' }); all.checked = m && m === n; all.indeterminate = m > 0 && m < n;
  const types = Object.keys(TYPEN).filter(t => st.comps.some(k => k.type === t));
  box.append(el('div', { class: 'plh' },
    el('div', { class: 'plr' }, el('label', { class: 'ck pc' }, all, ' Seleccionar todo'), el('span', { class: 'mute', text: `${m} seleccionada${m === 1 ? '' : 's'}` })),
    el('div', { class: 'plr' }, ...types.map(t => el('button', { class: 'pf', 'data-t': t, title: 'Marcar o desmarcar todos', text: TYPEN[t] }))),
    el('div', { class: 'plr' }, el('button', { id: 'pdel', class: 'x', disabled: !m, text: 'Borrar seleccionadas' }), el('button', { id: 'pnone', disabled: !m, text: 'Quitar selección' }))));
  for (const k of [...st.comps].sort((a, b) => ord[a.type] - ord[b.type] || a.name.localeCompare(b.name, 'es', { numeric: true }))) {
    const cb = el('input', { type: 'checkbox', 'aria-label': `Marcar ${k.name}` }); cb.checked = A.msel.has(k.id);
    box.append(el('div', { class: 'pi' + (A.msel.has(k.id) ? ' on' : ''), 'data-id': k.id }, el('label', { class: 'pc' }, cb), el('button', { class: 'pk', text: `${k.name} · ${descOf(k)}` }), el('button', { class: 'pe', 'aria-label': `Editar ${k.name}`, title: 'Editar', text: '✎' }), el('button', { class: 'px', 'aria-label': `Borrar ${k.name}`, title: 'Borrar', text: '✕' })))
  }
  box.scrollTop = top
}
function initList(setTool) {
  $('#plistp').addEventListener('click', e => {
    const t = e.target, st = A.st;
    if (t.id === 'pall') { if (t.checked) setSel(st.comps); else clearSel(); render(); return prompt() }
    if (t.closest('#pdel')) return delSel();
    if (t.closest('#pnone')) { clearSel(); render(); return prompt() }
    const pf = t.closest('.pf'); if (pf) { const of = st.comps.filter(k => k.type === pf.dataset.t), allIn = of.every(k => A.msel.has(k.id)); for (const k of of) allIn ? A.msel.delete(k.id) : A.msel.add(k.id); const l = selList(); A.sel = l.length === 1 ? l[0] : null; render(); return prompt() }
    const row = t.closest('.pi'); if (!row) return; const k = st.comps.find(c => c.id === +row.dataset.id); if (!k) return;
    if (t.matches('input[type=checkbox]')) { if (A.tool !== 'sel') setTool('sel'); t.checked ? A.msel.add(k.id) : A.msel.delete(k.id); const l = selList(); A.sel = l.length === 1 ? l[0] : null; render(); return prompt() }
    if (t.closest('.pc')) return;
    if (t.closest('.px')) { push(); st.comps = st.comps.filter(c => c !== k); A.msel.delete(k.id); if (A.sel === k) A.sel = null; render(); return setStatus(`${k.name} borrado. Deshacer lo recupera.`) }
    if (A.tool !== 'sel') setTool('sel'); setSel([k]); render(); prompt(); if (t.closest('.pe')) { $('#plist').open = false; openEd() }
  })
}

/* ---------- guardar y cargar ---------- */
export function loadJSON(intoNew) {
  const txt = $('#json').value, msg = $('#jmsg'), say = (t, bad) => { msg.textContent = t; msg.className = 'note' + (bad ? ' bad' : '') };
  if (txt.length > LIMITS.json) return say(`El texto pasa de ${LIMITS.json / 1e6} MB: no se carga.`, true);
  let o; try { o = JSON.parse(txt) } catch (e) { return say('Ese texto no es JSON válido: revisa que esté completo (llaves, comillas y comas).', true) }
  const why = r => r.length ? ` Se descartaron ${r.length}: ${r.slice(0, 6).join('; ')}${r.length > 6 ? '; …' : ''}.` : '';
  if (o && typeof o === 'object' && Array.isArray(o.tabs)) {
    const list = o.tabs.filter(t => t && typeof t === 'object' && !Array.isArray(t)).slice(0, LIMITS.tabs - A.tabs.length);
    if (!list.length) return say(A.tabs.length >= LIMITS.tabs ? `Ya hay ${LIMITS.tabs} pestañas abiertas.` : 'Ese texto no trae pestañas válidas.', true);
    const rep = list.map(t => sanitizeReport(t.st && typeof t.st === 'object' ? t.st : t)), rej = rep.flatMap((r, i) => r.rejected.map(x => `pestaña ${i + 1}, ${x}`));
    syncOut(); const first = A.tabs.length; list.forEach((t, i) => A.tabs.push(mkTab(uniq(typeof t.name === 'string' ? t.name : 'Montaje cargado'), rep[i].st, t.sc))); A.cur = first; syncIn(); renderTabs(); render(); prompt();
    return say(`Cargadas ${list.length} pestañas nuevas.${why(rej)}`, rej.length > 0)
  }
  if (!o || typeof o !== 'object' || Array.isArray(o) || !Array.isArray(o.comps)) return say('Ese texto no es un montaje: falta la lista "comps" con las piezas (mira el formato en el README).', true);
  const { st: s, rejected } = sanitizeReport(o);
  if (intoNew) { if (openTab('Montaje cargado', s)) say(`Cargado en la pestaña ${A.tabs[A.cur].name}: ${s.comps.length} piezas en ${s.boards.length} placa${s.boards.length > 1 ? 's' : ''}.${why(rejected)}`, rejected.length > 0); return }
  push(); A.st = s; clearSel(); A.pend = []; $('#split').checked = !!s.split; emit('probes'); render(); prompt();
  say(`Cargado en esta pestaña: ${s.comps.length} piezas en ${s.boards.length} placa${s.boards.length > 1 ? 's' : ''}. Deshacer vuelve al montaje anterior.${why(rejected)}`, rejected.length > 0)
}

export function initInfo(setTool) {
  $('#ctx').addEventListener('click', e => { const a = e.target.closest('[data-a]')?.dataset.a; if (a) act(a) });
  $('#ed').addEventListener('click', e => { if (e.target.id === 'e-x') $('#ed').hidden = true });
  $('#ed').addEventListener('submit', submitEd);
  initList(setTool);
  $('#copyc').addEventListener('click', () => copyTxt($('#conn').value, $('#conn'), $('#cmsg')));
  $('#copy').addEventListener('click', () => copyTxt(JSON.stringify(A.st), $('#json'), $('#jmsg')));
  $('#copyall').addEventListener('click', () => copyTxt(JSON.stringify(allTabsJSON()), $('#json'), $('#jmsg')));
  $('#load').addEventListener('click', () => loadJSON(false)); $('#loadnew').addEventListener('click', () => loadJSON(true));
  let nt = 0; $('#notes').addEventListener('input', e => { clearTimeout(nt); nt = setTimeout(() => { const v = cleanText(e.target.value, LIMITS.notes); if ((A.st.notes || '') === v) return; push(); if (v) A.st.notes = v; else delete A.st.notes; render() }, 400) });
}
export function afterRenderInfo() { renderPanes(); placeCtx(); renderList() }
export { tabName };
