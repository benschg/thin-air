// Smoke, dust, torn needles, and the motes in the air that show how fast it goes by.
import {clamp,mix,sst} from './math.js';
const R=(a,b)=>a+(b-a)*Math.random();
export class Puffs{
  constructor(){this.P=[];this.out=new Float32Array(1600*12);this.n=0;this.m=Array.from({length:150},()=>[R(0,1),R(0,1),R(0,1),R(.5,1.5)])}
  add(p,v,o){if(this.P.length<1380)this.P.push({p:[...p],v:[...v],t:0,life:1,size:.2,grow:.5,c:[.6,.6,.6],a:.3,drag:1.5,g:0,k:0,...o})}
  smoke(p,v,c,k=1){this.add(p,[v[0]*.10+R(-.5,.5),v[1]*.10+R(-.5,.5),v[2]*.10+R(-.5,.5)],{life:R(3.6,5.4),size:R(.16,.26),grow:R(.55,.85),c,a:.42*k,drag:1.6})}
  burst(p,v,n,c,k=1){for(let i=0;i<n;i++)this.add([p[0]+R(-.4,.4),p[1]+R(-.2,.4),p[2]+R(-.4,.4)],[v[0]*R(.05,.55)+R(-3,3),Math.abs(v[1])*R(0,.35)+R(.4,4),v[2]*R(.05,.55)+R(-3,3)],{life:R(1.2,3.4),size:R(.2,.6)*k,grow:R(.8,2.2),c,a:R(.18,.5),drag:2.2,g:-1.2});
    for(let i=0;i<n*.8;i++)this.add(p,[v[0]*R(.2,.9)+R(-5,5),R(1,8),v[2]*R(.2,.9)+R(-5,5)],{life:R(.6,1.6),size:R(.012,.045)*k,grow:0,c:c.map(x=>x*.6),a:1,drag:.3,g:-9,k:1})}
  step(dt){for(const q of this.P){q.t+=dt;const f=Math.exp(-q.drag*dt);for(let i=0;i<3;i++){q.v[i]*=f;q.p[i]+=q.v[i]*dt}q.v[1]+=q.g*dt}this.P=this.P.filter(q=>q.t<q.life)}
  // cam: where it is and how it moves. shutter: how long it is open, seconds
  pack(cam,camV,shutter,motes=1){const L=[];for(const q of this.P){const x=q.p[0]-cam.c[0],y=q.p[1]-cam.c[1],z=q.p[2]-cam.c[2],f=x*cam.F[0]+y*cam.F[1]+z*cam.F[2];if(f<.2)continue;L.push([f,q,x,y,z])}L.sort((a,b)=>b[0]-a[0]);let n=0;const o=this.out;
    for(const[,q,x,y,z]of L){const e=q.t/q.life,a=q.a*sst(0,q.k?.04:.014,e)*(q.k?1-e*e:Math.pow(1-e,1.5)),s=q.size+q.grow*Math.pow(q.t,.7),k=q.k?.5*shutter:0;o.set([x,y,z,s, (q.v[0]-camV[0])*k,(q.v[1]-camV[1])*k,(q.v[2]-camV[2])*k,q.k, ...q.c,a],n++*12)}
    const B=34;for(const m of this.m){const w=i=>{const c=cam.c[i]+cam.F[i]*B*.42;return((m[i]*B-c)%B+B)%B-B/2+cam.F[i]*B*.42},x=w(0),y=w(1),z=w(2),d=Math.hypot(x,y,z);if(d<1.2)continue;const k=.5*shutter;o.set([x,y,z,.007*m[3]*(1+d*.05), -camV[0]*k,-camV[1]*k,-camV[2]*k,1, .9,.88,.82,.55*motes*sst(B*.5,B*.3,d)],n++*12);if(n>=1600)break}
    this.n=n;return o}
}
