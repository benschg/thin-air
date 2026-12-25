// All shaders. Positions are kept relative to the camera (rel = p - cam), so nothing trembles far from the origin.
import {SUIT_WGSL} from './suit.js';import {NOISE_WGSL} from './noise.js';import {FINE,CELL,FAR,FCELL,FOFF,SIZE} from './courses.js';
// how fine the near map of a place is, and how much of its roughness is left to chance. gpu.js puts other numbers here where a place has a point every metre
export const nearMap=(N,cell,rough)=>`const FINE=${N}.;const CELL=${cell}.;const ROUGH=${rough};`,NEAR_MAP=nearMap(FINE,CELL,'1.');
// what lies outside the inner square: one map of 41 km. where a strong computer fetches more (src/outside.js), a finer one takes its place, and a ring of 16 km comes between it and the inner square.
// outer(): what the survey saw out there. how much of the ground is wood, how much of that leaf trees, water, ice. nothing as long as there is no survey
// F.ring: how far the single trees reach. then, for the first seconds, so that nothing jumps: the smallest thing, m, that may show in the photo; how large trees and houses are by now; how much of all this is there.
// meanwhile the old heights (tHo) and slopes (tNo) are still at hand, and the ground passes from the one shape to the other
export const OUTER=/* wgsl */`const FAR=${FAR}.;const FCELL=${FCELL}.;const FOFF=${FOFF}.;
fn landF(p:vec2f,sp:f32)->vec2f{let l=clamp(round(log2(sp/FCELL)),0.,6.);let v=spl(tHf,((p-FOFF)/FCELL+.5)/exp2(l)-.5,l);return vec2f(v.x+v.y,v.z+v.w);}
fn layF(p:vec2f)->vec2f{let v=textureSampleLevel(tHf,sL,((p-FOFF)/FCELL+.5)/FAR,0.);return vec2f(v.x+v.y,v.z+v.w);}
fn norF(p:vec2f,l:f32)->vec4f{return textureSampleLevel(tNf,sL,((p-FOFF)/FCELL+.5)/FAR,max(0.,l-log2(FCELL/CELL)));}
fn photoF(p:vec2f,dx:vec2f,dy:vec2f)->vec3f{return textureSampleGrad(tP,sW,((p-FOFF)/FCELL+.5)/FAR,0,dx/40960.,dy/40960.).rgb;}
fn outer(p:vec2f)->vec4f{return vec4f(0.);}
`,ringMaps=r=>/* wgsl */`const FOFF=${FOFF}.;const RNUM=${r.n}.;const RCELL=${r.cell}.;const ROFF=${r.off}.;const RSIZE=${r.n*r.cell}.;
@group(0) @binding(20) var tHr:texture_2d<f32>;@group(0) @binding(21) var tNr:texture_2d<f32>;@group(0) @binding(22) var tF:texture_2d_array<f32>;@group(0) @binding(23) var tHo:texture_2d<f32>;@group(0) @binding(24) var tNo:texture_2d<f32>;
fn late()->bool{return F.ring.w>0.&&F.ring.w<1.;}
fn farC()->f32{return 40960./f32(textureDimensions(tHf).x);}
fn rimR(p:vec2f)->f32{if(F.ring.w<=0.){return 0.;}let e=min(min(p.x,p.y)-ROFF,ROFF+RSIZE-max(p.x,p.y));return smoothstep(60.,700.,e);}
fn tier(t:texture_2d<f32>,q:vec2f,sp:f32,c:f32)->vec2f{let l=clamp(round(log2(sp/c)),0.,f32(textureNumLevels(t))-2.);let v=spl(t,q/exp2(l)-.5,l);return vec2f(v.x+v.y,v.z+v.w);}
fn landF(p:vec2f,sp:f32)->vec2f{let w=rimR(p);var o=vec2f(0.);if(w>0.){o+=w*tier(tHr,(p-ROFF)/RCELL+.5,sp,RCELL);}if(w<1.){let c=farC();o+=(1.-w)*tier(tHf,(p-FOFF)/c+.5,sp,c);}if(late()){o=mix(tier(tHo,(p-FOFF)/20.+.5,sp,20.),o,F.ring.w);}return o;}
fn layF(p:vec2f)->vec2f{let w=rimR(p);var o=vec2f(0.);if(w>0.){let v=textureSampleLevel(tHr,sL,((p-ROFF)/RCELL+.5)/RNUM,0.);o+=w*vec2f(v.x+v.y,v.z+v.w);}if(w<1.){let v=textureSampleLevel(tHf,sL,(p-FOFF+farC()*.5)/40960.,0.);o+=(1.-w)*vec2f(v.x+v.y,v.z+v.w);}if(late()){let v=textureSampleLevel(tHo,sL,(p-FOFF+10.)/40960.,0.);o=mix(vec2f(v.x+v.y,v.z+v.w),o,F.ring.w);}return o;}
fn norF(p:vec2f,l:f32)->vec4f{let w=rimR(p);var o=vec4f(0.);if(w>0.){o+=w*textureSampleLevel(tNr,sL,((p-ROFF)/RCELL+.5)/RNUM,max(0.,l-log2(RCELL/CELL)));}if(w<1.){let c=farC();o+=(1.-w)*textureSampleLevel(tNf,sL,(p-FOFF+c*.5)/40960.,max(0.,l-log2(c/CELL)));}if(late()){o=mix(textureSampleLevel(tNo,sL,(p-FOFF+10.)/40960.,max(0.,l-log2(20./CELL))),o,F.ring.w);}return o;}
fn photoF(p:vec2f,ax:vec2f,ay:vec2f)->vec3f{let w=rimR(p);let dx=ax*max(1.,F.ring.y/max(length(ax),1e-4));let dy=ay*max(1.,F.ring.y/max(length(ay),1e-4));var o=vec3f(0.);if(w>0.){o+=w*textureSampleGrad(tP,sW,((p-ROFF)/RCELL+.5)/RNUM,1,dx/RSIZE,dy/RSIZE).rgb;}if(w<1.){o+=(1.-w)*textureSampleGrad(tP,sW,(p-FOFF+farC()*.5)/40960.,0,dx/40960.,dy/40960.).rgb;}return o;}
fn outer(p:vec2f)->vec4f{if(F.ring.w<=0.){return vec4f(0.);}let w=rimR(p);var o=vec4f(0.);if(w>0.){o+=w*textureSampleLevel(tF,sL,(p-ROFF+RCELL*.5)/RSIZE,0,0.);}if(w<1.){o+=(1.-w)*textureSampleLevel(tF,sL,(p-FOFF+farC()*.5)/40960.,1,0.);}return o*F.ring.w;}
`;
export const FRAME=/* wgsl */`
struct Frame{vp:mat4x4f,vpN:mat4x4f,vpP:mat4x4f,la:mat4x4f,lb:mat4x4f,lp:mat4x4f,
 cam:vec4f,dcam:vec4f,R:vec4f,U:vec4f,F:vec4f,sun:vec4f,res:vec4f,misc:vec4f,fog:vec4f,look:vec4f,tint:vec4f,shw:vec4f,post:vec4f,me:vec4f,net:vec4f,ring:vec4f};
// cam.w time. dcam: how far the camera has moved, .w seconds since. R,U: half the picture wide and high at distance 1. misc: frame, kind of land, water level, snow line
// R.w: height at which the clouds begin. U.w: how much of the sky they cover. F.w: up to where grass grows on ledges. tint.w: how clearly the rock lies in beds. me.rgb: colour of the bare rock
// fog: density, height it thins out over, level it lies at, turbidity. look: streak length, rush, veil, exposure. shw: which two kinds of tree grow here, share of gold in autumn. me: .w metres from the player to the ground. net: the net of the land (see MESH in gpu.js): how far the finest squares reach, m, points along the side of a square. ring: how far off trees are still drawn one by one
@group(0) @binding(0) var<uniform> F:Frame;
const PI=3.14159265;${NEAR_MAP}const SIZE=${SIZE}.;
fn lum(c:vec3f)->f32{return dot(c,vec3f(.2126,.7152,.0722));}
fn ign(p:vec2f)->f32{return fract(52.9829189*fract(dot(p+5.588238*f32(u32(F.misc.x)%64u),vec2f(.06711056,.00583715))));}
fn sat(x:f32)->f32{return clamp(x,0.,1.);}
`;
// ---------- air, after S. Hillaire: heights in kilometres
export const AIR=/* wgsl */`
const RG=6360.;const RT=6460.;const E0=vec3f(20.,19.2,18.2);
struct Med{ray:vec3f,mie:f32,ext:vec3f};
fn med(h:f32,turb:f32)->Med{let r=vec3f(.005802,.013558,.0331)*exp(-h/8.);let m=.003996*turb*exp(-h/1.2);let o=vec3f(.000650,.001881,.000085)*max(0.,1.-abs(h-25.)/15.);return Med(r,m,r+m*1.11+o);}
fn toUV(r:f32,mu:f32)->vec2f{let H=sqrt(RT*RT-RG*RG);let rho=sqrt(max(0.,r*r-RG*RG));let d=max(0.,-r*mu+sqrt(max(0.,r*r*(mu*mu-1.)+RT*RT)));return vec2f((d-(RT-r))/(rho+H-(RT-r)),rho/H);}
fn hitG(r:f32,mu:f32)->f32{let q=r*r*(mu*mu-1.)+RG*RG;if(mu>=0.||q<0.){return -1.;}return -r*mu-sqrt(q);}
fn hitT(r:f32,mu:f32)->f32{return -r*mu+sqrt(max(0.,r*r*(mu*mu-1.)+RT*RT));}
fn phR(c:f32)->f32{return .0596831*(1.+c*c);}
fn hg(c:f32,g:f32)->f32{let q=1.+g*g-2.*g*c;return .0795775*(1.-g*g)/(q*sqrt(q));}
fn phM(c:f32)->f32{return mix(hg(c,.80),hg(c,.35),.45);}
`;
export const LUTS=FRAME+AIR+/* wgsl */`
@group(0) @binding(1) var s:sampler;@group(0) @binding(2) var tT:texture_2d<f32>;@group(0) @binding(3) var tM:texture_2d<f32>;@group(0) @binding(4) var tS:texture_2d<f32>;
@group(0) @binding(5) var oT:texture_storage_2d<rgba16float,write>;@group(0) @binding(6) var<storage,read_write> amb:array<vec4f,8>;
@compute @workgroup_size(8,8) fn trans(@builtin(global_invocation_id) g:vec3u){let uv=(vec2f(g.xy)+.5)/vec2f(256.,64.);let H=sqrt(RT*RT-RG*RG);let rho=H*uv.y;let r=sqrt(rho*rho+RG*RG);let d=(RT-r)+uv.x*(rho+H-(RT-r));var mu=1.;if(d>0.){mu=clamp((H*H-rho*rho-d*d)/(2.*r*d),-1.,1.);}
 var o=vec3f(0.);let n=40.;for(var i=0.;i<n;i+=1.){let t=(i+.5)/n*d;o+=med(sqrt(r*r+t*t+2.*r*mu*t)-RG,F.fog.w).ext*d/n;}textureStore(oT,g.xy,vec4f(exp(-o),1.));}
fn T(r:f32,mu:f32)->vec3f{return textureSampleLevel(tT,s,toUV(r,mu),0.).rgb;}
@compute @workgroup_size(8,8) fn multi(@builtin(global_invocation_id) g:vec3u){let uv=(vec2f(g.xy)+.5)/32.;let mus=uv.x*2.-1.;let r=RG+uv.y*(RT-RG)*.999+.001;let S=vec3f(sqrt(1.-mus*mus),mus,0.);var L=vec3f(0.);var fm=vec3f(0.);
 for(var i=0;i<64;i++){let a=f32(i)*2.3999632;let c=1.-2.*(f32(i)+.5)/64.;let q=sqrt(1.-c*c);let d=vec3f(q*cos(a),c,q*sin(a));let hg_=hitG(r,d.y);var tm=hitT(r,d.y);if(hg_>0.){tm=hg_;}var th=vec3f(1.);let n=20.;let co=dot(d,S);
  for(var k=0.;k<n;k+=1.){let t=(k+.5)/n*tm;let P=vec3f(0.,r,0.)+d*t;let rr=length(P);let m=med(rr-RG,F.fog.w);let ms=dot(P,S)/rr;let st=exp(-m.ext*tm/n);let sc=m.ray+m.mie;var sh=1.;if(hitG(rr,ms)>0.){sh=0.;}let q0=(m.ray+m.mie)*T(rr,ms)*sh*.0795775;L+=th*(q0-q0*st)/max(m.ext,vec3f(1e-6));fm+=th*(sc-sc*st)/max(m.ext,vec3f(1e-6));th*=st;}
  if(hg_>0.){let P=normalize(vec3f(0.,r,0.)+d*hg_);let ms=dot(P,S);if(ms>0.){L+=th*T(RG,ms)*ms*.25/PI;}}}
 textureStore(oT,g.xy,vec4f(L/64./(1.-fm/64.),1.));}
fn M(r:f32,mu:f32)->vec3f{return textureSampleLevel(tM,s,clamp(vec2f(mu*.5+.5,(r-RG)/(RT-RG)),vec2f(.016),vec2f(.984)),0.).rgb;}
// the sky seen from here, wider near the horizon. x: angle from the sun, y: height
@compute @workgroup_size(8,8) fn view(@builtin(global_invocation_id) g:vec3u){let uv=(vec2f(g.xy)+.5)/vec2f(256.,160.);let r=RG+max(.05,F.cam.y*.001);let az=uv.x*uv.x*PI;let hz=-acos(min(1.,RG/r));var el:f32;if(uv.y<.5){let q=1.-2.*uv.y;el=hz-q*q*(PI*.5+hz);}else{let q=2.*uv.y-1.;el=hz+q*q*(PI*.5-hz);}
 let d=vec3f(cos(el)*cos(az),sin(el),cos(el)*sin(az));let S=vec3f(sqrt(1.-F.sun.y*F.sun.y),F.sun.y,0.);let hg_=hitG(r,d.y);var tm=hitT(r,d.y);if(hg_>0.){tm=hg_;}let co=dot(d,S);var L=vec3f(0.);var th=vec3f(1.);let n=40.;var t0=0.;
 for(var k=0.;k<n;k+=1.){let q=(k+1.)/n;let t1=q*q*tm;let dt=t1-t0;let t=t0+dt*.4;t0=t1;let P=vec3f(0.,r,0.)+d*t;let rr=length(P);let m=med(rr-RG,F.fog.w);let ms=dot(P,S)/rr;let st=exp(-m.ext*dt);var sh=1.;if(hitG(rr,ms)>0.){sh=0.;}
  let q0=T(rr,ms)*sh*(m.ray*phR(co)+m.mie*phM(co))+M(rr,ms)*(m.ray+m.mie);L+=th*(q0-q0*st)/max(m.ext,vec3f(1e-6));th*=st;}
 if(hg_>0.){let P=normalize(vec3f(0.,r,0.)+d*hg_);let ms=max(dot(P,S),0.);L+=th*T(RG,ms)*ms*.22/PI;}
 textureStore(oT,g.xy,vec4f(L*E0,1.));}
fn skyUV(d:vec3f)->vec2f{let r=RG+max(.05,F.cam.y*.001);let hz=-acos(min(1.,RG/r));let el=asin(clamp(d.y,-1.,1.));let a=normalize(d.xz+vec2f(1e-6));let sa=normalize(F.sun.xz);let az=acos(clamp(dot(a,sa),-1.,1.));var v:f32;if(el<hz){v=.5-.5*sqrt(clamp((hz-el)/(PI*.5+hz),0.,1.));}else{v=.5+.5*sqrt(clamp((el-hz)/(PI*.5-hz),0.,1.));}return vec2f(sqrt(az/PI),v);}
// light from all round, for six directions, and the sun's own colour here
@compute @workgroup_size(1) fn around(){let h=RG+max(.05,F.cam.y*.001);let Es=E0*T(h,F.sun.y);let up=textureSampleLevel(tS,s,skyUV(vec3f(0.,1.,0.)),0.).rgb;let gr=(Es*F.sun.y*.75/PI+up)*F.tint.rgb;
 for(var k=0;k<6;k++){var n=vec3f(0.);n[k/2]=select(1.,-1.,(k&1)==1);var L=vec3f(0.);for(var i=0;i<256;i++){let a=f32(i)*2.3999632;let c=1.-2.*(f32(i)+.5)/256.;let q=sqrt(1.-c*c);let d=vec3f(q*cos(a),c,q*sin(a));let w=max(dot(n,d),0.);if(w>0.){if(d.y>.0){L+=w*min(textureSampleLevel(tS,s,skyUV(d),0.).rgb,vec3f(9.));}else{L+=w*mix(gr,textureSampleLevel(tS,s,skyUV(vec3f(d.x,.02,d.z)),0.).rgb*.7,exp(d.y*7.));}}}amb[k]=vec4f(L*4./256.,1.);}
 amb[6]=vec4f(Es,1.);amb[7]=vec4f(up,1.);}
`;
// ---------- height maps: pack the plain numbers so that they can be filtered, and make the smaller copies
export const PREP=/* wgsl */`
@group(0) @binding(0) var a:texture_2d<f32>;@group(0) @binding(1) var b:texture_2d<f32>;@group(0) @binding(2) var o:texture_storage_2d<rgba16float,write>;
fn enc(h:f32,s:f32)->vec4f{let q=round(h/8.)*8.;let r=round(s/8.)*8.;return vec4f(q,h-q,r,s-r);}
@compute @workgroup_size(8,8) fn pack(@builtin(global_invocation_id) g:vec3u){textureStore(o,g.xy,enc(textureLoad(a,g.xy,0).x,textureLoad(b,g.xy,0).x));}
@compute @workgroup_size(8,8) fn half(@builtin(global_invocation_id) g:vec3u){var h=0.;var s=0.;for(var i=0u;i<4u;i++){let v=textureLoad(a,g.xy*2u+vec2u(i&1u,i>>1u),0);h+=v.x+v.y;s+=v.z+v.w;}textureStore(o,g.xy,enc(h*.25,s*.25));}
override STEP:f32=3.;override REACH:i32=9;@group(0) @binding(3) var<uniform> from_:vec4u;
fn H(p:vec2i)->f32{let v=textureLoad(a,clamp(p,vec2i(0),vec2i(textureDimensions(a))-1),0);return v.x+v.y;}
// slope of the ground and how much of the sky it sees
@compute @workgroup_size(8,8) fn slope(@builtin(global_invocation_id) g_:vec3u){let g=g_.xy+from_.xy;let p=vec2i(g);let h=H(p);let gx=(H(p+vec2i(1,0))-H(p-vec2i(1,0)))*2.+H(p+vec2i(1,1))+H(p+vec2i(1,-1))-H(p+vec2i(-1,1))-H(p+vec2i(-1,-1));let gz=(H(p+vec2i(0,1))-H(p-vec2i(0,1)))*2.+H(p+vec2i(1,1))+H(p+vec2i(-1,1))-H(p+vec2i(1,-1))-H(p+vec2i(-1,-1));let n=normalize(vec3f(-gx/(8.*STEP),1.,-gz/(8.*STEP)));
 var o_=0.;for(var i=0;i<12;i++){let q=f32(i)*.5236+f32((p.x*7+p.y*13)&15)*.0327;let d=vec2f(cos(q),sin(q));var m=0.;var r=1.5;for(var k=0;k<REACH;k++){let t=(H(p+vec2i(round(d*r)))-h)/(r*STEP);m=max(m,t);r*=1.62;}o_+=1.-m/sqrt(1.+m*m);}
 textureStore(o,g,vec4f(n.x,n.z,o_/12.,0.));}
@compute @workgroup_size(8,8) fn half2(@builtin(global_invocation_id) g:vec3u){var s=vec4f(0.);for(var i=0u;i<4u;i++){s+=textureLoad(a,g.xy*2u+vec2u(i&1u,i>>1u),0);}textureStore(o,g.xy,s*.25);}
`;
// ---------- what everything drawn in the open shares
export const OFF='diagnostic(off,derivative_uniformity);\n';
export const SCENE=OFF+FRAME+AIR+NOISE_WGSL+/* wgsl */`
@group(0) @binding(1) var sL:sampler;@group(0) @binding(2) var sW:sampler;@group(0) @binding(3) var sC:sampler_comparison;
@group(0) @binding(4) var tH:texture_2d<f32>;@group(0) @binding(5) var tHf:texture_2d<f32>;@group(0) @binding(6) var tN:texture_2d<f32>;@group(0) @binding(7) var tNf:texture_2d<f32>;@group(0) @binding(8) var tC:texture_2d<f32>;
@group(0) @binding(9) var tT:texture_2d<f32>;@group(0) @binding(10) var tM:texture_2d<f32>;@group(0) @binding(11) var tS:texture_2d<f32>;@group(0) @binding(12) var tD:texture_2d_array<f32>;@group(0) @binding(13) var tDn:texture_2d_array<f32>;
@group(0) @binding(14) var<storage,read> amb:array<vec4f,8>;@group(0) @binding(15) var tZ:texture_2d<f32>;@group(0) @binding(16) var tW:texture_2d_array<f32>;@group(0) @binding(17) var tSh:texture_depth_2d_array;@group(0) @binding(18) var tP:texture_2d_array<f32>;@group(0) @binding(19) var tQ:texture_2d<f32>;
struct Out{@location(0) c:vec4f,@location(1) v:vec2f};
fn vel(cp:vec4f,pp:vec4f)->vec2f{return (cp.xy/cp.w-pp.xy/pp.w)*vec2f(.5,-.5);}
fn T(h:f32,mu:f32)->vec3f{return textureSampleLevel(tT,sL,toUV(RG+max(h,.02),mu),0.).rgb;}
fn Ms(h:f32,mu:f32)->vec3f{return textureSampleLevel(tM,sL,clamp(vec2f(mu*.5+.5,h/(RT-RG)),vec2f(.016),vec2f(.984)),0.).rgb;}
fn skyUV(d:vec3f)->vec2f{let r=RG+max(.05,F.cam.y*.001);let hz=-acos(min(1.,RG/r));let el=asin(clamp(d.y,-1.,1.));let a=normalize(d.xz+vec2f(1e-6));let sa=normalize(F.sun.xz);let az=acos(clamp(dot(a,sa),-1.,1.));var v:f32;if(el<hz){v=.5-.5*sqrt(clamp((hz-el)/(PI*.5+hz),0.,1.));}else{v=.5+.5*sqrt(clamp((el-hz)/(PI*.5-hz),0.,1.));}return vec2f(sqrt(az/PI),v);}
fn skyL(d:vec3f)->vec3f{return textureSampleLevel(tS,sL,skyUV(d),0.).rgb;}
fn ambient(n:vec3f)->vec3f{let q=n*n;return amb[select(0,1,n.x<0.)].rgb*q.x+amb[select(2,3,n.y<0.)].rgb*q.y+amb[select(4,5,n.z<0.)].rgb*q.z;}
// height and shade height of the land. near map inside, far map outside, one fading into the other at the rim
fn rim(p:vec2f)->f32{let e=min(min(p.x,p.y),SIZE-max(p.x,p.y));return smoothstep(40.,230.,e);}
fn spl(t:texture_2d<f32>,q:vec2f,l:f32)->vec4f{let N=vec2f(textureDimensions(t,i32(l)));let i=floor(q);let f=q-i;let a=1.-f;let w0=a*a*a/6.;let w1=(4.+3.*f*f*f-6.*f*f)/6.;let w3=f*f*f/6.;let w2=1.-w0-w1-w3;let g0=w0+w1;let g1=w2+w3;let h0=(i-1.+w1/g0+.5)/N;let h1=(i+1.+w3/g1+.5)/N;
 return g0.y*(g0.x*textureSampleLevel(t,sL,h0,l)+g1.x*textureSampleLevel(t,sL,vec2f(h1.x,h0.y),l))+g1.y*(g0.x*textureSampleLevel(t,sL,vec2f(h0.x,h1.y),l)+g1.x*textureSampleLevel(t,sL,h1,l));}
${OUTER}fn land(p:vec2f,sp:f32)->vec2f{let w=rim(p);var o=vec2f(0.);if(w>0.){let l=clamp(round(log2(sp/CELL)),0.,f32(textureNumLevels(tH))-2.);let v=spl(tH,(p/CELL+.5)/exp2(l)-.5,l);o+=w*vec2f(v.x+v.y,v.z+v.w);}if(w<1.){o+=(1.-w)*landF(p,sp);}return o;}
fn lay(p:vec2f)->vec2f{let w=rim(p);var o=vec2f(0.);if(w>0.){let v=textureSampleLevel(tH,sL,(p/CELL+.5)/FINE,0.);o+=w*vec2f(v.x+v.y,v.z+v.w);}if(w<1.){o+=(1.-w)*layF(p);}return o;}
fn nor(p:vec2f,l:f32)->vec4f{let w=rim(p);var o=vec4f(0.);if(w>0.){o+=w*textureSampleLevel(tN,sL,(p/CELL+.5)/FINE,l);}if(w<1.){o+=(1.-w)*norF(p,l);}return o;}
// is the sun there? first the mountains, then what stands close by
fn shLand(p:vec3f)->f32{let s=lay(p.xz).y;return smoothstep(-1.3,2.3,p.y-s);}
fn shMap(rel:vec3f,n:vec3f,px:vec2f)->f32{let r=rel+n*.08;let a=(F.la*vec4f(r,1.)).xyz;let e=max(abs(a.x),abs(a.y));var s=1.;let j=ign(px)*6.2832;
 if(e<.96&&a.z<1.){s=0.;for(var i=0;i<8;i++){let q=j+f32(i)*2.4;let o=vec2f(cos(q),sin(q))*sqrt((f32(i)+.5)/8.)*1.9/2048.;s+=textureSampleCompareLevel(tSh,sC,a.xy*vec2f(.5,-.5)+.5+o,0,a.z-.0006);}s/=8.;return s;}
 let b=(F.lb*vec4f(rel+n*.5,1.)).xyz;let f=max(abs(b.x),abs(b.y));if(f<.98&&b.z<1.){s=0.;for(var i=0;i<6;i++){let q=j+f32(i)*2.4;let o=vec2f(cos(q),sin(q))*sqrt((f32(i)+.5)/6.)*1.6/2048.;s+=textureSampleCompareLevel(tSh,sC,b.xy*vec2f(.5,-.5)+.5+o,1,b.z-.0012);}s=mix(s/6.,1.,smoothstep(.8,.98,f));}return s;}
// the photo of a real place, near one over far one (layer 0). the near one lies in the same stack, or by itself where it is finer. dx dy: how wide a dot of the picture is there
fn photoG(p:vec2f,dx:vec2f,dy:vec2f)->vec3f{let w=rim(p);var o=vec3f(0.);if(w>0.){o+=w*textureSampleGrad(tP,sW,(p/1.5+1.)/4096.,1,dx/6144.,dy/6144.).rgb;}if(w<1.){o+=(1.-w)*photoF(p,dx,dy);}return o;}
fn photoL(p:vec2f,m:f32)->vec3f{return photoG(p,vec2f(m,0.),vec2f(0.,m));}
// small roughness of the ground, felt only close by: height and slope
fn micro(p:vec3f,ny:f32)->vec4f{let a=vnd(p/1.9);let b=vnd(p/.61+3.7);let k=mix(.30,.11,smoothstep(.55,.85,ny));return k*vec4f(a.x*.72+b.x*.28-.5,a.yzw*.72/1.9+b.yzw*.28/.61);}
// how thick the grass stands, 0..1
fn grassy(p:vec3f,ny:f32)->f32{let kind=i32(F.misc.y);let inn=rim(p.xz);if(inn<=0.){return 0.;}let cv=textureSampleLevel(tC,sL,(p.xz/CELL+.5)/FINE,0.);if(kind==3){return max(cv.r*(1.-.75*cv.b),cv.b*.28)*inn*(1.-cv.g)*smoothstep(.50,.72,ny);}
 let zz=textureSampleLevel(tZ,sW,p.xz/310.,0.);let z2=textureSampleLevel(tZ,sW,p.xz/47.,0.);let z3=textureSampleLevel(tZ,sW,p.xz/2300.,0.);if(kind==1){return .30*smoothstep(.52,.68,z2.b*.6+zz.r*.4)*smoothstep(.80,.93,ny);}
 let line=select(2230.,980.,kind==2)+(z3.r-.5)*380.+(zz.g-.5)*160.;let ln=F.misc.w+(z3.r-.5)*520.+(zz.r-.5)*240.;return smoothstep(line+130.,line-170.,p.y)*smoothstep(.70,.86,ny+(z2.g-.5)*.2+(cv.g-.5)*.25)*(1.-smoothstep(ln-330.,ln-60.,p.y));}
// how much of the ground out there is wood, 0..1. the one place that decides it: read off the photo, where it is dark and green
fn woods(p:vec3f)->f32{let o=outer(p.xz).x;if(F.ring.w>=1.){return o;}let c=photoL(p.xz,24.);let l=lum(c);return o+(1.-F.ring.w)*smoothstep(.115,.070,l)*smoothstep(-.02,.10,(c.g-max(c.r*.92,c.b))/(l+.01));}
fn bladeC(p:vec3f)->vec3f{let kind=i32(F.misc.y);if(kind==3){let cv=textureSampleLevel(tC,sL,(p.xz/CELL+.5)/FINE,0.);let c=mix(photoL(p.xz,5.),vec3f(.070,.092,.030),cv.b*.85);return mix(vec3f(lum(c)),c,1.08)*vec3f(.94,1.04,.90);}if(kind==1){return vec3f(.30,.245,.11);}
 var c=textureSampleLevel(tD,sW,vec2f(.5),2,9.).rgb;c=mix(c,c*vec3f(1.35,1.02,.55),smoothstep(.35,.7,textureSampleLevel(tZ,sW,p.xz/310.,0.).b));return mix(vec3f(lum(c)),c,.95)*select(vec3f(.92,.84,.60),vec3f(.66,.76,.56),kind==2);}
fn sunC(y:f32)->vec3f{return E0*T(y*.001,F.sun.y);}
fn ggx(n:vec3f,v:vec3f,l:vec3f,r:f32,f0:f32)->f32{let h=normalize(v+l);let a=r*r;let nh=sat(dot(n,h));let d=nh*nh*(a*a-1.)+1.;let nl=sat(dot(n,l));let nv=abs(dot(n,v))+1e-4;let k=(r+1.)*(r+1.)/8.;let g=1./((nv*(1.-k)+k)*(nl*(1.-k)+k)*4.);return a*a/(PI*d*d)*g*(f0+(1.-f0)*pow(1.-sat(dot(h,v)),5.))*nl;}
`;
// ---------- the land
export const LAND=SCENE+/* wgsl */`
struct V{@builtin(position) p:vec4f,@location(0) rel:vec3f,@location(1) cp:vec4f,@location(2) pp:vec4f};
// q: corner inside the patch 0..1, i: where the patch lies, how large it is, and its step of detail
@vertex fn vs(@location(0) q_:vec2f,@location(1) i:vec4f)->V{let hem=step(5.,q_.x);let q=q_-10.*hem;let QN=F.net.y;let sp=i.z/QN;let g=i.xy+q*i.z;let r=F.net.x*exp2(i.w);let h0=land(g,sp).x;let d=length(vec3f(g.x,h0,g.y)-F.cam.xyz);let m=smoothstep(0.,1.,(d/r-.68)/.27);
 let c=q*QN;let odd=fract(c*.5)*2.;let g1=g-odd*sp;var p=vec3f(g.x,h0,g.y);if(m>0.){let gm=g-odd*sp*m;p=vec3f(gm.x,mix(land(gm,sp).x,land(gm,sp*2.).x,m),gm.y);}
 let k=1.-smoothstep(260.,520.,length(p-F.cam.xyz));if(k>0.){let n2=nor(p.xz,0.);let ny=sqrt(max(.02,1.-n2.x*n2.x-n2.y*n2.y));let n=vec3f(n2.x,ny,n2.y);let at=p;p+=n*(bump4(at,ny).x+ledges(at,ny,length(at-F.cam.xyz)))*k;if(d<74.){p+=n*micro(p,ny).x*(1.-smoothstep(44.,72.,d));}}
 // the hem of a square hangs into the ground behind its edge and closes the gap to a neighbour of another size
 var o:V;o.rel=p-F.cam.xyz;var at=o.rel;if(hem>0.){let s=nor(p.xz,max(0.,log2(sp/CELL))).xy;at-=vec3f(s.x,sqrt(max(.02,1.-dot(s,s))),s.y)*(sp*1.8+.3);let a=land(g,sp*2.).x;at.y-=1.5*(abs(h0-a)+abs(a-land(g,sp*4.).x));}o.p=F.vp*vec4f(at,1.);o.cp=F.vpN*vec4f(at,1.);o.pp=F.vpP*vec4f(at+F.dcam.xyz,1.);return o;}
// the beds of the rock (see rockWall) as real ledges, as far as the net can show them. at most .45 m: nobody shall sink into the rock before he hits it
fn ledges(p:vec3f,ny:f32,d:f32)->f32{let c=F.tint.w*(1.-smoothstep(.44,.70,ny));if(c<=0.){return 0.;}let up=30.*d/(F.net.x*F.net.y)*sqrt(1.-ny*ny)/ny;let zz=textureSampleLevel(tZ,sW,p.xz/310.,0.);let z2=textureSampleLevel(tZ,sW,p.xz/47.,0.);
 let y=p.y+dot(p.xz,vec2f(.052,-.031))+(textureSampleLevel(tZ,sW,p.xz/1300.,2.).r-.5)*46.+(z2.a-.5)*1.4+(zz.a-.5)*3.;return c*(beds(y,1.-smoothstep(2.,7.,up),1.-smoothstep(.4,1.4,up)).x-1.2)*.37;}
struct Tx{c:vec3f,n:vec2f};
fn tx(l:i32,uv:vec2f,dx:vec2f,dy:vec2f)->Tx{let c=textureSampleGrad(tD,sW,uv,l,dx,dy).rgb;let n=textureSampleGrad(tDn,sW,uv,l,dx,dy).rg*2.-1.;return Tx(c,n);}
// one kind of ground, laid flat, in two sizes so that it never repeats to the eye
fn mean(l:i32)->vec3f{return textureSampleLevel(tD,sW,vec2f(.5),l,9.).rgb;}
fn flat_(l:i32,p:vec3f,dx:vec3f,dy:vec3f,s:f32,f:f32,far:f32,off:f32)->Tx{let a=tx(l,p.xz/s,dx.xz/s,dy.xz/s);let M=mat2x2f(.81,.59,-.59,.81);var b=tx(l,M*p.xz/(s*f),M*dx.xz/(s*f),M*dy.xz/(s*f));if(off>0.){b.c=mix(b.c,mean(l),off*.82);b.n*=1.-off*.8;}return Tx(mix(a.c*mix(vec3f(1.),b.c/max(vec3f(.02),vec3f(lum(b.c))*.6+b.c*.4),.0)*(.55+.9*lum(b.c)/.36*.5),b.c,far),mix(a.n,b.n,far));}
struct Tri{c:vec3f,n:vec3f};
fn wall(l:i32,p:vec3f,n:vec3f,dx:vec3f,dy:vec3f,s:f32)->Tri{var w=pow(abs(n.xz),vec2f(4.));w/=w.x+w.y+1e-5;var c=vec3f(0.);var g=vec3f(0.);if(w.x>.02){let t=tx(l,vec2f(p.z,-p.y)/s,vec2f(dx.z,-dx.y)/s,vec2f(dy.z,-dy.y)/s);c+=w.x*t.c;g+=w.x*vec3f(0.,t.n.y,t.n.x);}if(w.y>.02){let t=tx(l,vec2f(p.x,-p.y)/s+.37,vec2f(dx.x,-dx.y)/s,vec2f(dy.x,-dy.y)/s);c+=w.y*t.c;g+=w.y*vec3f(t.n.x,t.n.y,0.);}return Tri(c,g);}
// ---------- how rock is built: beds of different thickness, one standing out over the other
struct Bed{i:i32,lo:f32,hi:f32};   // which bed, how far to its lower and to its upper edge
fn bed(y:f32,s:i32)->Bed{let j=i32(floor(y));let f=y-floor(y);let a=.7*(h3(vec3i(j,s,1))-.5);let b=1.+.7*(h3(vec3i(j+1,s,1))-.5);if(f<a){return Bed(j-1,f-.7*(h3(vec3i(j-1,s,1))-.5)+1.,a-f);}if(f>b){return Bed(j+1,f-b,2.+.7*(h3(vec3i(j+2,s,1))-.5)-f);}return Bed(j,f-a,b-f);}
// y: height along the beds. how far out it stands there, m, how light it is, and what the bed is made of. big small: how much of the thick and of the thin beds a dot of the picture can still show
fn beds(y:f32,big:f32,small:f32)->vec3f{let B=bed(y/31.,1);let hb=h3(vec3i(B.i,5,2));var o=big*1.7*hb*smoothstep(0.,2.4,min(B.lo,B.hi)*31.);var t=(hb-.5)*1.2;if(small>0.){let b=bed(y/6.7+hb*3.,2);let h=h3(vec3i(b.i,3,7));o+=small*.75*h*smoothstep(0.,.5,min(b.lo,b.hi)*6.7);t+=small*(h-.5)*.5;}return vec3f(o,t,h3(vec3i(B.i,9,2)));}
// one photo of rock on a wall, moved about from place to place so that it never repeats. k: soft noise that says where. gives colour against its mean, and how it leans and lies
struct Gr{c:vec3f,n:vec3f};
fn grain(l:i32,uv:vec2f,dx:vec2f,dy:vec2f,k:f32)->Gr{let q=k*7.;let i=floor(q);let f=smoothstep(.38,.62,q-i);let a=fract(sin((i+1.)*vec2f(12.989,78.233))*437.585);let b=fract(sin((i+2.)*vec2f(12.989,78.233))*437.585);var c=vec3f(0.);var n=vec3f(0.);
 if(f<1.){c+=(1.-f)*textureSampleGrad(tD,sW,uv+a,l,dx,dy).rgb;n+=(1.-f)*textureSampleGrad(tDn,sW,uv+a,l,dx,dy).rgb;}if(f>0.){c+=f*textureSampleGrad(tD,sW,uv+b,l,dx,dy).rgb;n+=f*textureSampleGrad(tDn,sW,uv+b,l,dx,dy).rgb;}return Gr(c/max(mean(l),vec3f(.02)),vec3f(n.rg*2.-1.,n.b));}
struct Face{c:vec3f,n:vec3f,h:f32};
fn face(l:i32,p:vec3f,y:f32,dx:vec3f,dy:vec3f,w:vec2f,s:f32,k:f32)->Face{var o=Face(vec3f(0.),vec3f(0.),0.);if(w.x>.01){let g=grain(l,vec2f(p.z,-y)/s,vec2f(dx.z,-dx.y)/s,vec2f(dy.z,-dy.y)/s,k);o.c+=w.x*g.c;o.n+=w.x*vec3f(0.,g.n.y,g.n.x);o.h+=w.x*g.n.z;}if(w.y>.01){let g=grain(l,vec2f(p.x,-y)/s+.37,vec2f(dx.x,-dx.y)/s,vec2f(dy.x,-dy.y)/s,k);o.c+=w.y*g.c;o.n+=w.y*vec3f(g.n.x,g.n.y,0.);o.h+=w.y*g.n.z;}return o;}
struct Wall{n:vec3f,c:vec3f,ao:f32,sh:f32,led:f32};
// p: where, n0: the plain slope, foot: metres a dot covers, wide: what the photo shows round here, zz z2: soft noise 310 m and 47 m wide
fn rockWall(p:vec3f,n0:vec3f,dx:vec3f,dy:vec3f,d:f32,foot:f32,wide:vec3f,own:f32,zz:vec4f,z2:vec4f)->Wall{let S=F.tint.w;
 // the beds dip a little and are warped a little
 let warp=dot(p.xz,vec2f(.052,-.031))+(textureSampleLevel(tZ,sW,p.xz/1300.,2.).r-.5)*46.;let y=p.y+warp;
 let big=S*(1.-smoothstep(4.,16.,foot));let small=S*(1.-smoothstep(.6,2.6,foot));let tU=normalize(cross(vec3f(0.,1.,0.),n0)+vec3f(1e-4,0.,0.));let tV=cross(n0,tU);let e=clamp(foot*.8,.12,3.);let rag=(z2.a-.5)*1.4+(zz.a-.5)*3.;let r0=beds(y+rag,big,small);let r1=beds(y+rag+tV.y*e,big,small);let gv=clamp((r1.x-r0.x)/e,-1.5,1.5);var n=normalize(n0-tV*gv*.8);
 var sh=1.;let s=F.sun.xyz-dot(F.sun.xyz,n0)*n0;let ls=length(s);if(S>0.&&ls>.05){let up=max(dot(F.sun.xyz,n0),.08)/ls;for(var k=0;k<2;k++){let q=select(.5,1.6,k==1);sh*=1.-.75*smoothstep(.03,.4,beds(y+rag+s.y/ls*q,big,small).x-r0.x-q*up);}}
 // the stone itself: photos of cliffs in four sizes, laid on from two sides
 var w=pow(abs(n0.xz),vec2f(6.));w/=w.x+w.y+1e-6;let k1=textureSampleLevel(tZ,sW,(p.xz+p.y*.6)/900.,2.).g;let k2=textureSampleLevel(tZ,sW,(p.xz-p.y*.7)/260.,1.).b;let thick=smoothstep(.35,.65,r0.z);
 let A=face(11,p,y,dx,dy,w,118.,k1);let run=smoothstep(.40,.60,zz.b*.6+z2.g*.4)*mix(.5,1.,thick);
 var c=mix(vec3f(1.),A.c,.75);var pn=A.n*1.05;var hh=(A.h-.5)*2.;
 if(run<1.){let B=face(10,p,y,dx,dy,w,29.,k2);c*=mix(vec3f(1.),B.c,.75*(1.-run));pn+=B.n*(1.-run);hh+=(B.h-.5)*(1.-run);}if(run>0.){let B=face(12,p,y,dx,dy,w,24.,k2);c*=mix(vec3f(1.),B.c,.72*run);pn+=B.n*run;hh+=(B.h-.5)*run;}
 let nr=1.-smoothstep(70.,210.,d);if(nr>0.){let C=face(10,p,p.y,dx,dy,w,6.3,k1);c*=mix(vec3f(1.),C.c,.42*nr);pn+=C.n*.65*nr;}let det=1.-smoothstep(14.,55.,d);if(det>0.){let D=face(4,p,p.y,dx,dy,w,1.9,k2);c*=mix(1.,lum(D.c),.7*det);pn+=D.n*.7*det;}
 // colour: pale stone, yellowish where it broke off not long ago, darker the wetter
 c=mix(vec3f(lum(c)),c,.42);let lw=lum(wide);let steep=1.-smoothstep(.30,.62,n0.y);c=F.me.rgb*(1.+.26*S*r0.y)*clamp(pow(c,vec3f(.86)),vec3f(.22),vec3f(1.9));c*=mix(1.,clamp(pow(lw/.17,.40),.66,1.25),own);c=mix(c,lum(c)*wide/max(lw,.02),.25*own);
 let au=select(p.x,p.z,abs(n0.x)>abs(n0.z));let q=foot*256.;let s1=textureSampleLevel(tZ,sW,vec2f(au/64.,y/540.),clamp(log2(q/64.),0.,8.)).g;let s2=textureSampleLevel(tZ,sW,vec2f(au/15.+.4,y/260.),clamp(log2(q/15.),0.,8.)).r;let och=smoothstep(.50,.78,textureSampleLevel(tZ,sW,vec2f(au/140.+.2,y/70.),clamp(log2(q/70.),0.,8.)).b);
 c=mix(c,c*vec3f(1.20,1.0,.70),och*.5*mix(.4,1.,S)*steep);let wet=smoothstep(.52,.74,s1*.60+s2*.44)*steep;c*=1.-vec3f(.52,.50,.46)*wet;c*=.84+.32*z2.b;
 let ao=clamp(1.+gv*.12+hh*.10,.6,1.1);
 // turf holds on wherever a ledge is flat enough
 let tf=textureSampleLevel(tZ,sW,vec2f(au/19.,y/8.),clamp(log2(q/8.),0.,8.));let led=smoothstep(.34,.58,n.y+(tf.g-.5)*.62+(z2.r-.5)*.30+(hh-.2)*.05+pn.y*.25-.12*wet)*smoothstep(.10,.32,n0.y)*(1.-smoothstep(F.F.w-160.,F.F.w+60.,p.y+(zz.b-.5)*200.));
 n=normalize(n+pn*mix(.85,.6,led)+vec3f(0.,.5*led,0.));return Wall(n,c,ao,sh,led);}
// ---------- a wood from afar: crown beside crown. how it leans (x, z), how deep it lies between two crowns, 0..1, and which tree it is
fn crowns(p:vec2f,s:f32)->vec4f{let q=p/s;let i=vec2i(floor(q));let f=q-floor(q);var d=9.;var o=vec2f(0.);var k=0.;for(var b=-1;b<=1;b++){for(var a=-1;a<=1;a++){let c=i+vec2i(a,b);let h=h3(vec3i(c,11));let r=vec2f(f32(a),f32(b))+vec2f(h,h3(vec3i(c,12)))-f;let z=.52+.30*fract(h*7.13);let e=dot(r,r)/(z*z);if(e<d){d=e;o=r/z;k=fract(h*31.7);}}}return vec4f(-o,sat(d),k);}
@fragment fn fs(i:V)->Out{let p=i.rel+F.cam.xyz;let d=length(i.rel);let v=-i.rel/d;let dx=dpdx(i.rel);let dy=dpdy(i.rel);let near=1.-smoothstep(260.,520.,d);let lx=length(dx);let ly=length(dy);let foot=max(lx,ly);let fine=mix(foot,min(lx,ly),.55);let kind=i32(F.misc.y);
 let b=nor(p.xz,clamp(log2(foot/CELL)+.3,0.,f32(textureNumLevels(tN))-1.));var n=normalize(vec3f(b.x,sqrt(max(.01,1.-b.x*b.x-b.y*b.y)),b.y));let ny=n.y;let n0=n;var ao=b.z;var hol=0.;let craggy=select(0.,1.-smoothstep(.44,.70,ny),kind!=1);
 if(near>0.){let g=bump4(p,ny);let t=g.yzw-dot(g.yzw,n)*n;n=normalize(n-t*near*(1.-.55*craggy));hol=clamp(-g.x/max(bumpAmp(ny),.1),-1.,1.)*near;ao*=1.-.35*max(hol,0.);}
 let cls=1.-smoothstep(16.,72.,d);if(cls>0.){let g=micro(p,ny);n=normalize(n-(g.yzw-dot(g.yzw,n)*n)*cls*(1.-.6*craggy));ao*=1.+clamp(g.x*3.2,-.45,.12)*cls;}
 let cv=textureSampleLevel(tC,sL,(p.xz/CELL+.5)/FINE,0.);let inn=rim(p.xz);let flow=cv.r*inn;let soil=mix(.5,cv.g,inn);
 let zz=textureSampleLevel(tZ,sW,p.xz/310.,0.);let z2=textureSampleLevel(tZ,sW,p.xz/47.,clamp(log2(foot*5.),0.,8.));let z3=textureSampleLevel(tZ,sW,p.xz/2300.,0.);let mac=zz.r*.5+z2.g*.2+z3.b*.3;let far=smoothstep(60.,420.,d);let vf=smoothstep(900.,5000.,d);let det=1.-smoothstep(25.,120.,d);
 var alb=vec3f(.3);var pn=vec3f(0.);var rough=.92;var wrap=0.;var thin=0.;var snowy=0.;var rsh=1.;var stand=0.;var lake=0.;
 if(kind==3){// ---------- a real place: the photo says what colour it is, the pictures of rock and grass what it is made of
  var wide=photoL(p.xz,max(foot*1.5,14.));let mid=photoL(p.xz,max(foot*1.5,6.));var ph=photoG(p.xz,dx.xz,dy.xz);ph=clamp(ph+(ph-mid)*.75,mid*.35,mid*2.2);
  // from above one sees the crowns, between the trunks lies the floor of the wood
  let wood=cv.b*inn*(1.-smoothstep(700.,2200.,d));let floor_=mix(vec3f(.034,.048,.020),vec3f(.082,.066,.040),smoothstep(.42,.70,z2.b*.6+zz.r*.4))*(.6+.8*z2.r);ph=mix(ph,floor_,wood*.90);wide=mix(wide,floor_,wood*.6);
  let veg=max(cv.r*(1.-.6*wood),wood*.45)*inn+(1.-inn)*smoothstep(.02,.16,(wide.g-wide.b)/(lum(wide)+.02))*smoothstep(-.16,.04,(wide.g-wide.r)/(lum(wide)+.02));var ou=vec4f(0.);if(inn<1.){ou=outer(p.xz)*(1.-inn);}snowy=max(cv.g*inn,max((1.-inn)*smoothstep(.42,.62,lum(ph)),ou.w*smoothstep(.20,.42,lum(ph))));let cliff=(1.-smoothstep(.46,.68,ny+(z2.r-.5)*.14))*(1.-snowy*step(.5,ny));
  if(cliff<1.){// meadow and scree. finer and finer: hollows, tufts, blades
   let t1=textureSampleGrad(tZ,sW,p.xz/21.,dx.xz/21.,dy.xz/21.);let u5=mat2x2f(.8,.6,-.6,.8)*p.xz/5.3;let t2=textureSampleGrad(tZ,sW,u5,dx.xz/5.3,dy.xz/5.3);let e1=max(foot,.35);let t3=textureSampleGrad(tZ,sW,(p.xz+F.sun.xz*e1)/21.,dx.xz/21.,dy.xz/21.);
   let g1=tx(select(1,2,veg>.5),p.xz/13.,dx.xz/13.,dy.xz/13.);let g2=tx(3,p.xz/8.7,dx.xz/8.7,dy.xz/8.7);let m1=max(lum(mean(select(1,2,veg>.5))),.02);let m3=max(lum(mean(3)),.02);
   var gr=mix(lum(g2.c)/m3*mix(1.,lum(g1.c)/m1,.5),lum(g1.c)/m1,sat(veg*1.25));let a1=1.-smoothstep(.5,2.4,fine);let a2=1.-smoothstep(.12,.6,fine);gr*=1.+(t1.r-.5)*.62*a1+(t2.g-.5)*.62*a2;var gn=mix(g2.n*1.2+g1.n*.4,g1.n*.8,veg);
   // paths trodden by cattle along the slope, one above the other
   let hang=smoothstep(.945,.86,ny)*smoothstep(.62,.72,ny)*veg*(1.-wood)*smoothstep(.40,.62,z2.a*.5+zz.b*.5);let step_=fract(p.y/1.05+(t1.b-.5)*2.6+(z2.b-.5)*5.);let show=1.-smoothstep(.12,.42,fine);gr*=1.-.30*hang*show*smoothstep(.55,.95,step_);
   gr*=1.+(t1.r-t3.r)*1.5*(1.-F.sun.y)*a1;gr=mix(gr,1.,smoothstep(.6,2.5,fine));var fc=ph*mix(vec3f(1.),vec3f(.90,1.,1.04),veg)*clamp(gr,.38,1.9);
   // here greener, there dry, here and there a bare spot
   fc=mix(fc,fc*vec3f(1.12,1.,.86),smoothstep(.5,.8,t1.g)*veg*.5);fc=mix(fc,lum(fc)*vec3f(1.18,1.,.76)*1.15,smoothstep(.70,.90,t2.b*.5+t1.a*.5)*veg*.6*det);
   if(cls>0.){let q3=tx(3,p.xz/2.9,dx.xz/2.9,dy.xz/2.9);let q6=tx(6,p.xz/2.3,dx.xz/2.3,dy.xz/2.3);let q=mix(q3.c/m3,q6.c/max(lum(mean(6)),.02),veg);fc*=mix(vec3f(1.),clamp(mix(vec3f(lum(q)),q,.35),vec3f(.25),vec3f(2.3)),.80*cls);gn=mix(gn,mix(q3.n,q6.n,veg)*1.15,.75*cls);}
   ao*=1.-.35*wood*(1.-t1.r);alb=fc;pn=vec3f(gn.x,0.,-gn.y)*.9;thin=veg*(1.-cliff)*(1.-snowy);}
  if(cliff>0.){let W=rockWall(p,n0,dx,dy,d,fine,wide,1.,zz,z2);let turf=mix(vec3f(.060,.076,.030),wide*vec3f(.95,1.05,.85),.35*veg)*(.45+1.1*textureSampleLevel(tZ,sW,p.xz/4.1+p.y/3.7,clamp(log2(fine*62.),0.,8.)).r);let k=W.led*(1.-snowy);alb=mix(alb,mix(W.c,turf,k),cliff);n=normalize(mix(n,normalize(n+W.n-n0),cliff));pn*=1.-cliff;ao*=mix(1.,W.ao,cliff);rsh=mix(1.,W.sh,cliff);thin=max(thin,k*cliff*.8);}
  // woods that are too far off for single trees
  let W=F.ring.w;var fo=ou.x;if(W>0.){let k=F.ring.z*ou.x*(1.-smoothstep(F.ring.x*.55,F.ring.x,d));alb*=1.-.55*k;pn*=1.-.7*k;fo-=k;}if(W<1.){fo+=(woods(p)-outer(p.xz).x)*(1.-inn);}if(fo>.01){let a=crowns(p.xz,8.5);let s2=1.-smoothstep(1.4,5.5,fine);let c2=crowns(p.xz+31.,37.);let dome=mix(.62,1.-.80*a.z*a.z,s2);let fir=smoothstep(900.,1350.,p.y+(z2.r-.5)*500.+(a.w-.5)*500.);var gc=mix(mix(vec3f(.040,.062,.022),vec3f(.070,.086,.030),a.w),mix(vec3f(.018,.032,.017),vec3f(.034,.048,.022),a.w),fir);gc=mix(gc,mix(wide*.8,ph*.9,W),mix(.35,.75,W))*mix(1.,.72+.56*c2.w,mix(.6,.25,W));
   let lean=vec3f(a.x,.0,a.y)*1.15*s2+vec3f(c2.x,0.,c2.y)*.30;alb=mix(alb,gc*(.45+.75*dome),fo);n=normalize(mix(n,normalize(n0+lean),fo));pn*=1.-fo;ao*=mix(1.,.45+.55*dome,fo);thin=mix(thin,.35,fo);stand=fo;rsh*=mix(1.,mix(1.,smoothstep(-.75,.35,dot(-a.xy,-F.sun.xz)*1.3+.35-a.z*.5),s2),fo);}
  if(snowy>.01){let s1=tx(5,p.xz/6.,dx.xz/6.,dy.xz/6.);let s2=tx(5,p.xz/41.,dx.xz/41.,dy.xz/41.);let sn=snowy*smoothstep(.40,.60,ny+(z2.r-.5)*.1);alb=mix(alb,max(ph,vec3f(.80,.84,.90)*(.86+.2*z2.g)),sn*.8);pn=mix(pn,vec3f(s1.n.x*.45+s2.n.x*.5,0.,-(s1.n.y*.45+s2.n.y*.5)),sn);wrap=sn*.28;rough=mix(rough,.5,sn);}
  // lakes other than the one the place lies on
  lake=smoothstep(.45,.75,ou.z);if(lake>0.){alb=mix(alb,vec3f(.012,.030,.034)+.10*ph,lake);pn*=1.-lake;n=normalize(mix(n,vec3f((z2.r-.5)*.02,1.,(z2.g-.5)*.02),lake));wrap*=1.-lake;}}
 else{let steep=1.-smoothstep(.60,.80,ny+(z2.r-.5)*.22+(zz.g-.5)*.12);var rkn=vec3f(0.);
  if(steep>0.){if(kind==1){// bands of sandstone, lighter and darker, that run level through the whole canyon
    let r1=wall(0,p,n0,dx,dy,17.);let r2=wall(0,p,n0,dx,dy,96.);var c=mix(r1.c*(.45+.55*r2.c/max(lum(r2.c),.05)*lum(r2.c)/.35),r2.c,smoothstep(250.,1500.,d)*.75);rkn=r1.n*mix(1.25,.5,far)+r2.n*1.15;if(det>0.){let r3=wall(4,p,n0,dx,dy,3.1);c*=mix(1.,lum(r3.c)/.21,.55*det);rkn+=r3.n*.75*det;}
    let y=p.y+(zz.r-.5)*16.+(z3.g-.5)*60.;let bnd=textureSampleLevel(tZ,sW,vec2f(.13,y/170.),0.);let bn2=textureSampleLevel(tZ,sW,vec2f(.71,y/41.),0.);let red=vec3f(.60,.235,.105);let pale=vec3f(.80,.53,.33);let dark=vec3f(.33,.125,.075);var bc=mix(red,pale,smoothstep(.45,.72,bnd.r));bc=mix(bc,dark,smoothstep(.56,.78,bn2.g)*.75);c=mix(c,bc*(.35+1.7*lum(c)),.72);c*=1.-.35*smoothstep(.45,.75,textureSampleLevel(tZ,sW,vec2f(p.x+p.z,p.y*.05)/60.,0.).r)*steep;alb=c;}
   else{let W=rockWall(p,n0,dx,dy,d,fine,vec3f(.17),0.,zz,z2);var c=W.c*(.72+.56*mac)*F.tint.rgb;c=mix(c,vec3f(.075,.088,.036)*(.65+.8*z2.b),W.led*.8);alb=c;n=normalize(mix(n,normalize(n+W.n-n0),steep));ao*=mix(1.,W.ao,steep);rsh=mix(1.,W.sh,steep);rkn=(W.n-n0)*.6;}}
  pn=select(vec3f(0.),rkn,kind==1);
 // loose ground and grass
 if(steep<1.){let off=smoothstep(600.,2600.,d);let gr=flat_(1,p,dx,dy,17.,6.3,far,off);let ms=flat_(2,p,dx,dy,select(14.,23.,kind==1),5.1,far,off);var fc=gr.c;var fn_=gr.n;
  if(kind==1){fc=mix(gr.c*vec3f(1.12,.72,.50),ms.c*vec3f(1.45,.95,.66),smoothstep(.40,.65,mac));fn_=mix(gr.n,ms.n,.5);let gs=smoothstep(.52,.68,z2.b*.6+zz.r*.4)*smoothstep(.80,.93,ny);fc=mix(fc,vec3f(.30,.245,.11)*(.6+.8*z2.r),gs*.55);}
  else{let line=select(2230.,980.,kind==2)+(z3.r-.5)*380.+(zz.g-.5)*160.;let gm=smoothstep(line+130.,line-170.,p.y)*smoothstep(.62,.84,ny+(z2.g-.5)*.2+(soil-.5)*.25);var gc=ms.c;gc=mix(gc,gc*vec3f(1.35,1.02,.55),smoothstep(.35,.7,zz.b));gc=mix(vec3f(lum(gc)),gc,.82)*select(vec3f(.92,.80,.62),vec3f(.66,.74,.58),kind==2);
   let t1=textureSampleGrad(tZ,sW,p.xz/21.,dx.xz/21.,dy.xz/21.);let t3=textureSampleGrad(tZ,sW,(p.xz+F.sun.xz*max(foot,.35))/21.,dx.xz/21.,dy.xz/21.);gc*=(1.+(t1.r-.5)*.5)*(1.+(t1.r-t3.r)*1.3);
   // the forest, where its trees are too far off to be drawn
   let fo=vf*smoothstep(select(1750.,560.,kind==2)+(zz.r-.5)*400.,select(1450.,300.,kind==2),p.y)*smoothstep(.62,.74,ny)*(1.-inn);if(fo>.01){let a=crowns(p.xz,8.5);let s2=1.-smoothstep(1.4,5.5,fine);let dome=mix(.62,1.-.8*a.z*a.z,s2);gc=mix(gc,mix(vec3f(.022,.036,.018),vec3f(.042,.054,.024),a.w)*(.45+.75*dome)*(.7+.6*z2.r),fo*.9);n=normalize(n+vec3f(a.x,0.,a.y)*fo*s2*1.1);}
   fc=mix(gr.c*vec3f(.86,.84,.84)*F.tint.rgb,gc,gm);fn_=mix(gr.n,ms.n,gm);thin=gm*(1.-steep);
   if(det>0.){fc*=mix(1.,.62+.9*z2.r*textureSampleLevel(tZ,sW,p.xz/3.7,0.).g*1.6,det*.7);}}
  let gsh=thin;
  if(cls>0.){// stones and grass one can tell apart
   let q3=tx(3,p.xz/2.9,dx.xz/2.9,dy.xz/2.9);let q6=tx(6,p.xz/2.3,dx.xz/2.3,dy.xz/2.3);let gk=sat(gsh*1.6);let q=mix(q3.c/max(lum(mean(3)),.02),q6.c/max(lum(mean(6)),.02),gk);fc*=mix(vec3f(1.),clamp(mix(vec3f(lum(q)),q,.55),vec3f(.25),vec3f(2.4)),.80*cls);fn_=mix(fn_,mix(q3.n,q6.n,gk)*1.15,.75*cls);}
  // water has run here
  fc*=1.-.30*smoothstep(.45,.8,flow);alb=mix(fc,alb,steep);pn=mix(vec3f(fn_.x,0.,-fn_.y)*.85,pn,steep);}}
 // snow
 if(F.misc.w<9000.){let ln=F.misc.w+(z3.r-.5)*520.+(zz.r-.5)*240.;let hold=ny+(z2.r-.5)*.17+(zz.b-.5)*.13+hol*.16-dot(n0.xz,F.sun.xz)*.10+(n.y-n0.y)*.30;let sn=smoothstep(ln-150.,ln+230.,p.y+(soil-.5)*300.)*smoothstep(.565,.665,hold);
  if(sn>0.){let s1=tx(5,p.xz/6.,dx.xz/6.,dy.xz/6.);let s2=tx(5,p.xz/41.,dx.xz/41.,dy.xz/41.);
   // wind has combed it
   let u=vec2f(dot(p.xz,vec2f(.8,.6)),dot(p.xz,vec2f(-.6,.8)));let w1=textureSampleLevel(tZ,sW,u/vec2f(9.,46.),clamp(log2(foot*30.),0.,8.)).rg-.5;let sa=vec3f(.86,.885,.93)*(.93+.10*z2.g);alb=mix(alb,sa,sn);pn=mix(pn,vec3f(s1.n.x*.45+s2.n.x*.5+w1.x*.55,0.,-(s1.n.y*.45+s2.n.y*.5)+w1.y*.35),sn);n=normalize(mix(n,n0,sn*.65));wrap=sn*.30;rough=mix(rough,.55,sn);thin*=1.-sn;ao=mix(ao,min(1.,ao*1.15),sn);}}
 // the wet edge of the sea
 if(F.misc.z>-1000.){let w=smoothstep(F.misc.z+7.,F.misc.z+1.5,p.y+z2.r*4.);alb*=1.-.62*w;rough=mix(rough,.35,w);}
 n=normalize(n+pn*mix(.85,.55,vf)*(1.-stand));
 let nl=dot(n,F.sun.xyz);var sh=shLand(p+n0*1.2);if(sh>0.&&d<420.){sh*=shMap(i.rel,n0,i.p.xy);}sh*=smoothstep(-.10,.12,dot(n0,F.sun.xyz)+.06)*rsh;
 let Es=sunC(p.y);var L=alb*(Es*sh*max((nl+wrap)/(1.+wrap),0.)/PI+ambient(n)*mix(ao,1.,.06));
 // light that goes once through the grass, and into the snow
 L+=alb*Es*sh*thin*.24*pow(sat(dot(-v,F.sun.xyz)*.5+.5),3.)*vec3f(1.2,1.05,.4);
 if(sh>0.){L+=Es*sh*ggx(n,v,F.sun.xyz,rough,.035);}
 // sunlit slopes throw light into the shade opposite them
 L+=alb*Es*F.tint.rgb*(.052*(1.-sh)*sat(.7-dot(n,F.sun.xyz))+.020*sat(.45-n.y))*ao;
 if(lake>0.){let r=reflect(-v,n);L=mix(L,skyL(normalize(vec3f(r.x,max(r.y,.02),r.z))),lake*(.02+.98*pow(1.-sat(dot(n,v)),5.)));}
 return Out(vec4f(L,1.),vel(i.cp,i.pp));}
`;
// ---------- sky and sea
export const SKY=SCENE+/* wgsl */`
struct V{@builtin(position) p:vec4f,@location(0) d:vec3f,@location(1) q:vec2f};
@vertex fn vs(@builtin(vertex_index) i:u32)->V{var o:V;let q=vec2f(f32(i&1u)*4.-1.,f32(i>>1u)*4.-1.);o.p=vec4f(q,0.,1.);o.q=q;o.d=F.F.xyz+F.R.xyz*q.x+F.U.xyz*q.y;return o;}
fn fb(p:vec2f)->f32{return textureSampleLevel(tZ,sW,p,0.).r*.5+textureSampleLevel(tZ,sW,p*2.13+.3,0.).g*.27+textureSampleLevel(tZ,sW,p*4.7+.7,0.).b*.15+textureSampleLevel(tZ,sW,p*10.3,0.).a*.08;}
// fair-weather clouds: level below, heaped above. how much of one is at p, 0..1
const CTOP=1300.;
fn slab(p:vec3f,s:f32)->f32{let y=p.y/s*5.;let i=floor(y);let f=smoothstep(0.,1.,y-i);let a=textureSampleLevel(tZ,sW,p.xz/s+i*vec2f(.317,.731),0.).g;let b=textureSampleLevel(tZ,sW,p.xz/s+(i+1.)*vec2f(.317,.731),0.).g;return mix(a,b,f);}
fn heap(p:vec3f,fine:bool)->f32{let h=(p.y-F.R.w)/CTOP;if(h<=0.||h>=1.){return 0.;}let q=p.xz+vec2f(F.cam.w*5.,F.cam.w*2.);let c=textureSampleLevel(tZ,sW,q/26000.,1.).r*.62+textureSampleLevel(tZ,sW,q/9100.+.37,1.5).b*.38;let top=sat((c-mix(.86,.44,F.U.w))/.15);if(top<=0.){return 0.;}
 // knobs on knobs, rounder and larger toward the top
 let w=vec3f(q.x,p.y,q.y);var n=1.-abs(slab(w,3400.)*2.-1.);n=n*.62+(1.-abs(slab(w.zyx,1150.)*2.-1.))*.38;if(fine){n=n*.80+(1.-abs(slab(w,390.)*2.-1.))*.20;}
 return sat((sqrt(top)*1.02-h-(1.-n)*mix(.20,.75,sat(h*2.2)))*8.)*smoothstep(0.,.06,h);}
fn clouds(d:vec3f,c0:vec3f,px:vec2f)->vec3f{var c=c0;if(d.y<.008){return c;}let co=dot(d,F.sun.xyz);let far=skyL(normalize(vec3f(d.x,.03,d.z)));
 {// a veil of ice, very high up
  let t=(max(9800.,F.cam.y+4500.)-F.cam.y)/d.y;let u=(F.cam.xz+d.xz*t)/71000.;let m=vec2f(dot(u,vec2f(.86,.5)),dot(u,vec2f(-.5,.86))*1.7);let w=m+.16*vec2f(fb(m*1.3),fb(m*1.3+.5))+vec2f(F.cam.w*.0002,0.);let a=smoothstep(.50,.92,fb(w))*smoothstep(.02,.22,d.y);let L=E0*T(9.,F.sun.y)*(phM(co)*.8+.055)+amb[7].rgb*.9;c=mix(c,L,a*.42);}
 let up=F.R.w-F.cam.y;let t0=max(up,0.)/d.y;let t1=min((up+CTOP)/d.y,t0+9000.);if(t1<=0.||t0>70000.||F.U.w<=0.){return c;}
 let N=22.;let st=(t1-t0)/N;var th=1.;var L=vec3f(0.);var at_=0.;let j=ign(px);let Es=E0*T(F.R.w*.001+.6,F.sun.y);let ph=phM(co)*.42+.055;
 for(var k=0.;k<N;k+=1.){let t=t0+(k+j)*st;let p=F.cam.xyz+d*t;let a=heap(p,true);if(a>.004){let od=heap(p+F.sun.xyz*110.,true)*1.5+heap(p+F.sun.xyz*330.,false)*2.6+heap(p+F.sun.xyz*760.,false)*3.;let h=sat((p.y-F.R.w)/CTOP);let S=Es*(ph*exp(-od*.9)+.062*exp(-od*.22)*(.5+.5*h))+amb[2].rgb*(.40+.52*h)+amb[3].rgb*.18*(1.-h);let q=exp(-a*st*.0105);L+=th*S*(1.-q);at_+=th*(1.-q)*t;th*=q;if(th<.01){break;}}}
 let o=1.-th;if(o<=.003){return c;}let hz=exp(-pow(at_/o/34000.,1.5));return mix(c,L/o*hz+mix(c,far,.6)*(1.-hz),o*smoothstep(.008,.045,d.y));}
// range behind range, out to the horizon, where the map has long ended
fn ranges(d:vec3f,c0:vec3f)->vec3f{if(d.y>.085){return c0;}var c=c0;let a=atan2(d.z,d.x)/6.2831853;let sky=skyL(normalize(vec3f(d.x,.035,d.z)));let Es=sunC(2000.);
 for(var k=0;k<4;k++){let D=array<f32,4>(74000.,52000.,36000.,25000.)[k];let s=f32(k);let r=textureSampleLevel(tZ,sW,vec2f(a*3.+s*.37,.11+s*.23),0.).g*.62+textureSampleLevel(tZ,sW,vec2f(a*11.+s*.61,.43+s*.17),0.).b*.26+(1.-abs(textureSampleLevel(tZ,sW,vec2f(a*31.+s*.21,.77+s*.31),0.).r*2.-1.))*.12;
  let top=(F.sun.w+(r-.42)*2600.-F.cam.y)/D-D/12742000.;let e=smoothstep(-.0004,.0004,top-d.y);if(e>0.){let T_=exp(-D/21000.);let sl=textureSampleLevel(tZ,sW,vec2f(a*40.+s*.3,d.y*9.+s*.4),0.);let g=mix(vec3f(.035,.050,.026),vec3f(.16,.155,.15),smoothstep(.45,.75,r+.25*sl.r));let L=g*(Es*(.05+.22*sl.g)+amb[2].rgb*.9);c=mix(c,mix(sky*.80,L,T_),e);}}
 return c;}
@fragment fn fs(i:V)->Out{let d=normalize(i.d);var c=clouds(d,skyL(d),i.p.xy);if(F.sun.w>0.){c=ranges(d,c);}let k=dot(d,F.sun.xyz);if(d.y>-.02){let e=acos(clamp(k,-1.,1.))/.00465;c+=sunC(F.cam.y)*(420.*smoothstep(1.35,.9,e)+3.2*exp(-e*.16));}
 let pp=F.vpP*vec4f(d,0.);let cp=F.vpN*vec4f(d,0.);return Out(vec4f(c,1.),vel(cp,pp));}
struct W{@builtin(position) p:vec4f,@location(0) rel:vec3f,@location(1) cp:vec4f,@location(2) pp:vec4f};
@vertex fn vsW(@builtin(vertex_index) i:u32)->W{// rings round the camera, wider and wider
 let t=i/6u;let ring=t/48u;let a=t%48u;let k=array<vec2u,6>(vec2u(0,0),vec2u(1,0),vec2u(1,1),vec2u(0,0),vec2u(1,1),vec2u(0,1))[i%6u];let r=select(12.*pow(1.42,f32(ring+k.x)),0.,ring+k.x==0u);let q=f32(a+k.y)*6.2831853/48.;let g=F.cam.xz+vec2f(cos(q),sin(q))*r;var o:W;o.rel=vec3f(g.x,F.misc.z,g.y)-F.cam.xyz;o.p=F.vp*vec4f(o.rel,1.);o.cp=F.vpN*vec4f(o.rel,1.);o.pp=F.vpP*vec4f(o.rel+F.dcam.xyz,1.);return o;}
@fragment fn fsW(i:W)->Out{let p=i.rel+F.cam.xyz;if(F.misc.y>2.5){let e=abs(p.xz-SIZE*.5);if(max(e.x,e.y)>40960.*.5-30.){discard;}}let d=length(i.rel);let v=-i.rel/d;let h=lay(p.xz);let deep=F.misc.z-h.x;var g=vec2f(0.);let t=F.cam.w;let foot=max(length(dpdx(p.xz)),length(dpdy(p.xz)));var lost=0.;
 for(var k=0;k<4;k++){let s=array<f32,4>(190.,71.,23.,7.5)[k];let q=array<vec2f,4>(vec2f(.8,.6),vec2f(-.5,.87),vec2f(.95,-.3),vec2f(-.2,-.98))[k];let m=mat2x2f(q.x,q.y,-q.y,q.x);let lv=log2(max(foot*256./s,1.));let n=textureSampleLevel(tDn,sW,m*p.xz/s+q*t*array<f32,4>(.010,.016,.03,.055)[k],5,lv).rg*2.-1.;let a=array<f32,4>(.10,.11,.12,.10)[k];g+=n*a*select(1.,.62,F.misc.y>2.5);lost+=a*a*sat(lv/7.)*select(1.,.4,F.misc.y>2.5);}
 let n=normalize(vec3f(g.x,1.,g.y));let r=reflect(-v,n);let fr=.02+.98*pow(1.-sat(dot(n,v)),5.);var c=skyL(normalize(vec3f(r.x,max(r.y,.015),r.z)));let sh=shLand(vec3f(p.x,p.y+1.,p.z));let Es=sunC(p.y);
 // the walls stand on their heads in it
 let w2=lay(p.xz+r.xz*380.).x;let up=smoothstep(-60.,60.,w2-(p.y+r.y*380.));c=mix(c,ambient(vec3f(0.,1.,0.))*vec3f(.10,.105,.11),up*.85);
 var L=mix(vec3f(.010,.034,.042)*(amb[7].rgb*2.2+Es*F.sun.y*.35*sh),c,fr);L+=Es*sh*ggx(n,v,F.sun.xyz,sqrt(.018+lost*1.6),.02);let fo=smoothstep(3.6,.2,deep+textureSampleLevel(tZ,sW,p.xz/19.+t*.01,0.).r*3.2);L=mix(L,vec3f(.75)*(Es*sh*F.sun.y/PI+amb[2].rgb),fo*select(.7,.06,F.misc.y>2.5));return Out(vec4f(L,1.),vel(i.cp,i.pp));}
// a sea of clouds, seen from above: a flat sheet at their tops, and every ray looks for itself how deep it falls between them
override DK:f32=0.;
@vertex fn vsD(@builtin(vertex_index) i:u32)->W{let t=i/6u;let ring=t/48u;let a=t%48u;let k=array<vec2u,6>(vec2u(0,0),vec2u(1,0),vec2u(1,1),vec2u(0,0),vec2u(1,1),vec2u(0,1))[i%6u];let r=select(12.*pow(1.42,f32(ring+k.x)),0.,ring+k.x==0u);let q=f32(a+k.y)*6.2831853/48.;let g=F.cam.xz+vec2f(cos(q),sin(q))*r;var o:W;o.rel=vec3f(g.x,DK+330.,g.y)-F.cam.xyz;o.p=F.vp*vec4f(o.rel,1.);o.cp=F.vpN*vec4f(o.rel,1.);o.pp=F.vpP*vec4f(o.rel+F.dcam.xyz,1.);return o;}
fn puffy(p:vec2f,l:f32)->f32{let q=p+vec2f(F.cam.w*3.,F.cam.w);let a=textureSampleLevel(tZ,sW,q/14000.,max(l-6.5,0.)).r;let b=textureSampleLevel(tZ,sW,q/5200.+.31,max(l-5.,0.)).g;let c=textureSampleLevel(tZ,sW,q/1900.+.62,max(l-3.6,0.)).b;let d=textureSampleLevel(tZ,sW,q/640.+.17,max(l-2.,0.)).r;return smoothstep(.22,.78,a*.36+b*.34+(1.-abs(c*2.-1.))*.17+(1.-abs(d*2.-1.))*.13);}
@fragment fn fsD(i:W)->Out{let foot=log2(max(length(dpdx(i.rel.xz)),length(dpdy(i.rel.xz)))+1.);let v=normalize(i.rel);let st=v/max(-v.y,.03)*330./9.;var p=i.rel+F.cam.xyz;var h=1.;var y=1.;var w=0.;for(var k=0;k<9;k++){h=puffy(p.xz,foot);if(h>=y){let e=(h-y)/max(h-y+w,1e-4);p-=st*e;break;}w=y-h;p+=st;y-=1./9.;}
 let e=30.*exp2(max(foot-3.,0.));let a=puffy(p.xz,foot);let n=normalize(vec3f((a-puffy(p.xz+vec2f(e,0.),foot))*330.,e,(a-puffy(p.xz+vec2f(0.,e),foot))*330.));let g=land(p.xz,30.).x;let al=sat((p.y-g+(a-.4)*330.)/210.);if(al<fract(52.9829189*fract(dot(i.p.xy+5.588238*fract(F.cam.w*60.),vec2f(.06711056,.00583715))))){discard;}
 let Es=sunC(p.y);let co=dot(v,F.sun.xyz);let L=vec3f(.86)*(Es*(sat(dot(n,F.sun.xyz)*.85+.15)*.8+.10+.12*pow(sat(co),4.))/PI+ambient(n)*(.45+.55*a));return Out(vec4f(L,1.),vel(i.cp,i.pp));}
`;
// ---------- trees, stones, arches
export const THINGS=SCENE+/* wgsl */`
struct V{@builtin(position) p:vec4f,@location(0) rel:vec3f,@location(1) n:vec3f,@location(2) uv:vec3f,@location(3) cp:vec4f,@location(4) pp:vec4f,@location(5) k:vec4f};
fn put(rel:vec3f)->V{var o:V;o.rel=rel;o.p=F.vp*vec4f(rel,1.);o.cp=F.vpN*vec4f(rel,1.);o.pp=F.vpP*vec4f(rel+F.dcam.xyz,1.);return o;}
struct IT{@location(0) p:vec3f,@location(1) n:vec3f,@location(2) uv:vec2f,@location(3) a:vec4f,@location(4) b:vec4f};
const TALL=17.;
// no tree is like the next: slimmer or broader, taller or stockier, a little out of the upright. k: the tone it was given
fn build(k:f32)->vec3f{return vec3f(mix(.76,1.24,fract(k*5.31)),mix(.86,1.15,fract(k*9.73)),(fract(k*23.1)-.5)*.10);}
fn dead(k:f32,slot:f32)->bool{return select(F.shw.x,F.shw.y,slot>.5)<.5&&fract(k*17.31)>.965;}
fn stand(i:IT)->vec3f{let c=cos(i.b.x);let s=sin(i.b.x);let g=build(i.b.z);var q=i.p*TALL*i.a.w*g.xyx;q.x+=q.y*g.z;let sw=sin(F.cam.w*1.7+i.a.x*.3+i.p.y*3.)*.012*i.p.y*i.p.y*TALL*i.a.w;q.x+=sw;return vec3f(q.x*c-q.z*s,q.y,q.x*s+q.z*c)+(i.a.xyz-F.cam.xyz);}
@vertex fn vsT(i:IT)->V{let c=cos(i.b.x);let s=sin(i.b.x);var o=put(stand(i));o.n=vec3f(i.n.x*c-i.n.z*s,i.n.y,i.n.x*s+i.n.z*c);o.uv=vec3f(i.uv,i.b.w);o.k=vec4f(i.b.z,i.p.y,length(i.p.xz),i.b.y);o.n*=1.;return o;}
// one shape hands over to the next dot by dot. f > 0: this one is on its way out, f < 0: on its way in
fn gone(f:f32,px:vec2f)->bool{if(f==0.){return false;}let j=ign(px*1.31+vec2f(31.,7.));if(f>0.){return j>=f;}return j<1.+f;}
override LI:u32=0;
fn lightOf()->mat4x4f{if(LI==0u){return F.la;}return F.lb;}
struct S{@builtin(position) p:vec4f,@location(0) uv:vec2f,@location(1) @interpolate(flat) l:i32};
@vertex fn vsTS(i:IT)->S{return S(lightOf()*vec4f(stand(i),1.),i.uv,i32(i.b.y)*2);}
@fragment fn fsTS(i:S){let a=textureSample(tW,sW,i.uv,i.l).a;if(i.uv.x>=0.&&a<.4){discard;}}
fn leafy(alb:vec3f,n:vec3f,rel:vec3f,ao:f32,px:vec2f)->vec3f{let p=rel+F.cam.xyz;let v=normalize(-rel);var sh=shLand(p+vec3f(0.,1.,0.));if(sh>0.){sh*=shMap(rel,n*2.,px);}let Es=sunC(p.y);let nl=dot(n,F.sun.xyz);
 return alb*(Es*sh*(max(nl*.80+.20,0.)/PI*mix(.25,1.,ao)+vec3f(1.05,1.15,.42)*.17*pow(sat(dot(-v,F.sun.xyz)),3.)*ao)+ambient(n)*ao*.90);}
fn green(k:f32,slot:f32)->vec3f{let sp=select(F.shw.x,F.shw.y,slot>.5);let u=fract(k*3.17);if(sp>2.5){return mix(vec3f(.036,.058,.026),vec3f(.066,.082,.030),k);}
 // broad leaves: some bluish, some olive, a few already turning
 if(sp>1.5){return mix(mix(vec3f(.026,.050,.016),vec3f(.058,.080,.024),k),mix(vec3f(.040,.062,.028),vec3f(.092,.088,.026),step(.86,u)),smoothstep(.55,.95,u)*.8);}if(sp>.5){return mix(vec3f(.105,.115,.050),vec3f(.16,.135,.062),k);}
 // larches turn gold in autumn, firs do not
 let gold=step(1.-F.shw.z,fract(k*7.31));return mix(mix(vec3f(.020,.036,.018),vec3f(.040,.056,.024),u),vec3f(.40,.205,.035)*(.7+.5*k),gold);}
@fragment fn fsT(i:V)->Out{let fine=step(1.5,i.uv.x);let t=textureSample(tW,sW,i.uv.xy-vec2f(2.*fine,0.),i32(i.k.w*2.+fine+.1));let bu=vec2f((-i.uv.x-1.)*2.,i.uv.y*TALL*.55);let bk=textureSample(tD,sW,bu,7).rgb;let bn=textureSample(tDn,sW,bu,7).rg*2.-1.;if(gone(i.uv.z,i.p.xy)){discard;}var alb:vec3f;var n=normalize(i.n);
 if(i.uv.x<0.){alb=mix(vec3f(lum(bk)),bk,.7)*.62;let X=normalize(cross(vec3f(0.,1.,.01),n));n=normalize(n+X*bn.x*.9+vec3f(0.,bn.y*.7,0.));}else{if(t.a<.30+.35*ign(i.p.xy)){discard;}alb=green(i.k.x,i.k.w)*(.25+1.7*t.g/max(t.a,.2));if(dead(i.k.x,i.k.w)){if(ign(i.p.xy*.7+floor(i.uv.xy*7.)*3.)>.34){discard;}alb=vec3f(.115,.095,.078)*(.5+t.g);}}
 let ao=clamp(.12+i.k.z*3.4+i.k.y*.30,.0,1.)*mix(1.,length(i.n),step(0.,i.uv.x));return Out(vec4f(leafy(alb,n,i.rel,ao,i.p.xy),1.),vel(i.cp,i.pp));}
// far off a tree is a picture of itself, taken from one of four heights
@vertex fn vsB(@builtin(vertex_index) vi:u32,@location(3) a:vec4f,@location(4) b:vec4f)->V{let q=array<vec2f,6>(vec2f(-1.,-1.),vec2f(1.,-1.),vec2f(1.,1.),vec2f(-1.,-1.),vec2f(1.,1.),vec2f(-1.,1.))[vi];let g=build(b.z);let c=a.xyz-F.cam.xyz+vec3f(0.,.5*TALL*a.w*g.y,0.);let t=normalize(-c);let R=normalize(cross(vec3f(0.,1.,0.),t));let el=asin(clamp(t.y,0.,1.));let l=clamp(round(el/.40),0.,3.);let e=l*.40;let U=cross(t,R);
 var o=put(c+(R*q.x*.30*g.x+U*q.y*.60*mix(g.y,g.x,e*.45))*TALL*a.w);o.n=t;o.uv=vec3f(q*vec2f(.5,-.5)+.5,4.+l+4.*b.y);o.k=vec4f(b.z,q.y*.5+.5,b.w,b.y);return o;}
@fragment fn fsB(i:V)->Out{let l=i32(round(i.uv.z));let t=textureSample(tW,sW,i.uv.xy,l);if(gone(i.k.z,i.p.xy)||t.a<.22+.4*ign(i.p.xy)){discard;}let q=t.rgb/max(t.a,.05);let tt=normalize(i.n);let R=normalize(cross(vec3f(0.,1.,0.),tt));let U=cross(tt,R);var m=vec3f(q.rg*2.-1.,0.);m.z=sqrt(max(.05,1.-dot(m.xy,m.xy)));let n=normalize(R*m.x+U*m.y+tt*m.z);let ao=clamp(.25+q.b*.9,.0,1.);
 var alb=green(i.k.x,i.k.w)*(.30+1.25*q.b);if(dead(i.k.x,i.k.w)){if(t.a<.55+.4*ign(i.p.xy+9.)){discard;}alb=vec3f(.115,.095,.078)*(.4+q.b);}return Out(vec4f(leafy(alb,n,i.rel,ao,i.p.xy),1.),vel(i.cp,i.pp));}
@vertex fn vsBS(@builtin(vertex_index) vi:u32,@location(3) a:vec4f,@location(4) b:vec4f)->S{let q=array<vec2f,6>(vec2f(-1.,-1.),vec2f(1.,-1.),vec2f(1.,1.),vec2f(-1.,-1.),vec2f(1.,1.),vec2f(-1.,1.))[vi];let g=build(b.z);let c=a.xyz-F.cam.xyz+vec3f(0.,.5*TALL*a.w*g.y,0.);let R=normalize(cross(vec3f(0.,1.,0.),F.sun.xyz));let U=cross(F.sun.xyz,R);return S(lightOf()*vec4f(c+(R*q.x*.30*g.x+U*q.y*.60*g.y)*TALL*a.w,1.),q*vec2f(.5,-.5)+.5,4+4*i32(b.y));}
@fragment fn fsBS(i:S){if(textureSample(tW,sW,i.uv,i.l).a<.4){discard;}}
// a tree of the ring: always a picture, in the colour the photo has there
@vertex fn vsY(@builtin(vertex_index) vi:u32,@location(3) a:vec4f,@location(4) b:vec4f)->V{let q=array<vec2f,6>(vec2f(-1.,-1.),vec2f(1.,-1.),vec2f(1.,1.),vec2f(-1.,-1.),vec2f(1.,1.),vec2f(-1.,1.))[vi];let far=distance(a.xz,F.cam.xz);let s=TALL*a.w*F.ring.z*(1.+.22*smoothstep(2500.,8000.,far));let c=a.xyz-F.cam.xyz+vec3f(0.,.5*s,0.);let t=normalize(-c);let R=normalize(cross(vec3f(0.,1.,0.),t));let l=clamp(round(asin(clamp(t.y,0.,1.))/.40),0.,3.);let U=cross(t,R);
 var o=put(c+(R*q.x*.30+U*q.y*.60)*s);o.n=t;o.uv=vec3f(q*vec2f(.5,-.5)+.5,4.+l+4.*b.y);o.k=vec4f(mix(green(b.z,b.y),photoF(a.xz,vec2f(9.,0.),vec2f(0.,9.))*mix(.55,1.25,b.z),mix(.22,.62,smoothstep(0.,1800.,max(max(-a.x,-a.z),max(a.x,a.z)-SIZE)))),b.y);return o;}
@fragment fn fsY(i:V)->Out{let l=i32(round(i.uv.z));let t=textureSample(tW,sW,i.uv.xy,l);if(t.a<.22+.4*ign(i.p.xy)){discard;}let q=t.rgb/max(t.a,.05);let tt=normalize(i.n);let R=normalize(cross(vec3f(0.,1.,0.),tt));let U=cross(tt,R);var m=vec3f(q.rg*2.-1.,0.);m.z=sqrt(max(.05,1.-dot(m.xy,m.xy)));let n=normalize(R*m.x+U*m.y+tt*m.z);let ao=clamp(.25+q.b*.9,.0,1.);
 return Out(vec4f(leafy(i.k.rgb*(.55+.9*q.b),n,i.rel,ao,i.p.xy),1.),vel(i.cp,i.pp));}
// stones and arches: the rock of the walls, laid on from three sides
struct IR{@location(0) p:vec3f,@location(1) n:vec3f,@location(3) a:vec4f,@location(4) b:vec4f};
fn lie(i:IR)->vec3f{let c=cos(i.b.x);let s=sin(i.b.x);let q=i.p*i.a.w;return vec3f(q.x*c-q.z*s,q.y,q.x*s+q.z*c)+(i.a.xyz-F.cam.xyz);}
@vertex fn vsR(i:IR)->V{let c=cos(i.b.x);let s=sin(i.b.x);var o=put(lie(i));o.n=vec3f(i.n.x*c-i.n.z*s,i.n.y,i.n.x*s+i.n.z*c);o.uv=i.p*i.a.w;o.k=vec4f(i.b.z,0.,0.,i.b.y);return o;}
@vertex fn vsRS(i:IR)->@builtin(position) vec4f{return lightOf()*vec4f(lie(i),1.);}
fn tri3(l:i32,p:vec3f,n:vec3f,s:f32)->mat2x3f{var w=pow(abs(n),vec3f(4.));w/=w.x+w.y+w.z;let a=textureSample(tD,sW,vec2f(p.z,-p.y)/s,l).rgb;let b=textureSample(tD,sW,p.xz/s,l).rgb;let c=textureSample(tD,sW,vec2f(p.x,-p.y)/s,l).rgb;let na=textureSample(tDn,sW,vec2f(p.z,-p.y)/s,l).rg*2.-1.;let nb=textureSample(tDn,sW,p.xz/s,l).rg*2.-1.;let nc=textureSample(tDn,sW,vec2f(p.x,-p.y)/s,l).rg*2.-1.;return mat2x3f(a*w.x+b*w.y+c*w.z,vec3f(0.,na.y,na.x)*w.x+vec3f(nb.x,0.,-nb.y)*w.y+vec3f(nc.x,nc.y,0.)*w.z);}
@fragment fn fsR(i:V)->Out{let p=i.rel+F.cam.xyz;let d=length(i.rel);let v=-i.rel/d;var n=normalize(i.n);let n0=n;let big=i.k.w>5.5;let a=tri3(0,p,n,select(7.,17.,big));let e=tri3(4,p,n,2.6);var alb=a[0]*mix(1.,lum(e[0])/.21,.5);let kind=i32(F.misc.y);
 if(kind==1){let zz=textureSampleLevel(tZ,sW,p.xz/310.,0.);let y=p.y+(zz.r-.5)*16.;let bn=textureSampleLevel(tZ,sW,vec2f(.13,y/170.),0.).r;let b2=textureSampleLevel(tZ,sW,vec2f(.71,y/41.),0.).g;var bc=mix(vec3f(.60,.235,.105),vec3f(.80,.53,.33),smoothstep(.45,.72,bn));bc=mix(bc,vec3f(.33,.125,.075),smoothstep(.56,.78,b2)*.75);alb=mix(alb,bc*(.35+1.7*lum(alb)),.72);}else{alb=mix(vec3f(lum(alb)),alb,.55)*F.tint.rgb*select(vec3f(.62,.59,.56),vec3f(.42,.42,.43),kind==2)*(.75+.5*i.k.x);if(kind==3){let ph=photoL(p.xz,9.);alb=mix(vec3f(lum(ph)),ph,.5)*clamp(lum(alb)/.12,.45,1.7);}}
 if(F.misc.w<9000.){let sn=smoothstep(F.misc.w-100.,F.misc.w+200.,p.y)*smoothstep(.55,.75,n.y+a[1].y*.2);alb=mix(alb,vec3f(.86,.885,.93),sn);}
 n=normalize(n+a[1]*.9+e[1]*.5);var sh=shLand(p+vec3f(0.,select(.6,14.,big),0.));if(d<420.){sh*=shMap(i.rel,n0,i.p.xy);}let Es=sunC(p.y);let L=alb*(Es*sh*max(dot(n,F.sun.xyz),0.)/PI+ambient(n)*mix(.45,1.,sat(n0.y*.5+.6)))+Es*sh*ggx(n,v,F.sun.xyz,.8,.035);return Out(vec4f(L,1.),vel(i.cp,i.pp));}
// taking the pictures of a tree
struct P{@builtin(position) p:vec4f,@location(0) uv:vec2f,@location(1) n:vec3f,@location(2) q:vec3f};
// stones that lie about round the camera, wherever no grass grows
override GN:i32=100;override GS:f32=1.15;
@vertex fn vsG(@location(0) p:vec3f,@location(1) n:vec3f,@builtin(instance_index) ii:u32)->V{var o:V;o.p=vec4f(0.,0.,-1.,1.);let cell=vec2i(floor(F.cam.xz/GS))+vec2i(i32(ii)%GN-GN/2,i32(ii)/GN-GN/2);let h=vec4f(h3(vec3i(cell,1)),h3(vec3i(cell,2)),h3(vec3i(cell,3)),h3(vec3i(cell,4)));let g=(vec2f(cell)+h.xy)*GS;let R=f32(GN)*GS*.5;let dh=distance(g,F.cam.xz);if(dh>R){return o;}
 let n2=nor(g,0.);let ny=sqrt(max(.02,1.-n2.x*n2.x-n2.y*n2.y));if(ny<.52){return o;}var q=vec3f(g.x,land(g,.3).x,g.y);let kind=i32(F.misc.y);if(q.y<F.misc.z+.3){return o;}let cv=textureSampleLevel(tC,sL,(g/CELL+.5)/FINE,0.);var w=.55*(1.-.96*grassy(q,ny));if(kind==3){w*=1.-cv.g;}if(F.misc.w<9000.){w*=1.-smoothstep(F.misc.w-260.,F.misc.w+160.,q.y)*smoothstep(.55,.72,ny);}if(h.z>w){return o;}
 let N=vec3f(n2.x,ny,n2.y);q+=N*(bump4(q,ny).x+micro(q,ny).x*(1.-smoothstep(44.,72.,distance(q,F.cam.xyz))));let s=mix(.035,.42,pow(h.w,7.))*(1.-smoothstep(R*.7,R,dh))*(.8+.4*h.x);let c=cos(h.z*40.);let sn=sin(h.z*40.);let r=vec3f(p.x*c-p.z*sn,p.y*.72,p.x*sn+p.z*c);o=put(q+r*s-F.cam.xyz);o.n=vec3f(n.x*c-n.z*sn,n.y,n.x*sn+n.z*c);o.uv=p*s;o.k=vec4f(h.y,0.,0.,2.);return o;}
struct Shot{m:mat4x4f,n:mat4x4f};@group(1) @binding(0) var<uniform> shot:Shot;
@vertex fn vsP(@location(0) p:vec3f,@location(1) n:vec3f,@location(2) uv:vec2f)->P{return P(shot.m*vec4f(p,1.),uv,(shot.n*vec4f(n,0.)).xyz,p);}
@fragment fn fsP(i:P)->@location(0) vec4f{var g=.35;let fine=step(1.5,i.uv.x);let t=textureSample(tW,sW,i.uv-vec2f(2.*fine,0.),i32(fine+.1));if(i.uv.x>=0.){if(t.a<.42){discard;}g=t.g/max(t.a,.2);}let n=normalize(i.n);return vec4f(n.xy*.5+.5,clamp((.12+g*.7+length(i.q.xz)*1.6+i.q.y*.12)*length(i.n),0.,1.),1.);}
`;
// ---------- the pilots and their canopies
export const PILOT=SCENE+/* wgsl */`
struct Who{b:array<mat4x4f,11>,o:array<mat4x4f,11>,a:vec4f,c:vec4f,u:vec4f,f:vec4f,d:array<vec4f,10>};   // bones now and a picture ago. a: flutter, air in the suit, colours, seconds. c: how far the canopy is open, u f: its up and forward. d: the suit (suit.js)
@group(1) @binding(0) var<storage,read> W:array<Who,2>;
`+SUIT_WGSL+/* wgsl */`// ---------- canopy: nine cells that swell, and the lines down to the shoulders
struct C{@builtin(position) p:vec4f,@location(0) rel:vec3f,@location(1) n:vec3f,@location(2) r:vec3f,@location(3) cp:vec4f,@location(4) pp:vec4f,@location(5) @interpolate(flat) k:vec2u};
struct IC{@location(0) p:vec3f,@location(1) n:vec3f,@location(2) k:f32,@builtin(instance_index) i:u32};
// open: 0 packed .. 1 full. the cells fill from the middle
fn blow(q:vec3f,k:f32,o:f32,t:f32)->vec3f{var p=q;let e=smoothstep(0.,1.,o);let wob=(1.-e)*.35+.012;p.x*=mix(.10,1.,e*e);p.z*=mix(.35,1.,sqrt(e));p.y=mix(p.y*.92,p.y,e)+select(0.,sin(p.x*2.1+t*9.)*wob*.5+sin(p.z*3.+t*13.)*wob*.3,k>.5);return p;}
@vertex fn vsC(i:IC)->C{let w=W[i.i];let m=w.b[1];let mo=w.o[1];var o:C;let q=blow(i.p,i.k,w.c.x,F.cam.w);let root=(m*vec4f(0.,.08,-.42,1.)).xyz;let r0=(mo*vec4f(0.,.08,-.42,1.)).xyz;
 // it hangs over the pilot: the frame is its own
 let U=w.u.xyz;let f=w.f.xyz;let R=cross(f,U);let rel=root+R*q.x+U*q.y-f*q.z;o.rel=rel;o.p=F.vp*vec4f(rel,1.);o.cp=F.vpN*vec4f(rel,1.);o.pp=F.vpP*vec4f(r0+R*q.x+U*q.y-f*q.z,1.);o.n=R*i.n.x+U*i.n.y-f*i.n.z;o.r=i.p;o.k=vec2u(u32(i.k),i.i);return o;}
@fragment fn fsC(i:C,@builtin(front_facing) ff:bool)->Out{let p=i.rel+F.cam.xyz;let v=normalize(-i.rel);var n=normalize(i.n);if(dot(n,v)<0.){n=-n;}let Es=sunC(p.y);let sl=shLand(p);if(i.k.x==0u){return Out(vec4f(vec3f(.25)*(Es*sl*.12+ambient(vec3f(0.,1.,0.))),1.),vel(i.cp,i.pp));}
 let c=floor((i.r.x/7.8+.5)*9.);let a=abs(c-4.);let w=i.k.y;var alb=W[w].d[3].rgb;if(a==1.){alb=W[w].d[1].rgb;}else if(a==2.){alb=W[w].d[2].rgb;}else if(a==3.){alb=W[w].d[1].rgb*.72;}else if(a>3.){alb=W[w].d[0].rgb*1.6;}
 let g=vnd(i.r*vec3f(3.,1.,2.));n=normalize(n+g.yzw*.12);let nl=dot(n,F.sun.xyz);var L=alb*(Es*sl*max(nl,0.)/PI+ambient(n)*.8);L+=pow(alb,vec3f(.8))*Es*sl*max(-nl,0.)*.16;return Out(vec4f(L,1.),vel(i.cp,i.pp));}
`;
// ---------- smoke, dust, snow in the air
export const PUFF=SCENE+/* wgsl */`
@group(1) @binding(0) var tDp:texture_depth_2d;
struct V{@builtin(position) p:vec4f,@location(0) q:vec2f,@location(1) c:vec4f,@location(2) rel:vec3f,@location(3) @interpolate(flat) k:f32,@location(4) @interpolate(flat) s:f32};
// a: place and size, b: way it goes in one shutter time and kind, c: colour and strength
@vertex fn vs(@builtin(vertex_index) vi:u32,@location(0) a:vec4f,@location(1) b:vec4f,@location(2) c:vec4f)->V{let q=array<vec2f,6>(vec2f(-1.,-1.),vec2f(1.,-1.),vec2f(1.,1.),vec2f(-1.,-1.),vec2f(1.,1.),vec2f(-1.,1.))[vi];let v=normalize(-a.xyz);var R=normalize(F.R.xyz);var U=cross(v,R);var l=0.;
 let side=b.xyz-dot(b.xyz,v)*v;l=length(side);var ax=a.w;if(l>a.w*.4){R=side/l;U=cross(v,R);ax=a.w+l;}let rel=a.xyz+R*q.x*ax+U*q.y*a.w;var o:V;o.rel=rel;o.p=F.vp*vec4f(rel,1.);o.q=q;o.c=vec4f(c.rgb,c.a*a.w/ax);o.k=b.w;o.s=a.w;return o;}
@fragment fn fs(i:V)->@location(0) vec4f{let r=dot(i.q,i.q);if(r>1.){discard;}let z=textureLoad(tDp,vec2i(i.p.xy),0);let w=1./i.p.w;let gap=.12/max(z,1e-6)-w;let soft=sat(gap/max(i.s,.05)*1.2)*smoothstep(.3,1.6,w);let p=i.rel+F.cam.xyz;var a=i.c.a*soft;let v=normalize(-i.rel);let Es=sunC(p.y)*shLand(p);
 if(i.k<.5){let t=textureSampleLevel(tZ,sW,i.q*.13+i.c.rg*3.+p.xz*.02,0.);a*=pow(1.-r,1.4)*(.45+1.1*t.r*t.g*2.);let co=dot(-v,F.sun.xyz);let n=normalize(vec3f(0.,.3,0.)+v+normalize(F.R.xyz)*i.q.x+normalize(F.U.xyz)*i.q.y);let L=i.c.rgb*(Es*(.10+.14*max(dot(n,F.sun.xyz),0.)+phM(co)*.55)+ambient(n)*.9);return vec4f(L*a,a);}
 a*=1.-r;return vec4f(i.c.rgb*(Es*(.12+phM(dot(-v,F.sun.xyz))*1.4)+amb[2].rgb)*a,a*.6);}
`;
// ---------- the moving air: thin lines that drift with it. gold where it rises, blue violet where it sinks. see streaks.js
export const AIRFLOW=SCENE+/* wgsl */`
@group(1) @binding(0) var tDp:texture_depth_2d;@group(1) @binding(1) var<storage,read> A:array<vec4f>;
const KN=10u;const SEG=8u;
struct V{@builtin(position) p:vec4f,@location(0) q:vec2f,@location(1) c:vec4f,@location(2) @interpolate(flat) s:f32};
fn at(o:u32,t:f32)->vec4f{let x=clamp(t,0.,1.)*f32(KN-1u);let i=min(u32(x),KN-2u);let f=x-f32(i);let a=A[o+max(i,1u)-1u];let b=A[o+i];let c=A[o+i+1u];let d=A[o+min(i+2u,KN-1u)];return b+.5*f*((c-a)+f*((2.*a-5.*b+4.*c-d)+f*(3.*(b-c)+d-a)));}
// A[0]: now, share of the lines that shows, strength, lines that are near ones. straight ahead they are fainter, the way has to stay clear
@vertex fn vs(@builtin(vertex_index) vi:u32,@builtin(instance_index) ii:u32)->V{var v:V;v.p=vec4f(2.,2.,2.,1.);let o=1u+ii*(KN+1u);let h=A[o];let age=A[0].x-h.x;if(h.w<=0.||age<=0.||age>h.y+h.z||fract(f32(ii)*.61803)>A[0].y*select(A[0].y,1.,ii>=u32(A[0].w))){return v;}
 let e=array<vec2u,6>(vec2u(0,0),vec2u(0,1),vec2u(1,1),vec2u(0,0),vec2u(1,1),vec2u(1,0))[vi%6u];let s=f32(vi/6u+e.x)/f32(SEG);let side=f32(e.y)*2.-1.;let t=clamp(age-h.z*(1.-s),0.,h.y)/h.y;let q=at(o+1u,t);let rel=q.xyz-F.cam.xyz;let d=length(rel);
 let g=at(o+1u,t+.02).xyz-at(o+1u,t-.02).xyz;let far=ii>=u32(A[0].w);let px=2.*length(F.U.xyz)*F.res.w*d;let w0=select(.018,.70,far);let w=max(w0,px*select(.62,.85,far))*(.25+.75*sin(PI*pow(s,1.5)));let n=cross(normalize(rel),g);let l=length(n);if(l<1e-6){return v;}
 let r=rel+n/l*side*w;v.p=F.vpN*vec4f(r,1.);v.q=vec2f(s,side);v.s=w;let up=q.w;let k=smoothstep(.15,2.6,abs(up)*select(1.7,1.,up>0.));var c=mix(vec3f(.86,.90,.95),select(vec3f(.40,.34,1.),vec3f(1.,.69,.14),up>0.),smoothstep(.12,.9,abs(up)));
 var a=h.w*A[0].z*(.10+.90*k)*smoothstep(0.,.35,s)*(1.-smoothstep(.93,1.,s)*.6);if(far){a*=smoothstep(230.,520.,d)*min(1.,1.5*exp(-d/2600.))*smoothstep(3300.,2700.,d)*smoothstep(0.,4.,age)*smoothstep(0.,6.,h.y+h.z-age);}else{a*=smoothstep(16.,70.,d)*smoothstep(310.,190.,d)*mix(.30,1.,smoothstep(.995,.90,dot(rel/d,F.F.xyz)))*smoothstep(0.,.8,age);}
 v.c=vec4f(c*(lum(sunC(rel.y+F.cam.y))*.17+lum(amb[2].rgb)*1.6),a);return v;}
@fragment fn fs(i:V)->@location(0) vec4f{let z=textureLoad(tDp,vec2i(i.p.xy),0);let gap=.12/max(z,1e-6)-1./i.p.w;let a=i.c.a*(1.-i.q.y*i.q.y)*sat(gap/(1.+i.s*2.));if(a<.003){discard;}return vec4f(i.c.rgb*a,a);}
`;
// ---------- the air between here and there: haze, mist in the valleys, and the shadows of the mountains in both
export const HAZE=SCENE+/* wgsl */`
@group(1) @binding(0) var tDp:texture_depth_2d;@group(1) @binding(1) var tV:texture_2d<f32>;
struct V{@builtin(position) p:vec4f,@location(0) q:vec2f};
@vertex fn vs(@builtin(vertex_index) i:u32)->V{let q=vec2f(f32(i&1u)*4.-1.,f32(i>>1u)*4.-1.);return V(vec4f(q,0.,1.),q);}
@fragment fn fs(i:V)->@location(0) vec4f{let uv=i.q*vec2f(.5,-.5)+.5;let z=textureLoad(tDp,vec2i(uv*F.res.xy),0);let sky=z<=0.;let w=select(.12/max(z,1e-7),26000.,sky);let ray=F.F.xyz+F.R.xyz*i.q.x+F.U.xyz*i.q.y;let l=length(ray);let d=ray/l;let D=min(w*l,45000.);let j=ign(i.p.xy);let co=dot(d,F.sun.xyz);let pR=phR(co);let pM=phM(co);let pF=mix(hg(co,.72),hg(co,.1),.4);
 var L=vec3f(0.);var th=1.;var t0=0.;let N=22.;for(var k=0.;k<N;k+=1.){let e=(k+1.)/N;let t1=D*e*e;let dt=t1-t0;let t=t0+dt*j;t0=t1;let p=F.cam.xyz+d*t;let h=max(p.y*.001,0.);let m=med(h,F.fog.w);let sh=shLand(p);let g=lay(p.xz).x;
  // mist: thickest over low ground, in slow banks
  let bk=textureSampleLevel(tZ,sW,p.xz/2700.+F.cam.w*.0006,0.).r*textureSampleLevel(tZ,sW,p.xz/900.-F.cam.w*.0011+p.y/1500.,0.).g*3.2;let fg=F.fog.x*(exp(-max(p.y-F.fog.z,0.)/F.fog.y)*bk+.035*exp(-max(p.y-F.fog.z,0.)/900.));
  let mu=F.sun.y;let Ts=T(h,mu)*E0;let ms=Ms(h,mu)*E0;var S:vec3f;var ex:f32;if(sky){S=Ts*sh*fg*pF+ms*fg*1.3;ex=fg;}else{S=Ts*sh*(m.ray*pR+m.mie*pM+fg*pF)+ms*(m.ray+m.mie+fg*1.3);ex=lum(m.ext)+fg;}
  let q=exp(-ex*dt*.001);L+=th*S*(1.-q)/max(ex,1e-6);th*=q;}
 // the eye takes the violet out of distant shade
 return vec4f(mix(vec3f(lum(L)),L,.86)*vec3f(.90,1.02,.96),th);}
@fragment fn up(i:V)->@location(0) vec4f{let P=vec2i(i.p.xy);let z=textureLoad(tDp,P,0);let N=vec2f(textureDimensions(tV));let q=i.p.xy*F.res.zw*N-.5;let b=floor(q);let f=q-b;var s=vec4f(0.);var ws=0.;for(var k=0;k<4;k++){let o=vec2f(f32(k&1),f32(k>>1));let c=clamp(b+o,vec2f(0.),N-1.);let w0=mix(1.-f,f,o);let zc=textureLoad(tDp,vec2i((c+.5)/N*F.res.xy),0);let w=w0.x*w0.y/(.001+abs(log2((zc+1e-6)/(z+1e-6))))+1e-6;s+=w*textureLoad(tV,vec2i(c),0);ws+=w;}return s/ws;}
`;
// ---------- what the camera makes of it
export const POST=FRAME+/* wgsl */`
@group(0) @binding(1) var s:sampler;@group(0) @binding(2) var a:texture_2d<f32>;@group(0) @binding(3) var b:texture_2d<f32>;@group(0) @binding(4) var c_:texture_2d<f32>;@group(0) @binding(5) var z:texture_depth_2d;
struct V{@builtin(position) p:vec4f,@location(0) uv:vec2f};
@vertex fn vs(@builtin(vertex_index) i:u32)->V{let q=vec2f(f32(i&1u)*4.-1.,f32(i>>1u)*4.-1.);return V(vec4f(q,0.,1.),q*vec2f(.5,-.5)+.5);}
fn sq(c:vec3f)->vec3f{return c/(1.+lum(c));}fn un(c:vec3f)->vec3f{return c/max(1.-lum(c),1e-3);}
// steady: this picture and the ones before it. a new, b old, c_ how things moved
fn cub(t:texture_2d<f32>,uv:vec2f)->vec3f{let r=vec2f(textureDimensions(t));let p=uv*r;let q=floor(p-.5)+.5;let f=p-q;let w0=f*(-.5+f*(1.-.5*f));let w1=1.+f*f*(-2.5+1.5*f);let w2=f*(.5+f*(2.-1.5*f));let w3=f*f*(-.5+.5*f);let w12=w1+w2;let t0=(q-1.)/r;let t3=(q+2.)/r;let tm=(q+w2/w12)/r;var o=vec4f(0.);
 o+=vec4f(textureSampleLevel(t,s,vec2f(tm.x,t0.y),0.).rgb,1.)*w12.x*w0.y;o+=vec4f(textureSampleLevel(t,s,vec2f(t0.x,tm.y),0.).rgb,1.)*w0.x*w12.y;o+=vec4f(textureSampleLevel(t,s,tm,0.).rgb,1.)*w12.x*w12.y;o+=vec4f(textureSampleLevel(t,s,vec2f(t3.x,tm.y),0.).rgb,1.)*w3.x*w12.y;o+=vec4f(textureSampleLevel(t,s,vec2f(tm.x,t3.y),0.).rgb,1.)*w12.x*w3.y;return max(o.rgb/o.a,vec3f(0.));}
@fragment fn taa(i:V)->@location(0) vec4f{let P=vec2i(i.p.xy);let M=vec2i(textureDimensions(a))-1;var m1=vec3f(0.);var m2=vec3f(0.);var cur=vec3f(0.);var wc=0.;var zb=-1.;var zp=P;for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){let q=clamp(P+vec2i(x,y),vec2i(0),M);let k=sq(max(textureLoad(a,q,0).rgb,vec3f(0.)));m1+=k;m2+=k*k;let o=vec2f(f32(x),f32(y))-F.post.xy;let w=exp(-2.3*dot(o,o));cur+=k*w;wc+=w;let d=textureLoad(z,q,0);if(d>zb){zb=d;zp=q;}}}
 cur/=wc;m1/=9.;m2/=9.;let sd=sqrt(max(m2-m1*m1,vec3f(0.)));let v=textureLoad(c_,zp,0).xy;let uv=i.uv-v;if(F.dcam.w<0.||any(uv<vec2f(0.))||any(uv>vec2f(1.))){return vec4f(un(cur),1.);}var h=sq(cub(b,uv));let lo=m1-sd*1.15;let hi=m1+sd*1.15;let ct=(lo+hi)*.5;let ex=(hi-lo)*.5+1e-5;let dv=abs(h-ct)/ex;let mx=max(dv.x,max(dv.y,dv.z));if(mx>1.){h=ct+(h-ct)/mx;}
 let sp=length(v*F.res.xy);return vec4f(un(mix(h,cur,mix(.075,.16,sat(sp/22.)))),1.);}
// the shutter stays open for a while: everything is drawn out along the way it moves, only what moves with the camera stays sharp. a picture, c_ movement
fn lz(p:vec2i)->f32{return .12/max(textureLoad(z,p,0),1e-6);}
// how far a point without end has moved in the picture: that is the turning alone. nine tenths of it are left out, or every bank would wipe out the mountains
fn turned(uv:vec2f)->vec2f{let q=vec2f(uv.x*2.-1.,1.-uv.y*2.);let a=F.vpP*vec4f(F.F.xyz+F.R.xyz*q.x+F.U.xyz*q.y,0.);return uv-(a.xy/a.w*vec2f(.5,-.5)+.5);}
fn drawn(p:vec2i,tn:vec2f)->vec2f{let a=textureLoad(c_,p,0).xy;let b=a-tn*.9;return select(a,b,dot(b,b)<dot(a,a));}
@fragment fn blur(i:V)->@location(0) vec4f{let P=vec2i(i.p.xy);let c0=textureLoad(a,P,0).rgb;let z0=lz(P);let as_=vec2f(F.res.x*F.res.w,1.);let rd=i.uv-F.post.zw;let e=length(rd*as_);
 // toward the rim the streaks grow, more than a real shutter would make them
 let k=F.look.x*(1.+F.look.y*smoothstep(.12,.75,e)*1.5*(1.-smoothstep(20.,130.,z0)));let tn=turned(i.uv);var v=drawn(P,tn)*k;let mv=.06;let l=length(v*as_);if(l>mv){v*=mv/l;}
 // somebody still in front of a rushing slope: his outline takes no part in the streaks behind him
 let px=length(v*F.res.xy);if(px<.7){return vec4f(c0,1.);}let j=ign(i.p.xy)-.5;var s_=vec3f(0.);var w=0.;let n=f32(clamp(i32(px*.8),6,20));for(var q=0.;q<n;q+=1.){let t=(q+.5+j)/n-.5;let uv=i.uv+v*t;let Q=clamp(vec2i(uv*F.res.xy),vec2i(0),vec2i(F.res.xy)-1);let zq=lz(Q);let vq=length(drawn(Q,tn)*k*F.res.xy);var g=1.;if(zq<z0*.93-.3){g=sat(vq/px*1.6-.55);}let smp=textureSampleLevel(a,s,uv,0.).rgb;s_+=sq(smp)*g;w+=g;}
 if(w<.5){return vec4f(c0,1.);}return vec4f(un(s_/w),1.);}
@fragment fn down(i:V)->@location(0) vec4f{let e=1./vec2f(textureDimensions(a));var c=vec3f(0.);for(var k=0;k<4;k++){let o=(vec2f(f32(k&1),f32(k>>1))*2.-1.)*e;let t=min(textureSampleLevel(a,s,i.uv+o,0.).rgb,vec3f(160.));c+=t/(1.+lum(t)*.06);}c*=.25;return vec4f(c/max(1.-lum(c)*.06,.05),1.);}
@fragment fn up(i:V)->@location(0) vec4f{let e=1./vec2f(textureDimensions(b));var c=vec3f(0.);for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){c+=textureSampleLevel(b,s,i.uv+vec2f(f32(x),f32(y))*e,0.).rgb*f32((2-abs(x))*(2-abs(y)))/16.;}}return vec4f(mix(textureSampleLevel(a,s,i.uv,0.).rgb,c,.62),1.);}
// how bright it all is. the eye takes a moment to follow. a small picture, b what it was
@fragment fn meter(i:V)->@location(0) vec4f{var l=0.;var w=0.;for(var y=0;y<8;y++){for(var x=0;x<12;x++){let u=(vec2f(f32(x),f32(y))+.5)/vec2f(12.,8.);let k=.35+smoothstep(.7,.1,length(u-vec2f(.5,.55)));l+=k*log2(clamp(lum(textureSampleLevel(a,s,u,0.).rgb),.01,30.));w+=k;}}let g=exp2(l/w);let e=clamp(.20/g*pow(g/.9,.22),.05,1.6);let p=textureLoad(b,vec2i(0),0).x;if(F.dcam.w<0.||!(p>.001&&p<50.)){return vec4f(e);}return vec4f(exp2(mix(log2(p),log2(e),1.-exp(-abs(F.dcam.w)*select(1.3,2.6,e<p)))));}
// tone curve after T. Lottes and others (AgX), with a little more colour in it
fn agx(c0:vec3f)->vec3f{let m=mat3x3f(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);var c=m*max(c0,vec3f(1e-7));c=clamp((log2(max(c,vec3f(1e-10)))+12.47393)/16.5,vec3f(0.),vec3f(1.));let x2=c*c;let x4=x2*x2;c=15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+.4298*x2+.1191*c-.00232;
 let l=lum(c);c=pow(max(c,vec3f(0.)),vec3f(1.16,1.18,1.20));c=mix(vec3f(lum(c)),c,1.24);let n=mat3x3f(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);return clamp(n*c,vec3f(0.),vec3f(1.));}
fn sunSeen()->vec3f{let S=F.vpN*vec4f(F.sun.xyz,0.);if(S.w<=0.){return vec3f(0.);}let q=S.xy/S.w*vec2f(.5,-.5)+.5;var n=0.;for(var k=0;k<25;k++){let u=q+(vec2f(f32(k%5),f32(k/5))-2.)*vec2f(.0016*F.res.w*F.res.x*0.+.0016,.0024);if(all(u>vec2f(0.))&&all(u<vec2f(1.))&&textureLoad(z,vec2i(u*F.res.xy),0)<=0.){n+=.04;}}return vec3f(q,n);}
@fragment fn comp(i:V)->@location(0) vec4f{let as_=F.res.x*F.res.w;let d=(i.uv-.5)*vec2f(as_,1.);let r2=dot(d,d);let k=(1.+.045*r2)/(1.+.045*(as_*as_*.25+.25));let uv=.5+(i.uv-.5)*k;let ca=(uv-.5)*r2*.0022;let e=F.res.zw;
 let m=textureSampleLevel(a,s,uv,0.).rgb;var c=vec3f(textureSampleLevel(a,s,uv+ca,0.).r,m.g,textureSampleLevel(a,s,uv-ca,0.).b);
 // a little sharper than the lens
 let n0=textureSampleLevel(a,s,uv+vec2f(e.x,0.),0.).rgb+textureSampleLevel(a,s,uv-vec2f(e.x,0.),0.).rgb+textureSampleLevel(a,s,uv+vec2f(0.,e.y),0.).rgb+textureSampleLevel(a,s,uv-vec2f(0.,e.y),0.).rgb;let l0=lum(sq(m));let l1=lum(sq(n0*.25));c*=clamp(1.+(l0-l1)*1.15/max(l0,.02),.72,1.38);
 let bl=textureSampleLevel(b,s,uv,0.).rgb;c=mix(c,bl,.075);
 let S=sunSeen();if(S.z>0.){let q=(uv-S.xy)*vec2f(as_,1.);let l=length(q);let an=atan2(q.y,q.x);let E=vec3f(17.,12.5,7.8);let ak=round((an+.3)*2.5464791);let da=an+.3-ak/2.5464791;let hr=fract(sin((ak+7.)*12.9898)*43758.5453);let st=exp(-pow(l*sin(da)/(.0018+.003*exp(-l*30.)),2.))*pow(max(1.-l/mix(.10,.30,hr*hr),0.),1.6);c+=E*S.z*(st*.40+.012/(1.+l*l*90.));
  let g=(vec2f(1.)-uv-S.xy+vec2f(0.));for(var j=0;j<4;j++){let t=array<f32,4>(-.35,.28,.62,1.25)[j];let o=.5+(S.xy-.5)*-t;let r=length((uv-o)*vec2f(as_,1.));let R=array<f32,4>(.05,.022,.035,.09)[j];c+=E*array<vec3f,4>(vec3f(1.,.6,.3),vec3f(.5,.9,.6),vec3f(1.,.5,.2),vec3f(.5,.6,1.))[j]*.0016*S.z*smoothstep(R,R*.86,r)*(.5+.5*smoothstep(R*.4,R,r));}}
 c*=textureLoad(c_,vec2i(0),0).x*F.look.w*(1.-.34*pow(r2/(as_*as_*.25+.25),1.3));
 c=agx(c*1.55);
 // warm lights, cool shade
 let l=lum(c);c=mix(c,c*vec3f(1.02,1.0,.965),smoothstep(.35,.95,l));c=mix(c,c*vec3f(.975,1.,1.03),smoothstep(.35,.0,l)*.8);
 let gr=ign(i.p.xy*1.37+17.)+ign(i.p.yx*1.13+3.)-1.;c+=gr*.017*(1.-l*.6);c=mix(c,vec3f(1.,.955,.86),F.look.z);return vec4f(c,1.);}
`;
// ---------- grass round the camera: nine corners make a blade, five blades a tuft. where it stands is worked out here, nothing is stored
export const GRASS=SCENE+/* wgsl */`
override GN:i32=190;override GS:f32=.40;override GK:f32=1.;override GI:f32=0.;
struct G{@builtin(position) p:vec4f,@location(0) rel:vec3f,@location(1) n:vec3f,@location(2) c:vec3f,@location(3) cp:vec4f,@location(4) pp:vec4f,@location(5) t:f32};
@vertex fn vs(@builtin(vertex_index) vi:u32,@builtin(instance_index) ii:u32)->G{var o:G;o.p=vec4f(0.,0.,-1.,1.);let cell=vec2i(floor(F.cam.xz/GS))+vec2i(i32(ii)%GN-GN/2,i32(ii)/GN-GN/2);let h=vec4f(h3(vec3i(cell,5)),h3(vec3i(cell,6)),h3(vec3i(cell,7)),h3(vec3i(cell,8)));let g=(vec2f(cell)+h.xy)*GS;let R=f32(GN)*GS*.5;let dh=distance(g,F.cam.xz);if(dh>R||dh<GI||(dh>9.&&dot(g-F.cam.xz,F.F.xz)<-.25*dh*length(F.F.xz))){return o;}
 let n2=nor(g,0.);let ny=sqrt(max(.02,1.-n2.x*n2.x-n2.y*n2.y));if(ny<.5){return o;}var q=vec3f(g.x,land(g,.3).x,g.y);if(q.y<F.misc.z+.4){return o;}let w=grassy(q,ny);if(h.z>w*1.15){return o;}
 let N=vec3f(n2.x,ny,n2.y);let d=distance(q,F.cam.xyz);q+=N*(bump4(q,ny).x+micro(q,ny).x*(1.-smoothstep(44.,72.,d)));
 let b=vi/9u;let v=array<vec2f,9>(vec2f(-1.,0.),vec2f(1.,0.),vec2f(-.72,.55),vec2f(-.72,.55),vec2f(1.,0.),vec2f(.72,.55),vec2f(-.72,.55),vec2f(.72,.55),vec2f(0.,1.))[vi%9u];
 let r=fract(h.w*vec3f(17.3,31.7,53.1)+f32(b)*vec3f(.618,.381,.717));let a=r.x*6.2832;let D=vec2f(cos(a),sin(a));let size=GK*smoothstep(GI,GI*1.3+.01,dh)*(1.-smoothstep(R*.72,R,dh))*(.55+.6*w);let tall=(.12+.24*r.y*r.y+.10*h.x)*size;let lean=(.25+.75*r.z)*tall;
 let wind=(sin(F.cam.w*2.3+q.x*.35+q.z*.22)*.6+sin(F.cam.w*5.1+q.x*1.3)*.25)*.18*tall;let at=q+vec3f(D.x,0.,D.y)*(.03+.09*r.y)*GK+vec3f(D.x*lean+wind,0.,D.y*lean)*v.y*v.y+N*tall*v.y*(1.-.25*v.y*r.z);
 // a blade is never thinner than a dot of the picture, or it would flicker
 let S=vec3f(-D.y,0.,D.x);let wide=max(.0075*size*(1.+r.z),0.)+d*.00042;o.rel=at+S*v.x*wide-F.cam.xyz;o.p=F.vp*vec4f(o.rel,1.);o.cp=F.vpN*vec4f(o.rel,1.);o.pp=F.vpP*vec4f(o.rel+F.dcam.xyz,1.);o.n=normalize(N*1.2+vec3f(D.x,.2,D.y)*.55);
 var c=bladeC(q)*mix(vec3f(.70,.80,.66),vec3f(1.22,1.18,.92),r.y);c=mix(c,vec3f(lum(c))*vec3f(1.75,1.45,.85),step(.84,r.z)*.6);
 // here and there one is in flower
 if(h.x>.93&&b==0u&&i32(F.misc.y)!=1){let f=fract(h.w*91.);c=mix(c,select(select(vec3f(.75,.74,.70),vec3f(.80,.55,.05),f>.4),vec3f(.35,.16,.62),f>.75),step(.9,v.y)*.9);}
 o.c=c;o.t=v.y;return o;}
@fragment fn fs(i:G)->Out{let p=i.rel+F.cam.xyz;let v=normalize(-i.rel);let n=normalize(i.n);var sh=shLand(p+vec3f(0.,.8,0.));if(sh>0.){sh*=shMap(i.rel,n,i.p.xy);}let Es=sunC(p.y);let nl=dot(n,F.sun.xyz);let ao=mix(.42,1.,i.t);
 let L=i.c*(Es*sh*(max(nl*.7+.3,0.)/PI*ao+vec3f(1.15,1.05,.42)*.17*pow(sat(dot(-v,F.sun.xyz)*.5+.5),3.)*i.t)+ambient(n)*ao*.95);return Out(vec4f(L,1.),vel(i.cp,i.pp));}
`;
// ---------- houses: plaster below, dark wood above, a wide roof
export const HOUSE=SCENE+/* wgsl */`
struct I{@location(0) p:vec3f,@location(1) n:vec3f,@location(2) k:f32,@location(3) a:vec4f,@location(4) b:vec4f};
struct V{@builtin(position) p:vec4f,@location(0) rel:vec3f,@location(1) n:vec3f,@location(2) q:vec3f,@location(3) cp:vec4f,@location(4) pp:vec4f,@location(5) @interpolate(flat) k:vec4f,@location(6) m:vec3f};
fn at(i:I)->vec3f{let c=cos(i.b.z);let s=sin(i.b.z);let g=select(F.ring.z,1.,all(abs(i.a.xz-SIZE*.5)<vec2f(SIZE*.5)));let q=i.p*vec3f(i.b.x,i.a.w*g,i.b.y);return vec3f(q.x*c-q.z*s,q.y,q.x*s+q.z*c)+i.a.xyz-F.cam.xyz;}
@vertex fn vs(i:I)->V{let c=cos(i.b.z);let s=sin(i.b.z);var o:V;o.rel=at(i);o.p=F.vp*vec4f(o.rel,1.);o.cp=F.vpN*vec4f(o.rel,1.);o.pp=F.vpP*vec4f(o.rel+F.dcam.xyz,1.);let n=normalize(i.n/vec3f(i.b.x,i.a.w,i.b.y));o.m=n;o.n=vec3f(n.x*c-n.z*s,n.y,n.x*s+n.z*c);o.q=i.p*vec3f(i.b.x,i.a.w,i.b.y);o.k=vec4f(i.k,i.b.w,i.a.w,0.);return o;}
@vertex fn vsS(i:I)->@builtin(position) vec4f{return F.la*vec4f(at(i),1.);}
@vertex fn vsS1(i:I)->@builtin(position) vec4f{return F.lb*vec4f(at(i),1.);}
@fragment fn fs(i:V)->Out{let p=i.rel+F.cam.xyz;let d=length(i.rel);let v=-i.rel/d;var n=normalize(i.n);let n0=n;let r=i.k.y;let side=select(i.q.x,i.q.z,abs(i.m.x)>.5);var alb=vec3f(.3);var ro=.8;let up=vec3f(0.,1.,0.);let X=normalize(cross(up,n+vec3f(1e-4)));
 let wd=textureSample(tD,sW,vec2f(side,-i.q.y)/2.6+r*7.,8).rgb;let wn=textureSample(tDn,sW,vec2f(side,-i.q.y)/2.6+r*7.,8).rg*2.-1.;let slope=length(i.q.yz*vec2f(1.,1.));let rf=textureSample(tD,sW,vec2f(i.q.x,slope)/3.2+r*3.,9).rgb;let rn=textureSample(tDn,sW,vec2f(i.q.x,slope)/3.2+r*3.,9).rg*2.-1.;
 if(i.k.x<.5){let low=step(i.q.y,2.5+fract(r*9.));let modern=step(.72,fract(r*5.7));alb=mix(wd*mix(vec3f(.55,.42,.32),vec3f(1.15,.95,.75),fract(r*3.3)),mix(vec3f(.74,.72,.67),vec3f(.62,.55,.44),fract(r*13.)),max(low,modern));n=normalize(n+(X*wn.x+up*wn.y)*.6*(1.-max(low,modern)));
  // windows in rows, with frames and shutters
  let c=vec2f(side/2.3+.5,(i.q.y-.2)/2.65);let f=fract(c)-vec2f(.5,.52);let wl=smoothstep(110.,60.,d);if(i.q.y>.3&&i.q.y<i.k.z*.86){let win=step(abs(f.x),.20)*step(abs(f.y),.24);let fr=step(abs(f.x),.235)*step(abs(f.y),.275);let shu=step(abs(abs(f.x)-.325),.085)*step(abs(f.y),.26)*step(.35,fract(r*21.));alb=mix(alb,mix(vec3f(.05,.13,.07),vec3f(.22,.05,.03),step(.5,fract(r*31.))),shu*.9);alb=mix(alb,vec3f(.72,.70,.66),fr);alb=mix(alb,vec3f(.018,.022,.028),win*(1.-.85*max(step(abs(f.x),.012),step(abs(f.y-.06),.012))));ro=mix(ro,.12,win);if(win>.5){n=n0;}}}
 else if(i.k.x<1.5){alb=rf*mix(vec3f(.42,.34,.29),vec3f(.60,.30,.21),step(.55,fract(r*17.)));n=normalize(n+(X*rn.x+up*rn.y)*.6);}else if(i.k.x<2.5){alb=wd*.45;}else if(i.k.x<3.5){alb=vec3f(.76,.77,.78)*(1.-.16*step(.95,fract(i.q.y/2.1)));ro=.42;}else if(i.k.x<4.5){alb=vec3f(.045,.047,.05);ro=.5;}else if(i.k.x<5.5){alb=vec3f(.50,.035,.02);ro=.3;}else{alb=vec3f(.012,.015,.02);ro=.12;}
 var sh=shLand(p+vec3f(0.,1.5,0.));if(sh>0.&&d<420.){sh*=shMap(i.rel,n0*2.,i.p.xy);}let Es=sunC(p.y);let ao=mix(.6,1.,sat(i.q.y*.3+.2))*select(1.,.55,i.k.x>1.5&&i.k.x<2.5);var L=alb*(Es*sh*max(dot(n,F.sun.xyz),0.)/PI+ambient(n)*ao)+Es*sh*ggx(n,v,F.sun.xyz,ro,.04);
 if(ro<.2){let q=reflect(-v,n0);L+=skyL(normalize(vec3f(q.x,abs(q.y)+.03,q.z)))*(.06+.9*pow(1.-sat(dot(n0,v)),5.));}return Out(vec4f(L,1.),vel(i.cp,i.pp));}
`;
