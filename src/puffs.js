// Smoke, dust, torn needles, and the motes in the air that show how fast it goes by.
import {clamp,mix,sst} from './math.js';
const R=(a,b)=>a+(b-a)*Math.random();
export class Puffs{
  constructor(){this.P=[];this.wet=[];this.out=new Float32Array(1600*12);this.n=0;this.m=Array.from({length:150},()=>[R(0,1),R(0,1),R(0,1),R(.5,1.5)])}
  add(p,v,o){if(this.P.length<1380)this.P.push({p:[...p],v:[...v],t:0,life:1,size:.2,grow:.5,c:[.6,.6,.6],a:.3,drag:1.5,g:0,k:0,...o})}
  smoke(p,v,c,k=1){this.add(p,[v[0]*.10+R(-.5,.5),v[1]*.10+R(-.5,.5),v[2]*.10+R(-.5,.5)],{life:R(3.6,5.4),size:R(.16,.26),grow:R(.55,.85),c,a:.42*k,drag:1.6,n:2})}
  burst(p,v,n,c,k=1){for(let i=0;i<n;i++)this.add([p[0]+R(-.4,.4),p[1]+R(-.2,.4),p[2]+R(-.4,.4)],[v[0]*R(.05,.55)+R(-3,3),Math.abs(v[1])*R(0,.35)+R(.4,4),v[2]*R(.05,.55)+R(-3,3)],{life:R(1.2,3.4),size:R(.2,.6)*k,grow:R(.8,2.2),c,a:R(.18,.5),drag:2.2,g:-1.2});
    for(let i=0;i<n*.8;i++)this.add(p,[v[0]*R(.2,.9)+R(-5,5),R(1,8),v[2]*R(.2,.9)+R(-5,5)],{life:R(.6,1.6),size:R(.012,.045)*k,grow:0,c:c.map(x=>x*.6),a:1,drag:.3,g:-9,k:1})}
  // a fall: a meadow gives clods and blades of grass, bare ground gives dust, snow the most. what comes close to the eye gives way to it (n: from about 4.5 m times n)
  dust(p,v,q,k,c){const m={grass:.22,rock:.5,scree:.9,sand:1,snow:1}[k]??.4,n=Math.round((2+9*q)*m);for(let i=0;i<n;i++)this.add([p[0]+R(-.4,.4),p[1]+R(0,.4),p[2]+R(-.4,.4)],[v[0]*R(.05,.45)+R(-2,2),R(.3,2.4),v[2]*R(.05,.45)+R(-2,2)],{life:R(.7,1.9),size:R(.15,.4),grow:R(.5,1.3)*(.4+.6*m),c,a:R(.10,.32),drag:2.4,g:-1.2,n:1});
    const e=k==='grass',s=k==='snow';for(let i=0;i<4+26*q;i++)this.add(p,[v[0]*R(.1,.7)+R(-3,3),R(.8,2.5+5.5*q),v[2]*R(.1,.7)+R(-3,3)],{life:R(.6,1.5),size:R(.008,s?.030:.036),grow:0,c:s?c:e&&i%2?[.13,.17,.05]:e?[.12,.085,.05]:c.map(x=>x*.55),a:1,drag:.35,g:-9.8,k:1})}
  // water: a crown of drops, and a little mist that is gone at once. k: how hard, 0..1
  spray(p,v,k){if(this.wet.length<12)this.wet.push([...p,k]);for(let i=0;i<10+46*k;i++){const a=R(0,6.283),o=R(.6,3.2)*(.5+k);this.add([p[0]+R(-.4,.4),p[1]+.1,p[2]+R(-.4,.4)],[v[0]*R(.1,.7)+Math.cos(a)*o,R(1,3+6.5*k),v[2]*R(.1,.7)+Math.sin(a)*o],{life:R(.5,1.3),size:R(.008,.030),grow:0,c:[.74,.80,.84],a:.85,drag:.5,g:-9.8,k:1})}
    for(let i=0;i<1+4*k;i++)this.add([p[0]+R(-.5,.5),p[1]+R(.1,.5),p[2]+R(-.5,.5)],[v[0]*R(.1,.4)+R(-1,1),R(.5,1+3*k),v[2]*R(.1,.4)+R(-1,1)],{life:R(.25,.55),size:R(.12,.30),grow:R(.6,1.1),c:[.70,.76,.80],a:R(.06,.14),drag:2.4,g:-5})}
  step(dt){for(const q of this.P){q.t+=dt;const f=Math.exp(-q.drag*dt);for(let i=0;i<3;i++){q.v[i]*=f;q.p[i]+=q.v[i]*dt}q.v[1]+=q.g*dt}this.P=this.P.filter(q=>q.t<q.life)}
  // cam: where it is and how it moves. shutter: how long it is open, seconds
  pack(cam,camV,shutter,motes=1){const L=[];for(const q of this.P){const x=q.p[0]-cam.c[0],y=q.p[1]-cam.c[1],z=q.p[2]-cam.c[2],f=x*cam.F[0]+y*cam.F[1]+z*cam.F[2];if(f<.2)continue;L.push([f,q,x,y,z])}L.sort((a,b)=>b[0]-a[0]);let n=0;const o=this.out;
    for(const[f,q,x,y,z]of L){const e=q.t/q.life,a=q.a*sst(0,q.k?.04:.014,e)*(q.k?1-e*e:Math.pow(1-e,1.5))*(q.n?sst(.6*q.n,4.5*q.n,f):1),s=q.size+q.grow*Math.pow(q.t,.7),k=q.k?.5*shutter:0;o.set([x,y,z,s, (q.v[0]-camV[0])*k,(q.v[1]-camV[1])*k,(q.v[2]-camV[2])*k,q.k, ...q.c,a],n++*12)}
    const B=34;for(const m of this.m){const w=i=>{const c=cam.c[i]+cam.F[i]*B*.42;return((m[i]*B-c)%B+B)%B-B/2+cam.F[i]*B*.42},x=w(0),y=w(1),z=w(2),d=Math.hypot(x,y,z);if(d<1.2)continue;const k=.5*shutter;o.set([x,y,z,.007*m[3]*(1+d*.05), -camV[0]*k,-camV[1]*k,-camV[2]*k,1, .9,.88,.82,.55*motes*sst(B*.5,B*.3,d)],n++*12);if(n>=1600)break}
    this.n=n;return o}
}
