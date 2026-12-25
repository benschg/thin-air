// Sculpts the pilot out of distance fields and turns the result into a mesh with bone weights. node build/pilot.mjs  writes assets/pilot.bin and pilot.json
// Rest pose: lying flat in the air, x right, y up out of the back, z toward the feet.
import fs from 'node:fs';import zlib from 'node:zlib';
import {clamp,mix,sst,nrm} from '../src/math.js';
export const J={pelvis:[0,0,.10],chest:[0,.02,-.36],neck:[0,.045,-.58],head:[0,.085,-.76],sh:[.185,.025,-.455],el:[.475,.005,-.365],wr:[.735,-.01,-.235],tip:[.88,-.02,-.15],hip:[.10,0,.13],kn:[.235,.0,.54],an:[.355,.02,.95],toe:[.40,-.015,1.17]};
const {hypot,abs,max,min,sqrt,sin,PI}=Math;
const smin=(a,b,k)=>{const h=max(k-abs(a-b),0)/k;return min(a,b)-h*h*k*.25};
const seg=(p,a,b,ra,rb=ra,flat=1)=>{const bx=b[0]-a[0],by=b[1]-a[1],bz=b[2]-a[2],px=p[0]-a[0],py=p[1]-a[1],pz=p[2]-a[2],t=clamp((px*bx+py*by+pz*bz)/(bx*bx+by*by+bz*bz),0,1);return hypot(px-bx*t,(py-by*t)*flat,pz-bz*t)-mix(ra,rb,t)};
const ell=(p,c,r)=>{const x=(p[0]-c[0])/r[0],y=(p[1]-c[1])/r[1],z=(p[2]-c[2])/r[2],k=hypot(x,y,z),g=hypot(x/r[0],y/r[1],z/r[2]);return g<1e-6?-min(...r):k*(k-1)/g};
const box=(p,c,h,r)=>{const x=abs(p[0]-c[0])-h[0]+r,y=abs(p[1]-c[1])-h[1]+r,z=abs(p[2]-c[2])-h[2]+r;return hypot(max(x,0),max(y,0),max(z,0))+min(max(x,y,z),0)-r};
const poly=(x,y,V)=>{let d=1e9,s=1;for(let i=0,j=V.length-1;i<V.length;j=i++){const ex=V[j][0]-V[i][0],ey=V[j][1]-V[i][1],wx=x-V[i][0],wy=y-V[i][1],t=clamp((wx*ex+wy*ey)/(ex*ex+ey*ey),0,1);d=min(d,(wx-ex*t)**2+(wy-ey*t)**2);const a=y>=V[i][1],b=y<V[j][1],c=ex*wy>ey*wx;if((a&&b&&c)||(!a&&!b&&!c))s=-s}return s*sqrt(d)};
const ARM=[[.06,-.50],[.20,-.475],[.34,-.425],[.475,-.395],[.62,-.325],[.74,-.262],[.815,-.205],[.825,-.13],[.79,-.02],[.71,.14],[.60,.32],[.48,.50],[.385,.66],[.335,.80],[.22,.60],[.10,.30],[.02,.0]],LEG=[[-.02,.10],[.12,.22],[.24,.52],[.345,.90],[.375,1.02],[.30,1.075],[.16,1.045],[-.02,1.03]];
const puff=(x,k)=>1-.30*(1-abs(sin(PI*x*k)))**3;
export function parts(p){const X=abs(p[0]),q=[X,p[1],p[2]],z=p[2],y=p[1];
  const da=poly(X,z,ARM),dl=poly(X,z,LEG);
  const ta=.0095+.050*sqrt(clamp(-da/.20,0,1))*puff(X+.02*sin(z*3),9)*(1-.35*sst(.2,.7,z)),ya=.006+.035*sst(.15,.42,X)*sst(.86,.6,X)*sst(.75,.1,z);
  const tl=.0095+.042*sqrt(clamp(-dl/.14,0,1))*puff(X/(z+.75)*1.35,8),yl=.012+.02*sst(.98,.5,z);
  const wing=(d,t,c)=>{const v=(abs(y-c)-t)*.9;return max(d,v)>0?hypot(max(d,0),max(v,0)):max(d,v)};
  const arm=smin(seg(q,J.sh,J.el,.060,.052),seg(q,J.el,J.wr,.051,.040),.03),leg=smin(seg(q,J.hip,J.kn,.092,.066),seg(q,J.kn,J.an,.066,.046),.04);
  const torso=smin(smin(ell(q,[0,.015,-.33],[.205,.120,.245]),ell(q,[0,.0,.06],[.170,.110,.22]),.12),smin(ell(q,[.075,.012,.17],[.105,.105,.15]),seg(q,J.neck,[0,.03,-.45],.062,.09),.05),.06);
  const wa=wing(da,ta,ya),wl=wing(dl,tl,yl);
  // the suit is one skin over arms, body and legs
  const suit=smin(smin(smin(torso,arm,.05),smin(wa,wl,.03),.045),leg,.045);
  // the pack on the back, with its two flaps and the shoulder straps
  const tz=(z+.27)/.24;let rig=box(q,[0,.150-.018*tz*tz-.012*tz,-.27],[.128-.016*tz,.046,.245],.034);rig=max(rig,-(box(q,[0,.215,-.235],[.2,.022,.0045],.002)));rig=max(rig,-(box(q,[0,.215,-.08],[.2,.018,.004],.002)));rig=smin(rig,box(q,[0,.178,-.385],[.090,.026,.085],.022),.018);
  const strap=min(max(seg(q,[.085,.13,-.47],[.095,-.095,-.42],.022,.022),-1),seg(q,[.095,-.105,-.40],[.12,-.09,-.10],.018));
  let hel=smin(ell(q,[0,.095,-.765],[.121,.132,.152]),ell(q,[0,.030,-.835],[.092,.080,.088]),.06);hel=smin(hel,seg(q,[0,.215,-.72],[0,.165,-.635],.020,.014),.05);
  const vis=max(ell(q,[0,.095,-.772],[.1235,.1345,.1545]),-box(q,[0,.072,-.95],[.098,.052,.12],.03)*-1);
  const cam=min(box(q,[0,.243,-.795],[.020,.018,.026],.005),box(q,[0,.222,-.79],[.012,.014,.016],.004));
  const h2=[.835,-.018,-.178],glove=smin(seg(q,J.wr,h2,.040,.036),smin(seg(q,h2,[.905,-.022,-.128],.022,.014),smin(seg(q,h2,[.880,-.026,-.100],.020,.013),seg(q,h2,[.832,-.038,-.232],.018,.013),.012),.012),.02);
  const boot=smin(seg(q,J.an,[.378,.004,1.03],.056,.050),smin(seg(q,[.378,.004,1.03],J.toe,.047,.034),seg(q,[.362,.046,1.0],[.366,.050,1.015],.036,.034),.03),.03);
  const pud=seg(q,[.075,-.02,.02],[.10,-.055,.10],.02);
  return[suit,rig,strap,hel,vis,cam,glove,boot,pud,da,dl,wa,wl,arm,leg]}
