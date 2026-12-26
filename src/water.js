// Lakes and the sea. Many small waves are added up on three square tiles that repeat (tens of metres, some metres, two metres
// wide), anew for every picture and each wave at the speed that water gives it.
// The tiles are laid over one another twice, turned and stretched, so that nothing repeats to the eye. Their smaller copies keep
// how rough the water was that they no longer show: far away the waves turn into roughness, not into nothing
import { SKY } from './wgsl.js';
import { GROUND, GROW } from './glsl.js';
import { BLOWS } from './wind.js';
import { FAR, FCELL } from './courses.js';
import { rng, clamp } from './math.js';
const TILE = 256,
  WAVES = 56,
  RINGS = 32;
// fetch: how far, m, the wind has had water under it. scat: what deep water throws back of the light that falls on it. ext: what
// a metre of it takes away. bed: colour of the ground below. foam: how white the edge gets
const SEAS = {
    churfirsten: { fetch: 5200, scat: [0.0065, 0.036, 0.041], ext: [0.36, 0.085, 0.075], bed: [0.27, 0.26, 0.215], foam: 0.3 },
    fjord: { fetch: 11000, scat: [0.0035, 0.015, 0.0185], ext: [0.48, 0.17, 0.165], bed: [0.14, 0.137, 0.11], foam: 0.85 },
  },
  ANY = SEAS.churfirsten;
