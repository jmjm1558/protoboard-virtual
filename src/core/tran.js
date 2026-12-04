// Simulación en el tiempo: mismo MNA que simulate() con el generador como función del tiempo,
// capacitores con BDF2 y el op-amp con polo dominante (GBW) y slew rate. Más las mediciones del osciloscopio.
import { OAM } from './catalog.js';
import { simulate } from './dc.js';
import { genOf } from './format.js';
/* ---------- simulación en el tiempo ----------
   Mismo MNA que simulate(), con el generador como función del tiempo, capacitores con modelo
   compañero (BDF2, Euler hacia atrás en el primer paso) y el op-amp de modelos.lib: un polo
   dominante (GBW), slew rate por corriente limitada (tanh), A0 = 1e5, salida entre V− + 0.02 V
   y V+ − 1.5 V por 50 Ω como en DC. Sin offset ni corriente de polarización, así el estado
   estacionario con el generador en su offset es exactamente el resultado DC. */
const OA0=1e5;
// cuadrada: valor medio sobre el paso [t − dt, t], así la integral de la entrada es exacta y el flanco no corre un paso
export function genWave(g,t,dt){let p=((g.f*t+1e-9)%1+1)%1;
 if(g.shape==='cuad'&&dt>0){const F=x=>{const q=((x%1)+1)%1;return q<.5?q:1-q},fd=g.f*dt;if(fd<1)return g.off+g.vpp/2*(F(g.f*t)-F(g.f*t-fd))/fd}
 const s=g.shape==='tri'?(p<.25?4*p:p<.75?2-4*p:4*p-4):g.shape==='cuad'?(p<.5?1:-1):Math.sin(2*Math.PI*p);return g.off+g.vpp/2*s}
export const genUsed=st=>st.comps.some(k=>k.type==='wire'&&k.legs.includes('GEN+'));
// paso: al menos 200 puntos por periodo del generador y 500 por pantalla del osciloscopio
export function tranDt(st,span){let d=span/500;const g=genOf(st.gen);if(genUsed(st)&&g.vpp>0)d=Math.min(d,1/g.f/200);return d}
// bases de tiempo del osciloscopio (1-2-5) y la que pone Autoset: de 2.5 a 6 periodos en pantalla, así con el
// disparo en el centro siempre quedan al menos dos cruces de subida para medir la frecuencia
// escalas verticales del osciloscopio (1-2-5)
export const VDIVS=[1e-3,2e-3,5e-3,10e-3,20e-3,50e-3,.1,.2,.5,1,2,5,10];
export const TDIVS=[50e-9,100e-9,200e-9,500e-9,1e-6,2e-6,5e-6,10e-6,20e-6,50e-6,100e-6,200e-6,500e-6,1e-3,2e-3,5e-3,10e-3,20e-3,50e-3,100e-3,200e-3,500e-3,1];
export const autoTdiv=f=>TDIVS.find(d=>d>=.25/f*.999)||1;
export function solveFlat(A,M,W,x){
 for(let c=0;c<M;c++){let b=c,mx=Math.abs(A[c*W+c]);for(let r=c+1;r<M;r++){const a=Math.abs(A[r*W+c]);if(a>mx){mx=a;b=r}}
  if(b!==c)for(let q=c;q<W;q++){const t=A[c*W+q];A[c*W+q]=A[b*W+q];A[b*W+q]=t}
  const pv=A[c*W+c];if(Math.abs(pv)<1e-18)continue;
  for(let r=c+1;r<M;r++){const f=A[r*W+c]/pv;if(f===0)continue;A[r*W+c]=0;for(let q=c+1;q<W;q++)A[r*W+q]-=f*A[c*W+q]}}
 for(let r=M-1;r>=0;r--){let s=A[r*W+M];for(let q=r+1;q<M;q++)s-=A[r*W+q]*x[q];const d=A[r*W+r];x[r]=Math.abs(d)<1e-18?0:s/d}}
