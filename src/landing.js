// Under the parachute and down to the ground: what he does with his hands and legs, how he meets the ground, and what becomes of the canopy then. game.js hands him over at the pull (hanging()), and gets r.touch back: where, how fast and how well he landed.
import {clamp,mix,sst,add,sub,mul,mad,dot,cross,nrm,len,damp,damp3,mix3,wrap} from './math.js';import {pose} from './pose.js';import {vn3} from './noise.js';
import {Canopy,T,NU,NV,still,ROWS} from './canopy.js';import {Cloth,surf,RIBS,TAIL} from './cloth.js';import {LINKS,KEYS,ROOM,lineRest,brakeRest} from './chute.js';import {Rig,between,HANG,lerp,SOLE,TOE,ORIGIN} from './rig.js';import {groundAt,houseAt} from './ragdoll.js';
const N=NU*NV,UP=[0,1,0],TALL=1.073,LEG=.846,WIDTH=.24;   // TALL: from the ground to the place he is drawn at when he stands straight
const way=h=>[Math.sin(h),0,-Math.cos(h)],P=o=>({...HANG,...o}),both=(k,v)=>({[k+'r']:v,[k+'l']:v}),two=o=>{const q={};for(const k in o)Object.assign(q,both(k,o[k]));return q};
// ---------- how he holds himself
const REACH=P({back:[.10,0,0],look:[0,.02],hr:[-.13,.10,.46],er:[.8,.55,.1],hl:[.06,.02,.52],el:[.9,.4,.1],...two({f:[.03,.05,.82],k:[.1,-1,0]}),tr:0,tl:0}),
 THROW=P({...REACH,hr:[.50,.12,.22],hl:[.30,.02,.44]}),TUCK=P({...REACH,back:[.12,0,0],hr:[.26,-.16,-.28],hl:[.26,-.16,-.28],...two({f:[.05,.10,.78]})}),
 WIDE=P({...REACH,hr:[.55,-.02,.14],hl:[.55,-.02,.14]}),
 SHOCK=P({back:[-.12,0,0],look:[0,-.42],...two({h:[.10,-.22,-.40],e:[1,-.2,.4],f:[.05,-.30,.72],k:[.25,-1,0]}),tr:.1,tl:.1}),
 READY=P({back:[-.08,0,0],look:[0,-.42],...two({f:[-.02,-.13,.795],k:[.06,-1,0]}),tr:.80,tl:.80}),
 STAND=P({back:[-.02,0,0],look:[0,-.05],...two({h:[.15,-.08,.52],e:[.8,.6,0]})}),CATCH=P({back:[-.20,0,0],look:[0,-.25],...two({h:[.26,-.20,.36],e:[1,.5,.1]})}),
 CHEER=P({back:[.10,0,0],look:[0,.16],...two({h:[.20,-.02,-.54],e:[1,.1,0]})}),PUMP=P({...CHEER,...two({h:[.13,-.10,-.36],e:[1,-.1,.3]})}),
 HELM=P({back:[.02,0,0],look:[0,-.02],hr:[.0,-.06,-.255],er:[1,-.25,.2],hl:[.05,-.10,.36],el:[1,.7,0]}),KNEES=P({back:[-.50,0,0],look:[0,.10],...two({h:[.02,-.34,.40],e:[1,.2,-.2]})}),
 HIPS=P({back:[.05,0,0],look:[0,.02],...two({h:[.02,-.03,.37],e:[1,.75,0]})}),
 PULLIN=P({back:[-.12,0,.10],look:[0,-.20],hr:[-.02,-.42,.16],er:[.9,.4,.3],hl:[-.04,-.30,.30],el:[.9,.6,.2]}),
 SEAT=P({back:[-.28,0,0],look:[0,-.10],...two({h:[.24,-.10,-.18],e:[1,.3,.3],f:[.04,-.66,.34],k:[.12,-.55,-1]}),tr:.62,tl:.62}),
 SITS=P({back:[-.42,0,0],look:[0,-.05],hr:[.18,.18,.48],hl:[.18,.18,.48],er:[.6,1,0],el:[.6,1,0],...two({f:[.05,-.56,.22],k:[.15,-.5,-1]}),tr:.70,tl:.70}),
 PUSH=P({back:[-.75,0,0],look:[0,.10],...two({h:[.02,-.40,.30],e:[1,.3,0],k:[.18,-1,-.2]})}),
 FALL=P({back:[-.45,.10,.1],look:[0,-.45],...two({h:[-.03,-.30,-.18],e:[.4,-.8,.6],f:[-.06,-.30,.62],k:[0,-1,-.1]}),tr:.55,tl:.55}),
 OVER=P({back:[-.62,0,0],look:[0,-.55],...two({h:[-.02,-.32,-.14],e:[.5,-.8,.6],f:[-.04,-.62,.18],k:[.05,-.5,-1]}),tr:.4,tl:.4}),
 FLAT=P({back:[-.10,0,0],look:[.1,-.12],hr:[.42,.04,.28],hl:[.36,.05,.36],er:[.8,.6,.2],el:[.8,.6,.2],fr:[.05,-.10,.80],fl:[.06,-.42,.56],kr:[.15,-1,-.2],kl:[.1,-.8,-.8],tr:.2,tl:.6}),
 SWIM=P({back:[.05,0,0],look:[0,.06],...two({h:[.42,-.24,.06],e:[.8,.5,.3],f:[.08,-.14,.74],k:[.3,-1,0]}),tr:.1,tl:.1});
// a tree comes: legs together, the arms before the face. then he hangs there
const CROWN=P({back:[-.20,0,0],look:[0,-.62],...two({h:[-.16,-.30,-.34],e:[1,-.5,.5],f:[-.07,-.20,.77],k:[-.1,-1,0]}),tr:.35,tl:.35}),
 DANGLE=P({back:[-.05,0,0],look:[0,.34],hr:[.02,-.12,-.44],hl:[.02,-.12,-.44],fr:[.02,-.10,.80],fl:[.03,-.20,.76],tr:.15,tl:.10});