export const field=p=>{const a=parts(p);return min(a[0],a[1],a[2],a[3],a[4],a[5],a[6],a[7],a[8])};
const mat=p=>{const a=parts(p);let k=0;for(let i=1;i<9;i++)if(a[i]<a[k]+(i===4?.0012:0)-.0002)k=i;   // 0 suit 1 rig 2 strap 3 helmet 4 visor 5 camera 6 glove 7 boot 8 handle
  const w=min(a[11],a[12]);return[k,k===0?clamp((min(a[13],a[14])-.012)/.09,0,1)*sst(.02,.0,w):0,a]};
// bones: 0 pelvis 1 chest 2 head 3 arm 4 forearm 5 thigh 6 shin (right), 7..10 the same on the left
const seg3=(p,a,b)=>max(seg(p,a,b,0),.0);
const weights=(p,k)=>{const L=p[0]<0,q=[abs(p[0]),p[1],p[2]],w=new Array(11).fill(0),o=L?4:0,f=(d,r)=>1/(max(d-r,0)+.022)**3.2;
  if(k===3||k===4||k===5){w[2]=1;return w}if(k===1){w[1]=1;return w}if(k===2){w[1]=1;return w}if(k===6){w[4+o]=1;return w}if(k===7){w[6+o]=1;return w}
  w[0]=f(seg3(q,[0,0,-.02],[0,0,.14]),.11);w[1]=f(seg3(q,[0,.02,-.42],[0,.02,-.16]),.13);w[2]=.12*f(seg3(q,[0,.05,-.62],[0,.06,-.66]),.05)*sst(-.52,-.62,p[2]);
  const side=sst(-.02,.05,q[0]);w[3+o]=side*f(seg3(q,J.sh,J.el),.055);w[4+o]=side*f(seg3(q,J.el,J.wr),.046)*sst(.36,.56,q[0]);const leg=sst(.0,.045,q[0]);
  w[5+o]=leg*f(seg3(q,J.hip,J.kn),.075);w[6+o]=leg*f(seg3(q,J.kn,J.an),.055)*sst(.42,.62,p[2]);if(leg<1&&p[2]>.15){const m=4-o;w[5+m]=(1-leg)*.5*f(seg3(q,J.hip,J.kn),.075);w[6+m]=(1-leg)*.5*f(seg3(q,J.kn,J.an),.055)*sst(.42,.62,p[2]);w[5+o]=max(w[5+o],w[5+m]);w[6+o]=max(w[6+o],w[6+m])}
  return w};
