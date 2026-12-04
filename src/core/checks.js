// Chequeo contra el esquema de cada punto de la Práctica 6 (Taller IV): regla por regla, con la causa.
import { simulate } from './dc.js';
import { legsOf } from './geometry.js';
import { genOf, SHAPES, fmtHz, fmtR, fmtC, capCode, capOf } from './format.js';
export function check2(st,sim){
 const k=st.comps.find(c=>c.type==='chip'&&c.kind==='LM324');if(!k)return null;
 const P=p=>sim.pins.find(q=>q.k===k&&q.pin===p),v=p=>sim.volt[P(p).net],net=p=>P(p).net,out=[];
 const add=(ok,t)=>out.push([ok,t]);const f2=x=>x.toFixed(2)+' V';
 add(Math.abs(v(4)-12)<.6,`Pin 4 en +12 V (tiene ${f2(v(4))})`);
 add(net(11)===sim.ref,`Pin 11 en GND (tiene ${f2(v(11))})`);
 const cur=sim.pins.find(p=>p.kind==='pot-w'&&p.net===net(3)),gp=!cur&&sim.pins.find(p=>p.kind==='term'&&p.h==='GEN+'&&p.net===net(3));
 add([5,10,12].every(p=>net(p)===net(3))&&!!(cur||gp),`Pines 3, 5, 10 y 12 unidos entre sí y al ${gp?'+ del generador':'cursor del potenciómetro'}${[5,10,12].filter(p=>net(p)!==net(3)).length?' (separados del 3: '+[5,10,12].filter(p=>net(p)!==net(3)).join(', ')+')':''}${cur||gp?'':' (el cursor no llega)'}`);
 const bad=[1,2,4,6,7,8,9,11,13,14].filter(p=>net(p)===net(3));
 add(!bad.length,`El nodo del cursor no toca otros pines del chip${bad.length?' (toca el '+bad.join(', ')+')':''}`);
 [[2,4],[6,3],[9,2],[13,1]].forEach(([p,t])=>add(Math.abs(v(p)-t)<.15,`Pin ${p} a ${t}.0 V por el divisor (tiene ${f2(v(p))})`));
 const pk=st.comps.find(c=>c.type==='pot');
 if(pk){const e=sim.pins.filter(p=>p.k===pk&&p.kind==='pot-e').map(p=>sim.volt[p.net]).sort((a,b)=>a-b);add(Math.abs(e[0])<.05&&Math.abs(e[1]-5)<.2,`Extremos del potenciómetro en GND y +5 V (tienen ${f2(e[0])} y ${f2(e[1])})`)}
 else if(gp){const g=genOf(st.gen),lo=g.off-g.vpp/2,hi=g.off+g.vpp/2,gm=sim.pins.find(p=>p.kind==='term'&&p.h==='GEN-');
  add(g.vpp>0&&lo>=-.3&&hi<=5.5&&!!gm&&gm.net===sim.ref,`Generador en lugar del potenciómetro: ${SHAPES[g.shape]} de ${g.vpp} Vpp con offset ${g.off} V, va de ${lo.toFixed(2)} a ${hi.toFixed(2)} V${lo<-.3?'. Baja de −0.3 V, más de lo que admiten las entradas del LM324: pon el offset en la mitad de la amplitud':''}${hi>5.5?'. Pasa de 5 V: arriba los cuatro LED quedan prendidos':''}${!gm||gm.net!==sim.ref?'. El − del generador no está en GND':''}`)}
 else add(false,'Falta el potenciómetro');
 for(const[p,d]of[[1,'D4'],[7,'D3'],[8,'D2'],[14,'D1']]){
  const o=P(p),oth=sim.pins.filter(q=>q.net===o.net&&q!==o&&q.kind!=='wire');
  const rs=oth.filter(q=>q.kind==='res');let ok=rs.length===1&&oth.length===1,txt=`Pin ${p} (LED ${d}): solo una resistencia`;
  if(ok){const r2=sim.pins.find(q=>q.k===rs[0].k&&q!==rs[0]),a=sim.pins.find(q=>q.kind==='led-a'&&q.net===r2.net);
   if(!a){ok=false;txt+=', pero la resistencia no llega a una pata larga de LED'}else{const c=sim.pins.find(q=>q.k===a.k&&q.kind==='led-c');if(c.net!==sim.ref){ok=false;txt+=`, pero la pata corta de ${a.k.name} no está en GND`}else txt+=` → ${a.k.name} → GND`}}
  else txt+=oth.length?` (tiene: ${oth.map(q=>q.label).join(', ')})`:' (no tiene nada)';
  add(ok,txt)}
 const cp=st.comps.find(c=>c.type==='cap');
 if(cp){const ns=legsOf(cp).map(h=>sim.pins.find(q=>q.k===cp&&q.h===h).net);add(ns.includes(net(4))&&ns.includes(sim.ref),'Capacitor 104 entre el pin 4 y GND')}else add(false,'Falta el capacitor 104 entre el pin 4 y GND');
 return out}