// where a hand is that holds a toggle: beside the head, in front of the chest, at the hip
const pulled=(l,s)=>{const a=[-.02,-.14,-.50],b=[.20,-.40,-.10],c=[.13,-.14,.42],u=1-l;return[0,1,2].map(i=>a[i]*u*u+2*b[i]*u*l+c[i]*l*l)};
// ---------- on his feet: he takes a step when a foot is left too far behind, and a foot that stands does not move
class Feet{
  constructor(L,soft){this.L=L;this.soft=soft;this.F=[0,1].map(()=>({p:[0,0,0],from:[0,0,0],to:[0,0,0],s:-1,T:.3,yaw:0,y0:0,in:0,lift:.1,up:0}));this.last=0;this.t=0;this.n=0}
  ground(x,z){return surf(this.L,x,z)}
  set(i,x,z,yaw){const f=this.F[i];f.p=[x,this.ground(x,z),z];f.s=-1;f.yaw=yaw;f.in=0}
  // c: where the hips are over the ground, v: how fast they go, yaw: where he looks, steep: how fast the ground falls away before him (the foot behind him has to come up sooner). on: a foot has come down
  step(dt,c,v,yaw,wide,steep,on){this.t+=dt;const sp=Math.hypot(v[0],v[1]),D=way(yaw),R=[-D[2],0,D[0]],run=sst(1.2,5.5,sp),want=(i,t)=>{const s=(i?-1:1)*mix(wide,.085,run);return[c[0]+R[0]*s+v[0]*t,c[2]+R[2]*s+v[1]*t]};
    const air=this.F.find(f=>f.s>=0);let worst=-1,far=0;this.F.forEach((f,i)=>{if(f.s>=0)return;const w=want(i,0),e=Math.hypot(f.p[0]-w[0],f.p[2]-w[1])+Math.abs(wrap(f.yaw-yaw))*.22;if(e>far){far=e;worst=i}});
    const gap=mix(.40,.20,run),ok=!air||run>.35&&air.s>.55&&this.t-this.last>gap;if(worst>=0&&(ok&&far>mix(.15,.24,run)+(this.t-this.last<.12&&sp<1?.2:0)||far>mix(.42,.62,run)*(1-.9*steep)||sp>2&&far>.08&&c[1]-this.F[worst].p[1]<.72)){const f=this.F[worst];f.s=0;f.T=mix(.36,.26,run);f.from=[...f.p];f.y0=f.yaw;f.lift=.07+.05*Math.min(sp,5);this.last=this.t;this.n++}
    this.F.forEach((f,i)=>{if(f.s<0){f.in=damp(f.in,1,9,dt);return}f.s+=dt/f.T;const left=(1-f.s)*f.T,w=want(i,left*.9+Math.min(mix(.02,.10,run),.30/Math.max(sp,.1)));if(f.s<.86){f.to[0]=w[0];f.to[2]=w[1]}const e=clamp(f.s,0,1),k=e*e*(3-2*e),x=mix(f.from[0],f.to[0],k),z=mix(f.from[2],f.to[2],k);f.yaw=f.y0+wrap(yaw-f.y0)*k;f.p[0]=x;f.p[2]=z;const g=this.ground(x,z);f.p[1]=Math.max(g+f.lift*Math.sin(Math.PI*Math.pow(e,.8)),mix(f.from[1],g,k));f.in*=Math.exp(-14*dt);if(f.s>=1){f.s=-1;f.p[1]=g;f.in=0;on?.(i,sp)}})}
  // the ground he stands on: that of the feet that carry him
  level(){const[a,b]=this.F,g=f=>f.s>=0?this.ground(f.p[0],f.p[2]):f.p[1];return Math.min(g(a),g(b))*.65+Math.max(g(a),g(b))*.35-this.soft*.5*(a.in+b.in)}
}
// a man goes into the water feet first: a sheet of water stands up around him, thrown further the way he came, drops fly out of it, and white water stays where he went in
const any=(a,b)=>a+(b-a)*Math.random();
// needles and twigs
const twigs=(P,p,v,n)=>{for(let i=0;i<n;i++)P.add([p[0]+any(-.6,.6),p[1]+any(-.7,.9),p[2]+any(-.6,.6)],[v[0]*any(.1,.8)+any(-2,2),any(-.5,2.6),v[2]*any(.1,.8)+any(-2,2)],{life:any(1,2.6),size:any(.008,.030),grow:0,c:i%4?[.13,.17,.06]:[.16,.11,.07],a:1,drag:1.3,g:-6,k:1})}
function plunge(P,p,v,k){const sp=Math.hypot(v[0],v[2])||1,dx=v[0]/sp,dz=v[2]/sp;P.spray(p,v,k);
  for(let i=0;i<190;i++){const a=i*2.399963,f=Math.cos(a)*dx+Math.sin(a)*dz,o=any(1.1,2)*(1+.65*Math.max(f,0))*k,u=any(2.4,6.6)*k*(1+.2*f);P.add([p[0]+Math.cos(a)*.34,p[1]+any(0,.12),p[2]+Math.sin(a)*.34],[Math.cos(a)*o+v[0]*.22,u,Math.sin(a)*o+v[2]*.22],{life:any(.5,1.15),size:any(.03,.08),grow:any(.06,.2),c:[.88,.92,.95],a:any(.35,.75),drag:.55,g:-9.8})}
  for(let i=0;i<330;i++){const a=any(0,6.283),f=Math.cos(a)*dx+Math.sin(a)*dz,o=any(.8,3.4)*(1+.6*Math.max(f,0))*k;P.add([p[0]+Math.cos(a)*.3,p[1]+.05,p[2]+Math.sin(a)*.3],[Math.cos(a)*o+v[0]*.25,any(2,7)*k,Math.sin(a)*o+v[2]*.25],{life:any(.6,1.5),size:any(.006,.02),grow:0,c:[.84,.89,.93],a:.95,drag:.35,g:-9.8,k:1})}
  for(let i=0;i<34;i++){const a=any(0,6.283),d=any(.1,1.1)*k;P.add([p[0]+Math.cos(a)*d+v[0]*.10,p[1]+.03,p[2]+Math.sin(a)*d+v[2]*.10],[Math.cos(a)*.35+v[0]*.05,0,Math.sin(a)*.35+v[2]*.05],{life:any(.7,2.2),size:any(.08,.18),grow:any(.10,.22),c:[.70,.78,.80],a:any(.10,.26),drag:.9})}}
