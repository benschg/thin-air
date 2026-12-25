// What there is to know about a line before it is flown: how high it runs over the ground, how close it comes to it, how fast and how long. Used by the planning page, by the headset and by the build.
import {Flyer,Path,pilot} from './flight.js';
export const LEVEL=['','easy','needs practice','hard'];
// l: how the line is called, p: what its path file says, at(x,z): height of the ground
export const study=(l,p,at,water=-1e4)=>{const P=[];for(let i=0;i<p.line.length;i+=4)P.push(p.line.slice(i,i+4));const path=new Path(P,p.ds),n=Math.round(p.finish/p.ds),G=[],D=[];
  for(let i=0;i<=n;i++){const q=P[i],y=Math.max(water,at(q[0],q[2]));G.push(y);let d=Math.max(0,q[1]-y);if(d<60)for(const r of[6,12,20,30])for(let a=0;a<12;a++){const h=at(q[0]+Math.cos(a*.5236)*r,q[2]+Math.sin(a*.5236)*r);if(q[1]-h<d)d=Math.min(d,Math.hypot(r,Math.max(0,q[1]-h)))}D.push(d)}
  // the first seconds next to the cliff are not what is meant by a tight place
  let gap=1e9,gapAt=0;for(let i=Math.min(n,75);i<=n-2;i++)if(D[i]<gap){gap=D[i];gapAt=i}
  // flown the way the rival flies it (Run.fly in game.js): how fast she is where, and how long it takes her
  const a=path.at(0),d=path.dir(8),f=new Flyer([a[0],a[1],a[2]],Math.atan2(d[0],-d[2])),V=new Float32Array(n+2);let s=0,t=0,top=0,topAt=0;while(t<200){s=path.near(f.p,s).s;if(s>=p.finish||s>=path.len-30)break;const[b,q]=pilot(f,path,s,.8,Math.sin(t*.35)*2.2);f.step(1/120,b,q);t+=1/120;const v=f.speed*3.6,i=Math.min(n,s/p.ds|0);V[i]=v;if(v>top){top=v;topAt=i}}for(let i=1;i<=n;i++)if(!V[i])V[i]=V[i-1];
  return{...l,p,path,finish:p.finish,n,G,D,V,time:t,top,topAt,gap,gapAt}};