export function check1(st,sim){
 const k=st.comps.find(c=>c.type==='chip'&&c.kind==='LM358');if(!k)return null;
 const P=p=>sim.pins.find(q=>q.k===k&&q.pin===p),v=p=>sim.volt[P(p).net],net=p=>P(p).net,out=[],add=(ok,t)=>out.push([ok,t]),f2=x=>(Math.abs(x)<.005?0:x).toFixed(2)+' V';
 const T=t=>sim.pins.find(p=>p.kind==='term'&&p.h===t);
 add(Math.abs(v(8)-12)<.6,`Pin 8 (V+) en +12 V (tiene ${f2(v(8))})`);
 add(Math.abs(v(4)+12)<.6,`Pin 4 (V−) en −12 V (tiene ${f2(v(4))})`);
 const a=T('CH1-'),b=T('CH2+');
 add(!!a&&!!b&&a.net===b.net,`− de CH1 y + de CH2 unidos (GND)${!a||!b?` (falta conectar ${[!a&&'el − de CH1',!b&&'el + de CH2'].filter(Boolean).join(' y ')})`:a.net!==b.net?' (están en nodos distintos)':''}`);
 const oth=[3,4,5,6,7,8].filter(p=>net(p)===net(2));
 add(net(2)===net(1)&&!oth.length,`Pin 2 unido al pin 1 y a nada más del chip${net(2)!==net(1)?' (no está unido al pin 1)':''}${oth.length?' (también toca el pin '+oth.join(', ')+')':''}`);
 const gp=T('GEN+'),gm=T('GEN-');
 add(!!gp&&gp.net===net(3),`Pin 3 al + del generador${gp?gp.net===net(3)?'':' (el + del generador está en otro nodo)':' (el + del generador no está conectado)'}`);
 add(!!gm&&gm.net===sim.ref&&sim.pins.some(p=>p.kind==='term'&&p.h!=='GEN-'&&p.net===sim.ref),`− del generador a GND${gm?gm.net===sim.ref?'':' (está en otro nodo)':' (no está conectado)'}`);
 const caps=st.comps.filter(c=>c.type==='cap');
 add(caps.some(c=>{const ns=legsOf(c).map(sim.nd);return ns.includes(net(8))&&ns.includes(sim.ref)}),caps.length?'Capacitor 104 entre el pin 8 y GND':'Falta el capacitor 104 entre el pin 8 y GND');
 add(!!gp&&Math.abs(v(1)-v(3))<.05,`Salida (pin 1) igual a la entrada (pin 3): ${f2(v(1))} y ${f2(v(3))}`);
 const uB=sim.warns.some(w=>w[0]==='w'&&w[1].startsWith(k.name+' ')&&w[1].includes('unidad B'));
 if(uB)add(null,'La unidad B (pines 5, 6 y 7) no se usa y queda sin conectar, como en el esquema.');
 const g=genOf(st.gen);
 if(gp&&g.vpp>0&&Math.abs(v(1)-v(3))<.05){const at=o=>{const s=simulate({...st,gen:{...g,off:o}}),pv=p=>s.volt[s.pins.find(q=>q.k.id===k.id&&q.pin===p).net];return[pv(3),pv(1)]};
  const[i1,o1]=at(g.off-g.vpp/2),[i2,o2]=at(g.off+g.vpp/2),clip=Math.abs(o1-i1)>.05||Math.abs(o2-i2)>.05;
  add(clip?false:null,`Con la señal (${SHAPES[g.shape]}, ${g.vpp} Vpp, ${fmtHz(g.f)}): la entrada va de ${f2(i1)} a ${f2(i2)} y la salida de ${f2(o1)} a ${f2(o2)}.${clip?' La salida se recorta: el LM358 no llega hasta la alimentación (arriba se queda 1.5 V por debajo de V+).':''}`);
  const sr=g.shape==='seno'?2*Math.PI*g.f*g.vpp/2:g.shape==='tri'?2*g.f*g.vpp:0;
  if(sr>.3e6)add(null,`La entrada sube hasta ${(sr/1e6).toPrecision(2)} V/µs y el LM358 solo sigue 0.3 V/µs (slew rate): en el montaje real la salida sale deformada a esa frecuencia.`)}
 return out}
