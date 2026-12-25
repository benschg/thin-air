// Shapes made on the spot: trees, shrubs, stones, the rock arches and the parachute. Every mesh is {v: Float32Array, i: Uint32Array}.
import {rng,mix,clamp,sst,nrm,sub,cross} from './math.js';import {vn3} from './noise.js';
const TAU=Math.PI*2;
// ---------- trees, one unit tall. 8 numbers a point: place, normal, place in the picture of a twig (u < 0: bark)
const bark=(V,I,r0,h,n)=>{const b=V.length/8;for(let k=0;k<=n;k++)for(const y of[0,1]){const a=k/n*TAU;V.push(Math.cos(a)*(y?r0*.12:r0),y*h,Math.sin(a)*(y?r0*.12:r0),Math.cos(a),.1,Math.sin(a),-1,0)}for(let k=0;k<n;k++){const o=b+k*2;I.push(o,o+1,o+2,o+2,o+1,o+3)}};
export const fir=l=>{const R=rng(5),V=[],I=[],rows=[25,11][l],per=[6,5][l],T=(1+l*.35);bark(V,I,.012,.97,[6,3][l]);
  for(let k=0;k<rows;k++){const t=k/(rows-1),y=mix(.07,.95,Math.pow(t,.92)),len=(.235*Math.pow(1-t,.78)+.022)*(.86+R()*.28),n=Math.max(3,Math.round(per*(1-t*.45)));
    for(let j=0;j<n;j++){const a=(j+R()*.6)/n*TAU+k*2.4,L=len*(.8+R()*.4),dr=mix(-.42,.55,t)+(R()-.5)*.2,w=L*.42*T,cx=Math.cos(a),cz=Math.sin(a),b=V.length/8,seg=l?1:2;
      // two halves like a roof, bent down and up again at the tip
      for(let s=0;s<=seg;s++){const q=s/seg,r=L*q,h=y+r*dr-L*.20*Math.sin(q*2.2)+(q===1?L*.05:0);for(const m of[-1,0,1]){const e=m*w*(1-.25*q),x=cx*r-cz*e,z=cz*r+cx*e;V.push(x,h-Math.abs(m)*w*.42,z,...nrm([cx*.75-cz*m*.35,.62,cz*.75+cx*m*.35]),.5+m*.5,1-q)}}
      for(let s=0;s<seg;s++)for(const m of[0,1]){const o=b+s*3+m;I.push(o,o+3,o+1,o+1,o+3,o+4)}}}
  return{v:new Float32Array(V),i:new Uint32Array(I)}};
export const shrub=l=>{const R=rng(9),V=[],I=[],n=[90,34][l];for(let k=0;k<n;k++){const a=R()*TAU,e=Math.acos(1-R()*.95),r=.10+.03*R(),c=[Math.cos(a)*Math.sin(e)*r,.035+Math.cos(e)*.13,Math.sin(a)*Math.sin(e)*r],N=nrm([c[0],c[1]*.8+.02,c[2]]),X=nrm(cross([0,1,.01],N)),Y=cross(N,X),w=(.055+.03*R())*(l?1.5:1),t=R()*TAU,b=V.length/8;
    for(const[u,v]of[[-1,-1],[1,-1],[1,1],[-1,1]]){const p=[0,1,2].map(i=>c[i]+(X[i]*Math.cos(t)+Y[i]*Math.sin(t))*u*w+(Y[i]*Math.cos(t)-X[i]*Math.sin(t))*v*w*1.4+N[i]*(R()-.5)*.03);V.push(p[0],Math.max(.004,p[1]),p[2],...N,.5+u*.5,.5+v*.5)}I.push(b,b+1,b+2,b,b+2,b+3)}
  return{v:new Float32Array(V),i:new Uint32Array(I)}};
// a twig full of needles, drawn into a picture. green: how light, alpha: where it is
export const twig=(w,h)=>{const c=new OffscreenCanvas(w,h),g=c.getContext('2d'),R=rng(3);g.lineCap='round';
  const needle=(x,y,a,l)=>{const k=Math.floor(60+R()*150);g.strokeStyle=`rgb(${k*.7|0},${k},${k*.5|0})`;g.lineWidth=w/512*(3.0+R()*2.4);g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);g.stroke()};
  const spray=(x0,y0,a,L,d)=>{const n=Math.ceil(L/(h*.0052));for(let k=0;k<n;k++){const t=k/n,x=x0+Math.cos(a)*L*t,y=y0+Math.sin(a)*L*t,l=w*.062*(1-t*.45)*(.7+R()*.6);for(const s of[-1,1])needle(x,y,a+s*(.62+R()*.5),l)}g.strokeStyle='rgb(60,48,34)';g.lineWidth=w/512*(d?4:8);g.beginPath();g.moveTo(x0,y0);g.lineTo(x0+Math.cos(a)*L,y0+Math.sin(a)*L);g.stroke()};
  for(let k=0;k<19;k++){const t=k/19,y=h*(.99-t*.90),L=w*.50*(1-Math.pow(t,1.7)*.8)*(.72+R()*.3);for(const s of[-1,1])spray(w/2,y-R()*h*.02,-Math.PI/2+s*(.98-.25*t+R()*.14),L,1)}spray(w/2,h*.99,-Math.PI/2,h*.95,0);return c};
