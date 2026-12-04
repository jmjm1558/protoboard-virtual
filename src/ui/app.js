// Estado compartido de la interfaz y utilidades comunes. Los módulos de la UI leen y escriben A.
import { simulate, fmtR, colorNames } from '../core/index.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const A = {
  st: null, tool: 'sel', pend: [], sel: null, msel: new Set(), hist: [], sim: null,
  mm: { r: null, b: null, mode: 'V' }, sc: null, prevTool: 'sel', probeStep: 0, probeOne: false,
  tabs: [], cur: 0, view: { x: 0, y: 0, z: 1 }, fit: true,
  selBoard: null, joinFirst: null, lastProbes: null,
  wire: { color: '#13894f', auto: true, shape: 'recta', snap: 'huecos' }, names: true,
};
const hooks = []; let drawWorld = () => { };
export const afterRender = fn => hooks.push(fn);
export const setDrawWorld = f => { drawWorld = f };
// simular y redibujar todo: la mesa y luego cada panel que se registró
export function render() { A.sim = simulate(A.st); drawWorld(); for (const h of hooks) h() }
export const redrawWorld = () => drawWorld();
export function push() { A.hist.push(JSON.stringify(A.st)); if (A.hist.length > 60) A.hist.shift() }
export function setStatus(t, cls) { const s = $('#status'); s.textContent = t; s.className = cls || '' }

/* selección de piezas (una o varias) */
export function setSel(list) { A.msel = new Set(list.map(k => k.id)); A.sel = list.length === 1 ? list[0] : null; A.selBoard = null }
export function clearSel() { A.msel = new Set(); A.sel = null; A.selBoard = null }
export const selList = () => A.st.comps.filter(k => A.msel.has(k.id));
export function toggleSel(k) { A.msel.has(k.id) ? A.msel.delete(k.id) : A.msel.add(k.id); const l = selList(); A.sel = l.length === 1 ? l[0] : null; A.selBoard = null }

export const PROMPT = {
  wire: ['Primer extremo del cable: un hueco o un borne de la fuente o del generador', 'Otro extremo del cable'],
  pencil: ['Dibuja el cable con el lápiz: empieza cerca de un hueco o de un borne y suelta cerca de otro. La ruta se respeta y se limpia sola.'],
  res: ['Primera pata de la resistencia', 'Segunda pata de la resistencia'], led: ['Pata larga del LED (+, ánodo)', 'Pata corta del LED (−, cátodo)'],
  cap: ['Primera pata del capacitor', 'Segunda pata del capacitor'], pot: ['Extremo 1 del potenciómetro', 'Pata del medio (cursor)', 'Extremo 3 del potenciómetro'],
  LM324: ['Hueco donde va el pin 1 del LM324 (en la protoboard queda sobre la canaleta del medio)'], LM358: ['Hueco donde va el pin 1 del LM358 (en la protoboard queda sobre la canaleta del medio)'],
  probeR: ['Toca el hueco, la pata o el borne donde va la punta ROJA'], probeB: ['Toca el hueco, la pata o el borne donde va la punta NEGRA (COM)'],
  probe1: ['Toca el hueco, la pata o el borne donde va la sonda del CH1 (amarilla). Su pinza de tierra queda en GND. Esc cancela.'], probe2: ['Toca el hueco, la pata o el borne donde va la sonda del CH2 (celeste). Su pinza de tierra queda en GND. Esc cancela.'],
  pan: ['Arrastra para mover la mesa. Rueda del ratón o pellizco para acercar y alejar.'],
  rotb: ['Toca una placa para girarla 90° en el sentido del reloj.'],
  join: ['Unir buses: toca la primera placa.', 'Ahora toca la segunda placa: cada bus queda unido con un puente al mismo bus de la otra.'],
};
export function prompt() {
  const { tool, msel, sel } = A;
  if (tool === 'sel') {
    const n = msel.size, b = A.selBoard && A.st.boards.find(x => x.id === A.selBoard);
    setStatus(b ? `Placa ${b.id} seleccionada. Arrastra su etiqueta para moverla; Girar placa la gira 90°.` : n > 1 ? `${n} piezas seleccionadas. Supr o Borrar las quita todas; Deshacer las recupera.` : sel ? `Seleccionado: ${sel.name}${sel.type === 'res' ? ` (${fmtR(sel.r)}: ${colorNames(sel.r)})` : ''}${sel.type === 'wire' ? '. Arrastra los puntos para darle forma; doble clic en el cable agrega uno' : '. Arrástralo para moverlo'}; Borrar lo quita.` : 'Toca una pieza para seleccionarla (Mayús+clic suma más), arrastra en un espacio vacío para marcar varias, o toca un hueco para ver qué tiene.')
  } else if (tool === 'join') setStatus(PROMPT.join[A.joinFirst ? 1 : 0], 'go');
  else if (tool === 'probes') setStatus(PROMPT[A.probeStep ? 'probe2' : 'probe1'][0], 'go');
  else setStatus(PROMPT[tool][Math.min(A.pend.length, PROMPT[tool].length - 1)], 'go')
}
// iconos fijos (no llevan texto del usuario)
export const ICO = {
  ren: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>', dup: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  rot: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>', chev: '<path d="M6 9l6 6 6-6"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>', pause: '<path d="M6.5 5h4v14h-4zM13.5 5h4v14h-4z"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
};
export const ico = (k, cls = '') => `<svg class="i${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true">${ICO[k]}</svg>`;
// nodo HTML con texto puesto con textContent (nunca innerHTML con texto de afuera)
export function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (v === false || v == null) continue; if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else e.setAttribute(k, v === true ? '' : v) }
  for (const c of kids) if (c != null && c !== false) e.append(c);
  return e
}
export function badge(e, txt, cls) { e.textContent = txt; e.className = 'badge' + (cls ? ' ' + cls : '') }
export async function copyTxt(txt, ta, msg) { try { await navigator.clipboard.writeText(txt); msg.textContent = 'Copiado.' } catch (e) { ta.value = txt; ta.select(); msg.textContent = 'Selecciónalo y cópialo a mano.' } }
let toastT = 0;
// aviso corto abajo de la mesa, con botones opcionales [[texto, función]]
export function toast(text, actions = [], ms = 8000) {
  const t = $('#toast'); t.replaceChildren(el('span', { text }));
  for (const [label, fn] of actions) { const b = el('button', { type: 'button', text: label }); b.addEventListener('click', () => { t.hidden = true; fn() }); t.append(b) }
  const x = el('button', { type: 'button', class: 'iconb', 'aria-label': 'Cerrar aviso' }); x.innerHTML = ico('x', 'sm'); x.addEventListener('click', () => { t.hidden = true }); t.append(x);
  t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true }, ms)
}
// avisos entre módulos sin importarse unos a otros al cargar: emit('probes'), on('probes', f)
const bus = new EventTarget();
export const on = (n, f) => bus.addEventListener(n, e => f(e.detail));
export const emit = (n, d) => bus.dispatchEvent(new CustomEvent(n, { detail: d }));
