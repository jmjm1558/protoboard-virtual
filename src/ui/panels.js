// Paneles flotantes y preferencias de la interfaz: tema, qué paneles se ven, modo enfoque, posición y
// pliegue de los instrumentos, panel inferior, biblioteca (con buscador), menú del cable y teclado.
// Todo se recuerda en localStorage "proto-ui-v1".
import { A, $, $$, el, ico, render, prompt, setStatus, clearSel, emit, on } from './app.js';
import { CATALOG, BOARD_TYPES, CHIPS, WCOL, BANDS, CN, fmtR, parseR, inTxt, sanitize } from '../core/index.js';
import * as EX from '../core/examples.js';
import { setTool, probeTool, cancelProbes, addBoardType, fitView, zoomAt, undo, setSpace, applyView, setNames } from './mesa.js';
import { act, delSel } from './info.js';
import { openTab, syncOut, switchTab, renderTabs } from './tabs.js';
import { autoset } from './scope.js';

const UKEY = 'proto-ui-v1', PANELS = ['lib', 'inst', 'tools', 'mini', 'bottom', 'status'];
const defPrefs = () => ({ theme: 'system', show: { lib: true, inst: true, tools: true, mini: true, bottom: true, status: true }, focus: false, pos: {}, col: {}, bh: 230, bt: 'chk', bcol: false, libcol: {}, wire: { color: '#13894f', auto: true, shape: 'recta', snap: 'huecos' }, names: true });
export let prefs = defPrefs();
function loadPrefs() {
  try {
    const o = JSON.parse(localStorage.getItem(UKEY) || 'null'); if (!o || typeof o !== 'object') return; const d = defPrefs();
    prefs.theme = ['system', 'light', 'dark'].includes(o.theme) ? o.theme : d.theme; prefs.focus = !!o.focus;
    for (const k of PANELS) prefs.show[k] = typeof o.show?.[k] === 'boolean' ? o.show[k] : d.show[k];
    for (const [k, v] of Object.entries(o.pos || {})) if (/^[a-z]{2,4}$/.test(k) && Array.isArray(v) && v.length === 2 && v.every(Number.isFinite)) prefs.pos[k] = v;
    for (const [k, v] of Object.entries(o.col || {})) if (/^[a-z]{2,4}$/.test(k)) prefs.col[k] = !!v;
    for (const [k, v] of Object.entries(o.libcol || {})) if (/^[a-z]{1,8}$/.test(k)) prefs.libcol[k] = !!v;
    prefs.bh = Number.isFinite(o.bh) ? Math.max(90, Math.min(700, o.bh)) : d.bh; prefs.bt = ['conn', 'chk', 'pins', 'warn', 'exp'].includes(o.bt) ? o.bt : d.bt; prefs.bcol = !!o.bcol;
    const w = o.wire || {}; prefs.wire = { color: WCOL[w.color] ? w.color : d.wire.color, auto: typeof w.auto === 'boolean' ? w.auto : true, shape: w.shape === 'curva' ? 'curva' : 'recta', mode: w.mode === 'pencil' ? 'pencil' : 'wire', snap: w.snap === 'libre' ? 'libre' : 'huecos' }; prefs.names = o.names !== false
  } catch (e) { }
}
export function savePrefs() { prefs.wire = { ...A.wire }; prefs.names = A.names; try { localStorage.setItem(UKEY, JSON.stringify(prefs)) } catch (e) { } }

