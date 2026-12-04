// Mesa con varias placas: placas independientes, "Unir buses", placas giradas, placa perforada,
// cables a lápiz (simplificación, puntos relativos, forma recta) y color automático.
import { L } from './core.js';
const { sanitize, simulate, blank, addBoard, rotateBoard, railJumpers, nodeOf, pos, validHole, boardSize, boardHoles, nearestHole, autoWireColor, strokeToPts, fromRel, toRel, orthoSnap, rdp, BOARD_TYPES, P } = L;
let fail = 0; const ok = (c, t) => { if (!c) fail++; console.log((c ? 'OK ' : 'XX ') + ' ' + t) };
const W = (a, b, color = '#13894f') => ({ type: 'wire', legs: [a, b], color });

console.log('== dos placas: independientes hasta que se unen los buses');
{
  const st = blank(); addBoard(st, 'bb400');
  st.comps.push(W('CH1+', 'B1:tp2', '#d62828'), W('CH1-', 'B1:tn2', '#222'), { type: 'res', legs: ['B2:tp8', 'B2:a10'], r: 1000 }, { type: 'res', legs: ['B2:b10', 'B2:tn8'], r: 1000 });
  let s = sanitize(st), sim = simulate(s);
  ok(sim.nd('B1:tp10') !== sim.nd('B2:tp8'), `sin unir: B1:tp10 y B2:tp8 en nodos distintos (${sim.nd('B1:tp10')} / ${sim.nd('B2:tp8')})`);
  ok(Math.abs(sim.volt[sim.nd('B2:a10')]) < 1e-9, `sin unir: el divisor de B2 no tiene alimentación (${sim.volt[sim.nd('B2:a10')].toFixed(3)} V)`);
  const j = railJumpers(s, 'B1', 'B2'); ok(j && j.length === 4, `Unir buses crea ${j?.length} puentes: ${j?.map(w => w.legs.join('→')).join(', ')}`);
  for (const w of j) { s.comps.push({ ...w, id: s.seq++, name: 'J' + s.seq }) }
  sim = simulate(s);
  ok(sim.nd('B1:tp10') === sim.nd('B2:tp8') && sim.nd('B1:tn40') === sim.nd('B2:tn20'), 'unidas: los buses tp y tn de B1 y B2 son el mismo nodo');
  ok(Math.abs(sim.volt[sim.nd('B2:a10')] - 6) < 1e-4, `unidas: el divisor de B2 marca ${sim.volt[sim.nd('B2:a10')].toFixed(4)} V (esperado 6 V)`);
  ok(railJumpers(s, 'B1', 'B1') === null, 'Unir buses con la misma placa no hace nada');
}

console.log('== placa girada: posiciones de los huecos y nodos');
{
  const R = [[18, 0], [0, 18], [-18, 0], [0, -18]];
  for (const rot of [0, 90, 180, 270]) {
    const st = blank(); st.boards = [{ id: 'B1', type: 'bb400', x: 1000, y: 500, rot }];
    const p = h => pos('B1:' + h, st), d = (a, b) => [p(b)[0] - p(a)[0], p(b)[1] - p(a)[1]], [w, h] = boardSize(st.boards[0]);
    const step = d('a1', 'a2'), down = d('a1', 'b1'), k = rot / 90, exp = R[k], expDown = R[(k + 1) % 4];
    const inside = boardHoles(BOARD_TYPES.bb400).every(q => { const [x, y] = p(q.l); return x > 1000 && x < 1000 + w && y > 500 && y < 500 + h });
    ok(step[0] === exp[0] && step[1] === exp[1] && down[0] === expDown[0] && down[1] === expDown[1] && inside, `giro ${rot}°: a1→a2 = (${step}), a1→b1 = (${down}), tamaño ${w}×${h}, todos los huecos dentro de la placa`);
    const s = sanitize({ ...st, comps: [W('CH1+', 'B1:tp2'), W('CH1-', 'B1:tn2'), { type: 'res', legs: ['B1:tp4', 'B1:c12'], r: 2000 }, { type: 'res', legs: ['B1:a12', 'B1:tn6'], r: 1000 }] }), sim = simulate(s);
    ok(Math.abs(sim.volt[sim.nd('B1:e12')] - 4) < 1e-4 && sim.nd('B1:e12') !== sim.nd('B1:f12'), `giro ${rot}°: fila 12 a–e a ${sim.volt[sim.nd('B1:e12')].toFixed(3)} V y separada de f–j`);
  }
  const b = { id: 'B1', type: 'bb830', x: 150, y: 20, rot: 0 }, st = blank(); st.boards = [b]; const before = pos('B1:a1', st); rotateBoard(b); rotateBoard(b); rotateBoard(b); rotateBoard(b);
  ok(b.rot === 0 && Math.hypot(pos('B1:a1', st)[0] - before[0], pos('B1:a1', st)[1] - before[1]) <= 9, `cuatro giros de 90° vuelven a la posición inicial (B1 en ${b.x},${b.y})`);
}