// does the water carry him here? on a flat shore he can stand up to the hips, on a steep one he cannot
const swims=(L,x,z,wet)=>wet>(L.n(x,z)[1]<.80?.35:1.25);
export class Under{
  // self: it opened by itself
  constructor(r,self){const f=r.me,b=r.body;this.r=r;this.c=new Canopy(f.v,self);this.c.v=f.v;this.rig=r.rig??=new Rig(r.J);this.mode='hang';this.P=this.rig.read(pose(r.J,b.p));this.bw=[0,0,0];this.leg=[0,0];this.K=new Float32Array(KEYS*4);this.A=new Float32Array(ROOM);this.A0=new Float32Array(ROOM);this.Ko=null;this.pc={p:[...f.p],v:[...f.v],size:.05,flat:0};this.hold=0;this.t=0;this.after=0;this.slack=0;this.go=0;this.spun=0;this.B=null;this.eye=[0,.8,0];this.seed=Math.random()*99;
    const G=still(),at=(i,j)=>{const o=(i*NV+j)*4;return[G[o],G[o+1],G[o+2]]};this.rest=new Float64Array(32);for(let k=0;k<8;k++)for(let g=0;g<4;g++)this.rest[k*4+g]=lineRest(at,k,g);this.brakes=Float64Array.from({length:8},(_,k)=>brakeRest(at,k)+.75);
    this.solve();b.bones=p=>this.bones(p)}
  // ---------- one step
  step(dt,inp){const r=this.r,f=r.me,b=r.body;this.t+=dt;r.hang+=dt;this['do_'+this.mode](dt,inp);r.canopy=clamp(this.c.t/T.done,0,1);if(r.phase!=='canopy')return;this.solve();this.chute(dt);
    b.loose=this.cl?1:sst(T.slide,T.hands,this.c.t);b.flut=damp(b.flut,this.mode==='hang'?.10+sst(12,40,len(f.v))*1.1:.06,5,dt);b.air=damp(b.air??1,this.mode==='hang'?mix(.26,1,sst(13,30,len(f.v))):.16,3,dt);
    const e=this.rig.eyes(this.B);this.eye=damp3(this.eye,e,this.mode==='hang'?9:5,dt)}
  crash(n,k){const r=this.r,v=r.me.v;r.touch||={p:[...r.me.p],v:Math.hypot(v[0],v[2]),sink:Math.max(0,-v[1]),flare:0,how:'crash',on:k,t:r.t,rest:3};r.spinF=[...r.body.f];r.spinU=[...r.body.u];r.hit(n,k)}
  say(k,v){const r=this.r;if(k==='crack'){r.sound?.('open');r.shake=1.7}else if(k==='ends'){r.sound?.('cells');r.shake=Math.max(r.shake,.5)}else r.sound?.({throw:'rip',slide:'slider',hands:'brakes'}[k]||k,v)}
  // how much of it is to be heard: cloth and lines in the wind, and again when it comes down
  get rustle(){const c=this.c;return this.cl?this.cl.asleep?0:clamp(this.cl.speed*.10,0,.9)*(1-.75*this.cl.onGround):sst(T.lines,T.slide,c.t)*(.24+1.5*(1-sst(T.lines,T.done+.4,c.t))+.35*Math.abs(c.l-c.r)+.25*Math.min(c.l,c.r)+.9*c.stall)}
  toward(q,k,dt){this.P=lerp(this.P,q,1-Math.exp(-k*dt))}
  // the frame of the body follows: head to F, back to U
  face(F,U,k,dt){const b=this.r.body;b.f=nrm(damp3(b.f,F,k,dt));b.u=nrm(damp3(b.u,nrm(mad(U,b.f,-dot(U,b.f))),k,dt))}
  // ---------- in the air
  do_hang(dt,inp){const r=this.r,f=r.me,L=r.land,b=r.body,c=this.c,agl=r.near.under,W=r.breeze(dt),low=sst(1,70,agl);let w=null;if(W){const h=Math.hypot(W[0],W[2]),k=mix(.40,.85,low)*Math.min(1,5/Math.max(h,.1));w=[W[0]*k,clamp(W[1],-1.8,2.1)*low,W[2]*k]}this.w=w;
    // hands: one down turns, both down brake. in the headset every hand pulls its own side
    let l=0,q=0;if(inp.pull){l=clamp((inp.pull[0]-.12)/.80,0,1);q=clamp((inp.pull[1]-.12)/.80,0,1);const x=inp.x,y=Math.max(0,-inp.y);l=Math.max(l,-x,y);q=Math.max(q,x,y)}else{const y=Math.max(0,-inp.y),x=inp.x;l=clamp(Math.max(y,-x*.95)-Math.max(0,x)*.30*y,0,1);q=clamp(Math.max(y,x*.95)-Math.max(0,-x)*.30*y,0,1)}
    if(this.auto)({l,r:q}=this.auto(this,agl));else if(r.auto&&agl<4.2)l=q=1;c.step(dt,{l,r:q,d:Math.max(0,inp.y||0)*(l+q<.3?1:0)},w,agl,(k,v)=>this.say(k,v));f.p=mad(f.p,f.v,dt);r.near=L.near(f.p,6);r.turn=c.turn;r.cUp=c.up;r.cFwd=c.fwd;f.bank=c.bank;
    // how he hangs: first he still lies in the wind, then the lines pull him upright, and he swings on for a moment
    const t=c.t;if(t<T.lines){const v=nrm(f.v),R=nrm(cross(v,UP)),up=cross(R,v);this.face(nrm(add(mul(v,Math.cos(.32)),mul(up,Math.sin(.32)))),up,6,dt)}
    else{const to=nrm(add(mad(c.up,c.fwd,.05-.10*c.d),mul(cross(c.fwd,UP),c.bank*.10))),x=cross(b.f,to),k=mix(20,34,sst(T.done,T.hands,t));for(let i=0;i<3;i++)this.bw[i]=(this.bw[i]+x[i]*k*dt)/(1+4.6*dt);b.f=nrm(add(b.f,mul(cross(this.bw,b.f),dt)));const back=mul(c.fwd,-1);b.u=nrm(damp3(b.u,back,mix(2,7,sst(T.lines,T.done,t)),dt));b.u=nrm(mad(b.u,b.f,-dot(b.u,b.f)))}
    // hands and legs
    let to=HANG,k=6;const near=sst(11,4,agl)*sst(T.done,T.hands+.5,t);if(t<T.reach&&!c.self)[to,k]=[REACH,15];else if(t<T.throw+.06&&!c.self)[to,k]=[THROW,26];else if(t<T.lines)[to,k]=c.self?[WIDE,8]:[TUCK,9];else if(t<T.done-.2)[to,k]=[SHOCK,9];else{k=mix(7,14,sst(T.hands,T.hands+.6,t));const look=t<T.hands+1.3?[.12*Math.sin(t*3),.42]:[clamp(c.turn*.5,-.5,.5),mix(-.36,-.62,near)];to=lerp(HANG,READY,near);
      to={...to,look,hl:pulled(c.l),hr:pulled(c.r),el:mix3([.8,-.5,.5],[1,.6,.1],c.l),er:mix3([.8,-.5,.5],[1,.6,.1],c.r)}}
    /* the player in the headset wants to see his legs */if(r.own&&t>T.done){const w=sst(T.done,T.done+1,t)*(1-near);to={...to,fr:add(to.fr,[0,-.27*w,-.05*w]),fl:add(to.fl,[0,-.31*w,-.07*w])}}this.toward(to,k,dt);this.hold=t>T.hands-.1?damp(this.hold,1,9,dt):0;this.grip=inp.grip||null;
    // the legs come after: they swing when he is pulled about
    const g=dot(this.bw,cross(c.fwd,UP));this.leg[1]+=(-g*2.4-this.leg[0]*26-this.leg[1]*4.2)*dt;this.leg[0]=clamp(this.leg[0]+this.leg[1]*dt,-.45,.45);
    // what he can fly into
    if(t>T.lines){const T_=L.tree(f.p);if(T_.t&&T_.d<.1&&!L.bush&&agl>1.6){if(T_.d<-.25||T_.t.r<.35*T_.t.s+.35)return len(f.v)>14||f.v[1]<-9?this.crash([(f.p[0]-T_.t.x)/T_.t.r,.2,(f.p[2]-T_.t.z)/T_.t.r],'tree'):this.caught(T_.t);for(let i=0;i<3;i++)f.v[i]*=Math.exp(-1.2*dt);if(r.t>r.treeT){r.treeT=r.t+.3;twigs(r.puffs,f.p,f.v,22);r.sound?.('brush')}}
      if(agl<24&&houseAt(L,f.p,4).d<.45)return this.crash([0,1,0],'house')}
    const n=r.near;if(n.d<.7&&n.k!=='water'&&(n.n[1]<.60||n.k==='dome'||n.k==='arch')&&dot(f.v,n.n)<0)return this.crash(n.n,n.k);if(t<T.done-.3&&agl<.75)return this.crash([0,1,0],n.k);if(f.p[0]<120||f.p[2]<120||f.p[0]>6024||f.p[2]>6024)return this.crash([0,1,0],'far');
    if(agl<3.2){this.solve();let deep=9,low=9,o=this.o_||=[0,0,0];
      // where he can stand in the water the feet go through to the bottom, elsewhere the water is what he lands on
      const sea=L.c.water,swim=swims(L,f.p[0],f.p[2],sea-surf(L,f.p[0],f.p[2]));for(const i of[0,1])for(const h of[0,1]){this.rig.foot(i,h,o);const y=o[1]+f.p[1];low=Math.min(low,y-sea);deep=Math.min(deep,y-(swim?sea:surf(L,o[0]+f.p[0],o[2]+f.p[2])))}
      if(low<0&&!swim&&deep>.05&&!this.wade){this.wade=true;r.puffs.spray([f.p[0],sea,f.p[2]],f.v,.35);r.sound?.('splash',.3)}if(low<0&&!swim){const m=Math.exp(-dt*1.6);f.v[0]*=m;f.v[2]*=m}
      if(deep<=0){f.p[1]-=Math.max(deep,-.1);this.touch(n)}}}
  // ---------- contact: how it goes on from here
  touch(near){const r=this.r,f=r.me,L=r.land,v=f.v,sea=L.c.water,p=f.p,g=surf(L,p[0],p[2]),wet=sea-g,swim=swims(L,p[0],p[2],wet),n=swim?[0,1,0]:L.n(p[0],p[2]),sn=Math.max(0,-dot(v,n)),flat=mad(v,n,sn),vt=len(flat),sink=-v[1],on=wet>.05?'water':groundAt(L,p[0],g,p[2],n[1]);
    let how=swim?sn>13?'crash':'splash':sn>8.6||vt>15||n[1]<.68?'crash':n[1]<.79?sn<3.6&&vt<7.5?'slide':'crash':sn>4.15||vt>11?'roll':sn>2.9||vt>8.2?'slide':sn>2.4||vt>5.6?'run':'stand';
    const flare=sst(4.7,1.1,sn)*(.65+.35*sst(9,4.5,vt));r.touch={p:[...p],v:Math.hypot(v[0],v[2]),sink:Math.max(0,sink),flare,how,on,t:r.t,rest:{stand:5.2,run:5.6,slide:6.4,roll:7.8,splash:5.5,crash:3}[how]};
    if(how==='crash')return this.crash(n,wet>.3?'water':'ground');
    r.landed=true;this.after=0;this.free();this.n=n;this.how=how;this.vel=[flat[0],flat[2]];const hard=sst(1,5.5,sn);r.shake=.25+1.3*hard;if(vt>1)this.yaw=Math.atan2(flat[0],-flat[2]);else this.yaw=this.c.h;const at=[p[0],g,p[2]],col=r.dustOf(on);
    if(how==='splash'){plunge(r.puffs,[p[0],sea,p[2]],v,.6+.4*hard);r.sound?.('splash',.7+.3*hard);this.mode='water';this.vy=v[1];return}
    if(wet>.05)r.puffs.spray([p[0],sea,p[2]],v,.35);else r.puffs.dust(at,mul(v,.6),.16+.5*hard,on,col);r.sound?.(hard>.55?'thud':'step',.5+.5*hard);if(on==='snow'){r.puffs.dust(at,mul(v,.9),.5,on,col);this.r.sound?.('slide',.2)}
    this.soft=on==='snow'?.15:on==='sand'||on==='scree'?.03:.015;
    if(how==='stand'||how==='run'){this.stand(-sn,true);return}
    this.mode='floor';this.ft=0;this.side=this.c.r-this.c.l+(vn3(this.seed,1,1)-.5)*.1>0?1:-1;this.fall=-sn;this.base=p[1]-g;this.from={P:this.P,f:[...r.body.f],u:[...r.body.u]}}
  // ---------- into a tree: branches slow him down, the canopy stays up there, and he hangs below it until somebody comes with a ladder. T_: the tree
  caught(T_){const r=this.r,f=r.me,v=f.v,L=r.land,h=17*T_.s,g=L.h(f.p[0],f.p[2]);r.touch={p:[...f.p],v:Math.hypot(v[0],v[2]),sink:Math.max(0,-v[1]),flare:0,how:'tree',on:groundAt(L,f.p[0],g,f.p[2],L.n(f.p[0],f.p[2])[1]),t:r.t,rest:5.4};r.landed=true;this.how='tree';this.after=0;this.free();this.mode='tree';this.yaw=this.c.h;this.vel=[v[0],v[2]];this.soft=.015;this.first=false;r.shake=1.1;r.sound?.('brush');r.sound?.('cloth',.7);
    // the canopy is caught where he went in, not higher than the top carries. the branches give, spring back and push him out again: he hangs before the crown, not in it
    const y=Math.min(f.p[1]+3.3,T_.y+h-1.3),out=[(f.p[0]-T_.x)/T_.r,0,(f.p[2]-T_.z)/T_.r],at=(R,y)=>[T_.x+out[0]*R,y,T_.z+out[2]*R],wide=y=>WIDTH*h*clamp(1-(y-T_.y)/h,0,.92),A=at(wide(y-3.6)+.55,y);this.tree={x:T_.x,y:T_.y,z:T_.z,s:T_.s,h,out,A,len:Math.max(3.15,len(sub(A,f.p))),to:3.15,snap:0,leaf:0};const c=this.c,R=cross(c.fwd,c.up),t=R[0]*out[2]-R[2]*out[0]>0?-1:1,hook=(s,y,i,j)=>{const w=Math.max(wide(y),.4),a=s*Math.min(1.1,2.3/w);return{p:[T_.x+(out[0]*Math.cos(a)-out[2]*Math.sin(a)*t)*w*.86,y,T_.z+(out[2]*Math.cos(a)+out[0]*Math.sin(a)*t)*w*.86],i,j}},n=vn3(this.seed,2,3);
    this.cl.snag=[hook(0,y+.1,14,5),hook(-1,y-.5-.8*n,5,4),hook(1,y-1.3+.8*n,23,4)];this.cl.thick=WIDTH*.92}
  do_tree(dt){const r=this.r,f=r.me,v=f.v,L=r.land,q=this.tree,t=this.after+=dt,x=f.p[0]-q.x,z=f.p[2]-q.z,d=Math.hypot(x,z)||.01,y=f.p[1]-q.y,R=.20*q.h*Math.max(0,1-y/q.h),sp=len(v);
    // the closer to the trunk the thicker the branches
    const k=sst(R+.3,R*.35,d)*(1.4+.42*sp)*(t<1?1:.4)+.12;v[1]-=9.81*dt;for(let i=0;i<3;i++)v[i]*=Math.exp(-k*(i===1?.55:1)*dt);f.p=mad(f.p,v,dt);
    if((q.leaf-=dt*sp)<0&&sp>.8&&d<R+.4){q.leaf=.42;twigs(r.puffs,f.p,v,6+sp*2.4|0);if(r.t>r.treeT){r.treeT=r.t+.22;r.sound?.('brush')}}
    q.len=damp(q.len,q.to,1.6,dt);const w=.13*q.s+.36,X=f.p[0]-q.x,Z=f.p[2]-q.z,D=Math.hypot(X,Z)||.01;if(D<w){const n=[X/D,0,Z/D],e=dot(v,n);f.p=mad(f.p,n,(w-D)*(1-Math.exp(-16*dt)));if(e<0){if(e<-1.5){r.sound?.('thud',clamp(-e*.12,.2,.8));r.shake=Math.max(r.shake,clamp(-e*.2,.3,1.4))}for(let i=0;i<3;i++)v[i]-=n[i]*e*1.15}}
    // twice a branch gives way
    if(q.snap<2&&t>[1.15,2.0][q.snap]){q.len+=[.55,.25][q.snap];q.to+=[.55,.25][q.snap++];r.sound?.('brush');twigs(r.puffs,add(q.A,[0,-.6,0]),[0,0,0],26)}
    const a=sub(q.A,f.p),l=len(a);let up=UP;if(l>q.len){const n=mul(a,1/l),e=dot(v,n);f.p=mad(f.p,n,(l-q.len)*(1-Math.exp(-14*dt)));if(e<0){if(e<-2)r.shake=Math.max(r.shake,clamp(-e*.16,.2,.9));for(let i=0;i<3;i++)v[i]-=n[i]*e*1.06}const h=Math.exp(-.9*dt);v[0]*=h;v[2]*=h;up=n;this.tight=true}
    const o=way(this.yaw+.35*sst(1.5,4,t)*Math.sin(t*.7));this.face(nrm(add(up,mul(o,.05+.10*Math.sin(t*1.7)*Math.exp(-t*.4)))),mul(o,-1),t<.9?5:4,dt);
    const s=Math.sin(t*2.3)*Math.exp(-t*.25);let to=CROWN,n=13;if(t>1.0){n=5;to=t<2.6?DANGLE:t<3.5?{...DANGLE,look:[.1,-.62]}:t<5?{...HELM,fr:DANGLE.fr,fl:DANGLE.fl,look:[0,-.30],tr:.15,tl:.1}:{...DANGLE,look:[.25*Math.sin(t*.6),-.35]};to={...to,fr:add(to.fr,[0,.10*s,0]),fl:add(to.fl,[0,-.12*s,0])}}this.toward(to,n,dt);
    // where the tree is low he ends up on his feet
    if(t>.35&&f.p[1]-1.04<surf(L,f.p[0],f.p[2])){this.vel=[v[0]*.5,v[2]*.5];const e=v[1];this.solve();this.stand(Math.max(-3,e));r.sound?.('step',.6)}}
  // his weight is off the lines: from here on the canopy is cloth
  free(){const r=this.r,f=r.me,c=this.c;c.shape(this.t);const X=new Float64Array(N*3),R=cross(c.fwd,c.up),o=this.root();for(let k=0;k<N;k++)for(let i=0;i<3;i++)X[k*3+i]=o[i]+R[i]*c.G[k*4]+c.up[i]*c.G[k*4+1]-c.fwd[i]*c.G[k*4+2];
    // he slows down, the canopy does not know that yet
    this.keys();this.W=[0,0,0];this.cl=new Cloth(r.land,X,[f.v[0],f.v[1]*.5,f.v[2]],this.link,this.rest,this.brakes,this.tog,this.W);for(let i=0;i<NU;i++)this.cl.f[i]=c.G[(i*NV+4)*4+3]}
  // trunks and walls are in his way
  bump(){const r=this.r,p=r.me.p,v=this.vel,L=r.land,off=(x,z,d)=>{p[0]+=x*d;p[2]+=z*d;const e=v[0]*x+v[1]*z;if(e<0){v[0]-=x*e*1.25;v[1]-=z*e*1.25;if(e<-1.5){r.sound?.('thud',clamp(-e*.12,.2,.8));r.shake=Math.max(r.shake,clamp(-e*.2,.3,1.3))}}};
    if(!L.bush)for(const o of L.around(p[0],p[2])){const T=L.trees,x=p[0]-T[o],z=p[2]-T[o+2],d=Math.hypot(x,z)||.01,w=.13*T[o+3]+.30;if(d<w)off(x/d,z/d,w-d)}
    if(L.houses.length){const q=houseAt(L,[p[0],p[1]-.3,p[2]],2);if(q.d<.35&&q.n){const l=Math.hypot(q.n[0],q.n[2]);if(l>.5)off(q.n[0]/l,q.n[2]/l,.35-q.d)}}}
  // ---------- on his feet. sink: how fast he still goes down
  stand(sink=0,first=false){const r=this.r,p=r.me.p,o=[0,0,0],F=this.feet=new Feet(r.land,this.soft);this.mode='feet';for(const i of[0,1]){const a=this.rig.ankle(i,this.B);F.set(i,p[0]+a[0],p[2]+a[2],this.yaw)}this.y=F.level();this.h=p[1]-this.y;this.hv=sink;this.st=0;this.halt=first?0:9;this.first=first;F.last=first?-.17:0;/* somebody who comes in fast already runs before he touches: one leg is on its way */const sp=Math.hypot(...this.vel);if(first&&sp>1.6){const q=F.F[this.t*60&1];q.s=.35;q.T=mix(.36,.26,sst(1.2,5.5,sp));q.from=[...q.p];q.from[1]+=.12;q.y0=this.yaw;q.lift=.10}this.face_=this.yaw}
  do_feet(dt,inp){const r=this.r,f=r.me,L=r.land,F=this.feet,v=this.vel;this.st+=dt;this.after+=dt;let sp=Math.hypot(...v);const D=way(this.yaw);
    // he runs it out: gravity helps or hinders, and the lines hold him back a little
    if(sp>0){const n=L.n(f.p[0],f.p[2]),down=(n[0]*v[0]+n[2]*v[1])/Math.max(sp,.1)/n[1],a=clamp((sp>4?3.4:4.3)-down*6.5,1.6,9)*(L.c.water-this.y>.3?1.7:1)*(1+this.soft*3),q=Math.max(0,sp-a*dt);v[0]*=q/sp;v[1]*=q/sp;this.acc=damp(this.acc||0,-a,10,dt);sp=q;if(sp<.3){v[0]=v[1]=sp=0;this.halt=Math.min(this.halt||1e9,this.st)}}else{this.acc=damp(this.acc||0,0,6,dt);this.halt||=this.st}
    f.p[0]+=v[0]*dt;f.p[2]+=v[1]*dt;if(sp>0)this.bump();const rest=sp===0?this.st-this.halt:-1;
    // then he turns round to see what the canopy does. in the headset the player turns himself
    if(rest>.35&&!r.own){const m=this.cl.mid(this.m_||=[0,0,0]),to=Math.atan2(m[0]-f.p[0],-(m[2]-f.p[2]));if(Math.hypot(m[0]-f.p[0],m[2]-f.p[2])>1){const e=wrap(to-this.face_);this.face_+=clamp(e*2.2,-2.4,2.4)*dt*sst(.35,.9,rest)}}else if(sp>.8)this.face_=Math.atan2(v[0],-v[1]);else if(r.own&&inp.look!==undefined&&rest>.3){const e=wrap(inp.look-this.face_);if(Math.abs(e)>.75)this.face_+=(e-Math.sign(e)*.5)*Math.min(1,3*dt)}
    const e=wrap(this.face_-this.yaw);this.yaw+=e*(1-Math.exp(-7*dt));const col=r.dustOf(r.touch.on);
    const gn=L.n(f.p[0],f.p[2]),fall=(gn[0]*v[0]+gn[2]*v[1])/gn[1];
    F.step(dt,f.p,v,this.yaw,.135,sp>1?clamp(fall/sp,0,.55)+clamp((.92-this.h)*2.5,0,.3):0,(i,s)=>{if(s>.6||rest<.6){const q=F.F[i].p;r.sound?.(r.touch.on==='water'?'splash':'step',clamp(.25+s*.09,0,.8));if(r.touch.on==='water')r.puffs.spray([q[0],L.c.water,q[2]],[v[0]*.6,1,v[1]*.6],.10+.03*s);else r.puffs.dust(q,[v[0]*.5,0,v[1]*.5],.02+.022*s*(r.touch.on==='snow'?2:1),r.touch.on,col)}});
    // the legs give, and push him up again
    const give=(this.first?.13*sst(.45,.10,this.st)+.03:.0),run=sst(1,5,sp),bob=run*.030*Math.sin(this.st*2*Math.PI/.30),lv=F.level();this.y=damp(this.y-fall*dt,lv,mix(9,12,run),dt);const want=TALL-.028-.07*(this.bow||0)-give-.075*run+bob-.012*Math.sin(this.t*1.7)*(1-run)*.3;this.hv+=((want-this.h)*78-this.hv*12.5)*dt;this.h=clamp(this.h+this.hv*dt,.42,TALL+.03);
    // as low as the feet that stand can reach
    let top=1e9;const B=r.body,X=cross(B.u,mul(B.f,-1));for(const i of[0,1]){const q=F.F[i],o=add(mul(B.f,-ORIGIN),mul(X,i?-.10:.10));const on=q.s<0,e=on?q.p:q.to;if(!on&&q.s<.05)continue;const l=on?0:(1-q.s)*q.T,x=e[0]-f.p[0]-o[0]-v[0]*l,z=e[2]-f.p[2]-o[2]-v[1]*l,ahead=x*D[0]+z*D[2],R2=LEG-.006-.09*clamp(fall/Math.max(sp,.3),0,.6)+.10*sst(.05,.35,-ahead),d2=x*x+z*z;top=Math.min(top,(on?e[1]:F.ground(e[0],e[2])+(1-q.s)*.40+Math.max(0,fall)*l)-this.soft*q.in+SOLE+Math.sqrt(Math.max(.04,R2*R2-d2))-o[1])}
    f.p[1]=Math.min(this.y+this.h,top);if(f.p[1]-this.y<this.h-.02)this.h=damp(this.h,f.p[1]-this.y,20,dt);f.v=[v[0],0,v[1]];f.bank=0;
    // how he leans: forward while he runs and when his knees give, back while he brakes
    this.bow=damp(this.bow||0,this.bent?1:0,this.bent?4:3,dt);const low=clamp(TALL-.03-(f.p[1]-this.y),0,.5),lean=.42*this.bow+.16*run+(this.acc||0)*.030*sst(0,2,sp)+low*1.0,U=mad(mul(UP,Math.cos(lean)),D,Math.sin(lean));this.face(U,mul(D,-1),12,dt);
    // and what he feels about it
    let to=lerp(STAND,CATCH,sst(.0,2,sp)),k=8;this.bent=false;const s=Math.sin(this.st*Math.PI/.30);if(sp>1){to={...to,hr:add(to.hr,[0,-.16*s,-.12*s]),hl:add(to.hl,[0,.16*s,.12*s])}}
    if(rest>=0&&!r.own){const q=rest-.2,h=this.how;if(h==='stand'){if(q>1.0&&q<3.1){to=Math.sin(q*9)>.2&&q<2.4?PUMP:CHEER;k=11}else if(q>3.6)to=q<5.4?PULLIN:HIPS}else if(h==='run'){if(q>.05&&q<1.35)to=KNEES,k=6,this.bent=true;else if(q>1.9&&q<3.7)to=HELM,k=6;else if(q>3.9)to=q<6?PULLIN:HIPS}else if(q>.6&&q<2.2)to=HELM,k=5;else if(q>2.6)to=HIPS;if(to===PULLIN){const u=Math.sin(q*6.3);to={...to,hr:add(PULLIN.hr,[0,.12*u,.05*u]),hl:add(PULLIN.hl,[0,-.12*u,-.05*u])};this.cl.reel=damp(this.cl.reel,1,.8,dt)}}
    this.grip=r.own?inp?.grip||null:null;this.toward(to,k,dt)}
  // a foot of the ground: where the ankle is, how the foot points
  plant(){if(this.mode==='rise')return this.plan_;if(this.mode!=='feet')return this.plan_=[];const f=this.r.me,b=this.r.body,X=cross(b.u,mul(b.f,-1)),out=[];this.feet.F.forEach((q,i)=>{const D=way(q.yaw),L=this.r.land,e=.11,h=(surf(L,q.p[0]+D[0]*e*1.4,q.p[2]+D[2]*e*1.4)-surf(L,q.p[0]-D[0]*e*.5,q.p[2]-D[2]*e*.5))/(e*1.9),air=q.s>=0?q.s:-1,tip=air>=0?mix(-.75,.30,sst(.1,.85,air)):0;
      const hip=add(f.p,add(mul(b.f,-ORIGIN),mul(X,(i?-1:1)*.10))),g=q.p[1]-this.soft*q.in,d=nrm([D[0],clamp(h,-.9,.9)*(air>=0?.4:1)+tip,D[2]]),n=nrm(cross(cross(D,UP),d)),N1=n[1]<0?mul(n,-1):n;const knee=nrm(add(D,[X[0]*(i?-.12:.12),.15,X[2]*(i?-.12:.12)]));let a=mad([q.p[0],g,q.p[2]],N1,SOLE),t=d;if(air>=0)a[1]+=Math.max(0,clamp(h,-.9,.9)-d[1])*TOE;
      // the heel comes up before the leg is too short, and before the shin leans further over the foot than an ankle bends
      if(air<0&&(q.p[0]-hip[0])*D[0]+(q.p[2]-hip[2])*D[2]<.08){const ball=mad([q.p[0],g,q.p[2]],d,TOE);const S=this.rig.S[i],put=w=>{const c=Math.cos(w),s=Math.sin(w);t=nrm(add(mul(d,c),mul(N1,-s)));a=mad(mad(ball,t,-TOE),nrm(add(mul(N1,c),mul(d,s))),SOLE)},fits=()=>{if(len(sub(a,hip))>LEG)return false;const k=between(hip,a,S.lt,S.ls,knee)[0];return dot(t,nrm(sub(a,k)))>-.46};let w=0;/* never past standing on its toes */const most=1.15+Math.asin(clamp(d[1],-1,0));while(w<most&&!fits())put(w+=.2);if(!fits())put(0);else if(w>0){let lo=w-.2,hi=w;for(let k=0;k<4;k++){const m=(lo+hi)/2;put(m);if(fits())hi=m;else lo=m}put(hi)}}
      out.push({p:sub(a,f.p),k:1,toe:t,knee})});return this.plan_=out}
  // ---------- down on the ground: he slides, or rolls off, and gets up again
  do_floor(dt){const r=this.r,f=r.me,L=r.land,v=this.vel,roll=this.how==='roll';this.after+=dt;this.ft+=dt;let t=this.ft;const D=way(this.yaw),R=[-D[2],0,D[0]],s=this.side,W=q=>add(add(mul(R,q[0]*s),mul(UP,q[1])),mul(D,q[2])),n=L.n(f.p[0],f.p[2]);
    let sp=Math.hypot(...v);const down=[n[0]*9.81*n[1],n[2]*9.81*n[1]],mu=(r.touch.on==='snow'?.30:roll?.52:.46)*9.81;v[0]+=down[0]*dt;v[1]+=down[1]*dt;const s2=Math.hypot(...v),q=Math.max(0,s2-Math.max(mu,(.2+.75*(1-n[1]*n[1])**.5)*9.81*(t>2.5?1.3:1))*dt);if(s2>0){v[0]*=q/s2;v[1]*=q/s2}sp=q;
    f.p[0]+=v[0]*dt;f.p[2]+=v[1]*dt;if(sp>0)this.bump();
    const K=roll?[[0,null],[.13,FALL,[.10,.96,.22],[-.05,.2,-.95]],[.30,FALL,[.62,.70,.34],[.05,.42,-.90]],[.48,FALL,[.93,.16,.34],[-.12,-.35,-.93]],[.70,OVER,[.86,-.10,.50],[-.1,-.98,-.15]],[.95,OVER,[.55,-.10,.83],[-.72,-.60,.32]],[1.25,FLAT,[.30,.05,.95],[-.55,-.82,.10]],[1.7,FLAT,[.12,.04,-.0+.99],[-.10,-.99,.02]]]
      :[[0,null],[.16,SEAT,[0,.93,-.30],[0,-.25,-.95]],[.42,SEAT,[0,.74,-.66],[0,-.64,-.75]],[.70,SEAT,[0,.80,-.60],[0,-.58,-.80]]];
    // as long as he slides he stays as he is
    if(!roll&&sp>.6)t=this.ft=Math.min(t,.70);let i=0;while(i<K.length-1&&K[i+1][0]<=t)i++;const at=k=>K[k][1]?{P:K[k][1],f:nrm(W(K[k][2])),u:nrm(W(K[k][3]))}:this.from,a=at(i),b=at(Math.min(i+1,K.length-1)),u=i<K.length-1?clamp((t-K[i][0])/(K[i+1][0]-K[i][0]),0,1):0,e=roll?u:u*u*(3-2*u),B=r.body;
    let F=nrm(mix3(a.f,b.f,e)),U=mix3(a.u,b.u,e);
    // on a slope he lies along the ground
    const til=q=>{const d=1-n[1];if(d<.004)return q;const ax=cross(UP,n),c=n[1],l=dot(ax,q);const x=cross(ax,q);return[0,1,2].map(j=>q[j]*c+x[j]+ax[j]*l/(1+c))},lk=sst(.1,.6,t);F=nrm(mix3(F,til(F),lk));U=mix3(U,til(U),lk);B.f=F;U=nrm(mad(U,F,-dot(U,F)));B.u=U;this.P=lerp(lerp(a.P,b.P,e),this.P,.0);
    // he lies on what is lowest. until then he falls
    this.solve();const y=this.rest_();if(f.p[1]>y+.002){this.fall-=9.81*dt;f.p[1]=Math.max(y,f.p[1]+this.fall*dt)}else{f.p[1]=damp(f.p[1],y,30,dt);if(f.p[1]<y-.02)f.p[1]=y-.02;this.fall=Math.max(this.fall,-1)}
    f.v=[v[0],0,v[1]];if(sp>.8){this.dst=(this.dst||0)-dt*sp;if(this.dst<0){this.dst=.45;const on=r.touch.on,p=[f.p[0]+D[0]*.3,f.p[1]-.1,f.p[2]+D[2]*.3];r.puffs.dust(p,[v[0]*.5,.6,v[1]*.5],.05+.02*sp*(on==='snow'?2.4:1),on,r.dustOf(on));if(r.t>(r.scrapeT||0)){r.scrapeT=r.t+.3;r.sound?.('slide',.18+.05*sp)}}}
    for(const[q,w]of roll?[[.30,.5],[.48,.7],[.70,.45]]:[[.40,.5]])if(this.ft-dt<q&&this.ft>=q){r.sound?.('thud',w);r.shake=Math.max(r.shake,w*1.2);r.puffs.dust([f.p[0],f.p[1]-.15,f.p[2]],[v[0]*.4,.5,v[1]*.4],w*.35,r.touch.on,r.dustOf(r.touch.on))}
    if(sp===0&&t>(roll?2.6:1.35)){this.mode='rise';this.ft=0;this.from={P:this.P,f:[...B.f],u:[...B.u],p:[...f.p],h:f.p[1]-surf(L,f.p[0],f.p[2])};this.rolled=roll;
      // he gets up over his own feet: that is where they go
      const Y=roll?Math.atan2(-B.f[0],B.f[2]):this.yaw;this.yaw=Y;const d=way(Y),x=[-d[2],0,d[0]];this.spot=[0,1].map(k=>{const q=[f.p[0]+d[0]*(roll?.62:.50)+x[0]*(k?-.15:.15),0,f.p[2]+d[2]*(roll?.62:.50)+x[2]*(k?-.15:.15)];q[1]=surf(L,q[0],q[2])-this.soft;return q});this.old_=[0,1].map(k=>add(f.p,this.rig.ankle(k,this.B)))}}
  // how high the hips have to be so that nothing of him is in the ground
  rest_(){const f=this.r.me,L=this.r.land;let y=-1e9;this.rig.points((a,b,c,q)=>{y=Math.max(y,surf(L,f.p[0]+a,f.p[2]+c)-this.soft*.5+q-b)});return y}
  do_rise(dt){const r=this.r,f=r.me,L=r.land,roll=this.rolled,d=way(this.yaw),S=roll?[1.0,1.9,3.3]:[.45,1.25,2.35];this.after+=dt;this.ft+=dt;const t=this.ft,a=this.from,sit=sst(0,S[0],t),lean=sst(S[0]*.7,S[1],t),up=sst(S[1]*.86,S[2],t);
    const at=(q,w)=>nrm([d[0]*q,w,d[2]*q]),F0=at(-.50,.86),F1=at(.74,.67),F=nrm(mix3(mix3(mix3(a.f,F0,sit),F1,lean),at(.04,1),up)),U=mix3(mix3(a.u,at(-.86,-.50),sit),at(-1,.35),Math.max(lean,up));r.body.f=F;r.body.u=nrm(mad(U,F,-dot(U,F)));
    this.P=lerp(lerp(lerp(a.P,SITS,sit),PUSH,lean),STAND,up);const m=mix3(this.spot[0],this.spot[1],.5),k=sst(S[0]*.55,S[1]*1.05,t);f.p[0]=mix(a.p[0],m[0]-d[0]*.10,k);f.p[2]=mix(a.p[2],m[2]-d[2]*.10,k);
    const lift=sst(0,S[0]*.6,t);this.plan_=[0,1].map(i=>{const s=this.spot[i],o=this.old_[i],p=[mix(o[0],s[0],lift),0,mix(o[2],s[2],lift)];p[1]=mix(o[1],s[1]+SOLE,lift)+.06*Math.sin(Math.PI*lift);return{p:sub(p,f.p),k:1,toe:nrm([d[0],mix(.25,0,lift),d[2]]),knee:nrm([d[0],.35,d[2]])}});
    const g=surf(L,f.p[0],f.p[2]),crouch=mix(.36,.62,lean),h=mix(crouch,TALL-.03,up);this.solve();const y=this.floor_();f.p[1]=Math.max(y,mix(a.p[1],Math.min(this.spot[0][1],this.spot[1][1])+this.soft*.3+h,k));f.v=[0,0,0];
    if(t>=S[2]){this.vel=[0,0];this.stand(0);this.halt=0;this.how=roll?'roll':'slide'}}
  floor_(){const f=this.r.me,L=this.r.land;let y=-1e9,i=0;this.rig.points((a,b,c,q)=>{if(i++<6)y=Math.max(y,surf(L,f.p[0]+a,f.p[2]+c)+q*.8-b)});return y}
  // ---------- into the water: under, up again, and there he floats beside his canopy
  do_water(dt){const r=this.r,f=r.me,v=this.vel,sea=r.land.c.water,t=this.after+=dt,wave=.05*Math.sin(t*1.9)+.03*Math.sin(t*3.1+1),y=f.p[1]-sea,k=sst(.9,-.3,y);
    // the deeper he is the more it carries him
    const want=-.50+wave,push=clamp((want-y)*7.5,-9.8,9);this.vy+=(mix(-9.81,push,k))*dt;this.vy*=Math.exp(-(mix(.1,3.4,k))*dt);f.p[1]+=this.vy*dt;const g=surf(r.land,f.p[0],f.p[2]);if(f.p[1]<g+1.0){f.p[1]=g+1.0;this.vy=Math.max(0,this.vy)}const dr=Math.exp(-2.1*dt);v[0]*=dr;v[1]*=dr;
    // the shore stops him, and he slides back to where the water carries him
    const dep=sea-g;if(dep<1.1){const N=r.land.n(f.p[0],f.p[2]),l=Math.hypot(N[0],N[2])||1,a=N[0]/l,b=N[2]/l,u=v[0]*a+v[1]*b,w=(u<0?-u*(1-Math.exp(-16*dt)):0)+Math.min(1,1.1-dep)*4*dt;v[0]+=a*w;v[1]+=b*w}
    f.p[0]+=v[0]*dt;f.p[2]+=v[1]*dt;f.v=[v[0],this.vy,v[1]];
    const D=way(this.yaw);if(t>1.6&&!r.own){const m=this.cl.mid(this.m_||=[0,0,0]),e=wrap(Math.atan2(m[0]-f.p[0],-(m[2]-f.p[2]))-this.yaw);this.yaw+=clamp(e,-1,1)*.9*dt}const lean=.18*sst(0,.4,t)*Math.exp(-t*.8)-.10*sst(1,2,t)+.03*Math.sin(t*1.3);this.face(nrm(mad(UP,D,lean)),mul(D,-1),5,dt);
    const a=Math.sin(t*3.6),b=Math.sin(t*2.7),q={...SWIM,hr:add(SWIM.hr,[.05*a,-.05*a,.10*a]),hl:add(SWIM.hl,[.05*a,-.05*a,.10*a]),fr:add(SWIM.fr,[0,.16*b,0]),fl:add(SWIM.fl,[0,-.16*b,0])};this.toward(t>2.6&&t<4.6&&!r.own?{...q,hr:[.18+.08*Math.sin(t*8),-.02,-.55],er:[1,0,.2]}:q,6,dt);
    if(!this.up_&&t>.5&&f.p[1]+.62>sea){this.up_=true;r.puffs.spray([f.p[0],sea,f.p[2]],[v[0],1.5,v[1]],.3);r.sound?.('splash',.35)}
    this.foam=(this.foam||0)-dt;if(t<2.6&&this.foam<0){this.foam=.12;r.puffs.spray([f.p[0],sea,f.p[2]],[v[0]*.5,.4,v[1]*.5],.05)}}
  // ---------- bones and lines
  solve(){const b=this.r.body,M=b.model([0,0,0]);let p=this.P;const l=this.leg;if(this.mode==='hang'&&(l[0]||this.t)){const s=.018*Math.sin(this.t*1.9);p={...p,fr:add(p.fr,[0,l[0]*.8+s,-Math.abs(l[0])*.2]),fl:add(p.fl,[0,l[0]*.7-s,-Math.abs(l[0])*.2])}}
    const G=this.grip,e=this.B?this.rig.eyes(this.B):null,g=G&&e?G.map((q,i)=>{if(!q)return null;const p=add(e,q),s=this.rig.shoulder(1-i,this.B);return{p:mad(p,nrm(sub(p,s)),-.085),k:this.hold}}):[];this.B=this.rig.solve(M,p,this.plant(),[g[1],g[0]]);b.now=this.B;return this.B}
  bones(p){return this.B.map(m=>{const o=new Float32Array(m);o[12]+=p[0];o[13]+=p[1];o[14]+=p[2];return o})}
  // from a crash on he is limp, and the canopy comes down by itself
  limp(dt){const r=this.r;this.B=r.body.bones([0,0,0]);if(!this.cl){if(this.c.t<T.lines)return;this.free()}this.after+=dt;this.hold=0;this.chute(dt)}
  root(){const f=this.r.me.p,a=this.rig.shoulder(0,this.B),b=this.rig.shoulder(1,this.B);return[f[0]+(a[0]+b[0])/2,f[1]+(a[1]+b[1])/2,f[2]+(a[2]+b[2])/2]}
  // the places where lines and risers are, in the world
  keys(){const c=this.c,p=this.r.me.p,B=this.B,g=this.rig,sh=[1,0].map(i=>add(p,g.shoulder(i,B))),o=mix3(sh[0],sh[1],.5),s=this.slack;this.sh=sh;let U=c.up,F=c.fwd,R=cross(F,U);this.link??=[[0,0,0],[0,0,0],[0,0,0],[0,0,0]];this.tog??=[[0,0,0],[0,0,0]];
    if(this.cl){const m=this.cl.mid(this.m_||=[0,0,0]),d=nrm(sub(m,o)),b=this.r.body.u;U=nrm(add(mul(d,1-.75*s),add(mul(UP,-.45*s),mul(b,.35*s))));const f=way(c.h);F=nrm(mad(f,U,-dot(f,U)));R=nrm(cross(F,U))}
    const run=this.cl?1:sst(T.pin,T.lines,c.t);LINKS.forEach((q,i)=>{const l=this.link[i],k=this.cl?.45+.55*(1-s):1,a=sh[i&1];for(let j=0;j<3;j++)l[j]=mix(a[j],mix(o[j],a[j],s*.8)+R[j]*q[0]*k+U[j]*(q[1]*(1-.1*s))-F[j]*q[2],run)});
    // the toggles sit on the back risers until he takes them, and again when he lets go
    for(const i of[0,1]){const h=add(p,g.palm(1-i,B)),l=this.link[2+i],a=sh[i],q=this.tog[i],w=this.hold;for(let j=0;j<3;j++)q[j]=mix(mix(a[j],l[j],.84),h[j],w)}}
  chute(dt){const c=this.c,r=this.r,f=r.me,K=this.K,L=r.land;this.keys();const t=c.t,o=mix3(this.sh[0],this.sh[1],.5),R=nrm(cross(c.fwd,c.up)),put=(i,p,w=0)=>{K[i*4]=p[0]-f.p[0];K[i*4+1]=p[1]-f.p[1];K[i*4+2]=p[2]-f.p[2];K[i*4+3]=w};
    if(this.cl){this.slack=damp(this.slack,1-this.cl.taut*(this.after<2.5?1:.6),3,dt);const w=r.calm?null:L.wind?.at(f.p,r.t,true,this.w4||=[0,0,0,0]),W=this.W;if(w){const h=Math.hypot(w[0],w[2]),k=Math.min(1,5.5/Math.max(.1,h))*.75;W[0]=w[0]*k;W[1]=clamp(w[1],-.6,.6)*.4;W[2]=w[2]*k}else{const a=this.seed;W[0]=Math.sin(a)*.8;W[2]=Math.cos(a)*.8}
      const m=this.B[1],lo=f.p[1]-.9;this.cl.body=[f.p[0]+m[12]*0,lo,f.p[2],Math.max(.2,this.rig.eyes(this.B)[1]+.95)];this.cl.step(dt);if(this.cl.onGround>.35&&!this.laid){this.laid=true;r.sound?.('cloth',.8)}if(this.after>1.1&&!this.r.own)this.hold=damp(this.hold,0,5,dt)}
    // the small chute: out of the hand, to the end of its bridle, then it trails behind in the wind
    const q=this.pc,at=this.tie=this.top(o,R);if(t<T.throw){const h=add(f.p,this.rig.palm(0,this.B));if(c.self){q.p=o;q.size=.03}else{q.p=t<T.reach?add(o,mul(r.body.f,-.5)):h;q.size=t<T.reach?.02:.07}q.v=[...f.v]}
    else{const w=this.cl?this.W:this.w||[0,0,0],u=sub(q.v,w),s=len(u),k=this.cl?1.2*(1-.6*q.flat):4.5;q.size=damp(q.size,.42,t<T.pin?22:6,dt);for(let i=0;i<3;i++)q.v[i]=(q.v[i]-(i===1?5*dt:0)+w[i]*k*s*dt)/(1+k*s*dt);const wob=this.cl?0:1;q.v[0]+=(vn3(t*3,1,5)-.5)*22*dt*wob;q.v[1]+=(vn3(t*3,2,5)-.5)*22*dt*wob;q.v[2]+=(vn3(t*3,3,5)-.5)*22*dt*wob;q.p=mad(q.p,q.v,dt);let d=sub(q.p,at),l=len(d);if(l>2.7){const n=mul(d,1/l);q.p=mad(at,n,2.7);const e=dot(sub(q.v,this.tv||q.v),n);if(e>0)q.v=mad(q.v,n,-e)}if(this.cl){const g=Math.max(surf(L,q.p[0],q.p[2]),L.c.water)+.10;if(q.p[1]<g){q.p[1]=g;q.v=mul(q.v,Math.exp(-9*dt));q.v[1]=0;q.flat=damp(q.flat,1,4,dt)}}}
    this.tv=this.ta&&dt>0?mul(sub(at,this.ta),1/dt):[...f.v];if(len(this.tv)>90)this.tv=[...f.v];this.ta=at;
    for(const i of[0,1])put(i,this.sh[i]);for(let i=0;i<4;i++)put(2+i,this.link[i]);for(const i of[0,1])put(6+i,this.tog[i]);
    // slider: from below the canopy down the lines to the risers
    const s=c.slide,S=this.sl||=[[0,0,0],[0,0,0],[0,0,0],[0,0,0]];for(let i=0;i<4;i++){const l=this.link[i],a=S[i];this.group(i,o,R,a);const e=mix(.12,.89,s*s*(3-2*s));for(let j=0;j<3;j++)a[j]=mix(a[j],l[j],e);if(t<T.fill+.5&&!this.cl){const k=sst(T.fill+.5,T.fill,t);for(let j=0;j<3;j++)a[j]=mix(a[j],o[j]+c.up[j]*2.75*sst(T.pin,T.lines,t)+R[j]*(i&1?.10:-.10)-c.fwd[j]*(i<2?-.08:.08),k)}put(8+i,a)}
    const d=nrm(sub(q.p,at));put(12,q.p,q.size);K[52]=mix(d[0],0,q.flat);K[53]=mix(d[1],1,q.flat);K[54]=mix(d[2],0,q.flat);K[55]=q.flat;K[56]=s;K[57]=this.cl?this.slack*sst(0,.5,this.after)+.02:t<T.lines?.5:0;K[58]=this.t;K[59]=this.cl||r.near.under<6?1:0;put(15,at)}
  // a point of the cloth in the world
  pt(i,j,o,R,q=[0,0,0]){const k=i*NV+j,c=this.c;if(this.cl){const X=this.cl.X;q[0]=X[k*3];q[1]=X[k*3+1];q[2]=X[k*3+2]}else{const G=c.G,x=G[k*4],y=G[k*4+1],z=G[k*4+2];for(let n=0;n<3;n++)q[n]=o[n]+R[n]*x+c.up[n]*y-c.fwd[n]*z}return q}
  top(o,R){return this.pt(14,4,o,R)}
  group(i,o,R,q){const a=i&1?16:0,g=i<2?1:7;q[0]=q[1]=q[2]=0;const p=this.p_||=[0,0,0];for(const n of[0,4,8,12])for(const k of[0,3]){this.pt(a+n,g+k,o,R,p);for(let j=0;j<3;j++)q[j]+=p[j]/8}return q}
  // everything for a picture: points and places as seen from the camera at e
  view(e,p=this.r.me.p){const c=this.c,f=this.r.me.p,t=c.t,small=t<T.pin&&!this.cl;if(small&&(c.self||t<T.reach*.8))return null;const A=this.A,old=this.seen?this.A0:A;this.A=this.A0;this.A0=A;this.seen=true;if(!this.cl)c.shape(this.t);const R=nrm(cross(c.fwd,c.up)),o=add(sub(this.sh?mix3(this.sh[0],this.sh[1],.5):f,f),sub(p,e)),G=c.G,u=c.up,w=c.fwd;if(this.cl){const X=this.cl.X,F=this.cl.f;for(let k=0;k<N;k++){A[k*4]=X[k*3]-e[0];A[k*4+1]=X[k*3+1]-e[1];A[k*4+2]=X[k*3+2]-e[2];A[k*4+3]=F[k/NV|0]*F[k/NV|0]}}
    else for(let k=0;k<N;k++){const x=G[k*4],y=G[k*4+1],z=G[k*4+2];A[k*4]=o[0]+R[0]*x+u[0]*y-w[0]*z;A[k*4+1]=o[1]+R[1]*x+u[1]*y-w[1]*z;A[k*4+2]=o[2]+R[2]*x+u[2]*y-w[2]*z;A[k*4+3]=G[k*4+3]}
    const K=this.K,d=sub(p,e);for(let i=0;i<KEYS;i++){const k=i*4,b=N*4+k,free=i===13||i===14;for(let j=0;j<3;j++)A[b+j]=K[k+j]+(free?0:d[j]);A[b+3]=K[k+3]}return{a:A,old,small,laid:this.cl?.laid()||null,mid:this.cl?sub(this.cl.mid(),e):add(o,mul(u,3.6))}}
}
