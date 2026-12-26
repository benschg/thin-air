// How the parachute is drawn: skins, ribs, lines, slider, risers, toggles and the small chute behind. One net for every moment;
// where its points are comes from canopy.js or cloth.js, 377 of them, and the cloth between them is worked out on the graphics
// chip.
// The part that places the points is written once, in the kind of WGSL that toGLSL can turn round (see suit.js), for the screen
// (gpu.js) and the headset (gl.js).
import { SCENE } from './wgsl.js';
import { GROUND, NOISE } from './glsl.js';
import { toGLSL } from './suit.js';
import { NU, NV, ROWS, CHORD, still } from './canopy.js';
import { RIBS, TAIL } from './cloth.js';
import { KEYS, ROOM } from './laid.js';
const F = x => (Number.isInteger(x) ? x + '.' : '' + x);
// what is handed over for a picture: 377 points (seen from the camera, and how much air is there), then 16 places: 0 1 shoulders,
// 2-5 ends of the risers (front left, front right, back left, back right), 6 7 toggles, 8-11 corners of the slider, 12 small
// chute with its size, 13 its axis with how flat it lies, 14 [slider 0 up .. 1 down, how loose the lines are, seconds, does it
// touch the ground], 15 where the small chute is tied to
export { KEYS, ROOM };
// ---------- the net. a: u 0..28 across, v 0..12 along, side (1 upper skin, -1 lower), kind. b: more of the same, by kind
export const chuteMesh = (l = 0) => {
  const V = [],
    I = [],
    put = (...a) => {
      V.push(...a);
      return V.length / 8 - 1;
    },
    grid = (nu, nv, f) => {
      const o = V.length / 8;
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) put(...f(i / nu, j / nv));
      for (let i = 0; i < nu; i++)
        for (let j = 0; j < nv; j++) {
          const a = o + i * (nv + 1) + j;
          I.push(a, a + nv + 1, a + 1, a + 1, a + nv + 1, a + nv + 2);
        }
    };
  const U = [168, 112, 56][l],
    W = [40, 26, 14][l],
    sq = t => t * t * 0.55 + t * 0.45; // more points at the front, where it bends most
  grid(U, W, (u, v) => [u * 28, sq(v) * 12, 1, 0, 0, 0, 0, 0]);
  grid(U, W >> 1, (u, v) => [u * 28, sq(v) * 12, -1, 0, 0, 0, 0, 0]);
  const skin = I.length;
  for (let r = 0; r <= 14; r++) grid(1, [22, 16, 10][l], (h, v) => [r * 2, sq(v) * 12, h, 1, r % 2, 0, 0, 0]);
  const cloth = I.length;
  // lines: rib, group, way along it, which edge of the ribbon; how long it is
  const G = still(),
    at = (i, j) => {
      const o = (i * NV + j) * 4;
      return [G[o], G[o + 1], G[o + 2]];
    },
    K = [16, 12, 8][l];
  for (let r = 0; r < 8; r++)
    for (let g = 0; g < 4; g++) {
      const L = lineRest(at, r, g);
      grid(K, 1, (t, e) => [r, g, e * 2 - 1, 2, t, L, RIBS[r], ROWS[g]]);
    }
  for (let r = 0; r < 8; r++) {
    const L = brakeRest(at, r);
    grid(K, 1, (t, e) => [r, 0, e * 2 - 1, 3, t, L, TAIL[r], 0]);
  }
  for (const s of [0, 1]) grid(6, 1, (t, e) => [s, 1, e * 2 - 1, 3, t, 0.6, 0, 0]);
  grid(8, 6, (u, v) => [u, v, 0, 4, 0, 0, 0, 0]);
  for (let k = 0; k < 4; k++) grid(6, 4, (t, c) => [k, t, Math.round(c * 4), 5, 0, 0, 0, 0]);
  for (const s of [0, 1]) grid(3, 4, (t, c) => [s, t, Math.round(c * 4), 6, 0, 0, 0, 0]);
  const small = I.length;
  grid([20, 14, 8][l], [10, 7, 4][l], (a, h) => [a, h, 0, 7, 0, 0, 0, 0]);
  grid(14, 1, (t, e) => [0, 0, e * 2 - 1, 8, t, 0, 0, 0]);
  return { v: new Float32Array(V), i: new Uint32Array(I), skin, cloth, small };
};
// the ends of the risers when he hangs quietly, seen from between the shoulders
export const LINKS = [
  [-0.21, 0.5, -0.05],
  [0.21, 0.5, -0.05],
  [-0.21, 0.49, 0.06],
  [0.21, 0.49, 0.06],
];
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const lineRest = (at, r, g) => gap(at(RIBS[r], ROWS[g]), LINKS[(g < 2 ? 0 : 2) + (r < 4 ? 0 : 1)]) * 1.004,
  brakeRest = (at, r) => gap(at(TAIL[r], NV - 1), LINKS[r < 4 ? 2 : 3]) * 1.05;
