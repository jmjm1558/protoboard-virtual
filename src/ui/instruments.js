// Fuente doble con salida fija de 5 V, generador de funciones, potenciómetros y multímetro.
import { A, $, $$, el, render, push, setStatus } from './app.js';
import { genOf, SHAPES, fmtR, fV, ohms } from '../core/index.js';
import { probeTool } from './mesa.js';
import { where } from './info.js';

function num(attrs, v) { const i = el('input', { type: 'number', ...attrs }); i.value = v; return i }
function renderSrc() {
  const box = $('#src'); if (box.contains(document.activeElement)) return updateSrc();
  const st = A.st, sim = A.sim, g = genOf(st.gen); box.replaceChildren();
  for (const [n, v, l] of [['CH1', 'v1', 'lim1'], ['CH2', 'v2', 'lim2'], ['5 V', null, null]]) {
    const f = el('div', { class: 'sf' });
    if (v) f.append(el('label', { class: 'fld' }, 'Voltaje ', num({ step: .1, min: 0, max: 30, 'data-k': v }, st[v]), el('span', { text: 'V' })), el('label', { class: 'fld' }, 'Límite ', num({ step: 10, min: 0, max: 3000, 'data-k': l }, st[l]), el('span', { text: 'mA' })));
    else f.append(el('span', { class: 'fld', text: 'fija en 5 V' }));
    f.append(el('span', { class: 'sstat', 'data-s': n }));
    box.append(el('div', { class: 'srow' }, el('span', { class: 'sn', text: n }), f))
  }
  const sel = el('select', { 'data-g': 'shape' }); for (const [k, n] of Object.entries(SHAPES)) { const o = el('option', { value: k, text: n }); if (k === g.shape) o.selected = true; sel.append(o) }
  const iu = (k, step, min, max, u) => el('span', { class: 'iu' }, num({ 'data-g': k, step, min, max }, g[k]), u);
  box.append(el('div', { class: 'gen' }, el('h3', { text: 'Generador de funciones' }), el('div', { class: 'gf' }, el('label', {}, 'Forma', sel), el('label', {}, 'Amplitud', iu('vpp', .1, 0, 40, 'Vpp')), el('label', {}, 'Frecuencia', iu('f', 'any', .01, 1e8, 'Hz')), el('label', {}, 'Offset', iu('off', .1, -20, 20, 'V'))), el('p', { class: 'note', id: 'gnote' })));
  updateSrc()
}
function updateSrc() {
  const st = A.st, sim = A.sim, g = genOf(st.gen), gs = sim.S.find(x => x.name === 'GEN');
  for (const [n, l] of [['CH1', 'lim1'], ['CH2', 'lim2'], ['5 V', null]]) {
    const s = sim.S.find(x => x.name === n), I = s ? Math.abs(s.i) * 1000 : 0, cc = I > (l ? st[l] : 500), e = $(`#src [data-s="${n}"]`); if (!e) continue;
    e.replaceChildren(...(s ? [`${I.toFixed(1)} mA · `, el('b', { class: cc ? 'bad' : 'ok', text: cc ? 'C.C. (limitando)' : 'C.V.' })] : [el('span', { class: 'mute', text: 'sin conectar' })]))
  }
  const gn = $('#gnote'); if (gn) gn.textContent = `Los voltajes de la placa y el multímetro son DC, con el generador en su offset (${g.off} V). Con Simular corre la señal completa: el osciloscopio y los LED la siguen. ${gs ? `El generador entrega ${(Math.abs(gs.i) * 1000).toFixed(2)} mA.` : 'El generador no está conectado.'}`
}
function renderPots() {
  const st = A.st, sim = A.sim, pots = st.comps.filter(k => k.type === 'pot'), box = $('#pots'); $('#p-pots').hidden = !pots.length;
  if (box.contains(document.activeElement) && box.querySelectorAll('[data-pot]').length === pots.length) { for (const k of pots) { const w = sim.pins.find(p => p.k === k && p.kind === 'pot-w'), e = box.querySelector(`[data-pv="${k.id}"]`); if (e) e.textContent = fV(sim.volt[w.net]) } return }
  box.replaceChildren();
  for (const k of pots) {
    const w = sim.pins.find(p => p.k === k && p.kind === 'pot-w'), r = el('input', { type: 'range', min: 0, max: 100, 'data-pot': k.id, 'aria-label': `Giro de ${k.name}` }); r.value = Math.round(k.pos * 100);
    box.append(el('div', { class: 'prow' }, el('span', {}, el('b', { text: k.name }), ' ', el('span', { class: 'mute', text: fmtR(k.r) })), r, el('span', {}, 'cursor ', el('b', { 'data-pv': k.id, text: fV(sim.volt[w.net]) }))))
  }
  if (pots.length) box.append(el('p', { class: 'note', text: 'Giro 0 = cursor pegado al extremo 1.' }))
}
export function renderMeter() {
  const v = $('#lcdv'), u = $('#lcdu'), t = $('#mmtxt'), mm = A.mm, sim = A.sim, st = A.st;
  const pl = `Roja: ${mm.r ? where(mm.r) : 'sin poner'}. Negra: ${mm.b ? where(mm.b) : 'sin poner'}.`;
  if (!mm.r || !mm.b) { v.textContent = '– – –'; u.textContent = ''; t.textContent = pl + ' Pon las dos puntas; la lectura sigue al día mientras montas.'; return }
  const a = sim.nd(mm.r), b = sim.nd(mm.b), has = n => n in sim.volt;
  if (mm.mode === 'V') { const x = (has(a) ? sim.volt[a] : 0) - (has(b) ? sim.volt[b] : 0); v.textContent = (Math.abs(x) < .005 ? 0 : x).toFixed(2); u.textContent = 'V DC'; t.textContent = pl + (!has(a) || !has(b) ? ' Una punta está en una fila sin nada conectado: marca 0.' : x < -.005 ? ' Da negativo: la roja está en el punto de menos voltaje.' : '') }
  else if (mm.mode === 'R') { const r = ohms(st, sim, mm.r, mm.b); v.textContent = r === Infinity ? 'O.L' : r >= 1e6 ? (r / 1e6).toFixed(2) : r >= 1e3 ? (r / 1e3).toFixed(2) : r.toFixed(1); u.textContent = r === Infinity ? '' : r >= 1e6 ? 'MΩ' : r >= 1e3 ? 'kΩ' : 'Ω'; t.textContent = pl + ' Así mide con la fuente APAGADA: solo cuenta resistencias y potenciómetro (el chip y los LED no conducen con la corriente del multímetro).' }
  else { const same = a === b, r = same ? 0 : ohms(st, sim, mm.r, mm.b), beep = r < 50; v.textContent = beep ? 'PIII' : 'O.L'; u.textContent = beep ? '♪' : ''; t.textContent = pl + (beep ? ' Pita: están unidos.' : ' No pita: no hay unión directa.') + ' En la real, continuidad solo con la fuente apagada.' }
}
export function afterRenderInst() { renderSrc(); renderPots(); renderMeter() }
export function initInstruments() {
  $('#src').addEventListener('change', e => {
    const t = e.target, k = t.dataset.k, g = t.dataset.g, st = A.st;
    if (g) { const old = genOf(st.gen), val = g === 'shape' ? t.value : +t.value, nw = genOf({ ...old, [g]: val }); if (g !== 'shape' && (t.value === '' || nw[g] !== val)) { t.value = old[g]; return setStatus('Ese valor del generador está fuera de rango.', 'bad') } push(); st.gen = nw; t.blur(); return render() }
    if (!k) return; const v = +t.value; if (!(t.value !== '' && v >= 0 && v <= (k.startsWith('lim') ? 3000 : 30))) { t.value = st[k]; return setStatus('Ese valor está fuera de rango.', 'bad') } push(); st[k] = v; t.blur(); render()
  });
  $('#pots').addEventListener('input', e => { const id = +e.target.dataset.pot, k = A.st.comps.find(c => c.id === id); if (!k) return; k.pos = e.target.value / 100; render() });
  $('#pr').addEventListener('click', () => probeTool('probeR')); $('#pb').addEventListener('click', () => probeTool('probeB'));
  $('#pgnd').addEventListener('click', () => { const g = A.sim.pins.find(p => p.net === A.sim.ref && A.sim.refT); if (!g) return setStatus('Todavía no hay GND: conecta el − de CH1 o de 5 V.', 'bad'); A.mm.b = g.h; render() });
  $('#poff').addEventListener('click', () => { A.mm.r = A.mm.b = null; render() });
  $$('[data-mm]').forEach(b => b.addEventListener('click', () => { A.mm.mode = b.dataset.mm; $$('[data-mm]').forEach(x => x.classList.toggle('on', x === b)); renderMeter() }));
}
