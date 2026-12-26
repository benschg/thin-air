// Where the parachute lies on the ground no grass is drawn, or it would stick through the cloth. A map of 64 by 64 squares with
// one bit for each: cloth.js fills it in, the grass in both kinds of picture asks it.
import { NU, NV } from './canopy.js';
export const KEYS = 16,
  ROOM = (NU * NV + KEYS) * 4,
  LAID = 64,
  WORDS = 4 + (LAID * LAID) / 32;
// the map lies behind the points and colours of the parachute (Ch in chute.js), at this place, in bytes. m: its corner x z, how
// wide a square is, does anything lie there
export const LAID_AT = ROOM * 8 + 160;
export const UNDER = /* wgsl */ `
struct Laid{no:array<vec4f,${ROOM / 2 + 10}>,m:vec4f,b:array<vec4u,${(LAID * LAID) / 128}>};
@group(1) @binding(0) var<storage,read> Y:Laid;
fn under(g:vec2f)->bool {
  if(Y.m.w<.5){return false;} let q=vec2i(floor((g-Y.m.xy)/Y.m.z)); if(min(q.x,q.y)<0||max(q.x,q.y)>=${LAID}){return false;}
  let i=u32(q.y*${LAID}+q.x); return ((Y.b[i/128u][(i/32u)%4u]>>(i%32u))&1u)==1u;
}
`;
// WebGL2: in the rows below the points, sixteen bits to a number
export const ROWS_GL = Math.ceil((LAID * LAID) / 64 / NU),
  UNDER_GL = `
uniform vec4 laid;
bool under(vec2 g) {
  if(laid.w<.5)return false; ivec2 q=ivec2(floor((g-laid.xy)/laid.z)); if(min(q.x,q.y)<0||max(q.x,q.y)>=${LAID})return false;
  int i=q.y*${LAID}+q.x,w=i/16,t=w/4; return((int(texelFetch(tX,ivec2(t%${NU},${NV + 2}+t/${NU}),0)[w%4]+.5)>>(i%16))&1)==1;
}
`;
