// One flight: the jump, the line, the ground coming up, and how it ends.
import {clamp,mix,sst,add,sub,mad,mul,dot,len,nrm,cross,damp,damp3,mix3,basis,mm,wrap,xfv} from './math.js';
import {Flyer,pilot} from './flight.js';import {pose,blend,FLAT} from './pose.js';import {vn3} from './noise.js';import {HOLE} from './things.js';import {Puffs} from './puffs.js';import {Doll,groundAt,houseAt} from './ragdoll.js';import {windOf,air} from './wind.js';import {chosen,watch,blank,demo} from './suits.js';
const AMBER=[.95,.42,.08],TEAL=[.10,.52,.58],PULL=46;   // PULL: at this height over the ground the reserve opens by itself
const n1=(t,k)=>vn3(t,k*7.3,k*3.1)*2-1;
export const DUST={ridge:[.86,.88,.92],rift:[.62,.34,.20],fjord:[.42,.42,.38],churfirsten:[.37,.35,.28],eiger:[.40,.39,.37],lauterbrunnen:[.35,.33,.27],matterhorn:[.46,.40,.34],everest:[.86,.89,.94],maunakea:[.44,.27,.18]};
// how a flyer lies in the air
class Body{
  constructor(J,h){this.J=J;this.f=[Math.sin(h),-.25,-Math.cos(h)];this.u=[0,1,0];this.p=FLAT;this.roll=0;this.flut=.4;this.fold=0}
  // the moment before: upright, leaning over the edge, the arms a little out, the wings slack
  leap(d){this.f=nrm(add(mul(d,.42),[0,.91,0]));this.u=nrm(cross(cross(this.f,mul(d,-1)),this.f));this.p={...FLAT,arch:-.06,sweep:.42,up:.10,elbow:.10,spread:-.13,knee:.16,look:[0,-.75]};this.air=.05}
  // fold: how far the arms lie at the body, 0..1
  hold(f,dt,o={}){this.fold=f.fold||0;const v=nrm(f.v),q=f.q,b=f.bank,aoa=q<0?mix(.10,.46,-q):mix(.10,-.05,q),r0=nrm(cross(v,[0,1,0])),up0=cross(r0,v),bank=b*.98+this.roll,U=nrm(add(mul(up0,Math.cos(bank)),mul(r0,Math.sin(bank)))),Rt=cross(v,U),F=nrm(add(mul(v,Math.cos(aoa)),mul(U,Math.sin(aoa))));const go=o.arms?1:mix(.32,1,sst(.05,.5,f.open));this.f=nrm(damp3(this.f,F,10*go,dt));this.u=nrm(damp3(this.u,U,this.roll?40:12*go,dt));
    const d=clamp(q,0,1),fl=clamp(-q,0,1),sh=1-f.open,w={sr:0,sl:0,sweep:mix(mix(.02,-.10,fl),.62,d*d)+sh*.55,up:mix(.03,.13,fl)-d*.05,arch:mix(.07,.24,fl)-d*.10,spread:mix(.0,.10,fl)-.15*d-sh*.16,knee:.06+.10*d+fl*.10+sh*.3,look:[clamp(b*.55,-.6,.6),.22+fl*.05-d*.10],twist:-clamp(b,-1,1)*.13+n1((o.t||0)*1.1,3)*.02,pitch:-fl*.20,elbow:.06+.10*d,limp:0,t:o.t};
    // in the headset the arms lie as the player holds them
    if(o.arms){w.sweep=0;w.sr=1.25*(1-o.arms[0])-.20;w.sl=1.25*(1-o.arms[1])-.20;w.twist*=.4}
    this.p=blend(this.p,w,1-Math.exp(-(o.arms?16:7*go)*dt));this.flut=damp(this.flut,.35+f.speed/70+Math.max(0,f.g-1.4)*.35+(o.buffet||0),6,dt);this.air=f.open}
  model(p){const Z=mul(this.f,-1),X=nrm(cross(this.u,Z)),Y=cross(Z,X);return basis(X,Y,Z,p)}
  bones(p){const M=this.model(p);return pose(this.J,this.p).map(b=>mm(M,b))}
}
export class Run{
  constructor(land,J){this.land=land;this.J=J;this.puffs=new Puffs;if(land.wind)windOf(land);this.refs=[];if(land.ref)this.refs[land.wind?1:0]={O:land.ref,par:land.par};this.reset()}
  // the rival's flight, flown once beforehand by the same rules
  fly(L,W){const a=L.path.at(0),w4=[0,0,0,0],f=new Flyer([a[0],a[1],a[2]],Math.atan2(L.path.dir(8)[0],-L.path.dir(8)[2])),O=[];let s=0,t=0;while(s<L.path.len-30&&t<200){if(Math.round(t*120)%4===0)O.push({p:[...f.p],v:[...f.v],bank:f.bank,q:f.q,open:f.open,g:f.g,s,t});s=L.path.near(f.p,s).s;if(W){const e=sst(.5,3,t);W.at(f.p,t,true,w4);f.wind=[w4[0]*e,w4[1]*e,w4[2]*e]}const w=Math.sin(t*.35)*2.2,[b,q]=pilot(f,L.path,s,.8,w);f.step(1/120,b,q);t+=1/120}this.par=O.find(o=>o.s>=L.finish)?.t||t;return O}
  reset(){this.calm=!(this.land.wind&&air.level);{const k=this.calm?0:1,r=this.refs[k]??={O:this.fly(this.land,k?this.land.wind:null),par:this.par};this.ref=r.O;this.par=r.par}this.wind=this.lift_=null;this.gust=this.gustT=0;const L=this.land,a=L.path.at(0),d=L.path.dir(8),h=Math.atan2(d[0],-d[2]);Object.assign(this,{me:new Flyer(a,h),s:0,side:0,t:0,clock:0,phase:'fly',pts:0,heat:0,x:1,skim:null,pops:[],near:{d:3,n:[0,1,0],k:'ground',under:3},tau:1.5,mateDone:null,done:null,crash:null,canopy:0,shake:0,rush:0,slow:1,veil:.0,closest:99,skimmed:0,best:0,smokeAt:0,mateSmoke:0,passed:false,hits:0,treeT:0,scrapeT:0,doll:null,rolling:0,archN:0,end:0,pullAt:null,hang:0,landed:false,byHand:false,seen:blank(),demo:demo(),camK:this.camK||0});this.wear(chosen(),true);
    this.fold=0;this.body=new Body(this.J,h);this.mateBody=new Body(this.J,h);this.puffs.P=[];const f=[Math.sin(h),0,-Math.cos(h)];for(const b of[this.body,this.mateBody])b.leap(f);this.cam={c:add(mad(a,f,-5.2),[0,1.9,0]),F:f,R:[1,0,0],U:[0,1,0],fov:74,d:f,roll:0,v:[0,0,0]};this.old=[null,null];this.mateState(0)}
  // what he wears: seen at once, flown with from the next jump on
  wear(s,now){this.dress=s;if(now){this.suit=s;this.me.suit=s.fly}}
  pop(b,s,w=1.6){this.pops.push({b,s,w})}
  add(n){const g=Math.round(n*this.x);this.pts+=g;return g}
  mateState(dt){const O=this.ref,i=clamp(this.tau*30,0,O.length-1.001),k=i|0,f=i-k,a=O[k],b=O[k+1],m=this.mate=this.mate||{};m.p=mix3(a.p,b.p,f);m.v=mix3(a.v,b.v,f);for(const q of['bank','q','open','g','s'])m[q]=mix(a[q],b[q],f);m.speed=len(m.v);m.gone=i>=O.length-2}
  step(dt,inp){dt*=this.slow;this.t+=dt;const L=this.land,f=this.me;if(this.phase!=='fly')this.fold=this.body.fold=0;
    // the rival keeps an eye on you: he waits a little, and he does not let go easily
    if(this.phase!=='idle'){const gap=this.s-this.mate.s;this.tau+=dt*clamp(1+gap*.0010,.90,1.055)*(this.done!==null&&this.mateDone===null?1:1);const was=this.mate.p;this.mateState(dt);if(this.mateDone===null&&this.mate.s>=L.finish)this.mateDone=this.clock+(this.done!==null?this.t-this.doneT:0);
      this.mateBody.hold(this.mate,dt,{t:this.t+20});if(!this.mate.gone){this.mateSmoke+=len(sub(this.mate.p,was));while(this.mateSmoke>1.5){this.mateSmoke-=1.5;this.puffs.smoke(mad(this.mate.p,this.mate.v,-(.022+this.mateSmoke/60)),this.mate.v,TEAL,sst(.8,2.4,this.tau))}}}
    if(this.phase==='fly')this.flying(dt,inp);else if(this.phase==='crash')this.tumble(dt,inp);else if(this.phase==='canopy')this.hanging(dt,inp);
    this.puffs.step(dt);this.heat=Math.max(0,this.heat);this.shake=damp(this.shake,0,3.2,dt);this.veil=damp(this.veil,0,2.2,dt);watch(this);this.camera(dt)}
  flying(dt,inp){const f=this.me,L=this.land;let bank=inp.x,q=inp.y>0?.24+.76*inp.y:.24+1.24*inp.y;if(this.auto){const[b,p]=pilot(f,L.path,this.s,this.auto.lift||0,this.auto.side||0);bank=b;q=p}
    if(inp.a&&!this.rolling&&this.done===null&&this.t>2.2){this.rolling=1e-4;this.rollDir=(Math.abs(inp.x)>.15?Math.sign(inp.x):Math.sign(f.bank)||1);this.rollNear=99}
    if(this.rolling){this.rolling+=dt/.92;this.rollNear=Math.min(this.rollNear,this.near.d);if(this.rolling>=1){this.rolling=0;this.body.roll=0;const g=this.add(this.rollNear<12?400:120);this.pop(this.rollNear<12?'Low roll':'Roll',`+${g}`,1.1)}else{const e=this.rolling;this.body.roll=this.rollDir*6.28318*(e*e*(3-2*e))}}
    f.boost=this.rolling?.62:1;f.wind=this.breeze(dt);f.step(dt,bank,clamp(q,-1,1),this.near,this.auto?0:clamp(inp.fold||0,0,1));this.fold=f.fold;if(this.done===null)this.clock+=dt;const n=L.path.near(f.p,this.s,Math.max(24,f.speed*dt*4+12));const s0=this.s;this.s=n.s;this.side=n.side;const g=this.near=L.near(f.p),v=f.speed;
    this.dtF=dt;this.spinF=this.body.f;this.spinU=this.body.u;this.body.hold(f,dt,{t:this.t,arms:this.arms,buffet:sst(8,1.5,g.d)*.35});this.rush=damp(this.rush,sst(38,72,v)*.7+sst(14,2,g.d)*.8,3,dt);
    if(this.t>3){this.closest=Math.min(this.closest,g.d);
      const T=L.tree(f.p);if(T.d<g.d&&T.d<14){g.d=Math.max(.5,T.d);g.k='tree'}
      if(T.t&&T.d<.12){const r=T.t.r;if(!L.bush&&r<.35*T.t.s+.2&&T.t.q<11*T.t.s)return this.hit([(f.p[0]-T.t.x)/r,.2,(f.p[2]-T.t.z)/r],'tree');if(this.t>this.treeT){this.treeT=this.t+.35;f.v=mul(f.v,.90);this.shake=1;this.heat*=.5;this.puffs.burst(f.p,f.v,9,[.10,.13,.05],.6);this.sound?.('brush')}}
      if(g.under<20&&houseAt(L,f.p,3).d<.3)return this.hit([0,1,0],'house');
      // near the ground is where the points are
      if(this.done===null){const k=clamp(1-g.d/22,0,1);if(k>0&&v>24){this.heat=Math.min(7.99,this.heat+dt*k*.62);this.pts+=dt*v*k*k*3*this.x;const m=this.skim||(this.skim={l:0,min:99,p:this.pts,k:g.k,tree:0,off:0});m.l+=v*dt;m.min=Math.min(m.min,g.d);m.off=0;if(g.k==='tree')m.tree+=v*dt;this.skimmed+=v*dt}else{this.heat=Math.max(0,this.heat-dt*.42);const m=this.skim;if(m){m.off+=dt;if(m.off>.55){if(m.l>130)this.pop(m.tree>m.l*.45?'Treetops':m.min<2.5?'Skin of your teeth':m.l>600?'Long skim':'Skimmed',`${Math.round(m.l/10)*10} m, closest ${m.min.toFixed(1)} m, +${Math.round(this.pts-m.p).toLocaleString('en')}`);this.skim=null}}}
        this.x=1+Math.floor(this.heat)}
      for(const[i,a]of L.arches.entries())if(s0<a.s&&this.s>=a.s&&this.done===null){const d=sub(f.p,a.p),x=d[0]*Math.cos(a.yaw)+d[2]*Math.sin(a.yaw);if(Math.abs(x)<HOLE[0]+4&&d[1]<HOLE[1]+4){this.archN++;const p=this.add(1000);this.pop(i?'And the second':'Through the arch',`+${p.toLocaleString('en')}`)}else this.pop('Over the top','the arch was worth 1,000')}
      const dm=len(sub(this.mate.p,f.p));if(!this.passed&&this.s>this.mate.s+4&&this.t>6&&this.done===null){this.passed=true;const p=this.add(dm<16?800:300);this.pop(`Past ${L.c.rival}`,dm<16?`close enough to touch, +${p.toLocaleString('en')}`:`+${p.toLocaleString('en')}`)}else if(this.passed&&this.s<this.mate.s-14){this.passed=false}
      if(g.d<.45&&g.k!=='tree'){const c=-dot(f.v,g.n);if(c>9.5||g.k==='water'&&c>5||g.d<-1.9)return this.hit(g.n,g.k);f.p=mad(f.p,g.n,.5-g.d);if(c>0)f.v=mad(f.v,g.n,c*1.35+.8);if(this.t>this.treeT){this.treeT=this.t+.3;f.v=mul(f.v,.93);this.shake=1.2;this.heat*=.35;this.hits++;this.puffs.burst(mad(f.p,g.n,-.4),f.v,14,g.k==='water'?[.8,.85,.9]:this.dust(),.8);this.sound?.('scrape')}}
      if(f.p[0]<120||f.p[2]<120||f.p[0]>6024||f.p[2]>6024)return this.hit([0,1,0],'far')}
    if(this.heat>=3||this.done!==null){this.smokeAt+=v*dt;while(this.smokeAt>1.4){this.smokeAt-=1.4;const b=this.feet();this.puffs.smoke(mad(b,f.v,-this.smokeAt/Math.max(v,1)),f.v,AMBER,this.done!==null?1:sst(3,4.5,this.heat))}}
    if(this.done===null&&this.s>=L.finish){this.done=this.clock;this.doneT=this.t;this.under0=g.under;this.sound?.('line');if(this.skim&&this.skim.l>130)this.skim=null}
    if(this.done!==null){const agl=g.under;if(inp.a&&this.t>this.doneT+.25||agl<PULL||this.t>this.doneT+9){const low=Math.max(0,agl),auto=agl<PULL;this.pullAt=low;this.byHand=!auto;const p=auto?0:Math.round(sst(260,PULL,low)*2500/10)*10;this.pts+=p;this.phase='canopy';this.v0=[...f.v];this.sound?.('open');this.shake=1.6;this.pop(auto?'The reserve fired':`Pulled at ${Math.round(low)} m`,auto?'a little too long':p>1500?`ice in your veins, +${p.toLocaleString('en')}`:p?`+${p.toLocaleString('en')}`:'safe and sound',2)}}}
  // the air round the player: it cannot blow through the ground, and it is felt a moment later than it is met. gust: how suddenly it changes
  breeze(dt){const L=this.land,f=this.me,g=this.near;if(this.calm||!air.level){this.gust=0;return this.wind=null}const o=this.w4=L.wind.at(f.p,this.t,true,this.w4),e=sst(.5,3,this.t),w=[o[0]*e,o[1]*e,o[2]*e],was=this.lift_??w[1];
    if(g.d<160){const c=dot(w,g.n);if(c<0){const k=-c*sst(160,30,g.d);for(const i of[0,1,2])w[i]+=g.n[i]*k}}w[1]=Math.min(w[1],Math.max(o[1]*e,0));
    const n=damp3(this.wind||w,w,7,dt);this.lift_=damp(was,o[1]*e,1.6,dt);this.gust=Math.abs(o[1]*e-this.lift_);if(this.gust>1.25&&this.t>this.gustT){this.gustT=this.t+2.5;const k=clamp((this.gust-1)/3,0,1);this.shake=Math.max(this.shake,.25+.35*k);this.sound?.('gust',k)}return this.wind=n}
  // standing on the edge, before the jump
  bodyAt(dt,arms){const b=this.body;b.p=blend(b.p,{...FLAT,arch:0,sr:1.15*(1-arms[0]),sl:1.15*(1-arms[1]),sweep:0,up:0,spread:-.12,knee:.02},1-Math.exp(-14*dt));b.air=.25}
  dust(){const c=this.land.c.name;return c==='ridge'&&this.me.p[1]<2050?[.34,.31,.24]:c==='fjord'&&this.me.p[1]>1400?[.86,.88,.92]:DUST[c]}
  feet(){const M=this.body.model(this.me.p),v=xfv(M,[0,0,1.05]);return add(this.me.p,v)}
  // hit something: from here on he is limp (ragdoll.js), and when he lies still the game is over
  hit(n,k){const f=this.me,L=this.land,a=this.body.f,b=this.spinF||a,u=this.body.u,s=this.spinU||u,on=k==='ground'?groundAt(L,f.p[0],f.p[1],f.p[2],n[1]):k;this.phase='crash';this.crash={t:0,real:0,k,on,at:this.s,look:[...f.p],go:[...this.cam.v],dir:null,lift:0,dist:7.4,over:false};this.end=1e9;this.shake=k==='far'?0:2.4;this.veil=k==='far'?1:.25;this.rush=0;this.rolling=0;this.skim=null;this.heat=0;this.x=1;this.pops=[];
    if(k==='far')return;const w=mul(add(cross(b,sub(a,b)),cross(s,sub(u,s))),1/(this.dtF||1/120)),l=len(w);const d=this.doll=new Doll(L,this.J,this.body,f.p,f.v,mul(w,Math.min(1,9/Math.max(l,.01))));this.body.bones=p=>d.bones(p);this.body.roll=0;f.p=[...d.pos];
    if(k==='water')this.puffs.spray(f.p,f.v,1);else if(k==='tree')this.puffs.burst(f.p,mul(f.v,.5),20,this.dustOf(on),.9);else this.puffs.dust(f.p,mul(f.v,.8),1.4,on,this.dustOf(on));this.sound?.('crash');if(k==='water')this.sound?.('splash',1)}
  // the colour of what flies up from the ground
  dustOf(k){return k==='water'?[.8,.86,.9]:k==='tree'?[.10,.13,.05]:k==='snow'?[.86,.88,.92]:k==='grass'?[.30,.29,.17]:k==='house'?[.45,.40,.34]:this.dust()}
  // limp, down the slope, until he lies still. then, or when it takes too long, or when a key is pressed, the game is over
  tumble(dt,inp){const c=this.crash,f=this.me,L=this.land,d=this.doll,rt=dt/this.slow;c.t+=dt;c.real+=rt;this.slow=damp(this.slow,c.real<.55&&c.k!=='far'?.20:1,c.real<.55?14:3,rt);
    if(!d){f.p=mad(f.p,f.v,dt);if(c.t>.9&&!c.over)this.gameOver();return}
    d.step(dt,(what,p,v,k,q)=>{const P=this.puffs,col=this.dustOf(k);if(what==='hit'){if(k==='water')P.spray(p,v,q);else if(k!=='tree')P.dust(p,mul(v,.7),q,k,col);this.sound?.(k==='water'?'splash':'thud',clamp(q,.12,1));this.shake=Math.max(this.shake,q*1.3)}
      else if(what==='slide'){if(k==='water')P.spray(p,v,q*.25);else P.dust(p,mul(v,.35),q*.25,k,col);if(q>.25&&this.t>(this.scrapeT||0)){this.scrapeT=this.t+.34;this.sound?.('slide',q)}}
      else if(what==='leaves'){P.burst(p,mul(v,.4),6,col,.6);this.sound?.('brush')}
      else if(what==='splash'){P.spray(p,v,q);if(c.t>.05)this.sound?.('splash',q)}
      else if(what==='spray')P.spray(p,v,q*.3)});
    f.p=[...d.pos];f.v=[...d.vel];this.body.f=d.head;this.body.u=d.back;this.body.flut=damp(this.body.flut,.10+.9*sst(6,40,len(f.v)),5,dt);this.body.air=damp(this.body.air??1,.18,2.5,dt);this.near=L.near(f.p,6);this.s=L.path.near(f.p,this.s,40).s;
    if(!c.over&&(d.rest||c.t>9&&d.air<.4||c.t>16||d.wet>3.4||inp.a&&c.real>.4))this.gameOver()}
  gameOver(){this.crash.over=true;this.end=this.t;this.sound?.('over')}
  hanging(dt,inp){const f=this.me,L=this.land;this.canopy=Math.min(1,this.canopy+dt/2.4);this.hang+=dt;const o=sst(.12,.9,this.canopy),h=f.heading;this.turn=damp(this.turn||0,inp.x*.55,2,dt);const nh=h+this.turn*dt*o,fwd=[Math.sin(nh),0,-Math.cos(nh)],flare=inp.y<0&&this.near.under<14?-inp.y:0,W=this.landed?null:this.breeze(dt),low=sst(3,60,this.near.under),want=add(add(mul(fwd,mix(9.5,5,flare)),[0,mix(-5.2,-1.6,flare),0]),W?[W[0]*low*.7,clamp(W[1],-2,3.4)*low,W[2]*low*.7]:[0,0,0]);const under=this.near.under;
    if(!this.landed){f.v=damp3(f.v,want,mix(.5,2.6,o),dt);f.p=mad(f.p,f.v,dt);this.near=L.near(f.p,6);const wet=this.near.k==='water'||f.p[1]<L.c.water+2,down=wet?.15:1.15;if(under<down){this.landed=true;f.p[1]+=down-.05-under;f.v=mul(fwd,.6);this.puffs.burst(add(f.p,[0,-down,0]),[0,wet?7:0,0],wet?26:6,wet?[.8,.86,.9]:this.dust(),wet?1:.5);if(wet)this.sound?.('scrape')}}else f.v=[Math.sin(h)*.01,0,-Math.cos(h)*.01];
    // from lying to hanging: head up, arms at the toggles. then a slow swing under the wing
    const sw=Math.sin(this.hang*1.35)*.16*Math.exp(-this.hang*.22)+Math.sin(this.hang*4.2)*.35*Math.exp(-this.hang*1.6),R=cross(fwd,[0,1,0]),up=nrm(add(add([0,1,0],mul(R,this.turn*.6)),mul(fwd,sw)));this.cUp=nrm(damp3(this.cUp||nrm(mad([0,1,0],nrm(f.v),-.9)),up,mix(1.5,6,o),dt));this.cFwd=nrm(damp3(this.cFwd||fwd,nrm(mad(fwd,this.cUp,-dot(fwd,this.cUp))),5,dt));
    this.body.f=nrm(damp3(this.body.f,this.landed?[0,1,0]:nrm(add(this.cUp,mul(fwd,.10))),mix(1,5,o),dt));this.body.u=nrm(damp3(this.body.u,mul(fwd,-1),mix(1.5,5,o),dt));this.body.p=blend(this.body.p,{sweep:-.95,up:.10,arch:.02,spread:-.20,knee:.34,legs:-.28,look:[Math.sin(this.hang*.4)*.4,-.55],elbow:-.7,twist:0},1-Math.exp(-3*dt));this.body.flut=mix(1.3,.12,o);this.body.air=mix(1,.30,o)}
  camera(dt){const f=this.me,c=this.cam,L=this.land,v=f.speed,k=this.camK,p0=[...c.c],T=this.t;let R,U,F;const sh=this.shake*.05+sst(45,78,v)*.010+sst(9,1.5,this.near.d)*.016*(this.phase==='fly');const jit=[n1(T*17,1)*sh,n1(T*19,2)*sh,n1(T*15,3)*sh*.8];
    if(this.phase==='fly'){const vd=nrm(f.v);c.d=nrm(damp3(c.d,vd,mix(3.5,7.5,sst(0,2,T)),dt));const r=nrm(cross(c.d,[0,1,0])),u=cross(r,c.d);c.roll=damp(c.roll,f.bank*.46,5,dt);
      if(k===1){const M=this.body.model(f.p),e=add(f.p,xfv(M,[0,.26,-.98]));F=nrm(mix3(vd,this.body.f,.25));const U0=nrm(mad(this.body.u,F,-dot(this.body.u,F)));R=nrm(cross(F,U0));U=cross(R,F);c.c=e;c.fov=damp(c.fov,mix(92,104,sst(25,75,v)),4,dt)}
      else if(k===3){// from the front, looking back at him
        let e=mad(mad(mad(f.p,c.d,3.5+.5*sst(30,75,v)),u,.62),r,.85+f.bank*.5);const g=L.near(e,8);if(g.d<.9)e=mad(e,g.n,.9-g.d);c.c=T<.05?e:damp3(c.c,e,40,dt);F=nrm(sub(mad(mad(f.p,c.d,-.4),u,.12),c.c));const r1=nrm(cross(F,[0,1,0])),u1=cross(r1,F);U=nrm(add(mul(u1,Math.cos(c.roll)),mul(r1,-Math.sin(c.roll))));R=cross(F,U);c.fov=damp(c.fov,mix(58,66,sst(22,76,v)),3,dt)}
      else{const far=k===2?8.6:3.9,dist=far+.9*sst(30,75,v)-.5*clamp(f.q,-1,1),ht=(k===2?1.9:.98)+.55*clamp(f.q,0,1);let e=mad(mad(mad(f.p,c.d,-dist),u,ht),r,-f.bank*.55);const g=L.near(e,8);if(g.d<.9)e=mad(e,g.n,.9-g.d);c.c=T<.05?e:damp3(c.c,e,40,dt);const look=add(mad(f.p,vd,11),[0,mix(3.3,2.2,sst(.45,.8,-vd[1])),0]);F=nrm(sub(look,c.c));const r1=nrm(cross(F,[0,1,0])),u1=cross(r1,F);U=nrm(add(mul(u1,Math.cos(c.roll)),mul(r1,Math.sin(c.roll))));R=cross(F,U);c.fov=damp(c.fov,mix(74,98,sst(22,76,v))+this.rush*3,3,dt)}}
    else if(this.phase==='crash'){const w=this.crash,rt=dt/this.slow;
      // from outside, at walking height, and slower than he falls: behind him at first, and on a steep slope from the side and a little from the open
      w.go=damp3(w.go,f.v,w.real<.6?9:3.5,rt);w.look=damp3(mad(w.look,f.v,dt),f.p,5,rt);if(!w.dir){const a=[p0[0]-f.p[0],0,p0[2]-f.p[2]];w.dir=len(a)>.3?nrm(a):nrm([-c.F[0],0,-c.F[2]])}
      const m=L.n(f.p[0],f.p[2]);if(m[1]<.72){const o=nrm([m[0],0,m[2]]),s=dot(w.dir,[o[2],0,-o[0]])<0?-1:1;w.dir=nrm(damp3(w.dir,nrm([o[0]*.62+o[2]*s*.8,0,o[2]*.62-o[0]*s*.8]),1.1,rt))}w.dist=damp(w.dist,6.2+3.4*sst(5,40,len(f.v)),1.5,rt);
      // is the ground in the way, or a tree?
      let e=add(mad(w.look,w.dir,w.dist),[0,2.1,0]),up=0,near=1;const slow=len(f.v)<6&&w.t>.8;for(const q of[.3,.5,.75,1]){const x=mix(w.look[0],e[0],q),y=mix(w.look[1]+.3,e[1],q),z=mix(w.look[2],e[2],q);up=Math.max(up,(L.h(x,z)+.35+.9*q-y)/q);if(slow&&q>.4&&L.tree([x,y,z]).d<.5)near=Math.min(near,Math.max(.42,q-.3))}
      w.lift=damp(w.lift,clamp(up,0,14),up>w.lift?6:1,rt);
      // in the woods: over the treetops while he falls through them, and then, with a cut, down to where he lies
      const cut=slow&&near<.6&&!w.cut;if(cut)w.cut=true;w.near=cut?near:damp(w.near??1,near,3,rt);e=add(mad(w.look,w.dir,w.dist*w.near),[0,2.1*w.near+w.lift,0]);
      if(!slow&&!L.bush){const T=L.tree(e);if(T.t&&T.d<1.6)e[1]=Math.max(e[1],T.t.y+17*T.t.s+1.4)}let q=cut?e:damp3(mad(c.c,w.go,dt*.8),e,mix(1.2,2.6,sst(.3,1.6,w.real)),rt);const g=L.near(q,8);if(g.d<1)q=mad(q,g.n,1-g.d);const T=L.tree(q),H=houseAt(L,q,4);if(!slow&&T.d<.8&&!L.bush)q[1]+=rt*13;if(H.d<.8)q=mad(q,H.n,.8-H.d);q[1]=Math.max(q[1],L.c.water+.9,L.h(q[0],q[2])+.7);c.c=q;
      F=nrm(damp3(c.F,nrm(sub(add(w.look,[0,.2,0]),c.c)),cut?99/rt:mix(5,7,sst(0,.8,w.real)),rt));
      // whatever he does, he stays in the picture
      {const D=nrm(sub(f.p,c.c)),k=dot(F,D),m=mix(.55,.20,sst(0,.45,w.real));if(k<Math.cos(m)){const o=nrm(mad(F,D,-k));F=add(mul(D,Math.cos(m)),mul(o,Math.sin(m)))}}
      R=nrm(cross(F,nrm(damp3(c.U,[0,1,0],3.4,rt))));U=cross(R,F);c.fov=damp(c.fov,60,2,rt);c.d=F}
    else{// round the canopy, with the sun behind it
      const a=Math.atan2(L.sun[0],-L.sun[2])+Math.PI+.75+Math.sin(this.hang*.11)*.5,dist=mix(5.5,13.5,sst(.2,2.6,this.hang)),e=add(f.p,[Math.sin(a)*dist,mix(1.6,.6,sst(0,3,this.hang)),-Math.cos(a)*dist]);const g=L.near(e,8),q=g.d<1.5?mad(e,g.n,1.5-g.d):e;const go=sst(.25,1.6,this.hang);c.c=add(damp3(c.c,q,mix(1.2,4,go),dt),mul(f.v,dt*go*.9));F=nrm(damp3(c.F,nrm(sub(add(f.p,[0,mix(.3,2.1,sst(.4,2.4,this.hang)),0]),c.c)),mix(3,8,go),dt));R=nrm(cross(F,nrm(damp3(c.U,[0,1,0],2.4,dt/this.slow))));U=cross(R,F);c.fov=damp(c.fov,56,2,dt);c.d=F}
    F=nrm(add(F,add(mul(R,jit[0]),mul(U,jit[1]))));R=nrm(cross(F,U));U=cross(R,F);const cr=Math.cos(jit[2]),sr=Math.sin(jit[2]);c.R=add(mul(R,cr),mul(U,sr));c.U=add(mul(U,cr),mul(R,-sr));c.F=F;c.v=dt>0?mul(sub(c.c,p0),1/dt):[0,0,0]}
  // everything the renderer needs for this picture
  view(dt){const c=this.cam,rel=(b,p)=>b.bones(sub(p,c.c)),me=rel(this.body,this.me.p),mt=rel(this.mateBody,this.mate.p),pil=[{bones:me,old:this.old[0],flutter:this.body.flut,air:this.body.air??1,t:this.t,open:this.canopy,up:this.cUp,fwd:this.cFwd,look:this.dress.look,parts:this.dress.parts}];if(!this.mate.gone)pil.push({bones:mt,old:this.old[1],flutter:this.mateBody.flut,air:1,t:this.t+9});this.old=[me,mt];
    const d=sub(this.me.p,c.c),z=dot(d,c.F),h=Math.tan(c.fov*Math.PI/360),asp=innerWidth/innerHeight,foc=this.camK===1?[.5,.5]:[.5+dot(d,c.R)/z/h*.5,.5-dot(d,c.U)/z/h*asp*.5];
    this.puffs.pack(c,c.v,1/70,this.phase==='canopy'?.25:1);return{pilots:this.camK===1&&this.phase==='fly'?pil:pil,puffs:this.puffs.out,np:this.puffs.n,me:this.me.p,wet:this.puffs.wet,rush:this.rush,veil:clamp(this.veil,0,1),focus:foc,agl:this.near.under,blur:this.phase==='crash'?.22:1}}
}