/* ---------- tema, paneles visibles y modo enfoque ---------- */
function applyTheme() { document.documentElement.dataset.theme = prefs.theme; $$('[data-theme-set]').forEach(b => { const on = b.dataset.themeSet === prefs.theme; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false') }) }
const narrow = () => matchMedia('(max-width: 760px)').matches;
function applyShow() {
  const app = $('#app'), f = prefs.focus; app.classList.toggle('focus-on', f); $('#unfocus').hidden = !f;
  const vis = k => !f && prefs.show[k];
  $('#lib').hidden = narrow() ? !sheet.lib : !vis('lib'); $('#inst').hidden = narrow() ? !sheet.inst : !vis('inst');
  $('#tb').hidden = !vis('tools'); $('#mini').hidden = narrow() || !vis('mini'); $('#bottom').hidden = !vis('bottom'); $('#statusbar').hidden = !vis('status');
  $('#hdr').hidden = f; $('#stwrap').hidden = f;
  $('#lib').classList.toggle('sheet', narrow()); $('#inst').classList.toggle('sheet', narrow());
  $$('[data-show]').forEach(c => { c.checked = !!prefs.show[c.dataset.show] });
  $('#libtg').classList.toggle('on', sheet.lib); $('#insttg').classList.toggle('on', sheet.inst);
  // en pantalla ancha, si la biblioteca o los instrumentos están escondidos, su botón queda en la barra para volver a abrirlos
  $('#libtg').classList.toggle('showd', !narrow() && !vis('lib')); $('#insttg').classList.toggle('showd', !narrow() && !vis('inst'));
  $('#bottom').classList.toggle('col', prefs.bcol); $('#bottom').style.setProperty('--bh', prefs.bh + 'px');
  placePanels(); emit('layout')
}
const sheet = { lib: false, inst: false };
export function setFocus(v) { prefs.focus = v; savePrefs(); applyShow(); setStatus(v ? 'Modo enfoque: solo la mesa. F o el botón de arriba lo quita.' : 'Paneles de vuelta.') }

/* ---------- instrumentos: plegables y movibles ---------- */
function placePanels() {
  for (const p of $$('#inst .panel')) {
    const id = p.dataset.panel, xy = prefs.pos[id], col = !!prefs.col[id]; p.classList.toggle('col', col); p.querySelector('.pcol').innerHTML = ico('chev', 'sm'); p.querySelector('.pcol').setAttribute('aria-expanded', col ? 'false' : 'true');
    if (xy && !narrow()) { p.classList.add('free'); const ws = $('#ws').getBoundingClientRect(); p.style.left = Math.max(0, Math.min(ws.width - 120, xy[0])) + 'px'; p.style.top = Math.max(0, Math.min(ws.height - 40, xy[1])) + 'px' } else { p.classList.remove('free'); p.style.left = p.style.top = '' }
  }
}
function initPanelsDrag() {
  $('#inst').addEventListener('click', e => { const b = e.target.closest('.pcol'); if (!b) return; const id = b.closest('.panel').dataset.panel; prefs.col[id] = !prefs.col[id]; savePrefs(); placePanels() });
  $('#inst').addEventListener('pointerdown', e => {
    const g = e.target.closest('.ph'); if (!g || e.target.closest('button') || narrow()) return; const p = g.closest('.panel'), ws = $('#ws').getBoundingClientRect(), r = p.getBoundingClientRect();
    const d = { dx: e.clientX - r.left, dy: e.clientY - r.top, mv: false, sx: e.clientX, sy: e.clientY }; e.preventDefault();
    const mv = ev => { if (!d.mv && Math.hypot(ev.clientX - d.sx, ev.clientY - d.sy) < 4) return; if (!d.mv) { d.mv = true; p.classList.add('free', 'dragging'); $('#ws').append(p) } p.style.left = Math.max(0, Math.min(ws.width - 120, ev.clientX - ws.left - d.dx)) + 'px'; p.style.top = Math.max(0, Math.min(ws.height - 40, ev.clientY - ws.top - d.dy)) + 'px' };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); if (!d.mv) return; p.classList.remove('dragging'); prefs.pos[p.dataset.panel] = [parseFloat(p.style.left), parseFloat(p.style.top)]; savePrefs() };
    addEventListener('pointermove', mv); addEventListener('pointerup', up)
  });
}
function resetPanels() { prefs.pos = {}; prefs.col = {}; prefs.show = defPrefs().show; const inst = $('#inst'); for (const id of ['osc', 'src', 'mm', 'pots']) inst.append($('#p-' + id)); savePrefs(); applyShow(); setStatus('Paneles en su lugar.') }

/* ---------- panel inferior ---------- */
function setBottomTab(t) { prefs.bt = t; $$('[data-bt]').forEach(b => { const on = b.dataset.bt === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false') }); $$('[data-bp]').forEach(p => { p.hidden = p.dataset.bp !== t }); savePrefs() }
export function openBottom(t) { prefs.show.bottom = true; prefs.bcol = false; if (prefs.focus) prefs.focus = false; setBottomTab(t); applyShow() }
function initBottom() {
  $('.btabs').addEventListener('click', e => { const b = e.target.closest('[data-bt]'); if (b) { if (prefs.bcol) { prefs.bcol = false; applyShow() } setBottomTab(b.dataset.bt) } });
  $('#bcol').addEventListener('click', () => { prefs.bcol = !prefs.bcol; savePrefs(); applyShow() });
  $('#bresize').addEventListener('pointerdown', e => {
    e.preventDefault(); const y0 = e.clientY, h0 = prefs.bh, mv = ev => { prefs.bh = Math.max(90, Math.min(innerHeight * .7, h0 + y0 - ev.clientY)); $('#bottom').style.setProperty('--bh', prefs.bh + 'px') }, up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); savePrefs(); emit('layout') };
    addEventListener('pointermove', mv); addEventListener('pointerup', up)
  });
  setBottomTab(prefs.bt)
}

/* ---------- biblioteca ---------- */
const MUL = [...CN.slice(0, 7).map((n, i) => [n, 10 ** i, BANDS[i]]), ['dorado', .1, '#c9a227'], ['plateado', .01, '#b8bcc2']];
const TOL = [['dorado', '±5 %', '#c9a227'], ['plateado', '±10 %', '#b8bcc2']];
const mulTxt = m => m >= 1e6 ? '× ' + m / 1e6 + ' M' : m >= 1e3 ? '× ' + m / 1e3 + ' k' : '× ' + m;
const opts = (s, list) => { for (const [v, t] of list) s.append(el('option', { value: v, text: t })); return s };
function colorPicker() {
  const sel = (id, list) => opts(el('select', { id }), list);
  const c = el('div', { class: 'popc ccp' }, el('label', {}, '1ª banda', sel('b1', CN.slice(1).map((n, i) => [i + 1, `${n} (${i + 1})`]))), el('label', {}, '2ª banda', sel('b2', CN.map((n, i) => [i, `${n} (${i})`]))),
    el('label', {}, 'Multiplicador', sel('bm', MUL.map(([n, m], i) => [i, `${n} (${mulTxt(m)})`]))), el('label', {}, 'Tolerancia', sel('bt', TOL.map(([n, t], i) => [i, `${n} (${t})`]))));
  const pv = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); pv.id = 'bprev'; pv.setAttribute('viewBox', '-60 -16 120 32'); pv.setAttribute('width', '200'); pv.setAttribute('height', '54'); pv.setAttribute('aria-hidden', 'true');
  c.append(pv, el('div', { id: 'bval' }), el('p', { class: 'mute small', id: 'bnote', text: 'Lee las bandas empezando por el lado opuesto a la dorada o plateada.' }));
  return el('details', { class: 'pop', id: 'cc' }, el('summary', { class: 'btn small', text: 'Por colores' }), c)
}
const colsOf = () => [BANDS[+$('#b1').value], BANDS[+$('#b2').value], MUL[+$('#bm').value][2], TOL[+$('#bt').value][2]];
function paintBands() {
  const c = colsOf(), light = x => ['#fff', '#f2d100', '#e6b800', '#c9a227', '#b8bcc2', '#888', '#f07c1b'].includes(x);
  ['#b1', '#b2', '#bm', '#bt'].forEach((id, i) => { const e = $(id); e.style.background = c[i]; e.style.color = light(c[i]) ? '#111' : '#fff' });
  $('#bprev').innerHTML = `<line x1="-58" x2="58" y1="0" y2="0" stroke="#b8bcc2" stroke-width="3"/><rect x="-36" y="-11" width="72" height="22" rx="9" fill="#d9c39a" stroke="#9c8660"/>${c.map((x, i) => `<rect x="${[-26, -15, -4, 20][i]}" y="-11" width="6" height="22" fill="${x}"/>`).join('')}`;
  const v = (+$('#b1').value * 10 + +$('#b2').value) * MUL[+$('#bm').value][1]; $('#bval').textContent = `${fmtR(v)} ${TOL[+$('#bt').value][1]}`; return v
}
function toBands() {
  const v = parseR($('#rval').value); if (!v) return; let e = Math.floor(Math.log10(v)) - 1, d = Math.round(v / 10 ** e); if (d >= 100) { d /= 10; e++ }
  const mi = MUL.findIndex(m => Math.abs(Math.log10(m[1]) - e) < 1e-9); if (mi < 0 || d < 10) return; $('#b1').value = Math.floor(d / 10); $('#b2').value = d % 10; $('#bm').value = mi; paintBands();
  $('#bnote').textContent = Math.abs(d * 10 ** e - v) / v > 1e-3 ? 'Ese valor no cabe en 2 cifras; las bandas muestran el más cercano.' : 'Lee las bandas empezando por el lado opuesto a la dorada o plateada.'
}
const ICONS = {
  res: '<path d="M1.5 12h4.5M18 12h4.5"/><rect x="6" y="8" width="12" height="8" rx="3"/><path d="M9.5 8v8M12.5 8v8"/>', pot: '<path d="M1.5 15h4.5M18 15h4.5"/><rect x="6" y="11.5" width="12" height="7" rx="2.5"/><path d="M12 2.5v7M9.5 7l2.5 3 2.5-3"/>',
  cap: '<path d="M2 12h8M14 12h8M10 5v14M14 5v14"/>', led: '<path d="M2 13h5M15 13h7"/><path d="M7 8v10l8-5z"/><path d="M15 8v10"/><path d="M14 5l3-3M18 6l3-3"/>',
  chip: '<rect x="6" y="3" width="12" height="18" rx="1.5"/><path d="M10 3a2 2 0 0 0 4 0M3 7h3M3 12h3M3 17h3M18 7h3M18 12h3M18 17h3"/>', diode: '<path d="M2 12h6M16 12h6M8 6v12l8-6z"/><path d="M16 6v12"/>',
};
const BOARD_SW = { bb830: 'sw-bb', bb400: 'sw-bb4', perf: 'sw-perf', esp32: 'sw-esp' };
function buildLibrary() {
  const box = $('#libb'); box.replaceChildren();
  const head = (t, id) => { const b = el('button', { class: 'lcat', 'data-cat': id, 'aria-expanded': prefs.libcol[id] ? 'false' : 'true' }, el('span', { class: 'lch', text: t })); b.insertAdjacentHTML('beforeend', ico('chev', 'sm')); return b };
  const sec = (id, title, items) => { const s = el('section', { class: 'lsec' + (prefs.libcol[id] ? ' col' : ''), 'data-sec': id }, head(title, id), el('div', { class: 'litems' }, ...items)); box.append(s) };
  sec('placas', 'PLACAS', CATALOG.boards.map(b => {
    const ok = BOARD_TYPES[b.id] && b.status === 'aprobado' && ['breadboard', 'perfboard'].includes(b.kind);
    return el('button', { class: 'litem board', 'data-board-add': b.id, 'aria-disabled': ok ? null : 'true', title: b.description || '', 'data-q': `${b.name} ${b.summary || ''} ${b.id} placa` }, el('span', { class: 'bsw ' + (BOARD_SW[b.id] || 'sw-bb') }), el('span', { class: 'ln', text: b.name }), ok ? el('span', { class: 'lm', text: b.summary || '' }) : el('span', { class: 'rev', text: 'en revisión' }))
  }));
  const comps = el('div', { class: 'lcomps' }); box.append(el('span', { class: 'lhead', text: 'COMPONENTES' }), comps);
  for (const cat of CATALOG.categories) {
    const list = CATALOG.components.filter(c => c.category === cat.id); if (!list.length) continue;
    const items = list.map(c => {
      const ok = c.status === 'aprobado' && ['res', 'pot', 'cap', 'led', 'chip'].includes(c.type), tool = c.type === 'chip' ? c.kind : c.type;
      const it = el('div', { class: 'litem comp' + (ok ? '' : ' off'), 'data-q': `${c.name} ${c.summary || ''} ${c.id} ${c.package || ''} ${cat.name}` });
      const b = el('button', { class: 'lpick', 'data-tool': ok ? tool : null, 'aria-disabled': ok ? null : 'true', title: ok ? `Poner ${c.name}` : `${c.name}: en revisión, falta revisar datasheet y pines` });
      b.insertAdjacentHTML('beforeend', `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[c.type] || ICONS.chip}</svg>`);
      b.append(el('span', { class: 'ln', text: c.name }), c.summary ? el('span', { class: 'lm', text: c.summary }) : '', ok ? '' : el('span', { class: 'rev', text: 'en revisión' })); it.append(b);
      if (ok && c.value) { const id = { res: 'rval', cap: 'cval', pot: 'pval' }[c.type], inp = el('input', { id, class: 'val mono', 'aria-label': `Valor: ${c.value.hint || ''}`, title: c.value.hint || '', autocomplete: 'off' }); inp.value = c.value.default; it.append(inp); if (c.type === 'res') it.append(colorPicker()) }
      return it
    });
    if (cat.id === 'ic') items.push(el('label', { class: 'ck small flipck' }, el('input', { type: 'checkbox', id: 'flip' }), ' Muesca a la derecha'));
    const s = el('section', { class: 'lsec' + (prefs.libcol[cat.id] ? ' col' : ''), 'data-sec': cat.id }, head('', cat.id), el('div', { class: 'litems' }, ...items));
    const h = s.querySelector('.lch'); h.replaceChildren(el('span', { class: 'cdot', 'data-c': cat.id }), el('span', { text: cat.name }), el('span', { class: 'lcount', text: String(list.length) }));
    s.querySelector('.cdot').style.background = /^#[0-9a-f]{6}$/i.test(cat.dot) ? cat.dot : '#a1a1aa'; comps.append(s)
  }
  box.append(el('p', { class: 'note small', text: 'Nada entra al catálogo sin revisar su hoja de datos y sus pines. Lo que está "en revisión" se ve, pero todavía no se puede poner.' }));
  // selector por colores
  ['#b1', '#b2', '#bm', '#bt'].forEach(id => $(id).addEventListener('change', () => { const v = paintBands(); $('#rval').value = inTxt(v); if (A.tool !== 'res') setTool('res') }));
  $('#rval').addEventListener('input', toBands); $('#bt').value = 0; toBands()
}
function filterLib(q) {
  q = q.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); const box = $('#libb'); box.classList.toggle('searching', !!q); let n = 0;
  for (const it of $$('.litem', box)) { const hit = !q || it.dataset.q.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(q); it.hidden = !hit; if (hit) n++ }
  for (const s of $$('.lsec', box)) s.hidden = !!q && !$$('.litem', s).some(i => !i.hidden);
  let e = $('#lempty'); if (!e) { e = el('p', { id: 'lempty', class: 'mute small', text: 'Nada con ese nombre. Prueba LM324, 10k o protoboard.' }); box.prepend(e) } e.hidden = !q || n > 0
}
function initLibrary() {
  buildLibrary();
  $('#libb').addEventListener('click', e => {
    const cat = e.target.closest('.lcat'); if (cat) { const id = cat.dataset.cat, s = cat.closest('.lsec'); prefs.libcol[id] = !prefs.libcol[id]; s.classList.toggle('col', prefs.libcol[id]); cat.setAttribute('aria-expanded', prefs.libcol[id] ? 'false' : 'true'); savePrefs(); return }
    const ba = e.target.closest('[data-board-add]'); if (ba) { addBoardType(ba.dataset.boardAdd); if (narrow()) { sheet.lib = false; applyShow() } return }
    const pick = e.target.closest('.lpick'); if (pick) { if (!pick.dataset.tool) { const nm = pick.querySelector('.ln').textContent; return setStatus(`${nm} está en revisión: todavía no se puede poner. Falta revisar su hoja de datos y sus pines.`, 'bad') } setTool(pick.dataset.tool); if (narrow()) { sheet.lib = false; applyShow() } }
  });
  const q = $('#q'); q.addEventListener('input', () => filterLib(q.value));
  q.addEventListener('keydown', e => { if (e.key === 'Escape') { q.value = ''; filterLib(''); q.blur() } if (e.key === 'Enter') { const it = $$('#libb .litem').find(i => !i.hidden && !i.classList.contains('off') && i.getAttribute('aria-disabled') !== 'true'); it?.querySelector('.lpick')?.click(); if (it?.matches('[data-board-add]')) it.click(); q.blur() } })
}