export function check3(st,sim){
 const k=st.comps.find(c=>c.type==='chip'&&c.kind==='LM324');if(!k)return null;
 const P=p=>sim.pins.find(q=>q.k===k&&q.pin===p),v=p=>sim.volt[P(p).net],net=p=>P(p).net,out=[],add=(ok,t)=>out.push([ok,t]),f2=x=>(Math.abs(x)<.005?0:x).toFixed(2)+' V';
 const T=t=>sim.pins.find(p=>p.kind==='term'&&p.h===t);
 add(Math.abs(v(4)-12)<.6,`Pin 4 (V+) en +12 V (tiene ${f2(v(4))})`);
 add(Math.abs(v(11)+12)<.6,`Pin 11 (V−) en −12 V (tiene ${f2(v(11))})`);
 const gp=T('GEN+'),gm=T('GEN-');
 add(!!gp&&gp.net===net(3),`Etapa A: pin 3 al + del generador (V1)${gp?gp.net===net(3)?'':' (el + del generador está en otro nodo)':' (el + del generador no está conectado)'}`);
 add(!!gm&&gm.net===sim.ref,`− del generador a GND${gm?gm.net===sim.ref?'':' (está en otro nodo)':' (no está conectado)'}`);
 const nog=[5,10].filter(p=>net(p)!==sim.ref);
 add(!nog.length,`Pines 5 y 10 (entradas + de las etapas B y C) a GND${nog.length?' (no está: pin '+nog.join(' y ')+')':''}`);
 const w=sim.pins.find(p=>p.kind==='pot-w'),v2=w?sim.volt[w.net]:NaN;
 add(!!w&&Math.abs(v2-.5)<.02,w?`V2 en el cursor del potenciómetro: 0.500 V (tiene ${v2.toFixed(3)} V${Math.abs(v2-.5)<.02?'':', mueve RV1'})`:'Falta el potenciómetro que da V2');
 const caps=st.comps.filter(c=>c.type==='cap');
 add(caps.some(c=>{const ns=legsOf(c).map(sim.nd);return ns.includes(net(4))&&ns.includes(sim.ref)}),caps.length?'Capacitor 104 entre el pin 4 y GND':'Falta el capacitor 104 entre el pin 4 y GND');
 if(gp&&Math.abs(v(4)-12)<.6&&Math.abs(v(11)+12)<.6){const g=genOf(st.gen);
  const at=o=>{const s=simulate({...st,gen:{...g,off:o}}),pv=p=>s.volt[s.pins.find(q=>q.k.id===k.id&&q.pin===p).net];return[pv(3),pv(1),pv(7),pv(8)]};
  const[a0,A0,B0,O0]=at(0),[a1,A1]=at(.4),K1=(A1-A0)/(a1-a0),K2=-B0/v2,sum=-(A0+B0);
  add(K1>1,`Etapa A (no inversora): K1 = VA / V1 = ${K1.toFixed(2)}, en fase con V1`);
  add(K2>0&&isFinite(K2),`Etapa B (inversora): VB = ${f2(B0)}, K2 = −VB / V2 = ${isFinite(K2)?K2.toFixed(2):'?'}`);
  add(Math.abs(O0-sum)<.05,`Etapa C (sumador): Vout = −(VA + VB) = ${f2(sum)} con V1 = 0 (tiene ${f2(O0)})`);
  const[i1,,,o1]=at(g.off-g.vpp/2),[i2,,,o2]=at(g.off+g.vpp/2),sat=Math.max(Math.abs(o1),Math.abs(o2))>9.5;
  add(sat?false:null,`Con V1 de ${g.vpp} Vpp: Vout va de ${f2(Math.min(o1,o2))} a ${f2(Math.max(o1,o2))} (${Math.abs(o2-o1).toFixed(2)} Vpp, invertida, nivel continuo ${f2((o1+o2)/2)})${sat?'. Se satura: baja la amplitud de V1':''}.`)}
 if(sim.warns.some(x=>x[1].startsWith(k.name+' ')&&x[1].includes('unidad D')))add(null,'La unidad D (pines 12, 13 y 14) no se usa y queda sin conectar, como en el esquema.');
 return out}
