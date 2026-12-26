// The flight path in the air: the chosen line as a thin ribbon, from the edge to the finish and on down to the landing place. When he has lost it a second piece bends from where he is back to it.
// gpu.js and gl.js draw both. L on the keyboard or a row in the settings of the headset puts it away
import {mad,clamp,sst} from './math.js';import {best,keep} from './records.js';
// does he want it? remembered, one setting for the screen and the headset
let shown=null;export const path={get on(){return shown??=best('path')!==false},set on(v){shown=!!v;keep('path',shown)},get name(){return this.on?'on':'off'},next(){this.on=!this.on;return this.name}};
export const HEAD=2,BACK=24,MOST=1000;   // rows of numbers before the points, points of the piece that leads back, points of the line at most
const DOWN=2;   // the ribbon hangs a little below the line itself: whoever flies exactly on the line has it below his eyes and not in them
// what never changes while the line stays the same: x, y, z and metres along it. after the finish an even bend down to the landing place, clear of the ground
export const ribbon=L=>{const P=L.path;if(L.ribbon_?.P===P)return L.ribbon_;const F=L.finish,Q=L.spot,far=Q?Math.hypot(...Q.map((v,i)=>v-P.at(F)[i])):0,step=Math.max(8,(F+far*1.2)/(MOST-4)),o=[],n=Math.ceil(F/step);for(let i=0;i<=n;i++){const s=F*i/n,p=P.at(s);o.push(p[0],p[1]-DOWN,p[2],s)}
  if(Q){const a=P.at(F),d=P.dir(F),b=mad(a,d,far*.45),m=Math.max(4,Math.ceil(far/step));b[1]=Math.max(b[1],Q[1]+far*.2);let s=F,w=[a[0],a[1]-DOWN,a[2]];for(let i=1;i<=m;i++){const t=i/m,p=[0,1,2].map(k=>a[k]*(1-t)*(1-t)+2*b[k]*t*(1-t)+Q[k]*t*t);p[1]=Math.max(p[1]-DOWN*(1-t),L.h(p[0],p[2])+.6+16*Math.min(t,1-t));s+=Math.hypot(p[0]-w[0],p[1]-w[1],p[2]-w[2]);o.push(...p,s);w=p}}
  return L.ribbon_={P,n:o.length/4,o:new Float32Array(o)}};
// what changes with every picture: [points of the line, how far along he is, how well he is on it, how much of it all shows], [points of the piece that leads back, how much of that shows, where the finish is, 1 when he is past it], and those points
export const wayNow=(r,L,much=1)=>{const o=r.back_??=new Float32Array((HEAD+BACK)*4),w=r.way,f=r.me,P=L.path,past=r.done!==null,lost=r.phase==='fly'&&!past?sst(.12,.85,w.show):0;o.set([ribbon(L).n,r.s,past?0:w.k,much, BACK,lost*much,L.finish,past?1:0]);if(lost<=0)return o;
  const d=Math.hypot(w.side,w.up),D=clamp(130+2.6*d,190,460),v=Math.max(f.speed,1),a=mad(f.p,f.v,26/v),b=P.at(Math.min(L.finish,r.s+26+D)),e=P.dir(Math.min(L.finish,r.s+26+D)),l=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])*1.1;
  for(let i=0;i<BACK;i++){const t=i/(BACK-1),h=t*t*(3-2*t),x=t*(1-t)*(1-t)*l/v,y=t*t*(t-1)*l,q=[0,1,2].map(k=>a[k]*(1-h)+b[k]*h+f.v[k]*x+e[k]*y);q[1]=Math.max(q[1]-DOWN,L.h(q[0],q[2])+3);o.set([...q,t],(HEAD+i)*4)}return o};