// ---------- stones: a ball cut by planes and worn down
export const ball=n=>{const t=(1+Math.sqrt(5))/2;let P=[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]].map(nrm),F=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
  for(let k=0;k<n;k++){const m=new Map(),mid=(a,b)=>{const q=a<b?a*65536+b:b*65536+a;if(!m.has(q)){m.set(q,P.length);P.push(nrm(P[a].map((x,i)=>x+P[b][i])))}return m.get(q)};F=F.flatMap(([a,b,c])=>{const x=mid(a,b),y=mid(b,c),z=mid(c,a);return[[a,x,z],[b,y,x],[c,z,y],[x,y,z]]})}return{P,F}};
export const skin=(P,F)=>{const N=P.map(()=>[0,0,0]);for(const f of F){const n=cross(sub(P[f[1]],P[f[0]]),sub(P[f[2]],P[f[0]]));for(const i of f)for(let k=0;k<3;k++)N[i][k]+=n[k]}const v=new Float32Array(P.length*6);P.forEach((p,i)=>{v.set(p,i*6);v.set(nrm(N[i]),i*6+3)});return{v,i:new Uint32Array(F.flat())}};
export const stone=(seed,l)=>{const R=rng(seed*77+5),C=Array.from({length:11},()=>{const a=R()*TAU,y=R()*1.7-.7,q=Math.sqrt(Math.max(0,1-y*y));return[[Math.cos(a)*q,y,Math.sin(a)*q],.52+R()*.34]}),{P,F}=ball([4,2,1][l]),S=[1,.72+R()*.2,.8+R()*.3];
  return skin(P.map(p=>{let r=1;for(const[n,d]of C){const k=p[0]*n[0]+p[1]*n[1]+p[2]*n[2];if(k>.05)r=Math.min(r,d/k)}r=r*.93+.05+(vn3(p[0]*2.6+seed*9,p[1]*2.6,p[2]*2.6)-.5)*.22+(vn3(p[0]*7,p[1]*7+seed,p[2]*7)-.5)*.08;return p.map((x,i)=>x*r*S[i])}),F)};
// ---------- an arch of rock to fly through. own space: x across the line, y up from the line, z along it. below 0 is inside the rock
export const HOLE=[17,19];
export const archField=(x,y,z,seed=0)=>{const w=(vn3(x/21+seed,y/21,z/21)-.5)*13+(vn3(x/8,y/8+seed,z/8)-.5)*5+(vn3(x/3.1,y/3.1,z/3.1)-.5)*1.5,q=y/HOLE[1],hole=(Math.hypot(x/HOLE[0],q>0?q:q*.18)-1)*Math.min(...HOLE),thick=Math.abs(z)-(9+4*sst(10,45,Math.abs(x))),top=y-(40+9*Math.cos(x/26)-.012*x*x),side=Math.abs(x)-62;
  const body=Math.max(thick,top,side),k=6,h=Math.max(k-Math.abs(body+hole),0)/k,d=Math.max(body,-hole)+h*h*k*.25;return Math.max(d*.8+w*.42*sst(-2,9,Math.abs(hole)+2),-(hole-1.2))};
