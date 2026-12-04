// Genera tests/fixtures/esperado-v1.json con el código VIEJO (un solo index.html, commit 15d74b0).
// Uso: git show 15d74b0:index.html > /tmp/viejo.html
//      node tests/fixtures/generar-esperado-v1.cjs /tmp/viejo.html tests/fixtures/punto-2-montaje-real.v1.json tests/fixtures/esperado-v1.json
const fs=require('fs');const h=fs.readFileSync(process.argv[2],'utf8');
const core=/<script id="core">([\s\S]*?)<\/script>/.exec(h)[1];
const ui=/<script>\n\{([\s\S]*?)\n\}\n<\/script>/.exec(h)[1];
const ex=n=>`const ${n}=`+new RegExp(`const ${n}=(\\{[\\s\\S]*?\\]\\});`).exec(h)[1]+';';
(function(){eval(core+';'+/const RAILS=\[[^\n]*\];/.exec(h)[0]+ex('EX1')+ex('EX2')+ex('EX2T')+ex('EX3')+ex('EX4')+(/function sanitize\(o\)\{[\s\S]*?return out\}/.exec(ui)[0])+(/function autoName[^\n]*/.exec(ui)[0])+`
globalThis.L={sanitize,simulate,check1,check2,check3,check4,EX1,EX2,EX2T,EX3,EX4}`)})();
const real=JSON.parse(fs.readFileSync(process.argv[3],'utf8'));
// un guardado viejo de pestañas (proto-tabs-v1) con el montaje real y ejemplos, sondas puestas
const tabs={v:1,active:1,tabs:[{name:'Mi montaje real',st:real,sc:{p1:'h16',p2:'j34',vd:[1,2],pos:[0,0],ac:[false,false],td:.001,src:0,lvl:0,edge:1}},{name:'Punto 1',st:L.EX1,sc:{p1:'g32',p2:'g30'}},{name:'Punto 2',st:L.EX2},{name:'Punto 2 triangular',st:L.EX2T},{name:'Punto 3',st:L.EX3},{name:'Punto 4',st:L.EX4}]};
function summary(st){const s=L.simulate(st);const nets=s.nets.map(n=>({v:+s.volt[n].toFixed(9),m:s.pins.filter(p=>p.net===n).map(p=>p.label+(p.pin?'#':'')).sort()})).sort((a,b)=>a.m.join('|').localeCompare(b.m.join('|')));
 const hasLed=st.comps.some(c=>c.type==='led'),c4=L.check4(st,s),c1=c4?null:L.check1(st,s),c2=hasLed?L.check2(st,s):null,c3=hasLed?null:L.check3(st,s);
 return{nets,warns:s.warns,checks:{c1,c2,c3,c4},led:[...s.ledI].map(([id,I])=>[st.comps.find(k=>k.id===id).name,+I.toFixed(12)])}}
const out={payload:tabs,tabs:tabs.tabs.map(t=>({name:t.name,...summary(L.sanitize(t.st))}))};
// variantes del montaje real moviendo el potenciómetro
out.realPos=[0,.25,.5,.75,1].map(p=>{const st=L.sanitize(real);st.comps.find(k=>k.type==='pot').pos=p;return{pos:p,...summary(st)}});
fs.writeFileSync(process.argv[4],JSON.stringify(out));console.log('ok',out.tabs.map(t=>t.name+':'+t.nets.length).join(' '))
