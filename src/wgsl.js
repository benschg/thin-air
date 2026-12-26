// All shaders. Positions are kept relative to the camera (rel = p - cam), so nothing trembles far from the origin.
import { SUIT_WGSL } from './suit.js';
import { NOISE_WGSL } from './noise.js';
import { UNDER } from './laid.js';
import { FINE, CELL, FAR, FCELL, FOFF, SIZE } from './courses.js';
// how fine the near map of a place is, and how much of its roughness is left to chance. gpu.js puts other numbers here where a
// place has a point every metre
export const nearMap = (N, cell, rough) => `const FINE=${N}.;const CELL=${cell}.;const ROUGH=${rough};`,
  NEAR_MAP = nearMap(FINE, CELL, '1.');
// the photo of the inner square: layer 1 of the shared ones, or a picture of its own
export const ABOVE = 'tP,sW,(p/1.5+1.)/4096.,1,',
  ABOVE_OWN = 'tQ,sW,(p/1.5+1.)/4096.,';
// what lies outside the inner square: one map of 41 km. where a strong computer fetches more (src/outside.js), a finer one takes
// its place, and a ring of 16 km comes between it and the inner square.
// outer(): what the survey saw out there. how much of the ground is wood, how much of that leaf trees, water, ice. nothing as
// long as there is no survey
// F.ring: how far the single trees reach. then, for the first seconds, so that nothing jumps: the smallest thing, m, that may
// show in the photo; how large trees and houses are by now; how much of all this is there.
// meanwhile the old heights (tHo) and slopes (tNo) are still at hand, and the ground passes from the one shape to the other
export const OUTER = /* wgsl */ `
const FAR=${FAR}.; const FCELL=${FCELL}.; const FOFF=${FOFF}.;
fn landF(p:vec2f,sp:f32)->vec2f {
  let l=clamp(round(log2(sp/FCELL)),0.,6.); let v=spl(tHf,((p-FOFF)/FCELL+.5)/exp2(l)-.5,l); return hs(v);
}
fn layF(p:vec2f)->vec2f{let v=textureSampleLevel(tHf,sL,((p-FOFF)/FCELL+.5)/FAR,0.);return hs(v);}
fn norF(p:vec2f,l:f32)->vec4f{return textureSampleLevel(tNf,sL,((p-FOFF)/FCELL+.5)/FAR,max(0.,l-log2(FCELL/CELL)));}
fn photoF(p:vec2f,dx:vec2f,dy:vec2f)->vec3f{return textureSampleGrad(tP,sW,((p-FOFF)/FCELL+.5)/FAR,0,dx/40960.,dy/40960.).rgb;}
fn outer(p:vec2f)->vec4f{return vec4f(0.);}
`,
  ringMaps = r => /* wgsl */ `
const FOFF=${FOFF}.; const RNUM=${r.n}.; const RCELL=${r.cell}.; const ROFF=${r.off}.; const RSIZE=${r.n * r.cell}.;
@group(0) @binding(20) var tHr:texture_2d<f32>; @group(0) @binding(21) var tNr:texture_2d<f32>;
@group(0) @binding(22) var tF:texture_2d_array<f32>; @group(0) @binding(23) var tHo:texture_2d<f32>;
@group(0) @binding(24) var tNo:texture_2d<f32>;
fn late()->bool{return F.ring.w>0.&&F.ring.w<1.;}
fn farC()->f32{return 40960./f32(textureDimensions(tHf).x);}
fn rimR(p:vec2f)->f32 {
  if(F.ring.w<=0.){return 0.;} let e=min(min(p.x,p.y)-ROFF,ROFF+RSIZE-max(p.x,p.y)); return smoothstep(60.,700.,e);
}
fn tier(t:texture_2d<f32>,q:vec2f,sp:f32,c:f32)->vec2f {
  let l=clamp(round(log2(sp/c)),0.,f32(textureNumLevels(t))-2.); let v=spl(t,q/exp2(l)-.5,l); return hs(v);
}
fn landF(p:vec2f,sp:f32)->vec2f {
  let w=rimR(p); var o=vec2f(0.); if(w>0.){o+=w*tier(tHr,(p-ROFF)/RCELL+.5,sp,RCELL);}
  if(w<1.){let c=farC();o+=(1.-w)*tier(tHf,(p-FOFF)/c+.5,sp,c);} if(late()){o=mix(tier(tHo,(p-FOFF)/20.+.5,sp,20.),o,F.ring.w);}
  return o;
}
fn layF(p:vec2f)->vec2f {
  let w=rimR(p); var o=vec2f(0.); if(w>0.){let v=textureSampleLevel(tHr,sL,((p-ROFF)/RCELL+.5)/RNUM,0.);o+=w*hs(v);}
  if(w<1.){let v=textureSampleLevel(tHf,sL,(p-FOFF+farC()*.5)/40960.,0.);o+=(1.-w)*hs(v);}
  if(late()){let v=textureSampleLevel(tHo,sL,(p-FOFF+10.)/40960.,0.);o=mix(hs(v),o,F.ring.w);} return o;
}
fn norF(p:vec2f,l:f32)->vec4f {
  let w=rimR(p); var o=vec4f(0.); if(w>0.){o+=w*textureSampleLevel(tNr,sL,((p-ROFF)/RCELL+.5)/RNUM,max(0.,l-log2(RCELL/CELL)));}
  if(w<1.){let c=farC();o+=(1.-w)*textureSampleLevel(tNf,sL,(p-FOFF+c*.5)/40960.,max(0.,l-log2(c/CELL)));}
  if(late()){o=mix(textureSampleLevel(tNo,sL,(p-FOFF+10.)/40960.,max(0.,l-log2(20./CELL))),o,F.ring.w);} return o;
}
fn photoF(p:vec2f,ax:vec2f,ay:vec2f)->vec3f {
  let w=rimR(p); let dx=ax*max(1.,F.ring.y/max(length(ax),1e-4)); let dy=ay*max(1.,F.ring.y/max(length(ay),1e-4));
  var o=vec3f(0.); if(w>0.){o+=w*textureSampleGrad(tP,sW,((p-ROFF)/RCELL+.5)/RNUM,1,dx/RSIZE,dy/RSIZE).rgb;}
  if(w<1.){o+=(1.-w)*textureSampleGrad(tP,sW,(p-FOFF+farC()*.5)/40960.,0,dx/40960.,dy/40960.).rgb;} return o;
}
fn outer(p:vec2f)->vec4f {
  if(F.ring.w<=0.){return vec4f(0.);} let w=rimR(p); var o=vec4f(0.);
  if(w>0.){o+=w*textureSampleLevel(tF,sL,(p-ROFF+RCELL*.5)/RSIZE,0,0.);}
  if(w<1.){o+=(1.-w)*textureSampleLevel(tF,sL,(p-FOFF+farC()*.5)/40960.,1,0.);} return o*F.ring.w;
}
`;
const FRAME = /* wgsl */ `
struct Frame {
  vp:mat4x4f,vpN:mat4x4f,vpP:mat4x4f,la:mat4x4f,lb:mat4x4f,lp:mat4x4f, cam:vec4f,dcam:vec4f,R:vec4f,U:vec4f,F:vec4f,sun:vec4f,
    res:vec4f,misc:vec4f,fog:vec4f,look:vec4f,tint:vec4f,shw:vec4f,post:vec4f,me:vec4f,net:vec4f,ring:vec4f,cl:vec4f,cu:vec4f
};
// cam.w time. dcam: how far the camera has moved, .w seconds since. R,U: half the picture wide and high at distance 1. misc:
// frame, kind of land, water level, snow line
// R.w: height at which the clouds begin. U.w: how much of the sky they cover. F.w: up to where grass grows on ledges. tint.w: how
// clearly the rock lies in beds. me.rgb: colour of the bare rock
// fog: density, height it thins out over, level it lies at, turbidity. look: streak length, rush, veil, exposure. shw: which two
// kinds of tree grow here, share of gold in autumn, .w always 1 (see ONE). me: .w metres from the player to the ground. net: the
// net of the land (see MESH in gpu.js): how far the finest squares reach, m, points along the side of a square. .zw the middle of
// the landing place, x z. ring: how far off trees are still drawn one by one. cl: the picture of the shade the clouds throw: its
// corner, x z, how wide it is, m, and how much of the light they take. cu.x: how wide a dot of the picture of all shade is, m
@group(0) @binding(0) var<uniform> F:Frame;
const PI=3.14159265;
// always 1, but the compiler cannot know that: a loop up to a multiple of it stays a loop. Written out in full, the ground took
// it thirteen seconds
fn ONE()->i32{return i32(F.shw.w);}
${NEAR_MAP}const SIZE=${SIZE}.;
fn lum(c:vec3f)->f32{return dot(c,vec3f(.2126,.7152,.0722));}
fn ign(p:vec2f)->f32{return fract(52.9829189*fract(dot(p+5.588238*f32(u32(F.misc.x)%64u),vec2f(.06711056,.00583715))));}
fn sat(x:f32)->f32{return clamp(x,0.,1.);}
`;
// ---------- air, after S. Hillaire: heights in kilometres
const AIR = /* wgsl */ `
const RG=6360.; const RT=6460.; const E0=vec3f(20.,19.2,18.2);
struct Med{ray:vec3f,mie:f32,ext:vec3f};
fn med(h:f32,turb:f32)->Med {
  let r=vec3f(.005802,.013558,.0331)*exp(-h/8.); let m=.003996*turb*exp(-h/1.2);
  let o=vec3f(.000650,.001881,.000085)*max(0.,1.-abs(h-25.)/15.); return Med(r,m,r+m*1.11+o);
}
fn toUV(r:f32,mu:f32)->vec2f {
  let H=sqrt(RT*RT-RG*RG); let rho=sqrt(max(0.,r*r-RG*RG)); let d=max(0.,-r*mu+sqrt(max(0.,r*r*(mu*mu-1.)+RT*RT)));
  return vec2f((d-(RT-r))/(rho+H-(RT-r)),rho/H);
}
fn hitG(r:f32,mu:f32)->f32{let q=r*r*(mu*mu-1.)+RG*RG;if(mu>=0.||q<0.){return -1.;}return -r*mu-sqrt(q);}
fn hitT(r:f32,mu:f32)->f32{return -r*mu+sqrt(max(0.,r*r*(mu*mu-1.)+RT*RT));}
fn phR(c:f32)->f32{return .0596831*(1.+c*c);}
fn hg(c:f32,g:f32)->f32{let q=1.+g*g-2.*g*c;return .0795775*(1.-g*g)/(q*sqrt(q));}
fn phM(c:f32)->f32{return mix(hg(c,.80),hg(c,.35),.45);}
`;
export const LUTS =
  FRAME +
  AIR +
  /* wgsl */ `
@group(0) @binding(1) var s:sampler; @group(0) @binding(2) var tT:texture_2d<f32>; @group(0) @binding(3) var tM:texture_2d<f32>;
@group(0) @binding(4) var tS:texture_2d<f32>;
@group(0) @binding(5) var oT:texture_storage_2d<rgba16float,write>;
@group(0) @binding(6) var<storage,read_write> amb:array<vec4f,8>;
@compute @workgroup_size(8,8) fn trans(@builtin(global_invocation_id) g:vec3u) {
  let uv=(vec2f(g.xy)+.5)/vec2f(256.,64.); let H=sqrt(RT*RT-RG*RG); let rho=H*uv.y; let r=sqrt(rho*rho+RG*RG);
  let d=(RT-r)+uv.x*(rho+H-(RT-r)); var mu=1.; if(d>0.){mu=clamp((H*H-rho*rho-d*d)/(2.*r*d),-1.,1.);}
  var o=vec3f(0.); let n=40.; for(var i=0.;i<n;i+=1.){let t=(i+.5)/n*d;o+=med(sqrt(r*r+t*t+2.*r*mu*t)-RG,F.fog.w).ext*d/n;}
  textureStore(oT,g.xy,vec4f(exp(-o),1.));
}
fn T(r:f32,mu:f32)->vec3f{return textureSampleLevel(tT,s,toUV(r,mu),0.).rgb;}
@compute @workgroup_size(8,8) fn multi(@builtin(global_invocation_id) g:vec3u) {
  let uv=(vec2f(g.xy)+.5)/32.; let mus=uv.x*2.-1.; let r=RG+uv.y*(RT-RG)*.999+.001; let S=vec3f(sqrt(1.-mus*mus),mus,0.);
  var L=vec3f(0.); var fm=vec3f(0.);
  for(var i=0;i<64;i++) {
    let a=f32(i)*2.3999632; let c=1.-2.*(f32(i)+.5)/64.; let q=sqrt(1.-c*c); let d=vec3f(q*cos(a),c,q*sin(a));
    let hg_=hitG(r,d.y); var tm=hitT(r,d.y); if(hg_>0.){tm=hg_;} var th=vec3f(1.); let n=20.; let co=dot(d,S);
    for(var k=0.;k<n;k+=1.) {
      let t=(k+.5)/n*tm; let P=vec3f(0.,r,0.)+d*t; let rr=length(P); let m=med(rr-RG,F.fog.w); let ms=dot(P,S)/rr;
      let st=exp(-m.ext*tm/n); let sc=m.ray+m.mie; var sh=1.; if(hitG(rr,ms)>0.){sh=0.;}
      let q0=(m.ray+m.mie)*T(rr,ms)*sh*.0795775; L+=th*(q0-q0*st)/max(m.ext,vec3f(1e-6));
      fm+=th*(sc-sc*st)/max(m.ext,vec3f(1e-6)); th*=st;
    }
    if(hg_>0.){let P=normalize(vec3f(0.,r,0.)+d*hg_);let ms=dot(P,S);if(ms>0.){L+=th*T(RG,ms)*ms*.25/PI;}}
  }
  textureStore(oT,g.xy,vec4f(L/64./(1.-fm/64.),1.));
}
fn M(r:f32,mu:f32)->vec3f{return textureSampleLevel(tM,s,clamp(vec2f(mu*.5+.5,(r-RG)/(RT-RG)),vec2f(.016),vec2f(.984)),0.).rgb;}
// the sky seen from here, wider near the horizon. x: angle from the sun, y: height
@compute @workgroup_size(8,8) fn view(@builtin(global_invocation_id) g:vec3u) {
  let uv=(vec2f(g.xy)+.5)/vec2f(256.,160.); let r=RG+max(.05,F.cam.y*.001); let az=uv.x*uv.x*PI; let hz=-acos(min(1.,RG/r));
  var el:f32; if(uv.y<.5){let q=1.-2.*uv.y;el=hz-q*q*(PI*.5+hz);} else{let q=2.*uv.y-1.;el=hz+q*q*(PI*.5-hz);}
  let d=vec3f(cos(el)*cos(az),sin(el),cos(el)*sin(az)); let S=vec3f(sqrt(1.-F.sun.y*F.sun.y),F.sun.y,0.); let hg_=hitG(r,d.y);
  var tm=hitT(r,d.y); if(hg_>0.){tm=hg_;} let co=dot(d,S); var L=vec3f(0.); var th=vec3f(1.); let n=40.; var t0=0.;
  for(var k=0.;k<n;k+=1.) {
    let q=(k+1.)/n; let t1=q*q*tm; let dt=t1-t0; let t=t0+dt*.4; t0=t1; let P=vec3f(0.,r,0.)+d*t; let rr=length(P);
    let m=med(rr-RG,F.fog.w); let ms=dot(P,S)/rr; let st=exp(-m.ext*dt); var sh=1.; if(hitG(rr,ms)>0.){sh=0.;}
    let q0=T(rr,ms)*sh*(m.ray*phR(co)+m.mie*phM(co))+M(rr,ms)*(m.ray+m.mie); L+=th*(q0-q0*st)/max(m.ext,vec3f(1e-6)); th*=st;
  }
  if(hg_>0.){let P=normalize(vec3f(0.,r,0.)+d*hg_);let ms=max(dot(P,S),0.);L+=th*T(RG,ms)*ms*.22/PI;}
  textureStore(oT,g.xy,vec4f(L*E0,1.));
}
fn skyUV(d:vec3f)->vec2f {
  let r=RG+max(.05,F.cam.y*.001); let hz=-acos(min(1.,RG/r)); let el=asin(clamp(d.y,-1.,1.)); let a=normalize(d.xz+vec2f(1e-6));
  let sa=normalize(F.sun.xz); let az=acos(clamp(dot(a,sa),-1.,1.)); var v:f32;
  if(el<hz){v=.5-.5*sqrt(clamp((hz-el)/(PI*.5+hz),0.,1.));} else{v=.5+.5*sqrt(clamp((el-hz)/(PI*.5-hz),0.,1.));}
  return vec2f(sqrt(az/PI),v);
}
// light from all round, for six directions, and the sun's own colour here
@compute @workgroup_size(1) fn around() {
  let h=RG+max(.05,F.cam.y*.001); let Es=E0*T(h,F.sun.y); let up=textureSampleLevel(tS,s,skyUV(vec3f(0.,1.,0.)),0.).rgb;
  let gr=(Es*F.sun.y*.75/PI+up)*F.tint.rgb;
  for(var k=0;k<6;k++) {
    var n=vec3f(0.); n[k/2]=select(1.,-1.,(k&1)==1); var L=vec3f(0.);
    for(var i=0;i<256;i++) {
      let a=f32(i)*2.3999632; let c=1.-2.*(f32(i)+.5)/256.; let q=sqrt(1.-c*c); let d=vec3f(q*cos(a),c,q*sin(a));
      let w=max(dot(n,d),0.);
      if(w>0.) {
        if(d.y>.0){L+=w*min(textureSampleLevel(tS,s,skyUV(d),0.).rgb,vec3f(9.));}
        else{L+=w*mix(gr,textureSampleLevel(tS,s,skyUV(vec3f(d.x,.02,d.z)),0.).rgb*.7,exp(d.y*7.));}
      }
    }
    amb[k]=vec4f(L*4./256.,1.);
  }
  amb[6]=vec4f(Es,1.); amb[7]=vec4f(up,1.);
}
`;
// ---------- height maps: pack the plain numbers so that they can be filtered, and make the smaller copies
// what a dot of a height map says: how high the ground lies there, and how high its shade reaches. in halves they are kept as a
// coarse and a fine part, but the card rounds what lies between two coarse ones, up to a metre: small steps along every line of
// equal height. a card that can blend whole numbers gets whole ones
const HS = 'fn hs(v:vec4f)->vec2f{return vec2f(v.x+v.y,v.z+v.w);}',
  HS32 = 'fn hs(v:vec4f)->vec2f{return v.xy;}',
  ENC = 'fn enc(h:f32,s:f32)->vec4f{let q=round(h/8.)*8.;let r=round(s/8.)*8.;return vec4f(q,h-q,r,s-r);}',
  ENC32 = 'fn enc(h:f32,s:f32)->vec4f{return vec4f(h,s,0.,0.);}',
  INTO = 'var oh:texture_storage_2d<rgba16float,write>;',
  INTO32 = 'var oh:texture_storage_2d<rg32float,write>;';