// ---------- the same for both kinds of picture. gp(i,j): a point, kp(i): a place, gnd(rel): how high the ground is there
const SHAPE = `
fn gq(i:i32,j:i32)->vec4f {
  let a:i32=clamp(i,0,${NU - 1}); let b:i32=clamp(j,0,${NV - 1}); var q:vec4f=gp(a,b); if(i!=a){q=2.*q-gp(a+a-i,b);}
  if(j!=b){q=q+gp(a,b)-gp(a,b+b-j);} return q;
}
fn cw(t:f32)->vec4f{let q:f32=t*t;let c:f32=q*t;return vec4f(-.5*c+q-.5*t,1.5*c-2.5*q+1.,-1.5*c+2.*q+.5*t,.5*c-.5*q);}
fn cd(t:f32)->vec4f{let q:f32=t*t;return vec4f(-1.5*q+2.*t-.5,4.5*q-5.*t,-4.5*q+4.*t+.5,1.5*q-t);}
fn sheet(u:f32,v:f32)->f32 {
  let i:i32=clamp(i32(floor(u)),0,${NU - 2}); let j:i32=clamp(i32(floor(v)),0,${NV - 2}); let a:f32=u-f32(i); let b:f32=v-f32(j);
  let wa:vec4f=cw(a); let wb:vec4f=cw(b); let da:vec4f=cd(a); let db:vec4f=cd(b); var p:vec4f=vec4f(0.); sU=vec3f(0.);
  sV=vec3f(0.);
  for(var y:i32=0;y<4*ONE();y++) {
    for(var x:i32=0;x<4*ONE();x++){let q:vec4f=gq(i+x-1,j+y-1);p+=q*wa[x]*wb[y];sU+=q.xyz*da[x]*wb[y];sV+=q.xyz*wa[x]*db[y];}
  }
  sP=p.xyz; return clamp(p.w,0.,1.);
}
// how far the two skins stand off the net: a wing that is thick at a third of its way and open in front, swollen between the
// ribs. empty cloth lies in folds
fn thick(v:f32)->f32 {
  let x:f32=.05+.95*v; return max(0.,.155*${F(CHORD)}*10.*(.2969*sqrt(x)-.1260*x-.3516*x*x+.2843*x*x*x-.1036*x*x*x*x));
}
fn off(u:f32,v:f32,top:f32,f:f32)->f32 {
  let c:f32=abs(sin(u*1.5707963)); let c2:f32=abs(sin(u*.78539816)); let w:f32=v/12.;
  let fo:f32=vnd(vec3f(u*.62,v*.55,3.)).x+.55*vnd(vec3f(u*1.5+4.,v*1.3,9.)).x-.72; let e:f32=1.-f;
  if(top>0.){return mix(.014+.10*max(0.,fo)*e,thick(w)+.062*pow(c,.8)*(1.-.55*w)*smoothstep(1.02,.80,w),f*f);}
  return -mix(0.,.052*pow(c2,.8)*smoothstep(0.,.12,w)*smoothstep(1.,.7,w),f);
}
fn rope(a:vec4f,b:vec4f)->vec3f {
  let t:f32=b.x; var L:vec3f=vec3f(0.); var N:vec3f=vec3f(0.); var P:vec3f=vec3f(0.); let sl:f32=kp(14).x;
  let lf:i32=select(1,0,a.x<3.5);
  if(a.w<2.5) {
    let k:i32=select(2,0,a.y<1.5)+lf; L=kp(2+k).xyz; let r:i32=i32(b.z); P=gp(r,i32(b.w)).xyz;
    let p0:vec3f=gp(r,select(7,1,a.y<1.5)).xyz; let p1:vec3f=gp(r,select(10,4,a.y<1.5)).xyz;
    N=mix(kp(8+k).xyz,mix(L,(p0+p1)*.5,.64),smoothstep(.45,.95,sl));
  }
  else if(a.y<.5) {
    L=kp(4+lf).xyz; P=gp(i32(b.z),${NV - 1}).xyz; let m:vec3f=gp(select(22,6,a.x<3.5),${NV - 1}).xyz;
    N=mix(kp(10+lf).xyz,mix(L,m,.52),smoothstep(.45,.95,sl));
  }
  else{L=kp(6+i32(a.x)).xyz;P=mix(kp(i32(a.x)).xyz,kp(4+i32(a.x)).xyz,.82);N=(L+P)*.5;}
  let d1:f32=length(N-L); let d2:f32=length(P-N); let s:f32=clamp(d1/max(d1+d2,1e-3),.02,.98);
  var p:vec3f=select(mix(N,P,(t-s)/(1.-s)),mix(L,N,t/s),t<s);
  let slack:f32=max(0.,b.y*.99-d1-d2)*kp(14).y; p.y-=4.*t*(1.-t)*sqrt(slack*max(d1+d2,.3)*.375); return p;
}
fn box_(p:vec3f,d:vec3f,x:vec3f,c:f32,w:f32,h:f32)->vec3f {
  let X:vec3f=normalize(x-d*dot(x,d)); let Y:vec3f=cross(d,X); let k:i32=i32(c+.5); let sx:f32=select(-1.,1.,k==1||k==2);
  let sy:f32=select(-1.,1.,k==2||k==3); sN=normalize(X*sx*h+Y*sy*w); return p+X*sx*w+Y*sy*h;
}
// everything. sets sN and sT: [across, along, side, air], returns the place. what is needed several times stands in a loop, and
// the ground is asked once at the end: the compiler writes out every call in full. lie: how far it stays above the ground
fn chute(a:vec4f,b:vec4f,px:f32)->vec3f {
  let k:i32=i32(a.w+.5); let ti:f32=kp(14).z; let low:f32=kp(14).w; var p:vec3f=vec3f(0.); sT=vec4f(a.x,a.y,a.z,1.);
  var lie:f32=.012;
  if(k<2) {
    let f:f32=sheet(a.x,a.y); let n:vec3f=normalize(cross(sV,sU)); var h:vec3f=vec3f(0.); sT.w=f;
    for(var i:i32=0;i<(3-k)*ONE();i++) {
      let o:f32=off(a.x+select(0.,.08,k==0&&i==1),a.y+select(0.,.08,i==2),select(select(1.,-1.,i==0),a.z,k==0),f);
      h+=o*vec3f(select(0.,1.,i==0),select(0.,1.,i==1),select(0.,1.,i==2));
    }
    if(k==0) {
      p=sP+n*h.x; sN=normalize(cross(sV+n*(h.z-h.x)/.08,sU+n*(h.y-h.x)/.08))*a.z;
      lie+=select(0.,.008+.05*max(0.,h.x)*(1.-f),a.z>0.);
    }
    else{p=sP+n*mix(h.x,h.y-.006,a.z);sN=normalize(sU);lie=.014;}
  }
  else if(k==2||k==3) {
    var d:vec3f=vec3f(0.);
    for(var i:i32=0;i<3*ONE();i++) {
      var c:vec4f=b; c.x=clamp(b.x+select(select(-.02,.02,i==1),0.,i==0),0.,1.); let r:vec3f=rope(a,c); if(i==0){p=r;}
      else{d+=r*select(-1.,1.,i==1);}
    }
    let w:f32=max(.00135,length(p)*px*.45); let v:vec3f=normalize(p+vec3f(1e-5,0.,0.));
    p+=normalize(cross(d+vec3f(0.,1e-5,0.),v))*a.z*w; sN=-v;
  }
  else if(k==4) {
    let q:vec3f=mix(mix(kp(8).xyz,kp(9).xyz,a.x),mix(kp(10).xyz,kp(11).xyz,a.x),a.y);
    let up:vec3f=normalize(cross(kp(10).xyz-kp(8).xyz+vec3f(1e-4,0.,0.),kp(9).xyz-kp(8).xyz+vec3f(0.,0.,1e-4)));
    let e:f32=sin(a.x*3.1416)*sin(a.y*3.1416); let s:f32=kp(14).x; p=q+up*e*(.17*(1.-s)+.05+.035*sin(ti*23.+a.x*7.+a.y*5.));
    sN=normalize(up+(kp(9).xyz-kp(8).xyz)*(a.x-.5)*.8); lie=.02;
  }
  else if(k==5) {
    let i:i32=i32(a.x); let s:i32=i-2*(i/2); let A:vec3f=kp(s).xyz; let B:vec3f=kp(2+i).xyz; let d:vec3f=B-A; p=mix(A,B,a.y);
    let x:vec3f=kp(1).xyz-kp(0).xyz; p=box_(p,normalize(d+vec3f(0.,1e-4,0.)),x+vec3f(1e-4,0.,0.),a.z,.0145,.0026);
  }
  else if(k==6) {
    let i:i32=i32(a.x); let A:vec3f=kp(6+i).xyz; let d:vec3f=normalize(kp(1).xyz-kp(0).xyz+vec3f(1e-4,0.,0.));
    p=box_(A+d*(a.y-.5)*.115,d,vec3f(0.,1.,0.01),a.z,.013,.011); lie=-9.;
  }
  else if(k==7) {
    let c:vec4f=kp(12); let x:vec4f=kp(13); let Z:vec3f=normalize(x.xyz+vec3f(0.,1e-4,0.));
    let X:vec3f=normalize(cross(Z,vec3f(.31,.1,.94))); let Y:vec3f=cross(Z,X); let an:f32=a.x*6.2831853; let th:f32=a.y*1.9;
    let wv:f32=1.+.06*sin(an*8.)*a.y; let r:f32=c.w*wv*sin(th); let h:f32=c.w*(cos(th)*.72)*(1.-x.w*.9);
    let o:vec3f=X*cos(an)*r+Y*sin(an)*r; p=c.xyz+o+Z*h; sN=normalize(o+Z*(h+.15*c.w)); lie=.02+.03*(1.-a.y)*x.w;
  }
  else {
    let A:vec3f=kp(15).xyz; let B:vec3f=kp(12).xyz-normalize(kp(13).xyz+vec3f(0.,1e-4,0.))*kp(12).w*.9; let t:f32=b.x;
    p=mix(A,B,t); let d:vec3f=B-A; let e:f32=sin(t*3.1416); p.y-=e*max(0.,2.7-length(d))*.5*kp(14).y;
    p+=vec3f(sin(ti*13.-t*9.),sin(ti*17.-t*11.),cos(ti*15.-t*8.))*.035*e*(1.-kp(14).y);
    let v:vec3f=normalize(p+vec3f(1e-5,0.,0.)); p+=normalize(cross(d+vec3f(0.,1e-5,0.),v))*a.z*max(.018,length(p)*px*.5); sN=-v;
  }
  if(low>0.){p.y=max(p.y,gnd(p)+lie);} return p;
}
// the cloth, by cell: the light colour in the middle, the main one beside it, the second further out, dark ends. seams along the
// ribs, tape where the lines hold it
fn weave(t:vec4f,w:f32,D0:vec4f,D1:vec4f,D2:vec4f,D3:vec4f)->vec4f {
  let c:f32=clamp(floor(t.x/4.),0.,6.); let a:f32=abs(c-3.); let V:f32=t.y/12.; let up:f32=step(0.,t.z);
  let x:f32=abs(t.x-14.)/14.;
  let base:vec3f=D1.rgb; let lite:vec3f=D3.rgb; let sec:vec3f=D2.rgb; let dk:vec3f=D0.rgb*1.7+vec3f(.004);
  let aw:f32=max(w*3.9,.004);
  // two bands sweep back from the middle like the wings on the suit
  let b:f32=V*1.30-x*.62; var col:vec3f=base; col=mix(col,lite,smoothstep(.27-aw,.27+aw,b));
  col=mix(col,sec,smoothstep(.36-aw,.36+aw,b)); col=mix(col,base,smoothstep(.78-aw,.78+aw,b)); col=mix(col,dk,step(2.5,a));
  if(a>2.5){col=mix(col,lite,smoothstep(.27-aw,.27+aw,b)*(1.-smoothstep(.36-aw,.36+aw,b)));}
  var se:f32=0.; let m:f32=abs(t.x*.25-floor(t.x*.25+.5))*4.*.2536; se=smoothstep(.011+w,.011,m)*.42*min(1.,.02/w);
  se=max(se,smoothstep(.003+w,.003,abs(m-.017))*.5*min(1.,.003/w));
  if(up>.5){let m2:f32=abs(t.x*.5-floor(t.x*.5+.5))*2.*.2536;se=max(se,smoothstep(.006+w,.006,m2)*.28*min(1.,.012/w));}
  let v4:f32=t.y; let q:f32=min(min(abs(v4-1.),abs(v4-4.)),min(abs(v4-7.),abs(v4-10.)))*.2625;
  if(up<.5){se=max(se,smoothstep(.010+w,.010,q)*.36*min(1.,.02/w));} let ed:f32=min(t.y,12.-t.y)*.2625;
  se=max(se,smoothstep(.018+w,.018,ed)*.35*min(1.,.03/w));
  col*=1.-se; return vec4f(col,se);
}
`;
// ---------- WebGPU
const GND = /* wgsl */ `fn gnd(r:vec3f)->f32 {
  let g=r.xz+F.cam.xz; let h=land(g,CELL).x; let n=nor(g,0.); let ny=sqrt(max(.02,1.-n.x*n.x-n.y*n.y)); let p=vec3f(g.x,h,g.y);
  return max(h+(bump4(p,ny).x+micro(p,ny).x)/ny,F.misc.z)-F.cam.y;
}
`;
const chute = gnd =>
  SCENE +
  /* wgsl */ `
struct Ch{g:array<vec4f,${NU * NV}>,k:array<vec4f,${KEYS}>,og:array<vec4f,${NU * NV}>,ok:array<vec4f,${KEYS}>,d:array<vec4f,10>};
@group(1) @binding(0) var<storage,read> C:Ch;
var<private> sP:vec3f; var<private> sU:vec3f; var<private> sV:vec3f; var<private> sN:vec3f; var<private> sT:vec4f;
var<private> old:bool=false;
fn gp(i:i32,j:i32)->vec4f{let n=u32(i*${NV}+j);if(old){return C.og[n];}return C.g[n];}
fn kp(i:i32)->vec4f{if(old){return C.ok[i];}return C.k[i];}
${gnd}${SHAPE}
struct V {
  @builtin(position) p:vec4f,@location(0) rel:vec3f,@location(1) n:vec3f,@location(2) t:vec4f,@location(3) cp:vec4f,
    @location(4) pp:vec4f,@location(5) @interpolate(flat) k:u32
};
@vertex fn vs(@location(0) a:vec4f,@location(1) b:vec4f)->V {
  var o:V; let px=2.*length(F.U.xyz)/F.res.y;
  for(var i=0;i<2*ONE();i++) {
    old=i==1; let q=chute(a,b,px); if(old){o.pp=F.vpP*vec4f(q,1.);}
    else{o.rel=q;o.n=sN;o.t=sT;o.p=F.vp*vec4f(q,1.);o.cp=F.vpN*vec4f(q,1.);}
  }
  o.k=u32(a.w+.5); return o;
}
override LI:u32=0;
@vertex fn vsS(@location(0) a:vec4f,@location(1) b:vec4f)->@builtin(position) vec4f {
  let q=vec4f(chute(a,b,.0),1.); if(LI==1u){return F.lb*q;} return F.la*q;
}
@fragment fn fs(i:V,@builtin(front_facing) ff:bool)->Out {
  let p=i.rel+F.cam.xyz; let v=normalize(-i.rel); var n=normalize(i.n); let inside=dot(n,v)<0.; if(inside){n=-n;}
  let Es=sunC(p.y); let sl=shLand(p+vec3f(0.,.5,0.)); let S=F.sun.xyz;
  let w=max(max(length(dpdx(i.rel)),length(dpdy(i.rel))),1e-5); let k=i.k;
  var alb=vec3f(.3); var thin=.0; var ro=.62; var ao=1.; var g=vec3f(0.); let air=i.t.w;
  if(k<=1u) {
    let c=weave(i.t,w,C.d[0],C.d[1],C.d[2],C.d[3]); alb=c.rgb; thin=.52*(1.-c.a); let e=1.-air;
    // empty cloth: folds and small creases. near by one sees the squares woven into it
    let q=vec3f(i.t.x*.2536,i.t.y*.2625,i.t.z*2.);
    g+=vnd(q*vec3f(3.1,2.7,1.)).yzw*vec3f(1.,0.,1.)*(.05+.30*e)+vnd(q*vec3f(9.,8.,1.)+5.).yzw*vec3f(1.,0.,1.)*(.03+.13*e);
    let fg=1.-smoothstep(.0008,.003,w);
    if(fg>0.){let r=abs(fract(q.xz*0.+vec2f(q.x,q.y)/.0062)-.5);alb*=1.-.10*fg*step(.42,max(r.x,r.y));}
    if(k==1u){thin*=.9;alb*=.86;if(i.t.x*.25-floor(i.t.x*.25)>.1){thin*=1.1;}}
    // behind the open noses it is dim, and the ribs keep some of the light off the lower skin
    if(inside||k==1u){ao=mix(.80,.30,smoothstep(0.,.45,i.t.y/12.)*air);}
    if(i.t.z<0.&&!inside) {
      let m=abs(i.t.x*.25-floor(i.t.x*.25+.5))*4.; let m2=abs(i.t.x*.5-floor(i.t.x*.5+.5))*2.;
      thin*=mix(1.,(1.-.50*exp(-m*m*7.))*(1.-.22*exp(-m2*m2*18.)),air)*.80;
    }
  }
  else if(k==2u||k==3u){alb=select(vec3f(.42,.40,.36),vec3f(.40,.30,.12),k==3u);ro=.8;}
  else if(k==4u) {
    alb=C.d[3].rgb*.8; thin=.4;
    /* tape round the edge, a net in the middle: from close by one looks through it */let ed=min(min(i.t.x,1.-i.t.x)*.62,
      min(i.t.y,1.-i.t.y)*.52);
    if(ed<.028){alb=vec3f(.05);thin=0.;}
    else{let f=1.-smoothstep(.0010,.0028,w);let c=abs(fract(i.t.xy*vec2f(.62,.52)/.0055)-.5);if(max(c.x,c.y)<.38*f){discard;}}
  }
  else if(k==5u){alb=vec3f(.030,.031,.034);} else if(k==6u){alb=vec3f(.62,.36,.05);}
  else if(k==7u){alb=mix(C.d[1].rgb,vec3f(.05),smoothstep(.80,.84,i.t.y));thin=.45;} else{alb=C.d[1].rgb*.9;}
  let X=normalize(cross(vec3f(0.,1.,.02),n)); let Y=cross(n,X); n=normalize(n-X*g.x-Y*g.z);
  let nl=dot(n,S); var sh=sl; if(k<=1u||k==4u||k==7u){sh*=shMap(i.rel,n*1.5,i.p.xy);}
  var L=alb*(Es*sh*max(nl,0.)/PI+ambient(n)*ao*.92);
  // the sun shines through: once through one skin, and what comes out below has been through two
  let bk=max(-nl,0.); let glow=pow(sat(dot(-v,S)),3.);
  if(thin>0.) {
    let two=k==0u&&!inside; L+=pow(alb,vec3f(select(.75,1.25,two&&air>.3)))*Es*sl*thin*bk*(.30+.5*glow)*select(1.,.62,two);
    L+=alb*Es*sl*thin*.035;
  }
  L+=Es*sh*ggx(n,v,S,ro,.035)*select(0.,1.,k<8u); return Out(vec4f(L,1.),vel(i.cp,i.pp));
}
`;
export const CHUTE = chute(GND);
// for the shade map: there it is not laid on the ground, because the ground cannot be read there
export const CHUTE_S = chute('fn gnd(r:vec3f)->f32{return -1e9;}\n');
// ---------- WebGL2. tX: 29 dots wide, a row for each step along, then the places and the look
const PRE = `uniform int ONE;vec3 sP,sU,sV,sN;vec4 sT;
#define ONE() ONE
#define select(a,b,c) ((c)?(b):(a))
vec4 gp(int i,int j){return texelFetch(tX,ivec2(i,j),0);}vec4 kp(int i){return texelFetch(tX,ivec2(i,${NV}),0);}
`,
  GL =
    PRE +
    NOISE +
    `
float gnd(vec3 r) {
  vec2 g=r.xz+cam.xz; float h=land(g,CELL).x; vec3 n=upN(norL(g,0.).xy);
  return max(h+bump4(vec3(g.x,h,g.y),n.y).x/n.y,misc.x)-cam.y;
}
` +
    toGLSL(SHAPE);
