// Simulación en el tiempo (LED en vivo) y osciloscopio de 2 canales: adquisición, disparo, Autoset,
// mediciones, y las sondas (poner, mover, quitar y volver a poner).
import { A, $, $$, el, ico, setStatus, badge, copyTxt, on, render } from './app.js';
import { genOf, fmtHz, makeTran, tranDt, genUsed, VDIVS, TDIVS, autoTdiv, waveStats, phaseStats, holeLabel } from '../core/index.js';
import { probeTool, cancelProbes } from './mesa.js';
import { where } from './info.js';
import { save } from './tabs.js';

const BUDGET = matchMedia('(pointer:coarse)').matches ? 5 : 7; // ms de cálculo por cuadro
const run = { on: false, eng: null, key: '', raf: 0, last: 0, rate: 1, led: new Map(), tau: 0, rec: 1, cnt: 0 };
const RB = 1 << 15, rbT = new Float64Array(RB), rbA = new Float64Array(RB), rbB = new Float64Array(RB);
let rbN = 0, sweep = null, lastTrig = -1, lastSweepT = -Infinity, scopeRun = true, autoPend = null, acMean = [0, 0], ms = null, msT = 0;
// la forma de los cables, su color y el orden no cambian el circuito: no reinician el tiempo
const circuitKey = () => { const st = A.st; return JSON.stringify([st.comps.map(k => [k.type, k.legs, k.kind, k.b, k.c, k.flip, k.top, k.bot, k.r, k.pos, k.cv]), st.v1, st.v2, st.split, st.gen]) };
const genF = () => { const g = genOf(A.st.gen); return genUsed(A.st) && g.vpp > 0 ? g.f : 0 };
export function resetAcq() { rbN = 0; sweep = null; lastTrig = -1; lastSweepT = -Infinity; ms = null; run.cnt = 0 }
function ensureEngine() {
  const sc = A.sc, span = 10 * sc.td, d = tranDt(A.st, span), key = circuitKey();
  if (!run.eng || run.key !== key) { run.eng = makeTran(A.st, d); run.key = key; run.led = new Map(run.eng.ledI); resetAcq() }
  else if (run.eng.dt !== d) { run.eng.setDt(d); resetAcq() }
  const f = genF(); run.tau = f > 25 ? 3 / f : 0; run.rec = Math.max(1, Math.round(span / 2000 / run.eng.dt))
}
const probeNet = h => h ? A.sim.nd(h) : null;
function stepOnce(n1, n2) {
  const e = run.eng; e.step();
  if (run.tau) { const a = Math.min(1, e.dt / run.tau); for (const [id, I] of e.ledI) run.led.set(id, (run.led.get(id) || 0) + a * (I - (run.led.get(id) || 0))) } else for (const [id, I] of e.ledI) run.led.set(id, I);
  if (++run.cnt >= run.rec) { run.cnt = 0; const i = rbN & (RB - 1); rbT[i] = e.t; rbA[i] = n1 === null ? NaN : e.v(n1); rbB[i] = n2 === null ? NaN : e.v(n2); rbN++ }
}
function frame(now) {
  run.raf = 0; if (!run.on) return;
  ensureEngine(); const e = run.eng, wall = Math.min(.1, Math.max(0, (now - run.last) / 1000)); run.last = now;
  const n1 = probeNet(A.sc.p1), n2 = probeNet(A.sc.p2), t0 = e.t, target = e.t + wall, c0 = performance.now(); let n = 0;
  while (e.t < target) { stepOnce(n1, n2); if ((++n & 7) === 0 && performance.now() - c0 > BUDGET) break }
  if (wall > 0) run.rate = run.rate * .85 + .15 * ((e.t - t0) / wall);
  acquire(); drawScope(); applyLive(); showTime();
  run.raf = requestAnimationFrame(frame)
}
export function setPlay(v) {
  run.on = v; const b = $('#play'); b.classList.toggle('on', v); b.innerHTML = ico(v ? 'pause' : 'play', 'fillc') + `<span>${v ? 'Pausa' : 'Simular'}</span>`; b.setAttribute('aria-pressed', v ? 'true' : 'false');
  $('#board').classList.toggle('live', v); if (v && !run.raf) { run.last = performance.now(); run.rate = 1; shown.slow = false; shown.at = 0; run.raf = requestAnimationFrame(frame) } showTime(); scopeCtl()
}
// después de cada render: si el circuito cambió, el tiempo vuelve a cero (DC); si no, el brillo en vivo se repinta
export function afterRenderScope() { if (run.eng && run.key !== circuitKey()) { run.eng = null; resetAcq() } applyLive(); scopeCtl(); showTime() }
const mix = (a, b, x) => '#' + [0, 2, 4].map(i => Math.round(parseInt(a.slice(1 + i, 3 + i), 16) * (1 - x) + parseInt(b.slice(1 + i, 3 + i), 16) * x).toString(16).padStart(2, '0')).join('');
function applyLive() {
  if (!run.eng) return;
  for (const e of $('#world').querySelectorAll('[data-led]')) {
    const I = run.led.get(+e.dataset.led) || 0, lit = I > (run.tau ? 5e-5 : 1e-4);
    if (e.classList.contains('glow')) e.setAttribute('opacity', lit ? Math.min(.75, .25 + I / .012) : 0); else e.setAttribute('fill', run.tau ? mix('#a8231b', '#ff4a3a', Math.min(1, I / 2e-3)) : lit ? '#ff4a3a' : '#a8231b')
  }
}
const fT = t => { const a = Math.abs(t); return a >= 1 ? +t.toPrecision(4) + ' s' : a >= 1e-3 ? +(t * 1e3).toPrecision(4) + ' ms' : a >= 1e-6 ? +(t * 1e6).toPrecision(4) + ' µs' : +(t * 1e9).toPrecision(4) + ' ns' };
const fVv = v => { const a = Math.abs(v); return a >= 1 ? v.toFixed(a >= 10 ? 2 : 3) + ' V' : a >= 1e-3 ? +(v * 1e3).toPrecision(3) + ' mV' : (v * 1e3).toFixed(2) + ' mV' };
const fDiv = v => v >= 1 ? v + ' V' : +(v * 1e3).toPrecision(3) + ' mV', fTd = t => t >= 1 ? t + ' s' : t >= 1e-3 ? +(t * 1e3).toPrecision(3) + ' ms' : t >= 1e-6 ? +(t * 1e6).toPrecision(3) + ' µs' : +(t * 1e9).toPrecision(3) + ' ns';
// velocidad que se muestra: cambia de estado con margen (lento bajo 90 %, real sobre 97 %) y el número se
// actualiza una vez por segundo en pasos de 5 %, para que el texto no salte en cada cuadro
const shown = { slow: false, pct: 100, r: 1, at: 0 };
function updateShownRate() {
  const r = run.rate, now = performance.now();
  if (shown.slow ? r > .97 : r < .9) { shown.slow = !shown.slow; shown.at = 0 }
  if (now - shown.at > 1000) { shown.at = now; shown.r = r; shown.pct = Math.round(r * 20) * 5 }
}
function scaleText() { if (!run.eng) return ''; if (!run.on) return 'en pausa'; if (!shown.slow) return 'tiempo real'; const p = shown.pct; return p >= 5 ? `cámara lenta: va al ${p} % de la velocidad real` : `cámara lenta: 1 s real = ${fT(+shown.r.toPrecision(1))} simulados` }
// tiempo que corre en vivo: siempre los mismos decimales, para que el texto no cambie de ancho en cada cuadro
const fTlive = t => t >= 1 ? t.toFixed(2) + ' s' : (t * 1e3).toFixed(1) + ' ms';
function showTime() {
  if (run.on) updateShownRate();
  $('#simt').textContent = run.eng ? `t = ${fTlive(run.eng.t)}${run.on && shown.slow ? ' · lento' : ''}` : 'DC · sin simular';
  const o = $('#ostat'); o.replaceChildren(...(run.eng ? [el('span', {}, 'Tiempo simulado: ', el('b', { class: 'mono', text: fTlive(run.eng.t) }), ` · paso ${fT(run.eng.dt)}`), el('span', { text: scaleText() + (run.tau && run.on && A.st.comps.some(k => k.type === 'led') ? ' · LED con brillo promedio (más de 25 Hz)' : '') })] : [el('span', { text: 'Sin simular: la mesa muestra el DC. Pulsa Simular para correr la señal.' })]))
}
/* adquisición: modo rodante si la pantalla dura medio segundo o más; si no, barrido disparado (disparo en el centro, modo auto) */
function acquire() {
  const sc = A.sc; if (!scopeRun || !rbN) return; const span = 10 * sc.td, first = Math.max(0, rbN - RB), tl = rbT[(rbN - 1) & (RB - 1)];
  const win = (a, b, trig, t0) => { let i = rbN - 1; while (i > first && rbT[(i - 1) & (RB - 1)] >= a) i--; const L = []; for (let j = i; j < rbN; j++) { const k = j & (RB - 1); if (rbT[k] > b) break; L.push(k) } const m = L.length, T = new Float64Array(m), X = new Float64Array(m), Y = new Float64Array(m); L.forEach((k, j) => { T[j] = rbT[k]; X[j] = rbA[k]; Y[j] = rbB[k] }); return { t: T, a: X, b: Y, n: m, t0, trig } };
  if (span >= .5) { sweep = win(tl - span, tl, 'roll', tl - span); afterSweep(); return }
  const ch = sc.src === 1 ? rbB : rbA, lvl = sc.lvl + (sc.ac[sc.src] ? acMean[sc.src] : 0), up = sc.edge === 1;
  // el disparo más reciente cuyo barrido ya está completo
  for (let j = rbN - 1; j > Math.max(first + 1, lastTrig); j--) {
    const k = j & (RB - 1), k0 = (j - 1) & (RB - 1); if (rbT[k] > tl - span / 2) continue; if (rbT[k0] - span / 2 < rbT[first & (RB - 1)]) break;
    const y0 = ch[k0], y1 = ch[k]; if (up ? (y0 < lvl && y1 >= lvl) : (y0 > lvl && y1 <= lvl)) { const tt = rbT[k0] + (lvl - y0) / (y1 - y0) * (rbT[k] - rbT[k0]); sweep = win(tt - span / 2, tt + span / 2, 'trig', tt - span / 2); lastTrig = j; lastSweepT = tl; afterSweep(); return }
  }
  if (tl - lastSweepT > 2 * span && tl >= span) { sweep = win(tl - span, tl, 'auto', tl - span); lastSweepT = tl; afterSweep() }
}
function afterSweep() {
  const s = sweep, sc = A.sc; if (!s || s.n < 2) return;
  const st1 = waveStats(s.t, s.a, s.n), st2 = waveStats(s.t, s.b, s.n); acMean = [st1.mean || 0, st2.mean || 0];
  ms = { a: sc.p1 ? st1 : null, b: sc.p2 ? st2 : null, ph: sc.p1 && sc.p2 ? phaseStats(st1, st2) : null };
  if (autoPend && run.eng.t - autoPend.since >= autoPend.wait) {
    autoPend = null;
    [[0, st1, sc.p1], [1, st2, sc.p2]].forEach(([i, w, p]) => { if (!p) return; const need = sc.ac[i] ? w.vpp / 7 : Math.max(Math.abs(w.max), Math.abs(w.min)) / 3.6; sc.vd[i] = VDIVS.find(v => v >= need) || 10; sc.pos[i] = 0 });
    const w = sc.src === 1 ? st2 : st1; sc.lvl = +(sc.ac[sc.src] ? 0 : w.mid).toFixed(3); lastTrig = rbN - 1; scopeCtl(); save()
  }
  const now = performance.now(); if (now - msT > 250) { msT = now; showMeas() }
}
/* pantalla: rejilla de 10 × 8 divisiones de 50 unidades */
function buildScope() {
  let g = '<defs><clipPath id="scclip"><rect width="500" height="400"/></clipPath></defs><rect width="500" height="400" fill="#0d0d10"/>';
  for (let i = 1; i < 10; i++) if (i !== 5) g += `<line x1="${i * 50}" y1="0" x2="${i * 50}" y2="400" stroke="#2a2a31" stroke-dasharray="1 4"/>`;
  for (let i = 1; i < 8; i++) if (i !== 4) g += `<line x1="0" y1="${i * 50}" x2="500" y2="${i * 50}" stroke="#2a2a31" stroke-dasharray="1 4"/>`;
  g += '<line x1="250" y1="0" x2="250" y2="400" stroke="#3f3f48"/><line x1="0" y1="200" x2="500" y2="200" stroke="#3f3f48"/>';
  for (let i = 1; i < 50; i++) if (i % 5) g += `<line x1="${i * 10}" y1="196" x2="${i * 10}" y2="204" stroke="#3f3f48"/>`;
  for (let i = 1; i < 40; i++) if (i % 5) g += `<line x1="246" y1="${i * 10}" x2="254" y2="${i * 10}" stroke="#3f3f48"/>`;
  g += '<rect width="500" height="400" fill="none" stroke="#3f3f48"/><g clip-path="url(#scclip)"><polyline id="tr2" fill="none" stroke="#38bdf8" stroke-width="1.8" stroke-linejoin="round"/><polyline id="tr1" fill="none" stroke="#facc15" stroke-width="1.8" stroke-linejoin="round"/></g>';
  g += '<g id="mk1"><path d="M0 -7h10l6 7-6 7H0z" fill="#facc15"/><text x="6" y="4" font-size="10" font-weight="700" text-anchor="middle" fill="#111">1</text></g><g id="mk2"><path d="M0 -7h10l6 7-6 7H0z" fill="#38bdf8"/><text x="6" y="4" font-size="10" font-weight="700" text-anchor="middle" fill="#111">2</text></g>';
  g += '<g id="mkt"><path d="M500 -7h-10l-6 7 6 7h10z"/><text x="494" y="4" font-size="10" font-weight="700" text-anchor="middle" fill="#111">T</text></g><path id="mkx" d="M244 0h12l-6 8z" fill="#fb923c"/>';
  g += '<text id="otag" x="8" y="18" font-size="13" font-weight="700" class="mono"></text><text id="omsg" x="250" y="380" font-size="13" text-anchor="middle" fill="#a1a1aa"></text>';
  $('#scope').innerHTML = g
}
function trace(id, ch, show) {
  const e = $('#' + id), sc = A.sc; if (!show || !sweep || sweep.n < 2) { e.setAttribute('points', ''); return }
  const s = sweep, span = 10 * sc.td, vd = sc.vd[ch], p = sc.pos[ch], off = sc.ac[ch] ? acMean[ch] : 0, Y = ch ? s.b : s.a, pts = [];
  const yOf = v => Math.max(-50, Math.min(450, 200 - ((v - off) / vd + p) * 50)).toFixed(1), xOf = t => ((t - s.t0) / span * 500).toFixed(1);
  // muestras de antes de poner la sonda no tienen valor (NaN): no se dibujan
  if (s.n <= 1600) { for (let i = 0; i < s.n; i++) if (Number.isFinite(Y[i])) pts.push(xOf(s.t[i]) + ',' + yOf(Y[i])) }
  else { let b = -1, mn = 0, mx = 0, tb = 0; const flush = () => { if (b >= 0) { pts.push(tb + ',' + yOf(mx)); pts.push(tb + ',' + yOf(mn)) } }; for (let i = 0; i < s.n; i++) { if (!Number.isFinite(Y[i])) continue; const x = Math.floor((s.t[i] - s.t0) / span * 500); if (x !== b) { flush(); b = x; mn = mx = Y[i]; tb = xOf(s.t[i]) } else { if (Y[i] < mn) mn = Y[i]; if (Y[i] > mx) mx = Y[i] } } flush() }
  e.setAttribute('points', pts.join(' '))
}
function drawScope() {
  const sc = A.sc; trace('tr1', 0, !!sc.p1); trace('tr2', 1, !!sc.p2);
  const same = sc.p1 && Math.abs(sc.pos[0] - sc.pos[1]) < .35;
  [['mk1', 0, sc.p1], ['mk2', 1, sc.p2]].forEach(([id, i, p]) => { const m = $('#' + id); m.style.display = p ? '' : 'none'; m.setAttribute('transform', `translate(${i && same ? 17 : 0} ${Math.max(7, Math.min(393, 200 - sc.pos[i] * 50))})`) });
  const ts = sc.src, tl = (sc.lvl / sc.vd[ts] + sc.pos[ts]), span = 10 * sc.td, roll = span >= .5, mt = $('#mkt');
  mt.style.display = roll ? 'none' : ''; mt.setAttribute('transform', `translate(0 ${Math.max(7, Math.min(393, 200 - tl * 50))})`); mt.querySelector('path').setAttribute('fill', ts ? '#38bdf8' : '#facc15'); $('#mkx').style.display = roll ? 'none' : '';
  const tag = $('#otag'); tag.textContent = !scopeRun ? 'STOP' : !run.on ? (run.eng ? 'PAUSA' : 'SIN SIMULAR') : roll ? 'ROLL' : sweep?.trig === 'trig' ? "TRIG'D" : 'AUTO'; tag.setAttribute('fill', !scopeRun ? '#f87171' : !run.on ? '#a1a1aa' : '#4ade80');
  $('#omsg').textContent = !sc.p1 && !sc.p2 ? '' : !run.eng ? 'Pulsa Simular para ver la señal' : '';
  const f = genF(), bar = $('#osbar'); bar.replaceChildren(el('span', { class: 'y', text: `CH1 ${fDiv(sc.vd[0])}/div ${sc.ac[0] ? 'AC' : 'DC'}` }), el('span', { class: 'c', text: `CH2 ${fDiv(sc.vd[1])}/div ${sc.ac[1] ? 'AC' : 'DC'}` }), el('span', { text: `${fTd(sc.td)}/div${roll ? ' (rodando)' : ''}` }), el('span', { text: `Disparo CH${ts + 1} ${sc.edge === 1 ? 'subida' : 'bajada'} ${fVv(sc.lvl)}` }));
  if (f && f * 10 * sc.td > 50) bar.append(el('span', { class: 'bad', text: 'Más de 50 periodos en pantalla: usa Autoset' }));
  badge($('#oscb'), !run.on ? (run.eng ? 'PAUSA' : 'STOP') : scopeRun ? 'RUN' : 'STOP', run.on && scopeRun ? 'ok' : run.on ? 'bad' : '');
  // canal sin sonda: botón sobre la pantalla para ponerla
  $('#np1').hidden = !!sc.p1; $('#np2').hidden = !!sc.p2; $('#nop').hidden = !!(sc.p1 && sc.p2)
}
function showMeas() {
  const m = ms, sc = A.sc, d = '–', cell = (l, v, c) => el('div', { class: 'mv' + (c ? ' ' + c : '') }, el('span', { text: l }), el('b', { text: v }));
  if (!m) { $('#meas').replaceChildren(); $('#t1').replaceChildren(); return }
  const a = m.a, b = m.b, p = m.ph, av = a && b && a.vpp > 1e-6 ? b.vpp / a.vpp : null, fq = a?.f || b?.f;
  $('#meas').replaceChildren(cell('CH1 pico a pico', a ? fVv(a.vpp) : d, 'y'), cell('CH1 frecuencia', a?.f ? fmtHz(a.f) : d, 'y'), cell('CH1 media', a ? fVv(a.mean) : d, 'y'),
    cell('CH2 pico a pico', b ? fVv(b.vpp) : d, 'c'), cell('CH2 frecuencia', b?.f ? fmtHz(b.f) : d, 'c'), cell('CH2 media', b ? fVv(b.mean) : d, 'c'),
    cell('Δt (CH2 − CH1)', p ? fT(p.dt) : d), cell('φ = −360·f·Δt', p ? (p.ph > 0 ? '+' : '') + p.ph.toFixed(1) + '°' : d), cell('Av = CH2 / CH1', av !== null ? av.toFixed(3) : d), cell('Av (dB)', av ? (20 * Math.log10(av)).toFixed(2) + ' dB' : d));
  const t1 = $('#t1'); t1.replaceChildren();
  if (!A.isP1) return;
  if (a && b && p && fq) t1.append(el('span', { class: 'mute', text: 'Fila para la Tabla 1:' }), el('code', { id: 't1c', text: `f = ${fmtHz(fq)} · Vin = ${fVv(a.vpp)}pp · Vout = ${fVv(b.vpp)}pp · Δt = ${fT(p.dt)} · Av = ${av.toFixed(3)} · ${(20 * Math.log10(av)).toFixed(2)} dB · φ = ${p.ph.toFixed(1)}°` }), el('button', { id: 't1b', class: 'small', text: 'Copiar' }));
  else t1.append(el('span', { class: 'mute', text: !sc.p1 || !sc.p2 ? 'Con las dos sondas puestas aparecen Δt, la fase y la ganancia.' : 'Faltan al menos dos cruces por el nivel medio en pantalla: sube el tiempo/div o pulsa Autoset.' }))
}
const where2 = h => h ? where(h) : 'sin sonda';
export function scopeCtl() {
  const sc = A.sc, set = (id, v) => { const e = $(id); if (document.activeElement !== e) e.value = String(v) };
  set('#vd1', sc.vd[0]); set('#vd2', sc.vd[1]); set('#cp1', sc.ac[0] ? 'ac' : 'dc'); set('#cp2', sc.ac[1] ? 'ac' : 'dc'); set('#ps1', sc.pos[0]); set('#ps2', sc.pos[1]);
  set('#tdiv', sc.td); set('#tsrc', sc.src); set('#tedge', sc.edge); set('#tlvl', sc.lvl);
  $('#w1').textContent = where2(sc.p1); $('#w2').textContent = where2(sc.p2); $('#sp1').textContent = sc.p1 ? 'Mover sonda' : 'Poner sonda'; $('#sp2').textContent = sc.p2 ? 'Mover sonda' : 'Poner sonda';
  const ptool = A.tool === 'probes'; $('#sp1').classList.toggle('on', ptool && A.probeStep === 0); $('#sp2').classList.toggle('on', ptool && A.probeStep === 1);
  $('#orun').textContent = scopeRun ? 'Detener pantalla' : 'Seguir'; $('#ooff').disabled = !sc.p1 && !sc.p2;
  $('#probenote').hidden = !A.lastProbes;
  const head = $('#oschead'); if (head) head.textContent = `${fTd(sc.td)}/div`;
  drawScope()
}
export function autoset(quiet) {
  const sc = A.sc; if (!sc.p1 && !sc.p2) return setStatus('Pon al menos una sonda del osciloscopio y vuelve a pulsar Autoset.', 'bad');
  const f = genF(); sc.td = f ? autoTdiv(f) : 1e-3; sc.src = sc.p1 ? 0 : 1; sc.edge = 1; scopeRun = true;
  if (!run.on) setPlay(true); ensureEngine(); resetAcq(); autoPend = { since: run.eng.t, wait: 10 * sc.td >= .5 && f ? 1.2 / f : Math.max(10 * sc.td, f ? 3 / f : 0) }; save(); scopeCtl();
  if (!quiet) setStatus(f ? `Autoset: ${fTd(sc.td)}/div para ver unos ${(10 * sc.td * f).toPrecision(2)} periodos de ${fmtHz(f)}. Las escalas verticales se ajustan con la primera pantalla.` : 'Autoset: sin generador conectado, 1 ms/div. Las escalas verticales se ajustan con la primera pantalla.', 'go')
}
// quitar las sondas deja un aviso con "Volver a poner sondas" (CH1 y luego CH2) y "Deshacer"
function removeProbes() { const sc = A.sc; if (!sc.p1 && !sc.p2) return; A.lastProbes = { p1: sc.p1, p2: sc.p2 }; sc.p1 = sc.p2 = null; resetAcq(); render(); save(); setStatus('Sondas quitadas. Puedes volver a ponerlas (CH1 y luego CH2) o deshacer.') }
function undoProbes() { const l = A.lastProbes; if (!l) return; A.sc.p1 = l.p1; A.sc.p2 = l.p2; A.lastProbes = null; resetAcq(); render(); save(); setStatus('Sondas de vuelta donde estaban.') }
export function initScope() {
  buildScope();
  $('#vd1').innerHTML = $('#vd2').innerHTML = VDIVS.map(v => `<option value="${v}">${fDiv(v)}</option>`).join('');
  $('#tdiv').innerHTML = TDIVS.map(v => `<option value="${v}">${fTd(v)}</option>`).join('');
  $('#p-osc').addEventListener('change', e => {
    const t = e.target, v = t.value, sc = A.sc;
    if (t.id === 'vd1' || t.id === 'vd2') sc.vd[+t.id[2] - 1] = +v;
    else if (t.id === 'cp1' || t.id === 'cp2') { sc.ac[+t.id[2] - 1] = v === 'ac'; lastTrig = -1 }
    else if (t.id === 'ps1' || t.id === 'ps2') { const x = +v; if (v === '' || !Number.isFinite(x)) return scopeCtl(); sc.pos[+t.id[2] - 1] = Math.max(-4, Math.min(4, x)) }
    else if (t.id === 'tdiv') { sc.td = +v; if (run.eng) ensureEngine(); resetAcq() }
    else if (t.id === 'tsrc') { sc.src = +v; lastTrig = -1 } else if (t.id === 'tedge') { sc.edge = +v; lastTrig = -1 }
    else if (t.id === 'tlvl') { const x = +v; if (v === '' || !Number.isFinite(x)) return scopeCtl(); sc.lvl = Math.max(-30, Math.min(30, x)); lastTrig = -1 }
    else return; save(); scopeCtl()
  });
  $('#sp1').addEventListener('click', () => probeTool(1)); $('#sp2').addEventListener('click', () => probeTool(2));
  $('#np1').addEventListener('click', () => probeTool(1)); $('#np2').addEventListener('click', () => probeTool(2));
  $('#ooff').addEventListener('click', removeProbes);
  $('#reprobe').addEventListener('click', () => { A.lastProbes = null; scopeCtl(); probeTool('both') });
  $('#unprobe').addEventListener('click', undoProbes);
  $('#orun').addEventListener('click', () => { scopeRun = !scopeRun; if (scopeRun) lastTrig = -1; scopeCtl() });
  $('#oauto').addEventListener('click', () => autoset());
  $('#play').addEventListener('click', () => setPlay(!run.on));
  $('#t1').addEventListener('click', e => { if (e.target.id === 't1b') copyTxt($('#t1c').textContent, $('#conn'), $('#cmsg')).then(() => { e.target.textContent = 'Copiada' }) });
  on('probes', () => { resetAcq(); scopeCtl() });
  on('tools', () => scopeCtl());
  showTime(); showMeas()
}