export const whole = c => c.replace(HS, HS32).replace(ENC, ENC32).replace(INTO, INTO32);
export const PREP =
  HS +
  /* wgsl */ `
@group(0) @binding(0) var a:texture_2d<f32>; @group(0) @binding(1) var b:texture_2d<f32>;
@group(0) @binding(2) var o:texture_storage_2d<rgba16float,write>;
@group(0) @binding(2) ${INTO}
${ENC}
@compute @workgroup_size(8,8) fn pack(@builtin(global_invocation_id) g:vec3u) {
  textureStore(oh,g.xy,enc(textureLoad(a,g.xy,0).x,textureLoad(b,g.xy,0).x));
}
@compute @workgroup_size(8,8) fn half(@builtin(global_invocation_id) g:vec3u) {
  var h=0.; var s=0.; for(var i=0u;i<4u;i++){let v=textureLoad(a,g.xy*2u+vec2u(i&1u,i>>1u),0);let t=hs(v);h+=t.x;s+=t.y;}
  textureStore(oh,g.xy,enc(h*.25,s*.25));
}
override STEP:f32=3.; override REACH:i32=9; @group(0) @binding(3) var<uniform> from_:vec4u;
fn H(p:vec2i)->f32{let v=textureLoad(a,clamp(p,vec2i(0),vec2i(textureDimensions(a))-1),0);return hs(v).x;}
// slope of the ground, how much of the sky it sees, and whether it stands out (1) or lies in a hollow (-1), measured over some 18
// and some 75 m
@compute @workgroup_size(8,8) fn slope(@builtin(global_invocation_id) g_:vec3u) {
  let g=g_.xy+from_.xy; let p=vec2i(g); let h=H(p);
  let gx=(H(p+vec2i(1,0))-H(p-vec2i(1,0)))*2.+H(p+vec2i(1,1))+H(p+vec2i(1,-1))-H(p+vec2i(-1,1))-H(p+vec2i(-1,-1));
  let gz=(H(p+vec2i(0,1))-H(p-vec2i(0,1)))*2.+H(p+vec2i(1,1))+H(p+vec2i(-1,1))-H(p+vec2i(1,-1))-H(p+vec2i(-1,-1));
  let n=normalize(vec3f(-gx/(8.*STEP),1.,-gz/(8.*STEP)));
  var o_=0.; var c=vec4f(0.);
  for(var i=0;i<12;i++) {
    let q=f32(i)*.5236+f32((p.x*7+p.y*13)&15)*.0327; let d=vec2f(cos(q),sin(q)); var m=0.; var r=1.5;
    
    for(var k=0;k<REACH;k++) {
      let t=(H(p+vec2i(round(d*r)))-h)/(r*STEP); m=max(m,t); let e=log(r*STEP/vec2f(18.,75.))/.45; let w=exp(-e*e);
      c+=vec4f(w*t,w); r*=1.62;
    }
    o_+=1.-m/sqrt(1.+m*m);
  }
  let q=-c.xy/max(c.zw,vec2f(3.)); textureStore(o,g,vec4f(n.x,n.z,o_/12.,clamp(q.x*2.2+q.y*2.2,-1.,1.)));
}
@compute @workgroup_size(8,8) fn half2(@builtin(global_invocation_id) g:vec3u) {
  var s=vec4f(0.); for(var i=0u;i<4u;i++){s+=textureLoad(a,g.xy*2u+vec2u(i&1u,i>>1u),0);} textureStore(o,g.xy,s*.25);
}
`;
// ---------- a block of lumps, for the clouds. it goes on without a seam in all three directions
export const LUMPS = /* wgsl */ `
@group(0) @binding(0) var o:texture_storage_3d<rgba8unorm,write>; const N=96.;
fn h3(q:vec3i,n:i32)->vec3f {
  let c=vec3u(((q%n)+n)%n)+vec3u(u32(n)*7u); var v=c*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y;
  v^=v>>vec3u(16u); v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return vec3f(v&vec3u(0xffffffu))/16777215.;
}
// how near the next midpoint is: 1 at it, 0 far from it
fn cell(p:vec3f,n:i32)->f32 {
  let q=p*f32(n); let i=vec3i(floor(q)); let f=q-floor(q); var d=1.;
  for(var z=-1;z<=1;z++) {
    for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){let r=vec3f(vec3i(x,y,z))+h3(i+vec3i(x,y,z),n)-f;d=min(d,dot(r,r));}}
  }
  return 1.-sqrt(d);
}
fn soft(p:vec3f,n:i32)->f32 {
  let q=p*f32(n); let i=vec3i(floor(q)); let f=q-floor(q); let u=f*f*f*(f*(f*6.-15.)+10.); var s=0.;
  for(var k=0;k<8;k++) {
    let c=vec3i(k&1,(k>>1)&1,k>>2); let g=h3(i+c,n)*2.-1.; let w=mix(1.-u,u,vec3f(c)); s+=w.x*w.y*w.z*dot(g,f-vec3f(c));
  }
  return s;
}
@compute @workgroup_size(4,4,4) fn lumps(@builtin(global_invocation_id) g:vec3u) {
  let p=(vec3f(g)+.5)/N; let c4=cell(p,4); let c8=cell(p,8); let c16=cell(p,16); let c32=cell(p,32);
  let v=soft(p,3)*.55+soft(p,6)*.28+soft(p,12)*.14; let s=clamp(v*1.25+.5,0.,1.); let w=c4*.62+c8*.26+c16*.12;
  textureStore(o,g,vec4f(clamp((s*.45+w*.75-.25)*1.25,0.,1.),clamp(c8*.60+c16*.28+c32*.12,0.,1.),clamp(c16*.62+c32*.38,0.,1.),s));
}
`;
// ---------- what everything drawn in the open shares
export const OFF = 'diagnostic(off,derivative_uniformity);\n';
export const SCENE =
  OFF +
  FRAME +
  AIR +
  NOISE_WGSL +
  HS +
  /* wgsl */ `
@group(0) @binding(1) var sL:sampler; @group(0) @binding(2) var sW:sampler; @group(0) @binding(3) var sC:sampler_comparison;
@group(0) @binding(4) var tH:texture_2d<f32>; @group(0) @binding(5) var tHf:texture_2d<f32>;
@group(0) @binding(6) var tN:texture_2d<f32>; @group(0) @binding(7) var tNf:texture_2d<f32>;
@group(0) @binding(8) var tC:texture_2d<f32>;
@group(0) @binding(9) var tT:texture_2d<f32>; @group(0) @binding(10) var tM:texture_2d<f32>;
@group(0) @binding(11) var tS:texture_2d<f32>; @group(0) @binding(12) var tD:texture_2d_array<f32>;
@group(0) @binding(13) var tDn:texture_2d_array<f32>;
@group(0) @binding(14) var<storage,read> amb:array<vec4f,8>; @group(0) @binding(15) var tZ:texture_2d<f32>;
@group(0) @binding(16) var tW:texture_2d_array<f32>; @group(0) @binding(17) var tSh:texture_depth_2d_array;
@group(0) @binding(18) var tP:texture_2d_array<f32>; @group(0) @binding(19) var tQ:texture_2d<f32>;
@group(0) @binding(25) var tTs:texture_2d<f32>; @group(0) @binding(26) var tCl:texture_2d<f32>;
struct Out{@location(0) c:vec4f,@location(1) v:vec2f};
fn vel(cp:vec4f,pp:vec4f)->vec2f{return (cp.xy/cp.w-pp.xy/pp.w)*vec2f(.5,-.5);}
fn T(h:f32,mu:f32)->vec3f{return textureSampleLevel(tT,sL,toUV(RG+max(h,.02),mu),0.).rgb;}
fn Ms(h:f32,mu:f32)->vec3f{return textureSampleLevel(tM,sL,clamp(vec2f(mu*.5+.5,h/(RT-RG)),vec2f(.016),vec2f(.984)),0.).rgb;}
fn skyUV(d:vec3f)->vec2f {
  let r=RG+max(.05,F.cam.y*.001); let hz=-acos(min(1.,RG/r)); let el=asin(clamp(d.y,-1.,1.)); let a=normalize(d.xz+vec2f(1e-6));
  let sa=normalize(F.sun.xz); let az=acos(clamp(dot(a,sa),-1.,1.)); var v:f32;
  if(el<hz){v=.5-.5*sqrt(clamp((hz-el)/(PI*.5+hz),0.,1.));} else{v=.5+.5*sqrt(clamp((el-hz)/(PI*.5-hz),0.,1.));}
  return vec2f(sqrt(az/PI),v);
}
fn skyL(d:vec3f)->vec3f{return textureSampleLevel(tS,sL,skyUV(d),0.).rgb;}
fn ambient(n:vec3f)->vec3f {
  let q=n*n; return amb[select(0,1,n.x<0.)].rgb*q.x+amb[select(2,3,n.y<0.)].rgb*q.y+amb[select(4,5,n.z<0.)].rgb*q.z;
}
// height and shade height of the land. near map inside, far map outside, one fading into the other at the rim
fn rim(p:vec2f)->f32{let e=min(min(p.x,p.y),SIZE-max(p.x,p.y));return smoothstep(40.,230.,e);}
fn spl(t:texture_2d<f32>,q:vec2f,l:f32)->vec4f {
  let N=vec2f(textureDimensions(t,i32(l))); let i=floor(q); let f=q-i; let a=1.-f; let w0=a*a*a/6.;
  let w1=(4.+3.*f*f*f-6.*f*f)/6.; let w3=f*f*f/6.; let w2=1.-w0-w1-w3; let g0=w0+w1; let g1=w2+w3; let h0=(i-1.+w1/g0+.5)/N;
  let h1=(i+1.+w3/g1+.5)/N;
  return g0.y*(g0.x*textureSampleLevel(t,sL,h0,l)+g1.x*textureSampleLevel(t,sL,vec2f(h1.x,h0.y),l))+g1.y
    *(g0.x*textureSampleLevel(t,sL,vec2f(h0.x,h1.y),l)+g1.x*textureSampleLevel(t,sL,h1,l));
}
${OUTER}fn land(p:vec2f,sp:f32)->vec2f {
  let w=rim(p); var o=vec2f(0.);
  if(w>0.){let l=clamp(round(log2(sp/CELL)),0.,f32(textureNumLevels(tH))-2.);let v=spl(tH,(p/CELL+.5)/exp2(l)-.5,l);o+=w*hs(v);}
  if(w<1.){o+=(1.-w)*landF(p,sp);} return o;
}
fn lay(p:vec2f)->vec2f {
  let w=rim(p); var o=vec2f(0.); if(w>0.){let v=textureSampleLevel(tH,sL,(p/CELL+.5)/FINE,0.);o+=w*hs(v);}
  if(w<1.){o+=(1.-w)*layF(p);} return o;
}
fn nor(p:vec2f,l:f32)->vec4f {
  let w=rim(p); var o=vec4f(0.); if(w>0.){o+=w*textureSampleLevel(tN,sL,(p/CELL+.5)/FINE,l);} if(w<1.){o+=(1.-w)*norF(p,l);}
  return o;
}
// is the sun there? first the mountains, then what stands close by
fn shHill(p:vec3f)->f32{let s=lay(p.xz).y;return smoothstep(-1.3,2.3,p.y-s);}
// how much of the light the clouds let through. their shade has been painted once (fsC in SKY), seen from the sun, and drifts
// with them
fn open(p:vec3f)->f32 {
  let q=p.xz+F.sun.xz*((F.R.w-p.y)/F.sun.y)+F.cam.w*vec2f(5.,2.);
  return 1.-F.cl.w*textureSampleLevel(tCl,sL,(q-F.cl.xy)/F.cl.z,0.).r;
}
fn shLand(p:vec3f)->f32{let s=shHill(p);if(s<=0.){return 0.;}return s*open(p);}
// the same for the ground itself, with a soft edge: first every point of the map near by is asked whether it lies in the sun,
// then the answers are blended. the other way round the edge would run in steps from point to point. foot: metres a dot of the
// picture covers
fn shSoft(p:vec3f,foot:f32)->f32 {
  let k=rim(p.xz)*(1.-smoothstep(CELL*.8,CELL*2.,foot)); var r=0.; if(k<1.){r=shHill(p);} if(k<=0.){return r*open(p);}
  let q=p.xz/CELL;
  let i=floor(q); let f=q-i; var s=0.;
  for(var j=0;j<16*ONE();j++) {
    let o=vec2i(j&3,j>>2u)-1; let e=abs(vec2f(o)-f); let u=max(2.-e,vec2f(0.));
    let w=select(u*u*u,4.-e*e*(6.-3.*e),e<vec2f(1.))/6.;
    let v=hs(textureLoad(tH,clamp(vec2i(i)+o,vec2i(0),vec2i(i32(FINE)-1)),0)); s+=w.x*w.y*smoothstep(-1.3,2.3,v.x+.9-v.y);
  }
  return mix(r,s,k)*open(p);
}
// what stands about throws its shade into three pictures: a sharp one of the next 50 m, one of the next 600, and one of
// everything, painted once. this looks into the first two, .y: how much they have to say here
fn shNear(rel:vec3f,n:vec3f,px:vec2f)->vec2f {
  if(dot(rel,rel)>4.4e5){return vec2f(1.,0.);} let r=rel+n*.03; let a=(F.la*vec4f(r,1.)).xyz; let e=max(abs(a.x),abs(a.y)); var s=1.; let j=ign(px)*6.2832;
  if(e<.80+.16*ign(px+17.)&&a.z<1.) {
    s=0.;
    for(var i=0;i<8;i++) {
      let q=j+f32(i)*2.4; let o=vec2f(cos(q),sin(q))*sqrt((f32(i)+.5)/8.)*1.9/2048.;
      s+=textureSampleCompareLevel(tSh,sC,a.xy*vec2f(.5,-.5)+.5+o,0,a.z-.00012);
    }
    return vec2f(s/8.,1.);
  }
  let b=(F.lb*vec4f(rel+n*.5,1.)).xyz; let f=max(abs(b.x),abs(b.y));
  if(f<.98&&b.z<1.) {
    s=0.;
    for(var i=0;i<6;i++) {
      let q=j+f32(i)*2.4; let o=vec2f(cos(q),sin(q))*sqrt((f32(i)+.5)/6.)*1.6/2048.;
      s+=textureSampleCompareLevel(tSh,sC,b.xy*vec2f(.5,-.5)+.5+o,1,b.z-.0012);
    }
    return vec2f(s/6.,1.-smoothstep(.62,.96,f));
  }
  return vec2f(1.,0.);
}
// the third one. foot: how wide a dot of the picture is there, m
fn shWide(p:vec2f,foot:f32)->f32 {
  let k=rim(p); if(k<=0.){return 1.;} return 1.-.94*k*textureSampleLevel(tTs,sL,p/SIZE,max(log2(foot/F.cu.x),0.)).r;
}
fn footAt(rel:vec3f)->f32{return length(rel)*2.*length(F.U.xyz)/F.res.y;}
fn shMap(rel:vec3f,n:vec3f,px:vec2f)->f32 {
  let a=shNear(rel,n,px); if(a.y>=1.){return a.x;} return mix(shWide(rel.xz+F.cam.xz,footAt(rel)),a.x,a.y);
}
// for what stands there itself: far off it must not lie in its own shade
fn shOwn(rel:vec3f,n:vec3f,px:vec2f)->f32{let a=shNear(rel,n,px);return mix(1.,a.x,a.y);}
// the photo of a real place, near one over far one (layer 0). the near one lies in the same stack, or by itself where it is
// finer. dx dy: how wide a dot of the picture is there
fn photoG(p:vec2f,dx:vec2f,dy:vec2f)->vec3f {
  let w=rim(p); var o=vec3f(0.); if(w>0.){o+=w*textureSampleGrad(${ABOVE}dx/6144.,dy/6144.).rgb;}
  if(w<1.){o+=(1.-w)*photoF(p,dx,dy);} return o;
}
fn photoL(p:vec2f,m:f32)->vec3f{return photoG(p,vec2f(m,0.),vec2f(0.,m));}
// small roughness of the ground, felt only close by: height and slope
fn micro(p:vec3f,ny:f32)->vec4f {
  let a=vnd(p/1.9); let b=vnd(p/.61+3.7); let k=mix(.30,.11,smoothstep(.55,.85,ny));
  return k*vec4f(a.x*.72+b.x*.28-.5,a.yzw*.72/1.9+b.yzw*.28/.61);
}
// ---------- pictures that never come back: six-sided cells, in each the picture lies elsewhere, turned and mirrored another way
struct Hex{v:vec2i,k:i32,w:vec3f};
fn hexes(uv:vec2f)->Hex {
  let q=vec2f(uv.x-.57735027*uv.y,1.15470054*uv.y); let i=floor(q); let f=q-i; let z=1.-f.x-f.y; let s=step(0.,-z); let t=2.*s-1.;
  return Hex(vec2i(i),i32(s),vec3f(-z*t,s-f.y*t,s-f.x*t));
}
fn hexId(H:Hex,i:i32)->vec2i{return H.v+vec2i(select(H.k,1-H.k,i==2),select(H.k,1-H.k,i==1));}
fn h4(v:vec2i,l:i32)->vec4f {
  var q=fract(vec4f(v.xyxy+vec4i(l*37,l*17,l*37,l*17))*vec4f(.1031,.1030,.0973,.1099)); q+=dot(q,q.wzxy+33.33);
  return fract((q.xxyz+q.yzzw)*q.zywx);
}
fn h2(v:vec2i)->vec2f{var q=fract(vec3f(v.xyx)*vec3f(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
// soft noise without an end
fn hn(p:vec2f,l:f32)->vec4f {
  let H=hexes(p*2.); var w=H.w*H.w*H.w; w/=w.x+w.y+w.z;
  return (w.x*textureSampleLevel(tZ,sW,p+h2(hexId(H,0)),l)+w.y*textureSampleLevel(tZ,sW,p+h2(hexId(H,1)),l)+w.z
    *textureSampleLevel(tZ,sW,p+h2(hexId(H,2)),l)-.5)/sqrt(dot(w,w))+.5;
}
// colour, lean and height of ground picture l. turn 1: any way round, 0: upright, only moved and mirrored. K: cells across one
// picture
struct Hx{c:vec3f,n:vec3f};
fn hx(l:i32,uv:vec2f,dx:vec2f,dy:vec2f,turn:f32,K:f32)->Hx {
  let H=hexes(uv*K); var w=pow(H.w,vec3f(5.)); w/=w.x+w.y+w.z; var o=Hx(vec3f(0.),vec3f(0.)); var W=0.;
  // some pictures lean as a whole. turned another way in every cell, that would show as a honeycomb in low light
  let lean=textureSampleLevel(tDn,sW,vec2f(.5),l,12.).rg;
  for(var k=0;k<3*ONE();k++) {
    let wk=select(select(w.z,w.y,k==1),w.x,k==0); if(wk<.02){continue;} let id=hexId(H,k); let h=h4(id,l+9);
    let a=(h.x-.5)*6.2831853*turn; let c=cos(a); let s=sin(a); let R=mat2x2f(c,s,-s,c); let m=vec2f(select(1.,-1.,h.y>.5),1.);
    let v=vec2f(id); let ce=vec2f(v.x+.5*v.y,.8660254*v.y)/K;
    let t=R*(m*(uv-ce))+h.zw*7.; let gx=R*(m*dx); let gy=R*(m*dy); let C=textureSampleGrad(tD,sW,t,l,gx,gy).rgb;
    let q=textureSampleGrad(tDn,sW,t,l,gx,gy); let e=vec2f(q.r-lean.r,lean.g-q.g)*2.; let g=m*(transpose(R)*e); let u=wk*(.15+q.b*q.b);
    o.c+=u*C*(.86+.28*fract(h.x*17.)); o.n+=u*vec3f(g.x,-g.y,q.b); W+=u;
  }
  o.c/=W; o.n/=W; return o;
}
// ---------- what kind of meadow stands here: short turf where nothing else does
struct Sward{dry:f32,lush:f32,hay:f32,herb:f32,heath:f32,bare:f32};
// p: where, n: slope, open: how much sky it sees, c: what the photo shows round it, e: raggedness of the borders
fn sward(p:vec3f,n:vec3f,open:f32,c:vec3f,e:vec2f)->Sward {
  let g=p.xz+e; let a=hn(g/97.,0.); let b=hn(g/37.+.4,0.); let sunny=dot(n.xz,normalize(F.sun.xz))*.45+n.z*.55;
  let hol=sat((.95-open)*2.6); let ye=c.r/max(c.g,.01)-.93; var o:Sward;
  o.dry=smoothstep(.10,.30,sunny*.75+(a.r-.5)*1.1+(b.g-.5)*.5+ye*1.3-hol*.5+.02);
  o.lush=smoothstep(.10,.30,hol*.8-sunny*.35+(a.g-.5)*1.1+(b.r-.5)*.5-ye*1.2)*(1.-o.dry);
  o.hay=smoothstep(.06,.16,(a.b-.5)*1.1+(b.b-.5)*.6)*smoothstep(.87,.94,n.y)*(1.-smoothstep(1250.,1750.,p.y))*(1.-o.lush*.7);
  o.herb=smoothstep(.02,.16,(b.a-.5)*1.1+(a.a-.5)*.6)*smoothstep(700.,1500.,p.y)*(1.-o.hay);
  o.heath=smoothstep(.06,.20,(a.a-.5)*1.1+(b.g-.5)*.7-sunny*.25)*smoothstep(1000.,1450.,p.y)*(1.-smoothstep(2050.,2400.,p.y))
    *smoothstep(.60,.76,n.y)*(1.-o.hay);
  o.bare=smoothstep(.17,.27,(b.r-.5)*1.1+(a.b-.5)*.4+(.86-n.y)*.5)*(1.-o.lush)*(1.-o.hay); return o;
}
// what each kind makes of the colour of the photo
fn tinted(c:vec3f,s:Sward)->vec3f {
  let l=lum(c); var o=c*vec3f(.86,1.,.94); o=mix(o,mix(vec3f(l),c,.7)*vec3f(1.26,1.04,.64)*1.10,s.dry*.72);
  o=mix(o,c*vec3f(.58,.84,.56),s.lush*.72); o=mix(o,l*vec3f(1.16,1.14,.58)*1.02,s.hay*.55);
  o=mix(o,mix(vec3f(l),c,.8)*vec3f(.80,.84,.72)*.80,s.heath*.55); return mix(o,vec3f(.115,.090,.060)*(.5+l*4.),s.bare*.55);
}
// how thick the grass stands, 0..1
fn grassy(p:vec3f,ny:f32)->f32 {
  let kind=i32(F.misc.y); let inn=rim(p.xz); if(inn<=0.){return 0.;} let cv=textureSampleLevel(tC,sL,(p.xz/CELL+.5)/FINE,0.);
  if(kind==3){return max(cv.r*(1.-.75*cv.b),cv.b*.28)*inn*(1.-cv.g)*smoothstep(.50,.72,ny);}
  let zz=textureSampleLevel(tZ,sW,p.xz/310.,0.); let z2=textureSampleLevel(tZ,sW,p.xz/47.,0.);
  let z3=textureSampleLevel(tZ,sW,p.xz/2300.,0.);
  if(kind==1){return .30*smoothstep(.52,.68,z2.b*.6+zz.r*.4)*smoothstep(.80,.93,ny);}
  let line=select(2230.,980.,kind==2)+(z3.r-.5)*380.+(zz.g-.5)*160.; let ln=F.misc.w+(z3.r-.5)*520.+(zz.r-.5)*240.;
  return smoothstep(line+130.,line-170.,p.y)*smoothstep(.70,.86,ny+(z2.g-.5)*.2+(cv.g-.5)*.25)
    *(1.-smoothstep(ln-330.,ln-60.,p.y));
}
// how much of the ground out there is wood, 0..1. the one place that decides it: read off the photo, where it is dark and green
fn woods(p:vec3f)->f32 {
  let o=outer(p.xz).x; if(F.ring.w>=1.){return o;} let c=photoL(p.xz,24.); let l=lum(c);
  return o+(1.-F.ring.w)*smoothstep(.115,.070,l)*smoothstep(-.02,.10,(c.g-max(c.r*.92,c.b))/(l+.01));
}
fn bladeC(p:vec3f)->vec3f {
  let kind=i32(F.misc.y);
  if(kind==3){let cv=textureSampleLevel(tC,sL,(p.xz/CELL+.5)/FINE,0.);return mix(photoL(p.xz,5.),vec3f(.070,.092,.030),cv.b*.85);}
  if(kind==1){return vec3f(.30,.245,.11);}
  var c=textureSampleLevel(tD,sW,vec2f(.5),2,9.).rgb;
  c=mix(c,c*vec3f(1.35,1.02,.55),smoothstep(.35,.7,textureSampleLevel(tZ,sW,p.xz/310.,0.).b));
  return mix(vec3f(lum(c)),c,.95)*select(vec3f(.92,.84,.60),vec3f(.66,.76,.56),kind==2);
}
fn sunC(y:f32)->vec3f{return E0*vec3f(1.07,1.01,.92)*T(y*.001,F.sun.y);}
fn ggx(n:vec3f,v:vec3f,l:vec3f,r:f32,f0:f32)->f32 {
  let h=normalize(v+l); let a=r*r; let nh=sat(dot(n,h)); let d=nh*nh*(a*a-1.)+1.; let nl=sat(dot(n,l)); let nv=abs(dot(n,v))+1e-4;
  let k=(r+1.)*(r+1.)/8.; let g=1./((nv*(1.-k)+k)*(nl*(1.-k)+k)*4.);
  return a*a/(PI*d*d)*g*(f0+(1.-f0)*pow(1.-sat(dot(h,v)),5.))*nl;
}
`;
// ---------- the land
const CLOTH = /* wgsl */ `
// the cloth laid out on the landing place: a cross, and round it two rings of panels, orange and white in turn, on snow orange
// and blue. f: how wide a dot of the picture is there, m. gives its colour and how much of the dot it covers
fn strip(x:f32,h:f32,f:f32)->f32{return sat(.5+(h-abs(x))/f)*min(1.,2.*h/f);}
fn cloth(p:vec2f,foot:f32)->vec4f {
  let q=p-F.net.zw; let r=length(q); if(r>30.){return vec4f(0.);} let f=max(foot,.04); let or=vec3f(.86,.15,.012);
  let wh=vec3f(.78,.77,.74); var o=vec4f(or,max(strip(q.x,1.,f)*strip(q.y,7.,f),strip(q.y,1.,f)*strip(q.x,7.,f)));
  if(r>10.) {
    let big=r>20.; let R=select(12.6,28.,big); let N=select(16.,34.,big); let u=atan2(q.y,q.x)/6.2831853*N+N; let l=6.2831853*R/N;
    o=vec4f(select(wh,or,(i32(floor(u))&1)==0),strip(r-R,select(.62,.75,big),f)*strip((fract(u)-.5)*l,l*.36,f));
  }
  return o;
}
`;
export const LAND =
  SCENE +
  CLOTH +
  /* wgsl */ `
struct V{@builtin(position) p:vec4f,@location(0) rel:vec3f,@location(1) cp:vec4f,@location(2) pp:vec4f};
// q: corner inside the patch 0..1, i: where the patch lies, how large it is, and its step of detail
@vertex fn vs(@location(0) q_:vec2f,@location(1) i:vec4f)->V {
  let hem=step(5.,q_.x); let q=q_-10.*hem; let QN=F.net.y; let sp=i.z/QN; let g=i.xy+q*i.z; let r=F.net.x*exp2(i.w);
  let h0=land(g,sp).x; let d=length(vec3f(g.x,h0,g.y)-F.cam.xyz); let m=smoothstep(0.,1.,(d/r-.68)/.27);
  let c=q*QN; let odd=fract(c*.5)*2.; let g1=g-odd*sp; var p=vec3f(g.x,h0,g.y);
  if(m>0.){let gm=g-odd*sp*m;p=vec3f(gm.x,mix(land(gm,sp).x,land(gm,sp*2.).x,m),gm.y);}
  let k=1.-smoothstep(260.,520.,length(p-F.cam.xyz));
  if(k>0.) {
    let n2=nor(p.xz,0.); let ny=sqrt(max(.02,1.-n2.x*n2.x-n2.y*n2.y)); let n=vec3f(n2.x,ny,n2.y); let at=p;
    p+=n*(bump4(at,ny).x+ledges(at,ny,length(at-F.cam.xyz)))*k; if(d<74.){p+=n*micro(p,ny).x*(1.-smoothstep(44.,72.,d));}
  }
  // the hem of a square hangs into the ground behind its edge and closes the gap to a neighbour of another size
  var o:V; o.rel=p-F.cam.xyz; var at=o.rel;
  if(hem>0.) {
    let s=nor(p.xz,max(0.,log2(sp/CELL))).xy; at-=vec3f(s.x,sqrt(max(.02,1.-dot(s,s))),s.y)*(sp*1.8+.3); let a=land(g,sp*2.).x;
    at.y-=1.5*(abs(h0-a)+abs(a-land(g,sp*4.).x));
  }
  o.p=F.vp*vec4f(at,1.); o.cp=F.vpN*vec4f(at,1.); o.pp=F.vpP*vec4f(at+F.dcam.xyz,1.); return o;
}
// the beds of the rock (see rockWall) as real ledges, as far as the net can show them. at most .45 m: nobody shall sink into the
// rock before he hits it
fn ledges(p:vec3f,ny:f32,d:f32)->f32 {
  let c=F.tint.w*(1.-smoothstep(.44,.70,ny)); if(c<=0.){return 0.;} let up=30.*d/(F.net.x*F.net.y)*sqrt(1.-ny*ny)/ny;
  let y=strata(p).y+(hn(p.xz/47.,0.).a-.5)*1.4+(hn(p.xz/310.,0.).a-.5)*3.;
  return c*(beds(y,1.-smoothstep(2.,7.,up),1.-smoothstep(.4,1.4,up)).x-1.2)*.37;
}
struct Tx{c:vec3f,n:vec2f};
fn tx(l:i32,uv:vec2f,dx:vec2f,dy:vec2f)->Tx {
  let c=textureSampleGrad(tD,sW,uv,l,dx,dy).rgb; let n=textureSampleGrad(tDn,sW,uv,l,dx,dy).rg*2.-1.; return Tx(c,n);
}
// one kind of ground, laid flat, in two sizes so that it never repeats to the eye
fn mean(l:i32)->vec3f{return textureSampleLevel(tD,sW,vec2f(.5),l,9.).rgb;}
fn flat_(l:i32,p:vec3f,dx:vec3f,dy:vec3f,s:f32,f:f32,far:f32,off:f32)->Tx {
  let a=hx(l,p.xz/s,dx.xz/s,dy.xz/s,1.,2.); var b=hx(l,p.xz/(s*f)+.3,dx.xz/(s*f),dy.xz/(s*f),1.,2.);
  if(off>0.){b.c=mix(b.c,mean(l),off*.82);b.n*=1.-off*.8;}
  return Tx(mix(a.c*(.55+.9*lum(b.c)/.36*.5),b.c,far),mix(a.n.xy,b.n.xy,far));
}
struct Tri{c:vec3f,n:vec3f};
fn wall(l:i32,p:vec3f,n:vec3f,dx:vec3f,dy:vec3f,s:f32)->Tri {
  var w=pow(abs(n.xz),vec2f(4.)); w/=w.x+w.y+1e-5; var c=vec3f(0.); var g=vec3f(0.);
  if(w.x>.02) {
    let t=hx(l,vec2f(p.z,-p.y)/s,vec2f(dx.z,-dx.y)/s,vec2f(dy.z,-dy.y)/s,0.,1.25); c+=w.x*t.c; g+=w.x*vec3f(0.,t.n.y,t.n.x);
  }
  if(w.y>.02) {
    let t=hx(l,vec2f(p.x,-p.y)/s+.37,vec2f(dx.x,-dx.y)/s,vec2f(dy.x,-dy.y)/s,0.,1.25); c+=w.y*t.c; g+=w.y*vec3f(t.n.x,t.n.y,0.);
  }
  return Tri(c,g);
}
// ---------- how rock is built: beds of different thickness, one standing out over the other
struct Bed{i:i32,lo:f32,hi:f32}; // which bed, how far to its lower and to its upper edge
fn bed(y:f32,s:i32)->Bed {
  let j=i32(floor(y)); let f=y-floor(y); let a=.7*(h3(vec3i(j,s,1))-.5); let b=1.+.7*(h3(vec3i(j+1,s,1))-.5);
  if(f<a){return Bed(j-1,f-.7*(h3(vec3i(j-1,s,1))-.5)+1.,a-f);} if(f>b){return Bed(j+1,f-b,2.+.7*(h3(vec3i(j+2,s,1))-.5)-f);}
  return Bed(j,f-a,b-f);
}
// y: height along the beds. how far out it stands there, m, how light it is, and what the bed is made of. big small: how much of
// the thick and of the thin beds a dot of the picture can still show
fn beds(y:f32,big:f32,small:f32)->vec3f {
  let B=bed(y/31.,1); let hb=h3(vec3i(B.i,5,2)); var o=big*1.7*hb*smoothstep(0.,2.4,min(B.lo,B.hi)*31.); var t=(hb-.5)*1.2;
  if(small>0.) {
    let b=bed(y/6.7+hb*3.,2); let h=h3(vec3i(b.i,3,7)); o+=small*.75*h*smoothstep(0.,.5,min(b.lo,b.hi)*6.7); t+=small*(h-.5)*.5;
  }
  return vec3f(o,t,h3(vec3i(B.i,9,2)));
}
// from which of four sides the pictures are laid on a wall: a and b run along it, k: how much of b. the lie of the wall over some
// 12 m decides, not the single metre, or the finer ground would tear them to shreds
// how high up in the beds a point lies: as they dip and are warped a little (x), and as they sag and rise along the wall, thick
// and thin (y)
fn strata(p:vec3f)->vec2f {
  let y0=p.y+dot(p.xz,vec2f(.052,-.031))+(textureSampleLevel(tZ,sW,p.xz/1300.,2.).r-.5)*46.;
  return vec2f(y0,y0+(hn(vec2f((p.x*.8+p.z*.6)/520.,p.y/2600.),2.).r-.5)*44.
    +(textureSampleLevel(tZ,sW,vec2f(.23+(p.x+p.z)/12000.,y0/420.),2.).r-.5)*30.);
}
struct Side{a:vec2f,b:vec2f,k:f32,s:vec2f};
fn side(n:vec2f)->Side {
  let t=atan2(n.y,n.x)/.78539816; let r=round(t); let f=t-r; let o=vec2i(i32(r),i32(r)+select(-1,1,f>0.))&vec2i(3);
  let g=vec2f(o)*.78539816;
  return Side(vec2f(-sin(g.x),cos(g.x)),vec2f(-sin(g.y),cos(g.y)),.5*smoothstep(.38,.5,abs(f)),vec2f(o)*.37);
}
struct Face{c:vec3f,n:vec3f,h:f32};
// a photo of a cliff on a wall, moved and mirrored from place to place, never turned, for the beds lie level
fn face(l:i32,p:vec3f,y:f32,dx:vec3f,dy:vec3f,S:Side,s:f32)->Face {
  let m=max(mean(l),vec3f(.02)); var o=Face(vec3f(0.),vec3f(0.),0.);
  for(var i=0;i<2*ONE();i++) {
    let k=select(S.k,1.-S.k,i==0); if(k<.01){continue;} let a=select(S.b,S.a,i==0);
    let g=hx(l,vec2f(dot(p.xz,a),-y)/s+select(S.s.y,S.s.x,i==0),vec2f(dot(dx.xz,a),-dx.y)/s,vec2f(dot(dy.xz,a),-dy.y)/s,0.,1.25);
    o.c+=k*g.c/m; o.n+=k*vec3f(a.x*g.n.x,g.n.y,a.y*g.n.x); o.h+=k*g.n.z;
  }
  return o;
}
struct Wall{n:vec3f,c:vec3f,ao:f32,sh:f32,led:f32};
// p: where, n0: the plain slope, nb: which way the wall as a whole looks, foot: metres a dot covers, wide: what the photo shows
// round here, zz z2: soft noise 310 m and 47 m wide
fn rockWall(p:vec3f,n0:vec3f,nb:vec2f,dx:vec3f,dy:vec3f,d:f32,foot:f32,wide:vec3f,own:f32,zz:vec4f,z2:vec4f)->Wall {
  let S=F.tint.w;
  // the beds dip a little and are warped a little
  let w=side(nb); let lo=clamp(log2(foot*2.),0.,8.);
  // the beds sag and rise along the wall, thick and thin ones take turns, die out and come back
  let y2=strata(p); let y0=y2.x; let yp=y0; let y=y2.y;
  // soft noise laid on the wall, seven times: how wide, how high up, both in pictures, how blurred, how far to the side. in one
  // loop, for the compiler writes out every call in full
  let q=foot*256.;
  var Q=array<vec4f,7>(vec4f(190.,y/110.,lo,0.),vec4f(75.,y/760.,0.,y*.06),vec4f(64.,y0/540.,clamp(log2(q/64.),0.,8.),0.),
    vec4f(15.,y0/260.+.4,clamp(log2(q/15.),0.,8.),0.),vec4f(140.,y/70.+.2,clamp(log2(q/70.),0.,8.),0.),
    vec4f(19.,y/8.,clamp(log2(q/8.),0.,8.),0.),vec4f(4.7,y/3.1,clamp(log2(q/3.1),0.,8.),0.));
  var N:array<vec4f,7>; let wl=length(vec2f(1.-w.k,w.k));
  for(var i=0;i<7*ONE();i++) {
    let u=Q[i]; var a=vec4f(0.);
    for(var k=0;k<2*ONE();k++) {
      let g=select(w.k,1.-w.k,k==0); if(g<.01){continue;} let e=select(w.b,w.a,k==0);
      a+=g*(hn(vec2f((dot(p.xz,e)+u.w*(e.x+e.y))/u.x+select(w.s.y,w.s.x,k==0),u.y),u.z)-.5);
    }
    N[i]=a/wl+.5;
  }
  let am=N[0]; let gu=N[1]; let gul=smoothstep(.085,.0,abs(gu.g-.5))*smoothstep(.42,.60,gu.a);
  let big=S*(1.-smoothstep(4.,16.,foot))*mix(.35,1.7,smoothstep(.36,.66,am.r))*(1.-.8*gul);
  let small=S*(1.-smoothstep(.6,2.6,foot))*1.5*smoothstep(.40,.68,am.g)*(1.-.8*gul);
  let tU=normalize(cross(vec3f(0.,1.,0.),n0)+vec3f(1e-4,0.,0.)); let tV=cross(n0,tU); let e=clamp(foot*.8,.12,3.);
  let rag=(z2.a-.5)*1.4+(zz.a-.5)*3.;
  // the beds here, a step further down for the slope, and twice towards the sun for the shade they throw
  let s=F.sun.xyz-dot(F.sun.xyz,n0)*n0; let ls=length(s); let sd=S>0.&&ls>.05;
  let by=y+rag+vec4f(0.,tV.y*e,s.y/max(ls,.05)*vec2f(.5,1.6)); var bo=vec4f(0.); var r0=vec3f(0.);
  for(var i=0;i<select(2,4,sd)*ONE();i++) {
    let is=vec4i(i)==vec4i(0,1,2,3); let r=beds(dot(by,select(vec4f(0.),vec4f(1.),is)),big,small); if(i==0){r0=r;}
    bo=select(bo,vec4f(r.x),is);
  }
  let gv=clamp((bo.y-r0.x)/e,-1.5,1.5); var n=normalize(n0-tV*gv*.8); var sh=1.;
  if(sd) {
    let up=max(dot(F.sun.xyz,n0),.08)/ls;
    sh=(1.-.75*smoothstep(.03,.4,bo.z-r0.x-.5*up))*(1.-.75*smoothstep(.03,.4,bo.w-r0.x-1.6*up));
  }
  // the stone itself: photos of cliffs in four sizes. the whole wall, one cut of stone or the other, close by a finer one, right
  // in front of the eyes the finest
  let thick=smoothstep(.35,.65,r0.z); let run=smoothstep(.40,.60,zz.b*.6+z2.g*.4)*mix(.5,1.,thick);
  let nr=1.-smoothstep(70.,210.,d); let det=1.-smoothstep(14.,55.,d); var c=vec3f(1.); var pn=vec3f(0.); var hh=0.;
  // which picture, how wide, how much of its colour and of its lean
  var K=array<vec4f,5>(vec4f(11.,118.,.75,1.05),vec4f(10.,29.,.75*(1.-run),1.-run),vec4f(12.,24.,.72*run,run),
    vec4f(10.,6.3,.42*nr,.65*nr),vec4f(4.,1.9,.7*det,.7*det));
  for(var i=0;i<5*ONE();i++) {
    let k=K[i]; if(k.z<=0.){continue;} let A=face(i32(k.x),p,select(yp,p.y,i>2),dx,dy,w,k.y);
    c*=mix(vec3f(1.),select(A.c,vec3f(lum(A.c)),i==4),k.z); pn+=A.n*k.w; hh+=select(0.,(A.h-.5)*select(k.w,2.,i==0),i<3);
  }
  // colour: pale stone, yellowish where it broke off not long ago, darker the wetter
  c=mix(vec3f(lum(c)),c,.42); let lw=lum(wide); let steep=1.-smoothstep(.30,.62,n0.y);
  c=F.me.rgb*(1.+.26*S*r0.y)*clamp(pow(c,vec3f(.86)),vec3f(.22),vec3f(1.9)); c*=mix(1.,clamp(pow(lw/.17,.40),.66,1.25),own);
  c=mix(c,lum(c)*wide/max(lw,.02),.25*own);
  let s1=N[2].g; let s2=N[3].r; let och=smoothstep(.52,.76,N[4].b);
  c=mix(c,c*vec3f(1.20,1.0,.70),och*.5*mix(.4,1.,S)*steep); let wet=smoothstep(.52,.74,s1*.60+s2*.44)*steep;
  c*=1.-vec3f(.52,.50,.46)*wet; c*=1.-.45*gul; c*=.84+.32*z2.b;
  let ao=clamp(1.+gv*.12+hh*.10-.35*gul,.5,1.1);
  // turf holds on wherever a ledge is flat enough
  let tf=N[5]; let t4=N[6];
  let led=smoothstep(.40,.62,n.y+(tf.g-.5)*.62+(t4.r-.5)*.62+(z2.r-.5)*.30+(hh-.2)*.05+pn.y*.25-.12*wet)*smoothstep(.10,.32,n0.y)
    *(1.-smoothstep(F.F.w-160.,F.F.w+60.,p.y+(zz.b-.5)*200.));
  n=normalize(n+pn*mix(.85,.6,led)+vec3f(0.,.5*led,0.)); return Wall(n,c,ao,sh,led);
}
// ---------- a wood from afar: crown beside crown. how it leans (x, z), how deep it lies between two crowns, 0..1, and which tree
// it is
fn crowns(p:vec2f,s:f32)->vec4f {
  let q=p/s; let i=vec2i(floor(q)); let f=q-floor(q); var d=9.; var o=vec2f(0.); var k=0.;
  for(var j=0;j<9*ONE();j++) {
    let a=vec2i(j%3,j/3)-1; let h=h4(i+a,11); let r=vec2f(a)+h.xy-f; let z=mix(.40,.98,h.z); let e=dot(r,r)/(z*z);
    if(e<d){d=e;o=r/z;k=h.w;}
  }
  return vec4f(-o,sat(d),k);
}
@fragment fn fs(i:V)->Out {
  let p=i.rel+F.cam.xyz; let d=length(i.rel); let v=-i.rel/d; let dx=dpdx(i.rel); let dy=dpdy(i.rel);
  let near=1.-smoothstep(260.,520.,d); let lx=length(dx); let ly=length(dy); let foot=max(lx,ly);
  let fine=mix(foot,min(lx,ly),.8); let kind=i32(F.misc.y);
  let b=nor(p.xz,clamp(log2(foot/CELL)+.3,0.,f32(textureNumLevels(tN))-1.));
  var n=normalize(vec3f(b.x,sqrt(max(.01,1.-b.x*b.x-b.y*b.y)),b.y)); let ny=n.y; let n0=n;
  let nb=nor(p.xz,clamp(max(log2(foot/CELL)+.3,log2(12./CELL)),0.,f32(textureNumLevels(tN))-1.)); var ao=b.z; var hol=0.;
  let craggy=select(0.,1.-smoothstep(.44,.70,ny),kind!=1);
  if(near>0.) {
    let g=bump4(p,ny); let t=g.yzw-dot(g.yzw,n)*n; n=normalize(n-t*near*(1.-.55*craggy));
    hol=clamp(-g.x/max(bumpAmp(ny),.1),-1.,1.)*near; ao*=1.-.35*max(hol,0.);
  }
  let cls=1.-smoothstep(16.,72.,d);
  if(cls>0.){let g=micro(p,ny);n=normalize(n-(g.yzw-dot(g.yzw,n)*n)*cls*(1.-.6*craggy));ao*=1.+clamp(g.x*3.2,-.45,.12)*cls;}
  let cv=textureSampleLevel(tC,sL,(p.xz/CELL+.5)/FINE,0.); let inn=rim(p.xz); let flow=cv.r*inn; let soil=mix(.5,cv.g,inn);
  let zz=hn(p.xz/310.,0.); let z2=hn(p.xz/47.,clamp(log2(foot*5.),0.,8.)); let z3=textureSampleLevel(tZ,sW,p.xz/2300.,0.);
  let mac=zz.r*.5+z2.g*.2+z3.b*.3; let far=smoothstep(60.,420.,d); let vf=smoothstep(900.,5000.,d);
  let det=1.-smoothstep(25.,120.,d);
  var alb=vec3f(.3); var pn=vec3f(0.); var rough=.92; var wrap=0.; var thin=0.; var snowy=0.; var rsh=1.; var stand=0.;
  var lake=0.;
  if(kind==3) {
    // ---------- a real place: the photo says what colour it is, the pictures of rock and grass what it is made of
    var wide=photoL(p.xz,max(foot*1.5,14.)); let mid=photoL(p.xz,max(foot*1.5,6.)); var ph=photoG(p.xz,dx.xz,dy.xz);
    ph=clamp(ph+(ph-mid)*.75,mid*.35,mid*2.2); ph=mix(ph,mid*lum(ph)/max(lum(mid),.004),select(.55,.30,CELL<2.));
    // from above one sees the crowns, between the trunks lies the floor of the wood
    let wood=cv.b*inn*(1.-smoothstep(700.,2200.,d));
    let floor_=mix(vec3f(.034,.048,.020),vec3f(.082,.066,.040),smoothstep(.42,.70,z2.b*.6+zz.r*.4))*(.6+.8*z2.r);
    ph=mix(ph,floor_,wood*.90); wide=mix(wide,floor_,wood*.6);
    let veg=max(cv.r*(1.-.6*wood),wood*.45)*inn+(1.-inn)*smoothstep(.02,.16,(wide.g-wide.b)/(lum(wide)+.02))
      *smoothstep(-.16,.04,(wide.g-wide.r)/(lum(wide)+.02));
    var ou=vec4f(0.); if(inn<1.){ou=outer(p.xz)*(1.-inn);}
    snowy=max(cv.g*inn,max((1.-inn)*smoothstep(.42,.62,lum(ph)),ou.w*smoothstep(.20,.42,lum(ph))));
    let cliff=(1.-smoothstep(.46,.68,ny+(z2.r-.5)*.14))*(1.-snowy*step(.5,ny));
    // the ground unrolled: where it goes up in a step, the pictures go up with it and are not drawn out into stripes. two metres
    // at most, for at the foot of a wall the land as a whole bends
    var pg=p.xz; var pgx=dx.xz; var pgy=dy.xz;
    if(near>0.) {
      let e=vec3f(nb.x,sqrt(max(.04,1.-dot(nb.xy,nb.xy))),nb.y); let h=tanh(clamp((p.y-land(p.xz,12.).x)/2.,-9.,9.));
      var hd=e.xz/max(length(e.xz),.3)*near; pg-=hd*h*2.; hd*=1.-h*h; pgx-=hd*(dx.y+dot(e.xz,dx.xz)/e.y);
      pgy-=hd*(dy.y+dot(e.xz,dy.xz)/e.y);
      // and where they would still be drawn out, they are laid on from the side
      let gn=cross(dx,dy);
      if(abs(pgx.x*pgy.y-pgx.y*pgy.x)<(.70+(z2.b-.5)*.3)*length(gn)) {
        let t=side(gn.xz).a; pg=vec2f(dot(p.xz,t),p.y); pgx=vec2f(dot(dx.xz,t),dx.y); pgy=vec2f(dot(dy.xz,t),dy.y);
      }
    }
    if(cliff<1.) {
      // meadow and scree. finer and finer: hollows, tufts, blades
      let e1=max(foot,.35); let l1=clamp(log2(fine*12.),0.,8.); let t1=hn(pg/21.,l1); let t3=hn((pg+F.sun.xz*e1)/21.,l1);
      let u5=mat2x2f(.8,.6,-.6,.8)*pg/5.3; let t2=hn(u5,clamp(log2(fine*48.),0.,8.));
      let S=sward(p,n0,b.z,mix(wide,mid,.4),(t2.rg-.5)*7.+(t1.rg-.5)*9.); let V=veg*(1.-wood);
      // from the air: turf, stones. where the dots of the picture are larger than the tufts, the photo is enough
      var gr=1.; var gn=vec2f(0.); var gh=.5; let a0=1.-smoothstep(.7,2.6,fine);
      if(a0>0.) {
        let coarse=smoothstep(.52,.62,zz.g*.5+z2.r*.5);
        if(veg<.98) {
          let g2=hx(3,pg/8.7,pgx/8.7,pgy/8.7,1.,2.); let g3=hx(1,pg/17.,pgx/17.,pgy/17.,1.,2.);
          gr=mix(lum(g2.c)/max(lum(mean(3)),.02),lum(g3.c)/max(lum(mean(1)),.02),sat(coarse*.7+t1.b*.4));
          gn=(g2.n.xy*1.2+g3.n.xy*.4)*mix(1.,.30,smoothstep(.10,.60,fine)); gr=mix(1.,gr,mix(1.,.55,smoothstep(.25,1.,fine)));
        }
        if(veg>.02) {
          let g1=hx(2,pg/13.,pgx/13.,pgy/13.,1.,2.); let v2=sat(veg*1.25);
          gr=mix(gr,mix(1.,lum(g1.c)/max(lum(mean(2)),.02),mix(.55,1.,max(S.bare,S.heath))),v2); gn=mix(gn,g1.n.xy*.8,v2);
        }
      }
      let a1=1.-smoothstep(.5,2.4,fine); let a2=1.-smoothstep(.12,.6,fine); let tf=mix(.32,1.,smoothstep(.05,.55,V));
      gr*=1.+((t1.r-.5)*.95*a1+(t2.g-.5)*.85*a2)*tf;
      // paths trodden by cattle along the slope, one above the other
      let hang=smoothstep(.945,.86,ny)*smoothstep(.62,.72,ny)*V*smoothstep(.46,.62,z2.a*.5+zz.b*.5);
      let step_=fract(p.y/1.05+(t1.b-.5)*2.6+(z2.b-.5)*5.); let show=1.-smoothstep(.12,.42,fine);
      gr*=1.-.30*hang*show*smoothstep(.55,.95,step_);
      gr*=1.+(t1.r-t3.r)*2.6*tf*(1.-F.sun.y)*a1; gr=mix(1.,gr,a0);
      var fc=mix(ph,tinted(ph,S),V)*clamp(pow(max(gr,.02),1.35),.28,2.3);
      // tufts beside tufts, each with a lit and a shaded side. close together where it is lush, far apart in the dry
      var tl=vec3f(0.); let tu=(1.-smoothstep(.11,.42,fine))*V;
      if(tu>.01) {
        let a=crowns(pg+(z2.rg-.5)*4.+(t2.rg-.5)*.9,.78);
        let q=tu*mix(.25,.9,max(max(S.dry,S.heath),smoothstep(.40,.65,t1.a)))*(1.-.6*S.hay)*smoothstep(12.,55.,d)
          *step(a.w,mix(1.,.62,S.dry));
        fc*=mix(1.,(.58+.62*(1.-a.z*a.z))*mix(.82,1.22,fract(a.w*7.)),q); tl+=vec3f(a.x,0.,a.y)*.42*q;
      }
      let gb=S.heath*V;
      if(gb>.01) {
        let a=crowns(pg+(z2.ba-.5)*5.+(t2.rg-.5)*2.2,2.3); let s2=1.-smoothstep(.40,1.5,fine);
        let is=mix(gb*.42,smoothstep(-.06,.06,gb*.62-fract(a.w*5.3))*(1.-smoothstep(.25,.80,a.z+(t2.a-.5)*.7)),s2);
        fc=mix(fc,mix(vec3f(.032,.050,.020),mix(vec3f(.052,.070,.025),vec3f(.078,.060,.038),step(.8,fract(a.w*23.))),
          fract(a.w*9.))*(1.25-.7*a.z*s2)*mix(1.,clamp(gr,.5,1.6),.8)*(.6+.8*t2.r),is*.92);
        tl=mix(tl,vec3f(a.x,.0,a.y)*.8*s2,is);
      }
      // flowers stand in drifts, one kind here, another there
      let fw=S.herb*V*(1.-smoothstep(.05,.22,fine))*smoothstep(.45,.62,t1.g);
      if(fw>.01) {
        let i=vec2i(floor(pg/.31)); let h=h4(i,21); let r2=distance(fract(pg/.31),.25+.5*h.xy);
        let kd=fract(floor(hn(p.xz/29.,2.).r*9.)*.37);
        let col=select(select(vec3f(.70,.68,.62),vec3f(.74,.50,.05),kd>.35),vec3f(.34,.17,.50),kd>.72);
        fc=mix(fc,col,fw*step(.74,h.z)*smoothstep(.20,.08,r2)*.6);
      }
      // stones that lie in the grass
      let st=smoothstep(.60,.72,z2.g*.5+t1.a*.5)*V*(1.-S.hay)*(1.-smoothstep(.15,.6,fine));
      if(st>.01) {
        let a=crowns(pg*vec2f(1.,1.2)+(t2.ba-.5)*1.1,2.9);
        let k=step(fract(a.w*3.),st*.30)*(1.-smoothstep(.02,.07+.10*fract(a.w*11.),a.z+(t2.g-.5)*.12));
        fc=mix(fc,F.me.rgb*mix(.35,.75,t2.r),k); tl=mix(tl,vec3f(a.x,.3,a.y)*1.4,k);
      }
      // close by: what one could pick up. two kinds of ground at most, the higher one covers the lower
      let nr=1.-smoothstep(26.,105.,d);
      if(nr>0.) {
        let L=array<i32,5>(6,14,13,15,3);
        let w=array<f32,5>(.38*veg,max(S.dry,S.hay*.8)*veg,S.lush*veg,max(S.heath,S.herb*.7)*veg,max(1.-veg,S.bare)); var a=0;
        for(var k=1;k<5;k++){if(w[k]>w[a]){a=k;}} var e=select(0,1,a==0); for(var k=0;k<5;k++){if(k!=a&&w[k]>w[e]){e=k;}}
        let sa=select(2.05,2.9,a==4); let A=hx(L[a],pg/sa,pgx/sa,pgy/sa,1.,2.); var q=A.c/max(mean(L[a]),vec3f(.02));
        var qn=A.n.xy; let sh_=w[e]/max(w[a]+w[e],1e-3);
        if(sh_>.22) {
          let sb=select(2.05,2.9,e==4); let B=hx(L[e],pg/sb+.5,pgx/sb,pgy/sb,1.,2.);
          let k=smoothstep(-.12,.12,(sh_-.5)*1.5+(lum(B.c)/max(lum(mean(L[e])),.02)-lum(q))*.22+(t2.b-.5)*.8);
          q=mix(q,B.c/max(mean(L[e]),vec3f(.02)),k); qn=mix(qn,B.n.xy,k);
        }
        q=clamp(mix(vec3f(lum(q)),q,.35),vec3f(.2),vec3f(2.5)); fc*=mix(vec3f(1.),q,.85*nr); gn=mix(gn,qn*1.2,.8*nr);
      }
      ao*=1.-.35*wood*(1.-t1.r); alb=fc; pn=vec3f(gn.x,0.,-gn.y)*1.5+tl; thin=veg*(1.-cliff)*(1.-snowy);
    }
    if(cliff>0.) {
      let W=rockWall(p,n0,nb.xy,dx,dy,d,fine,wide,1.,zz,z2); let tq=vec2f(p.x*.8+p.z*.6,p.y)/2.3;
      let tx_=vec2f(dx.x*.8+dx.z*.6,dx.y)/2.3; let ty_=vec2f(dy.x*.8+dy.z*.6,dy.y)/2.3;
      let turf=mix(vec3f(.050,.066,.026),wide*vec3f(.85,1.,.80),.35*veg)
        *(.45+1.1*hn(p.xz/4.1+p.y/3.7,clamp(log2(fine*62.),0.,8.)).r)
        *clamp(pow(lum(hx(13,tq,tx_,ty_,1.,2.).c)/max(lum(mean(13)),.02),1.25),.25,2.4);
      let k=W.led*(1.-snowy); alb=mix(alb,mix(W.c,turf,k),cliff); n=normalize(mix(n,normalize(n+W.n-n0),cliff)); pn*=1.-cliff;
      ao*=mix(1.,W.ao,cliff); rsh=mix(1.,W.sh,cliff); thin=max(thin,k*cliff*.8);
    }
    // woods that are too far off for single trees
    let W=F.ring.w; var fo=ou.x;
    if(W>0.){let k=F.ring.z*ou.x*(1.-smoothstep(F.ring.x*.55,F.ring.x,d));alb*=1.-.55*k;pn*=1.-.7*k;fo-=k;}
    if(W<1.){fo+=(woods(p)-outer(p.xz).x)*(1.-inn);}
    if(fo>.01) {
      let a=crowns(p.xz+(z2.rg-.5)*9.,7.); let s2=1.-smoothstep(1.,3.6,fine); let c2=crowns(p.xz+31.+(zz.rg-.5)*60.,41.);
      let dome=mix(.60,1.-.85*a.z*a.z,s2); let fir=smoothstep(900.,1350.,p.y+(z2.r-.5)*500.+(a.w-.5)*700.*s2+(zz.g-.5)*400.);
      let tone=mix(.5,a.w,s2);
      var gc=mix(mix(vec3f(.030,.050,.018),vec3f(.070,.088,.030),tone),mix(vec3f(.013,.026,.014),vec3f(.036,.052,.023),tone),fir);
      gc*=mix(.62,1.38,hn(p.xz/21.,clamp(log2(fine*12.),0.,8.)).r)*mix(.80,1.20,c2.w)*mix(.78,1.22,zz.b);
      gc=mix(gc,mix(wide*.75,ph*.9,W),mix(.30,.70,W));
      let lean=vec3f(a.x,.0,a.y)*1.25*s2+vec3f(c2.x,0.,c2.y)*.25+vec3f(z2.r-.5,0.,z2.g-.5)*.9; alb=mix(alb,gc*(.35+.90*dome),fo);
      n=normalize(mix(n,normalize(n0+lean),fo)); pn*=1.-fo; ao*=mix(1.,.40+.60*dome,fo); thin=mix(thin,.35,fo); stand=fo;
      rsh*=mix(1.,mix(1.,smoothstep(-.75,.35,dot(-a.xy,-F.sun.xz)*1.3+.35-a.z*.5),s2),fo);
    }
    if(snowy>.01) {
      let s1=hx(5,pg/6.,pgx/6.,pgy/6.,1.,2.); let s2=hx(5,p.xz/41.,dx.xz/41.,dy.xz/41.,1.,2.);
      let sn=snowy*smoothstep(.40,.60,ny+(z2.r-.5)*.1);
      alb=mix(alb,max(min(lum(ph)*vec3f(.95,1.,1.09),vec3f(.95)),vec3f(.80,.85,.93)*(.88+.2*z2.g)),sn*.9);
      pn=mix(pn,vec3f(s1.n.x*.45+s2.n.x*.5,0.,-(s1.n.y*.45+s2.n.y*.5)),sn); wrap=sn*.28; rough=mix(rough,.5,sn);
    }
    // lakes other than the one the place lies on
    lake=smoothstep(.45,.75,ou.z);
    if(lake>0.) {
      alb=mix(alb,vec3f(.012,.030,.034)+.10*ph,lake); pn*=1.-lake; n=normalize(mix(n,vec3f((z2.r-.5)*.02,1.,(z2.g-.5)*.02),lake));
      wrap*=1.-lake;
    }
  }
  else {
    let steep=1.-smoothstep(.60,.80,ny+(z2.r-.5)*.22+(zz.g-.5)*.12); var rkn=vec3f(0.);
    if(steep>0.) {
      if(kind==1) {
        // bands of sandstone, lighter and darker, that run level through the whole canyon
        let r1=wall(0,p,n0,dx,dy,17.); let r2=wall(0,p,n0,dx,dy,96.);
        var c=mix(r1.c*(.45+.55*r2.c/max(lum(r2.c),.05)*lum(r2.c)/.35),r2.c,smoothstep(250.,1500.,d)*.75);
        rkn=r1.n*mix(1.25,.5,far)+r2.n*1.15;
        if(det>0.){let r3=wall(4,p,n0,dx,dy,3.1);c*=mix(1.,lum(r3.c)/.21,.55*det);rkn+=r3.n*.75*det;}
        let y=p.y+(zz.r-.5)*16.+(z3.g-.5)*60.; let bnd=textureSampleLevel(tZ,sW,vec2f(.13,y/170.),0.);
        let bn2=textureSampleLevel(tZ,sW,vec2f(.71,y/41.),0.); let red=vec3f(.60,.235,.105); let pale=vec3f(.80,.53,.33);
        let dark=vec3f(.33,.125,.075); var bc=mix(red,pale,smoothstep(.45,.72,bnd.r));
        bc=mix(bc,dark,smoothstep(.56,.78,bn2.g)*.75); c=mix(c,bc*(.35+1.7*lum(c)),.72);
        c*=1.-.35*smoothstep(.45,.75,textureSampleLevel(tZ,sW,vec2f(p.x+p.z,p.y*.05)/60.,0.).r)*steep; alb=c;
      }
      else {
        let W=rockWall(p,n0,nb.xy,dx,dy,d,fine,vec3f(.17),0.,zz,z2); var c=W.c*(.72+.56*mac)*F.tint.rgb;
        c=mix(c,vec3f(.075,.088,.036)*(.65+.8*z2.b),W.led*.8); alb=c; n=normalize(mix(n,normalize(n+W.n-n0),steep));
        ao*=mix(1.,W.ao,steep); rsh=mix(1.,W.sh,steep); rkn=(W.n-n0)*.6;
      }
    }
    pn=select(vec3f(0.),rkn,kind==1);
    // loose ground and grass
    if(steep<1.) {
      let off=smoothstep(600.,2600.,d); let gr=flat_(1,p,dx,dy,17.,6.3,far,off);
      let ms=flat_(2,p,dx,dy,select(14.,23.,kind==1),5.1,far,off); var fc=gr.c; var fn_=gr.n;
      if(kind==1) {
        fc=mix(gr.c*vec3f(1.12,.72,.50),ms.c*vec3f(1.45,.95,.66),smoothstep(.40,.65,mac)); fn_=mix(gr.n,ms.n,.5);
        let gs=smoothstep(.52,.68,z2.b*.6+zz.r*.4)*smoothstep(.80,.93,ny); fc=mix(fc,vec3f(.30,.245,.11)*(.6+.8*z2.r),gs*.55);
      }
      else {
        let line=select(2230.,980.,kind==2)+(z3.r-.5)*380.+(zz.g-.5)*160.;
        let gm=smoothstep(line+130.,line-170.,p.y)*smoothstep(.62,.84,ny+(z2.g-.5)*.2+(soil-.5)*.25); var gc=ms.c;
        gc=mix(gc,gc*vec3f(1.35,1.02,.55),smoothstep(.35,.7,zz.b));
        gc=mix(vec3f(lum(gc)),gc,.82)*select(vec3f(.92,.80,.62),vec3f(.66,.74,.58),kind==2);
        let l1=clamp(log2(fine*12.),0.,8.); let t1=hn(p.xz/21.,l1); let t3=hn((p.xz+F.sun.xz*max(foot,.35))/21.,l1);
        gc*=(1.+(t1.r-.5)*.5)*(1.+(t1.r-t3.r)*1.3);
        // the forest, where its trees are too far off to be drawn
        let fo=vf*smoothstep(select(1750.,560.,kind==2)+(zz.r-.5)*400.,select(1450.,300.,kind==2),p.y)*smoothstep(.62,.74,ny)
          *(1.-inn);
        if(fo>.01) {
          let a=crowns(p.xz,8.5); let s2=1.-smoothstep(1.4,5.5,fine); let dome=mix(.62,1.-.8*a.z*a.z,s2);
          gc=mix(gc,mix(vec3f(.022,.036,.018),vec3f(.042,.054,.024),a.w)*(.45+.75*dome)*(.7+.6*z2.r),fo*.9);
          n=normalize(n+vec3f(a.x,0.,a.y)*fo*s2*1.1);
        }
        fc=mix(gr.c*vec3f(.86,.84,.84)*F.tint.rgb,gc,gm); fn_=mix(gr.n,ms.n,gm); thin=gm*(1.-steep);
        if(det>0.){fc*=mix(1.,.62+.9*z2.r*hn(p.xz/3.7,0.).g*1.6,det*.7);}
      }
      let gsh=thin;
      if(cls>0.) {
        // stones and grass one can tell apart
        let q3=hx(3,p.xz/2.9,dx.xz/2.9,dy.xz/2.9,1.,2.); let q6=hx(6,p.xz/2.3,dx.xz/2.3,dy.xz/2.3,1.,2.); let gk=sat(gsh*1.6);
        let q=mix(q3.c/max(lum(mean(3)),.02),q6.c/max(lum(mean(6)),.02),gk);
        fc*=mix(vec3f(1.),clamp(mix(vec3f(lum(q)),q,.55),vec3f(.25),vec3f(2.4)),.80*cls);
        fn_=mix(fn_,mix(q3.n.xy,q6.n.xy,gk)*1.15,.75*cls);
      }
      // water has run here
      fc*=1.-.30*smoothstep(.45,.8,flow); alb=mix(fc,alb,steep); pn=mix(vec3f(fn_.x,0.,-fn_.y)*.85,pn,steep);
    }
  }
  // snow
  var white=0.;
  if(F.misc.w<9000.) {
    let ln=F.misc.w+(z3.r-.5)*520.+(zz.r-.5)*240.;
    let hold=ny+(z2.r-.5)*.17+(zz.b-.5)*.13+hol*.16-dot(n0.xz,F.sun.xz)*.10+(n.y-n0.y)*.30;
    let sn=smoothstep(ln-150.,ln+230.,p.y+(soil-.5)*300.)*smoothstep(.565,.665,hold);
    white=sn;
    if(sn>0.) {
      let s1=hx(5,p.xz/6.,dx.xz/6.,dy.xz/6.,1.,2.); let s2=hx(5,p.xz/41.,dx.xz/41.,dy.xz/41.,1.,2.);
      // wind has combed it
      let u=vec2f(dot(p.xz,vec2f(.8,.6)),dot(p.xz,vec2f(-.6,.8))); let w1=hn(u/vec2f(9.,46.),clamp(log2(foot*30.),0.,8.)).rg-.5;
      let sa=vec3f(.86,.885,.93)*(.93+.10*z2.g); alb=mix(alb,sa,sn);
      pn=mix(pn,vec3f(s1.n.x*.45+s2.n.x*.5+w1.x*.55,0.,-(s1.n.y*.45+s2.n.y*.5)+w1.y*.35),sn); n=normalize(mix(n,n0,sn*.65));
      wrap=sn*.30; rough=mix(rough,.55,sn); thin*=1.-sn; ao=mix(ao,min(1.,ao*1.15),sn);
    }
  }
  // the wet edge of the sea
  if(F.misc.z>-1000.) {
    let e=select(1.25,1.9,F.misc.y<2.5); let w=smoothstep(F.misc.z+e,F.misc.z+e*.35,p.y+z2.r*e*.6); alb*=1.-.55*w;
    rough=mix(rough,.35,w);
  }
  {
    let c=cloth(p.xz,foot);
    if(c.a>0.) {
      alb=mix(alb,select(c.rgb,vec3f(.03,.07,.22),c.b>.5&&lum(alb)>.42&&alb.b>alb.r*.95)
        *(.74+.42*textureSampleLevel(tZ,sW,p.xz/2.7,0.).r),c.a);
      pn*=1.-.8*c.a; n=normalize(mix(n,n0,.6*c.a)); thin*=1.-c.a; rough=mix(rough,.8,c.a); ao=mix(ao,1.,.5*c.a);
    }
  }
  n=normalize(n+pn*mix(.85,.55,vf)*(1.-stand));
  // what stands out is dry and light, hollows are moist and dark. and the light picks out the lie of the land a little more than
  // it would by itself, as on a good map
  let up=b.w*(1.-lake); let bare=1.-.75*max(snowy,white);
  alb*=mix(vec3f(1.),select(select(vec3f(.50,.58,.54),vec3f(.62,.53,.49),kind==1),vec3f(1.42,1.35,1.22),up>0.),abs(up)*bare); ao=pow(ao,1.35)*(1.+.35*bare*min(up,0.));
  n=normalize(vec3f(n.x*1.5,n.y,n.z*1.5));
  let nl=dot(n,F.sun.xyz); var sh=shSoft(p+vec3f(0.,1.2*n0.y,0.),foot);
  if(sh>0.) {
    var a=shNear(i.rel,n0,i.p.xy);
    if(a.y<1.){a.x=mix(1.-.94*inn*textureSampleGrad(tTs,sW,p.xz/SIZE,dx.xz/SIZE,dy.xz/SIZE).r,a.x,a.y);} sh*=a.x;
  }
  sh*=smoothstep(-.10,.12,dot(n0,F.sun.xyz)+.06)*rsh;
  let Es=sunC(p.y); var L=alb*(Es*sh*max((nl+wrap)/(1.+wrap),0.)/PI+ambient(n)*vec3f(.80,.86,.96)*mix(ao,1.,.06));
  // light that goes once through the grass, and into the snow
  L+=alb*Es*sh*thin*.17*pow(sat(dot(-v,F.sun.xyz)*.5+.5),3.)*vec3f(1.2,1.05,.4);
  if(sh>0.){L+=Es*sh*ggx(n,v,F.sun.xyz,rough,.035);}
  // sunlit slopes throw light into the shade opposite them
  L+=alb*Es*F.tint.rgb*(select(.052,.15,kind==1)*(1.-sh)*sat(.7-dot(n,F.sun.xyz))+.020*sat(.45-n.y))*ao;
  if(lake>0.){let r=reflect(-v,n);L=mix(L,skyL(normalize(vec3f(r.x,max(r.y,.02),r.z))),lake*(.02+.98*pow(1.-sat(dot(n,v)),5.)));}
  return Out(vec4f(L,1.),vel(i.cp,i.pp));
}
`;
// ---------- sky and sea
export const SKY =
  SCENE +
  /* wgsl */ `
struct V{@builtin(position) p:vec4f,@location(0) d:vec3f,@location(1) q:vec2f};
@vertex fn vs(@builtin(vertex_index) i:u32)->V {
  var o:V; let q=vec2f(f32(i&1u)*4.-1.,f32(i>>1u)*4.-1.); o.p=vec4f(q,0.,1.); o.q=q; o.d=F.F.xyz+F.R.xyz*q.x+F.U.xyz*q.y;
  return o;
}
fn fb(p:vec2f)->f32 {
  return textureSampleLevel(tZ,sW,p,0.).r*.5+textureSampleLevel(tZ,sW,p*2.13+.3,0.).g*.27+textureSampleLevel(tZ,sW,p*4.7+.7,0.).b
    *.15+textureSampleLevel(tZ,sW,p*10.3,0.).a*.08;
}
// fair-weather clouds: level below, heaped above. how much of one is at p, 0..1
const CTOP=1700.;
// lumps in space: r round ones that hang together, g smaller ones, b smaller still, a: soft and wide
@group(1) @binding(0) var tL:texture_3d<f32>;
// how much cloud there is over a place. bent and turned, or the squares show on which the lumps are laid out
fn cover(a:vec2f)->f32 {
  let q=a+(vec2f(textureSampleLevel(tL,sW,vec3f(a.x,3900.,a.y)/9100.,0.).a,textureSampleLevel(tL,sW,vec3f(a.x,7300.,a.y)/9100.,0.).a)-.5)*5200.;
  let c=textureSampleLevel(tL,sW,vec3f(dot(q,vec2f(.88,.47)),0.,dot(q,vec2f(-.47,.88)))/31000.+vec3f(0.,.31,0.),0.).a*.68
    +textureSampleLevel(tL,sW,vec3f(dot(q,vec2f(.6,-.8)),0.,dot(q,vec2f(.8,.6)))/9700.+vec3f(0.,.77,0.),0.).a*.32;
  return smoothstep(0.,1.,(c-mix(.62,.40,F.U.w))/.15);
}
fn heap(p:vec3f,fine:bool)->f32 {
  let h=(p.y-F.R.w)/CTOP; if(h<=0.||h>=1.){return 0.;} let q=p.xz+vec2f(F.cam.w*5.,F.cam.w*2.);
  let w=vec3f(q.x,p.y*1.15,q.y); let l=textureSampleLevel(tL,sW,w/4100.,0.);
  // the lumps push it aside, more the higher up, or it would stand there like a row of columns
  let c=cover(q+(l.ra-.45)*2400.*h); if(c<=0.){return 0.;}
  // a level floor, swelling upward. first the large lumps, then smaller ones are cut out of their edges
  let body=l.r*.55+l.g*.45; let up=mix(.30,1.05,c);
  let g=smoothstep(0.,.035,h)*(1.-smoothstep(up*.45,up,h)); var a=body*g-(.84-c*.58); if(a<=0.){return 0.;}
  if(fine){let e=textureSampleLevel(tL,sW,w/1300.+.3,0.);a-=(1.-(e.g*.6+e.b*.4)*1.3)*.30*(1.-.75*sat(a*3.));}
  // the edge begins softly, and where there is hardly a cloud it is a breath and not a scrap
  let s=sat(a*6.); return s*s*(3.-2.*s)*smoothstep(.12,.55,c);
}
// the shade they throw, seen from the sun: q is where a ray comes out underneath them
@fragment fn fsC(@builtin(position) q:vec4f)->@location(0) vec4f {
  let g=F.cl.xy+q.xy/1024.*F.cl.z; let N=48.; let st=CTOP/F.sun.y/N; var a=0.; if(F.U.w<=0.){return vec4f(0.);}
  for(var k=0.;k<N;k+=1.){a+=heap(vec3f(g.x,F.R.w,g.y)+F.sun.xyz*(k+.5)*st,true);} return vec4f(1.-exp(-a*st*.018));
}
fn clouds(d:vec3f,c0:vec3f,px:vec2f)->vec3f {
  var c=c0; if(d.y<.008){return c;} let co=dot(d,F.sun.xyz); let far=skyL(normalize(vec3f(d.x,.03,d.z)));
  {
    // a veil of ice, very high up
    let t=(max(9800.,F.cam.y+4500.)-F.cam.y)/d.y; let u=(F.cam.xz+d.xz*t)/71000.;
    let m=vec2f(dot(u,vec2f(.86,.5)),dot(u,vec2f(-.5,.86))*1.7);
    let w=m+.16*vec2f(fb(m*1.3),fb(m*1.3+.5))+vec2f(F.cam.w*.0002,0.); let a=smoothstep(.50,.92,fb(w))*smoothstep(.02,.22,d.y);
    let L=E0*T(9.,F.sun.y)*(phM(co)*.8+.055)+amb[7].rgb*.9; c=mix(c,L,a*.42);
  }
  let up=F.R.w-F.cam.y; let t0=max(up,0.)/d.y; let t1=min((up+CTOP)/d.y,t0+9000.); if(t1<=0.||t0>70000.||F.U.w<=0.){return c;}
  let N=36.; let st=(t1-t0)/N; var th=1.; var L=vec3f(0.); var at_=0.; let j=ign(px); let Es=E0*T(F.R.w*.001+.6,F.sun.y);
  let ph=phM(co)*.42+.055;
  for(var k=0.;k<N;k+=1.) {
    let t=t0+(k+j)*st; let p=F.cam.xyz+d*t; let a=heap(p,true);
    if(a>.004) {
      let od=heap(p+F.sun.xyz*80.,true)*1.2+heap(p+F.sun.xyz*280.,false)*2.4+heap(p+F.sun.xyz*700.,false)*3.2;
      let h=sat((p.y-F.R.w)/CTOP);
      let S=Es*(ph*exp(-od*.95)+.070*exp(-od*.20)*(.45+.55*h))+amb[2].rgb*(.42+.55*h)+amb[3].rgb*.20*(1.-h);
      let q=exp(-a*st*.018); L+=th*S*(1.-q); at_+=th*(1.-q)*t; th*=q; if(th<.01){break;}
    }
  }
  let o=1.-th; if(o<=.003){return c;} let hz=exp(-pow(at_/o/34000.,1.5));
  return mix(c,L/o*hz+mix(c,far,.6)*(1.-hz),o*smoothstep(.008,.045,d.y));
}
// range behind range, out to the horizon, where the map has long ended
fn ranges(d:vec3f,c0:vec3f)->vec3f {
  if(d.y>.085){return c0;} var c=c0; let a=atan2(d.z,d.x)/6.2831853; let sky=skyL(normalize(vec3f(d.x,.035,d.z)));
  let Es=sunC(2000.);
  for(var k=0;k<4;k++) {
    let D=array<f32,4>(74000.,52000.,36000.,25000.)[k]; let s=f32(k);
    let r=textureSampleLevel(tZ,sW,vec2f(a*3.+s*.37,.11+s*.23),0.).g*.62
      +textureSampleLevel(tZ,sW,vec2f(a*11.+s*.61,.43+s*.17),0.).b*.26
      +(1.-abs(textureSampleLevel(tZ,sW,vec2f(a*31.+s*.21,.77+s*.31),0.).r*2.-1.))*.12;
    let top=(F.sun.w+(r-.42)*2600.-F.cam.y)/D-D/12742000.; let e=smoothstep(-.0004,.0004,top-d.y);
    if(e>0.) {
      let T_=exp(-D/21000.); let sl=textureSampleLevel(tZ,sW,vec2f(a*40.+s*.3,d.y*9.+s*.4),0.);
      let g=mix(vec3f(.035,.050,.026),vec3f(.16,.155,.15),smoothstep(.45,.75,r+.25*sl.r));
      let L=g*(Es*(.05+.22*sl.g)+amb[2].rgb*.9); c=mix(c,mix(mix(c0,sky,.5)*vec3f(.70,.80,.90),L,T_*.9),e);
    }
  }
  return c;
}
@fragment fn fs(i:V)->Out {
  let d=normalize(i.d); var c=clouds(d,skyL(d),i.p.xy); if(F.sun.w>0.){c=ranges(d,c);} let k=dot(d,F.sun.xyz);
  if(d.y>-.02){let e=acos(clamp(k,-1.,1.))/.00465;c+=sunC(F.cam.y)*(420.*smoothstep(1.35,.9,e)+3.2*exp(-e*.16));}
  let pp=F.vpP*vec4f(d,0.); let cp=F.vpN*vec4f(d,0.); return Out(vec4f(c,1.),vel(cp,pp));
}
struct W{@builtin(position) p:vec4f,@location(0) rel:vec3f,@location(1) cp:vec4f,@location(2) pp:vec4f};
// a sea of clouds, seen from above: a flat sheet at their tops, and every ray looks for itself how deep it falls between them
override DK:f32=0.;
@vertex fn vsD(@builtin(vertex_index) i:u32)->W {
  let t=i/6u; let ring=t/48u; let a=t%48u;
  let k=array<vec2u,6>(vec2u(0,0),vec2u(1,0),vec2u(1,1),vec2u(0,0),vec2u(1,1),vec2u(0,1))[i%6u];
  let r=select(12.*pow(1.42,f32(ring+k.x)),0.,ring+k.x==0u); let q=f32(a+k.y)*6.2831853/48.;
  let g=F.cam.xz+vec2f(cos(q),sin(q))*r; var o:W; o.rel=vec3f(g.x,DK+330.,g.y)-F.cam.xyz; o.p=F.vp*vec4f(o.rel,1.);
  o.cp=F.vpN*vec4f(o.rel,1.); o.pp=F.vpP*vec4f(o.rel+F.dcam.xyz,1.); return o;
}
fn puffy(p:vec2f,l:f32)->f32 {
  let q=p+vec2f(F.cam.w*3.,F.cam.w); let a=textureSampleLevel(tZ,sW,q/14000.,max(l-6.5,0.)).r;
  let b=textureSampleLevel(tZ,sW,q/5200.+.31,max(l-5.,0.)).g; let c=textureSampleLevel(tZ,sW,q/1900.+.62,max(l-3.6,0.)).b;
  let d=textureSampleLevel(tZ,sW,q/640.+.17,max(l-2.,0.)).r;
  return smoothstep(.22,.78,a*.36+b*.34+(1.-abs(c*2.-1.))*.17+(1.-abs(d*2.-1.))*.13);
}
@fragment fn fsD(i:W)->Out {
  let foot=log2(max(length(dpdx(i.rel.xz)),length(dpdy(i.rel.xz)))+1.); let v=normalize(i.rel); let st=v/max(-v.y,.03)*330./9.;
  var p=i.rel+F.cam.xyz; var h=1.; var y=1.; var w=0.;
  for(var k=0;k<9;k++){h=puffy(p.xz,foot);if(h>=y){let e=(h-y)/max(h-y+w,1e-4);p-=st*e;break;}w=y-h;p+=st;y-=1./9.;}
  let e=30.*exp2(max(foot-3.,0.)); let a=puffy(p.xz,foot);
  let n=normalize(vec3f((a-puffy(p.xz+vec2f(e,0.),foot))*330.,e,(a-puffy(p.xz+vec2f(0.,e),foot))*330.)); let g=land(p.xz,30.).x;
  let al=sat((p.y-g+(a-.4)*330.)/210.);
  if(al<fract(52.9829189*fract(dot(i.p.xy+5.588238*fract(F.cam.w*60.),vec2f(.06711056,.00583715))))){discard;}
  let Es=sunC(p.y); let co=dot(v,F.sun.xyz);
  let L=vec3f(.86)*(Es*(sat(dot(n,F.sun.xyz)*.85+.15)*.8+.10+.12*pow(sat(co),4.))/PI+ambient(n)*(.45+.55*a));
  return Out(vec4f(L,1.),vel(i.cp,i.pp));
}
`;
// ---------- trees, stones, arches
export const THINGS =
  SCENE +
  /* wgsl */ `
struct V {
  @builtin(position) p:vec4f,@location(0) rel:vec3f,@location(1) n:vec3f,@location(2) uv:vec3f,@location(3) cp:vec4f,
    @location(4) pp:vec4f,@location(5) k:vec4f
};
fn put(rel:vec3f)->V {
  var o:V; o.rel=rel; o.p=F.vp*vec4f(rel,1.); o.cp=F.vpN*vec4f(rel,1.); o.pp=F.vpP*vec4f(rel+F.dcam.xyz,1.); return o;
}
struct IT{@location(0) p:vec3f,@location(1) n:vec3f,@location(2) uv:vec2f,@location(3) a:vec4f,@location(4) b:vec4f};
const TALL=17.;
// no tree is like the next: slimmer or broader, taller or stockier, a little out of the upright. k: the tone it was given
fn build(k:f32)->vec3f{return vec3f(mix(.76,1.24,fract(k*5.31)),mix(.86,1.15,fract(k*9.73)),(fract(k*23.1)-.5)*.10);}
fn dead(k:f32,slot:f32)->bool{return select(F.shw.x,F.shw.y,slot>.5)<.5&&fract(k*17.31)>.982;}
fn odd(p:vec3f,k:f32,fir:bool)->vec3f {
  let a=atan2(p.z,p.x); let y=p.y; let m=select(1.,.55,fir);
  let r=1.+m*(.22*sin(y*7.+k*61.)+.17*sin(a*2.+k*137.+y*4.)+.13*sin(a*3.-k*83.+y*12.));
  return vec3f(p.x*r+m*.030*y*sin(y*4.+k*20.),y*(1.+m*.05*sin(a+k*47.)),p.z*r+m*.030*y*cos(y*3.4+k*33.));
}
fn isfir(slot:f32)->bool{return select(F.shw.x,F.shw.y,slot>.5)<.5;}
fn stand(i:IT)->vec3f {
  let c=cos(i.b.x); let s=sin(i.b.x); let g=build(i.b.z); var q=odd(i.p,i.b.z,isfir(i.b.y))*TALL*i.a.w*g.xyx; q.x+=q.y*g.z;
  let sw=sin(F.cam.w*1.7+i.a.x*.3+i.p.y*3.)*.012*i.p.y*i.p.y*TALL*i.a.w; q.x+=sw;
  return vec3f(q.x*c-q.z*s,q.y,q.x*s+q.z*c)+(i.a.xyz-F.cam.xyz);
}
@vertex fn vsT(i:IT)->V {
  let c=cos(i.b.x); let s=sin(i.b.x); var o=put(stand(i)); o.n=vec3f(i.n.x*c-i.n.z*s,i.n.y,i.n.x*s+i.n.z*c);
  o.uv=vec3f(i.uv,i.b.w); o.k=vec4f(i.b.z,i.p.y,length(i.p.xz),i.b.y); return o;
}
// one shape hands over to the next dot by dot. f > 0: this one is on its way out, f < 0: on its way in
fn gone(f:f32,px:vec2f)->bool{if(f==0.){return false;}let j=ign(px*1.31+vec2f(31.,7.));if(f>0.){return j>=f;}return j<1.+f;}
override LI:u32=0;
fn lightOf()->mat4x4f{if(LI==0u){return F.la;}return F.lb;}
struct S{@builtin(position) p:vec4f,@location(0) uv:vec2f,@location(1) @interpolate(flat) l:i32};
@vertex fn vsTS(i:IT)->S{return S(lightOf()*vec4f(stand(i),1.),i.uv,i32(i.b.y)*2);}
@fragment fn fsTS(i:S){let a=textureSample(tW,sW,i.uv,i.l).a;if(i.uv.x>=0.&&a<.4){discard;}}
// up: how high on the tree, 0..1. far off nobody asks for every branch: the more shade lies on the ground round a tree, the less
// light gets down between its neighbours
fn leafy(alb:vec3f,n:vec3f,rel:vec3f,ao:f32,px:vec2f,up:f32)->vec3f {
  let p=rel+F.cam.xyz; let v=normalize(-rel); var sh=shLand(p+vec3f(0.,1.,0.));
  if(sh>0.) {
    var a=shNear(rel,n*2.,px);
    if(a.y<1.) {
      let k=rim(p.xz); var D=0.; if(k>0.){D=k*textureSampleLevel(tTs,sL,p.xz/SIZE,log2(14./F.cu.x)).r;}
      if(k<1.){D+=(1.-k)*.85*outer(p.xz).x;} a.x=mix(pow(clamp(1.3-1.3*D,.02,1.),(1.-up)*(1.-up)*1.6),a.x,a.y);
    }
    sh*=a.x;
  }
  let Es=sunC(p.y); let nl=dot(n,F.sun.xyz);
  return alb*(Es*sh*(max(nl*.80+.20,0.)/PI*mix(.25,1.,ao)+vec3f(1.05,1.15,.42)*.17*pow(sat(dot(-v,F.sun.xyz)),3.)*ao)+ambient(n)
    *ao*.90);
}
fn green(k:f32,slot:f32)->vec3f {
  let sp=select(F.shw.x,F.shw.y,slot>.5); let u=fract(k*3.17);
  if(sp>2.5){return mix(vec3f(.036,.058,.026),vec3f(.066,.082,.030),k);}
  // broad leaves: some bluish, some olive, a few already turning
  if(sp>1.5) {
    return mix(mix(vec3f(.026,.050,.016),vec3f(.058,.080,.024),k),mix(vec3f(.034,.060,.030),vec3f(.078,.090,.026),step(.93,u)),
      smoothstep(.55,.95,u)*.7);
  }
  if(sp>.5){return mix(vec3f(.105,.115,.050),vec3f(.16,.135,.062),k);}
  // larches turn gold in autumn, firs do not
  let gold=step(1.-F.shw.z,fract(k*7.31));
  return mix(mix(vec3f(.020,.036,.018),vec3f(.040,.056,.024),u),vec3f(.40,.205,.035)*(.7+.5*k),gold);
}
@fragment fn fsT(i:V)->Out {
  let fine=step(1.5,i.uv.x); let t=textureSample(tW,sW,i.uv.xy-vec2f(2.*fine,0.),i32(i.k.w*2.+fine+.1));
  let bu=vec2f((-i.uv.x-1.)*2.,i.uv.y*TALL*.55); let bk=textureSample(tD,sW,bu,7).rgb; let bn=textureSample(tDn,sW,bu,7).rg*2.-1.;
  if(gone(i.uv.z,i.p.xy)){discard;} var alb:vec3f; var n=normalize(i.n);
  if(i.uv.x<0.) {
    alb=mix(vec3f(lum(bk)),bk,.7)*.62; let X=normalize(cross(vec3f(0.,1.,.01),n)); n=normalize(n+X*bn.x*.9+vec3f(0.,bn.y*.7,0.));
  }
  else {
    if(t.a<.30+.35*ign(i.p.xy)){discard;} alb=green(i.k.x,i.k.w)*(.25+1.7*t.g/max(t.a,.2));
    if(dead(i.k.x,i.k.w)){if(ign(i.p.xy*.7+floor(i.uv.xy*7.)*3.)>.34){discard;}alb=vec3f(.062,.055,.048)*(.5+t.g);}
  }
  var ao=clamp(.12+i.k.z*3.4+i.k.y*.30,.0,1.);
  if(select(F.shw.x,F.shw.y,i.k.w>.5)<.5) {
    let rr=sat(i.k.z/(.235*pow(max(1.-i.k.y,0.),.8)+.025)); ao=.10+.95*rr*sqrt(rr);
    if(i.uv.x>=0.){alb*=mix(vec3f(.80,.88,1.),vec3f(1.22,1.16,.92),rr*rr);}
  }
  ao*=mix(1.,length(i.n),step(0.,i.uv.x)); return Out(vec4f(leafy(alb,n,i.rel,ao,i.p.xy,i.k.y),1.),vel(i.cp,i.pp));
}
// far off a tree is a picture of itself, taken from one of four heights
@vertex fn vsB(@builtin(vertex_index) vi:u32,@location(3) a:vec4f,@location(4) b:vec4f)->V {
  let q=array<vec2f,6>(vec2f(-1.,-1.),vec2f(1.,-1.),vec2f(1.,1.),vec2f(-1.,-1.),vec2f(1.,1.),vec2f(-1.,1.))[vi]; let g=build(b.z);
  let c=a.xyz-F.cam.xyz+vec3f(0.,.5*TALL*a.w*g.y,0.); let t=normalize(-c); let R=normalize(cross(vec3f(0.,1.,0.),t));
  let el=asin(clamp(t.y,0.,1.)); let l=clamp(round(el/.40),0.,3.); let e=l*.40; let U=cross(t,R);
  var o=put(c+(R*q.x*.30*g.x+U*q.y*.60*mix(g.y,g.x,e*.45))*TALL*a.w); o.n=t; o.uv=vec3f(q*vec2f(.5,-.5)+.5,4.+l+4.*b.y);
  o.k=vec4f(b.z,q.y*.5+.5,b.w,b.y); return o;
}
@fragment fn fsB(i:V)->Out {
  let l=i32(round(i.uv.z)); let yy=1.-i.uv.y; let mm=select(1.,.55,isfir(i.k.w)); let kk=i.k.x; let sd=sign(i.uv.x-.5);
  let wv=1.+mm*(.20*sin(yy*7.+kk*61.)+.15*sin(sd*1.6+kk*137.+yy*4.)+.12*sin(sd*2.3-kk*83.+yy*12.));
  let uq=vec2f(.5+(i.uv.x-.5-mm*.05*yy*sin(yy*4.+kk*20.))/wv*select(1.,-1.,fract(kk*41.3)>.5),i.uv.y);
  let t=textureSampleGrad(tW,sW,clamp(uq,vec2f(.004),vec2f(.996)),l,dpdx(i.uv.xy),dpdy(i.uv.xy));
  if(gone(i.k.z,i.p.xy)||t.a<.22+.4*ign(i.p.xy)){discard;} let q=t.rgb/max(t.a,.05); let tt=normalize(i.n);
  let R=normalize(cross(vec3f(0.,1.,0.),tt)); let U=cross(tt,R); var m=vec3f(q.rg*2.-1.,0.); m.z=sqrt(max(.05,1.-dot(m.xy,m.xy)));
  let n=normalize(R*m.x+U*m.y+tt*m.z); let ao=clamp(.25+q.b*.9,.0,1.);
  var alb=green(i.k.x,i.k.w)*(.30+1.25*q.b);
  if(dead(i.k.x,i.k.w)){if(t.a<.55+.4*ign(i.p.xy+9.)){discard;}alb=vec3f(.062,.055,.048)*(.4+q.b);}
  return Out(vec4f(leafy(alb,n,i.rel+F.sun.xyz*5.,ao,i.p.xy,yy),1.),vel(i.cp,i.pp));
}
@vertex fn vsBS(@builtin(vertex_index) vi:u32,@location(3) a:vec4f,@location(4) b:vec4f)->S {
  let q=array<vec2f,6>(vec2f(-1.,-1.),vec2f(1.,-1.),vec2f(1.,1.),vec2f(-1.,-1.),vec2f(1.,1.),vec2f(-1.,1.))[vi]; let g=build(b.z);
  let c=a.xyz-F.cam.xyz+vec3f(0.,.5*TALL*a.w*g.y,0.); let R=normalize(cross(vec3f(0.,1.,0.),F.sun.xyz)); let U=cross(F.sun.xyz,R);
  return S(lightOf()*vec4f(c+(R*q.x*.30*g.x+U*q.y*.60*g.y)*TALL*a.w,1.),q*vec2f(.5,-.5)+.5,4+4*i32(b.y));
}
@fragment fn fsBS(i:S){if(textureSample(tW,sW,i.uv,i.l).a<.4){discard;}}
// a tree of the ring: always a picture, in the colour the photo has there
@vertex fn vsY(@builtin(vertex_index) vi:u32,@location(3) a:vec4f,@location(4) b:vec4f)->V {
  let q=array<vec2f,6>(vec2f(-1.,-1.),vec2f(1.,-1.),vec2f(1.,1.),vec2f(-1.,-1.),vec2f(1.,1.),vec2f(-1.,1.))[vi];
  let far=distance(a.xz,F.cam.xz); let s=TALL*a.w*F.ring.z*(1.+.22*smoothstep(2500.,8000.,far));
  let c=a.xyz-F.cam.xyz+vec3f(0.,.5*s,0.); let t=normalize(-c); let R=normalize(cross(vec3f(0.,1.,0.),t));
  let l=clamp(round(asin(clamp(t.y,0.,1.))/.40),0.,3.); let U=cross(t,R);
  var o=put(c+(R*q.x*.30+U*q.y*.60)*s); o.n=t; o.uv=vec3f(q*vec2f(.5,-.5)+.5,4.+l+4.*b.y);
  o.k=vec4f(mix(green(b.z,b.y),photoF(a.xz,vec2f(9.,0.),vec2f(0.,9.))*mix(.55,1.25,b.z),
    mix(.22,.62,smoothstep(0.,1800.,max(max(-a.x,-a.z),max(a.x,a.z)-SIZE)))),b.y);
  return o;
}
@fragment fn fsY(i:V)->Out {
  let l=i32(round(i.uv.z)); let t=textureSample(tW,sW,i.uv.xy,l); if(t.a<.22+.4*ign(i.p.xy)){discard;} let q=t.rgb/max(t.a,.05);
  let tt=normalize(i.n); let R=normalize(cross(vec3f(0.,1.,0.),tt)); let U=cross(tt,R); var m=vec3f(q.rg*2.-1.,0.);
  m.z=sqrt(max(.05,1.-dot(m.xy,m.xy))); let n=normalize(R*m.x+U*m.y+tt*m.z); let ao=clamp(.25+q.b*.9,.0,1.);
  return Out(vec4f(leafy(i.k.rgb*(.55+.9*q.b),n,i.rel,ao,i.p.xy,1.-i.uv.y),1.),vel(i.cp,i.pp));
}
// stones and arches: the rock of the walls, laid on from three sides
struct IR{@location(0) p:vec3f,@location(1) n:vec3f,@location(3) a:vec4f,@location(4) b:vec4f};
fn lie(i:IR)->vec3f {
  let c=cos(i.b.x); let s=sin(i.b.x);
  let q=i.p*i.a.w*select(vec3f(1.),vec3f(.80+.26*fract(i.b.z*7.3),.80+.26*fract(i.b.z*13.1),.80+.26*fract(i.b.z*23.9)),i.b.y<5.5);
  return vec3f(q.x*c-q.z*s,q.y,q.x*s+q.z*c)+(i.a.xyz-F.cam.xyz);
}
@vertex fn vsR(i:IR)->V {
  let c=cos(i.b.x); let s=sin(i.b.x); var o=put(lie(i)); o.n=vec3f(i.n.x*c-i.n.z*s,i.n.y,i.n.x*s+i.n.z*c); o.uv=i.p*i.a.w;
  o.k=vec4f(i.b.z,0.,0.,i.b.y); return o;
}
@vertex fn vsRS(i:IR)->@builtin(position) vec4f{return lightOf()*vec4f(lie(i),1.);}
fn tri3(l:i32,p:vec3f,n:vec3f,s:f32)->mat2x3f {
  var w=pow(abs(n),vec3f(4.)); w/=w.x+w.y+w.z; let a=textureSample(tD,sW,vec2f(p.z,-p.y)/s,l).rgb;
  let b=textureSample(tD,sW,p.xz/s,l).rgb; let c=textureSample(tD,sW,vec2f(p.x,-p.y)/s,l).rgb;
  let na=textureSample(tDn,sW,vec2f(p.z,-p.y)/s,l).rg*2.-1.; let nb=textureSample(tDn,sW,p.xz/s,l).rg*2.-1.;
  let nc=textureSample(tDn,sW,vec2f(p.x,-p.y)/s,l).rg*2.-1.;
  return mat2x3f(a*w.x+b*w.y+c*w.z,vec3f(0.,na.y,na.x)*w.x+vec3f(nb.x,0.,-nb.y)*w.y+vec3f(nc.x,nc.y,0.)*w.z);
}
@fragment fn fsR(i:V)->Out {
  let p=i.rel+F.cam.xyz; let d=length(i.rel); let v=-i.rel/d; var n=normalize(i.n); let n0=n; let big=i.k.w>5.5;
  let a=tri3(0,p,n,select(7.,17.,big)); let e=tri3(4,p,n,2.6); var alb=a[0]*mix(1.,lum(e[0])/.21,.5); let kind=i32(F.misc.y);
  if(kind==1) {
    let zz=textureSampleLevel(tZ,sW,p.xz/310.,0.); let y=p.y+(zz.r-.5)*16.;
    let bn=textureSampleLevel(tZ,sW,vec2f(.13,y/170.),0.).r; let b2=textureSampleLevel(tZ,sW,vec2f(.71,y/41.),0.).g;
    var bc=mix(vec3f(.60,.235,.105),vec3f(.80,.53,.33),smoothstep(.45,.72,bn));
    bc=mix(bc,vec3f(.33,.125,.075),smoothstep(.56,.78,b2)*.75); alb=mix(alb,bc*(.35+1.7*lum(alb)),.72);
  }
  else {
    alb=mix(vec3f(lum(alb)),alb,.55)*F.tint.rgb*select(vec3f(.62,.59,.56),vec3f(.42,.42,.43),kind==2)*(.75+.5*i.k.x);
    if(kind==3){let ph=photoL(p.xz,9.);alb=mix(vec3f(lum(ph)),ph,.5)*clamp(lum(alb)/.12,.45,1.7);}
  }
  if(F.misc.w<9000.) {
    let sn=smoothstep(F.misc.w-100.,F.misc.w+200.,p.y)*smoothstep(.55,.75,n.y+a[1].y*.2); alb=mix(alb,vec3f(.86,.885,.93),sn);
  }
  n=normalize(n+a[1]*.9+e[1]*.5); var sh=shLand(p+vec3f(0.,select(.6,14.,big),0.)); if(sh>0.){sh*=shOwn(i.rel,n0,i.p.xy);}
  let Es=sunC(p.y);
  let L=alb*(Es*sh*max(dot(n,F.sun.xyz),0.)/PI+ambient(n)*mix(.45,1.,sat(n0.y*.5+.6)))+Es*sh*ggx(n,v,F.sun.xyz,.8,.035);
  return Out(vec4f(L,1.),vel(i.cp,i.pp));
}
@vertex fn vsAll(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
  return vec4f(f32(i&1u)*4.-1.,f32(i>>1u)*4.-1.,0.,1.);
}
// the shade of everything that stands on the inner square, painted once, piece by piece: every dot of the ground asks a shadow
// map of the piece
@fragment fn fsAll(@builtin(position) q:vec4f)->@location(0) vec4f {
  let g=q.xy*F.cu.x; let n=nor(g,0.); let p=vec3f(g.x,lay(g).x,g.y)+vec3f(n.x,sqrt(max(.02,1.-n.x*n.x-n.y*n.y)),n.y)*.4;
  let b=(F.lb*vec4f(p-F.cam.xyz,1.)).xyz; var s=0.;
  for(var i=0;i<9;i++) {
    let o=(vec2f(f32(i%3),f32(i/3))-1.)*F.cu.y; s+=textureSampleCompareLevel(tSh,sC,b.xy*vec2f(.5,-.5)+.5+o,1,b.z-.0003);
  }
  return vec4f(1.-s/9.);
}
// taking the pictures of a tree
struct P{@builtin(position) p:vec4f,@location(0) uv:vec2f,@location(1) n:vec3f,@location(2) q:vec3f};
// stones that lie about round the camera, wherever no grass grows
override GN:i32=100; override GS:f32=1.15;
@vertex fn vsG(@location(0) p:vec3f,@location(1) n:vec3f,@builtin(instance_index) ii:u32)->V {
  var o:V; o.p=vec4f(0.,0.,-1.,1.); let cell=vec2i(floor(F.cam.xz/GS))+vec2i(i32(ii)%GN-GN/2,i32(ii)/GN-GN/2);
  let h=vec4f(h3(vec3i(cell,1)),h3(vec3i(cell,2)),h3(vec3i(cell,3)),h3(vec3i(cell,4))); let g=(vec2f(cell)+h.xy)*GS;
  let R=f32(GN)*GS*.5; let dh=distance(g,F.cam.xz); if(dh>R||distance(g,F.net.zw)<30.){return o;}
  let n2=nor(g,0.); let ny=sqrt(max(.02,1.-n2.x*n2.x-n2.y*n2.y)); if(ny<.52){return o;} var q=vec3f(g.x,land(g,.3).x,g.y);
  let kind=i32(F.misc.y); if(q.y<F.misc.z+.3){return o;} let cv=textureSampleLevel(tC,sL,(g/CELL+.5)/FINE,0.);
  var w=.55*(1.-.96*grassy(q,ny)); if(kind==3){w*=1.-cv.g;}
  if(F.misc.w<9000.){w*=1.-smoothstep(F.misc.w-260.,F.misc.w+160.,q.y)*smoothstep(.55,.72,ny);} if(h.z>w){return o;}
  let N=vec3f(n2.x,ny,n2.y); q+=N*(bump4(q,ny).x+micro(q,ny).x*(1.-smoothstep(44.,72.,distance(q,F.cam.xyz))));
  let s=mix(.035,.42,pow(h.w,7.))*(1.-smoothstep(R*.7,R,dh))*(.8+.4*h.x); let c=cos(h.z*40.); let sn=sin(h.z*40.);
  let f3=vec3f(.65+.7*fract(h.y*13.7),.45+.6*fract(h.x*29.3),.65+.7*fract(h.w*57.1)); let pq=p*f3;
  let r=vec3f(pq.x*c-pq.z*sn,pq.y,pq.x*sn+pq.z*c); o=put(q+r*s-F.cam.xyz); o.n=vec3f(n.x*c-n.z*sn,n.y,n.x*sn+n.z*c); o.uv=p*s;
  o.k=vec4f(h.y,0.,0.,2.); return o;
}
struct Shot{m:mat4x4f,n:mat4x4f}; @group(1) @binding(0) var<uniform> shot:Shot;
@vertex fn vsP(@location(0) p:vec3f,@location(1) n:vec3f,@location(2) uv:vec2f)->P {
  return P(shot.m*vec4f(p,1.),uv,(shot.n*vec4f(n,0.)).xyz,p);
}
@fragment fn fsP(i:P)->@location(0) vec4f {
  var g=.35; let fine=step(1.5,i.uv.x); let t=textureSample(tW,sW,i.uv-vec2f(2.*fine,0.),i32(fine+.1));
  if(i.uv.x>=0.){if(t.a<.42){discard;}g=t.g/max(t.a,.2);} let n=normalize(i.n);
  return vec4f(n.xy*.5+.5,clamp((.12+g*.7+length(i.q.xz)*1.6+i.q.y*.12)*length(i.n),0.,1.),1.);
}
`;
// ---------- the pilots. the parachute has its own file (chute.js)
export const PILOT =
  SCENE +
  /* wgsl */ `
struct Who{b:array<mat4x4f,11>,o:array<mat4x4f,11>,a:vec4f,c:vec4f,d:array<vec4f,10>};
// bones now and a picture ago. a: flutter, air in the suit, colours, seconds. c: how loose the arm wings hang, how far the feet
// are pulled up. d: the suit (suit.js)
@group(1) @binding(0) var<storage,read> W:array<Who,2>;
` +
  SUIT_WGSL;
