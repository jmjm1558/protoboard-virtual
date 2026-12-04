// Pestañas: cada una es un montaje independiente, con su historial, sus puntas y su osciloscopio.
// Se guardan en localStorage "proto-tabs-v2" (formato 2). Si no existe, se leen los guardados viejos
// ("proto-tabs-v1" y "proto-p6"), que pasan por la migración y quedan en la placa B1; el guardado viejo
// no se borra, así la versión anterior de la página sigue abriendo lo suyo.
import { A, $, el, ico, render, prompt, setStatus, clearSel } from './app.js';
import { sanitize, sanScope, blank, cleanText, LIMITS } from '../core/index.js';

const KEY = 'proto-tabs-v2', OLD = ['proto-tabs-v1'];
let seq = 0, renaming = -1, closed = null, undoTimer = 0;
const hooks = { in: [] };
export const onSyncIn = f => hooks.in.push(f);
export const tabName = s => cleanText(String(s ?? ''), LIMITS.tabName).replace(/[\r\n\t]+/g, ' ').trim() || 'Montaje';
export const mkTab = (name, st, sc) => ({ uid: ++seq, name: tabName(name), st, hist: [], probes: { r: null, b: null }, sc: sanScope(sc, st) });

export function loadTabs() {
  for (const key of [KEY, ...OLD]) {
    try {
      const o = JSON.parse(localStorage.getItem(key) || 'null');
      if (o && Array.isArray(o.tabs) && o.tabs.length) { A.tabs = o.tabs.slice(0, LIMITS.tabs).filter(t => t && typeof t === 'object').map(t => { const st = sanitize(t.st || {}); return mkTab(t.name || 'Protoboard', st, t.sc) }); A.cur = Math.min(Math.max(0, +o.active || 0), A.tabs.length - 1); if (A.tabs.length) return key }
    } catch (e) { }
  }
  try { const s = JSON.parse(localStorage.getItem('proto-p6') || 'null'); if (s && Array.isArray(s.comps)) { const st = sanitize(s); A.tabs = [mkTab('Mi montaje', st)]; A.cur = 0; return 'proto-p6' } } catch (e) { }
  A.tabs = [mkTab('Protoboard 1', blank())]; A.cur = 0; return null
}
export function syncOut() { const t = A.tabs[A.cur]; if (!t) return; t.st = A.st; t.hist = A.hist; t.probes = { r: A.mm.r, b: A.mm.b }; t.sc = A.sc }
export function syncIn() {
  const t = A.tabs[A.cur]; A.st = t.st; A.hist = t.hist; A.mm.r = t.probes.r; A.mm.b = t.probes.b; A.sc = t.sc; clearSel(); A.pend = []; A.joinFirst = null; A.lastProbes = null;
  $('#ed').hidden = true; $('#split').checked = !!A.st.split; for (const f of hooks.in) f()
}
export function allTabsJSON() { syncOut(); return { v: 2, active: A.cur, tabs: A.tabs.map(t => ({ name: t.name, st: t.st, sc: t.sc })) } }
let saveT = 0;
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(allTabsJSON())); const s = $('#sbb'); if (s) { s.textContent = 'Guardado en este navegador'; clearTimeout(saveT); saveT = setTimeout(() => { s.textContent = '' }, 2500) } }
  catch (e) { const s = $('#sbb'); if (s) s.textContent = 'No se pudo guardar en este navegador' }
}
export function uniq(base) { base = tabName(base); if (!A.tabs.some(t => t.name === base)) return base; let i = 2; while (A.tabs.some(t => t.name === `${base} (${i})`)) i++; return `${base} (${i})` }
export function freshName() { let i = 1; while (A.tabs.some(t => t.name === 'Protoboard ' + i)) i++; return 'Protoboard ' + i }
export function switchTab(i) { if (i === A.cur || !A.tabs[i]) return; syncOut(); A.cur = i; syncIn(); renderTabs(); render(); prompt() }
export function openTab(name, s, msg, sc) {
  if (A.tabs.length >= LIMITS.tabs) { setStatus(`Ya hay ${LIMITS.tabs} pestañas abiertas: cierra alguna antes de abrir otra.`, 'bad'); return false }
  syncOut(); A.tabs.push(mkTab(uniq(name), s, sc)); A.cur = A.tabs.length - 1; syncIn(); renderTabs(); render(); if (msg) setStatus(msg); else prompt();
  $('#tabs .tab.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); return true
}
export function renderTabs() {
  const box = $('#tabs'); box.replaceChildren();
  A.tabs.forEach((t, i) => {
    const on = i === A.cur, d = el('div', { class: 'tab' + (on ? ' on' : ''), 'data-i': i });
    if (renaming === i) d.append(el('input', { class: 'tren', maxlength: LIMITS.tabName, 'aria-label': 'Nombre de la pestaña' }));
    else d.append(el('button', { class: 'tn', role: 'tab', 'aria-selected': on ? 'true' : 'false', title: t.name + (on ? ' (doble clic para renombrar)' : ''), text: t.name }));
    if (on && renaming !== i) for (const [c, k, l] of [['trn', 'ren', 'Renombrar pestaña'], ['tdu', 'dup', 'Duplicar pestaña'], ['tcl', 'x', 'Cerrar pestaña']]) { const b = el('button', { class: 'tb2 ' + c, title: l, 'aria-label': l }); b.innerHTML = ico(k, 'sm'); d.append(b) }
    box.append(d)
  });
  const add = el('button', { class: 'add', id: 'tadd', title: 'Pestaña nueva, vacía', 'aria-label': 'Pestaña nueva' }); add.innerHTML = ico('plus'); box.append(add);
  const inp = $('#tabs .tren'); if (inp) { inp.value = A.tabs[renaming].name; inp.focus(); inp.select() }
}
function commitRename(ok) { const inp = $('#tabs .tren'); if (!inp || renaming < 0) return; const i = renaming; renaming = -1; const v = tabName(inp.value); if (ok && inp.value.trim()) A.tabs[i].name = v; renderTabs(); save() }
function closeTab(i) {
  syncOut(); const t = A.tabs[i]; closed = { t, i }; A.tabs.splice(i, 1); if (!A.tabs.length) A.tabs.push(mkTab(freshName(), blank()));
  A.cur = Math.min(i, A.tabs.length - 1); syncIn(); renderTabs(); render(); prompt();
  const u = $('#tabundo'), x = el('button', { id: 'tok', class: 'iconb', 'aria-label': 'Ocultar aviso' }); x.innerHTML = ico('x', 'sm');
  u.replaceChildren(el('span', {}, 'Cerraste la pestaña ', el('b', { text: t.name }), ` (${t.st.comps.length} piezas).`), el('button', { id: 'tre', text: 'Recuperarla' }), x); u.classList.add('show');
  clearTimeout(undoTimer); undoTimer = setTimeout(() => { u.classList.remove('show'); closed = null }, 30000)
}
export function initTabs() {
  const box = $('#tabs');
  box.addEventListener('click', e => {
    const tab = e.target.closest('.tab');
    if (e.target.closest('#tadd')) { openTab(freshName(), blank(), 'Pestaña nueva vacía. Elige una pieza en la biblioteca y haz clic en los huecos.'); return }
    if (!tab || e.target.closest('.tren')) return; const i = +tab.dataset.i;
    if (e.target.closest('.trn')) { renaming = i; renderTabs(); return }
    if (e.target.closest('.tdu')) { syncOut(); const t = A.tabs[i]; openTab(t.name + ' copia', sanitize(JSON.parse(JSON.stringify(t.st))), `Pestaña duplicada: ${t.name} copia.`, t.sc); return }
    if (e.target.closest('.tcl')) { closeTab(i); return }
    if (e.target.closest('.tn')) switchTab(i)
  });
  box.addEventListener('dblclick', e => { const tab = e.target.closest('.tab'); if (!tab || !e.target.closest('.tn')) return; const i = +tab.dataset.i; if (i !== A.cur) switchTab(i); renaming = i; renderTabs() });
  box.addEventListener('keydown', e => { if (!e.target.matches('.tren')) return; if (e.key === 'Enter') { e.preventDefault(); commitRename(true) } if (e.key === 'Escape') { e.preventDefault(); commitRename(false) } });
  box.addEventListener('focusout', e => { if (e.target.matches('.tren')) commitRename(true) });
  $('#tabundo').addEventListener('click', e => {
    const u = $('#tabundo');
    if (e.target.closest('#tre') && closed) { syncOut(); const { t, i } = closed; closed = null; const j = Math.min(i, A.tabs.length); A.tabs.splice(j, 0, t); A.cur = j; syncIn(); renderTabs(); render(); setStatus(`Pestaña ${t.name} recuperada.`) }
    if (e.target.closest('#tre,#tok')) { u.classList.remove('show'); clearTimeout(undoTimer) }
  })
}
