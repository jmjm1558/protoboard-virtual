// sanitize() con montajes hostiles: claves desconocidas, nombres con HTML, huecos y colores inventados,
// números que no son finitos y __proto__. Lo que no cumple se descarta y queda en el reporte.
import { L } from './core.js';
const { sanitizeReport, sanitize } = L;
let fail = 0; const ok = (c, t) => { if (!c) fail++; console.log((c ? 'OK ' : 'XX ') + ' ' + t) };
const evil = JSON.parse(`{"v":2,"boards":[{"id":"B1","type":"bb830","x":150,"y":20,"rot":0},{"id":"B2","type":"bb400","x":0,"y":500,"rot":0,"onload":"alert(1)"}],
 "comps":[
  {"type":"res","name":"<img src=x onerror=alert(1)>","legs":["B1:a1","B1:a5"],"r":1000},
  {"type":"res","name":"\\"><script>alert(1)</script>","legs":["B1:b1","B1:b5"],"r":1000},
  {"type":"wire","legs":["B1:c1","B1:c5"],"color":"red;background:url(x)"},
  {"type":"wire","legs":["B1:d1","<svg/onload=alert(1)>"]},
  {"type":"res","legs":["B1:e1","B1:e5"],"r":1000,"onclick":"alert(1)"},
  {"type":"res","legs":["B1:f1","B1:f5"],"r":1e400},
  {"type":"wire","legs":["B1:g1","B1:g5"],"pts":[[1,"x"]]},
  {"__proto__":{"polluted":1},"type":"led","legs":["B1:h1","B1:h5"]},
  {"type":"script","legs":["B1:i1","B1:i5"]},
  {"type":"chip","kind":"constructor","c":30},
  {"type":"led","name":"D1","legs":["B1:j1","B1:j5"]}
 ],"v1":1e999,"gen":{"shape":"<b>","vpp":"NaN"},"extra":"<script>"}`);
const { st, rejected } = sanitizeReport(evil);
console.log('   descartadas:', rejected.join(' | '));
ok(st.boards.length === 1, `placa con clave desconocida descartada (quedan ${st.boards.length})`);
ok(st.comps.length === 3 && st.comps.map(k => k.name).join(',') === 'R1,R2,D1', `quedan 3 piezas válidas: ${st.comps.map(k => k.name + (k.color ? '[' + k.color + ']' : '')).join(', ')}`);
ok(st.comps.every(k => /^[\p{L}\p{N} _.+\-()#/]{1,12}$/u.test(k.name)), 'los nombres con HTML se reemplazan por un nombre automático');
ok(rejected.some(r => r.startsWith('pieza 3: color')), 'cable con color inventado ("red;background:url(x)") descartado');
ok(rejected.length === 10 && rejected.some(r => r.startsWith('clave desconocida "extra"')), `${rejected.length} entradas en el reporte de descartadas (9 piezas o placas y la clave "extra" de arriba)`);
{ const r = sanitizeReport({ comps: [], notes: '<img src=x onerror=alert(1)>\u0000' + 'x'.repeat(5000) }); ok(r.st.notes.length === 4000 && r.st.notes.startsWith('<img') && !r.st.notes.includes('\u0000') && r.rejected.some(x => x.startsWith('notas')), 'notas: se guardan como texto, sin caracteres de control y recortadas a 4000 (la página las pinta con textContent)') }
ok(sanitizeReport({ comps: [], notes: 5 }).rejected.some(x => x.startsWith('notas: no es texto')), 'notas que no son texto: se ignoran con aviso');
ok(st.v1 === 12 && st.gen.shape === 'seno' && st.gen.vpp === 2, `números no finitos y forma inventada → valores por defecto (v1 ${st.v1}, gen ${st.gen.shape} ${st.gen.vpp} Vpp)`);
ok(!('extra' in st) && ({}).polluted === undefined, 'sin claves extra arriba y sin contaminar Object.prototype');
ok(JSON.stringify(st).indexOf('<') < 0, 'el montaje limpio no contiene "<" en ningún lado');
ok(sanitize(null).comps.length === 0 && sanitize('texto').boards.length === 1 && sanitize({ comps: 'x' }).comps.length === 0, 'basura (null, texto, comps no lista) → montaje vacío con B1');
console.log(fail ? 'FALLAS ' + fail : 'TODO OK'); if (fail) process.exitCode = 1;