// surface nets
export const net=(f,lo,hi,c)=>{const N=lo.map((a,i)=>Math.ceil((hi[i]-a)/c)+1),[nx,ny,nz]=N,V=new Float32Array(nx*ny*nz),at=(i,j,k)=>(k*ny+j)*nx+i;for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)V[at(i,j,k)]=f(lo[0]+i*c,lo[1]+j*c,lo[2]+k*c);
  const id=new Int32Array(V.length).fill(-1),P=[],F=[],E=[[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){const g=[];for(let b=0;b<8;b++)g.push(V[at(i+(b&1),j+(b>>1&1),k+(b>>2))]);let n=0,s=[0,0,0];for(const[a,b]of E)if(g[a]<0!==g[b]<0){const t=g[a]/(g[a]-g[b]);for(let m=0;m<3;m++)s[m]+=(a>>m&1)+((b>>m&1)-(a>>m&1))*t;n++}if(n){id[at(i,j,k)]=P.length;P.push([lo[0]+(i+s[0]/n)*c,lo[1]+(j+s[1]/n)*c,lo[2]+(k+s[2]/n)*c])}}
  for(let k=1;k<nz-1;k++)for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){const a=V[at(i,j,k)]<0,q=(...o)=>{const v=o.map(x=>id[x]);a?F.push([v[0],v[1],v[2]],[v[0],v[2],v[3]]):F.push([v[0],v[2],v[1]],[v[0],v[3],v[2]])};
    if(a!==V[at(i+1,j,k)]<0)q(at(i,j-1,k-1),at(i,j,k-1),at(i,j,k),at(i,j-1,k));if(a!==V[at(i,j+1,k)]<0)q(at(i-1,j,k-1),at(i-1,j,k),at(i,j,k),at(i,j,k-1));if(a!==V[at(i,j,k+1)]<0)q(at(i-1,j-1,k),at(i,j-1,k),at(i,j,k),at(i-1,j,k))}
  return skin(P,F)};
export const arch=seed=>net((x,y,z)=>archField(x,y,z,seed),[-64,-34,-20],[64,54,20],1.15);
// ---------- the canopy over its pilot: x across, y up, z back. 7 numbers a point, the last: 1 cloth, 0 line
export const canopy=()=>{const V=[],I=[],SP=7.8,CH=2.9,H=4.1,cells=9,U=54,C=14,arc=x=>{const a=x/SP*1.72;return[Math.sin(a)*SP/1.72,Math.cos(a)*SP/1.72-SP/1.72]};
  const foil=(c,top)=>{const t=.155*CH*(2.97*Math.sqrt(c)-1.26*c-3.52*c*c+2.84*c**3-1.03*c**4)*1.05;return top?t*.86:-t*.22};
  for(const top of[1,0]){const b=V.length/7;for(let u=0;u<=U;u++)for(let c=0;c<=C;c++){const x=(u/U-.5)*SP,q=c/C,[X,Y]=arc(x),f=Math.abs(Math.sin(u/U*cells*Math.PI)),bul=(top?.16:-.07)*Math.sqrt(f)*Math.sin(Math.min(1,q*1.6+.25)*Math.PI*.62),a=x/SP*1.72,y=foil(Math.max(q,.004),top)+bul,chord=CH*(1-.12*(2*u/U-1)**4);V.push(X+Math.sin(a)*y,H+Y+Math.cos(a)*y,(q-.32)*chord-.10,0,0,0,1)}
    const w=C+1;for(let u=0;u<U;u++)for(let c=0;c<C;c++){const o=b+u*w+c;top?I.push(o,o+w,o+1,o+1,o+w,o+w+1):I.push(o,o+1,o+w,o+1,o+w+1,o+w)}}
  const n=V.length/7,N=Array.from({length:n},()=>[0,0,0]),p=i=>[V[i*7],V[i*7+1],V[i*7+2]];for(let t=0;t<I.length;t+=3){const g=cross(sub(p(I[t+1]),p(I[t])),sub(p(I[t+2]),p(I[t])));for(let k=0;k<3;k++)for(let m=0;m<3;m++)N[I[t+k]][m]+=g[m]}for(let i=0;i<n;i++){const q=nrm(N[i]);for(let m=0;m<3;m++)V[i*7+3+m]=q[m]}
  const rope=(a,b,r=.006)=>{for(const d of[[r,0,0],[0,0,r]]){const o=V.length/7;for(const[q,s]of[[a,-1],[a,1],[b,1],[b,-1]])V.push(q[0]+d[0]*s,q[1]+d[1]*s,q[2]+d[2]*s,0,1,0,0);I.push(o,o+1,o+2,o,o+2,o+3)}};
  for(let k=0;k<=cells;k++){const x=(k/cells-.5)*SP,[X,Y]=arc(x),s=X<0?-1:1;for(const q of[.06,.36,.66,.94])rope([s*.17,.42,(q-.5)*.12],[X*.985,H+Y-.02+foil(q,0),(q-.32)*CH-.10])}for(const s of[-1,1]){rope([s*.12,0,0],[s*.17,.44,-.05],.02);rope([s*.12,0,.02],[s*.17,.44,.05],.02)}
  return{v:new Float32Array(V),i:new Uint32Array(I)}};
