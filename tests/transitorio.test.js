// Criterios de consistencia de la simulación en el tiempo (usa el mismo código de la página)
const fs=require('fs');const h=fs.readFileSync(process.argv[2],'utf8');
const core=/<script id="core">([\s\S]*?)<\/script>/.exec(h)[1];
const ui=/<script>\n\{([\s\S]*?)\n\}\n<\/script>/.exec(h)[1];
const ex=n=>`const ${n}=`+new RegExp(`const ${n}=(\\{[\\s\\S]*?\\]\\});`).exec(h)[1]+';';
(function(){eval(core+';'+/const RAILS=\[[^\n]*\];/.exec(h)[0]+ex('EX1')+ex('EX2')+ex('EX2T')+ex('EX3')+ex('EX4')+(/function sanitize\(o\)\{[\s\S]*?return out\}/.exec(ui)[0])+(/function autoName[^\n]*/.exec(ui)[0])+`
globalThis.L={sanitize,EX1,EX2,EX2T,EX3,EX4,makeTran,tranDt,autoTdiv,waveStats,phaseStats,simulate,genOf}`)})();
const {sanitize,makeTran,tranDt,autoTdiv,waveStats,phaseStats,simulate}=L;
// corre como el osciloscopio después de Autoset: tdiv = autoTdiv(f), dt = tranDt; mide en las últimas nPer periodos
function run(st,holes,{per=20,nPer=4,tdiv}={}){const g=st.gen,span=10*(tdiv||autoTdiv(g.f)),dt=tranDt(st,span);const e=makeTran(st,dt);const s=simulate(st);const nets=holes.map(s.nd);
 const tEnd=per/g.f,tm=tEnd-nPer/g.f,T=[],Y=nets.map(()=>[]);let steps=0;const c0=Date.now();
 while(e.t<tEnd-dt/2){e.step();steps++;if(e.t>=tm){T.push(e.t);nets.forEach((n,i)=>Y[i].push(e.v(n)))}}
 return{T,Y,dt,steps,ms:Date.now()-c0,iters:e.iters,e}}
const f3=x=>x.toFixed(3),out=[];
console.log('== Punto 1 (EX1, seno 100 mVpp; CH1 pin 3, CH2 pin 1)');
for(const[f,vpp]of[[1e3,.1],[70e3,.1],[700e3,.1],[1.4e6,.1],[700e3,.01],[1.4e6,.01],[700e3,.2]]){const st=sanitize(L.EX1);st.gen={...st.gen,f,vpp};const r=run(st,['g32','g30']);
 const a=waveStats(r.T,r.Y[0]),b=waveStats(r.T,r.Y[1]),p=phaseStats(a,b),av=b.vpp/a.vpp;
 console.log(`${vpp*1e3} mVpp f=${f} dt=${(r.dt*1e9).toFixed(2)}ns pasos=${r.steps} (${r.ms} ms)  Vin=${(a.vpp*1e3).toFixed(2)} mVpp Vout=${(b.vpp*1e3).toFixed(2)} mVpp Av=${av.toFixed(4)} ${(20*Math.log10(av)).toFixed(2)} dB  dt=${(p.dt*1e9).toFixed(1)} ns  fase=${p.ph.toFixed(1)}°  f medida=${a.f.toPrecision(5)}`)}
{const st=sanitize(L.EX1);st.gen={...st.gen,f:200e3,vpp:2};const r=run(st,['g32','g30']);const b=waveStats(r.T,r.Y[1]);let sl=0;for(let i=1;i<r.T.length;i++)sl=Math.max(sl,Math.abs(r.Y[1][i]-r.Y[1][i-1])/(r.T[i]-r.T[i-1]));
 console.log(`2 Vpp a 200 kHz: Vout=${b.vpp.toFixed(3)} Vpp, pendiente máx ${(sl/1e6).toFixed(3)} V/µs, media ${b.mean.toFixed(3)} V`)}
