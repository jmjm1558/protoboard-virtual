const fs=require('fs');const h=fs.readFileSync(process.argv[2],'utf8');
const core=/<script id="core">([\s\S]*?)<\/script>/.exec(h)[1];
const ex=/const EX2=(\{[\s\S]*?\]\});/.exec(h)[1];
const ui=/<script>\n\{([\s\S]*?)\n\}\n<\/script>/.exec(h)[1];
const sanit=/function sanitize[\s\S]*?\n function autoName[^\n]*\n/.exec('\n '+ui.replace(/\nfunction /g,'\n function '));
eval(core+';var EX='+ex+';'+ (/function sanitize\(o\)\{[\s\S]*?return out\}/.exec(ui)[0])+(/function autoName[^\n]*/.exec(ui)[0])+`
const st=sanitize(EX);console.log('piezas',st.comps.length,'de',EX.comps.length);
for(const pos of [0,0.1,0.3,0.5,0.7,0.9,1]){st.comps.find(k=>k.type==='pot').pos=pos;const s=simulate(st);
 const pin=p=>s.volt[s.pins.find(q=>q.pin===p).net].toFixed(2);
 const on=st.comps.filter(k=>k.type==='led'&&s.ledI.get(k.id)>1e-4).map(k=>k.name+'='+(s.ledI.get(k.id)*1000).toFixed(2)+'mA');
 console.log('giro',pos,'cursor',pin(3),'p2',pin(2),'p6',pin(6),'p9',pin(9),'p13',pin(13),'p4',pin(4),'p11',pin(11),'out1',pin(1),'out14',pin(14),'LEDs',on.join(' '),'I',s.S.map(x=>x.name+':'+(Math.abs(x.i)*1000).toFixed(1)).join(' '));
 if(pos===0||pos===1){console.log(' avisos',JSON.stringify(s.warns));for(const [ok,t] of check2(st,s))console.log(' ',ok?'OK ':'XX ',t)}}
// falla real de un montaje: extremo de abajo del pot en pin13 en vez de GND
const b=JSON.parse(JSON.stringify(EX));b.comps=b.comps.filter(k=>!(k.type==='wire'&&k.legs[0]==='i10'));b.comps.push({type:'wire',legs:['i10','c31'],color:'#222'});
const sb=sanitize(b);sb.comps.find(k=>k.type==='pot').pos=0;const s2=simulate(sb);
console.log('BUG pot->pin13: LEDs',sb.comps.filter(k=>k.type==='led'&&s2.ledI.get(k.id)>1e-4).map(k=>k.name).join(','));for(const [ok,t] of check2(sb,s2))if(!ok)console.log('  XX',t);
// corto y LED al revés y flotante
const c=JSON.parse(JSON.stringify(EX));c.comps.push({type:'wire',legs:['CH2+','CH2-']});c.comps=c.comps.filter(k=>!(k.type==='wire'&&k.legs[0]==='c34'));
const lr=c.comps.find(k=>k.name==='D2');lr.legs=['tn45','b44'];
const s3=simulate(sanitize(c));console.log('AVISOS',JSON.stringify(s3.warns,null,0));
`);
