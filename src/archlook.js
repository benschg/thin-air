// How the natural arches are drawn. The shapes and the light in every corner come from build/arch.mjs, the rock is the rock of
// the walls around, with what weather does to it: streaks of varnish down the old faces, bright stone where a piece came off
// not long ago, sand on the ledges.
import { LAND } from './wgsl.js';
import { CORNER, PUT } from './arch.js';
export const CORNERS = [
  {
    arrayStride: CORNER,
    attributes: [
      { shaderLocation: 0, offset: 0, format: 'unorm16x4' },
      { shaderLocation: 1, offset: 8, format: 'snorm8x4' },
      { shaderLocation: 2, offset: 12, format: 'unorm8x4' },
    ],
  },
  {
    arrayStride: PUT,
    stepMode: 'instance',
    attributes: [0, 16, 32].map((offset, i) => ({ shaderLocation: 3 + i, offset, format: 'float32x4' })),
  },
];
export const ARCH =
  LAND +
  /* wgsl */ `
struct AI{@location(0) p:vec4f,@location(1) n:vec4f,@location(2) l:vec4f,@location(3) a:vec4f,@location(4) lo:vec4f,
  @location(5) sz:vec4f};
struct AV{@builtin(position) p:vec4f,@location(0) rel:vec3f,@location(1) cp:vec4f,@location(2) pp:vec4f,@location(3) n:vec3f,
  @location(4) l:vec4f,@location(5) up:f32};
fn setA(i:AI)->vec3f {
  let q=i.lo.xyz+i.p.xyz*i.sz.xyz; let c=cos(i.a.w); let s=sin(i.a.w);
  return vec3f(q.x*c-q.z*s,q.y,q.x*s+q.z*c)+(i.a.xyz-F.cam.xyz);
}
@vertex fn vsA(i:AI)->AV {
  let c=cos(i.a.w); let s=sin(i.a.w); var o:AV; o.rel=setA(i); o.p=F.vp*vec4f(o.rel,1.); o.cp=F.vpN*vec4f(o.rel,1.);
  o.pp=F.vpP*vec4f(o.rel+F.dcam.xyz,1.); o.n=vec3f(i.n.x*c-i.n.z*s,i.n.y,i.n.x*s+i.n.z*c); o.l=i.l; o.up=i.p.w*8.-1.; return o;
}
override LA:u32=0;
@vertex fn vsAS(i:AI)->@builtin(position) vec4f {
  let p=vec4f(setA(i),1.); if(LA==0u){return F.la*p;} return F.lb*p;
}
// from three sides
fn tri(l:i32,p:vec3f,n:vec3f,dx:vec3f,dy:vec3f,s:f32)->Tri {
  let k=smoothstep(.62,.80,abs(n.y)); var o=Tri(vec3f(0.),vec3f(0.)); if(k<1.){o=wall(l,p,n,dx,dy,s);o.c*=1.-k;o.n*=1.-k;}
  if(k>0.){let t=hx(l,p.xz/s,dx.xz/s,dy.xz/s,1.,1.25);o.c+=k*t.c;o.n+=k*vec3f(t.n.x,0.,-t.n.y);} return o;
}
@fragment fn fsA(i:AV)->Out {
  let p=i.rel+F.cam.xyz; let d=length(i.rel); let v=-i.rel/d; let dx=dpdx(i.rel); let dy=dpdy(i.rel);
  // where it grows out of the ground, dot by dot
  if(i.up<.7*ign(i.p.xy)-.05){discard;}
  let foot=max(length(dx),length(dy)); let fine=mix(foot,min(length(dx),length(dy)),.55); var n=normalize(i.n); let n0=n;
  let kind=i32(F.misc.y); let zz=hn(p.xz/310.,0.); let z2=hn(p.xz/47.,clamp(log2(foot*5.),0.,8.));
  let z3=textureSampleLevel(tZ,sW,p.xz/2300.,0.); let mac=zz.r*.5+z2.g*.2+z3.b*.3; let det=1.-smoothstep(25.,140.,d);
  let cls=1.-smoothstep(16.,72.,d); let fresh=i.l.w; var ao=i.l.x; let far=smoothstep(60.,420.,d);
  let foot_=1.-smoothstep(.5,6.5,i.up);
  let steep=1.-smoothstep(.62,.86,n0.y+(z2.r-.5)*.22); var alb:vec3f; var pn=vec3f(0.); var rough=.9; var thin=0.;
  // along the face, for whatever runs down it
  let run=dot(p.xz,select(vec2f(1.16,-.15),vec2f(1.,.6),kind==1));
  if(cls>0.){let g=micro(p,.5);n=normalize(n-(g.yzw-dot(g.yzw,n)*n)*cls*.8);ao*=1.+clamp(g.x*2.6,-.35,.12)*cls;}
  if(kind==1) {
    let r1=tri(0,p,n0,dx,dy,17.); let r2=tri(0,p,n0,dx,dy,61.); var c=r1.c*(.45+.55*lum(r2.c)/.35);
    pn=r1.n*mix(1.,.5,far)+r2.n*.7; if(det>0.){let r3=tri(4,p,n0,dx,dy,3.1);c*=mix(1.,lum(r3.c)/.21,.6*det);pn+=r3.n*.85*det;}
    let y=p.y+(textureSampleLevel(tZ,sW,p.xz/310.,0.).r-.5)*16.+(z3.g-.5)*60.;
    let bnd=textureSampleLevel(tZ,sW,vec2f(.13,y/170.),0.); let bn2=textureSampleLevel(tZ,sW,vec2f(.71,y/41.),0.);
    var bc=mix(vec3f(.60,.235,.105),vec3f(.80,.53,.33),smoothstep(.45,.72,bnd.r));
    bc=mix(bc,vec3f(.33,.125,.075),smoothstep(.56,.78,bn2.g)*.75);
    // each bed was once a dune: fine layers that lean, another way in every bed
    let B=bed(y/4.3,31); let h=h3(vec3i(B.i,5,31)); let lean=(run*(h-.5)*1.1+y+(z2.b-.5)*2.);
    let lam=textureSampleLevel(tZ,sW,vec2f(h*7.+run/190.,lean/5.2),clamp(log2(foot*49.),0.,8.)).ba-.5;
    c=mix(c,bc*(.35+1.7*lum(c)),.72); c*=1.+(lam.x*.55+lam.y*.35)*(1.-smoothstep(.12,.7,foot))*steep;
    // bright where it broke off, dark where it has stood for ages and water runs down
    c=mix(c,mix(vec3f(lum(c)),c,1.12)*vec3f(1.38,1.22,1.12),fresh*.75);
    let ru=run+(z2.a-.5)*5.+(r2.c.r-.3)*2.;
    let s1=hn(vec2f(ru/9.7,p.y/130.),clamp(log2(foot*27.),0.,8.)); let s2=hn(vec2f(ru/2.6+.4,p.y/47.),clamp(log2(foot*99.),0.,8.));
    let wet=hn(vec2f(run/83.,p.y/61.+.3),0.);
    let var_=smoothstep(.50,.74,s1.r*.55+s2.g*.33+(wet.b-.5)*.95+.10)*(1.-.92*fresh)*smoothstep(.72,.30,n0.y)
      *smoothstep(-.75,-.2,n0.y)*(.55+.9*lum(r1.c)/.35*.5);
    c=mix(c,vec3f(.105,.052,.038)*(.50+1.9*lum(c)),sat(var_)*.74); rough=mix(rough,.6,var_*.5); alb=c;
    if(steep<1.) {
      let gr=flat_(1,p,dx,dy,17.,6.3,far,0.); let ms=flat_(2,p,dx,dy,23.,5.1,far,0.);
      var fc=mix(gr.c*vec3f(1.12,.72,.50),ms.c*vec3f(1.45,.95,.66),smoothstep(.40,.65,mac)); let fn_=mix(gr.n,ms.n,.5);
      // on the rock itself only what the wind leaves in the hollows
      let q=(1.-steep)*mix(.35+.65*smoothstep(.35,.6,z2.a+(r1.c.r-.4)*.5),1.,smoothstep(3.,.5,i.up)); alb=mix(alb,fc,q);
      pn=mix(pn,vec3f(fn_.x,0.,-fn_.y)*.85,q);
    }
  }
  else {
    let W=rockWall(p,n0,n0.xz,dx,dy,d,fine,vec3f(.17),0.,zz,z2); let under=smoothstep(.45,.75,-n0.y); var wn=(W.n-n0)*(1.-under);
    alb=W.c; if(under>0.){let r1=tri(0,p,n0,dx,dy,14.);let r2=tri(4,p,n0,dx,dy,2.7);alb=mix(alb,vec3f(lum(r1.c))*lum(r2.c)/.21*1.15,under);
      wn+=(r1.n+r2.n*det)*.8*under;} alb*=(.36+.34*mac)*F.tint.rgb*vec3f(.97,1.,1.05); alb=mix(alb,alb*1.35,fresh*.6);
    // gneiss: light and dark ribbons, folded
    let y=p.y+dot(p.xz,vec2f(.36,-.22))+(z2.g-.5)*7.+(hn(p.xz/19.,2.).r-.5)*2.;
    let rib=textureSampleLevel(tZ,sW,vec2f(run/230.,y/23.),clamp(log2(foot*11.),0.,8.));
    let fin=textureSampleLevel(tZ,sW,vec2f(run/60.,y/3.4),clamp(log2(foot*75.),0.,8.));
    alb*=mix(1.,.62+.8*smoothstep(.3,.7,rib.r)+.5*(fin.g-.5)*(1.-smoothstep(.05,.4,foot)),.8*steep+.2);
    let moss=smoothstep(.22,.66,n0.y+(z2.b-.5)*.7+(fin.r-.5)*.35+.26*foot_)*(1.-.7*fresh);
    let green=mix(vec3f(.046,.058,.022),vec3f(.098,.090,.044),smoothstep(.4,.65,z2.a))*(.5+1.1*hn(p.xz/3.1,clamp(log2(foot*80.),0.,8.)).r);
    alb=mix(alb,green*(.45+.55*clamp(lum(W.c)/.10,.3,2.)),moss*.80); thin=moss; n=normalize(n+wn*(1.-moss*.6)); ao*=mix(1.,W.ao,.8*(1.-moss)*(1.-under));
    // lichen: pale rings on old stone
    alb=mix(alb,vec3f(.26,.27,.22),.35*smoothstep(.60,.72,hn(p.xz/2.7+p.y/3.1,clamp(log2(foot*90.),0.,8.)).b)*(1.-fresh)*(1.-moss));
  }
  n=normalize(n+pn*.85); var nl=dot(n,F.sun.xyz); var sh=shLand(p+n0*.8+vec3f(0.,.9,0.))*i.l.y;
  if(sh>0.){sh*=shOwn(i.rel,n0*3.,i.p.xy);} sh*=smoothstep(-.10,.12,dot(n0,F.sun.xyz)+.04);
  // hollows are dark and moist, as in LAND. the closer to the ground, the more the rock is like the wall it grows out of
  let hl=nor(p.xz,1.).w*mix(.45,1.,foot_);
  alb*=mix(vec3f(1.),select(select(vec3f(.50,.58,.54),vec3f(.62,.53,.49),kind==1),vec3f(1.42,1.35,1.22),hl>0.),abs(hl));
  ao=pow(ao,mix(1.1,1.35,foot_))*(1.+.35*min(hl,0.)); n=normalize(vec3f(n.x*1.5,n.y,n.z*1.5)); nl=dot(n,F.sun.xyz);
  let Es=sunC(p.y); let gc=select(vec3f(.15,.15,.12),vec3f(.36,.20,.12),kind==1);
  var L=alb*(Es*sh*max(nl,0.)/PI+ambient(n)*vec3f(.80,.86,.96)*mix(ao,1.,.05));
  // light that comes back from the ground and the walls in the sun, and what is left of it after a second turn
  L+=alb*gc*(Es*i.l.z*.5/PI*(.75+.25*dot(n,n0))+ambient(vec3f(0.,1.,0.))*(1.-i.l.x)*.42);
  L+=alb*Es*F.tint.rgb*select(.052,.15,kind==1)*(1.-sh)*sat(.7-dot(n,F.sun.xyz))*ao*.8;
  L+=alb*Es*sh*thin*.09*pow(sat(dot(-v,F.sun.xyz)*.5+.5),3.)*vec3f(1.2,1.05,.4);
  if(sh>0.){L+=Es*sh*ggx(n,v,F.sun.xyz,rough,.035);} return Out(vec4f(L,1.),vel(i.cp,i.pp));
}
`;
