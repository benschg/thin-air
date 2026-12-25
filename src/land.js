// The land as the game knows it: heights, slopes, what stands on it, and the shade the mountains throw.
import {FINE,SIZE,FAR,FCELL,FSIZE,FOFF,DS} from './courses.js';
import {clamp,mix,sst,mad,dot} from './math.js';import {bump} from './noise.js';import {Path} from './flight.js';import {archField,HOLE} from './things.js';import {domeField} from './works.js';
export const unpack=(b,N,q,low=0)=>{const H=new Float32Array(N*N),V=new Uint16Array(N*N),M=N*N;for(let j=0,p=0;j<N;j++)for(let i=0;i<N;i++,p++){const z=b[p]|b[M+p]<<8,d=z&1?~(z>>1):z>>1,e=i&&j?V[p-1]+V[p-N]-V[p-N-1]:i?V[p-1]:j?V[p-N]:0,v=(e+d)&65535;V[p]=v;H[p]=v/q-500+low}return H};
const w0=t=>(1-t)*(1-t)*(1-t)/6,w1=t=>(3*t*t*t-6*t*t+4)/6,w2=t=>(-3*t*t*t+3*t*t+3*t+1)/6,w3=t=>t*t*t/6;
const cubic=(H,N,x,y)=>{x=clamp(x,1,N-2.001);y=clamp(y,1,N-2.001);const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,a=w0(u),b=w1(u),c=w2(u),d=w3(u),r=o=>a*H[o-1]+b*H[o]+c*H[o+1]+d*H[Math.min(o+2,H.length-1)],o=j*N+i;return w0(v)*r(o-N)+w1(v)*r(o)+w2(v)*r(o+N)+w3(v)*r(Math.min(o+2*N,H.length-3))};
const lin=(H,N,x,y)=>{x=clamp(x,0,N-1.001);y=clamp(y,0,N-1.001);const i=x|0,j=y|0,u=x-i,v=y-j,o=j*N+i;return(H[o]*(1-u)+H[o+1]*u)*(1-v)+(H[o+N]*(1-u)+H[o+N+1]*u)*v};
// rows for columns, in small blocks
const flip=(A,N)=>{const B=new Float32Array(N*N),K=32;for(let b=0;b<N;b+=K)for(let a=0;a<N;a+=K){const je=Math.min(b+K,N),ie=Math.min(a+K,N);for(let j=b;j<je;j++)for(let i=a;i<ie;i++)B[i*N+j]=A[j*N+i]}return B};
export class Land{
  // near: a point every 3 m, or every metre: how many there are tells. what the survey saw need not be left to chance: rough
  constructor(c,near,far,cover,things,path){const N=Math.round(Math.sqrt(near.length/2)),[low,q]=path.near||[0,12];Object.assign(this,{c,cover,N,cell:SIZE/N,rough:N>FINE?.3:1});this.H=unpack(near,N,q,low);this.F=unpack(far,FAR,4);
    const a=c.sun.az/57.29578,e=c.sun.el/57.29578;this.sun=[Math.sin(a)*Math.cos(e),Math.sin(e),-Math.cos(a)*Math.cos(e)];
    this.houses=path.houses||[];this.domes=path.domes||[];this.take(path);
    this.Sf=this.shade(this.F,FAR,FCELL,null);this.S=this.shade(this.H,N,this.cell,(x,z)=>lin(this.Sf,FAR,(x-FOFF)/FCELL,(z-FOFF)/FCELL));this.bounds();this.place(things)}
  // the line that is flown. a place can have several, and changing it changes nothing else. the rock arches stand on the first one
  take(path){const line=q=>{const P=[];for(let i=0;i<q.length;i+=4)P.push(q.slice(i,i+4));return new Path(P,path.ds)},c=this.c,A=line(path.first||path.line);this.path=path.first?line(path.line):A;this.info=path;this.finish=path.finish;this.ref=null;
    this.arches=c.arches.map((k,i)=>{const s=A.P.findIndex(p=>p[3]>=k)*DS,p=A.at(s),f=A.dir(s);let at=s;if(A!==this.path){let d=60;at=1e9;this.path.P.forEach((q,j)=>{const e=Math.hypot(q[0]-p[0],q[1]-p[1],q[2]-p[2]);if(e<d){d=e;at=j*DS}})}return{s:at,p:[p[0],p[1]-3,p[2]],yaw:Math.atan2(f[0],-f[2]),seed:c.seed+i*3.7}})}
  // the lower edge of the sunlight over every point: whatever stands higher than this is in the sun
  // it is worked out line after line towards the sun. the lines have to lie one behind the other in memory, or it takes ten times as long
  shade(H,N,cell,out){const[sx,sy,sz]=this.sun,h=Math.hypot(sx,sz),dx=sx/h,dz=sz/h,X=Math.abs(dx)>Math.abs(dz),k=X?dz/Math.abs(dx):dx/Math.abs(dz),dir=(X?dx:dz)>0?1:-1,len=cell/Math.max(Math.abs(dx),Math.abs(dz)),fall=len*sy/h,A=X?flip(H,N):H,S=new Float32Array(N*N);
    for(let a=0;a<N;a++){const m=dir>0?N-1-a:a,q=m+dir,o=m*N;for(let n=0;n<N;n++){const t=n+k;let v;
        if(q<0||q>=N||t<0||t>N-1.001)v=out?out((X?q:t)*cell,(X?t:q)*cell):-1e4;else{const i=t|0,f=t-i,p=q*N+i,a0=A[p],s0=S[p],a1=A[p+1],s1=S[p+1];v=(a0>s0?a0:s0)*(1-f)+(a1>s1?a1:s1)*f}S[o+n]=v-fall}}return X?flip(S,N):S}
  h(x,z){const e=Math.min(x,z,SIZE-x,SIZE-z),w=sst(40,230,e);return(w>0?w*cubic(this.H,this.N,x/this.cell,z/this.cell):0)+(w<1?(1-w)*cubic(this.F,FAR,(x-FOFF)/FCELL,(z-FOFF)/FCELL):0)}
  n(x,z){const e=2.5,a=(this.h(x-e,z)-this.h(x+e,z))/(2*e),b=(this.h(x,z-e)-this.h(x,z+e))/(2*e),l=Math.hypot(a,1,b);return[a/l,1/l,b/l]}
  lit(p){return p[1]>lin(this.S,this.N,p[0]/this.cell,p[2]/this.cell)}
  // how far the nearest rock, water or arch is, and which way is out. looks straight down and to all sides
  near(p,reach=26){let d=1e9,n=[0,1,0],at=null,k='ground';const try_=(x,z)=>{const h=this.h(x,z),m=this.n(x,z),b=bump(x,h,z,m[1],this.rough),q=[x+m[0]*b,h+m[1]*b,z+m[2]*b],v=[p[0]-q[0],p[1]-q[1],p[2]-q[2]],own=x===p[0]&&z===p[2],r=Math.hypot(v[0],v[1],v[2])||1,e=own?dot(v,m):r;if(e<d){d=e;n=own?m:[v[0]/r,v[1]/r,v[2]/r];at=q}};
    try_(p[0],p[2]);const under=d;if(d>-1)for(const r of[2.5,6,12,reach]){if(r>d*1.6+3)break;for(let a=0;a<8;a++){const g=a*.7854+r;const x=p[0]+Math.cos(g)*r,z=p[2]+Math.sin(g)*r;if(this.h(x,z)>p[1]-d*1.02-2.4)try_(x,z)}}
    if(under<0){d=under}
    const w=p[1]-this.c.water;if(w<d){d=w;n=[0,1,0];at=[p[0],this.c.water,p[2]];k='water'}
    for(const a of this.arches){const c=Math.cos(a.yaw),s=Math.sin(a.yaw),dx=p[0]-a.p[0],dz=p[2]-a.p[2],y=p[1]-a.p[1],x=dx*c+dz*s,z=-dx*s+dz*c;if(Math.abs(z)<22&&Math.abs(x)<64&&y>-30&&y<56){const f=archField(x,y,z,a.seed);if(f<d){const e=.4,g=[archField(x+e,y,z,a.seed)-archField(x-e,y,z,a.seed),archField(x,y+e,z,a.seed)-archField(x,y-e,z,a.seed),archField(x,y,z+e,a.seed)-archField(x,y,z-e,a.seed)],l=Math.hypot(...g)||1;d=f;n=[(g[0]*c-g[2]*s)/l,g[1]/l,(g[0]*s+g[2]*c)/l];at=mad(p,n,-f);k='arch'}}}
    for(const o of this.domes)if(Math.abs(p[0]-o[0])<70&&Math.abs(p[2]-o[2])<70){const[f,m]=domeField(p,o);if(f<d){d=f;n=m;at=mad(p,m,-f);k='dome'}}
    return{d,n,at,k,under:Math.min(under,w)}}
  // the closest tree: a cone, seventeen metres tall at size 1
  tree(p){let best=1e9,b=null;for(const o of this.around(p[0],p[2])){const T=this.trees,x=T[o],y=T[o+1],z=T[o+2],s=T[o+3],H=17*s*(T[o+5]&&this.bush?.24:1),q=p[1]-y;if(q>H+12||q<-3)continue;const r=Math.hypot(p[0]-x,p[2]-z),R=(this.bush?2.6*s:.20*17*s*Math.max(0,1-q/H)),d=q>H?Math.hypot(r,q-H):(r-R)*.96;if(d<best){best=d;b={x,y,z,s,r,q}}}return{d:best,t:b}}
  *around(x,z){const i=Math.floor(x/this.G),j=Math.floor(z/this.G);for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){if(i+a<0||j+b<0||i+a>=this.gn||j+b>=this.gn)continue;const c=(j+b)*this.gn+i+a;for(let k=this.at[c];k<this.at[c+1];k++){const o=k*8;if(Math.abs(this.trees[o]-x)<16&&Math.abs(this.trees[o+2]-z)<16)yield o}}}
  place(b){const V=new DataView(b.buffer,b.byteOffset,b.length),n=b.length/8,all=[[],[]];this.bush=this.c.name==='rift';for(let i=0;i<n;i++){const x=V.getUint16(i*8,true)/10,z=V.getUint16(i*8+2,true)/10,s=V.getUint8(i*8+4)/60,r=V.getUint8(i*8+5)/255,k=V.getUint8(i*8+6);all[k<2?0:1].push([x,0,z,s,r*6.2832*7,k,(r*13.7+s*3.1)%1,0])}
    const G=this.G=96,gn=this.gn=Math.ceil(SIZE/G),sort=l=>{const c=q=>Math.min(gn-1,Math.floor(q[2]/G))*gn+Math.min(gn-1,Math.floor(q[0]/G));const at=new Uint32Array(gn*gn+1),B=Array.from({length:gn*gn},()=>[]);for(const q of l)B[c(q)].push(q);const o=new Float32Array(l.length*8),ball=new Float32Array(gn*gn*4);let k=0;B.forEach((L,ci)=>{at[ci]=k;let lo=1e9,hi=-1e9;for(const q of L){q[1]=this.h(q[0],q[2])-(q[5]>=2?q[3]*.25:.25);lo=Math.min(lo,q[1]);hi=Math.max(hi,q[1]+q[3]*17);o.set(q,k++*8)}ball.set([(ci%gn+.5)*G,(lo+hi)/2,(Math.floor(ci/gn)+.5)*G,Math.hypot(G*.75,(hi-lo)/2)],ci*4)});at[gn*gn]=k;return{o,at,ball,n:l.length}};
    const T=sort(all[0]),R=sort(all[1]);this.trees=T.o;this.at=T.at;this.treeKinds=[0,1].map(k=>{for(let i=5;i<T.o.length;i+=8)if(T.o[i]===k)return true;return false});this.treeSet=T;this.stoneSet=R}
  // the lowest and highest ground in squares of 40 m, and of 80, 160 ...
  bounds(){const n=1024,lo=new Float32Array(n*n).fill(1e9),hi=new Float32Array(n*n).fill(-1e9),put=(o,h)=>{if(h<lo[o])lo[o]=h;if(h>hi[o])hi[o]=h};
    for(let j=0;j<FAR;j++)for(let i=0;i<FAR;i++){const h=this.F[j*FAR+i],a=i>>1,b=j>>1,o=b*n+a;put(o,h);if(!(i&1)&&a)put(o-1,h);if(!(j&1)&&b)put(o-n,h);if(!(i&1)&&!(j&1)&&a&&b)put(o-n-1,h)}
    const s=-FOFF/40,N=this.N,H=this.H,at=Array.from({length:N+1},(_,i)=>Math.floor(i*this.cell/40+s));for(let j=0;j<N;j++)for(let i=0;i<N;){const c=at[i];let a=1e9,b=-1e9;for(;i<N&&at[i]===c;i++){const h=H[j*N+i];if(h<a)a=h;if(h>b)b=h}put(at[j]*n+c,a);put(at[j]*n+c,b)}
    this.mm=[{n,lo,hi}];for(let m=n/2;m>=1;m/=2){const p=this.mm.at(-1),a=new Float32Array(m*m),b=new Float32Array(m*m);for(let j=0;j<m;j++)for(let i=0;i<m;i++){const o=j*2*p.n+i*2;a[j*m+i]=Math.min(p.lo[o],p.lo[o+1],p.lo[o+p.n],p.lo[o+p.n+1]);b[j*m+i]=Math.max(p.hi[o],p.hi[o+1],p.hi[o+p.n],p.hi[o+p.n+1])}this.mm.push({n:m,lo:a,hi:b})}}
}
// the land, made beside the picture: that takes a second, and nothing stands still meanwhile. where there are no workers it is made here
export const makeLand=(...a)=>new Promise(ok=>{const own=()=>ok(new Land(...a));let w;try{w=new Worker(new URL('./landwork.js',import.meta.url),{type:'module'})}catch(e){return own()}w.onmessage=m=>{w.terminate();if(m.data.bad){console.warn(m.data.bad);return own()}const o=Object.setPrototypeOf(m.data,Land.prototype);Object.setPrototypeOf(o.path,Path.prototype);ok(o)};w.onerror=()=>{w.terminate();own()};w.postMessage(a)});
