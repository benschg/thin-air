// The natural arches for headsets, WebGL2: the same rock as in archlook.js. The light comes with the corners, so a headset on its
// own has little left to work out; LITE leaves out the turning of the pictures and the relief close by.
import { GROUND, NOISE } from './glsl.js';
import { HEX } from './rich.js';
import { CORNER } from './arch.js';
// what a corner is made of: number, how many, of which kind, from which byte on
export const corners = g => [
  [0, 4, g.UNSIGNED_SHORT, 0],
  [1, 4, g.BYTE, 8],
  [2, 4, g.UNSIGNED_BYTE, 12],
];
export { CORNER };
export const ARCH_GL = {
  // put: place and turn, then the box: where it begins, how large (PUT in arch.js)
  vs:
    GROUND +
    `
layout(location=0) in vec4 q_; layout(location=1) in vec4 n_; layout(location=2) in vec4 l_; uniform vec4 put[3];
out vec3 rel,N; out vec4 li,A; out vec2 s; out float hol;
void main() {
  vec3 q=put[1].xyz+q_.xyz*put[2].xyz; float c=cos(put[0].w),e=sin(put[0].w);
  rel=vec3(q.x*c-q.z*e,q.y,q.x*e+q.z*c)+(put[0].xyz-cam.xyz); N=vec3(n_.x*c-n_.z*e,n_.y,n_.x*e+n_.z*c); li=l_; vec3 p=rel+cam.xyz;
  s=vec2(shLand(p+N*.8+vec3(0.,.9,0.)),q_.w*8.-1.); hol=norL(p.xz,1.).w*2.-1.; A=air(rel,s.x); gl_Position=vp*vec4(rel,1.);
}`,
  fs:
    GROUND +
    NOISE +
    `
#if LITE==0
` +
    HEX +
    `
#else
vec4 hn(vec2 p,float l){return texture(tZ,p);}
#endif
in vec3 rel,N; in vec4 li,A; in vec2 s; in float hol; out vec4 o; vec3 dx,dy,p;
void pic(int l,vec2 u,vec2 a,vec2 b,float turn,out vec3 c,out vec3 g) {
#if LITE==1
  vec3 q=vec3(u,float(l)); c=textureGrad(tD,q,a,b).rgb; g=vec3(textureGrad(tDn,q,a,b).rg*2.-1.,1.);
#else
  // a picture in pieces, each turned and moved by itself, so that nothing comes twice (hx in rich.js)
  ivec2 I; int kk; vec3 w; hexes(u*1.25,I,kk,w); w=w*w*w*w*w; w/=w.x+w.y+w.z; c=vec3(0.); g=c; float W=0.;
  for(int k=0;k<3*ONE;k++) {
    float wk=k==0?w.x:k==1?w.y:w.z;
    if(wk>.02) {
      vec4 h=h4(hexId(I,kk,k),l+9); float t=(h.x-.5)*6.2831853*turn,C=cos(t),S=sin(t); mat2 R=mat2(C,S,-S,C);
      vec3 q=vec3(R*u+h.zw*7.,float(l)); vec2 gx=R*a,gy=R*b; vec4 m=textureGrad(tDn,q,gx,gy); vec2 e=vec2(m.r*2.-1.,1.-m.g*2.)*R;
      float x=wk*(.15+m.b*m.b); c+=x*textureGrad(tD,q,gx,gy).rgb*(.86+.28*fract(h.x*17.)); g+=x*vec3(e.x,-e.y,m.b); W+=x;
    }
  }
  c/=W; g/=W;
#endif
}
// from three sides
void tri(int l,vec3 n,float s,out vec3 c,out vec3 g) {
  float k=smoothstep(.62,.80,abs(n.y)),w=smoothstep(.36,.64,abs(n.x)/(abs(n.x)+abs(n.z)+1e-5)); vec3 a,b; c=vec3(0.); g=c;
  if(k<.99) {
    if(w>.01){pic(l,vec2(p.z,-p.y)/s,vec2(dx.z,-dx.y)/s,vec2(dy.z,-dy.y)/s,0.,a,b);c+=w*a;g+=w*vec3(0.,b.y,b.x);}
    if(w<.99){pic(l,vec2(p.x,-p.y)/s+.37,vec2(dx.x,-dx.y)/s,vec2(dy.x,-dy.y)/s,0.,a,b);c+=(1.-w)*a;g+=(1.-w)*vec3(b.xy,0.);}
  }
  if(k>.01){pic(l,p.xz/s,dx.xz/s,dy.xz/s,1.,a,b);c=mix(c,a,k);g=mix(g,vec3(b.x,0.,-b.y),k);}
}
void main() {
  if(s.y<-.3)discard; p=rel+cam.xyz; dx=dFdx(rel); dy=dFdy(rel); float d=length(rel),foot=max(length(dx),length(dy)); vec3 v=-rel/d;
  vec3 n0=normalize(N),n=n0,c,g,c2,g2,alb,pn; float ao=li.x,fresh=li.w,det=1.-smoothstep(25.,120.,d),far=smoothstep(60.,420.,d),ro=.9;
  vec4 zz=hn(p.xz/310.,0.),z2=hn(p.xz/47.,clamp(log2(foot*5.),0.,8.)); float low=1.-smoothstep(.5,6.5,s.y);
  float steep=1.-smoothstep(.62,.86,n0.y+(z2.r-.5)*.22);
#if LITE==0
  float cls=1.-smoothstep(14.,60.,d);
  if(cls>0.) {
    vec4 a=vnd(p*vec3(1.1,2.3,1.1)),b=vnd(p*vec3(3.1,5.3,3.1)+7.); vec3 e=a.yzw*vec3(1.1,2.3,1.1)*.16+b.yzw*vec3(3.1,5.3,3.1)*.05;
    n=normalize(n-(e-dot(e,n)*n)*cls); ao*=1.+(a.x*.6+b.x*.4-.5)*.5*cls;
  }
#endif
  // rock as in LAND, so that nobody sees where the wall ends and the arch begins
  tri(0,n0,KIND==1?17.:21.,c,g); tri(0,n0,KIND==1?96.:133.,c2,g2); float q=lum(c2)/mean(0); c*=.45+.55*q; pn=g*mix(1.35,.8,far)+g2;
  if(det>0.){vec3 c3,g3;tri(4,n0,3.1,c3,g3);c*=mix(1.,lum(c3)/mean(4),.6*det);pn+=g3*.8*det;}
#if KIND==1
  float run=dot(p.xz,vec2(1.,.6)),y=p.y+(texture(tZ,p.xz/310.).r-.5)*16.; float a=texture(tZ,vec2(.13,y/170.)).r,e=texture(tZ,vec2(.71,y/41.)).g;
  vec3 bc=mix(vec3(.60,.235,.105),vec3(.80,.53,.33),smoothstep(.45,.72,a)); bc=mix(bc,vec3(.33,.125,.075),smoothstep(.56,.78,e)*.75);
  c=mix(c,bc*(.35+1.7*lum(c)),.72);
  // each bed was once a dune: fine layers that lean, another way in every bed
  {
    float u=(y+(z2.b-.5)*3.)/4.3,h=h3(ivec3(int(floor(u)),5,31)),l=clamp(log2(foot*49.),0.,8.);
    vec2 m=textureLod(tZ,vec2(h*7.+run/190.,(run*(h-.5)*1.1+y+(z2.b-.5)*2.)/5.2),l).ba-.5;
    c*=1.+(m.x*.55+m.y*.35)*(1.-smoothstep(.12,.7,foot))*steep;
  }
  // bright where it broke off, dark where water has run down for ages
  c=mix(c,mix(vec3(lum(c)),c,1.12)*vec3(1.38,1.22,1.12),fresh*.75);
  float ru=run+(z2.a-.5)*5.; vec4 s1=hn(vec2(ru/9.7,p.y/130.),clamp(log2(foot*27.),0.,8.)),
    s2=hn(vec2(ru/2.6+.4,p.y/47.),clamp(log2(foot*99.),0.,8.)),wt=hn(vec2(run/83.,p.y/61.+.3),0.);
  float vr=smoothstep(.50,.74,s1.r*.55+s2.g*.33+(wt.b-.5)*.95+.10)*(1.-.92*fresh)*smoothstep(.72,.30,n0.y)*smoothstep(-.75,-.2,n0.y);
  c=mix(c,vec3(.105,.052,.038)*(.50+1.9*lum(c)),vr*.68); ro=mix(ro,.6,vr*.5); alb=c;
  if(steep<1.) {
    vec3 a,b,ga,gb; pic(1,p.xz/17.,dx.xz/17.,dy.xz/17.,1.,a,ga); pic(2,p.xz/23.,dx.xz/23.,dy.xz/23.,1.,b,gb);
    float mac=zz.r*.5+z2.g*.2+zz.b*.3; a=mix(a*vec3(1.12,.72,.50),b*vec3(1.45,.95,.66),smoothstep(.40,.65,mac));
    // on the rock itself only what the wind leaves in the hollows
    float w=(1.-steep)*mix(.35+.65*smoothstep(.35,.6,z2.a),1.,smoothstep(3.,.5,s.y)); alb=mix(alb,a,w); ga=mix(ga,gb,.5);
    pn=mix(pn,vec3(ga.x,0.,-ga.y)*.85,w);
  }
  const vec3 back=vec3(.36,.20,.12),damp=vec3(.62,.53,.49); const float turn=.20,lean=.8; float thin=0.;
#else
  float mac=zz.r*.5+z2.g*.2+zz.b*.3; alb=mix(vec3(lum(c)),c,.55)*tint.rgb*vec3(.33,.34,.36)*(.72+.56*mac); alb*=1.+.35*fresh;
  // gneiss: light and dark ribbons, folded
  float run=dot(p.xz,vec2(1.16,-.15)),y=p.y+dot(p.xz,vec2(.36,-.22))+(z2.g-.5)*7.;
  float rib=textureLod(tZ,vec2(run/230.,y/23.),clamp(log2(foot*11.),0.,8.)).r,fin=textureLod(tZ,vec2(run/60.,y/3.4),clamp(log2(foot*75.),0.,8.)).g;
  alb*=mix(1.,.62+.8*smoothstep(.3,.7,rib)+.5*(fin-.5)*(1.-smoothstep(.05,.4,foot)),.8*steep+.2);
  float moss=smoothstep(.22,.66,n0.y+(z2.b-.5)*.7+(fin-.5)*.35+(LITE==0?.26*low:0.))*(1.-.7*fresh);
  vec3 green=mix(vec3(.046,.058,.022),vec3(.098,.090,.044),smoothstep(.4,.65,z2.a))*(.5+1.1*hn(p.xz/3.1,clamp(log2(foot*80.),0.,8.)).r);
  alb=mix(alb,green*(.45+.55*clamp(lum(c)/mean(0),.3,2.)),moss*.80); pn*=1.-moss*.6; float thin=moss;
  const vec3 back=vec3(.15,.15,.12),damp=vec3(.50,.58,.54); const float turn=.030,lean=.6;
#endif
  // hollows are dark and moist, as in LAND. the closer to the ground, the more the rock is like the wall it grows out of
  float up=hol*mix(.45,1.,low); alb*=mix(vec3(1.),up>0.?vec3(1.42,1.35,1.22):damp,abs(up));
  ao=pow(max(ao,0.),mix(1.1,1.35,low))*(1.+.35*min(up,0.)); n=normalize(n+pn*.8); n=normalize(vec3(n.x*1.5,n.y,n.z*1.5));
  float nl=dot(n,sun.xyz),sh=s.x*li.y*smoothstep(-.10,.12,dot(n0,sun.xyz)+.04);
  if(sh>0.&&me.w>0.) {
    vec3 q=rel-me.xyz; float t=-dot(q,sun.xyz); vec2 u=vec2(dot(q,SX.xyz),dot(q,SY.xyz))/me.w*.5+.5;
    if(t>0.&&t<160.&&all(greaterThan(u,vec2(0.)))&&all(lessThan(u,vec2(1.))))sh*=1.
      -textureLod(tMe,u,clamp(log2(t*.0093*.5*float(textureSize(tMe,0).x)/me.w),0.,6.)).r;
  }
  vec3 Es=sunC(p.y),L=alb*(Es*sh*max(nl,0.)/PI+ambient(n)*vec3(.80,.86,.96)*ao);
  // light that comes back from the ground and the walls in the sun, and what is left of it after a second turn
  L+=alb*back*(Es*li.z*.8/PI*(.75+.25*dot(n,n0))+ambient(vec3(0.,1.,0.))*(1.-li.x)*.42);
  L+=alb*Es*tint.rgb*turn*(1.-sh)*ao*sat(lean-dot(n,sun.xyz))*.8;
  L+=alb*Es*sh*thin*.09*pow(sat(dot(-v,sun.xyz)*.5+.5),3.)*vec3(1.2,1.05,.4);
  if(sh>0.&&d<900.) {
    vec3 h=normalize(v+sun.xyz); float a=ro*ro,nh=sat(dot(n,h)),k=nh*nh*(a*a-1.)+1.;
    L+=Es*sh*a*a/(PI*k*k)*.25*(.035+.965*pow(1.-sat(dot(h,v)),5.))*sat(nl);
  }
  // where it grows out of the ground it lets the ground show through
  o=vec4(tone(L*A.a+A.rgb),smoothstep(-.1,.5,s.y));
}`,
};
// its shade on the ground, into the picture with the shade of the trees. box: where it lies and how large it is, m
export const CAST_GL = {
  vs: `uniform vec4 box; out vec2 u;
void main(){u=vec2(gl_VertexID&1,gl_VertexID>>1);gl_Position=vec4((box.xy+u*box.zw)/SIZE*2.-1.,0.,1.);}`,
  fs: `in vec2 u; out vec4 o; void main(){o=vec4(texture(tX,u).r);}`,
};