export const CHUTE_GL = {
  vs:
    GROUND +
    GL +
    `
layout(location=0) in vec4 a; layout(location=1) in vec4 b; uniform float px; out vec3 rel,N; out vec4 t; flat out int k;
out float sh;
void main(){rel=chute(a,b,px);N=sN;t=sT;k=int(a.w+.5);sh=shLand(rel+cam.xyz+vec3(0.,.5,0.));gl_Position=vp*vec4(rel,1.);}`,
  fs:
    PRE +
    NOISE +
    `in vec3 rel,N;in vec4 t;flat in int k;in float sh;out vec4 o;
` +
    toGLSL(SHAPE.slice(SHAPE.indexOf('fn weave'))) +
    `
vec4 look(int i){return texelFetch(tX,ivec2(i,${NV + 1}),0);}
void main() {
  vec3 v=normalize(-rel),n=normalize(N),Es=sunC(rel.y+cam.y),S=sun.xyz,alb=vec3(.3),L; bool inside=dot(n,v)<0.; if(inside)n=-n;
  float w=max(max(length(dFdx(rel)),length(dFdy(rel))),1e-5),thin=0.,ao=1.,A=t.w; vec3 g=vec3(0.);
  if(k<=1) {
    vec4 c=weave(t,w,look(0),look(1),look(2),look(3)); alb=c.rgb; thin=.52*(1.-c.a); float e=1.-A;
    vec2 q=vec2(t.x*.2536,t.y*.2625);
    g+=vnd(vec3(q*vec2(3.1,2.7),t.z)).yzw*(.05+.30*e);
#if LITE==0
    g+=vnd(vec3(q*vec2(9.,8.)+5.,t.z)).yzw*(.03+.13*e); float fg=1.-smoothstep(.0008,.003,w);
    if(fg>0.){vec2 r=abs(fract(q/.0062)-.5);alb*=1.-.10*fg*step(.42,max(r.x,r.y));}
#endif
    if(k==1){thin*=.9;alb*=.86;} if(inside||k==1)ao=mix(.80,.30,smoothstep(0.,.45,t.y/12.)*A);
    if(t.z<0.&&!inside) {
      float m=abs(t.x*.25-floor(t.x*.25+.5))*4.,m2=abs(t.x*.5-floor(t.x*.5+.5))*2.;
      thin*=mix(1.,(1.-.50*exp(-m*m*7.))*(1.-.22*exp(-m2*m2*18.)),A)*.80;
    }
  }
  else if(k==2)alb=vec3(.42,.40,.36); else if(k==3)alb=vec3(.40,.30,.12);
  else if(k==4) {
    alb=look(3).rgb*.8; thin=.4; float ed=min(min(t.x,1.-t.x)*.62,min(t.y,1.-t.y)*.52); if(ed<.028){alb=vec3(.05);thin=0.;}
    else{float f=1.-smoothstep(.0010,.0028,w);vec2 c=abs(fract(t.xy*vec2(.62,.52)/.0055)-.5);if(max(c.x,c.y)<.38*f)discard;}
  }
  else if(k==5)alb=vec3(.030,.031,.034); else if(k==6)alb=vec3(.62,.36,.05);
  else if(k==7){alb=mix(look(1).rgb,vec3(.05),smoothstep(.80,.84,t.y));thin=.45;} else alb=look(1).rgb*.9;
  vec3 X=normalize(cross(vec3(0.,1.,.02),n)),Y=cross(n,X); n=normalize(n-X*g.x-Y*g.y); float nl=dot(n,S);
  // no shade map here: the lower skin and the inside lie under the upper one while the sun is above them
  float own=(k<=1&&A>.3&&(inside||t.z<.5)&&S.y>.0)?smoothstep(.35,-.1,dot(n,S)+n.y*.4):1.;
  L=alb*(Es*sh*own*max(nl,0.)/PI+ambient(n)*ao*.92); float bk=max(-nl,0.),glow=pow(sat(dot(-v,S)),3.); bool two=k==0&&!inside;
  if(thin>0.)L+=pow(alb,vec3(two&&A>.3?1.25:.75))*Es*sh*thin*bk*(.30+.5*glow)*(two?.62:1.)+alb*Es*sh*thin*.035;
  o=vec4(tone(L),1.);
}`,
};
// its shade on the ground, seen from the sun
export const CHUTE_SHADE = {
  vs:
    GROUND +
    GL +
    `
layout(location=0) in vec4 a; layout(location=1) in vec4 b;
void main(){vec3 q=chute(a,b,0.)-me.xyz;gl_Position=vec4(dot(q,SX.xyz)/me.w,dot(q,SY.xyz)/me.w,0.,1.);}`,
  fs: `out vec4 o;void main(){o=vec4(.93);}`,
};