// N: waves on a tile. small: two tiles instead of three, for a headset on its own
const seaOf = (c, N = WAVES, small = false) => {
  const s = SEAS[c.name] || ANY,
    [from, U] = BLOWS[c.name] || [260, 4],
    a = from / 57.29578,
    dir = [-Math.sin(a), Math.cos(a)],
    g = 9.81,
    T2 = Math.PI * 2;
  // the longest waves that this wind makes over this water (JONSWAP), and how steep it all is together (Cox and Munk)
  const wp = 22 * Math.cbrt((g * g) / (U * s.fetch)),
    kp = (wp * wp) / g,
    mss = 0.003 + 0.00512 * U,
    L0 = (7 * T2) / kp,
    tile = small ? [L0, L0 / 7.3] : [L0, Math.sqrt(L0 * 2), 2],
    top = small ? (21 * T2) / tile[1] : 69,
    B = mss / Math.log(370 / kp),
    lo = [kp * 0.72, ...tile.slice(1).map(l => (3.5 * T2) / l), top],
    R = rng(77),
    wave = [];
  const steep = k => B * Math.exp(-1.25 * (kp / k) ** 2) * (1 + 1.1 * Math.exp(-(Math.log(k / kp) ** 2) / 0.1)),
    two = () => Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(T2 * R());
  for (let c = 0; c < tile.length; c++) {
    const w = Math.log(lo[c + 1] / lo[c]);
    for (let i = 0; i < N; i++) {
      const k0 = lo[c] * Math.exp((w * (i + R())) / N),
        th = clamp(two() * clamp(0.34 + 0.2 * Math.log(k0 / kp), 0.3, 0.95), -1.9, 1.9),
        L = tile[c],
        q = (k0 * L) / T2,
        ct = Math.cos(th),
        st = Math.sin(th);
      let mx = Math.round(q * (dir[0] * ct - dir[1] * st)),
        mz = Math.round(q * (dir[1] * ct + dir[0] * st));
      if (!mx && !mz) mx = 1;
      const k = (T2 * Math.hypot(mx, mz)) / L;
      wave.push([mx, mz, Math.sqrt((2 * steep(k0) * w) / N) / k, R() * T2, Math.sqrt(g * k + 7.3e-5 * k ** 3)]);
    }
  }
  const still = tile.map((_, c) =>
    wave.slice(c * N, c * N + N).reduce((a, w) => a + ((w[2] * T2 * Math.hypot(w[0], w[1])) / tile[c]) ** 2 / 2, 0),
  );
  return {
    ...s,
    dir,
    U,
    tile,
    still,
    mss,
    rest: B * Math.log(370 / top),
    wave,
    N,
    out: new Float32Array(N * 4 * tile.length),
    // the waves as they stand at a time: how often each goes into its tile along x and z, height, phase
    at(t) {
      const o = this.out;
      this.wave.forEach(([x, z, a, f, w], i) => {
        o[i * 4] = x;
        o[i * 4 + 1] = z;
        o[i * 4 + 2] = a;
        o[i * 4 + 3] = (f - ((w * t) % T2)) % T2;
      });
      return o;
    },
  };
};
// circles that spread where something touched the water: x, z, when, how hard. negative strength: none
class Rings {
  constructor() {
    this.a = new Float32Array(RINGS * 4);
    this.i = 0;
    this.n = 0;
    this.box = null;
    this.last = null;
  }
  add(x, z, t, s) {
    this.a.set([x, z, t, s], this.i * 4);
    this.i = (this.i + 1) % RINGS;
    this.t = Math.max(this.t || 0, t);
  }
  // something heavy falls in: p where, s how hard, about 1 for a man at full speed
  splash(p, t, s = 1) {
    for (let k = 0; k < 6; k++)
      this.add(
        p[0] + (k ? Math.sin(k * 2.4) * 0.7 * s : 0),
        p[2] + (k ? Math.cos(k * 2.4) * 0.7 * s : 0),
        t + k * 0.16,
        s * (1.5 - 0.16 * k),
      );
  }
  // what happened since the last picture: o.wet: places where something hit the water, [x, y, z, how hard], o.me: where the
  // player is
  take(L, o, t) {
    if (o.wet?.length) {
      for (const [x, y, z, k] of o.wet) k > 0.3 ? this.splash([x, y, z], t, k) : this.add(x, z, t, 0.25 + k);
      o.wet.length = 0;
    }
    if (o.me) this.skim(L, o.me, t);
  }
  // somebody flies low over it: the air he pushes down leaves a trail
  skim(L, p, t) {
    const W = L.c.water,
      h = p[1] - W;
    if (t < (this.t || 0) - 20) this.clear();
    if (h > 5 || h < -1 || L.h(p[0], p[2]) > W - 0.3) {
      this.last = null;
      return;
    }
    const l = this.last;
    if (l && Math.hypot(p[0] - l[0], p[2] - l[2]) < 4.5) return;
    this.last = [...p];
    this.add(p[0], p[2], t, 0.55 * (1 - Math.max(h, 0) / 5) ** 1.5);
  }
  clear() {
    this.a.fill(0);
    this.t = 0;
    this.last = null;
  }
  // how many matter now, and the ball that holds them
  live(t) {
    let n = 0,
      x0 = 1e9,
      x1 = -1e9,
      z0 = 1e9,
      z1 = -1e9;
    const a = this.a;
    for (let i = 0; i < RINGS; i++) {
      const e = t - a[i * 4 + 2];
      if (a[i * 4 + 3] > 0 && e < 9 && e > -2) {
        n++;
        x0 = Math.min(x0, a[i * 4]);
        x1 = Math.max(x1, a[i * 4]);
        z0 = Math.min(z0, a[i * 4 + 1]);
        z1 = Math.max(z1, a[i * 4 + 1]);
      }
    }
    return n ? [(x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2 + 16, n] : [0, 0, -1, 0];
  }
}
// ---------- the tiles are worked out
const WAVES_WGSL = /* wgsl */ `
struct U_{tile:vec4f,w:array<vec4f,${WAVES * 3}>};
@group(0) @binding(0) var<uniform> U:U_; @group(0) @binding(1) var a:texture_2d_array<f32>;
@group(0) @binding(2) var o:texture_storage_2d_array<rgba16float,write>;
const T2=6.2831853;
// slope x and z, height, and the square of the slope. water goes round in circles as a wave passes, so the crests are narrow and
// the troughs wide: first how far it is out of place, then the wave where it came from
@compute @workgroup_size(8,8) fn tile(@builtin(global_invocation_id) g:vec3u) {
  let q=(vec2f(g.xy)+.5)/${TILE}.; let L=U.tile[g.z]; let i0=g.z*${WAVES}u; var D=vec2f(0.); var J=vec3f(0.);
  for(var i=0u;i<${WAVES}u;i++) {
    let w=U.w[i0+i]; let m=length(w.xy); let e=w.xy/m; let k=m*T2/L; let th=T2*dot(w.xy,q)+w.w; D+=e*w.z*sin(th);
    J+=w.z*k*cos(th)*vec3f(e.x*e.x,e.x*e.y,e.y*e.y);
  }
  var h=0.; var s=vec2f(0.); let q1=q+D/L;
  for(var i=0u;i<${WAVES}u;i++){let w=U.w[i0+i];let k=w.xy*T2/L;let th=T2*dot(w.xy,q1)+w.w;h+=w.z*cos(th);s-=k*w.z*sin(th);}
  s=vec2f(s.x*(1.+J.x)+s.y*J.y,s.x*J.y+s.y*(1.+J.z)); textureStore(o,g.xy,g.z,vec4f(s,h,dot(s,s)));
}
@compute @workgroup_size(8,8) fn less(@builtin(global_invocation_id) g:vec3u) {
  var v=vec4f(0.); for(var i=0u;i<4u;i++){v+=textureLoad(a,g.xy*2u+vec2u(i&1u,i>>1u),g.z,0);} textureStore(o,g.xy,g.z,v*.25);
}
`;
// ---------- the water is drawn
const SECT = 512,
  NEAR_ = 100,
  FAR_ = 42,
  LAND = 1024,
  SKYW = 1024,
  // corners round the camera, circles close by and further out. sides of the small maps the water mirrors: the land in its light,
  // the sky
  SKYH = 256;
// how wide the far map is, m, whichever it is: the simple one or the finer one of the country outside
const WIDE = /* wgsl */ `const WIDE=${FAR * FCELL}.;
`;
const SEA_WGSL =
  SKY +
  WIDE +
  /* wgsl */ `
// still: how rough each tile is as a whole. tile: how wide the three tiles are, .w the roughness of what is finer than they show.
// wind: where it blows, how fast, .w foam. scat, ext, bed: see SEAS. box: the ball that holds the circles, .w how many there are
struct Sea{tile:vec4f,wind:vec4f,scat:vec4f,ext:vec4f,bed:vec4f,box:vec4f,still:vec4f,rip:array<vec4f,${RINGS}>};
@group(1) @binding(0) var<uniform> Q:Sea; @group(1) @binding(1) var tWv:texture_2d_array<f32>;
@group(1) @binding(2) var tCs:texture_2d<f32>; @group(1) @binding(3) var tDs:texture_depth_2d;
@group(1) @binding(4) var tLd:texture_2d_array<f32>; @group(1) @binding(5) var tSk:texture_2d_array<f32>;
@group(1) @binding(6) var sA:sampler;
fn seaT(k:i32,j:i32)->mat2x2f{let a=array<f32,6>(0.,.21,-.13,.11,.17,-.09)[k*2+j];return mat2x2f(cos(a),sin(a),-sin(a),cos(a));}
fn seaW(j:i32)->f32{return select(1.,1.327,j==1);}
fn seaBed(p:vec2f)->f32{let o=abs(p-SIZE*.5);return select(F.misc.z-lay(p).x,90.,max(o.x,o.y)>WIDE*.5-60.);}
// how strong the wind is here, 0 to about 1.5: gusts that wander over the water, and smooth lanes between them. foot: how wide a
// dot of the picture is there
fn seaGust(p:vec2f,foot:f32)->f32 {
  let t=F.cam.w*Q.wind.z; let w=Q.wind.xy; let u=vec2f(dot(p,w),dot(p,vec2f(-w.y,w.x))); let l=log2(max(foot,.01)*256.);
  let a=textureSampleLevel(tZ,sW,(u-vec2f(t*.7,0.))/vec2f(2300.,1500.),max(l-11.,0.)).r;
  let b=textureSampleLevel(tZ,sW,(u-vec2f(t*.9,0.))/vec2f(610.,330.)+.17*a,max(l-9.,0.)).g;
  let c=textureSampleLevel(tZ,sW,(u-vec2f(t,0.))/vec2f(140.,64.)+.2*b,max(l-7.,0.)).b;
  let lane=smoothstep(.0,.055,abs(textureSampleLevel(tZ,sW,u/vec2f(3100.,1250.)+.06*b+.41,max(l-11.,0.)).a-.52));
  return max(smoothstep(.26,.74,a*.46+b*.36+c*.18)*1.35,.03)*mix(.45,1.,lane);
}
// the land in its light, and how high it stands above the water. two layers: all of it, and the near part finer. st: how wide a
// look
fn seaAt(q:vec2f,st:f32)->vec4f {
  let o=abs(q-SIZE*.5); if(max(o.x,o.y)<SIZE*.5-90.){return textureSampleLevel(tLd,sL,q/SIZE,1,log2(max(st*${LAND}./SIZE,1.)));}
  let v=textureSampleLevel(tLd,sL,(q-FOFF)/(WIDE),0,log2(max(st*${LAND}./(WIDE),1.)));
  return select(v,vec4f(v.rgb,-90.),max(o.x,o.y)>WIDE*.5-60.);
}
// the sky with its clouds, the wider the look the softer. x: round the horizon, y: up, finer near the horizon
fn seaSky(az:vec2f,e:f32,s:f32)->vec3f {
  let l=clamp(log2(max(s*120.,1.)),0.,6.);
  return textureSampleLevel(tSk,sW,vec2f(atan2(az.y,az.x)/6.2831853+.5,
    clamp(sqrt(e/1.5707963),exp2(l)*.5/${SKYH}.,1.-exp2(l)*.5/${SKYH}.)),0,l).rgb;
}
// how much the waves are held back near the shore, more where the land keeps the wind off
fn seaLee(p:vec2f,deep:f32)->f32 {
  let a=seaAt(p-Q.wind.xy*140.,60.).w; let b=seaAt(p-Q.wind.xy*520.,160.).w;
  return mix(.22,1.,smoothstep(.2,26.,deep))*(1.-.62*sat(max(a/42.,b/190.)));
}
struct Wv{@builtin(position) p:vec4f,@location(0) rel:vec3f,@location(1) cp:vec4f,@location(2) pp:vec4f};
@vertex fn vsSea(@builtin(vertex_index) i:u32)->Wv {
  let ring=f32(i/${SECT}u); let a=f32(i%${SECT}u)*6.2831853/${SECT}.; let n=${NEAR_}.; var r=9.*(pow(1.027,min(ring,n))-1.);
  r*=pow(1.21,max(ring-n,0.)); if(ring<1.){r=0.;}
  let g=F.cam.xz+vec2f(cos(a),sin(a))*r; var y=0.; let d=length(vec2f(r,F.cam.y-F.misc.z)); let near=1.-smoothstep(60.,150.,d);
  if(near>0.) {
    let deep=seaBed(g);
    if(deep>-1.) {
      let st=max(r*.0123,(r+9.)*.027); let e=seaGust(g,st); let le=seaLee(g,deep);
      let tn_=smoothstep(.25,.75,textureSampleLevel(tZ,sW,g/163.+.23,0.).g)*1.5708; let two=vec2f(cos(tn_),sin(tn_));
      for(var k=0;k<2;k++) {
        for(var j=0;j<2;j++) {
          let L=Q.tile[k]*seaW(j);
          y+=textureSampleLevel(tWv,sW,seaT(k,j)*g/L+f32(j)*.37,k,max(log2(st*${TILE}./L)+.6,0.)).z*two[j]*seaW(j)*le
            *select(mix(.8,1.1,e),.45+.6*e,k>0);
        }
      }
      y*=near*sat(deep*.7);
    }
  }
  var o:Wv; o.rel=vec3f(g.x,F.misc.z+y,g.y)-F.cam.xyz; o.p=F.vp*vec4f(o.rel,1.); o.cp=F.vpN*vec4f(o.rel,1.);
  o.pp=F.vpP*vec4f(o.rel+F.dcam.xyz,1.); return o;
}
fn seaCdf(x:f32)->f32{return 1./(1.+exp(-1.7*clamp(x,-30.,30.)));}
// what the air adds and takes on the way from there. hz: the sky low down in that direction
fn seaVeil(c:vec3f,hz:vec3f,t:f32)->vec3f{return mix(hz,c,exp(-t*(.000016+F.fog.x*.00022)));}
// the land as the water shows it, worked out once for the small maps: colour from the photo or from height and slope, sun, shade
// and the light of the sky
fn seaLand(q:vec2f,m:f32)->vec4f {
  let h=lay(q).x; let b=nor(q,max(log2(m/CELL),0.)); let n=normalize(vec3f(b.x,sqrt(max(.02,1.-b.x*b.x-b.y*b.y)),b.y));
  var alb:vec3f; let kind=i32(F.misc.y);
  if(kind==3){alb=photoL(q,m);}
  else {
    let z=textureSampleLevel(tZ,sW,q/310.,1.).r; let z3=textureSampleLevel(tZ,sW,q/2300.,0.).r;
    let gm=smoothstep(select(2360.,1110.,kind==2),select(2060.,810.,kind==2),h+(z3-.5)*380.)*smoothstep(.60,.80,n.y+(z-.5)*.2);
    alb=mix(vec3f(.115,.117,.122)*(.7+.6*z),vec3f(.046,.060,.024),gm);
    alb=mix(alb,vec3f(.8,.84,.9),smoothstep(F.misc.w-100.,F.misc.w+200.,h+(z3-.5)*500.)*smoothstep(.58,.68,n.y));
  }
  let sh=shLand(vec3f(q.x,h+3.,q.y)); return vec4f(alb*(sunC(h)*sh*max(dot(n,F.sun.xyz),0.)/PI+ambient(n)*b.z),h-F.misc.z);
}
override LAYER:f32=0.;
@fragment fn fsLd(i:V)->@location(0) vec4f {
  let u=i.p.xy/${LAND}.; return select(seaLand(u*WIDE+FOFF,WIDE/${LAND}.),seaLand(u*SIZE,SIZE/${LAND}.),LAYER>.5);
}
@fragment fn fsSk(i:V)->@location(0) vec4f {
  let a=(i.p.x/${SKYW}.-.5)*6.2831853; let v=i.p.y/${SKYH}.; let e=max(v*v*1.5707963,.004);
  let d=vec3f(cos(a)*cos(e),sin(e),sin(a)*cos(e)); var c=clouds(d,skyL(d),i.p.xy); if(F.sun.w>0.){c=ranges(d,c);}
  return vec4f(min(c,vec3f(60.)),1.);
}
// what the picture already shows of it. depth is even along a line on the picture, so the way there is a straight walk
fn seaSeen(rel:vec3f,r:vec3f,j:f32,hz:vec3f)->vec4f {
  let c0=F.vp*vec4f(rel,1.); let f=dot(F.F.xyz,r); var len=9000.; if(f<0.){len=min(len,(c0.w-.4)/-f);}
  if(len<.3){return vec4f(0.);} let c1=F.vp*vec4f(rel+r*len,1.); let a=c0.xyz/c0.w; let b=c1.xyz/c1.w; let g=b-a;
  // only as far as the edge of the picture
  var m=1.; if(abs(g.x)>1e-6){m=min(m,(sign(g.x)-a.x)/g.x);} if(abs(g.y)>1e-6){m=min(m,(sign(g.y)-a.y)/g.y);} m=max(m,0.);
  let px=length(g.xy*m*F.res.xy)*.5; if(px<1.5){return vec4f(0.);}
  let N=clamp(px*.16,8.,20.); var s0=0.;
  for(var i=0.;i<N;i+=1.) {
    let e=(i+.35+j*.65)/N; let s=m*e*mix(e,1.,.45); let q=a+g*s; let P=vec2i((q.xy*vec2f(.5,-.5)+.5)*F.res.xy);
    let z=textureLoad(tDs,clamp(P,vec2i(0),vec2i(F.res.xy)-1),0);
    if(z>q.z&&z>0.) {
      let w=.12/z; let wr=.12/q.z; let w0=.12/(a.z+g.z*s0);
      if(wr-w<max(abs(wr-w0)*1.3,w*.03)+.3) {
        var lo=s0; var hi=s;
        for(var k=0;k<4;k++) {
          let md=(lo+hi)*.5; let y=a+g*md;
          let zz=textureLoad(tDs,clamp(vec2i((y.xy*vec2f(.5,-.5)+.5)*F.res.xy),vec2i(0),vec2i(F.res.xy)-1),0); if(zz>y.z){hi=md;}
          else{lo=md;}
        }
        let y=a+g*hi; let ed=max(abs(y.x),abs(y.y)); let t=length((.12/y.z-c0.w)/max(abs(f),1e-3));
        return vec4f(seaVeil(min(textureSampleLevel(tCs,sL,y.xy*vec2f(.5,-.5)+.5,0.).rgb,vec3f(60.)),hz,t),1.
          -smoothstep(.86,1.,ed));
      }
    }
    s0=s;
  }
  return vec4f(0.);
}
// everything a rough mirror shows along one bearing: the waves smear it up and down, hardly to the sides. e0: how high it looks,
// s: how far it is smeared. the land hides more and more of the bell curve, the sky has the rest
fn seaMirror(p:vec3f,az:vec2f,e0:f32,s:f32,j:f32,hz:vec3f)->vec3f {
  let b0=seaCdf(-e0/s); var had=b0; var top=0.; var c=vec3f(0.);
  if(e0-3.*s<1.) {
    var c0=vec3f(0.); var t=8.*(1.+.22*j);
    for(var k=0;k<22;k++) {
      let q=seaAt(p.xz+az*t,t*.09); let e=atan2(q.w,t); let c1=q.rgb;
      if(e>top) {
        let a=seaCdf((e-e0)/s); let w=a-had;
        if(w>.002){let f=sat((clamp(e0,top,e)-top)/max(e-top,1e-4));c+=w*seaVeil(select(mix(c0,c1,f),c1,k==0),hz,t);had=a;} top=e;
      }
      if(had>.99){break;} c0=c1; t*=1.38;
    }
  }
  let w=1.-had;
  if(w>.003) {
    let x=(top-e0)/s; let es=clamp(max(e0+s*.4*exp(-.5*x*x)/max(1.-seaCdf(x),.02),top+.1*s),.004,1.55); c+=w*seaSky(az,es,s);
  }
  return c/max(1.-b0,.02);
}
fn seaH(p:vec3f)->vec3f{var q=fract(p*vec3f(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yxx)*q.zyx);}
// single flashes of the sun instead of an even shine: each little piece of water flashes now and then, the likelier the better it
// lies. on average it is as bright as the shine. c: size of a piece
fn seaFlash(p:vec2f,c:f32,P:f32)->f32 {
  let g=floor(p/c); let r=seaH(vec3f(g,floor(c*64.))); let t=F.cam.w*(1.6+1.8*r.y)+r.x*17.; let r2=seaH(vec3f(g+floor(t)*7.,3.));
  let f=fract(t); let o=fract(p/c)-.5-(r2.yz-.5)*.54; let e=max(0.,1.-dot(o,o)*19.);
  return select(0.,e*e*sin(f*PI)*28./max(P,1e-4),r2.x<P);
}
@fragment fn fsSea(i:Wv)->Out {
  let p=i.rel+F.cam.xyz; if(F.misc.y>2.5){let e=abs(p.xz-SIZE*.5);if(max(e.x,e.y)>WIDE*.5-30.){discard;}} let d=length(i.rel);
  let v=-i.rel/d; let vh=normalize(v.xz+vec2f(1e-6)); let vy=max(v.y,.0015); let px=2.*length(F.U.xyz)*F.res.w*d;
  let fa=px/max(vy,.012); let foot=sqrt(px*fa); let dx=vec2f(-vh.y,vh.x)*px; let dy=vh*fa; let j=ign(i.p.xy); let P=vec2i(i.p.xy);
  let deep=seaBed(p.xz); let e=seaGust(p.xz,foot); let le=seaLee(p.xz,deep);
  // the waves here, and how rough the water is between the dots of the picture (rq: mean square of the slope)
  var g=vec2f(0.); var rq=0.; var hh=0.;
  let tn_=smoothstep(.25,.75,textureSampleLevel(tZ,sW,p.xz/163.+.23,max(log2(foot*1.6),0.)).g)*1.5708;
  let two=vec2f(cos(tn_),sin(tn_));
  for(var k=0;k<3;k++) {
    let sf=smoothstep(.024,.007,px/Q.tile[k]); let am=le*select(select(.16+1.08*e,.45+.6*e,k==1),mix(.8,1.1,e),k==0);
    if(sf<=0.){rq+=Q.still[k]*am*am;continue;}
    for(var n=0;n<2;n++) {
      let L=Q.tile[k]*seaW(n); let M=seaT(k,n); let q=textureSampleGrad(tWv,sA,M*p.xz/L+f32(n)*.37,k,M*dx/L,M*dy/L);
      let a2=am*two[n]; g+=(q.xy*M)*a2*sf; rq+=mix(Q.still[k],max(q.w-dot(q.xy,q.xy),0.),sf*sf)*a2*a2; hh+=q.z*a2;
    }
  }
  {let am=le*(.16+1.08*e);rq+=Q.tile.w*am*am+.00012;}
  // circles
  if(Q.box.w>0.&&distance(p.xz,Q.box.xy)<Q.box.z) {
    for(var k=0;k<${RINGS};k++) {
      let c=Q.rip[k]; let t=F.cam.w-c.z;
      if(c.w>0.&&t>0.&&t<9.) {
        let o=p.xz-c.xy; let r=length(o)+1e-3; let x=(r-.25-1.25*t)/(.32+.20*t);
        if(abs(x)<2.6){g+=o/r*c.w*.62*exp(-x*x*1.1)*sin(x*5.4)*exp(-t*.42)*(1./(1.+.35*r))*smoothstep(.05,.3,r);}
      }
    }
  }
  var n=normalize(vec3f(-g.x,1.,-g.y)); var nv=dot(n,v); if(nv<.03){n=normalize(n+v*(.03-nv));nv=dot(n,v);}
  // of small slopes too fine to see, one sees more of those that lean towards the eye
  let s1=sqrt(rq*.5); let tn=sqrt(max(1.-nv*nv,0.))/max(nv,.02); let x=s1*tn; let lean=s1*x/sqrt(1.+x*x/1.56);
  let nl=normalize(n+vec3f(vh.x,0.,vh.y)*lean); var r=reflect(-v,nl); if(r.y<0.){r.y=-r.y*.6;r=normalize(r);}
  let sg=2.*s1*mix(.66,1.,sat(nv*2.))+.002; let e0=asin(clamp(r.y,0.,1.)); let az=normalize(r.xz+vec2f(1e-6));
  let sr=sqrt(rq); let fr=.02+.98*pow(1.-nv,5.*exp(-2.69*sr))/(1.+22.7*pow(sr,1.5));
  let hz=skyL(normalize(vec3f(az.x,.05,az.y)))*.72; var c=seaMirror(p,az,e0,sg,j,hz); let ws=1.-smoothstep(.045,.13,sg);
  if(ws>.02) {
    let j2=ign(i.p.yx+17.); let ga=clamp(sg*sqrt(-2.*log(j2+1e-4))*cos(6.2831853*j),-2.*sg,2.*sg); let e1=max(e0+ga,.0015);
    let q=seaSeen(i.rel,vec3f(az.x*cos(e1),sin(e1),az.y*cos(e1)),j,hz); c=mix(c,q.rgb,q.a*ws);
  }
  // the sun, its shade, and the light that comes back out of the water
  var sh=shLand(vec3f(p.x,p.y+1.,p.z)); if(sh>0.){sh*=shMap(i.rel,vec3f(0.,1.,0.),i.p.xy);} let Es=sunC(p.y);
  let up=amb[2].rgb; let S=F.sun.xyz;
  let deepL=Q.scat.rgb*(Es*S.y*sh*.94/PI+up*.93); var L=deepL; let K=Q.ext.rgb;
  if(deep<34.) {
    // the ground shows through where it is shallow, moved by the way light bends
    let mw=sqrt(1.-(1.-vy*vy)/1.78); let ms=sqrt(1.-(1.-S.y*S.y)/1.78); let sw=sqrt(1.-mw*mw);
    let pb=p.xz-(vh*sw/mw+g*.33)*min(max(deep,0.),9.)*.8; let z2=textureSampleLevel(tZ,sW,pb/83.,1.);
    let z4=textureSampleLevel(tZ,sW,pb/17.,max(log2(foot*15.),0.)); let dp=max(F.misc.z-lay(pb).x,.02)*(.72+.56*z2.r);
    let q=pb/3.1;
    let gr=textureSampleGrad(tD,sW,q,3,dx/3.1,dy/3.1).rgb/max(lum(textureSampleLevel(tD,sW,vec2f(.5),3,9.).rgb),.02);
    let bed=Q.bed.rgb*(.72+.56*z4.g)*mix(vec3f(1.),clamp(gr,vec3f(.3),vec3f(2.)),.7);
    let ca=1.+clamp(-hh*7.,-.5,1.1)*exp(-dp*.3)*exp(-foot*3.); let bl=bed*(Es*S.y*sh*ca/PI*exp(-K*dp/ms)+up*exp(-K*dp*1.25));
    let ex=exp(-K*dp/mw); L=bl*ex+deepL*(1.-ex*exp(-K*dp));
  }
  L=mix(L,c,fr);
  if(sh>0.) {
    let H=normalize(v+S); let zs=-H.xz/H.y; let dl=zs-g; let D=exp(-dot(dl,dl)/rq);
    if(D>.004) {
      let G=1./(1.+.5*x*x/(1.+x)+.5*pow(s1*sqrt(1.-S.y*S.y)/S.y,2.)); let fh=.02+.98*pow(1.-sat(dot(H,v)),5.);
      let shine=D/(PI*rq)*fh*G/(4.*max(max(nv,v.y),.06)*pow(H.y,4.));
      // the eye gets used to the middle of it: there an even shine, held back, towards the rim more and more single flashes, each
      // as bright as the next
      let mean=Es*sh*shine*.55; let held=mean/(1.+lum(mean)/2.3); let sz=log2(clamp(2.2*foot,.04,60.)); let c0=exp2(floor(sz));
      let Pb=clamp(D*1.1,.0015,1.); let rare=smoothstep(.004,.04,D);
      let fl=mix(seaFlash(p.xz,c0,Pb),seaFlash(p.xz,c0*2.,Pb),fract(sz)); let even=mix(.28,.50,smoothstep(.2,1.,Pb));
      L+=held*even+min(held*fl*(1.-even)*rare,vec3f(12.,11.4,10.6));
    }
  }
  // the edge: thin water is clear, a little foam runs along it
  let zb=textureLoad(tDs,P,0);
  if(zb>0.) {
    let ray=1./max(dot(-v,F.F.xyz),.05); let th=(.12/zb*ray-d)*vy;
    let z=textureSampleLevel(tZ,sW,p.xz/7.3+F.cam.w*.013,max(log2(foot*35.),0.)); let wash=.05+.045*sin(F.cam.w*1.1+z.r*9.);
    let fo=Q.wind.w*smoothstep(.13,.02,abs(th-wash-.03))*smoothstep(.42,.62,z.g*.45+z.b*.25
      +textureSampleLevel(tZ,sW,p.xz/1.7-F.cam.w*.02,max(log2(foot*150.),0.)).r*.3);
    L=mix(L,vec3f(.62)*(Es*sh*S.y/PI+up),fo); let al=smoothstep(0.,.11,th-wash*.35);
    if(al<1.){L=mix(textureLoad(tCs,P,0).rgb,L,al);}
  }
  return Out(vec4f(min(L,vec3f(120.)),1.),vel(i.cp,i.pp));
}
`;
// ---------- the parts of it on the card: tiles, a copy of the picture so far, and what is bound for the water
export class Sea {
  static async make(gp, mod, sN, tg, ds, laid) {
    const D = gp.D,
      L = gp.L,
      s = new Sea(),
      BU = GPUBufferUsage,
      TU = GPUTextureUsage,
      V = GPUShaderStage.VERTEX,
      FS = GPUShaderStage.FRAGMENT,
      VF = V | FS,
      look = seaOf(L.c);
    Object.assign(s, { D, gp, look, rings: new Rings(), S: null });
    const lv = 9,
      t = (s.tile = D.createTexture({
        size: [TILE, TILE, 3],
        format: 'rgba16float',
        mipLevelCount: lv,
        usage: TU.STORAGE_BINDING | TU.TEXTURE_BINDING,
      })),
      v = i => t.createView({ dimension: '2d-array', baseMipLevel: i, mipLevelCount: 1 }),
      mW = mod(WAVES_WGSL, 'waves'),
      cp = e => D.createComputePipelineAsync({ layout: 'auto', compute: { module: mW, entryPoint: e } });
    s.ub = D.createBuffer({ size: 16 + WAVES * 48, usage: BU.UNIFORM | BU.COPY_DST });
    D.queue.writeBuffer(s.ub, 0, new Float32Array([...look.tile, 0]));
    s.qa = new Float32Array(28 + RINGS * 4);
    s.qb = D.createBuffer({ size: s.qa.byteLength, usage: BU.UNIFORM | BU.COPY_DST });
    s.qa.set([...look.tile, look.rest, ...look.dir, look.U, look.foam, ...look.scat, 0, ...look.ext, 0, ...look.bed, 0]);
    s.qa.set(look.still, 24);
    // the water binds only what it reads of what is bound for all: a card has room for so many pictures and no more
    const skip = [6, 7, 8, 10, 13, 16, 18, 19, 21, 22, 24],
      some = l => l.filter(e => !skip.includes(e.binding)),
      g0 = D.createBindGroupLayout({ entries: some(gp.kinds) });
    s.bind = () => {
      s.was = gp.bg;
      s.bg = D.createBindGroup({ layout: g0, entries: some(gp.parts) });
    };
    const ar = { viewDimension: '2d-array' };
    s.gl = D.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: VF, buffer: {} },
        { binding: 1, visibility: VF, texture: ar },
        { binding: 2, visibility: FS, texture: {} },
        { binding: 3, visibility: FS, texture: { sampleType: 'depth' } },
        { binding: 4, visibility: VF, texture: ar },
        { binding: 5, visibility: FS, texture: ar },
        { binding: 6, visibility: FS, sampler: {} },
      ],
    });
    const m = mod(SEA_WGSL, 'water'),
      pl = (...l) => D.createPipelineLayout({ bindGroupLayouts: l }),
      mixed = { srcFactor: 'constant', dstFactor: 'one-minus-constant' },
      small = (fs, o) =>
        D.createRenderPipelineAsync({
          label: fs,
          layout: o ? pl(gp.bgl) : pl(gp.bgl, gp.cgl),
          vertex: { module: m, entryPoint: 'vs' },
          fragment: {
            module: m,
            entryPoint: fs,
            targets: [{ format: 'rgba16float', ...(o ? {} : { blend: { color: mixed, alpha: mixed } }) }],
            ...(o ? { constants: o } : {}),
          },
          primitive: { topology: 'triangle-list' },
        });
    let l0, l1;
    [s.kT, s.kL, s.p, s.kS, l0, l1] = await Promise.all([
      cp('tile'),
      cp('less'),
      D.createRenderPipelineAsync({
        label: 'water',
        layout: pl(g0, s.gl),
        vertex: { module: m, entryPoint: 'vsSea' },
        fragment: { module: m, entryPoint: 'fsSea', targets: tg },
        primitive: { topology: 'triangle-list' },
        depthStencil: ds(),
      }),
      small('fsSk'),
      small('fsLd', { LAYER: 0 }),
      small('fsLd', { LAYER: 1 }),
    ]);
    await laid;
    if (gp.gone) throw new Error('No longer wanted.');
    gp.made?.push(t);
    s.bind();
    s.sA = D.createSampler({
      magFilter: 'linear',
      minFilter: 'linear',
      mipmapFilter: 'linear',
      addressModeU: 'repeat',
      addressModeV: 'repeat',
      maxAnisotropy: 4,
    });
    const chain = (t, n) =>
      Array.from({ length: n - 1 }, (_, i) =>
        D.createBindGroup({
          layout: s.kL.getBindGroupLayout(0),
          entries: [
            { binding: 1, resource: t.createView({ dimension: '2d-array', baseMipLevel: i, mipLevelCount: 1 }) },
            { binding: 2, resource: t.createView({ dimension: '2d-array', baseMipLevel: i + 1, mipLevelCount: 1 }) },
          ],
        }),
      );
    s.gT = D.createBindGroup({
      layout: s.kT.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: s.ub } },
        { binding: 2, resource: v(0) },
      ],
    });
    s.gL = chain(t, lv);
    const u = TU.RENDER_ATTACHMENT | TU.STORAGE_BINDING | TU.TEXTURE_BINDING,
      one = (t, z) => t.createView({ dimension: '2d', baseMipLevel: 0, mipLevelCount: 1, baseArrayLayer: z, arrayLayerCount: 1 });
    s.sky = D.createTexture({ size: [SKYW, SKYH, 1], format: 'rgba16float', mipLevelCount: 7, usage: u });
    s.skV = one(s.sky, 0);
    s.gS = chain(s.sky, 7);
    s.land = D.createTexture({ size: [LAND, LAND, 2], format: 'rgba16float', mipLevelCount: 9, usage: u });
    gp.made?.push(s.sky, s.land);
    const cl = chain(s.land, 9);
    s.bake = e => {
      [l0, l1].forEach((p, z) => {
        const k = e.beginRenderPass({ colorAttachments: [{ view: one(s.land, z), loadOp: 'clear', storeOp: 'store' }] });
        k.setPipeline(p);
        k.setBindGroup(0, gp.bg);
        k.draw(3);
        k.end();
      });
      const k = e.beginComputePass();
      k.setPipeline(s.kL);
      s.less(k, cl, LAND, LAND, 2);
      k.end();
    };
    {
      const e = D.createCommandEncoder();
      gp.air(e);
      s.bake(e);
      D.queue.submit([e.finish()]);
    }
    const R = NEAR_ + FAR_,
      ix = new Uint32Array(R * SECT * 6);
    let o = 0;
    for (let r = 0; r < R; r++)
      for (let a = 0; a < SECT; a++) {
        const b = (a + 1) % SECT,
          p = r * SECT;
        if (r) {
          ix[o++] = p + a;
          ix[o++] = p + SECT + a;
          ix[o++] = p + b;
        }
        ix[o++] = p + b;
        ix[o++] = p + SECT + a;
        ix[o++] = p + SECT + b;
      }
    s.n = o;
    s.ib = gp.buf(ix, BU.INDEX);
    return s;
  }
  // before the picture: the waves as they stand now
  step(e, time, o) {
    const { D, qa, gp } = this;
    // the finer country outside has come: other maps from now on, and once it stands there as it stays the small map of the land
    // is made anew
    if (gp.bg !== this.was) {
      this.bind();
      this.stale = true;
    }
    if (this.stale && !(gp.grow > 0 && gp.grow < 1)) {
      this.stale = false;
      this.bake(e);
    }
    this.rings.take(this.gp.L, o, time);
    qa.set(this.rings.live(time), 20);
    qa.set(this.rings.a, 28);
    D.queue.writeBuffer(this.qb, 0, qa);
    D.queue.writeBuffer(this.ub, 16, this.look.at(time));
    // the sky for the mirror. its clouds are worked out with a little chance in every dot: some pictures together make them
    // smooth
    {
      const f = this.seen ? 0.14 : 1,
        k = e.beginRenderPass({ colorAttachments: [{ view: this.skV, loadOp: this.seen ? 'load' : 'clear', storeOp: 'store' }] });
      this.seen = true;
      k.setPipeline(this.kS);
      k.setBlendConstant([f, f, f, f]);
      k.setBindGroup(0, gp.bg);
      k.setBindGroup(1, gp.lumps);
      k.draw(3);
      k.end();
    }
    const k = e.beginComputePass();
    k.setPipeline(this.kT);
    k.setBindGroup(0, this.gT);
    k.dispatchWorkgroups(TILE / 8, TILE / 8, 3);
    k.setPipeline(this.kL);
    this.less(k, this.gL, TILE, TILE, 3);
    this.less(k, this.gS, SKYW, SKYH, 1);
    k.end();
  }
  less(k, G, w, h, n) {
    G.forEach((g, i) => {
      k.setBindGroup(0, g);
      k.dispatchWorkgroups(Math.max(1, w >> (i + 4)), Math.max(1, h >> (i + 4)), n);
    });
  }
  // after everything else: the picture so far is copied, the water mirrors it
  draw(e, S) {
    const D = this.D;
    if (this.S !== S) {
      this.S = S;
      this.old?.forEach(t => t.destroy());
      const TU = GPUTextureUsage,
        u = TU.COPY_DST | TU.TEXTURE_BINDING,
        t = f => D.createTexture({ size: [S.w, S.h], format: f, usage: u }),
        c = t('rgba16float'),
        z = t('depth32float');
      this.old = [c, z];
      this.g = D.createBindGroup({
        layout: this.gl,
        entries: [
          { binding: 0, resource: { buffer: this.qb } },
          { binding: 1, resource: this.tile.createView({ dimension: '2d-array' }) },
          { binding: 2, resource: c.createView() },
          { binding: 3, resource: z.createView() },
          { binding: 4, resource: this.land.createView({ dimension: '2d-array' }) },
          { binding: 5, resource: this.sky.createView({ dimension: '2d-array' }) },
          { binding: 6, resource: this.sA },
        ],
      });
    }
    e.copyTextureToTexture({ texture: S.colT }, { texture: this.old[0] }, [S.w, S.h]);
    e.copyTextureToTexture({ texture: S.depT }, { texture: this.old[1] }, [S.w, S.h]);
    const k = e.beginRenderPass({
      colorAttachments: [S.col, S.vl].map(view => ({ view, loadOp: 'load', storeOp: 'store' })),
      depthStencilAttachment: { view: S.dep, depthLoadOp: 'load', depthStoreOp: 'store' },
    });
    k.setPipeline(this.p);
    k.setBindGroup(0, this.bg);
    k.setBindGroup(1, this.g);
    k.setIndexBuffer(this.ib, 'uint32');
    k.drawIndexed(this.n);
    k.end();
  }
}
// ---------- the same for the headset, WebGL2: no second look at the finished picture, so trees and pilots are not mirrored, only
// the land and the sky. nothing is left to chance per dot, as nothing evens it out afterwards
const FULLV = 'void main(){gl_Position=vec4(float(gl_VertexID&1)*4.-1.,float(gl_VertexID>>1)*4.-1.,0.,1.);}';
const SEAGL = {
  tile: n => ({
    vs: FULLV,
    fs:
      'uniform vec4 w[' +
      n +
      '];uniform vec2 L;out vec4 o;const float T2=6.2831853;void main(){vec2 q=gl_FragCoord.xy/L.y,D=vec2(0.);vec3 J=vec3(0.);for(int i=0;i<' +
      n +
      ';i++){vec4 a=w[i];float m=length(a.xy),k=m*T2/L.x,th=T2*dot(a.xy,q)+a.w;vec2 e=a.xy/m;D+=e*a.z*sin(th);J+=a.z*k*cos(th)*vec3(e.x*e.x,e.x*e.y,e.y*e.y);}float h=0.;vec2 s=vec2(0.);q+=D/L.x;for(int i=0;i<' +
      n +
      ';i++){vec4 a=w[i];float th=T2*dot(a.xy,q)+a.w;h+=a.z*cos(th);s-=a.xy*T2/L.x*a.z*sin(th);}s=vec2(s.x*(1.+J.x)+s.y*J.y,s.x*J.y+s.y*(1.+J.z));o=vec4(s,h,dot(s,s));}',
  }),
  land: {
    vs: FULLV,
    fs:
      GROUND +
      GROW +
      `
uniform vec2 lz; out vec4 o;
void main() {
  vec2 u=gl_FragCoord.xy/lz.y; float near=lz.x,m=(near>.5?SIZE:FAR*FCELL)/lz.y; vec2 q=near>.5?u*SIZE:u*FAR*FCELL+FOFF;
  float h=lay(q).x; vec4 b=norL(q,max(log2(m/CELL),0.)); vec3 n=upN(b.xy),alb;
#if KIND==3
  alb=photo(q,max(log2(m/1.5),0.));
#else
  float z=textureLod(tZ,q/310.,1.).r,z3=textureLod(tZ,q/2300.,0.).r,
    gm=smoothstep(KIND==2?1110.:2360.,KIND==2?810.:2060.,h+(z3-.5)*380.)*smoothstep(.60,.80,n.y+(z-.5)*.2);
  alb=mix(vec3(.115,.117,.122)*(.7+.6*z),vec3(.046,.060,.024),gm);
  alb=mix(alb,vec3(.8,.84,.9),smoothstep(misc.y-100.,misc.y+200.,h+(z3-.5)*500.)*smoothstep(.58,.68,n.y));
#endif
  o=vec4(alb*(sunC(h)*shLand(vec3(q.x,h+3.,q.y))*max(dot(n,sun.xyz),0.)/PI+ambient(n)*b.z),h-misc.x);
}`,
  },
  sea: { vs: null, fs: null },
};
const SEAG = `
uniform vec4 Qt,Qw,Qs,Qe,Qb,Qx,Qr; uniform vec3 eye; uniform vec4 rip[${RINGS}]; uniform sampler2DArray tWv,tLd;
const int NT=LITE==1?2:3;
// (asked one by one: indexing a uniform vec4 by a variable trips over a fault in Chrome's translation for Direct3D)
float side(int k){return k==0?Qt.x:k==1?Qt.y:Qt.z;} float rest(int k){return k==0?Qx.x:k==1?Qx.y:Qx.z;}
mat2 seaT(int k){float a=k==0?0.:k==1?.21:k==2?-.13:k==3?.11:k==4?.17:-.09,c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
vec4 seaAt(vec2 q,float st) {
  vec2 o=abs(q-SIZE*.5); float N=float(textureSize(tLd,0).x),e=max(o.x,o.y);
  if(e<SIZE*.5-90.)return textureLod(tLd,vec3(q/SIZE,1.),log2(max(st*N/SIZE,1.)));
  vec4 v=textureLod(tLd,vec3((q-FOFF)/(FAR*FCELL),0.),log2(max(st*N/(FAR*FCELL),1.))); if(e>FAR*FCELL*.5-60.)v.w=-90.; return v;
}
float seaBed(vec2 p){vec2 o=abs(p-SIZE*.5);return max(o.x,o.y)>FAR*FCELL*.5-60.?90.:misc.x-lay(p).x;}
float seaGust(vec2 p,float foot) {
  float t=cam.w*Qw.z,l=log2(max(foot,.01)*256.); vec2 w=Qw.xy,u=vec2(dot(p,w),dot(p,vec2(-w.y,w.x)));
  float a=textureLod(tZ,(u-vec2(t*.7,0.))/vec2(2300.,1500.),max(l-11.,0.)).r,
    b=textureLod(tZ,(u-vec2(t*.9,0.))/vec2(610.,330.)+.17*a,max(l-9.,0.)).g;
#if LITE==1
  return max(smoothstep(.26,.74,a*.56+b*.44)*1.35,.03);
#else
  float c=textureLod(tZ,(u-vec2(t,0.))/vec2(140.,64.)+.2*b,max(l-7.,0.)).b,
    lane=smoothstep(0.,.055,abs(textureLod(tZ,u/vec2(3100.,1250.)+.06*b+.41,max(l-11.,0.)).a-.52));
  return max(smoothstep(.26,.74,a*.46+b*.36+c*.18)*1.35,.03)*mix(.45,1.,lane);
#endif
}
float seaLee(vec2 p,float deep) {
  float c=mix(.22,1.,smoothstep(.2,26.,deep));
#if LITE==0
  float a=seaAt(p-Qw.xy*140.,60.).w,b=seaAt(p-Qw.xy*520.,160.).w; c*=1.-.62*sat(max(a/42.,b/190.));
#endif
  return c;
}
vec2 seaTwo(vec2 p,float l){float a=smoothstep(.25,.75,textureLod(tZ,p/163.+.23,l).g)*1.5708;return vec2(cos(a),sin(a));}
`;
SEAGL.sea.vs =
  GROUND +
  SEAG +
  `
uniform vec3 net; out vec3 rel; out float s;
void main() {
  float ring=float(gl_VertexID/int(net.x)),a=float(gl_VertexID%int(net.x))*6.2831853/net.x,g0=net.z,r=9.
    *(pow(g0,min(ring,net.y))-1.);
  r*=pow(1.21,max(ring-net.y,0.)); vec2 g=cam.xz+vec2(cos(a),sin(a))*r;
  float y=0.,d=length(vec2(r,cam.y-misc.x)),near=1.-smoothstep(60.,150.,d);
  if(near>0.) {
    float deep=seaBed(g);
    if(deep>-1.) {
      float st=max(r*6.2831853/net.x,(r+9.)*(g0-1.)),e=seaGust(g,st),le=seaLee(g,deep); vec2 two=seaTwo(g,0.);
      for(int k=0;k<2;k++)for(int j=0;j<2;j++) {
        float w=j==1?1.327:1.,L=side(k)*w;
        y+=textureLod(tWv,vec3(seaT(k*2+j)*g/L+float(j)*.37,float(k)),max(log2(st*Qr.y/L)+.6,0.)).z*two[j]*w*le
          *(k==0?mix(.8,1.1,e):.45+.6*e);
      }
      y*=near*sat(deep*.7);
    }
  }
  rel=vec3(g.x,misc.x+y,g.y)-cam.xyz; s=way(rel); gl_Position=vp*vec4(rel,1.);
}`;
SEAGL.sea.fs =
  GROUND +
  GROW +
  SEAG +
  `
in vec3 rel; in float s; out vec4 o;
float seaCdf(float x){return 1./(1.+exp(-1.7*clamp(x,-30.,30.)));}
vec3 seaVeil(vec3 c,vec3 hz,float t){return mix(hz,c,exp(-t*(.000016+fog.x*.00022)));}
vec3 seaMirror(vec3 p,vec2 az,float e0,float s1,vec3 hz) {
  float b0=seaCdf(-e0/s1),had=b0,top=0.; vec3 c=vec3(0.);
  if(e0-3.*s1<1.) {
    vec3 c0=vec3(0.); const int N=LITE==1?7:12; const float G=LITE==1?2.35:1.77; float t=LITE==1?34.:9.;
    for(int k=0;k<N;k++) {
      vec4 q=seaAt(p.xz+az*t,t*(G-1.)*.24); float e=atan(q.w,t);
      if(e>top) {
        float a=seaCdf((e-e0)/s1),w=a-had;
        if(w>.002){float f=sat((clamp(e0,top,e)-top)/max(e-top,1e-4));c+=w*seaVeil(k==0?q.rgb:mix(c0,q.rgb,f),hz,t);had=a;} top=e;
      }
      if(had>.99)break; c0=q.rgb; t*=G;
    }
  }
  float w=1.-had;
  if(w>.003) {
    float x=(top-e0)/s1,es=clamp(max(e0+s1*.4*exp(-.5*x*x)/max(1.-seaCdf(x),.02),top+.1*s1),.004,1.55);
    c+=w*textureLod(tSky,vec3(az.x*cos(es),sin(es),az.y*cos(es)),clamp(log2(max(s1*(LITE==1?360.:960.),1.)),0.,8.)).rgb;
  }
  return c/max(1.-b0,.02);
}
vec3 seaH(vec3 p){vec3 q=fract(p*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yxx)*q.zyx);}
float seaFlash(vec2 p,float c,float P) {
  vec2 g=floor(p/c); vec3 r=seaH(vec3(g,floor(c*64.))); float t=cam.w*(1.6+1.8*r.y)+r.x*17.; vec3 r2=seaH(vec3(g+floor(t)*7.,3.));
  vec2 o=fract(p/c)-.5-(r2.yz-.5)*.54; float e=max(0.,1.-dot(o,o)*19.); return r2.x<P?e*e*sin(fract(t)*PI)*28./max(P,1e-4):0.;
}
void main() {
  vec3 p=rel+cam.xyz,re=rel-eye;
#if KIND==3
  {vec2 e=abs(p.xz-SIZE*.5);if(max(e.x,e.y)>FAR*FCELL*.5-30.)discard;}
#endif
  float d=length(re); vec3 v=-re/d; vec2 vh=normalize(v.xz+1e-6);
  float vy=max(v.y,.0015),px=Qr.x*d,fa=px/max(vy,.012),foot=sqrt(px*fa); vec2 dx=vec2(-vh.y,vh.x)*px,dy=vh*fa; vec2 hs=lay(p.xz);
  float deep=seaBed(p.xz),e=seaGust(p.xz,foot),le=seaLee(p.xz,deep);
  vec2 g=vec2(0.); float rq=0.,hh=0.; vec2 two=seaTwo(p.xz,max(log2(foot*1.6),0.));
  for(int k=0;k<NT;k++) {
    float am=le*(k==0?mix(.8,1.1,e):k==1&&LITE==0?.45+.6*e:.16+1.08*e),sf=smoothstep(.024,.007,px/side(k));
    if(sf<=0.){rq+=rest(k)*am*am;continue;}
    for(int n=0;n<2;n++) {
      float L=side(k)*(n==1?1.327:1.); mat2 M=seaT(k*2+n);
      vec4 q=textureGrad(tWv,vec3(M*p.xz/L+float(n)*.37,float(k)),M*dx/L,M*dy/L); float a2=am*two[n]; g+=(q.xy*M)*a2*sf;
      rq+=mix(rest(k),max(q.w-dot(q.xy,q.xy),0.),sf*sf)*a2*a2; hh+=q.z*a2;
    }
  }
  {float am=le*(.16+1.08*e);rq+=Qt.w*am*am+.00012;}
  if(Qr.w>0.&&distance(p.xz,Qb.xy)<Qb.z)for(int k=0;k<${RINGS};k++) {
    vec4 c=rip[k]; float t=cam.w-c.z;
    if(c.w>0.&&t>0.&&t<9.) {
      vec2 o=p.xz-c.xy; float r=length(o)+1e-3,x=(r-.25-1.25*t)/(.32+.20*t);
      if(abs(x)<2.6)g+=o/r*c.w*.62*exp(-x*x*1.1)*sin(x*5.4)*exp(-t*.42)*(1./(1.+.35*r))*smoothstep(.05,.3,r);
    }
  }
  vec3 n=normalize(vec3(-g.x,1.,-g.y)); float nv=dot(n,v); if(nv<.03){n=normalize(n+v*(.03-nv));nv=dot(n,v);}
  float s1=sqrt(rq*.5),tn=sqrt(max(1.-nv*nv,0.))/max(nv,.02),x=s1*tn,lean=s1*x/sqrt(1.+x*x/1.56);
  vec3 r=reflect(-v,normalize(n+vec3(vh.x,0.,vh.y)*lean)); if(r.y<0.){r.y=-r.y*.6;r=normalize(r);}
  float sg=2.*s1*mix(.66,1.,sat(nv*2.))+.004,e0=asin(clamp(r.y,0.,1.)),sr=sqrt(rq),fr=.02+.98*pow(1.-nv,5.*exp(-2.69*sr))
    /(1.+22.7*pow(sr,1.5));
  vec2 az=normalize(r.xz+1e-6); vec3 hz=skyL(normalize(vec3(az.x,.05,az.y)))*.72,c=seaMirror(p,az,e0,sg,hz);
  float sh=smoothstep(-2.5,4.5,p.y+1.-hs.y)*open(p);
  // the player's shade
  if(me.w>0.) {
    vec3 q=rel-me.xyz; vec2 u=vec2(dot(q,SX.xyz),dot(q,SY.xyz))/3.4+.5;
    if(all(greaterThan(u,vec2(0.)))&&all(lessThan(u,vec2(1.))))sh*=1.-.85*textureLod(tMe,u,1.5).r;
  }
  vec3 Es=sunC(p.y),up=amb[2].rgb,S=sun.xyz,deepL=Qs.rgb*(Es*S.y*sh*.94/PI+up*.93),L=deepL,K=Qe.rgb;
  if(deep<34.) {
    float mw=sqrt(1.-(1.-vy*vy)/1.78),msu=sqrt(1.-(1.-S.y*S.y)/1.78),sw=sqrt(1.-mw*mw);
    vec2 pb=p.xz-(vh*sw/mw+g*.33)*min(max(deep,0.),9.)*.8;
    float dp=max(misc.x-lay(pb).x,.02)*(.72+.56*textureLod(tZ,pb/83.,1.).r),z4=textureLod(tZ,pb/17.,max(log2(foot*15.),0.)).g;
    vec3 gr=textureGrad(tD,vec3(pb/3.1,3.),dx/3.1,dy/3.1).rgb/max(mean(3),.02),bed=Qb.w*vec3(1.,.963,.796)*(.72+.56*z4)
      *mix(vec3(1.),clamp(gr,vec3(.3),vec3(2.)),.7),bl=bed*(Es*S.y*sh*(1.+clamp(-hh*7.,-.5,1.1)*exp(-dp*.3-foot*3.))/PI
      *exp(-K*dp/msu)+up*exp(-K*dp*1.25)),ex=exp(-K*dp/mw);
    L=bl*ex+deepL*(1.-ex*exp(-K*dp));
  }
  L=mix(L,c,fr);
  if(sh>0.) {
    vec3 H=normalize(v+S); vec2 dl=-H.xz/H.y-g; float D=exp(-dot(dl,dl)/rq);
    if(D>.004) {
      float G=1./(1.+.5*x*x/(1.+x)+.5*pow(s1*sqrt(1.-S.y*S.y)/S.y,2.)),fh=.02+.98*pow(1.-sat(dot(H,v)),5.);
      vec3 m=Es*sh*D/(PI*rq)*fh*G/(4.*max(max(nv,v.y),.06)*pow(H.y,4.))*.55,held=m/(1.+lum(m)/2.3);
      float sz=log2(clamp(2.6*foot,.04,60.)),c0=exp2(floor(sz)),Pb=clamp(D*1.1,.0015,1.),
        fl=mix(seaFlash(p.xz,c0,Pb),seaFlash(p.xz,c0*2.,Pb),fract(sz)),even=mix(.35,.55,smoothstep(.2,1.,Pb));
      L+=held*even+min(held*fl*(1.-even)*smoothstep(.004,.04,D),vec3(8.,7.6,7.1));
    }
  }
  // the edge: thin water is clear, a little foam runs along it
  if(deep<.6) {
    vec4 z=textureLod(tZ,p.xz/7.3+cam.w*.013,max(log2(foot*35.),0.));
    float wash=.05+.045*sin(cam.w*1.1+z.r*9.),fo=Qw.w*smoothstep(.13,.02,abs(deep-wash-.03))*smoothstep(.42,.62,z.g*.6+z.b*.4);
    L=mix(L,vec3(.62)*(Es*sh*S.y/PI+up),fo);
#if KIND==3
    vec3 gd=photo(p.xz,1.)*.45;
#else
    vec3 gd=vec3(.07,.066,.055);
#endif
    L=mix(gd*(Es*S.y*sh/PI+up),L,smoothstep(0.,.14,deep-wash*.35));
  }
  vec4 A=air(rel,s); o=vec4(tone(L*A.a+A.rgb),1.);
}`;
export const seaPrograms = e => [SEAGL.tile(e.lite ? 20 : 40), SEAGL.land, SEAGL.sea].map(q => e.prog(q));
export class SeaGL {
  // e: the renderer of the headset. programs first, so that the driver can work on them along with the others
  constructor(e) {
    const g = e.g,
      l = e.lite;
    Object.assign(this, {
      e,
      g,
      rings: new Rings(),
      N: l ? 20 : 40,
      T: l ? 128 : TILE,
      LD: l ? 512 : LAND,
      look: seaOf(e.L.c, l ? 20 : 40, l),
    });
    const n = this.look.tile.length;
    this.n = n;
    const [tile, land, sea] = seaPrograms(e);
    this.p = { tile, land, sea };
    this.net = l ? [112, 44, 1.062] : [320, NEAR_, 1.027];
    const [S, R0] = this.net,
      R = R0 + (l ? 26 : FAR_),
      ix = new Uint32Array(R * S * 6);
    let o = 0;
    for (let r = 0; r < R; r++)
      for (let a = 0; a < S; a++) {
        const b = (a + 1) % S,
          p = r * S;
        if (r) {
          ix[o++] = p + a;
          ix[o++] = p + S + a;
          ix[o++] = p + b;
        }
        ix[o++] = p + b;
        ix[o++] = p + S + a;
        ix[o++] = p + S + b;
      }
    this.count = o;
    this.ib = e.buf(ix.subarray(0, o), 1);
  }
  // the small map of the land in its light, once
  ready() {
    const { e, g, T, LD } = this,
      A2 = g.TEXTURE_2D_ARRAY;
    this.tile = e.tex(A2, g.RGBA16F, T, T, { n: this.n, mips: Math.log2(T) + 1, wrap: 1, an: e.lite ? 2 : 4 });
    this.land = e.tex(A2, g.RGBA16F, LD, LD, { n: 2, mips: Math.log2(LD) + 1 });
    const p = this.p.land;
    g.useProgram(p);
    g.disable(g.BLEND);
    g.disable(g.DEPTH_TEST);
    for (const z of [0, 1]) {
      e.into(this.land, { layer: z });
      g.viewport(0, 0, LD, LD);
      g.uniform2f(p.u('lz'), z, LD);
      g.drawArrays(g.TRIANGLES, 0, 3);
    }
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.activeTexture(g.TEXTURE15);
    g.bindTexture(A2, this.land);
    g.generateMipmap(A2);
    const q = this.p.sea,
      k = this.look;
    g.useProgram(q);
    const f = (n, ...a) => g.uniform4f(q.u(n), ...a),
      z = a => [...a, 0, 0].slice(0, 3);
    f('Qt', ...z(k.tile), k.rest);
    f('Qw', ...k.dir, k.U, k.foam);
    f('Qs', ...k.scat, 0);
    f('Qe', ...k.ext, 0);
    f('Qx', ...z(k.still), 0);
    g.uniform3f(q.u('net'), ...this.net);
    g.uniform1i(q.u('tWv'), 8);
    g.uniform1i(q.u('tLd'), 9);
  }
  step(time, o) {
    const { e, g, T, N } = this,
      A2 = g.TEXTURE_2D_ARRAY,
      p = this.p.tile,
      w = this.look.at(time);
    this.rings.take(e.L, o, time);
    g.useProgram(p);
    g.disable(g.DEPTH_TEST);
    for (let z = 0; z < this.n; z++) {
      e.into(this.tile, { layer: z });
      g.viewport(0, 0, T, T);
      g.uniform4fv(p.u('w[0]'), w, z * N * 4, N * 4);
      g.uniform2f(p.u('L'), this.look.tile[z], T);
      g.drawArrays(g.TRIANGLES, 0, 3);
    }
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.activeTexture(g.TEXTURE15);
    g.bindTexture(A2, this.tile);
    g.generateMipmap(A2);
    this.box = this.rings.live(time);
  }
  draw(q, half) {
    const { e, g } = this,
      A2 = g.TEXTURE_2D_ARRAY,
      p = this.p.sea,
      b = this.box;
    g.useProgram(p);
    g.activeTexture(g.TEXTURE8);
    g.bindTexture(A2, this.tile);
    g.activeTexture(g.TEXTURE9);
    g.bindTexture(A2, this.land);
    g.uniform4f(p.u('Qr'), (2 * half[1]) / q.h, this.T, 0, b[3]);
    g.uniform4f(p.u('Qb'), b[0], b[1], b[2], this.look.bed[0]);
    if (b[3]) g.uniform4fv(p.u('rip[0]'), this.rings.a);
    g.uniform3fv(p.u('eye'), eyeOf(q.vp));
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, this.ib);
    g.drawElements(g.TRIANGLES, this.count, g.UNSIGNED_INT, 0);
    for (const k of [8, 9]) {
      const u = e.units[k];
      g.activeTexture(g.TEXTURE0 + k);
      if (u) g.bindTexture(u[1], u[0]);
    }
  }
}
// where the eye itself is, from its matrix: the one point that is neither left nor right, up nor down, near nor far (x, y and w
// are 0 there)
const eyeOf = m => {
  const r = i => [m[i], m[i + 4], m[i + 8]],
    [a, b, c] = [r(0), r(1), r(3)],
    d = [-m[12], -m[13], -m[15]],
    x = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
    bc = x(b, c),
    ca = x(c, a),
    ab = x(a, b),
    k = 1 / (a[0] * bc[0] + a[1] * bc[1] + a[2] * bc[2]);
  return [0, 1, 2].map(i => (d[0] * bc[i] + d[1] * ca[i] + d[2] * ab[i]) * k);
};
