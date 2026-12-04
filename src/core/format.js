// Formatos y lectura de valores: resistencias, capacitores, frecuencia y generador.
export const SHAPES = { seno: 'seno', tri: 'triangular', cuad: 'cuadrada' };
export function genOf(g) { g = g || {}; const n = (x, d, lo, hi) => { x = +x; return Number.isFinite(x) && x >= lo && x <= hi ? x : d }; return { shape: SHAPES[g.shape] ? g.shape : 'seno', vpp: n(g.vpp, 2, 0, 40), f: n(g.f, 1000, .01, 1e8), off: n(g.off, 0, -20, 20) } }
export function fmtHz(f) { return f >= 1e6 ? +(f / 1e6).toPrecision(3) + ' MHz' : f >= 1e3 ? +(f / 1e3).toPrecision(3) + ' kHz' : +f.toPrecision(3) + ' Hz' }
export function fmtC(c) { return c >= 1e-6 ? +(c * 1e6).toPrecision(3) + ' µF' : c >= 1e-9 ? +(c * 1e9).toPrecision(3) + ' nF' : +(c * 1e12).toPrecision(3) + ' pF' }
// código de 3 cifras de los cerámicos: 2 cifras y el multiplicador en pF (104 = 10·10⁴ pF = 100 nF)
export function capCode(c) { const pf = c * 1e12; let e = Math.floor(Math.log10(pf)) - 1, d = Math.round(pf / 10 ** e); if (d >= 100) { d /= 10; e++ } return e >= 0 && e <= 9 ? `${d}${e}` : fmtC(c) }
export function parseC(s) {
  s = String(s).trim().replace(',', '.').replace(/\s+/g, '').replace(/f$/i, ''); if (/^\d{3}$/.test(s)) { const c = (+s.slice(0, 2)) * 10 ** (+s[2]) * 1e-12; return c >= 1e-12 && c <= 1e-2 ? c : null }
  const U = { p: 1e-12, n: 1e-9, u: 1e-6, 'µ': 1e-6, 'μ': 1e-6, m: 1e-3 }; let m = /^(\d+)([pnuµμm])(\d+)$/i.exec(s); if (m) s = m[1] + '.' + m[3] + m[2]; m = /^(\d+(?:\.\d+)?)([pnuµμm])$/i.exec(s); if (!m) return null;
  const c = +m[1] * U[m[2].toLowerCase()]; return c >= 1e-12 && c <= 1e-2 ? c : null
}
export const capOf = k => k.cv > 0 ? k.cv : 1e-7;
export function fmtR(r) { return r >= 1e6 ? +(r / 1e6).toPrecision(3) + ' MΩ' : r >= 1e3 ? +(r / 1e3).toPrecision(3) + ' kΩ' : +r.toPrecision(3) + ' Ω' }
export function parseR(s) { s = String(s).trim().replace(',', '.').replace(/\s*(Ω|ohm|ohms)$/i, ''); let m = /^(\d+)([kKmM])(\d+)$/.exec(s); if (m) s = m[1] + '.' + m[3] + m[2]; m = /^(\d+(?:\.\d+)?)([kKmM]?)$/.exec(s); if (!m) return null; const v = +m[1] * ({ '': 1, k: 1e3, K: 1e3, m: 1e6, M: 1e6 }[m[2]]); return v > 0 && v < 1e9 ? v : null }
export const inTxt = v => v >= 1e6 ? +(v / 1e6).toPrecision(3) + 'M' : v >= 1e3 ? +(v / 1e3).toPrecision(3) + 'k' : '' + +v.toPrecision(3);
export const fV = x => (Math.abs(x) < .005 ? 0 : x).toFixed(2) + ' V';
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// colores de cable con nombre (el código de Juan: negro o verde para GND, rojo para alimentación, el resto para señales)
export const WCOL = { '#d62828': 'rojo', '#222': 'negro', '#13894f': 'verde', '#e6b800': 'amarillo', '#1f5fd1': 'azul', '#f07c1b': 'naranja', '#ddd': 'blanco', '#7c3aed': 'morado' };
// código de colores de las resistencias
export const BANDS = ['#000', '#7a4a1d', '#d62828', '#f07c1b', '#f2d100', '#1d9a3a', '#1f5fd1', '#7a3fb5', '#888', '#fff'];
export const CN = ['negro', 'café', 'rojo', 'naranja', 'amarillo', 'verde', 'azul', 'violeta', 'gris', 'blanco'];
export function colorNames(r) { let e = Math.floor(Math.log10(r)) - 1, d = Math.round(r / 10 ** e); if (d >= 100) { d /= 10; e++ } return [CN[Math.floor(d / 10)], CN[d % 10], e === -1 ? 'dorado' : e === -2 ? 'plateado' : CN[e], 'dorado'].join(', ') }
export function bands(r) { let e = Math.floor(Math.log10(r)) - 1, d = Math.round(r / 10 ** e); if (d >= 100) { d /= 10; e++ } return [Math.floor(d / 10), d % 10, e < 0 ? null : e].map(x => x === null ? '#c9a227' : BANDS[x]) }