if(process.argv[1]?.endsWith('pilot.mjs')){console.time('pilot');
const H=.0088,B=[[-.97,-.17,-1.0],[.97,.30,1.25]],N=[0,1,2].map(i=>Math.ceil((B[1][i]-B[0][i])/H)+1),[nx,ny,nz]=N,V=new Float32Array(nx*ny*nz),at=(i,j,k)=>(k*ny+j)*nx+i,P=(i,j,k)=>[B[0][0]+i*H,B[0][1]+j*H,B[0][2]+k*H];
for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)V[at(i,j,k)]=field(P(i,j,k));
// surface nets: one point in every cell the skin runs through
const id=new Int32Array(nx*ny*nz).fill(-1),pos=[],idx=[];for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){let n=0,sx=0,sy=0,sz=0;const c=[];for(let b=0;b<8;b++)c.push(V[at(i+(b&1),j+(b>>1&1),k+(b>>2))]);
  for(const[a,b]of[[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]])if(c[a]<0!==c[b]<0){const t=c[a]/(c[a]-c[b]);sx+=(a&1)+((b&1)-(a&1))*t;sy+=(a>>1&1)+((b>>1&1)-(a>>1&1))*t;sz+=(a>>2)+((b>>2)-(a>>2))*t;n++}
  if(n){id[at(i,j,k)]=pos.length;pos.push([B[0][0]+(i+sx/n)*H,B[0][1]+(j+sy/n)*H,B[0][2]+(k+sz/n)*H])}}
for(let k=1;k<nz-1;k++)for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){const a=V[at(i,j,k)]<0;const quad=(p,q,r,s,f)=>{const v=[id[p],id[q],id[r],id[s]];if(f)idx.push(v[0],v[1],v[2],v[0],v[2],v[3]);else idx.push(v[0],v[2],v[1],v[0],v[3],v[2])};
  if(a!==V[at(i+1,j,k)]<0)quad(at(i,j-1,k-1),at(i,j,k-1),at(i,j,k),at(i,j-1,k),a);if(a!==V[at(i,j+1,k)]<0)quad(at(i-1,j,k-1),at(i-1,j,k),at(i,j,k),at(i,j,k-1),a);if(a!==V[at(i,j,k+1)]<0)quad(at(i-1,j-1,k),at(i,j-1,k),at(i,j,k),at(i-1,j,k),a)}
const n=pos.length,out=Buffer.alloc(n*28+idx.length*4);pos.forEach((p,i)=>{const e=.004;let g=[0,1,2].map(a=>{const u=[...p],v=[...p];u[a]+=e;v[a]-=e;return field(u)-field(v)});g=nrm(g);const f=field(p);for(let a=0;a<3;a++)p[a]-=g[a]*clamp(f,-.004,.004);
  const[k,fl]=mat(p),w=weights(p,k),o=w.map((x,i)=>[x,i]).sort((a,b)=>b[0]-a[0]).slice(0,4),s=o.reduce((t,x)=>t+x[0],0),b=i*28;for(let a=0;a<3;a++){out.writeFloatLE(p[a],b+a*4);out.writeInt8(Math.round(clamp(g[a],-1,1)*127),b+12+a)}out.writeUInt8(k,b+15);let left=255;o.forEach((x,j)=>{const v=j===3?left:Math.round(x[0]/s*255);left-=v;out.writeUInt8(clamp(v,0,255),b+16+j);out.writeUInt8(x[1],b+20+j)});out.writeUInt8(Math.round(fl*255),b+24)});
Buffer.from(new Uint32Array(idx).buffer).copy(out,n*28);const z=zlib.gzipSync(out,{level:9});fs.writeFileSync(new URL('../assets/pilot.bin',import.meta.url),z);fs.writeFileSync(new URL('../assets/pilot.json',import.meta.url),JSON.stringify({nv:n,ni:idx.length,J}));
console.log(n,'points',idx.length/3,'triangles',(z.length/1e6).toFixed(2),'MB');console.timeEnd('pilot')}
