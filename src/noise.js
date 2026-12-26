// Value noise on an integer hash, so the graphics card (see NOISE_WGSL) and the flight model feel the very same bumps on the
// rock.
import { sst } from './math.js';
const h3 = (x, y, z) => {
  let h = (Math.imul(x, 0x8da6b343) ^ Math.imul(y, 0xd8163841) ^ Math.imul(z, 0xcb1ab31f)) | 0;
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 8) / 16777216;
};
export const vn3 = (x, y, z) => {
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z);
  let u = x - i,
    v = y - j,
    w = z - k;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  w = w * w * (3 - 2 * w);
  const a = h3(i, j, k),
    b = h3(i + 1, j, k),
    c = h3(i, j + 1, k),
    d = h3(i + 1, j + 1, k),
    e = h3(i, j, k + 1),
    f = h3(i + 1, j, k + 1),
    g = h3(i, j + 1, k + 1),
    h = h3(i + 1, j + 1, k + 1);
  const p = a + (b - a) * u,
    q = c + (d - c) * u,
    r = e + (f - e) * u,
    s = g + (h - g) * u,
    m = p + (q - p) * v,
    n = r + (s - r) * v;
  return m + (n - m) * w;
};
// how far the rock stands out from the plain height map, in metres along the normal. ny: how flat the ground is, k: how much of
// it is left to chance
export const bump = (x, y, z, ny, k = 1) => {
  const a = k * (0.18 + 1.9 * sst(0.82, 0.52, ny));
  return a * (vn3(x / 13, y / 13, z / 13) * 0.62 + vn3(x / 5.3 + 7, y / 5.3, z / 5.3) * 0.38 - 0.5) * 2;
};
export const NOISE_WGSL = /* wgsl */ `
fn h3(p:vec3i)->f32 {
  var h=(p.x*bitcast<i32>(0x8da6b343u))^(p.y*bitcast<i32>(0xd8163841u))^(p.z*bitcast<i32>(0xcb1ab31fu));
  h=(h^bitcast<i32>(bitcast<u32>(h)>>13u))*0x5bd1e995; h=h^bitcast<i32>(bitcast<u32>(h)>>15u);
  return f32(bitcast<u32>(h)>>8u)/16777216.;
}
// value and gradient
fn vnd(x:vec3f)->vec4f {
  let i=vec3i(floor(x)); let f=fract(x); let u=f*f*(3.-2.*f); let du=6.*f*(1.-f);
  let a=h3(i); let b=h3(i+vec3i(1,0,0)); let c=h3(i+vec3i(0,1,0)); let d=h3(i+vec3i(1,1,0)); let e=h3(i+vec3i(0,0,1));
  let g=h3(i+vec3i(1,0,1)); let h=h3(i+vec3i(0,1,1)); let k=h3(i+vec3i(1,1,1));
  let k0=a; let k1=b-a; let k2=c-a; let k3=e-a; let k4=a-b-c+d; let k5=a-c-e+h; let k6=a-b-e+g; let k7=-a+b+c-d+e-g-h+k;
  return vec4f(k0+k1*u.x+k2*u.y+k3*u.z+k4*u.x*u.y+k5*u.y*u.z+k6*u.z*u.x+k7*u.x*u.y*u.z,du
    *vec3f(k1+k4*u.y+k6*u.z+k7*u.y*u.z,k2+k5*u.z+k4*u.x+k7*u.z*u.x,k3+k6*u.x+k5*u.y+k7*u.x*u.y));
}
fn bumpAmp(ny:f32)->f32{return ROUGH*(.18+1.9*(1.-smoothstep(.52,.82,ny)));}
fn bump4(p:vec3f,ny:f32)->vec4f {
  let a=vnd(p/13.); let b=vnd(vec3f(p.x/5.3+7.,p.y/5.3,p.z/5.3));
  return bumpAmp(ny)*vec4f((a.x*.62+b.x*.38-.5)*2.,(a.yzw*.62/13.+b.yzw*.38/5.3)*2.);
}
`;