// ---------- smoke, dust, snow in the air
export const PUFF =
  SCENE +
  /* wgsl */ `
@group(1) @binding(0) var tDp:texture_depth_2d;
struct V {
  @builtin(position) p:vec4f,@location(0) q:vec2f,@location(1) c:vec4f,@location(2) rel:vec3f,
    @location(3) @interpolate(flat) k:f32,@location(4) @interpolate(flat) s:f32
};
// a: place and size, b: way it goes in one shutter time and kind, c: colour and strength
@vertex fn vs(@builtin(vertex_index) vi:u32,@location(0) a:vec4f,@location(1) b:vec4f,@location(2) c:vec4f)->V {
  let q=array<vec2f,6>(vec2f(-1.,-1.),vec2f(1.,-1.),vec2f(1.,1.),vec2f(-1.,-1.),vec2f(1.,1.),vec2f(-1.,1.))[vi];
  let v=normalize(-a.xyz); var R=normalize(F.R.xyz); var U=cross(v,R); var l=0.;
  let side=b.xyz-dot(b.xyz,v)*v; l=length(side); var ax=a.w; if(l>a.w*.4){R=side/l;U=cross(v,R);ax=a.w+l;}
  let rel=a.xyz+R*q.x*ax+U*q.y*a.w; var o:V; o.rel=rel; o.p=F.vp*vec4f(rel,1.); o.q=q; o.c=vec4f(c.rgb,c.a*a.w/ax); o.k=b.w;
  o.s=a.w; return o;
}
@fragment fn fs(i:V)->@location(0) vec4f {
  let r=dot(i.q,i.q); if(r>1.){discard;} let z=textureLoad(tDp,vec2i(i.p.xy),0); let w=1./i.p.w; let gap=.12/max(z,1e-6)-w;
  let soft=sat(gap/max(i.s,.05)*1.2)*smoothstep(.3,1.6,w); let p=i.rel+F.cam.xyz; var a=i.c.a*soft; let v=normalize(-i.rel);
  let Es=sunC(p.y)*shLand(p);
  if(i.k<.5) {
    let t=textureSampleLevel(tZ,sW,i.q*.13+i.c.rg*3.+p.xz*.02,0.); a*=pow(1.-r,1.4)*(.45+1.1*t.r*t.g*2.);
    let co=dot(-v,F.sun.xyz); let n=normalize(vec3f(0.,.3,0.)+v+normalize(F.R.xyz)*i.q.x+normalize(F.U.xyz)*i.q.y);
    let L=i.c.rgb*(Es*(.10+.14*max(dot(n,F.sun.xyz),0.)+phM(co)*.55)+ambient(n)*.9); return vec4f(L*a,a);
  }
  a*=1.-r; return vec4f(i.c.rgb*(Es*(.12+phM(dot(-v,F.sun.xyz))*1.4)+amb[2].rgb)*a,a*.6);
}
`;
// ---------- the moving air: thin lines that drift with it. gold where it rises, blue violet where it sinks. see streaks.js
export const AIRFLOW =
  SCENE +
  /* wgsl */ `
@group(1) @binding(0) var tDp:texture_depth_2d; @group(1) @binding(1) var<storage,read> A:array<vec4f>;
const KN=10u; const SEG=8u;
struct V{@builtin(position) p:vec4f,@location(0) q:vec2f,@location(1) c:vec4f,@location(2) @interpolate(flat) s:f32};
fn at(o:u32,t:f32)->vec4f {
  let x=clamp(t,0.,1.)*f32(KN-1u); let i=min(u32(x),KN-2u); let f=x-f32(i); let a=A[o+max(i,1u)-1u]; let b=A[o+i];
  let c=A[o+i+1u]; let d=A[o+min(i+2u,KN-1u)]; return b+.5*f*((c-a)+f*((2.*a-5.*b+4.*c-d)+f*(3.*(b-c)+d-a)));
}
// A[0]: now, share of the lines that shows, strength, lines that are near ones. straight ahead they are fainter, the way has to
// stay clear
@vertex fn vs(@builtin(vertex_index) vi:u32,@builtin(instance_index) ii:u32)->V {
  var v:V; v.p=vec4f(2.,2.,2.,1.); let o=1u+ii*(KN+1u); let h=A[o]; let age=A[0].x-h.x;
  if(h.w<=0.||age<=0.||age>h.y+h.z||fract(f32(ii)*.61803)>A[0].y*select(A[0].y,1.,ii>=u32(A[0].w))){return v;}
  let e=array<vec2u,6>(vec2u(0,0),vec2u(0,1),vec2u(1,1),vec2u(0,0),vec2u(1,1),vec2u(1,0))[vi%6u]; let s=f32(vi/6u+e.x)/f32(SEG);
  let side=f32(e.y)*2.-1.; let t=clamp(age-h.z*(1.-s),0.,h.y)/h.y; let q=at(o+1u,t); let rel=q.xyz-F.cam.xyz; let d=length(rel);
  let g=at(o+1u,t+.02).xyz-at(o+1u,t-.02).xyz; let far=ii>=u32(A[0].w); let px=2.*length(F.U.xyz)*F.res.w*d;
  let w0=select(.018,.70,far); let w=max(w0,px*select(.62,.85,far))*(.25+.75*sin(PI*pow(s,1.5))); let n=cross(normalize(rel),g);
  let l=length(n); if(l<1e-6){return v;}
  let r=rel+n/l*side*w; v.p=F.vpN*vec4f(r,1.); v.q=vec2f(s,side); v.s=w; let up=q.w;
  let k=smoothstep(.15,2.6,abs(up)*select(1.7,1.,up>0.));
  var c=mix(vec3f(.86,.90,.95),select(vec3f(.40,.34,1.),vec3f(1.,.69,.14),up>0.),smoothstep(.12,.9,abs(up)));
  var a=h.w*A[0].z*(.10+.90*k)*smoothstep(0.,.35,s)*(1.-smoothstep(.93,1.,s)*.6);
  if(far) {
    a*=smoothstep(230.,520.,d)*min(1.,1.5*exp(-d/2600.))*smoothstep(3300.,2700.,d)*smoothstep(0.,4.,age)
      *smoothstep(0.,6.,h.y+h.z-age);
  }
  else {
    a*=smoothstep(16.,70.,d)*smoothstep(310.,190.,d)*mix(.30,1.,smoothstep(.995,.90,dot(rel/d,F.F.xyz)))*smoothstep(0.,.8,age);
  }
  v.c=vec4f(c*(lum(sunC(rel.y+F.cam.y))*.17+lum(amb[2].rgb)*1.6),a); return v;
}
@fragment fn fs(i:V)->@location(0) vec4f {
  let z=textureLoad(tDp,vec2i(i.p.xy),0); let gap=.12/max(z,1e-6)-1./i.p.w; let a=i.c.a*(1.-i.q.y*i.q.y)*sat(gap/(1.+i.s*2.));
  if(a<.003){discard;} return vec4f(i.c.rgb*a,a);
}
`;
// ---------- the flight path: the chosen line as a narrow band in the air (way.js), orange with a light border like the cloth at
// the landing place, so that it can be seen on snow, rock, meadow and sky. it glows a little when he is on it, and the next 300 m
// are the brightest
export const WAY =
  SCENE +
  /* wgsl */ `
@group(1) @binding(0) var tDp:texture_depth_2d; @group(1) @binding(1) var<storage,read> A:array<vec4f>;
struct V {
  @builtin(position) p:vec4f,@location(0) q:vec2f,@location(1) c:vec4f,@location(2) @interpolate(flat) l:f32,@location(3) h:f32
};
// ii 0: the line, 1: the piece that leads to it. the far end is drawn first. never thinner than a fifth of a degree to each side,
// however many dots the picture has. h: how much of it shows through what is in front
@vertex fn vs(@builtin(vertex_index) vi:u32,@builtin(instance_index) ii:u32)->V {
  var v:V; v.p=vec4f(2.,2.,2.,1.); let n=u32(A[ii].x); let o=select(2u+24u,2u,ii==1u);
  let e=array<vec2u,6>(vec2u(0,0),vec2u(0,1),vec2u(1,1),vec2u(0,0),vec2u(1,1),vec2u(1,0))[vi%6u]; if(vi/6u+1u>=n){return v;}
  let i=n-1u-vi/6u-e.x; let q=A[o+i]; let rel=q.xyz-F.cam.xyz; let d=length(rel);
  let g=A[o+min(i+1u,n-1u)].xyz-A[o+max(i,1u)-1u].xyz; let m=cross(rel/d,g/max(length(g),1e-4)); let l=max(length(m),1e-4);
  let side=f32(e.y)*2.-1.;
  let next=max(smoothstep(430.,250.,q.w-A[0].y),f32(ii));
  let w=max(.80+.25*next,d*max(2.*length(F.U.xyz)*F.res.w*2.7,.0036))*select(1.,mix(.25,1.,smoothstep(0.,.5,q.w)),ii==1u);
  v.p=F.vpN*vec4f(rel+m/l*side*w,1.); v.q=vec2f(q.w,side);
  var a=smoothstep(16.,select(75.,45.,ii==1u),d)*mix(1.,.62,smoothstep(700.,4200.,d))*A[0].w;
  let c=mix(vec3f(.86,.11,.008),vec3f(1.,.22,.02),max(A[0].z,.6*next))*(1.+.3*next);
  v.h=mix(.34,.52,next)*smoothstep(3600.,1200.,d);
  if(ii==1u){a*=A[1].y*smoothstep(0.,.3,q.w)*smoothstep(1.,.8,q.w);}
  else {
    let s=q.w-A[0].y; let past=A[1].w;
    a*=mix(.2,1.,smoothstep(-10.,45.,s))*mix(mix(1.,.32,smoothstep(-10.,60.,q.w-A[1].z)),
      mix(.26,1.,smoothstep(-10.,60.,q.w-A[1].z)),past);
  }
  v.l=lum(sunC(rel.y+F.cam.y))*.17+lum(amb[2].rgb)*1.6; v.c=vec4f(c*v.l,a); return v;
}
// a slow swell along it shows how fast it goes by. behind rock and trees it goes on as faint dashes, as hidden lines do on a map,
// but never through what is close, like the pilot
@fragment fn fs(i:V)->@location(0) vec4f {
  let x=abs(i.q.y); let core=smoothstep(.56,.36,x); let rim=smoothstep(.86,.70,x)*(1.-core); let edge=smoothstep(1.,.7,x)*.35;
  let k=smoothstep(.45,.12,fwidth(i.q.x)/26.); let z=textureLoad(tDp,vec2i(i.p.xy),0); let w=.12/max(z,1e-6);
  let o=cos(i.q.x*.2417);
  let a=i.c.a*select(i.h*smoothstep(7.,16.,w)*mix(.5,smoothstep(-.35,.15,o),k),.84+.16*k*o,w>1./i.p.w);
  let m=max(core*.95+rim*.8,edge); if(a*m<.003){discard;} return vec4f((i.c.rgb*core+vec3f(1.,.90,.74)*i.l*rim*.8)*a,a*m);
}
`;
// ---------- the air between here and there: haze, mist in the valleys, and the shadows of the mountains in both
export const HAZE =
  SCENE +
  /* wgsl */ `
@group(1) @binding(0) var tDp:texture_depth_2d; @group(1) @binding(1) var tV:texture_2d<f32>;
@group(2) @binding(0) var tL:texture_3d<f32>; @group(2) @binding(1) var<uniform> bk:array<vec4f,41>;
struct V{@builtin(position) p:vec4f,@location(0) q:vec2f};
@vertex fn vs(@builtin(vertex_index) i:u32)->V{let q=vec2f(f32(i&1u)*4.-1.,f32(i>>1u)*4.-1.);return V(vec4f(q,0.,1.),q);}
// banks of cloud below and beside: lumps, flat underneath, torn at the edges. how thick lump k is at p
fn lump(p:vec3f,k:i32,fine:bool)->f32 {
  let a=bk[k*2+1]; let b=bk[k*2+2]; let r=p-a.xyz;
  let q=vec3f((r.x*b.z+r.z*b.w)/b.x,r.y/a.w*select(1.,1.8,r.y<0.),(r.z*b.z-r.x*b.w)/b.y); let e=1.-dot(q,q); if(e<=0.){return 0.;}
  let w=p*vec3f(1.,1.25,1.)+vec3f(F.cam.w*2.6,0.,F.cam.w*1.1); let l0=textureSampleLevel(tL,sW,w/2300.,0.);
  var l=l0.r*.44+l0.g*.22; if(fine){let l1=textureSampleLevel(tL,sW,w/610.+.3,0.);l+=l1.g*.26+l1.b*.12;} else{l+=.19;}
  return sat((l-(1.-min(e*1.5,1.))*.40-.41)*5.5);
}
// colour of lump k along the ray and how much shines through, w. at: how far off it is
struct Bank{c:vec3f,th:f32,at_:f32};
fn bank(d:vec3f,D:f32,k:i32,j:f32,co:f32)->Bank {
  var o=Bank(vec3f(0.),1.,0.); let a=bk[k*2+1]; let b=bk[k*2+2]; let r=F.cam.xyz-a.xyz;
  let O=vec3f((r.x*b.z+r.z*b.w)/b.x,r.y/a.w,(r.z*b.z-r.x*b.w)/b.y);
  let V=vec3f((d.x*b.z+d.z*b.w)/b.x,d.y/a.w,(d.z*b.z-d.x*b.w)/b.y); let A=dot(V,V); let B=dot(O,V); let C=B*B-A*(dot(O,O)-1.);
  if(C<=0.){return o;} let q=sqrt(C); let t0=max((-B-q)/A,0.); let t1=min((-B+q)/A,D); if(t1<=t0){return o;}
  let N=14.; let st=(t1-t0)/N; let ph=mix(hg(co,.72),hg(co,.1),.45)*.75+.050; var W=0.;
  for(var i=0.;i<N;i+=1.) {
    let t=t0+(i+j)*st; let p=F.cam.xyz+d*t; var x=lump(p,k,true); if(x<.003){continue;}
    x*=smoothstep(-4.,55.,p.y-lay(p.xz).x)*mix(.10,1.,smoothstep(30.,520.,t));
    let od=lump(p+F.sun.xyz*60.,k,true)*1.2+lump(p+F.sun.xyz*190.,k,false)*2.6; let h=sat((p.y-a.y)/a.w*.5+.5);
    let S=E0*T(p.y*.001,F.sun.y)*shLand(p+vec3f(0.,30.,0.))*(ph*exp(-od*1.1)+.062*exp(-od*.25)*(.3+.7*h))+amb[2].rgb*(.30+.60*h)
      +amb[3].rgb*.15*(1.-h);
    let e=exp(-x*st*.0075); let w=o.th*(1.-e); o.c+=w*S; W+=w; o.at_+=w*t; o.th*=e; if(o.th<.02){break;}
  }
  o.at_/=max(W,1e-4); return o;
}
@fragment fn fs(i:V)->@location(0) vec4f {
  let uv=i.q*vec2f(.5,-.5)+.5; let z=textureLoad(tDp,vec2i(uv*F.res.xy),0); let sky=z<=0.;
  let w=select(.12/max(z,1e-7),26000.,sky); let ray=F.F.xyz+F.R.xyz*i.q.x+F.U.xyz*i.q.y; let l=length(ray); let d=ray/l;
  let D=min(w*l,45000.); let j=ign(i.p.xy); let co=dot(d,F.sun.xyz); let pR=phR(co); let pM=phM(co);
  let pF=mix(hg(co,.72),hg(co,.1),.4);
  var L=vec3f(0.); var th=1.; var t0=0.; var Lk:array<vec4f,23>; Lk[0]=vec4f(0.,0.,0.,1.); let N=22.;
  for(var k=0.;k<N;k+=1.) {
    let e=(k+1.)/N; let t1=D*e*e; let dt=t1-t0; let t=t0+dt*j; t0=t1; let p=F.cam.xyz+d*t; let h=max(p.y*.001,0.);
    let m=med(h,F.fog.w); let sh=shLand(p); let g=lay(p.xz).x;
    // mist: thickest over low ground, in slow banks
    let bk=textureSampleLevel(tZ,sW,p.xz/2700.+F.cam.w*.0006,0.).r
      *textureSampleLevel(tZ,sW,p.xz/900.-F.cam.w*.0011+p.y/1500.,0.).g*3.2;
    let fg=F.fog.x*(exp(-max(p.y-F.fog.z,0.)/F.fog.y)*bk+.035*exp(-max(p.y-F.fog.z,0.)/900.));
    let mu=F.sun.y; let Ts=T(h,mu)*E0; let ms=Ms(h,mu)*E0; var S:vec3f; var ex:f32; if(sky){S=Ts*sh*fg*pF+ms*fg*1.3;ex=fg;}
    else{S=Ts*sh*(m.ray*pR+m.mie*pM+fg*pF)+ms*(m.ray+m.mie+fg*1.3);ex=lum(m.ext)+fg;}
    let q=exp(-ex*dt*.001); L+=th*S*(1.-q)/max(ex,1e-6); th*=q; Lk[i32(k)+1]=vec4f(L,th);
  }
  // the banks, from the farthest to the nearest, each with the air in front of it
  let nb=i32(bk[0].x);
  for(var k=0;k<nb;k++) {
    let b=bank(d,D,k,j,co);
    if(b.th<.999) {
      let e=min(sqrt(b.at_/D)*N,N-.001); let u=i32(e); let f=mix(Lk[u],Lk[u+1],e-f32(u)); var fr=f;
      if(sky){let x=exp(-b.at_/26000.);fr=vec4f(f.rgb+skyL(normalize(vec3f(d.x,.03,d.z)))*(1.-x),f.a*x);}
      L=fr.rgb*(1.-b.th)+fr.a*b.c+L*b.th; th*=b.th;
    }
  }
  // the eye takes the violet out of distant shade
  return vec4f(mix(vec3f(lum(L)),L,.90)*vec3f(.93,1.,.99),th);
}
@fragment fn up(i:V)->@location(0) vec4f {
  let P=vec2i(i.p.xy); let z=textureLoad(tDp,P,0); let N=vec2f(textureDimensions(tV)); let q=i.p.xy*F.res.zw*N-.5; let b=floor(q);
  let f=q-b; var s=vec4f(0.); var ws=0.;
  for(var k=0;k<4;k++) {
    let o=vec2f(f32(k&1),f32(k>>1)); let c=clamp(b+o,vec2f(0.),N-1.); let w0=mix(1.-f,f,o);
    let zc=textureLoad(tDp,vec2i((c+.5)/N*F.res.xy),0); let w=w0.x*w0.y/(.001+abs(log2((zc+1e-6)/(z+1e-6))))+1e-6;
    s+=w*textureLoad(tV,vec2i(c),0); ws+=w;
  }
  return s/ws;
}
`;
// ---------- what the camera makes of it
export const POST =
  FRAME +
  /* wgsl */ `
@group(0) @binding(1) var s:sampler; @group(0) @binding(2) var a:texture_2d<f32>; @group(0) @binding(3) var b:texture_2d<f32>;
@group(0) @binding(4) var c_:texture_2d<f32>; @group(0) @binding(5) var z:texture_depth_2d;
struct V{@builtin(position) p:vec4f,@location(0) uv:vec2f};
@vertex fn vs(@builtin(vertex_index) i:u32)->V {
  let q=vec2f(f32(i&1u)*4.-1.,f32(i>>1u)*4.-1.); return V(vec4f(q,0.,1.),q*vec2f(.5,-.5)+.5);
}
fn sq(c:vec3f)->vec3f{return c/(1.+lum(c));} fn un(c:vec3f)->vec3f{return c/max(1.-lum(c),1e-3);}
// steady: this picture and the ones before it. a new, b old, c_ how things moved
fn cub(t:texture_2d<f32>,uv:vec2f)->vec3f {
  let r=vec2f(textureDimensions(t)); let p=uv*r; let q=floor(p-.5)+.5; let f=p-q; let w0=f*(-.5+f*(1.-.5*f));
  let w1=1.+f*f*(-2.5+1.5*f); let w2=f*(.5+f*(2.-1.5*f)); let w3=f*f*(-.5+.5*f); let w12=w1+w2; let t0=(q-1.)/r; let t3=(q+2.)/r;
  let tm=(q+w2/w12)/r; var o=vec4f(0.);
  o+=vec4f(textureSampleLevel(t,s,vec2f(tm.x,t0.y),0.).rgb,1.)*w12.x*w0.y;
  o+=vec4f(textureSampleLevel(t,s,vec2f(t0.x,tm.y),0.).rgb,1.)*w0.x*w12.y;
  o+=vec4f(textureSampleLevel(t,s,tm,0.).rgb,1.)*w12.x*w12.y;
  o+=vec4f(textureSampleLevel(t,s,vec2f(t3.x,tm.y),0.).rgb,1.)*w3.x*w12.y;
  o+=vec4f(textureSampleLevel(t,s,vec2f(tm.x,t3.y),0.).rgb,1.)*w12.x*w3.y; return max(o.rgb/o.a,vec3f(0.));
}
@fragment fn taa(i:V)->@location(0) vec4f {
  let P=vec2i(i.p.xy); let M=vec2i(textureDimensions(a))-1; var m1=vec3f(0.); var m2=vec3f(0.); var cur=vec3f(0.); var wc=0.;
  var zb=-1.; var zp=P;
  for(var y=-1;y<=1;y++) {
    for(var x=-1;x<=1;x++) {
      let q=clamp(P+vec2i(x,y),vec2i(0),M); let k=sq(max(textureLoad(a,q,0).rgb,vec3f(0.))); m1+=k; m2+=k*k;
      let o=vec2f(f32(x),f32(y))-F.post.xy; let w=exp(-2.3*dot(o,o)); cur+=k*w; wc+=w; let d=textureLoad(z,q,0);
      if(d>zb){zb=d;zp=q;}
    }
  }
  cur/=wc; m1/=9.; m2/=9.; let sd=sqrt(max(m2-m1*m1,vec3f(0.))); let v=textureLoad(c_,zp,0).xy; let uv=i.uv-v;
  if(F.dcam.w<0.||any(uv<vec2f(0.))||any(uv>vec2f(1.))){return vec4f(un(cur),1.);} var h=sq(cub(b,uv)); let lo=m1-sd*1.15;
  let hi=m1+sd*1.15; let ct=(lo+hi)*.5; let ex=(hi-lo)*.5+1e-5; let dv=abs(h-ct)/ex; let mx=max(dv.x,max(dv.y,dv.z));
  if(mx>1.){h=ct+(h-ct)/mx;}
  let sp=length(v*F.res.xy); return vec4f(un(mix(h,cur,mix(.075,.16,sat(sp/22.)))),1.);
}
// the shutter stays open for a while: everything is drawn out along the way it moves, only what moves with the camera stays
// sharp. a picture, c_ movement
fn lz(p:vec2i)->f32{return .12/max(textureLoad(z,p,0),1e-6);}
// how far a point without end has moved in the picture: that is the turning alone. nine tenths of it are left out, or every bank
// would wipe out the mountains
fn turned(uv:vec2f)->vec2f {
  let q=vec2f(uv.x*2.-1.,1.-uv.y*2.); let a=F.vpP*vec4f(F.F.xyz+F.R.xyz*q.x+F.U.xyz*q.y,0.);
  return uv-(a.xy/a.w*vec2f(.5,-.5)+.5);
}
fn drawn(p:vec2i,tn:vec2f)->vec2f{let a=textureLoad(c_,p,0).xy;let b=a-tn*.9;return select(a,b,dot(b,b)<dot(a,a));}
@fragment fn blur(i:V)->@location(0) vec4f {
  let P=vec2i(i.p.xy); let c0=textureLoad(a,P,0).rgb; let z0=lz(P); let as_=vec2f(F.res.x*F.res.w,1.); let rd=i.uv-F.post.zw;
  let e=length(rd*as_);
  // toward the rim the streaks grow, more than a real shutter would make them
  let k=F.look.x*(1.+F.look.y*smoothstep(.12,.75,e)*1.5*(1.-smoothstep(20.,130.,z0))); let tn=turned(i.uv); var v=drawn(P,tn)*k;
  let mv=.06; let l=length(v*as_); if(l>mv){v*=mv/l;}
  // somebody still in front of a rushing slope: his outline takes no part in the streaks behind him
  let px=length(v*F.res.xy); if(px<.7){return vec4f(c0,1.);} let j=ign(i.p.xy)-.5; var s_=vec3f(0.); var w=0.;
  let n=f32(clamp(i32(px*.8),6,20));
  for(var q=0.;q<n;q+=1.) {
    let t=(q+.5+j)/n-.5; let uv=i.uv+v*t; let Q=clamp(vec2i(uv*F.res.xy),vec2i(0),vec2i(F.res.xy)-1); let zq=lz(Q);
    let vq=length(drawn(Q,tn)*k*F.res.xy); var g=1.; if(zq<z0*.93-.3){g=sat(vq/px*1.6-.55);}
    let smp=textureSampleLevel(a,s,uv,0.).rgb; s_+=sq(smp)*g; w+=g;
  }
  if(w<.5){return vec4f(c0,1.);} return vec4f(un(s_/w),1.);
}
@fragment fn down(i:V)->@location(0) vec4f {
  let e=1./vec2f(textureDimensions(a)); var c=vec3f(0.);
  for(var k=0;k<4;k++) {
    let o=(vec2f(f32(k&1),f32(k>>1))*2.-1.)*e; let t=min(textureSampleLevel(a,s,i.uv+o,0.).rgb,vec3f(160.)); c+=t/(1.+lum(t)*.06);
  }
  c*=.25; return vec4f(c/max(1.-lum(c)*.06,.05),1.);
}
@fragment fn up(i:V)->@location(0) vec4f {
  let e=1./vec2f(textureDimensions(b)); var c=vec3f(0.);
  for(var y=-1;y<=1;y++) {
    for(var x=-1;x<=1;x++){c+=textureSampleLevel(b,s,i.uv+vec2f(f32(x),f32(y))*e,0.).rgb*f32((2-abs(x))*(2-abs(y)))/16.;}
  }
  return vec4f(mix(textureSampleLevel(a,s,i.uv,0.).rgb,c,.62),1.);
}
// how bright it all is. the eye takes a moment to follow. a small picture, b what it was
@fragment fn meter(i:V)->@location(0) vec4f {
  var l=0.; var w=0.;
  for(var y=0;y<8;y++) {
    for(var x=0;x<12;x++) {
      let u=(vec2f(f32(x),f32(y))+.5)/vec2f(12.,8.); let k=.35+smoothstep(.7,.1,length(u-vec2f(.5,.55)));
      l+=k*log2(clamp(lum(textureSampleLevel(a,s,u,0.).rgb),.01,30.)); w+=k;
    }
  }
  let g=exp2(l/w); let e=clamp(.20/g*pow(g/.9,.22),.05,1.6); let p=textureLoad(b,vec2i(0),0).x;
  if(F.dcam.w<0.||!(p>.001&&p<50.)){return vec4f(e);}
  return vec4f(exp2(mix(log2(p),log2(e),1.-exp(-abs(F.dcam.w)*select(1.3,2.6,e<p)))));
}
// tone curve after T. Lottes and others (AgX), with a little more colour in it
fn agx(c0:vec3f)->vec3f {
  let m=mat3x3f(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,
    .0792237451477643,.0791661274605434,.879142973793104);
  var c=m*max(c0,vec3f(1e-7)); c=clamp((log2(max(c,vec3f(1e-10)))+12.47393)/16.5,vec3f(0.),vec3f(1.)); let x2=c*c; let x4=x2*x2;
  c=15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+.4298*x2+.1191*c-.00232;
  let l=lum(c); c=pow(max(c,vec3f(0.)),vec3f(1.33,1.35,1.37))*1.06; c=mix(vec3f(lum(c)),c,1.27);
  let n=mat3x3f(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,
    -.0990297440797205,-.0989611768448433,1.15107367264116);
  return clamp(n*c,vec3f(0.),vec3f(1.));
}
fn sunSeen()->vec3f {
  let S=F.vpN*vec4f(F.sun.xyz,0.); if(S.w<=0.){return vec3f(0.);} let q=S.xy/S.w*vec2f(.5,-.5)+.5; var n=0.;
  for(var k=0;k<25;k++) {
    let u=q+(vec2f(f32(k%5),f32(k/5))-2.)*vec2f(.0016*F.res.w*F.res.x*0.+.0016,.0024);
    if(all(u>vec2f(0.))&&all(u<vec2f(1.))&&textureLoad(z,vec2i(u*F.res.xy),0)<=0.){n+=.04;}
  }
  return vec3f(q,n);
}
@fragment fn comp(i:V)->@location(0) vec4f {
  let as_=F.res.x*F.res.w; let d=(i.uv-.5)*vec2f(as_,1.); let r2=dot(d,d); let k=(1.+.045*r2)/(1.+.045*(as_*as_*.25+.25));
  let uv=.5+(i.uv-.5)*k; let ca=(uv-.5)*r2*.0022; let e=F.res.zw;
  let m=textureSampleLevel(a,s,uv,0.).rgb; var c=vec3f(textureSampleLevel(a,s,uv+ca,0.).r,m.g,textureSampleLevel(a,s,uv-ca,0.).b);
  // a little sharper than the lens
  let n0=textureSampleLevel(a,s,uv+vec2f(e.x,0.),0.).rgb+textureSampleLevel(a,s,uv-vec2f(e.x,0.),0.).rgb
    +textureSampleLevel(a,s,uv+vec2f(0.,e.y),0.).rgb+textureSampleLevel(a,s,uv-vec2f(0.,e.y),0.).rgb;
  let l0=lum(sq(m)); let l1=lum(sq(n0*.25)); c*=clamp(1.+(l0-l1)*1.15/max(l0,.02),.72,1.38);
  let bl=textureSampleLevel(b,s,uv,0.).rgb; c=mix(c,bl,.075);
  let S=sunSeen();
  if(S.z>0.) {
    let q=(uv-S.xy)*vec2f(as_,1.); let l=length(q); let an=atan2(q.y,q.x); let E=vec3f(17.,12.5,7.8);
    let ak=round((an+.3)*2.5464791); let da=an+.3-ak/2.5464791; let hr=fract(sin((ak+7.)*12.9898)*43758.5453);
    let st=exp(-pow(l*sin(da)/(.0018+.003*exp(-l*30.)),2.))*pow(max(1.-l/mix(.10,.30,hr*hr),0.),1.6);
    c+=E*S.z*(st*.40+.012/(1.+l*l*90.));
    let g=(vec2f(1.)-uv-S.xy+vec2f(0.));
    for(var j=0;j<4;j++) {
      let t=array<f32,4>(-.35,.28,.62,1.25)[j]; let o=.5+(S.xy-.5)*-t; let r=length((uv-o)*vec2f(as_,1.));
      let R=array<f32,4>(.05,.022,.035,.09)[j];
      c+=E*array<vec3f,4>(vec3f(1.,.6,.3),vec3f(.5,.9,.6),vec3f(1.,.5,.2),vec3f(.5,.6,1.))[j]*.0016*S.z*smoothstep(R,R*.86,r)
        *(.5+.5*smoothstep(R*.4,R,r));
    }
  }
  c*=textureLoad(c_,vec2i(0),0).x*F.look.w*(1.-.34*pow(r2/(as_*as_*.25+.25),1.3));
  c=agx(c*1.85);
  // warm lights, cool shade
  let l=lum(c); c=mix(c,c*vec3f(1.02,1.0,.965),smoothstep(.35,.95,l)); c=mix(c,c*vec3f(.975,1.,1.03),smoothstep(.35,.0,l)*.8);
  let gr=ign(i.p.xy*1.37+17.)+ign(i.p.yx*1.13+3.)-1.; c+=gr*.017*(1.-l*.6); c=mix(c,vec3f(1.,.955,.86),F.look.z);
  return vec4f(c,1.);
}
`;
// ---------- grass round the camera: nine corners make a blade, five blades a tuft. where it stands is worked out here, nothing
// is stored
export const GRASS =
  SCENE +
  CLOTH +
  UNDER +
  /* wgsl */ `
override GN:i32=190; override GS:f32=.40; override GK:f32=1.; override GI:f32=0.;
struct G {
  @builtin(position) p:vec4f,@location(0) rel:vec3f,@location(1) n:vec3f,@location(2) c:vec3f,@location(3) cp:vec4f,
    @location(4) pp:vec4f,@location(5) t:f32
};
@vertex fn vs(@builtin(vertex_index) vi:u32,@builtin(instance_index) ii:u32)->G {
  var o:G; o.p=vec4f(0.,0.,-1.,1.); let cell=vec2i(floor(F.cam.xz/GS))+vec2i(i32(ii)%GN-GN/2,i32(ii)/GN-GN/2); let h=h4(cell,5);
  // tufts draw together in clumps, with thin places between
  let big=vec2i(floor(vec2f(cell)/5.)); let hb=h4(big,6); var g=(vec2f(cell)+h.xy)*GS;
  g+=((vec2f(big)+.15+.7*hb.xy)*5.*GS-g)*.55*hb.z*h.w; let R=f32(GN)*GS*.5; let dh=distance(g,F.cam.xz);
  if(dh>R||dh<GI||cloth(g,.3).a>.2||under(g)||(dh>9.&&dot(g-F.cam.xz,F.F.xz)<-.25*dh*length(F.F.xz))){return o;}
  let n2=nor(g,0.); let ny=sqrt(max(.02,1.-n2.x*n2.x-n2.y*n2.y)); if(ny<.5){return o;} var q=vec3f(g.x,land(g,.3).x,g.y);
  if(q.y<F.misc.z+.4){return o;} let w=grassy(q,ny); if(h.z>w*1.15*(.55+.75*hb.w)){return o;} let kind=i32(F.misc.y);
  let N=vec3f(n2.x,ny,n2.y); let d=distance(q,F.cam.xyz); let bc=bladeC(q);
  let S=sward(q,N,n2.z,bc,(textureSampleLevel(tZ,sW,g/5.3,1.).rg-.5)*7.); if(S.bare>h.x+.25){return o;}
  q+=N*(bump4(q,ny).x+micro(q,ny).x*(1.-smoothstep(44.,72.,d)));
  let b=vi/9u;
  let v=array<vec2f,9>(vec2f(-1.,0.),vec2f(1.,0.),vec2f(-.72,.55),vec2f(-.72,.55),vec2f(1.,0.),vec2f(.72,.55),vec2f(-.72,.55),
    vec2f(.72,.55),vec2f(0.,1.))[vi%9u];
  let r=fract(h.w*vec3f(17.3,31.7,53.1)+f32(b)*vec3f(.618,.381,.717)); let a=r.x*6.2832; let D=vec2f(cos(a),sin(a));
  // short where it is grazed, tall in the hay, broad and dark where it is damp
  let hay=S.hay*step(.25,r.z); let sz=mix(mix(mix(.55,.95,S.dry),1.35,S.lush),1.9,hay)*mix(1.,.6,S.heath)*(.7+.6*hb.w);
  let size=GK*smoothstep(GI,GI*1.3+.01,dh)*(1.-smoothstep(R*.72,R,dh))*(.55+.6*w)*sz; let tall=(.12+.24*r.y*r.y+.10*h.x)*size;
  let lean=(.20+.75*r.z)*tall*mix(1.,.6,hay);
  let gust=textureSampleLevel(tZ,sW,q.xz/61.-vec2f(F.cam.w*.035,F.cam.w*.021),1.).r;
  let wind=((sin(F.cam.w*2.3+q.x*.35+q.z*.22)*.5+sin(F.cam.w*5.1+q.x*1.3+h.x*6.)*.25)*.5+(gust-.35)*1.6)*.30*tall;
  let at=q+vec3f(D.x,0.,D.y)*(.03+.09*r.y)*GK+vec3f(D.x*lean+wind,0.,D.y*lean+wind*.6)*v.y*v.y+N*tall*v.y*(1.-.25*v.y*r.z);
  // a blade is never thinner than a dot of the picture, or it would flicker. hay carries its seeds at the tip
  let X=vec3f(-D.y,0.,D.x); let head=hay*step(.5,v.y)*step(v.y,.6)*.9;
  let wide=max(.0075*size*(.7+r.z)*mix(1.,1.5,S.lush)*mix(1.,.55,hay)*(1.+head),0.)+d*.00042; o.rel=at+X*v.x*wide-F.cam.xyz;
  o.p=F.vp*vec4f(o.rel,1.); o.cp=F.vpN*vec4f(o.rel,1.); o.pp=F.vpP*vec4f(o.rel+F.dcam.xyz,1.);
  o.n=normalize(N*1.2+vec3f(D.x,.2,D.y)*.55);
  var c=bc; if(kind==3){c=tinted(bc,S);} c*=mix(vec3f(.62,.74,.58),vec3f(1.30,1.22,.92),r.y)*(.82+.36*hb.y);
  c=mix(c,vec3f(lum(c))*vec3f(1.75,1.45,.85),step(mix(.90,.55,S.dry),r.z)*.65);
  c=mix(c,lum(bc)*vec3f(1.9,1.55,.95),hay*smoothstep(.5,.75,v.y)*.75);
  // here and there one is in flower
  if(kind!=1&&b==0u&&h.x>mix(.975,.74,S.herb*(1.-S.lush*.6))) {
    let f=fract(hb.x*7.+h.w*.35); var fl=vec3f(.75,.74,.70); if(f>.30){fl=vec3f(.80,.55,.05);} if(f>.58){fl=vec3f(.30,.17,.62);}
    if(f>.76){fl=vec3f(.62,.16,.30);} if(f>.90){fl=vec3f(.16,.24,.68);} c=mix(c,fl,step(.9,v.y)*.9);
  }
  o.c=c; o.t=v.y; return o;
}
@fragment fn fs(i:G)->Out {
  let p=i.rel+F.cam.xyz; let v=normalize(-i.rel); let n=normalize(i.n); var sh=shLand(p+vec3f(0.,.8,0.));
  if(sh>0.){sh*=shMap(i.rel,n,i.p.xy);} let Es=sunC(p.y); let nl=dot(n,F.sun.xyz); let ao=mix(.42,1.,i.t);
  let L=i.c*(Es*sh*(max(nl*.7+.3,0.)/PI*ao+vec3f(1.15,1.05,.42)*.17*pow(sat(dot(-v,F.sun.xyz)*.5+.5),3.)*i.t)+ambient(n)*ao*.95);
  return Out(vec4f(L,1.),vel(i.cp,i.pp));
}
`;
// ---------- houses: plaster below, dark wood above, a wide roof
export const HOUSE =
  SCENE +
  /* wgsl */ `
struct I{@location(0) p:vec3f,@location(1) n:vec3f,@location(2) k:f32,@location(3) a:vec4f,@location(4) b:vec4f};
struct V {
  @builtin(position) p:vec4f,@location(0) rel:vec3f,@location(1) n:vec3f,@location(2) q:vec3f,@location(3) cp:vec4f,
    @location(4) pp:vec4f,@location(5) @interpolate(flat) k:vec4f,@location(6) m:vec3f
};
fn at(i:I)->vec3f {
  let c=cos(i.b.z); let s=sin(i.b.z); let g=select(F.ring.z,1.,all(abs(i.a.xz-SIZE*.5)<vec2f(SIZE*.5)));
  let q=i.p*vec3f(i.b.x,i.a.w*g,i.b.y); return vec3f(q.x*c-q.z*s,q.y,q.x*s+q.z*c)+i.a.xyz-F.cam.xyz;
}
@vertex fn vs(i:I)->V {
  let c=cos(i.b.z); let s=sin(i.b.z); var o:V; o.rel=at(i); o.p=F.vp*vec4f(o.rel,1.); o.cp=F.vpN*vec4f(o.rel,1.);
  o.pp=F.vpP*vec4f(o.rel+F.dcam.xyz,1.); let n=normalize(i.n/vec3f(i.b.x,i.a.w,i.b.y)); o.m=n;
  o.n=vec3f(n.x*c-n.z*s,n.y,n.x*s+n.z*c); o.q=i.p*vec3f(i.b.x,i.a.w,i.b.y); o.k=vec4f(i.k,i.b.w,i.a.w,0.); return o;
}
@vertex fn vsS(i:I)->@builtin(position) vec4f{return F.la*vec4f(at(i),1.);}
@vertex fn vsS1(i:I)->@builtin(position) vec4f{return F.lb*vec4f(at(i),1.);}
@fragment fn fs(i:V)->Out {
  let p=i.rel+F.cam.xyz; let d=length(i.rel); let v=-i.rel/d; var n=normalize(i.n); let n0=n; let r=i.k.y;
  let side=select(i.q.x,i.q.z,abs(i.m.x)>.5); var alb=vec3f(.3); var ro=.8; let up=vec3f(0.,1.,0.);
  let X=normalize(cross(up,n+vec3f(1e-4)));
  let wd=textureSample(tD,sW,vec2f(side,-i.q.y)/2.6+r*7.,8).rgb;
  let wn=textureSample(tDn,sW,vec2f(side,-i.q.y)/2.6+r*7.,8).rg*2.-1.; let slope=length(i.q.yz*vec2f(1.,1.));
  let rf=textureSample(tD,sW,vec2f(i.q.x,slope)/3.2+r*3.,9).rgb;
  let rn=textureSample(tDn,sW,vec2f(i.q.x,slope)/3.2+r*3.,9).rg*2.-1.;
  if(i.k.x<.5) {
    let low=step(i.q.y,2.5+fract(r*9.)); let modern=step(.72,fract(r*5.7));
    alb=mix(wd*mix(vec3f(.55,.42,.32),vec3f(1.15,.95,.75),fract(r*3.3)),mix(vec3f(.74,.72,.67),vec3f(.62,.55,.44),fract(r*13.)),
      max(low,modern));
    n=normalize(n+(X*wn.x+up*wn.y)*.6*(1.-max(low,modern)));
    // windows in rows, with frames and shutters
    let c=vec2f(side/2.3+.5,(i.q.y-.2)/2.65); let f=fract(c)-vec2f(.5,.52); let wl=smoothstep(110.,60.,d);
    if(i.q.y>.3&&i.q.y<i.k.z*.86) {
      let win=step(abs(f.x),.20)*step(abs(f.y),.24); let fr=step(abs(f.x),.235)*step(abs(f.y),.275);
      let shu=step(abs(abs(f.x)-.325),.085)*step(abs(f.y),.26)*step(.35,fract(r*21.));
      alb=mix(alb,mix(vec3f(.05,.13,.07),vec3f(.22,.05,.03),step(.5,fract(r*31.))),shu*.9); alb=mix(alb,vec3f(.72,.70,.66),fr);
      alb=mix(alb,vec3f(.018,.022,.028),win*(1.-.85*max(step(abs(f.x),.012),step(abs(f.y-.06),.012)))); ro=mix(ro,.12,win);
      if(win>.5){n=n0;}
    }
  }
  else if(i.k.x<1.5){alb=rf*mix(vec3f(.42,.34,.29),vec3f(.60,.30,.21),step(.55,fract(r*17.)));n=normalize(n+(X*rn.x+up*rn.y)*.6);}
  else if(i.k.x<2.5){alb=wd*.45;} else if(i.k.x<3.5){alb=vec3f(.76,.77,.78)*(1.-.16*step(.95,fract(i.q.y/2.1)));ro=.42;}
  else if(i.k.x<4.5){alb=vec3f(.045,.047,.05);ro=.5;} else if(i.k.x<5.5){alb=vec3f(.50,.035,.02);ro=.3;}
  else{alb=vec3f(.012,.015,.02);ro=.12;}
  var sh=shLand(p+vec3f(0.,1.5,0.)); if(sh>0.){sh*=shOwn(i.rel,n0*2.,i.p.xy);} let Es=sunC(p.y);
  let ao=mix(.6,1.,sat(i.q.y*.3+.2))*select(1.,.55,i.k.x>1.5&&i.k.x<2.5);
  var L=alb*(Es*sh*max(dot(n,F.sun.xyz),0.)/PI+ambient(n)*ao)+Es*sh*ggx(n,v,F.sun.xyz,ro,.04);
  if(ro<.2){let q=reflect(-v,n0);L+=skyL(normalize(vec3f(q.x,abs(q.y)+.03,q.z)))*(.06+.9*pow(1.-sat(dot(n0,v)),5.));}
  return Out(vec4f(L,1.),vel(i.cp,i.pp));
}
`;
