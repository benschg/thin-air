// The shaders for headsets, WebGL2: the same places as in wgsl.js, but everything that can be is worked out per corner or painted
// beforehand, and there is one pass only. Positions are relative to the head (rel = p - cam).
import { FINE, CELL, FAR, FCELL, FOFF, SIZE } from './courses.js';
import { UNDER_GL } from './laid.js';
import { RICHLAND, RIFT, SWARD, CLOUDBANK } from './rich.js';
export { SKYBAKE, SKYSHADE, LUMPS } from './rich.js';
import { SKIN_GLSL, SUIT_VS, SUIT_FS } from './suit.js';
const F = x => (Number.isInteger(x) ? x + '.' : '' + x);
export const NAMES = [
  'tH',
  'tHf',
  'tN',
  'tNf',
  'tC',
  'tD',
  'tDn',
  'tZ',
  'tW',
  'tB',
  'tP',
  'tPf',
  'tSky',
  'tTs',
  'tMe',
  'tX',
  'tHr',
  'tNr',
  'tPr',
  'tF',
  'tRt',
  'tL',
  'tCl',
]; // each has its own unit, always the same
// tone curve after T. Lottes and others (AgX), as in the flat version
export const TONE = `vec3 tone(vec3 c0) {
  const mat3 m=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,
    .0792237451477643,.0791661274605434,.879142973793104);
  vec3 c=m*max(c0*misc.z*1.85,vec3(1e-7)); c=clamp((log2(max(c,vec3(1e-10)))+12.47393)/16.5,0.,1.); vec3 x2=c*c,x4=x2*x2;
  c=15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+.4298*x2+.1191*c-.00232;
  float l=lum(c); c=pow(max(c,vec3(0.)),vec3(1.33,1.35,1.37))*1.06; c=mix(vec3(lum(c)),c,1.27);
  const mat3 n=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,
    -.0990297440797205,-.0989611768448433,1.15107367264116);
  c=clamp(n*c,0.,1.);
  l=lum(c); c=mix(c,c*vec3(1.02,1.0,.965),smoothstep(.35,.95,l)); return mix(c,c*vec3(.975,1.,1.03),smoothstep(.35,.0,l)*.8);
}
`;
// o: kind of land, lite: for a headset by itself, N cell rough: how fine the near map is (as nearMap in wgsl.js), pb: by how many
// steps its photo is finer than 4096 dots. ring: the middle ring and the finer wide map of a strong computer,
// {ring:{n,cell,off},wide:{n,cell,off}} (as OUTER in wgsl.js)
export const HEAD = (o = {}) => `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray;
precision highp samplerCube;
#define KIND ${o.kind | 0}
#define LITE ${o.lite ? 1 : 0}
#define RINGED ${o.ring ? 1 : 0}
#define F32 ${o.f32 ? 1 : 0}
layout(std140) uniform Fr{mat4 vp;vec4 cam,sun,misc,fog,tint,shw,sLo,sHi,ms,amb[6],mL[3],gm,me,SX,SY,mL2,rk,lk,cl;};
// cam.w seconds. sun.w height in km the sky is made for. misc: level of the water, snow line, exposure, how far grass stands. me:
// the middle of what throws the player's shadow, .w how far it reaches, m, 0 if there is none. SX SY: across the sunlight, their
// .w the middle of the landing place, x z. mL: how bright each ground picture is on average. rk: colour of the bare walls, .w how
// clearly they lie in beds. lk: up to where grass holds on them, how high the mountains beyond the map are, height of the clouds,
// how much of the sky they cover. cl: the picture of their shade, as in wgsl.js
uniform sampler2D tH,tHf,tN,tNf,tC,tZ,tP,tPf,tTs,tMe,tX,tCl; uniform sampler2DArray tD,tDn,tW,tB; uniform samplerCube tSky;
${o.ring ? `uniform sampler2D tHr,tNr,tPr,tRt;uniform sampler2DArray tF;const float RNUM=${F(o.ring.ring.n)},RCELL=${F(o.ring.ring.cell)},ROFF=${F(o.ring.ring.off)},RSIZE=${F(o.ring.ring.n * o.ring.ring.cell)};` : ''} const float PI=3.14159265,FINE=${F(o.N || FINE)},CELL=${F(o.cell || CELL)},ROUGH=${F(o.rough || 1)},PB=${F(o.pb || 0)},NLEV=${F(o.N > FAR ? 8 : 6)},FAR=${F(o.ring ? o.ring.wide.n : FAR)},FCELL=${F(o.ring ? o.ring.wide.cell : FCELL)},FOFF=${F(FOFF)},SIZE=${F(SIZE)},TALL=17.;
// what a dot of a height map says: how high the ground lies there, and how high its shade reaches (see hs in wgsl.js)
vec2 hs(vec4 v){return F32==1?v.xy:vec2(v.x+v.y,v.z+v.w);}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));} float sat(float x){return clamp(x,0.,1.);}
#define snow() (misc.y<9000.)
float mean(int l){return l<12?mL[l>>2][l&3]:mL2[l&3];}
vec3 sunC(float y){return vec3(1.07,1.01,.92)*mix(sLo.rgb,sHi.rgb,clamp(y/4500.,0.,1.));}
vec3 ambient(vec3 n) {
  vec3 q=n*n,s=step(0.,n);
  return mix(amb[1].rgb,amb[0].rgb,s.x)*q.x+mix(amb[3].rgb,amb[2].rgb,s.y)*q.y+mix(amb[5].rgb,amb[4].rgb,s.z)*q.z;
}
vec3 skyL(vec3 d){return textureLod(tSky,d,LITE==1?2.:3.).rgb;}
float hg(float c,float g){float q=1.+g*g-2.*g*c;return .0795775*(1.-g*g)/(q*sqrt(q));}
// the air between here and there: what it adds and how much it lets through. sh: how much of the way lies in the sun
float layer(float a,float b,float z,float H) {
  a-=z; b-=z; float d=b-a; if(abs(d)<1.)return exp(-max(a,0.)/H); float fa=a<0.?a:H*(1.-exp(-a/H)),fb=b<0.?b:H*(1.-exp(-b/H));
  return (fb-fa)/d;
}
vec4 air(vec3 rel,float sh) {
  float d=length(rel); vec3 v=rel/max(d,1e-3); float a=cam.y,b=cam.y+rel.y,D=min(d,45000.)*.001;
  float r=layer(a,b,0.,8000.),m=.003996*fog.w*layer(a,b,0.,1200.);
  float f=fog.x*(layer(a,b,fog.z,fog.y)*.72+.035*layer(a,b,fog.z,900.)); vec3 br=vec3(.005802,.013558,.0331)*r;
  float ex=lum(br)+m*1.11+f+.0015*r; float co=dot(v,sun.xyz);
  float pR=.0596831*(1.+co*co),pM=mix(hg(co,.80),hg(co,.35),.45),pF=mix(hg(co,.72),hg(co,.1),.4);
  vec3 Es=sunC((a+b)*.5); vec3 S=Es*sh*(br*pR+m*pM+f*pF)+ms.rgb*(br+m+f*1.3); float T=exp(-ex*D); S*=(1.-T)/ex;
  return vec4(mix(vec3(lum(S)),S,.90)*vec3(.93,1.,.99),T);
}
${TONE}`;
// heights, slopes and the shade of the mountains
export const GROUND = `
float rim(vec2 p){float e=min(min(p.x,p.y),SIZE-max(p.x,p.y));return smoothstep(40.,230.,e);}
vec4 spl(sampler2D t,vec2 q,float l) {
  vec2 N=vec2(textureSize(t,int(l))); vec2 i=floor(q),f=q-i,a=1.-f;
  vec2 w0=a*a*a/6.,w1=(4.+3.*f*f*f-6.*f*f)/6.,w3=f*f*f/6.,w2=1.-w0-w1-w3,g0=w0+w1,g1=w2+w3,h0=(i-1.+w1/g0+.5)/N,
    h1=(i+1.+w3/g1+.5)/N;
  return g0.y*(g0.x*textureLod(t,h0,l)+g1.x*textureLod(t,vec2(h1.x,h0.y),l))+g1.y
    *(g0.x*textureLod(t,vec2(h0.x,h1.y),l)+g1.x*textureLod(t,h1,l));
}
#if RINGED
float rimR(vec2 p){float e=min(min(p.x,p.y)-ROFF,ROFF+RSIZE-max(p.x,p.y));return smoothstep(60.,700.,e);}
vec2 landF(vec2 p,float sp) {
  float w=rimR(p); vec2 o=vec2(0.);
  if(w>0.){float l=clamp(floor(log2(sp/RCELL)+.5),0.,8.);vec4 v=spl(tHr,((p-ROFF)/RCELL+.5)/exp2(l)-.5,l);o+=w*hs(v);}
  if(w<1.){float l=clamp(floor(log2(sp/FCELL)+.5),0.,8.);vec4 v=spl(tHf,((p-FOFF)/FCELL+.5)/exp2(l)-.5,l);o+=(1.-w)*hs(v);}
  return o;
}
vec2 layF(vec2 p) {
  float w=rimR(p); vec2 o=vec2(0.); if(w>0.){vec4 v=textureLod(tHr,((p-ROFF)/RCELL+.5)/RNUM,0.);o+=w*hs(v);}
  if(w<1.){vec4 v=textureLod(tHf,((p-FOFF)/FCELL+.5)/FAR,0.);o+=(1.-w)*hs(v);} return o;
}
vec4 norF(vec2 p,float l) {
  float w=rimR(p); vec4 o=vec4(0.); if(w>0.)o+=w*textureLod(tNr,((p-ROFF)/RCELL+.5)/RNUM,max(0.,l-log2(RCELL/CELL)));
  if(w<1.)o+=(1.-w)*textureLod(tNf,((p-FOFF)/FCELL+.5)/FAR,max(0.,l-log2(FCELL/CELL))); return o;
}
vec3 photoF(vec2 p,vec2 a,vec2 b) {
  float w=rimR(p); vec3 o=vec3(0.); if(w>0.)o+=w*textureGrad(tPr,((p-ROFF)/RCELL+.5)/RNUM,a/RSIZE,b/RSIZE).rgb;
  if(w<1.)o+=(1.-w)*textureGrad(tPf,((p-FOFF)/FCELL+.5)/FAR,a/40960.,b/40960.).rgb; return o;
}
// what lies there: wood, how much of it bears leaves, water, ice
vec4 outer(vec2 p) {
  float w=rimR(p); vec4 o=vec4(0.); if(w>0.)o+=w*textureLod(tF,vec3((p-ROFF+RCELL*.5)/RSIZE,0.),0.);
  if(w<1.)o+=(1.-w)*textureLod(tF,vec3((p-FOFF+FCELL*.5)/40960.,1.),0.); return o;
}
#endif
vec2 land(vec2 p,float sp) {
  float w=rim(p); vec2 o=vec2(0.);
  if(w>0.){float l=clamp(floor(log2(sp/CELL)+.5),0.,NLEV);vec4 v=spl(tH,(p/CELL+.5)/exp2(l)-.5,l);o+=w*hs(v);}
#if RINGED
  if(w<1.)o+=(1.-w)*landF(p,sp);
#else
  if(w<1.){float l=clamp(floor(log2(sp/FCELL)+.5),0.,6.);vec4 v=spl(tHf,((p-FOFF)/FCELL+.5)/exp2(l)-.5,l);o+=(1.-w)*hs(v);}
#endif
  return o;
}
vec2 lay(vec2 p) {
  float w=rim(p); vec2 o=vec2(0.); if(w>0.){vec4 v=textureLod(tH,(p/CELL+.5)/FINE,0.);o+=w*hs(v);}
#if RINGED
  if(w<1.)o+=(1.-w)*layF(p);
#else
  if(w<1.){vec4 v=textureLod(tHf,((p-FOFF)/FCELL+.5)/FAR,0.);o+=(1.-w)*hs(v);}
#endif
  return o;
}
vec4 norL(vec2 p,float l) {
  float w=rim(p); vec4 o=vec4(0.); if(w>0.)o+=w*textureLod(tN,(p/CELL+.5)/FINE,l);
#if RINGED
  if(w<1.)o+=(1.-w)*norF(p,l);
#else
  if(w<1.)o+=(1.-w)*textureLod(tNf,((p-FOFF)/FCELL+.5)/FAR,max(0.,l-log2(FCELL/CELL)));
#endif
  return vec4(o.xy*2.-1.,o.zw);
}
vec3 upN(vec2 n){return vec3(n.x,sqrt(max(.01,1.-dot(n,n))),n.y);}
// how much of the light the clouds let through
#if LITE==0
float open(vec3 p) {
  vec2 q=p.xz+sun.xz*((lk.z-p.y)/sun.y); return 1.-cl.w*textureLod(tCl,(q-cl.xy)/cl.z,0.).r;
}
#else
float open(vec3 p){return 1.;}
#endif
float shLand(vec3 p){return smoothstep(-2.5,4.5,p.y-lay(p.xz).y)*open(p);}
// how much of the way to a point lies in the sun
float way(vec3 rel){return (shLand(cam.xyz+rel*.25)+shLand(cam.xyz+rel*.55)+shLand(cam.xyz+rel*.85))/3.;}
`;
const CLOTH = `
float strip(float x,float h,float f){return sat(.5+(h-abs(x))/f)*min(1.,2.*h/f);}
// the cloth on the landing place, as in wgsl.js. SX.w SY.w: its middle
vec4 cloth(vec2 p,float foot) {
  vec2 q=p-vec2(SX.w,SY.w); float r=length(q); if(r>30.)return vec4(0.); float f=max(foot,.04); vec3 or=vec3(.86,.15,.012);
  vec4 o=vec4(or,max(strip(q.x,1.,f)*strip(q.y,7.,f),strip(q.y,1.,f)*strip(q.x,7.,f)));
  if(r>10.) {
    bool big=r>20.; float R=big?28.:12.6,N=big?34.:16.,u=atan(q.y,q.x)/6.2831853*N+N,l=6.2831853*R/N;
    o=vec4((int(floor(u))&1)==0?or:vec3(.78,.77,.74),strip(r-R,big?.75:.62,f)*strip((fract(u)-.5)*l,l*.36,f));
  }
  return o;
}
`;
export const NOISE = `
float h3(ivec3 p) {
  int h=(p.x*int(0x8da6b343u))^(p.y*int(0xd8163841u))^(p.z*int(0xcb1ab31fu)); h=(h^int(uint(h)>>13u))*0x5bd1e995;
  h=h^int(uint(h)>>15u); return float(uint(h)>>8u)/16777216.;
}
vec4 vnd(vec3 x) {
  ivec3 i=ivec3(floor(x)); vec3 f=fract(x),u=f*f*(3.-2.*f),du=6.*f*(1.-f);
  float a=h3(i),b=h3(i+ivec3(1,0,0)),c=h3(i+ivec3(0,1,0)),d=h3(i+ivec3(1,1,0)),e=h3(i+ivec3(0,0,1)),g=h3(i+ivec3(1,0,1)),
    h=h3(i+ivec3(0,1,1)),k=h3(i+ivec3(1,1,1));
  float k0=a,k1=b-a,k2=c-a,k3=e-a,k4=a-b-c+d,k5=a-c-e+h,k6=a-b-e+g,k7=-a+b+c-d+e-g-h+k;
  return vec4(k0+k1*u.x+k2*u.y+k3*u.z+k4*u.x*u.y+k5*u.y*u.z+k6*u.z*u.x+k7*u.x*u.y*u.z,du
    *vec3(k1+k4*u.y+k6*u.z+k7*u.y*u.z,k2+k5*u.z+k4*u.x+k7*u.z*u.x,k3+k6*u.x+k5*u.y+k7*u.x*u.y));
}
float bumpAmp(float ny){return ROUGH*(.18+1.9*(1.-smoothstep(.52,.82,ny)));}
vec4 bump4(vec3 p,float ny) {
  vec4 a=vnd(p/13.),b=vnd(vec3(p.x/5.3+7.,p.y/5.3,p.z/5.3));
  return bumpAmp(ny)*vec4((a.x*.62+b.x*.38-.5)*2.,(a.yzw*.62/13.+b.yzw*.38/5.3)*2.);
}
`;
// what grows where, as in the flat version
export const GROW = `
vec3 photo(vec2 p,float l) {
  float w=rim(p); vec3 o=vec3(0.); if(w>0.)o+=w*textureLod(tP,(p/1.5+1.)/4096.,l+PB).rgb;
#if RINGED
  if(w<1.)o+=(1.-w)*photoF(p,vec2(1.5*exp2(l),0.),vec2(0.,1.5*exp2(l)));
#else
  if(w<1.)o+=(1.-w)*textureLod(tPf,((p-FOFF)/FCELL+.5)/2048.,max(0.,l-3.7)).rgb;
#endif
  return o;
}
float grassy(vec3 p,float ny) {
  float inn=rim(p.xz); if(inn<=0.)return 0.; vec4 cv=textureLod(tC,(p.xz/CELL+.5)/FINE,0.);
#if KIND==3
  return max(cv.r*(1.-.75*cv.b),cv.b*.28)*inn*(1.-cv.g)*smoothstep(.50,.72,ny);
#else
  vec4 zz=textureLod(tZ,p.xz/310.,0.),z2=textureLod(tZ,p.xz/47.,0.),z3=textureLod(tZ,p.xz/2300.,0.);
#if KIND==1
  return .30*smoothstep(.52,.68,z2.b*.6+zz.r*.4)*smoothstep(.80,.93,ny);
#else
  float line=(KIND==2?980.:2230.)+(z3.r-.5)*380.+(zz.g-.5)*160.,ln=misc.y+(z3.r-.5)*520.+(zz.r-.5)*240.;
  return smoothstep(line+130.,line-170.,p.y)*smoothstep(.70,.86,ny+(z2.g-.5)*.2+(cv.g-.5)*.25)
    *(1.-smoothstep(ln-330.,ln-60.,p.y));
#endif
#endif
}
vec3 bladeC(vec3 p) {
#if KIND==3
  vec4 cv=textureLod(tC,(p.xz/CELL+.5)/FINE,0.); return mix(photo(p.xz,1.7),vec3(.070,.092,.030),cv.b*.85);
#elif KIND==1
  return vec3(.30,.245,.11);
#else
  vec3 c=gm.rgb; c=mix(c,c*vec3(1.35,1.02,.55),smoothstep(.35,.7,textureLod(tZ,p.xz/310.,0.).b));
  return mix(vec3(lum(c)),c,.95)*(KIND==2?vec3(.66,.76,.56):vec3(.92,.84,.60));
#endif
}
`;
const LANDMAIN = `
in float opn;
void main() {
  p=rel+cam.xyz; float d=length(rel); vec3 v=-rel/d; dx=dFdx(rel); dy=dFdy(rel); float w=rim(p.xz); vec4 b=vec4(0.);
  if(w>0.)b+=w*texture(tN,(p.xz/CELL+.5)/FINE); if(w<1.)b+=(1.-w)*texture(tNf,((p.xz-FOFF)/FCELL+.5)/FAR);
  vec3 n0=upN(b.xy*2.-1.); float ny=n0.y; vec3 n=normalize(n0-bn); float ao=b.z*(1.-.35*max(s.z,0.));
  vec4 cv=texture(tC,(p.xz/CELL+.5)/FINE),zz=texture(tZ,p.xz/310.),z2=texture(tZ,p.xz/47.);
#if LITE==1
  wob=5.5*sin(p.zx/vec2(23.,19.)+1.8*sin(p.xz/vec2(41.,37.))); // bends the rows of the pictures, so that they do not line up
#endif
  float det=1.-smoothstep(25.,90.,d),far=smoothstep(60.,420.,d); vec3 alb,pn=vec3(0.),rc=vec3(.2),rn=vec3(0.),c1,g1;
  float ro=.92,thin=0.,wrap_=0.;
  float mac=zz.r*.5+z2.g*.2+zz.b*.3; float steep=1.-smoothstep(.60,.80,ny+(z2.r-.5)*.22+(zz.g-.5)*.12); float rockR=1.;
  if(steep>0.) {
    wall(0.,n0,mix(KIND==1?17.:21.,KIND==1?96.:133.,smoothstep(250.,900.,d)>.5?1.:0.),c1,g1); rockR=lum(c1)/mean(0); rc=c1;
    rn=g1*mix(1.35,.8,far);
    if(d<900.){vec3 c2,g2;wall(0.,n0,KIND==1?96.:133.,c2,g2);float q=lum(c2)/mean(0);rc*=.45+.55*q;rockR*=.55+.45*q;rn+=g2;}
    if(det>0.){vec3 c3,g3;wall(4.,n0,3.1,c3,g3);float q=mix(1.,lum(c3)/mean(4),.55*det);rc*=q;rockR*=q;rn+=g3*.75*det;}
#if KIND==1
    {
      float y=p.y+(zz.r-.5)*16.; float a=texture(tZ,vec2(.13,y/170.)).r,e=texture(tZ,vec2(.71,y/41.)).g;
      vec3 bc=mix(vec3(.60,.235,.105),vec3(.80,.53,.33),smoothstep(.45,.72,a));
      bc=mix(bc,vec3(.33,.125,.075),smoothstep(.56,.78,e)*.75); rc=mix(rc,bc*(.35+1.7*lum(rc)),.72);
    }
#elif KIND!=3
    rc=mix(vec3(lum(rc)),rc,.55)*tint.rgb*(KIND==2?vec3(.40,.40,.41):vec3(.55,.56,.575)); rc*=.72+.56*mac;
    rc=mix(rc,rc*vec3(1.16,.95,.76),smoothstep(.55,.8,zz.b)*.45);
#endif
  }
  alb=rc; pn=rn; float inn=w,veg=0.;
#if KIND==3
  {
    // a real place: the photo says what colour it is
    vec3 ph=vec3(0.),wd=vec3(0.); if(w>0.){vec2 u=(p.xz/1.5+1.)/4096.;ph+=w*texture(tP,u).rgb;wd+=w*texture(tP,u,3.+PB).rgb;}
    if(w<1.){vec2 u=((p.xz-FOFF)/FCELL+.5)/2048.;ph+=(1.-w)*texture(tPf,u).rgb;wd+=(1.-w)*texture(tPf,u).rgb;}
    float wood=cv.b*inn*(1.-smoothstep(500.,1500.,d));
    vec3 fl=mix(vec3(.060,.066,.030),vec3(.115,.088,.050),smoothstep(.35,.65,z2.b*.6+zz.r*.4))*(.7+.6*z2.r);
    ph=mix(ph,fl,wood*.88); wd=mix(wd,fl,wood*.6);
    veg=max(cv.r*(1.-.6*wood),wood*.45)*inn+(1.-inn)*smoothstep(.02,.16,(wd.g-wd.b)/(lum(wd)+.02));
    {
      float q=smoothstep(.44,.62,zz.r*.6+z2.g*.4),l=lum(ph); vec3 g=ph*vec3(.86,1.,.94);
      g=mix(g,mix(vec3(l),g,.8)*vec3(1.22,1.04,.72),q); g=mix(g,ph*vec3(.66,.88,.62),smoothstep(.52,.68,zz.g*.6+z2.b*.4)*(1.-q));
      ph=mix(ph,g,veg*(1.-wood)*.8);
    }
    float sn=max(cv.g*inn,(1.-inn)*smoothstep(.42,.62,lum(ph))),cliff=1.-smoothstep(.46,.68,ny+(z2.r-.5)*.14),
      far2=smoothstep(350.,1800.,d);
    float rr=clamp(rockR*mix(1.,texture(tZ,vec2((p.x+p.z)/90.,p.y/27.)).r*1.5+.25,.5*cliff),.35,2.1);
    vec3 rk=mix(vec3(lum(wd)),wd,.55)*mix(vec3(1.),vec3(1.05,.99,.93),zz.b)*mix(rr,1.,far2*.6);
    vec3 fc=ph; vec2 fn=vec2(0.);
    if(d<430.&&cliff<1.) {
      vec3 a; float l=veg>.5?2.:1.; flat_(l,veg>.5?14.:17.,a,fn);
      fc*=mix(clamp(lum(a)/mean(int(l)),.45,1.8),1.,smoothstep(70.,330.,d)); fn*=1.-smoothstep(120.,420.,d)*.8;
      if(det>0.) {
        vec3 q; vec2 m; l=veg>.5?6.:3.; flat_(l,2.6,q,m); q/=mean(int(l));
        fc*=mix(vec3(1.),clamp(mix(vec3(lum(q)),q,.45),.25,2.3),.75*det); fn=mix(fn,m*1.15,.7*det);
      }
    }
    alb=mix(fc,rk*mix(1.,.80,far2),cliff); pn=mix(vec3(fn.x,0.,-fn.y)*.85,rn,max(cliff,.25*(1.-veg)*steep));
    thin=veg*(1.-cliff)*(1.-sn);
    if(sn>.01) {
      sn*=smoothstep(.40,.60,ny+(z2.r-.5)*.1);
      alb=mix(alb,max(min(lum(ph)*vec3(.95,1.,1.09),vec3(.95)),vec3(.80,.85,.93)*(.88+.2*z2.g)),sn*.9); pn*=1.-sn*.7;
      wrap_=sn*.28; ro=mix(ro,.5,sn);
      if(d<600.) {
        float q=1.-smoothstep(220.,600.,d);
        vec2 u=vec2(dot(p.xz,vec2(.8,.6)),dot(p.xz,vec2(-.6,.8))),w1=texture(tZ,u/vec2(9.,46.)).rg-.5,
          m=textureGrad(tDn,vec3(p.xz/7.,5.),dx.xz/7.,dy.xz/7.).rg*2.-1.;
        pn+=vec3(m.x*.8+w1.x*.9,0.,-m.y*.8+w1.y*.6)*sn*q;
        if(det>0.) {
          vec2 k=textureGrad(tDn,vec3(p.xz/1.7,5.),dx.xz/1.7,dy.xz/1.7).rg*2.-1.; pn+=vec3(k.x,0.,-k.y)*.8*sn*det;
          float g=lum(textureGrad(tD,vec3(p.xz/2.3,5.),dx.xz/2.3,dy.xz/2.3).rgb)/mean(5),h=texture(tZ,p.xz/5.3).r;
          alb*=mix(1.,clamp(g*g*(.72+.56*h)+.22*(k.x+k.y),.45,1.25),sn*det);
        }
      }
    }
  }
#else
  if(steep<1.) {
    vec4 z3=texture(tZ,p.xz/2300.); float soil=mix(.5,cv.g,inn); vec3 fc; vec2 fn;
#if KIND==1
    {
      vec3 a,e; vec2 m; flat_(1.,17.,a,fn); flat_(2.,23.,e,m);
      fc=mix(a*vec3(1.12,.72,.50),e*vec3(1.45,.95,.66),smoothstep(.40,.65,mac)); fn=mix(fn,m,.5);
      fc=mix(fc,vec3(.30,.245,.11)*(.6+.8*z2.r),smoothstep(.52,.68,z2.b*.6+zz.r*.4)*smoothstep(.80,.93,ny)*.55);
    }
#else
    {
      float line=(KIND==2?980.:2230.)+(z3.r-.5)*380.+(zz.g-.5)*160.;
      float gm_=smoothstep(line+130.,line-170.,p.y)*smoothstep(.62,.84,ny+(z2.g-.5)*.2+(soil-.5)*.25); vec3 a=vec3(0.),e=vec3(0.);
      vec2 ma=vec2(0.),mb=vec2(0.); if(gm_<.99){flat_(1.,17.,a,ma);a*=vec3(.86,.84,.84)*tint.rgb;}
      if(gm_>.01) {
        flat_(2.,14.,e,mb); e=mix(e,e*vec3(1.35,1.02,.55),smoothstep(.35,.7,zz.b));
        e=mix(vec3(lum(e)),e,.82)*(KIND==2?vec3(.66,.74,.58):vec3(.92,.80,.62)); float vf=smoothstep(900.,5000.,d);
        float fo=vf*smoothstep((KIND==2?560.:1750.)+(zz.r-.5)*400.,KIND==2?300.:1450.,p.y)*smoothstep(.62,.74,ny)*(1.-inn);
        e=mix(e,vec3(.030,.044,.022)*(.6+.8*z2.r),fo*.85);
      }
      fc=mix(a,e,gm_); fn=mix(ma,mb,gm_); thin=gm_*(1.-steep); veg=thin; fc*=.62+.55*(z2.r+z2.g);
    }
#endif
    if(det>0.) {
      vec3 q; vec2 m; float l=veg>.5?6.:3.; flat_(l,2.6,q,m); q/=mean(int(l));
      fc*=mix(vec3(1.),clamp(mix(vec3(lum(q)),q,.55),.25,2.4),.75*det); fn=mix(fn,m*1.15,.7*det);
    }
    alb=mix(fc,alb,steep); pn=mix(vec3(fn.x,0.,-fn.y)*.85,pn,steep);
  }
  if(snow()) {
    vec4 z3=texture(tZ,p.xz/2300.);
    float ln=misc.y+(z3.r-.5)*520.+(zz.r-.5)*240.,hold=ny+(z2.r-.5)*.17+(zz.b-.5)*.13+s.z*.16-dot(n0.xz,sun.xz)*.10+rn.y*.10,
      sn=smoothstep(ln-150.,ln+230.,p.y+(mix(.5,cv.g,inn)-.5)*300.)*smoothstep(.565,.665,hold);
    if(sn>0.) {
      vec2 u=vec2(dot(p.xz,vec2(.8,.6)),dot(p.xz,vec2(-.6,.8)));
      vec2 w1=texture(tZ,u/vec2(9.,46.)).rg-.5,m=textureGrad(tDn,vec3(p.xz/7.,5.),dx.xz/7.,dy.xz/7.).rg*2.-1.;
      alb=mix(alb,vec3(.86,.885,.93)*(.93+.10*z2.g),sn); pn=mix(pn,vec3(m.x*.6+w1.x*.55,0.,-m.y*.6+w1.y*.35),sn);
      n=normalize(mix(n,n0,sn*.65)); wrap_=sn*.30; ro=mix(ro,.55,sn); thin*=1.-sn;
    }
  }
#endif
  if(misc.x>-1000.){float e=KIND==2?1.9:1.25,q=smoothstep(misc.x+e,misc.x+e*.35,p.y+z2.r*e*.6);alb*=1.-.55*q;}
  {
    vec4 c=cloth(p.xz,max(length(dx),length(dy)));
    if(c.a>0.) {
      if(c.b>.5&&lum(alb)>.42&&alb.b>alb.r*.95)c.rgb=vec3(.03,.07,.22); alb=mix(alb,c.rgb*(.74+.42*texture(tZ,p.xz/2.7).r),c.a);
      pn*=1.-.8*c.a; n=normalize(mix(n,n0,.6*c.a)); thin*=1.-c.a; ao=mix(ao,1.,.5*c.a);
    }
  }
  n=normalize(n+pn*.8);
  {
    float up=b.w*2.-1.,bare=snow()?1.-.75*smoothstep(.5,.8,lum(alb)):1.;
    alb*=mix(vec3(1.),up>0.?vec3(1.42,1.35,1.22):KIND==1?vec3(.62,.53,.49):vec3(.50,.58,.54),abs(up)*bare);
    ao=pow(ao,1.35)*(1.+.35*bare*min(up,0.)); n=normalize(vec3(n.x*1.5,n.y,n.z*1.5));
  }
  float nl=dot(n,sun.xyz),sh=smoothstep(-2.5,4.5,s.x)*opn*smoothstep(-.10,.12,dot(n0,sun.xyz)+.06);
  if(sh>0.&&w>0.) {
    sh*=1.-w*texture(tTs,p.xz/SIZE).r*.94;
    if(me.w>0.) {
      vec3 q=rel-me.xyz; float t=-dot(q,sun.xyz); vec2 u=vec2(dot(q,SX.xyz),dot(q,SY.xyz))/me.w*.5+.5;
      if(t>0.&&t<160.&&all(greaterThan(u,vec2(0.)))&&all(lessThan(u,vec2(1.))))sh*=1.
        -textureLod(tMe,u,clamp(log2(t*.0093*.5*float(textureSize(tMe,0).x)/me.w),0.,6.)).r;
    }
  }
  vec3 Es=sunC(p.y),L=alb*(Es*sh*max((nl+wrap_)/(1.+wrap_),0.)/PI+ambient(n)*vec3(.80,.86,.96)*ao);
  L+=alb*Es*sh*thin*.24*pow(sat(dot(-v,sun.xyz)*.5+.5),3.)*vec3(1.2,1.05,.4);
  L+=alb*Es*tint.rgb*(KIND==1?.20:.030)*(1.-sh)*ao*sat((KIND==1?.8:.6)-dot(n,sun.xyz));
  if(sh>0.&&d<900.) {
    vec3 h=normalize(v+sun.xyz); float a=ro*ro,nh=sat(dot(n,h)),k=nh*nh*(a*a-1.)+1.;
    L+=Es*sh*a*a/(PI*k*k)*.25*(.035+.965*pow(1.-sat(dot(h,v)),5.))*sat(nl);
  }

  vec4 A=air(rel,s.y); o=vec4(tone(L*A.a+A.rgb),1.);
}`;
// ---------- the land. q: corner inside the square (10 more: the hem round it, tucked under the next square, so that no gap opens
// where fine meets coarse), i: where it lies, how large it is, its step of detail
export const LAND = {
  vs:
    GROUND +
    NOISE +
    `
layout(location=0) in vec2 q_; layout(location=1) in vec4 i; uniform float QN,R0; out vec3 rel,bn; out vec3 s; out float opn;
void main() {
  float hem=step(5.,q_.x); vec2 q=q_-10.*hem; float sp=i.z/QN; vec2 g=i.xy+q*i.z; float r=R0*exp2(i.w); vec2 h0=land(g,sp);
  float d=length(vec3(g.x,h0.x,g.y)-cam.xyz),m=smoothstep(0.,1.,(d/r-.68)/.27); vec2 c=floor(q*QN+.5),odd=fract(c*.5)*2.;
  vec3 p=vec3(g.x,h0.x,g.y);
  if(m>0.){vec2 gm=g-odd*sp*m;vec2 a=land(gm,sp),b=land(gm,sp*2.);h0=mix(a,b,m);p=vec3(gm.x,h0.x,gm.y);} bn=vec3(0.);
  float hol=0.,k=1.-smoothstep(260.,520.,length(p-cam.xyz));
  if(k>0.) {
    vec3 n=upN(norL(p.xz,0.).xy); vec4 b=bump4(p,n.y); p+=n*b.x*k; bn=(b.yzw-dot(b.yzw,n)*n)*k;
    hol=clamp(-b.x/max(bumpAmp(n.y),.1),-1.,1.)*k;
  }
  rel=p-cam.xyz; s=vec3(p.y-h0.y,way(rel),hol); opn=open(p); vec3 at=rel;
  if(hem>0.)at-=upN(norL(p.xz,clamp(floor(log2(sp/CELL)+.5),0.,NLEV)).xy)*sp*1.8; gl_Position=vp*vec4(at,1.);
}`,
  rich: GROUND + CLOTH + NOISE + GROW + RICHLAND,
  rift: GROUND + CLOTH + RIFT + LANDMAIN,
  fs:
    GROUND +
    CLOTH +
    `
in vec3 rel,bn; in vec3 s; out vec4 o;
vec3 dx,dy,p; vec2 wob;
void wall(float l,vec3 n,float s,out vec3 c,out vec3 g) {
  float w=smoothstep(.36,.64,abs(n.x)/(abs(n.x)+abs(n.z)+1e-5)); c=vec3(0.); g=c;
  if(w>.01) {
    vec3 u=vec3(vec2(p.z+wob.x*.6,-p.y)/s,l); vec2 a=vec2(dx.z,-dx.y)/s,b=vec2(dy.z,-dy.y)/s; c+=w*textureGrad(tD,u,a,b).rgb;
    vec2 m=textureGrad(tDn,u,a,b).rg*2.-1.; g+=w*vec3(0.,m.y,m.x);
  }
  if(w<.99) {
    vec3 u=vec3(vec2(p.x+wob.x*.6,-p.y)/s+.37,l); vec2 a=vec2(dx.x,-dx.y)/s,b=vec2(dy.x,-dy.y)/s;
    c+=(1.-w)*textureGrad(tD,u,a,b).rgb; vec2 m=textureGrad(tDn,u,a,b).rg*2.-1.; g+=(1.-w)*vec3(m,0.);
  }
}
void flat_(float l,float s,out vec3 c,out vec2 n) {
  vec3 u=vec3((p.xz+wob)/s,l); c=textureGrad(tD,u,dx.xz/s,dy.xz/s).rgb; n=textureGrad(tDn,u,dx.xz/s,dy.xz/s).rg*2.-1.;
}
` +
    LANDMAIN,
};
export const BANK = { vs: CLOUDBANK.vs, fs: GROUND + CLOUDBANK.fs };
export const SKY = {
  vs: `
uniform mat4 iv; out vec3 dir;
void main() {
  vec2 q=vec2(float(gl_VertexID&1)*4.-1.,float(gl_VertexID>>1)*4.-1.); gl_Position=vec4(q,1.,1.);
  vec4 a=iv*vec4(q,1.,1.),b=iv*vec4(q,-1.,1.); dir=a.xyz/a.w-b.xyz/b.w;
}`,
  fs: `
in vec3 dir; out vec4 o;
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main() {
  vec3 d=normalize(dir); vec3 c=textureLod(tSky,d,0.).rgb; float k=dot(d,sun.xyz); float e=acos(clamp(k,-1.,1.))/.00465;
  if(e<60.)c+=sunC(cam.y)*(42.*smoothstep(1.6,.8,e)+2.2*exp(-e*.16)); vec4 A=air(d*26000.,.8); float f=smoothstep(.10,-.02,d.y);
  c=mix(c,A.rgb+c*A.a,f*.55); o=vec4(tone(c)+(ign(gl_FragCoord.xy)-.5)/255.,1.);
}`,
};
// a sea of clouds, seen from above: a flat sheet at their tops, and every ray looks for itself how deep it falls between them
export const DECK = {
  vs: `
uniform float DK; out vec3 rel;
void main() {
  int t=gl_VertexID/6,ring=t/48,a=t%48,e=gl_VertexID%6; ivec2 k=e==0||e==3?ivec2(0):e==1?ivec2(1,0):e==5?ivec2(0,1):ivec2(1);
  float r=ring+k.x==0?0.:12.*pow(1.42,float(ring+k.x)),q=float(a+k.y)*6.2831853/48.; vec2 g=cam.xz+vec2(cos(q),sin(q))*r;
  rel=vec3(g.x,DK+330.,g.y)-cam.xyz; gl_Position=vp*vec4(rel,1.);
}`,
  fs:
    GROUND +
    `
in vec3 rel; out vec4 o;
float puffy(vec2 p,float l) {
  vec2 q=p+vec2(cam.w*3.,cam.w);
  float a=textureLod(tZ,q/14000.,max(l-6.5,0.)).r,b=textureLod(tZ,q/5200.+.31,max(l-5.,0.)).g,
    c=textureLod(tZ,q/1900.+.62,max(l-3.6,0.)).b,d=textureLod(tZ,q/640.+.17,max(l-2.,0.)).r;
  return smoothstep(.22,.78,a*.36+b*.34+(1.-abs(c*2.-1.))*.17+(1.-abs(d*2.-1.))*.13);
}
void main() {
  float foot=log2(max(length(dFdx(rel.xz)),length(dFdy(rel.xz)))+1.); vec3 v=normalize(rel); const int N=LITE==1?5:9;
  vec3 st=v/max(-v.y,.03)*330./float(N),p=rel+cam.xyz; float h=1.,y=1.,w=0.;
  for(int k=0;k<N;k++){h=puffy(p.xz,foot);if(h>=y){p-=st*((h-y)/max(h-y+w,1e-4));break;}w=y-h;p+=st;y-=1./float(N);}
  float e=30.*exp2(max(foot-3.,0.)),a=puffy(p.xz,foot);
  vec3 n=normalize(vec3((a-puffy(p.xz+vec2(e,0.),foot))*330.,e,(a-puffy(p.xz+vec2(0.,e),foot))*330.));
  float al=sat((p.y-lay(p.xz).x+(a-.4)*330.)/210.); if(al<.02)discard;
  vec3 Es=sunC(p.y),L=vec3(.86)*(Es*(sat(dot(n,sun.xyz)*.85+.15)*.8+.10+.12*pow(sat(dot(v,sun.xyz)),4.))/PI+ambient(n)
    *(.45+.55*a));
  vec4 A=air(rel,1.); o=vec4(tone(L*A.a+A.rgb),al);
}`,
};
// ---------- trees. light is worked out at the corners, the pictures of the branches give the shape
const LEAF = `
vec3 green(float k,float slot) {
  float sp=slot>.5?shw.y:shw.x; if(sp>2.5)return mix(vec3(.036,.058,.026),vec3(.066,.082,.030),k); float u=fract(k*3.17);
  if(sp>1.5)return mix(mix(vec3(.026,.050,.016),vec3(.058,.080,.024),k),
    mix(vec3(.034,.060,.030),vec3(.078,.090,.026),step(.93,u)),smoothstep(.55,.95,u)*.7);
  if(sp>.5)return mix(vec3(.105,.115,.050),vec3(.16,.135,.062),k); float gold=step(1.-shw.z,fract(k*7.31));
  return mix(mix(vec3(.020,.036,.018),vec3(.040,.056,.024),u),vec3(.40,.205,.035)*(.7+.5*k),gold);
}
// no tree is like the next: slimmer or broader, taller or stockier, a little out of the upright. a few of the firs are dead
vec3 build(float k){return vec3(mix(.76,1.24,fract(k*5.31)),mix(.86,1.15,fract(k*9.73)),(fract(k*23.1)-.5)*.10);}
// how much sun gets down to a tree between its neighbours. up: how high on it, 0..1
float amid(vec2 p,float up) {
  float w=rim(p),D=w*textureLod(tTs,p/SIZE,log2(14.*float(textureSize(tTs,0).x)/SIZE)).r;
#if RINGED
  if(w<1.)D+=(1.-w)*.85*outer(p).x;
#endif
  return pow(clamp(1.3-1.3*D,.02,1.),(1.-up)*(1.-up)*1.6);
}
bool isfir(float slot){return (slot>.5?shw.y:shw.x)<.5;} bool dead(float k,float slot){return isfir(slot)&&fract(k*17.31)>.990;}
vec3 odd(vec3 p,float k,bool fir) {
  float a=atan(p.z,p.x),y=p.y,m=fir?.55:1.,r=1.+m*(.22*sin(y*7.+k*61.)+.17*sin(a*2.+k*137.+y*4.)+.13*sin(a*3.-k*83.+y*12.));
  return vec3(p.x*r+m*.030*y*sin(y*4.+k*20.),y*(1.+m*.05*sin(a+k*47.)),p.z*r+m*.030*y*cos(y*3.4+k*33.));
}
`;
export const TREE = {
  vs:
    GROUND +
    LEAF +
    `
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec2 uv; layout(location=3) in vec4 a;
layout(location=4) in vec4 b; out vec3 t; out vec3 col; out vec4 A; out float fade;
void main() {
  float c=cos(b.x),s=sin(b.x); vec3 g_=build(b.z),q=(LITE==0?odd(p,b.z,isfir(b.y)):p)*TALL*a.w*g_.xyx; q.x+=q.y*g_.z;
  q.x+=sin(cam.w*1.7+a.x*.3+p.y*3.)*.012*p.y*p.y*TALL*a.w; vec3 rel=vec3(q.x*c-q.z*s,q.y,q.x*s+q.z*c)+(a.xyz-cam.xyz);
  gl_Position=vp*vec4(rel,1.); vec3 N=normalize(vec3(n.x*c-n.z*s,n.y,n.x*s+n.z*c)),v=normalize(-rel); float fine=step(1.5,uv.x);
  t=vec3(uv-vec2(2.*fine,0.),b.y*2.+fine);
  float ao=clamp(.20+length(p.xz)*3.6+p.y*.28,0.,1.),sh=shLand(rel+cam.xyz+vec3(0.,1.,0.))*amid(a.xz,p.y); vec3 Es=sunC(rel.y+cam.y);
  if(isfir(b.y)&&uv.x>=0.){float rr=sat(length(p.xz)/(.235*pow(max(1.-p.y,0.),.8)+.025));ao=.16+.90*rr*sqrt(rr);}
  ao*=uv.x<0.?1.:min(1.,length(n)); vec3 alb=uv.x<0.?vec3(.13,.10,.08):dead(b.z,b.y)?vec3(.050,.053,.055):green(b.z,b.y);
  col=alb*(Es*sh*(max(dot(N,sun.xyz)*.75+.25,0.)/PI*mix(.40,1.,ao)+vec3(1.25,1.10,.45)*.20*pow(sat(dot(-v,sun.xyz)),3.)*ao)
    +ambient(N)*ao*.85);
  fade=b.w==0.?1.:b.w>0.?b.w:1.+b.w; A=air(rel,sh);
}`,
  fs: `
in vec3 t; in vec3 col; in vec4 A; in float fade; out vec4 o;
void main() {
  float a=1.; vec3 c=col;
  if(t.x>=-.5) {
    vec4 q=texture(tW,t); a=clamp((q.a-.42)/max(fwidth(q.a),.02)+.5,0.,1.)*fade; if(a<.08)discard; c*=.35+1.5*q.g/max(q.a,.2);
  }
  else a=fade; o=vec4(tone(c*A.a+A.rgb),a);
}`,
};
// what a tree picture looks like in the light. more: what the far trees do to the shade and the direction
const boardLight = (more = '') => `
in vec3 t; in vec3 E,amC,alb; in vec4 A; in float fade; flat in float kk; in vec3 X,Y,Z; out vec4 o;
void main() {
#if LITE==0
  float mir=fract(kk*41.3)>.5?-1.:1.,yy=1.-t.y,sd=sign(t.x-.5),mm=.7,wv=1.+mm
    *(.20*sin(yy*7.+kk*61.)+.15*sin(sd*1.6+kk*137.+yy*4.)+.12*sin(sd*2.3-kk*83.+yy*12.));
  vec4 q=textureGrad(tB,vec3(clamp(vec2(.5+(t.x-.5-mm*.05*yy*sin(yy*4.+kk*20.))/wv*mir,t.y),.004,.996),t.z),dFdx(t.xy),
    dFdy(t.xy));
#else
  vec4 q=texture(tB,t);
#endif
  float a=clamp((q.a-.36)/max(fwidth(q.a),.02)+.5,0.,1.)*fade; if(a<.08)discard; vec3 k=q.rgb/max(q.a,.05);
  vec3 m=vec3(k.rg*2.-1.,0.); m.z=sqrt(max(.05,1.-dot(m.xy,m.xy))); vec3 n=normalize(X*m.x+Y*m.y+Z*m.z);
  float ao=clamp(.25+k.b*.9,0.,1.);${more}
  vec3 L=alb*(.55+.9*k.b)*(E*(max(dot(n,sun.xyz)*.75+.25,0.)/PI*mix(.45,1.,ao)+vec3(1.25,1.10,.45)*.20
    *pow(sat(dot(-Z,sun.xyz)),3.)*ao)+amC*ao*.9);
  o=vec4(tone(L*A.a+A.rgb),a);
}`;
export const BOARD = {
  vs:
    GROUND +
    LEAF +
    `
layout(location=3) in vec4 a; layout(location=4) in vec4 b; out vec3 t; out vec3 E,amC,alb; out vec4 A; out float fade;
flat out float kk; out vec3 X,Y,Z;
void main() {
  int e=gl_VertexID%6; vec2 q=e==0||e==3?vec2(-1.):e==1?vec2(1.,-1.):e==5?vec2(-1.,1.):vec2(1.); vec3 g_=build(b.z);
  vec3 c=a.xyz-cam.xyz+vec3(0.,.5*TALL*a.w*g_.y,0.); float d=length(c);
  fade=(b.w==0.?1.:1.+b.w)*(1.-smoothstep(misc.w*.8,misc.w,d)); if(fade<=0.){gl_Position=vec4(0.,0.,-2.,1.);return;} Z=-c/d;
  X=normalize(cross(vec3(0.,1.,0.),Z)); float l=clamp(floor(asin(clamp(Z.y,0.,1.))/.40+.5),0.,3.),el=l*.40; Y=cross(Z,X);
  vec3 rel=c+(X*q.x*.30*g_.x+Y*q.y*.60*mix(g_.y,g_.x,el*.45))*TALL*a.w; gl_Position=vp*vec4(rel,1.);
  t=vec3(q*vec2(.5,-.5)+.5,l+4.*b.y); kk=b.z; float mir=fract(b.z*41.3)>.5?-1.:1.;
#if LITE==1
  t.x=.5+(t.x-.5)*mir; X*=mir;
#endif

  float sh=shLand(c+cam.xyz); E=sunC(c.y+cam.y)*sh*amid(a.xz,q.y*.5+.5); amC=amb[2].rgb*.55+ambient(Z)*.35;
  alb=dead(b.z,b.y)?vec3(.050,.053,.055):green(b.z,b.y); A=air(rel,LITE==1?sh:way(rel));
}`,
  fs: boardLight(),
};
// the trees of the ring, taken out of a table by their number, so that one call draws them all. what colour they have the photo
// knows better
// far off one sees the sunlit tops of the wood rather than the side of a single tree: up_
export const RINGTREE = {
  vs:
    GROUND +
    LEAF +
    `
out float up_; out vec3 t; out vec3 E,amC,alb; out vec4 A; out float fade; flat out float kk; out vec3 X,Y,Z;
void main() {
  int i=gl_VertexID/6,e=gl_VertexID%6; ivec2 g=ivec2(i%2048*2,i/2048);
  vec4 a=texelFetch(tRt,g,0),b=texelFetch(tRt,g+ivec2(1,0),0);
  vec2 q=e==0||e==3?vec2(-1.):e==1?vec2(1.,-1.):e==5?vec2(-1.,1.):vec2(1.);
  float far=distance(a.xz,cam.xz),S=TALL*a.w*(1.+.22*smoothstep(2500.,8000.,far)); up_=smoothstep(600.,5000.,far);
  vec3 c=a.xyz-cam.xyz+vec3(0.,.5*S,0.); fade=1.; kk=b.z; Z=-normalize(c); X=normalize(cross(vec3(0.,1.,0.),Z));
  float l=clamp(floor(asin(clamp(Z.y,0.,1.))/.40+.5),0.,3.); Y=cross(Z,X); vec3 rel=c+(X*q.x*.30+Y*q.y*.60)*S;
  gl_Position=vp*vec4(rel,1.); t=vec3(q*vec2(.5,-.5)+.5,l+4.*b.y);
  float sh=shLand(c+cam.xyz); E=sunC(c.y+cam.y)*sh; amC=amb[2].rgb*.55+ambient(Z)*.35;
  alb=mix(green(b.z,b.y),photoF(a.xz,vec2(9.,0.),vec2(0.,9.))*mix(.65,1.35,b.z),mix(.62,.85,up_)
    *mix(.35,1.,smoothstep(0.,1800.,max(max(-a.x,-a.z),max(a.x,a.z)-SIZE))));
  A=air(rel,way(rel));
}`,
  fs: 'in float up_;' + boardLight(' ao=mix(ao,.95,up_*.8); n=normalize(mix(n,vec3(0.,1.,0.),up_*.8));'),
};
// a tree has its picture taken from four heights
export const SHOT = {
  vs: `
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec2 uv; uniform mat4 m,k; uniform float slot;
out vec3 t; out vec3 N; out vec3 q;
void main(){gl_Position=m*vec4(p,1.);N=(k*vec4(n,0.)).xyz;q=p;float fine=step(1.5,uv.x);t=vec3(uv-vec2(2.*fine,0.),slot*2.+fine);}`,
  fs: `
in vec3 t,N,q; out vec4 o;
void main() {
  float g=.35; if(t.x>=-.5){vec4 c=texture(tW,t);if(c.a<.42)discard;g=c.g/max(c.a,.2);} vec3 n=normalize(N);
  o=vec4(n.xy*.5+.5,clamp(.15+g*.6+length(q.xz)*1.6+q.y*.12,0.,1.),1.);
}`,
};
// the shade every tree throws on the ground, painted once for the whole place. a tree is a spindle that stands in the way of the
// light
export const SHADE = {
  vs: `
layout(location=3) in vec4 a; layout(location=4) in vec4 b; uniform vec2 size[2]; out vec3 g; out vec4 T; flat out vec3 k;
void main() {
  int e=gl_VertexID%6; vec2 q=e==0||e==3?vec2(-1.,0.):e==1?vec2(1.,0.):e==5?vec2(-1.,1.):vec2(1.); vec2 h=normalize(sun.xz);
  float te=sun.y/length(sun.xz); vec2 S=b.y>.5?size[1]:size[0]; float H=TALL*a.w*S.x,R=TALL*a.w*S.y,far=min(H/te*2.6,150.);
  vec2 c=a.xz+vec2(-h.y,h.x)*q.x*(R+1.5)-h*(q.y*(far+R)-R); gl_Position=vec4(c/SIZE*2.-1.,0.,1.); g=vec3(c,0.); T=vec4(a.xyz,te);
  k=vec3(H,R,S.x<.99||S.y>.17?1.:0.);
}`,
  fs:
    GROUND +
    `
in vec3 g; in vec4 T; flat in vec3 k; out vec4 o;
void main() {
  vec4 v=textureLod(tH,(g.xy/CELL+.5)/FINE,0.); vec2 h=normalize(sun.xz),e=g.xy-T.xz;
  float t=-dot(e,h),s=abs(dot(e,vec2(-h.y,h.x))),y=(hs(v).x+t*T.w-T.y)/k.x; if(y<-.02||y>1.02)discard;
  float w=k.z>.5?k.y*sqrt(max(0.,1.-pow((y-.55)/.5,2.))):k.y*(1.-y)*1.05; float r=max(w,.12);
  o=vec4(smoothstep(r+.8,r-.8,s)*sat(r/.9)*.92);
}`,
};
// and that of the houses: what of the light has to pass through their walls and roof
export const SHADEBOX = {
  vs: `
layout(location=3) in vec4 a; layout(location=4) in vec4 b; out vec2 g; flat out vec4 T; flat out vec4 k; flat out vec3 S;
vec3 at(vec3 v){float c=cos(b.z),s=sin(b.z);return vec3(v.x*c+v.z*s,v.y,v.z*c-v.x*s)/vec3(b.x,a.w,b.y);}
void main() {
  int e=gl_VertexID%6; vec2 q=e==0||e==3?vec2(-1.,0.):e==1?vec2(1.,0.):e==5?vec2(-1.,1.):vec2(1.),h=normalize(sun.xz);
  float R=.62*length(b.xy),far=min(a.w*length(sun.xz)/sun.y*1.7,150.); g=a.xz+vec2(-h.y,h.x)*q.x*R-h*(q.y*(far+R*2.)-R);
  gl_Position=vec4(g/SIZE*2.-1.,0.,1.); T=a; k=b; S=at(sun.xyz);
}`,
  fs:
    GROUND +
    `
in vec2 g; flat in vec4 T; flat in vec4 k; flat in vec3 S; out vec4 o;
void main() {
  vec4 v=textureLod(tH,(g/CELL+.5)/FINE,0.); vec3 r=vec3(g.x-T.x,hs(v).x-T.y,g.y-T.z); float c=cos(k.z),s=sin(k.z);
  vec3 q=vec3(r.x*c+r.z*s,r.y,r.z*c-r.x*s)/vec3(k.x,T.w,k.y); float t0=0.,t1=1e4;
  for(int i=0;i<6;i++) {
    vec4 P=i==0?vec4(1.,0.,0.,.55):i==1?vec4(-1.,0.,0.,.55):i==2?vec4(0.,0.,1.,.57):i==3?vec4(0.,0.,-1.,.57):vec4(0.,1.,i==4?.76:-.76,1.);
    float d=dot(P.xyz,S),n=P.w-dot(P.xyz,q); if(d>0.)t1=min(t1,n/d); else if(d<0.)t0=max(t0,n/d); else if(n<0.)discard;
  }
  o=vec4(smoothstep(0.,1.4,t1-t0));
}`,
};
// ---------- grass: tufts on two crossed cards, set out round the head
export const GRASS = {
  vs:
    GROUND +
    CLOTH +
    UNDER_GL +
    NOISE +
    GROW +
    SWARD +
    `
layout(location=0) in vec3 p; layout(location=1) in vec2 uv; uniform vec2 G; out vec2 t; out vec3 col; out vec4 A; out float w_;
void main() {
  gl_Position=vec4(0.,0.,-2.,1.); w_=0.; int N=int(G.x);
  ivec2 cell=ivec2(floor(cam.xz/G.y))+ivec2(gl_InstanceID%N-N/2,gl_InstanceID/N-N/2);
  vec4 h=vec4(h3(ivec3(cell,5)),h3(ivec3(cell,6)),h3(ivec3(cell,7)),h3(ivec3(cell,8))); vec2 g=(vec2(cell)+h.xy)*G.y;
  float R=G.x*G.y*.5,dh=distance(g,cam.xz); if(dh>R||cloth(g,.3).a>.2||under(g))return; vec3 n=upN(norL(g,0.).xy);
  if(n.y<.5)return; vec2 hs=land(g,.3); vec3 q=vec3(g.x,hs.x,g.y); if(q.y<misc.x+.4)return; float w=grassy(q,n.y);
  ivec2 bg=ivec2(floor(vec2(cell)/5.)); vec2 hb=vec2(h3(ivec3(bg,6)),h3(ivec3(bg,9))); if(h.z>w*1.15*(.55+.75*hb.x))return;
  vec3 bc=bladeC(q),tc=bc*vec3(.90,1.02,.90); float sz=.7+.6*hb.x;
#if LITE==0&&KIND==3
  Sward S=sward(q,n,n.z,bc,(textureLod(tZ,g/5.3,1.).rg-.5)*7.); if(S.bare>h.x+.25)return; tc=tinted(bc,S);
  tc=mix(tc,lum(bc)*vec3(1.6,1.35,.9),S.hay*.45); sz*=mix(mix(mix(.65,.95,S.dry),1.30,S.lush),1.6,S.hay)*mix(1.,.65,S.heath);
#endif
  q+=n*bump4(q,n.y).x; float s=sz*(.34+.42*h.x*h.w)*(.6+.5*w)*(1.-smoothstep(R*.65,R,dh)),c=cos(h.w*40.),e=sin(h.w*40.);
  vec3 r=vec3(p.x*c-p.z*e,p.y,p.x*e+p.z*c)*s; r.x+=sin(cam.w*2.3+q.x*.35+q.z*.22)*.07*p.y*s; vec3 rel=q+r-cam.xyz;
  gl_Position=vp*vec4(rel,1.); t=uv; w_=1.; float sh=smoothstep(-2.5,4.5,q.y+.8-hs.y)*open(q)*(1.-textureLod(tTs,g/SIZE,0.).r*.94);
  vec3 v=normalize(-rel);
  col=tc*mix(vec3(.66,.78,.62),vec3(1.30,1.22,.92),h.y)*(.82+.36*hb.y)
    *(sunC(q.y)*sh*(max(dot(n,sun.xyz)*.7+.3,0.)/PI+vec3(1.15,1.05,.42)*.17*pow(sat(dot(-v,sun.xyz)*.5+.5),3.)*p.y)+ambient(n)
    *.95)*mix(.45,1.1,p.y);
  A=air(rel,sh);
}`,
  fs: `
in vec2 t; in vec3 col; in vec4 A; in float w_; out vec4 o;
void main() {
  vec4 q=texture(tW,vec3(t,4.)); float a=clamp((q.a-.4)/max(fwidth(q.a),.02)+.5,0.,1.); if(a<.08)discard;
  o=vec4(tone(col*(.45+1.2*q.g/max(q.a,.2))*A.a+A.rgb),a);
}`,
};
// ---------- stones and the rock arches
export const ROCK = {
  vs:
    GROUND +
    `
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=3) in vec4 a; layout(location=4) in vec4 b;
out vec3 rel,N; out vec4 A; out vec3 k;
void main() {
  float c=cos(b.x),s=sin(b.x); vec3 q=p*a.w*(b.y<5.5?.80+.26*fract(b.z*vec3(7.3,13.1,23.9)):vec3(1.));
  rel=vec3(q.x*c-q.z*s,q.y,q.x*s+q.z*c)+(a.xyz-cam.xyz); N=vec3(n.x*c-n.z*s,n.y,n.x*s+n.z*c);
  float sh=shLand(rel+cam.xyz+vec3(0.,b.y>5.5?14.:.6,0.)); if(b.y<5.5)sh*=1.-textureLod(tTs,(rel.xz+cam.xz)/SIZE,1.).r*.9;
  A=air(rel,sh); k=vec3(b.z,b.y>5.5?1.:0.,sh); gl_Position=vp*vec4(rel,1.);
}`,
  fs:
    GROUND +
    `
in vec3 rel,N; in vec4 A; in vec3 k; out vec4 o;
void main() {
  vec3 p=rel+cam.xyz,n=normalize(N),w=abs(n); float s=k.y>.5?17.:7.; bool X=w.x>w.y&&w.x>w.z,Y=!X&&w.y>w.z;
  vec2 u=X?vec2(p.z,-p.y):Y?p.xz:vec2(p.x,-p.y); vec2 a=dFdx(rel.xy+rel.zz),b=dFdy(rel.xy+rel.zz);
  float f=max(length(dFdx(rel)),length(dFdy(rel))); vec2 gx=vec2(f/s,0.),gy=vec2(0.,f/s);
  vec3 alb=textureGrad(tD,vec3(u/s,0.),gx,gy).rgb; vec2 m=textureGrad(tDn,vec3(u/s,0.),gx,gy).rg*2.-1.;
  alb*=mix(1.,lum(textureGrad(tD,vec3(u/2.6,4.),gx*s/2.6,gy*s/2.6).rgb)/mean(4),.5);
  vec3 pn=X?vec3(0.,m.y,m.x):Y?vec3(m.x,0.,-m.y):vec3(m,0.);
#if KIND==1
  {
    vec4 zz=texture(tZ,p.xz/310.); float y=p.y+(zz.r-.5)*16.;
    vec3 bc=mix(vec3(.60,.235,.105),vec3(.80,.53,.33),smoothstep(.45,.72,textureLod(tZ,vec2(.13,y/170.),0.).r));
    bc=mix(bc,vec3(.33,.125,.075),smoothstep(.56,.78,textureLod(tZ,vec2(.71,y/41.),0.).g)*.75);
    alb=mix(alb,bc*(.35+1.7*lum(alb)),.72);
  }
#else
  alb=mix(vec3(lum(alb)),alb,.55)*tint.rgb*(KIND==2?vec3(.42,.42,.43):vec3(.62,.59,.56))*(.75+.5*k.x);
#endif
#if KIND==3
  {vec3 ph=textureLod(tP,(p.xz/1.5+1.)/4096.,2.6+PB).rgb;alb=mix(vec3(lum(ph)),ph,.5)*clamp(lum(alb)/.12,.45,1.7);}
#endif
  if(snow()){float sn=smoothstep(misc.y-100.,misc.y+200.,p.y)*smoothstep(.55,.75,n.y+pn.y*.2);alb=mix(alb,vec3(.86,.885,.93),sn);}
  vec3 e=normalize(n+pn*.9); vec3 L=alb*(sunC(p.y)*k.z*max(dot(e,sun.xyz),0.)/PI+ambient(e)*mix(.45,1.,sat(n.y*.5+.6)));
  o=vec4(tone(L*A.a+A.rgb),1.);
}`,
};
// ---------- houses
export const HOUSE = {
  vs:
    GROUND +
    `
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in float k; layout(location=3) in vec4 a;
layout(location=4) in vec4 b; out vec3 rel,N,q,M; flat out vec4 K; out vec4 A; out float sh;
void main() {
  float c=cos(b.z),s=sin(b.z); q=p*vec3(b.x,a.w,b.y); rel=vec3(q.x*c-q.z*s,q.y,q.x*s+q.z*c)+a.xyz-cam.xyz;
  M=normalize(n/vec3(b.x,a.w,b.y)); N=vec3(M.x*c-M.z*s,M.y,M.x*s+M.z*c); K=vec4(k,b.w,a.w,0.);
  sh=shLand(rel+cam.xyz+vec3(0.,1.5,0.)); A=air(rel,LITE==1?sh:way(rel)); gl_Position=vp*vec4(rel,1.); vec3 far=a.xyz-cam.xyz;
  if(dot(far,far)>(k>2.5?1e8:RINGED==1?6.4e7:1.6e7))gl_Position=vec4(0.,0.,-2.,1.);
}`,
  fs: `
in vec3 rel,N,q,M; flat in vec4 K; in vec4 A; in float sh; out vec4 o;
void main() {
  float d=length(rel); vec3 v=-rel/d,n=normalize(N); float r=K.y,side=abs(M.x)>.5?q.z:q.x,win=0.; vec3 alb; float sl=length(q.yz);
  if(K.x<.5) {
    float low=step(q.y,2.5+fract(r*9.)),mo=step(.72,fract(r*5.7)); vec3 wd=texture(tD,vec3(vec2(side,-q.y)/2.6+r*7.,8.)).rgb;
    alb=mix(wd*mix(vec3(.55,.42,.32),vec3(1.15,.95,.75),fract(r*3.3)),mix(vec3(.74,.72,.67),vec3(.62,.55,.44),fract(r*13.)),
      max(low,mo));
    vec2 f=fract(vec2(side/2.3+.5,(q.y-.2)/2.65))-vec2(.5,.52);
    if(q.y>.3&&q.y<K.z*.86) {
      win=step(abs(f.x),.20)*step(abs(f.y),.24);
      float fr=step(abs(f.x),.235)*step(abs(f.y),.275),shu=step(abs(abs(f.x)-.325),.085)*step(abs(f.y),.26)
        *step(.35,fract(r*21.));
      float w=smoothstep(260.,140.,d); alb=mix(alb,mix(vec3(.05,.13,.07),vec3(.22,.05,.03),step(.5,fract(r*31.))),shu*.9*w);
      alb=mix(alb,vec3(.72,.70,.66),fr*w);
      alb=mix(alb,vec3(.018,.022,.028),win*w*(1.-.85*max(step(abs(f.x),.012),step(abs(f.y-.06),.012)))); win*=w;
    }
  }
  else if(K.x<1.5)alb=texture(tD,vec3(vec2(q.x,sl)/3.2+r*3.,9.)).rgb
    *mix(vec3(.42,.34,.29),vec3(.60,.30,.21),step(.55,fract(r*17.)));
  else if(K.x<2.5)alb=vec3(.10,.075,.055);
  else if(K.x<3.5)alb=vec3(.76,.77,.78)*(1.-.16*step(.95,fract(q.y/2.1))*smoothstep(900.,300.,d));
  else if(K.x<4.5)alb=vec3(.045,.047,.05); else if(K.x<5.5)alb=vec3(.50,.035,.02); else{alb=vec3(.012,.015,.02);win=1.;}
  vec3 L=alb*(sunC(rel.y+cam.y)*sh*max(dot(n,sun.xyz),0.)/PI+ambient(n)*(K.x>2.5?1.:mix(.6,1.,sat(q.y*.3+.2))));
  if(win>.5)L+=skyL(reflect(-v,n))*(.06+.9*pow(1.-sat(dot(n,v)),5.)); o=vec4(tone(L*A.a+A.rgb),1.);
}`,
};
// ---------- the pilots, see suit.js
export const PILOT = {
  vs:
    GROUND +
    SKIN_GLSL +
    `#define SUN_AT(q) shLand((q)+cam.xyz)
` +
    SUIT_VS,
  fs:
    NOISE +
    `#define END(L) vec4 A=air(rel,sh);o=vec4(tone(L*A.a+A.rgb),1.);
` +
    SUIT_FS,
};
// his shadow, seen from the sun
export const MYSHADE = {
  vs:
    SKIN_GLSL + `void main(){vec3 q=whole(bone(),moved())-me.xyz;gl_Position=vec4(dot(q,SX.xyz)/me.w,dot(q,SY.xyz)/me.w,0.,1.);}`,
  fs: `out vec4 o;void main(){o=vec4(1.);}`,
};
// ---------- smoke and dust
// the moving air, as in the flat version. tX: one row for each line
export const AIRFLOW = {
  vs: `
uniform vec4 now; uniform float px; out vec2 q; out vec4 col; const int KN=10,SEG=LITE==1?5:8;
vec4 at(int o,float t) {
  float x=clamp(t,0.,1.)*float(KN-1); int i=min(int(x),KN-2); float f=x-float(i);
  vec4 a=texelFetch(tX,ivec2(max(i,1),o),0),b=texelFetch(tX,ivec2(i+1,o),0),c=texelFetch(tX,ivec2(i+2,o),0),
    d=texelFetch(tX,ivec2(min(i+3,KN),o),0);
  return b+.5*f*((c-a)+f*((2.*a-5.*b+4.*c-d)+f*(3.*(b-c)+d-a)));
}
void main() {
  gl_Position=vec4(2.,2.,2.,1.); q=vec2(0.); col=vec4(0.); int o=gl_InstanceID; vec4 h=texelFetch(tX,ivec2(0,o),0);
  float age=now.x-h.x; if(h.w<=0.||age<=0.||age>h.y+h.z||fract(float(o)*.61803)>now.y*(float(o)>=now.w?1.:now.y))return;
  int e=gl_VertexID%6; vec2 k_=e==0||e==3?vec2(0.,0.):e==1?vec2(0.,1.):e==5?vec2(1.,0.):vec2(1.,1.);
  float s=(float(gl_VertexID/6)+k_.x)/float(SEG),side=k_.y*2.-1.,t=clamp(age-h.z*(1.-s),0.,h.y)/h.y; vec4 p=at(o,t);
  vec3 rel=p.xyz-cam.xyz; float d=length(rel);
  vec3 g=at(o,t+.02).xyz-at(o,t-.02).xyz; bool far=float(o)>=now.w;
  float w=max(far?.70:.018,px*d*(far?1.25:1.05))*(.25+.75*sin(PI*pow(s,1.5))); vec3 n=cross(rel/d,g); float l=length(n);
  if(l<1e-6)return; rel+=n/l*side*w; gl_Position=vp*vec4(rel,1.); q=vec2(s,side);
  float up=p.w,k=smoothstep(.15,2.6,abs(up)*(up>0.?1.:1.7));
  vec3 c=mix(vec3(.86,.90,.95),up>0.?vec3(1.,.69,.14):vec3(.40,.34,1.),smoothstep(.12,.9,abs(up)));
  float a=h.w*min(1.,now.z*1.45)*(.12+.88*k)*smoothstep(0.,.35,s)*(1.-smoothstep(.93,1.,s)*.6);
  if(far)a*=smoothstep(230.,520.,d)*min(1.,1.5*exp(-d/2600.))*smoothstep(3300.,2700.,d)*smoothstep(0.,4.,age)
    *smoothstep(0.,6.,h.y+h.z-age);
  else a*=smoothstep(18.,75.,d)*smoothstep(310.,190.,d)*smoothstep(0.,.8,age);
  col=vec4(tone(c*(lum(sunC(rel.y+cam.y))*.17+lum(amb[2].rgb)*1.6)),a);
}`,
  fs: `in vec2 q;in vec4 col;out vec4 o;void main(){float a=col.a*(1.-q.y*q.y);if(a<.004)discard;o=vec4(col.rgb,a);}`,
};
// the flight path, as in the flat version. tX: one row with all the numbers and points of way.js. which 0: the line, 1: the piece
// that leads to it. hid 1: only what is behind something, as faint dashes, but not where the pilot is: body, which way he is and
// the cosine of how wide
export const WAY = {
  vs: `
uniform float px,which,hid; uniform vec4 body; out vec2 q; out vec4 col; flat out vec3 bor;
vec4 A(int i){return texelFetch(tX,ivec2(i,0),0);}
void main() {
  gl_Position=vec4(2.,2.,2.,1.); q=vec2(0.); col=vec4(0.); bor=vec3(0.); bool back=which>.5; vec4 h=A(0),j=A(1);
  int n=int(back?j.x:h.x),o=back?2:26,e=gl_VertexID%6,t=gl_VertexID/6; if(t+1>=n)return;
  ivec2 k=e==0||e==3?ivec2(0,0):e==1?ivec2(0,1):e==5?ivec2(1,0):ivec2(1,1);
  int i=n-1-t-k.x; vec4 r=A(o+i); vec3 rel=r.xyz-cam.xyz; float d=length(rel);
  vec3 g=A(o+min(i+1,n-1)).xyz-A(o+max(i,1)-1).xyz,m=cross(rel/d,g/max(length(g),1e-4));
  float l=max(length(m),1e-4),side=float(k.y)*2.-1.,next=max(smoothstep(430.,250.,r.w-h.y),which),
    w=max(.75+.25*next,d*max(px*2.7,.0042))*(back?mix(.25,1.,smoothstep(0.,.5,r.w)):1.);
  gl_Position=vp*vec4(rel+m/l*side*w,1.); q=vec2(r.w,side);
  float a=smoothstep(18.,back?45.:85.,d)*mix(1.,.65,smoothstep(700.,4200.,d))*h.w;
  vec3 c=mix(vec3(.86,.11,.008),vec3(1.,.22,.02),max(h.z,.6*next))*(1.+.3*next);
  if(back)a*=j.y*smoothstep(0.,.3,r.w)*smoothstep(1.,.8,r.w);
  else{float s=r.w-h.y,f=smoothstep(-10.,60.,r.w-j.z);a*=mix(.2,1.,smoothstep(-10.,45.,s))*mix(mix(1.,.32,f),mix(.26,1.,f),j.w);}
  if(hid>0.)a*=mix(.34,.52,next)*smoothstep(3600.,1200.,d)*smoothstep(body.w,body.w-.02,dot(rel/d,body.xyz));
  float li=lum(sunC(rel.y+cam.y))*.17+lum(amb[2].rgb)*1.6; col=vec4(tone(c*li*1.25),a); bor=tone(vec3(1.,.90,.74)*li);
}`,
  fs: `
uniform float hid; in vec2 q; in vec4 col; flat in vec3 bor; out vec4 o;
void main() {
  float x=abs(q.y),w=cos(q.x*.2417),core=smoothstep(.56,.36,x),rim=smoothstep(.86,.70,x)*(1.-core),edge=smoothstep(1.,.7,x)*.35,
    k=smoothstep(.45,.12,fwidth(q.x)/26.),m=max(core*.95+rim*.8,edge),a=col.a*m
    *(hid>0.?mix(.5,smoothstep(-.35,.15,w),k):.84+.16*k*w);
  if(a<.004)discard; o=vec4((col.rgb*core*.95+bor*rim*.8)/max(m,1e-3),a);
}`,
};
export const PUFF = {
  vs:
    GROUND +
    `
layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 c; out vec2 q; out vec4 col;
flat out float k;
void main() {
  int e=gl_VertexID%6; q=e==0||e==3?vec2(-1.):e==1?vec2(1.,-1.):e==5?vec2(-1.,1.):vec2(1.); float d=length(a.xyz);
  vec3 v=-a.xyz/d,R=normalize(cross(vec3(0.,1.,.001),v)),U=cross(v,R); vec3 side=b.xyz-dot(b.xyz,v)*v;
  float l=length(side),ax=a.w; if(l>a.w*.4){R=side/l;U=cross(v,R);ax=a.w+l;} vec3 rel=a.xyz+R*q.x*ax+U*q.y*a.w;
  gl_Position=vp*vec4(rel,1.); k=b.w; vec3 Es=sunC(rel.y+cam.y)*shLand(a.xyz+cam.xyz);
  float co=dot(-v,sun.xyz),pM=mix(hg(co,.80),hg(co,.35),.45);
  col=vec4(k<.5?c.rgb*(Es*(.17+pM*.55)+amb[2].rgb*.8):c.rgb*(Es*(.12+pM*1.4)+amb[2].rgb),c.a*a.w/ax*smoothstep(.5,2.2,d));
}`,
  fs: `
in vec2 q; in vec4 col; flat in float k; out vec4 o;
void main() {
  float r=dot(q,q); if(r>1.)discard; float a=col.a;
  if(k<.5){vec4 t=texture(tZ,q*.13+col.rg*3.);a*=pow(1.-r,1.4)*(.45+2.2*t.r*t.g);} else a*=(1.-r)*.6; o=vec4(tone(col.rgb),a);
}`,
};
// ---------- signs in the air, the pointer, and the tunnel that closes when it turns fast
// box: width, height, and how much of it is there from the left
export const PANEL = {
  vs: `
uniform mat4 m; uniform vec4 box; out vec2 t;
void main() {
  int e=gl_VertexID%6; vec2 q=e==0||e==3?vec2(0.):e==1?vec2(1.,0.):e==5?vec2(0.,1.):vec2(1.); q.x*=box.z; t=vec2(q.x,1.-q.y);
  gl_Position=vp*m*vec4((q-.5)*box.xy,0.,1.);
}`,
  fs: `in vec2 t;out vec4 o;uniform vec4 tone_;void main(){vec4 c=texture(tX,t);o=vec4(c.rgb*tone_.rgb,c.a)*tone_.a;}`,
};
// the small model of the mountain, its line, and who is where. tone: the colour of an arrow, w: 1 for arrows. from: which place
// in the world the middle is, and metres for each metre of the model. t: along the line, -1 land, -2 the rest
export const MINI = {
  vs: `
layout(location=0) in vec3 a; layout(location=1) in vec4 b; layout(location=2) in float s; uniform mat4 m; uniform vec3 from;
out vec4 c; out vec2 p; out float t; void main(){c=b;t=s;p=from.xy+a.xz*from.z;gl_Position=vp*m*vec4(a,1.);}`,
  fs: `
in vec4 c; in vec2 p; in float t; out vec4 o; uniform vec4 tone_; uniform float flown,thin;
void main() {
  vec3 q=c.rgb,f=texture(tP,(p/1.5+1.)/4096.).rgb; if(tone_.w>0.)q*=tone_.rgb;
  else if(t>=0.)q=t<flown?vec3(1.,.55,.12):vec3(1.,.97,.90);
  else if(KIND==3&&t>-1.5)q=pow(1.-exp(-f*4.4*c.rgb*c.rgb),vec3(1./2.2)); o=vec4(q,1.)*c.a*thin;
}`,
};
export const LINE = {
  vs: `
uniform vec3 A,D; uniform vec4 tone_; out float t;
void main() {
  vec3 v=normalize(A+D*.5),s=normalize(cross(D,v))*tone_.w; int e=gl_VertexID%6;
  vec2 q=e==0||e==3?vec2(-1.,0.):e==1?vec2(1.,0.):e==5?vec2(-1.,1.):vec2(1.); t=q.y; gl_Position=vp*vec4(A+D*q.y+s*q.x,1.);
}`,
  fs: `in float t;out vec4 o;uniform vec4 tone_;void main(){float a=.85*(1.-t*.75);o=vec4(tone_.rgb*a,a);}`,
};
export const TUNNEL = {
  vs: `
uniform mat4 hp; uniform vec2 ring; out float a;
void main() {
  int t=gl_VertexID/6,e=gl_VertexID%6,s=t%40,z=t/40; ivec2 k=e==0||e==3?ivec2(0):e==1?ivec2(1,0):e==5?ivec2(0,1):ivec2(1);
  int j=z+k.y; float an=float(s+k.x)*6.2831853/40.,r=j==0?ring.x:j==1?ring.x+.30:1.55; a=(j==0?0.:1.)*ring.y;
  gl_Position=hp*vec4(cos(an)*sin(r),sin(an)*sin(r),-cos(r),1.);
}`,
  fs: `in float a;out vec4 o;void main(){o=vec4(0.,0.,0.,a);}`,
};
export const VEIL = {
  vs: `void main(){gl_Position=vec4(float(gl_VertexID&1)*4.-1.,float(gl_VertexID>>1)*4.-1.,0.,1.);}`,
  fs: `uniform vec4 tone_;out vec4 o;void main(){o=vec4(tone_.rgb*tone_.a,tone_.a);}`,
};
// ---------- making the maps
const FULL = `void main(){gl_Position=vec4(float(gl_VertexID&1)*4.-1.,float(gl_VertexID>>1)*4.-1.,0.,1.);}`;
export const PACK = {
  vs: FULL,
  fs: `
uniform sampler2D a,b; uniform int lv; out vec4 o;
vec4 enc(float h,float s) {
  if(F32==1)return vec4(h,s,0.,1.); float q=floor(h/8.+.5)*8.,r=floor(s/8.+.5)*8.; return vec4(q,h-q,r,s-r);
}
void main() {
  ivec2 g=ivec2(gl_FragCoord.xy); if(lv==0){o=enc(texelFetch(a,g,0).x,texelFetch(b,g,0).x);return;} vec2 h=vec2(0.);
  for(int i=0;i<4;i++){vec4 v=texelFetch(a,g*2+ivec2(i&1,i>>1),0);h+=hs(v);} o=enc(h.x*.25,h.y*.25);
}`,
};
export const SLOPE = {
  vs: FULL,
  fs: `
uniform sampler2D a; uniform float STEP; out vec4 o;
float H(ivec2 p){vec4 v=texelFetch(a,clamp(p,ivec2(0),textureSize(a,0)-1),0);return hs(v).x;}
void main() {
  ivec2 p=ivec2(gl_FragCoord.xy);
  float h=H(p),gx=(H(p+ivec2(1,0))-H(p-ivec2(1,0)))*2.+H(p+ivec2(1,1))+H(p+ivec2(1,-1))-H(p+ivec2(-1,1))-H(p+ivec2(-1,-1)),
    gz=(H(p+ivec2(0,1))-H(p-ivec2(0,1)))*2.+H(p+ivec2(1,1))+H(p+ivec2(-1,1))-H(p+ivec2(1,-1))-H(p+ivec2(-1,-1));
  vec3 n=normalize(vec3(-gx/(8.*STEP),1.,-gz/(8.*STEP))); float s=0.; vec4 c=vec4(0.); int A=STEP<2.?12:8,K=STEP<2.?9:7;
  for(int i=0;i<A;i++) {
    float q=(float(i)+float((p.x*7+p.y*13)&15)*.0625)*6.2832/float(A); vec2 d=vec2(cos(q),sin(q)); float m=0.,r=1.5;
    for(int k=0;k<K;k++) {
      float t=(H(p+ivec2(floor(d*r+.5)))-h)/(r*STEP); m=max(m,t); vec2 e=log(r*STEP/vec2(18.,75.))/.45,w=exp(-e*e); c+=vec4(w*t,w);
      r*=1.85;
    }
    s+=1.-m/sqrt(1.+m*m);
  }
  // whether it stands out or lies in a hollow, as in wgsl.js
  vec2 u=-c.xy/max(c.zw,vec2(3.)); o=vec4(n.xz*.5+.5,s/float(A),clamp(.5+u.x*1.1+u.y*1.1,0.,1.));
}`,
};