console.log('== Punto 2 con triangular (EX2T: 5 Vpp, offset 2.5 V)');
{const st=sanitize(L.EX2T);st.gen={...st.gen,f:100};const s=simulate(st);const chip=st.comps.find(k=>k.type==='chip');
 const hole=p=>s.pins.find(q=>q.k===chip&&q.pin===p).h;const r=run(st,[hole(3),hole(14),hole(8),hole(7),hole(1)],{per:6,nPer:3});
 const a=waveStats(r.T,r.Y[0]);console.log(`100 Hz: entrada ${a.min.toFixed(3)} a ${a.max.toFixed(3)} V, pasos=${r.steps} (${r.ms} ms)`);
 [14,8,7,1].forEach((p,i)=>{const y=r.Y[i+1],st2=waveStats(r.T,y),hi=y.filter(v=>v>st2.mid).length/y.length;
  // umbral: valor de la entrada cuando la salida cruza la mitad subiendo
  const up=[];for(let j=1;j<y.length;j++)if(y[j-1]<st2.mid&&y[j]>=st2.mid)up.push(r.Y[0][j].toFixed(3));
  console.log(`  pin ${p}: ${st2.min.toFixed(2)} a ${st2.max.toFixed(2)} V, ancho del pulso ${(hi*100).toFixed(1)} % del periodo = ${(hi/100*1e3).toFixed(2)} ms, sube cuando la entrada vale ${up.join(', ')} V`)})}
{const st=sanitize(L.EX2T);st.gen={...st.gen,f:1};const e=makeTran(st,tranDt(st,10*autoTdiv(1)));const names=new Map(st.comps.filter(k=>k.type==='led').map(k=>[k.id,k.name]));
 let prev='',ev=[];const c0=Date.now();while(e.t<2){e.step();const on=[...e.ledI].filter(([,I])=>I>1e-4).map(([id])=>names.get(id)).sort().join(',');if(on!==prev){ev.push(`t=${e.t.toFixed(3)}s [${on||'ninguno'}]`);prev=on}}
 console.log(`1 Hz, dt=${(e.dt*1e3).toFixed(2)} ms, 2 s simulados en ${Date.now()-c0} ms: `+ev.join('  '));}
console.log('== Punto 3 (EX3, seno 800 mVpp 1 kHz; CH1 V1 pin 3, VA pin 1, Vout pin 8)');
{const st=sanitize(L.EX3);const s=simulate(st);const chip=st.comps.find(k=>k.type==='chip');const hole=p=>s.pins.find(q=>q.k===chip&&q.pin===p).h;
 const r=run(st,[hole(3),hole(1),hole(8),hole(7)]);const[v1,va,vo,vb]=r.Y.map(y=>waveStats(r.T,y));
 console.log(`V1 ${v1.vpp.toFixed(3)} Vpp; VA ${va.vpp.toFixed(3)} Vpp, fase ${phaseStats(v1,va).ph.toFixed(1)}°; VB media ${vb.mean.toFixed(4)} V; Vout ${vo.vpp.toFixed(3)} Vpp, media ${vo.mean.toFixed(4)} V, fase ${phaseStats(v1,vo).ph.toFixed(1)}°  (pasos ${r.steps}, ${r.ms} ms)`)}
console.log('== Punto 4 (EX4; cuadrada ±1 V; CH1 entrada, CH2 salida)');
for(const f of[500,1000,2000]){const st=sanitize(L.EX4);st.gen={shape:'cuad',vpp:2,f,off:0};const r=run(st,['g24','i36'],{per:40,nPer:4});const b=waveStats(r.T,r.Y[1]);
 const th=2*10*1*Math.tanh(1/f/(4*1e-3));console.log(`f=${f}: Vout=${b.vpp.toFixed(3)} Vpp (teoría ${th.toFixed(3)}), media ${b.mean.toFixed(4)} V, dt=${(r.dt*1e6).toFixed(2)} µs, pasos=${r.steps} (${r.ms} ms)`)}
{const st=sanitize(L.EX4);st.gen={shape:'seno',vpp:2,f:1000,off:0};const r=run(st,['g24','i36'],{per:40,nPer:4});const a=waveStats(r.T,r.Y[0]),b=waveStats(r.T,r.Y[1]),p=phaseStats(a,b);
 console.log(`seno 1 Vp 1 kHz: Vout=${b.vpp.toFixed(3)} Vpp (ganancia ${(b.vpp/a.vpp).toFixed(3)}), Δt=${(p.dt*1e6).toFixed(1)} µs, φ=−360·f·Δt=${p.ph>0?'+':''}${p.ph.toFixed(1)}° (positivo: la salida adelanta a la entrada)`)}
// DC = estado estacionario: generador sin amplitud
console.log('== DC contra transitorio con vpp=0');
for(const n of['EX1','EX2','EX3','EX4','EX2T']){const st=sanitize(L[n]);st.gen={...st.gen,vpp:0};const s=simulate(st);const e=makeTran(st,1e-6);for(let i=0;i<2000;i++)e.step();let mx=0;for(const net of s.nets)mx=Math.max(mx,Math.abs(e.v(net)-s.volt[net]));console.log(`${n}: máx |V(t=2ms) − V(DC)| = ${mx.toExponential(2)} V`)}