export function makeTran(st,dt0){
 const s=simulate(st),g=genOf(st.gen),n=s.idx.size,ix=x=>{const i=s.idx.get(x);return i===undefined?-1:i},GO=1/50;
 const R=s.R.map(([a,b,r])=>[ix(a),ix(b),1/r]),Cs=s.C.map(([a,b,c])=>({i:ix(a),j:ix(b),c,v0:0,v1:0}));
 const D=s.D.map(d=>({a:ix(d.a),c:ix(d.c),on:d.on,id:d.k.id,I:0})),S=s.S.map(x=>({i:ix(x.p),j:ix(x.m),v:x.v,gen:x.name==='GEN'})),nS=S.length;
 const U=s.U.filter(u=>u.st!=='off').map((u,k)=>{const m=OAM[u.k.kind];return{o:ix(u.out),p:ix(u.non),q:ix(u.inv),pc:ix(u.vcc),pe:ix(u.vee),X:n+nS+k,sr:m.sr,w:2*Math.PI*m.gbw,wp:2*Math.PI*m.gbw/OA0,x0:0,x1:0,xs:'lin',oc:'lin',dc:u}});
 const M=n+nS+U.length,W=M+1,A=new Float64Array(M*W),v=new Float64Array(M),nv=new Float64Array(M),V=i=>i<0?0:v[i];
 for(const[net,i]of s.idx)v[i]=s.volt[net];
 for(const c of Cs)c.v0=c.v1=V(c.i)-V(c.j);
 for(const u of U){const hiX=V(u.pc)-1.4,loX=V(u.pe)+.02;let x=u.dc.st==='hi'?hiX:u.dc.st==='lo'?loX:u.sr/u.wp*Math.tanh(u.w/u.sr*(V(u.p)-V(u.q)));
  x=Math.min(hiX,Math.max(loX,x));u.x0=u.x1=v[u.X]=x;u.xs=x>=hiX?'hi':x<=loX?'lo':'lin';u.oc=x>V(u.pc)-1.5?'hi':x<V(u.pe)+.02?'lo':'lin'}
 for(const d of D){const vd=V(d.a)-V(d.c);d.I=d.on?(vd-1.9)/25:0}
 let dt=dt0,tb=0,k=0,first=true,iters=0,bases={};
 // parte constante del sistema para un dt y un orden dados: gmin, R, C (conductancia), fuentes y la R de salida de cada op-amp
 function mkBase(a0){const B=new Float64Array(M*W),G=(i,j,x)=>{if(i>=0)B[i*W+i]+=x;if(j>=0)B[j*W+j]+=x;if(i>=0&&j>=0){B[i*W+j]-=x;B[j*W+i]-=x}};
  for(let i=0;i<n;i++)B[i*W+i]+=1e-9;for(const[i,j,x]of R)G(i,j,x);for(const c of Cs)G(c.i,c.j,a0*c.c/dt);
  for(let q=0;q<nS;q++){const x=S[q],r=n+q;if(x.i>=0){B[x.i*W+r]+=1;B[r*W+x.i]+=1}if(x.j>=0){B[x.j*W+r]-=1;B[r*W+x.j]-=1}}
  for(const u of U){if(u.o>=0)B[u.o*W+u.o]+=GO;B[u.X*W+u.X]=1}return B}
 const e={t:0,dt,steps:0,iters:0,ledI:new Map(D.map(d=>[d.id,d.I])),
  v(net){if(net===s.ref)return 0;const i=s.idx.get(net);return i===undefined?0:v[i]},
  setDt(d){if(d===dt)return;tb=e.t;k=0;dt=e.dt=d;first=true;bases={}},
  step(){const t=tb+(k+1)*dt,edges=x=>Math.floor(2*g.f*x+1e-9);
   // con cuadrada, el paso que contiene un flanco y el siguiente van con Euler hacia atrás: BDF2 mezclaría
   // puntos de antes y después del flanco y correría la rampa un paso entero en cada flanco
   if(!first&&g.shape==='cuad'&&S.some(x=>x.gen)&&edges(t)!==edges(t-2*dt))first=true;
   const a0=first?1:1.5,key=dt+'/'+a0,base=bases[key]||(bases[key]=mkBase(a0));
   const gv=genWave(g,t,dt);
   for(let it=0;it<60;it++){
    A.set(base);
    for(const c of Cs){const q=c.c/dt,hv=first?c.v0:2*c.v0-.5*c.v1;if(c.i>=0)A[c.i*W+M]+=q*hv;if(c.j>=0)A[c.j*W+M]-=q*hv}
    for(const d of D)if(d.on){const G=1/25;if(d.a>=0){A[d.a*W+d.a]+=G;A[d.a*W+M]+=1.9*G}if(d.c>=0){A[d.c*W+d.c]+=G;A[d.c*W+M]-=1.9*G}if(d.a>=0&&d.c>=0){A[d.a*W+d.c]-=G;A[d.c*W+d.a]-=G}}
     else{const G=1e-9;if(d.a>=0)A[d.a*W+d.a]+=G;if(d.c>=0)A[d.c*W+d.c]+=G;if(d.a>=0&&d.c>=0){A[d.a*W+d.c]-=G;A[d.c*W+d.a]-=G}}
    for(let q=0;q<nS;q++)A[(n+q)*W+M]=S[q].gen?gv:S[q].v;
    for(const u of U){const o=u.o,X=u.X;
     if(o>=0){if(u.oc==='lin')A[o*W+X]-=GO;else A[o*W+M]+=GO*(u.oc==='hi'?V(u.pc)-1.5:V(u.pe)+.02)}
     if(u.xs!=='lin'){A[X*W+M]=u.xs==='hi'?V(u.pc)-1.4:V(u.pe)+.02;continue}
     const vd=V(u.p)-V(u.q),th=Math.tanh(u.w/u.sr*vd),gg=u.w*(1-th*th),Dn=a0/dt+u.wp,hx=first?u.x0/dt:(2*u.x0-.5*u.x1)/dt;
     u.vd0=vd;u.t0=th;u.gg=gg;u.Dn=Dn;
     if(u.p>=0)A[X*W+u.p]-=gg/Dn;if(u.q>=0)A[X*W+u.q]+=gg/Dn;A[X*W+M]=(hx+u.sr*th-gg*vd)/Dn}
    solveFlat(A,M,W,nv);iters++;v.set(nv);
    let ch=false,res=0;
    for(const d of D){const vd=V(d.a)-V(d.c),on=d.on?(vd-1.9)/25>0:vd>1.9;if(on!==d.on){d.on=on;ch=true}}
    for(const u of U){const x=v[u.X],hiX=V(u.pc)-1.4,loX=V(u.pe)+.02,vd=V(u.p)-V(u.q),th=Math.tanh(u.w/u.sr*vd);let xs=u.xs;
     // residuo de la linealización de tanh en la fila del op-amp, en voltios del nodo interno
     if(xs==='lin'){res=Math.max(res,Math.abs(u.sr*(th-u.t0)-u.gg*(vd-u.vd0))/u.Dn);if(x>hiX)xs='hi';else if(x<loX)xs='lo'}
     else{const xc=((first?u.x0/dt:(2*u.x0-.5*u.x1)/dt)+u.sr*th)/(a0/dt+u.wp);if(xs==='hi'?xc<hiX:xc>loX)xs='lin'}
     const oc=x>V(u.pc)-1.5+1e-12?'hi':x<V(u.pe)+.02-1e-12?'lo':'lin';if(xs!==u.xs||oc!==u.oc){u.xs=xs;u.oc=oc;ch=true}}
    if(!ch&&res<1e-9)break}
   for(const c of Cs){c.v1=c.v0;c.v0=V(c.i)-V(c.j)}
   for(const u of U){u.x1=u.x0;u.x0=v[u.X]}
   for(const d of D){d.I=d.on?(V(d.a)-V(d.c)-1.9)/25:0;e.ledI.set(d.id,d.I)}
   k++;first=false;e.t=t;e.steps++;e.iters=iters}};
 return e}