/* ---------- menú del cable ---------- */
function initWirePop() {
  const sw = $('#swatches'); for (const [c, n] of Object.entries(WCOL)) { const b = el('button', { class: 'swb', 'data-color': c, title: n, 'aria-label': n }); b.style.setProperty('--c', c); sw.append(b) }
  const sync = () => { $$('.swb').forEach(b => b.classList.toggle('on', b.dataset.color === A.wire.color)); $$('[data-wshape]').forEach(b => b.classList.toggle('on', b.dataset.wshape === A.wire.shape)); $('#wauto').checked = A.wire.auto; $$('[data-wsnap]').forEach(b => b.classList.toggle('on', b.dataset.wsnap === A.wire.snap)) };
  $('#wirepop').addEventListener('click', e => {
    const c = e.target.closest('[data-color]'), s = e.target.closest('[data-wshape]'), m = e.target.closest('[data-wmode]'), sn = e.target.closest('[data-wsnap]');
    if (sn) A.wire.snap = sn.dataset.wsnap;
    if (c) A.wire.color = c.dataset.color; if (s) A.wire.shape = s.dataset.wshape; if (m) { A.wire.mode = m.dataset.wmode; if (A.tool !== m.dataset.wmode) setTool(m.dataset.wmode) }
    if (e.target.closest('#wpx')) $('#wirepop').hidden = true; sync(); savePrefs()
  });
  $('#wauto').addEventListener('change', e => { A.wire.auto = e.target.checked; savePrefs() });
  sync()
}