export function check4(st,sim){
 const k=st.comps.find(c=>c.type==='chip'&&c.kind==='LM358');if(!k)return null;
 const P=p=>sim.pins.find(q=>q.k===k&&q.pin===p),v=p=>sim.volt[P(p).net],net=p=>P(p).net,out=[],add=(ok,t)=>out.push([ok,t]),f2=x=>(Math.abs(x)<.005?0:x).toFixed(2)+' V';
 const between=(c,a,b)=>{const ns=legsOf(c).map(sim.nd);return ns.includes(a)&&ns.includes(b)&&a!==b};
 const Cf=st.comps.filter(c=>c.type==='cap'&&between(c,net(2),net(1)));if(!Cf.length)return null;
 const T=t=>sim.pins.find(p=>p.kind==='term'&&p.h===t),near=(x,y)=>Math.abs(x-y)/y<.06;
 add(Math.abs(v(8)-12)<.6,`Pin 8 (V+) en +12 V (tiene ${f2(v(8))})`);
 add(Math.abs(v(4)+12)<.6,`Pin 4 (V−) en −12 V (tiene ${f2(v(4))})`);
 add(net(3)===sim.ref,`Pin 3 (entrada +) a GND${net(3)===sim.ref?'':` (tiene ${f2(v(3))} y no está en el nodo de GND)`}`);
 const gp=T('GEN+'),gm=T('GEN-');
 const Ri=st.comps.filter(c=>c.type==='res'&&gp&&between(c,gp.net,net(2)));
 add(Ri.length===1&&near(Ri[0].r,1e4),Ri.length?`R de entrada entre el + del generador y el pin 2: ${Ri.map(c=>`${c.name} de ${fmtR(c.r)}`).join(', ')}${Ri.length===1&&near(Ri[0].r,1e4)?'':' (el esquema pide 10 kΩ)'}`:gp?'Falta la R de 10 kΩ entre el + del generador y el pin 2':'Falta conectar el + del generador a la R de entrada');
 const C=Cf[0],c=capOf(C);add(Cf.length===1&&near(c,1e-8),`C entre el pin 2 y el pin 1: ${C.name} de ${fmtC(c)} (${capCode(c)})${near(c,1e-8)?'':', el esquema pide 10 nF (103)'}`);
 const Rp=st.comps.filter(c=>c.type==='res'&&between(c,net(2),net(1)));
 add(Rp.length===1&&near(Rp[0].r,1e5),Rp.length?`Rp en paralelo con C (pin 2 a pin 1): ${Rp.map(c=>`${c.name} de ${fmtR(c.r)}`).join(', ')}${Rp.length===1&&near(Rp[0].r,1e5)?'':' (el esquema pide 100 kΩ)'}`:'Falta Rp de 100 kΩ entre el pin 2 y el pin 1. Sin ella el offset del chip carga C hasta saturar la salida en una fracción de segundo.');
 add(!!gm&&gm.net===sim.ref,`− del generador a GND${gm?gm.net===sim.ref?'':' (está en otro nodo)':' (no está conectado)'}`);
 const caps=st.comps.filter(c=>c.type==='cap');
 add(caps.some(c=>between(c,net(8),sim.ref)),'Capacitor 104 entre el pin 8 y GND');
 const g=genOf(st.gen);
 if(Ri.length===1&&Rp.length===1&&gp&&g.vpp>0){const r=Ri[0].r,rp=Rp[0].r,K=rp/r,tau=rp*c,w=2*Math.PI*g.f,fc=1/(2*Math.PI*tau),Vm=g.vpp/2;
  let txt=`Corte de Rp con C: 1/(2π·Rp·C) = ${fmtHz(fc)}. `;
  if(g.shape==='cuad')txt+=`Con cuadrada de ${g.vpp} Vpp a ${fmtHz(g.f)} la salida es una triangular de 2·(Rp/R)·Vm·tanh(T/(4·Rp·C)) = ${(2*K*Vm*Math.tanh(1/g.f/(4*tau))).toFixed(2)} Vpp (sin Rp: ${(Vm/(2*g.f)/(r*c)*1).toFixed(2)} Vpp).`;
  else if(g.shape==='seno'){const H=K/Math.hypot(1,w*tau);txt+=`Con seno de ${g.vpp} Vpp a ${fmtHz(g.f)}: salida de ${(g.vpp*H).toFixed(2)} Vpp (ganancia ${H.toFixed(2)}) que adelanta ${(180-Math.atan(w*tau)*180/Math.PI).toFixed(1)}° a la entrada.`}
  else txt+='Con triangular la salida sale hecha de tramos de parábola, parecida a un seno.';
  const sat=12-1.5;if(g.shape==='cuad'&&2*K*Vm*Math.tanh(1/g.f/(4*tau))/2+Math.abs(K*g.off)>sat)txt+=' Así la salida se satura: baja la amplitud o sube la frecuencia.';
  add(null,txt)}
 if(gp)add(Math.abs(v(1)+(Rp.length===1&&Ri.length===1?Rp[0].r/Ri[0].r:0)*g.off)<.1?null:false,`En DC (generador en su offset de ${g.off} V) la salida queda en ${f2(v(1))}.`);
 if(sim.warns.some(w=>w[0]==='w'&&w[1].startsWith(k.name+' ')&&w[1].includes('unidad B')))add(null,'La unidad B (pines 5, 6 y 7) no se usa y queda sin conectar, como en el esquema.');
 return out}