/* mediciones de una forma de onda muestreada: pico a pico, media, cruces de subida por el nivel medio
   (con histéresis del 10 %) y de ahí la frecuencia; entre dos canales, Δt = t(CH2) − t(CH1) y φ = −360·f·Δt */
export function waveStats(t,y,n){n=n??y.length;let mx=-Infinity,mn=Infinity,sum=0;for(let i=0;i<n;i++){const a=y[i];if(a>mx)mx=a;if(a<mn)mn=a;sum+=a}
 const vpp=mx-mn,mid=(mx+mn)/2,h=vpp*.1,cr=[];let armed=false;
 if(vpp>1e-5)for(let i=1;i<n;i++){if(y[i]<mid-h)armed=true;if(armed&&y[i-1]<mid&&y[i]>=mid){cr.push(t[i-1]+(mid-y[i-1])/(y[i]-y[i-1])*(t[i]-t[i-1]));armed=false}}
 const f=cr.length>=2?(cr.length-1)/(cr[cr.length-1]-cr[0]):null;
 return{vpp,mean:n?sum/n:0,max:mx,min:mn,mid,cr,f}}
export function phaseStats(a,b){if(!a.f||!b.cr.length)return null;const T=1/a.f;let cs=0,sn=0;
 for(const t1 of a.cr){let best=null;for(const t2 of b.cr){const d=t2-t1-T*Math.round((t2-t1)/T);if(best===null||Math.abs(t2-t1)<Math.abs(best[1]))best=[d,t2-t1]}
  cs+=Math.cos(2*Math.PI*best[0]/T);sn+=Math.sin(2*Math.PI*best[0]/T)}
 const dt=Math.atan2(sn,cs)/(2*Math.PI)*T;return{dt,ph:-360*a.f*dt}}
