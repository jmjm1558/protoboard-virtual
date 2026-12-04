// Cables dibujados a mano (lápiz): el trazo se simplifica (Ramer–Douglas–Peucker), los extremos se
// pegan a los huecos y la ruta queda como una curva suave (Catmull-Rom) por unos pocos puntos de control.
// Los puntos se guardan relativos al segmento entre las dos puntas, así siguen al cable si se mueve una placa.

// [t, n]: t a lo largo de A→B y n hacia el lado, los dos en unidades de |AB|
export function toRel(A, B, p) {
  const dx = B[0] - A[0], dy = B[1] - A[1], L2 = dx * dx + dy * dy || 1, qx = p[0] - A[0], qy = p[1] - A[1];
  return [(qx * dx + qy * dy) / L2, (qy * dx - qx * dy) / L2]
}
export function fromRel(A, B, [t, n]) { const dx = B[0] - A[0], dy = B[1] - A[1]; return [A[0] + t * dx - n * dy, A[1] + t * dy + n * dx] }

function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
  if (!L2) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)
}
export function rdp(pts, eps) {
  if (pts.length < 3) return pts.slice();
  let iMax = 0, dMax = 0; const a = pts[0], b = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i++) { const d = segDist(pts[i], a, b); if (d > dMax) { dMax = d; iMax = i } }
  if (dMax <= eps) return [a, b];
  const l = rdp(pts.slice(0, iMax + 1), eps), r = rdp(pts.slice(iMax), eps);
  return l.slice(0, -1).concat(r)
}
// curva suave por todos los puntos: Catmull-Rom uniforme convertida a Bézier cúbicas
export function smoothPath(P) {
  if (P.length < 2) return '';
  const f = v => +v.toFixed(1);
  let d = `M${f(P[0][0])} ${f(P[0][1])}`;
  if (P.length === 2) return d + ` L${f(P[1][0])} ${f(P[1][1])}`;
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || P[i + 1];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`
  }
  return d
}
// muestras de la curva (para saber dónde se hizo doble clic o qué tan cerca pasa)
export function sampleSmooth(P, per = 12) {
  if (P.length < 3) return P.slice(); const out = [P[0]];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || P[i + 1];
    for (let s = 1; s <= per; s++) {
      const t = s / per, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(k => .5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)))
    }
  }
  return out
}
// trazo del lápiz → puntos de control relativos. A y B son las posiciones de los huecos donde se pegaron
// las puntas; el trazo se simplifica con tolerancia eps y se queda con a lo sumo maxPts puntos interiores.
export function strokeToPts(stroke, A, B, eps = 6, maxPts = 10) {
  if (stroke.length < 2) return [];
  const s = stroke.slice(); s[0] = A; s[s.length - 1] = B;
  let e = eps, simp = rdp(s, e);
  while (simp.length - 2 > maxPts) { e *= 1.4; simp = rdp(s, e) }
  // puntos muy pegados a las puntas no aportan forma: se quitan
  const inner = simp.slice(1, -1).filter(p => Math.hypot(p[0] - A[0], p[1] - A[1]) > 9 && Math.hypot(p[0] - B[0], p[1] - B[1]) > 9);
  return inner.map(p => toRel(A, B, p).map(v => +v.toFixed(4)))
}
// dónde insertar un punto nuevo: el tramo de la poligonal de control más cercano al punto
export function insertIndex(P, q) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < P.length - 1; i++) { const d = segDist(q, P[i], P[i + 1]); if (d < bd) { bd = d; best = i } }
  return best // el punto nuevo va entre P[best] y P[best+1], o sea en pts[best]
}

/* ---------- forma "Recta": tramos rectos por los puntos de control, con esquinas redondeadas ---------- */
// tramos casi horizontales o casi verticales (menos de deg grados) quedan exactos. Las puntas no se mueven:
// el último tramo se endereza moviendo el último punto interior.
export function orthoSnap(P, deg = 10) {
  const Q = P.map(p => p.slice()), tn = Math.tan(deg * Math.PI / 180), n = Q.length;
  const fix = (a, b, moveB) => { const dx = b[0] - a[0], dy = b[1] - a[1]; const m = moveB ? b : a, o = moveB ? a : b; if (Math.abs(dy) <= tn * Math.abs(dx)) m[1] = o[1]; else if (Math.abs(dx) <= tn * Math.abs(dy)) m[0] = o[0] };
  for (let i = 1; i < n - 1; i++) fix(Q[i - 1], Q[i], true);
  if (n > 2) fix(Q[n - 2], Q[n - 1], false);
  return Q
}
export function polyPath(P, r = 7) {
  if (P.length < 2) return ''; const f = v => +v.toFixed(1); let d = `M${f(P[0][0])} ${f(P[0][1])}`;
  for (let i = 1; i < P.length - 1; i++) {
    const a = P[i - 1], b = P[i], c = P[i + 1], l1 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, l2 = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1, rr = Math.min(r, l1 / 2, l2 / 2);
    const p1 = [b[0] + (a[0] - b[0]) * rr / l1, b[1] + (a[1] - b[1]) * rr / l1], p2 = [b[0] + (c[0] - b[0]) * rr / l2, b[1] + (c[1] - b[1]) * rr / l2];
    d += ` L${f(p1[0])} ${f(p1[1])} Q${f(b[0])} ${f(b[1])} ${f(p2[0])} ${f(p2[1])}`
  }
  const z = P[P.length - 1]; return d + ` L${f(z[0])} ${f(z[1])}`
}
