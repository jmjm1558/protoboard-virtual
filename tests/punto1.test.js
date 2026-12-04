// Prueba del punto 1: seguidor con LM358 a ±12 V (ejemplo EX1 de la página)
const fs=require('fs');const h=fs.readFileSync(process.argv[2],'utf8');
const core=/<script id="core">([\s\S]*?)<\/script>/.exec(h)[1];
const ex=/const EX1=(\{[\s\S]*?\]\});/.exec(h)[1];
const ui=/<script>\n\{([\s\S]*?)\n\}\n<\/script>/.exec(h)[1];
eval(core+';'+/const RAILS=\[[^\n]*\];/.exec(h)[0]+';var EX='+ex+';'+(/function sanitize\(o\)\{[\s\S]*?return out\}/.exec(ui)[0])+(/function autoName[^\n]*/.exec(ui)[0])+`
const st=sanitize(EX);console.log('piezas',st.comps.length,'de',EX.comps.length,'gen',JSON.stringify(st.gen));
let fail=0;
for(const off of [0,1,-2]){st.gen={...st.gen,off};const s=simulate(st);
 const pin=p=>s.volt[s.pins.find(q=>q.k.kind==='LM358'&&q.pin===p).net];
 const ok=Math.abs(pin(8)-12)<1e-3&&Math.abs(pin(4)+12)<1e-3&&Math.abs(pin(1)-pin(3))<1e-3&&Math.abs(pin(3)-off)<1e-6;if(!ok)fail++;
 console.log((ok?'OK ':'XX ')+'offset',off,'pin8',pin(8).toFixed(3),'pin4',pin(4).toFixed(3),'pin3',pin(3).toFixed(4),'pin1',pin(1).toFixed(4),'estado',s.U.map(u=>u.st).join('/'),'I',s.S.map(x=>x.name+':'+(Math.abs(x.i)*1000).toFixed(2)+'mA').join(' '));
 console.log('  avisos',JSON.stringify(s.warns));
 for(const [o,t] of check1(st,s)){console.log('   ',o===null?'i  ':o?'OK ':'XX ',t);if(o===false)fail++}}
// recorte: 24 Vpp no cabe entre -12 y +10.5
st.gen={...st.gen,off:0,vpp:24};const s2=simulate(st);console.log('24 Vpp:',check1(st,s2).slice(-2).map(x=>x[1]).join(' | '));
st.gen={...st.gen,vpp:2,f:200000};console.log('200 kHz:',check1(st,simulate(st)).slice(-1)[0][1]);
// guardado viejo sin gen ni bornes GEN: debe cargar igual
const old=sanitize({comps:[{type:'wire',legs:['CH1+','tp2'],color:'#d62828'}],v1:12,v2:12});console.log('guardado viejo: piezas',old.comps.length,'gen',JSON.stringify(old.gen));
// errores tipicos: sin realimentacion, GEN- suelto
const b=JSON.parse(JSON.stringify(EX));b.comps=b.comps.filter(k=>!(k.legs&&k.legs[0]==='h31')&&!(k.legs&&k.legs[0]==='GEN-'));const sb=sanitize(b);sb.gen.off=1;const s3=simulate(sb);
console.log('SIN realimentacion ni GEN-:');for(const [o,t] of check1(sb,s3))if(o===false)console.log('   XX',t);
console.log(fail?'FALLAS '+fail:'TODO OK');
`);