/* ---------- ejemplos ---------- */
const EXM = {
  ex1: ['Punto 1', 'EX1', 'Ejemplo del punto 1: seguidor con LM358 a ±12 V, 100 mVpp. CH1 en el pin 3 y CH2 en el pin 1. Sube la frecuencia del generador y pulsa Autoset para llenar la Tabla 1.'],
  ex2: ['Punto 2', 'EX2', 'Ejemplo del punto 2 en una pestaña nueva. Mueve el potenciómetro en su tarjeta.'],
  ex2t: ['Punto 2 triangular', 'EX2T', 'Punto 2 con la triangular de 1 Hz (0 a 5 V) en lugar del potenciómetro: los LED prenden en orden D1 a D4 y se apagan al bajar. CH1 en la entrada y CH2 en el pin 14 (D1). Sube a 100 Hz para ver los pulsos.'],
  ex3: ['Punto 3', 'EX3', 'Ejemplo del punto 3: etapa A (no inversora), B (inversora con V2 del potenciómetro) y C (sumador). CH1 en V1 y CH2 en Vout. Ajusta RV1 hasta que el cursor marque 0.500 V con RIN conectada.'],
  ex4: ['Punto 4', 'EX4', 'Ejemplo del punto 4: integrador con LM358, R = 10 kΩ, C = 10 nF y Rp = 100 kΩ. Cuadrada de 2 Vpp a 1 kHz: la salida es una triangular de unos 4.9 Vpp. CH1 en la entrada y CH2 en la salida.'],
};
// la Práctica 6 completa: los puntos 1 a 4 en orden, cada uno en su pestaña, y queda abierto el punto 1.
// Con fresh (primera visita, sin nada guardado) la pestaña vacía del arranque se quita.
export function openPractice6(fresh) {
  const start = A.tabs.length; let n = 0;
  for (const id of ['ex1', 'ex2', 'ex3', 'ex4']) { const len = A.tabs.length; openEx(id); if (A.tabs.length > len) n++ }
  if (!n) return;
  let first = start;
  if (fresh && start === 1 && !A.tabs[0].st.comps.length) { syncOut(); A.tabs.splice(0, 1); A.cur--; first = 0 }
  switchTab(first); renderTabs(); fitView(); setStatus(EXM.ex1[2])
}
function openEx(id) { const [name, key, msg] = EXM[id]; $('#exs').open = false; if (!openTab(name, sanitize(EX[key]), msg, EX.EXSC[key])) return; fitView(); if (EX.EXSC[key]) { autoset(true); setStatus(msg) } }