console.log('== placa perforada: cada hueco es su propio nodo');
{
  const st = blank(); const pb = addBoard(st, 'perf'), def = BOARD_TYPES.perf, H = boardHoles(def).map(h => pb.id + ':' + h.l);
  const nodes = new Set(H.map(h => nodeOf(h, st)));
  ok(nodes.size === H.length && H.length === def.cols * def.rows, `${H.length} huecos, ${nodes.size} nodos distintos`);
  st.comps.push(W('CH1+', pb.id + ':a1'), W('CH1-', pb.id + ':c1'), { type: 'res', legs: [pb.id + ':a2', pb.id + ':c2'], r: 1000 });
  let sim = simulate(sanitize(st)); ok(Math.abs(sim.S.find(x => x.name === 'CH1').i) < 1e-6, `resistencia en pads vecinos sin soldar: no circula corriente (${(sim.S.find(x => x.name === 'CH1').i*1e9).toFixed(1)} nA de la conductancia mínima del solver)`);
  st.comps.push(W(pb.id + ':a1', pb.id + ':a2'), W(pb.id + ':c1', pb.id + ':c2'));
  sim = simulate(sanitize(st)); ok(Math.abs(sim.S.find(x => x.name === 'CH1').i * 1000 - 12) < 1e-3, `con dos puentes: ${(sim.S.find(x => x.name === 'CH1').i * 1000).toFixed(3)} mA (12 V / 1 kΩ)`);
  ok(validHole(pb.id + ':t30', st) && !validHole(pb.id + ':u1', st) && !validHole(pb.id + ':a31', st), 'perforada 30 × 20: t30 existe, u1 y a31 no');
  const chip = sanitize({ ...st, comps: [{ type: 'chip', kind: 'LM358', b: pb.id, c: 5, flip: false, top: 'd' }] }).comps[0];
  ok(chip && L.chipLegs(chip).join(' ') === `${pb.id}:g5 ${pb.id}:g6 ${pb.id}:g7 ${pb.id}:g8 ${pb.id}:d8 ${pb.id}:d7 ${pb.id}:d6 ${pb.id}:d5`, `LM358 en la perforada: pines 1–8 en ${chip && L.chipLegs(chip).map(h => h.split(':')[1]).join(' ')}`);
}

console.log('== lápiz: trazo torcido → cable con puntas pegadas a los huecos');
{
  const st = blank(), A = pos('B1:a10', st), B = pos('B1:j20', st), stroke = [];
  for (let i = 0; i <= 60; i++) { const t = i / 60; stroke.push([A[0] + 5 + (B[0] - A[0] - 9) * t + 30 * Math.sin(t * Math.PI * 2) + (i % 3) * 1.5, A[1] - 4 + (B[1] - A[1] + 7) * t - 25 * Math.sin(t * Math.PI) + (i % 2) * 2]) }
  const a = nearestHole(st, ...stroke[0], P * 1.2, true), b = nearestHole(st, ...stroke.at(-1), P * 1.2, true);
  ok(a === 'B1:a10' && b === 'B1:j20', `puntas pegadas: ${a} y ${b} (el trazo empezó a 6 px y terminó a 5 px)`);
  const pts = strokeToPts(stroke, pos(a, st), pos(b, st));
  ok(pts.length >= 3 && pts.length <= 10, `${stroke.length} muestras del trazo → ${pts.length} puntos de control`);
  const back = pts.map(p => fromRel(A, B, p)), rel = back.map(p => toRel(A, B, p));
  ok(rel.every((r, i) => Math.abs(r[0] - pts[i][0]) < 1e-9 && Math.abs(r[1] - pts[i][1]) < 1e-9), 'puntos relativos ida y vuelta exactos');
  // mover la placa: los puntos siguen al cable sin cambiar los nodos
  const s1 = sanitize({ ...st, comps: [W('CH1+', 'B1:tp2'), W('CH1-', 'B1:tn2'), { ...W('B1:a10', 'B1:j20'), pts }, { type: 'res', legs: ['B1:tp10', 'B1:b10'], r: 1000 }] });
  const n1 = simulate(s1).nets.length; s1.comps[2].pts[1] = [s1.comps[2].pts[1][0] + .2, s1.comps[2].pts[1][1] - .3]; const n2 = simulate(s1);
  ok(n2.nets.length === n1 && n2.nd('B1:a10') === n2.nd('B1:j20'), `mover un punto de control cambia la forma, no los nodos (${n1} nodos antes y después)`);
  // forma recta: tramos casi horizontales o verticales quedan exactos
  const Q = orthoSnap([[0, 0], [100, 8], [104, 90], [200, 95]]);
  ok(Q[1][1] === 0 && Q[2][0] === 100 && Q[2][1] === 95, `forma recta: (100,8)→(${Q[1]}), (104,90)→(${Q[2]}) con punta fija en (200,95)`);
  ok(rdp([[0, 0], [1, .1], [2, 0]], .5).length === 2, 'RDP quita los puntos que no se salen de la tolerancia');
}

console.log('== color automático');
{
  const st = sanitize({ v1: 12, v2: 12, comps: [W('CH1+', 'tp2', '#d62828'), W('CH1-', 'tn2', '#222'), W('CH2+', 'tn3', '#222'), W('CH2-', 'bn2', '#1f5fd1'), W('5V+', 'bp20'), W('5V-', 'tn20')] });
  const c = (a, b) => autoWireColor(st, [a, b], '#e6b800');
  ok(c('B1:tp30', 'B1:a30') === '#d62828', 'del bus +12 V a una fila: rojo');
  ok(c('B1:tn30', 'B1:j33') === '#222', 'del bus de GND a una fila: negro');
  ok(c('B1:bp22', 'B1:c40') === '#d62828', 'del bus de +5 V: rojo');
  ok(c('B1:bn30', 'B1:j40') === '#e6b800', 'del bus de −12 V: el color elegido (amarillo)');
  ok(c('B1:a40', 'B1:j41') === '#e6b800', 'entre dos filas sueltas: el color elegido');
  ok(c('CH1-', 'B1:a50') === '#222', 'desde el borne − de CH1: negro');
}
console.log(fail ? 'FALLAS ' + fail : 'TODO OK'); if (fail) process.exitCode = 1;