/* ---------- popovers: se ubican al abrir, dentro de la ventana; uno abierto a la vez ---------- */
function placePop(d) { const c = d.querySelector('.popc'), r = d.querySelector('summary').getBoundingClientRect(); c.style.maxHeight = Math.max(160, Math.min(560, innerHeight - r.bottom - 16)) + 'px'; const w = c.offsetWidth; c.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px'; c.style.top = (r.bottom + 6) + 'px'; d.classList.add('placed') }
function initPops() {
  document.addEventListener('toggle', e => { const d = e.target; if (!d.matches?.('details.pop')) return; if (d.open) { $$('details.pop[open]').forEach(o => { if (o !== d && !o.contains(d)) o.open = false }); placePop(d) } else d.classList.remove('placed') }, true);
  const rePop = () => $$('details.pop[open]').forEach(placePop); addEventListener('resize', rePop);
  // un clic afuera cierra; si el clic re-dibujó la lista, su botón ya no está en la página y no cuenta como afuera
  document.addEventListener('click', e => { if (!e.target.isConnected) return; for (const d of $$('details.pop[open]')) { if (d.contains(e.target)) continue; if (d.id === 'plist' && e.target.closest('#ctx,#board,#ed,#status')) continue; d.open = false } });
}

/* ---------- teclado ---------- */
function initKeys() {
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); if (prefs.focus) setFocus(false); if (narrow()) { sheet.lib = true; sheet.inst = false } else prefs.show.lib = true; applyShow(); $('#q').focus(); $('#q').select(); return }
    if (e.target.matches('input,textarea,select')) return;
    if (e.key === ' ' && !e.repeat) { setSpace(true); e.preventDefault(); return }
    if (e.key === 'Escape') { if (cancelProbes()) return; A.pend = []; A.joinFirst = null; $$('details.pop[open]').forEach(d => d.open = false); $('#hmenu').hidden = true; $('#wirepop').hidden = true; if (A.tool !== 'sel') return setTool('sel'); clearSel(); render(); prompt(); return }
    if ((e.key === 'Delete' || e.key === 'Backspace') && A.msel.size) { e.preventDefault(); delSel(); return }
    if ((e.key === 'Delete' || e.key === 'Backspace') && A.selBoard) { e.preventDefault(); act('bdel'); return }
    if (e.ctrlKey || e.metaKey) { if (e.key === 'z' || e.key === 'Z') { e.preventDefault(); undo() } if (e.key === 'd' && A.msel.size) { e.preventDefault(); act('dup') } return }
    if (e.altKey) return;
    if ((e.key === 'r' || e.key === 'R') && (A.sel || A.selBoard)) return act(A.sel ? 'rot' : 'brot');
    if (e.key === 'f' || e.key === 'F') return setFocus(!prefs.focus);
    if (e.key === 'n' || e.key === 'N') return setNames(!A.names);
    if (e.key === '+' || e.key === '=') return zoomAt(1.2); if (e.key === '-') return zoomAt(1 / 1.2); if (e.key === '0') return fitView();
    const T = { v: 'sel', c: 'wire', l: 'pencil', h: 'pan', s: 'probes' }[e.key]; if (T) { if (T === 'probes') probeTool('both'); else setTool(T) }
  });
  document.addEventListener('keyup', e => { if (e.key === ' ') setSpace(false) });
}

export function initPanels() {
  loadPrefs(); A.wire = { ...prefs.wire }; applyTheme(); A.names = prefs.names !== false; $('#board').classList.toggle('names-off', !A.names); $('#namesck').checked = A.names;
  $('#namesck').addEventListener('change', e => setNames(e.target.checked));
  on('names', () => { $('#namesck').checked = A.names; savePrefs(); setStatus(A.names ? 'Nombres visibles.' : 'Nombres escondidos. La flechita de la placa o la tecla N los vuelve a mostrar.') });
  $$('[data-theme-set]').forEach(b => b.addEventListener('click', () => { prefs.theme = b.dataset.themeSet; savePrefs(); applyTheme() }));
  $$('[data-show]').forEach(c => c.addEventListener('change', () => { prefs.show[c.dataset.show] = c.checked; savePrefs(); applyShow() }));
  $$('[data-hide]').forEach(b => b.addEventListener('click', () => { const k = b.dataset.hide; if (narrow()) sheet[k] = false; else prefs.show[k] = false; savePrefs(); applyShow() }));
  $('#focusb').addEventListener('click', () => { $('#viewm').open = false; setFocus(true) }); $('#unfocus').addEventListener('click', () => setFocus(false));
  $('#resetpos').addEventListener('click', resetPanels);
  $('#libtg').addEventListener('click', () => { if (narrow()) { sheet.lib = !sheet.lib; sheet.inst = false } else prefs.show.lib = !prefs.show.lib; savePrefs(); applyShow() });
  $('#insttg').addEventListener('click', () => { if (narrow()) { sheet.inst = !sheet.inst; sheet.lib = false } else prefs.show.inst = !prefs.show.inst; savePrefs(); applyShow() });
  $('#tb').addEventListener('click', e => { const b = e.target.closest('[data-tool]'); if (!b) return; if (b.dataset.tool === 'probes') { if (A.tool === 'probes') cancelProbes(); else probeTool('both') } else if (b.dataset.tool === 'wire') setTool(['wire', 'pencil'].includes(A.tool) ? A.tool : A.wire.mode === 'pencil' ? 'pencil' : 'wire'); else setTool(b.dataset.tool) });
  $('#undo').addEventListener('click', undo);
  $('#chkpill').addEventListener('click', () => openBottom('chk'));
  for (const id of Object.keys(EXM)) $('#' + id).addEventListener('click', () => openEx(id));
  $('#exp6').addEventListener('click', () => { $('#exs').open = false; openPractice6(false) });
  $('#split').addEventListener('change', e => { A.hist.push(JSON.stringify(A.st)); A.st.split = e.target.checked; render() });
  $('#clear').addEventListener('click', () => { $('#viewm').open = false; if (!A.st.comps.length) return; A.hist.push(JSON.stringify(A.st)); A.st.comps = []; clearSel(); A.pend = []; render(); setStatus('Montaje vacío (las placas siguen). Deshacer lo recupera.') });
  initPanelsDrag(); initBottom(); initLibrary(); initWirePop(); initPops(); initKeys();
  let wasNarrow = narrow(); addEventListener('resize', () => { const n = narrow(); if (n !== wasNarrow) { wasNarrow = n; sheet.lib = sheet.inst = false } applyShow() });
  on('tools', () => { if (narrow() && A.tool !== 'sel' && sheet.inst && /^probe/.test(A.tool)) { sheet.inst = false; applyShow() } });
  applyShow()
}
