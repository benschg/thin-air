// What a headset shows when a PC draws for it, never on the headset's own chip: ground that does not come back, walls in beds,
// kinds of meadow, woods crown by crown, banks of cloud. The same as in wgsl.js. The clouds of the sky are painted once, so both
// get them.
// ONE is always 1, but the compiler cannot know that: a loop up to a multiple of it stays a loop. Written out in full, all of
// this took it up to twenty seconds
export const HEX = `
uniform int ONE;
vec3 m3(int l){return max(textureLod(tD,vec3(.5,.5,float(l)),9.).rgb,vec3(.02));}
void hexes(vec2 uv,out ivec2 v,out int k,out vec3 w) {
  vec2 q=vec2(uv.x-.57735027*uv.y,1.15470054*uv.y),i=floor(q),f=q-i; float z=1.-f.x-f.y,s=step(0.,-z),t=2.*s-1.; v=ivec2(i);
  k=int(s); w=vec3(-z*t,s-f.y*t,s-f.x*t);
}
ivec2 hexId(ivec2 v,int k,int i){return v+ivec2(i==2?1-k:k,i==1?1-k:k);}
vec4 h4(ivec2 v,int l) {
  vec4 q=fract(vec4(v.xyxy+ivec4(l*37,l*17,l*37,l*17))*vec4(.1031,.1030,.0973,.1099)); q+=dot(q,q.wzxy+33.33);
  return fract((q.xxyz+q.yzzw)*q.zywx);
}
vec2 h2(ivec2 v){vec3 q=fract(vec3(v.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec4 hn(vec2 p,float l) {
  ivec2 v; int k; vec3 w; hexes(p*2.,v,k,w); w=w*w*w; w/=w.x+w.y+w.z;
  return (w.x*textureLod(tZ,p+h2(hexId(v,k,0)),l)+w.y*textureLod(tZ,p+h2(hexId(v,k,1)),l)+w.z*textureLod(tZ,p+h2(hexId(v,k,2)),l)
    -.5)/sqrt(dot(w,w))+.5;
}
`;
export const SWARD =
  HEX +
  `
struct Sward{float dry,lush,hay,herb,heath,bare;};
Sward sward(vec3 p,vec3 n,float open,vec3 c,vec2 e) {
  vec2 g=p.xz+e; vec4 a=hn(g/97.,0.),b=hn(g/37.+.4,0.);
  float sunny=dot(n.xz,normalize(sun.xz))*.45+n.z*.55,hol=sat((.95-open)*2.6),ye=c.r/max(c.g,.01)-.93; Sward o;
  o.dry=smoothstep(.10,.30,sunny*.75+(a.r-.5)*1.1+(b.g-.5)*.5+ye*1.3-hol*.5+.02);
  o.lush=smoothstep(.10,.30,hol*.8-sunny*.35+(a.g-.5)*1.1+(b.r-.5)*.5-ye*1.2)*(1.-o.dry);
  o.hay=smoothstep(.06,.16,(a.b-.5)*1.1+(b.b-.5)*.6)*smoothstep(.87,.94,n.y)*(1.-smoothstep(1250.,1750.,p.y))*(1.-o.lush*.7);
  o.herb=smoothstep(.02,.16,(b.a-.5)*1.1+(a.a-.5)*.6)*smoothstep(700.,1500.,p.y)*(1.-o.hay);
  o.heath=smoothstep(.06,.20,(a.a-.5)*1.1+(b.g-.5)*.7-sunny*.25)*smoothstep(1000.,1450.,p.y)*(1.-smoothstep(2050.,2400.,p.y))
    *smoothstep(.60,.76,n.y)*(1.-o.hay);
  o.bare=smoothstep(.17,.27,(b.r-.5)*1.1+(a.b-.5)*.4+(.86-n.y)*.5)*(1.-o.lush)*(1.-o.hay); return o;
}
vec3 tinted(vec3 c,Sward s) {
  float l=lum(c); vec3 o=c*vec3(.86,1.,.94); o=mix(o,mix(vec3(l),c,.7)*vec3(1.26,1.04,.64)*1.10,s.dry*.72);
  o=mix(o,c*vec3(.58,.84,.56),s.lush*.72); o=mix(o,l*vec3(1.16,1.14,.58)*1.02,s.hay*.55);
  o=mix(o,mix(vec3(l),c,.8)*vec3(.80,.84,.72)*.80,s.heath*.55); return mix(o,vec3(.115,.090,.060)*(.5+l*4.),s.bare*.55);
}
`;
const TILE = `
struct Hx{vec3 c,n;};
Hx hx(int l,vec2 uv,vec2 dx,vec2 dy,float turn,float K) {
  ivec2 I; int kk; vec3 w; hexes(uv*K,I,kk,w); w=w*w*w*w*w; w/=w.x+w.y+w.z; Hx o=Hx(vec3(0.),vec3(0.)); float W=0.;
  // some pictures lean as a whole. turned another way in every cell, that would show as a honeycomb in low light
  vec2 lean=textureLod(tDn,vec3(.5,.5,float(l)),12.).rg;
  for(int k=0;k<3*ONE;k++) {
    float wk=k==0?w.x:k==1?w.y:w.z;
    if(wk>.02) {
      ivec2 id=hexId(I,kk,k); vec4 h=h4(id,l+9); float a=(h.x-.5)*6.2831853*turn,c=cos(a),s=sin(a); mat2 R=mat2(c,s,-s,c);
      vec2 m=vec2(h.y>.5?-1.:1.,1.),v=vec2(id),ce=vec2(v.x+.5*v.y,.8660254*v.y)/K;
      vec3 t=vec3(R*(m*(uv-ce))+h.zw*7.,float(l)); vec2 gx=R*(m*dx),gy=R*(m*dy); vec3 C=textureGrad(tD,t,gx,gy).rgb;
      vec4 q=textureGrad(tDn,t,gx,gy); vec2 e=vec2(q.r-lean.r,lean.g-q.g)*2.,g=m*(e*R); float u=wk*(.15+q.b*q.b);
      o.c+=u*C*(.86+.28*fract(h.x*17.)); o.n+=u*vec3(g.x,-g.y,q.b); W+=u;
    }
  }
  o.c/=W; o.n/=W; return o;
}
`,
  GROUNDS =
    TILE +
    `
vec3 photoM(vec2 p,float m){return photo(p,max(-PB,log2(m/1.5)));}
// how much of the ground out there is wood, 0..1. the one place that decides it
#if RINGED
float woods(vec3 p){return outer(p.xz).x;}
#else
float woods(vec3 p) {
  vec3 c=photoM(p.xz,24.); float l=lum(c); return smoothstep(.115,.070,l)*smoothstep(-.02,.10,(c.g-max(c.r*.92,c.b))/(l+.01));
}
#endif
// the shade of the mountains with a soft edge: every point of the map near by is asked first, then the answers are blended
float shSoft(vec3 p,float foot) {
  float k=rim(p.xz)*(1.-smoothstep(CELL*.8,CELL*2.,foot)),r=0.; vec2 h=lay(p.xz); if(k<1.)r=smoothstep(-1.3,2.3,p.y-h.y);
  if(k<=0.)return r; vec2 q=p.xz/CELL,i=floor(q),f=q-i,a=1.-f,W[4]; W[0]=a*a*a/6.; W[1]=(4.+3.*f*f*f-6.*f*f)/6.;
  W[2]=(4.+3.*a*a*a-6.*a*a)/6.; W[3]=f*f*f/6.; float s=0.;
  for(int j=0;j<16*ONE;j++) {
    int x=j&3,y=j>>2; vec4 v=texelFetch(tH,clamp(ivec2(i)+ivec2(x-1,y-1),ivec2(0),ivec2(int(FINE)-1)),0);
    s+=W[x].x*W[y].y*smoothstep(-1.3,2.3,hs(v).x+.9-hs(v).y);
  }
  return mix(r,s,k);
}
vec4 crowns(vec2 p,float s) {
  vec2 q=p/s; ivec2 i=ivec2(floor(q)); vec2 f=q-floor(q),o=vec2(0.); float d=9.,k=0.;
  for(int j=0;j<9*ONE;j++) {
    ivec2 a=ivec2(j%3-1,j/3-1); vec4 h=h4(i+a,11); vec2 r=vec2(a)+h.xy-f; float z=mix(.40,.98,h.z),e=dot(r,r)/(z*z);
    if(e<d){d=e;o=r/z;k=h.w;}
  }
  return vec4(-o,sat(d),k);
}
float hb1(int a,int b,int c){return h3(ivec3(a,b,c));}
vec3 bed(float y,int s) {
  float J=floor(y); int j=int(J); float f=y-J,a=.7*(hb1(j,s,1)-.5),b=1.+.7*(hb1(j+1,s,1)-.5);
  if(f<a)return vec3(J-1.,f-.7*(hb1(j-1,s,1)-.5)+1.,a-f); if(f>b)return vec3(J+1.,f-b,2.+.7*(hb1(j+2,s,1)-.5)-f);
  return vec3(J,f-a,b-f);
}
vec3 beds(float y,float big,float small_) {
  vec3 B=bed(y/31.,1); float hb=hb1(int(B.x),5,2),o=big*1.7*hb*smoothstep(0.,2.4,min(B.y,B.z)*31.),t=(hb-.5)*1.2;
  if(small_>0.) {
    vec3 b=bed(y/6.7+hb*3.,2); float h=hb1(int(b.x),3,7); o+=small_*.75*h*smoothstep(0.,.5,min(b.y,b.z)*6.7); t+=small_*(h-.5)*.5;
  }
  return vec3(o,t,hb1(int(B.x),9,2));
}
// from which of four sides the pictures are laid on a wall. the lie of the wall over some 12 m decides, not the single metre
struct Side{vec2 a,b;float k;vec2 s;};
Side side(vec2 n) {
  float t=atan(n.y,n.x)/.78539816,r=floor(t+.5),f=t-r; ivec2 o=ivec2(int(r),int(r)+(f>0.?1:-1))&3; vec2 g=vec2(o)*.78539816;
  return Side(vec2(-sin(g.x),cos(g.x)),vec2(-sin(g.y),cos(g.y)),.5*smoothstep(.38,.5,abs(f)),vec2(o)*.37);
}
struct Face{vec3 c,n;float h;};
Face face(int l,vec3 p,float y,vec3 dx,vec3 dy,Side S,float s) {
  vec3 m=m3(l); Face o=Face(vec3(0.),vec3(0.),0.);
  for(int i=0;i<2*ONE;i++) {
    float k=i==0?1.-S.k:S.k; if(k<.01)continue; vec2 a=i==0?S.a:S.b;
    Hx g=hx(l,vec2(dot(p.xz,a),-y)/s+(i==0?S.s.x:S.s.y),vec2(dot(dx.xz,a),-dx.y)/s,vec2(dot(dy.xz,a),-dy.y)/s,0.,1.25);
    o.c+=k*g.c/m; o.n+=k*vec3(a.x*g.n.x,g.n.y,a.y*g.n.x); o.h+=k*g.n.z;
  }
  return o;
}
struct Wall{vec3 n,c;float ao,sh,led;};
Wall rockWall(vec3 p,vec3 n0,vec2 nb,vec3 dx,vec3 dy,float d,float foot,vec3 wide,float own,vec4 zz,vec4 z2) {
  float S=rk.w;
  float warp=dot(p.xz,vec2(.052,-.031))+(textureLod(tZ,p.xz/1300.,2.).r-.5)*46.,lo=clamp(log2(foot*2.),0.,8.); Side w=side(nb);
  vec4 fz=hn(vec2((p.x*.8+p.z*.6)/520.,p.y/2600.),2.);
  float y0=p.y+warp,y=y0+(fz.r-.5)*44.+(textureLod(tZ,vec2(.23+(p.x+p.z)/12000.,y0/420.),2.).r-.5)*30.;
  // soft noise laid on the wall, seven times: how wide, where in height, how blurred, how far to the side. in one loop, for the
  // compiler writes out every call in full
  float q=foot*256.; vec4 Q[7],N[7]; Q[0]=vec4(190.,y/110.,lo,0.); Q[1]=vec4(75.,y/760.,0.,y*.06);
  Q[2]=vec4(64.,y0/540.,clamp(log2(q/64.),0.,8.),0.); Q[3]=vec4(15.,y0/260.+.4,clamp(log2(q/15.),0.,8.),0.);
  Q[4]=vec4(140.,y/70.+.2,clamp(log2(q/70.),0.,8.),0.); Q[5]=vec4(19.,y/8.,clamp(log2(q/8.),0.,8.),0.);
  Q[6]=vec4(4.7,y/3.1,clamp(log2(q/3.1),0.,8.),0.);
  float wl=length(vec2(1.-w.k,w.k));
  for(int i=0;i<7*ONE;i++) {
    vec4 u=Q[i],a=vec4(0.);
    for(int k=0;k<2*ONE;k++) {
      float g=k==0?1.-w.k:w.k; if(g<.01)continue; vec2 e=k==0?w.a:w.b;
      a+=g*(hn(vec2((dot(p.xz,e)+u.w*(e.x+e.y))/u.x+(k==0?w.s.x:w.s.y),u.y),u.z)-.5);
    }
    N[i]=a/wl+.5;
  }
  vec4 am=N[0],gu=N[1],tf=N[5],t4=N[6]; float gul=smoothstep(.085,.0,abs(gu.g-.5))*smoothstep(.42,.60,gu.a);
  float big=S*(1.-smoothstep(4.,16.,foot))*mix(.35,1.7,smoothstep(.36,.66,am.r))*(1.-.8*gul),small_=S
    *(1.-smoothstep(.6,2.6,foot))*1.5*smoothstep(.40,.68,am.g)*(1.-.8*gul);
  vec3 tU=normalize(cross(vec3(0.,1.,0.),n0)+vec3(1e-4,0.,0.)),tV=cross(n0,tU);
  float e=clamp(foot*.8,.12,3.),rag=(z2.a-.5)*1.4+(zz.a-.5)*3.;
  // the beds here, a step further down for the slope, and twice towards the sun for the shade they throw
  vec3 s=sun.xyz-dot(sun.xyz,n0)*n0; float ls=length(s); bool sd=S>0.&&ls>.05;
  vec4 by=y+rag+vec4(0.,tV.y*e,s.y/max(ls,.05)*vec2(.5,1.6)),bo=vec4(0.); vec3 r0=vec3(0.);
  for(int i=0;i<(sd?4:2)*ONE;i++) {
    vec3 r=beds(i==0?by.x:i==1?by.y:i==2?by.z:by.w,big,small_); if(i==0)r0=r; bo+=r.x*vec4(equal(ivec4(i),ivec4(0,1,2,3)));
  }
  float gv=clamp((bo.y-r0.x)/e,-1.5,1.5); vec3 n=normalize(n0-tV*gv*.8); float sh=1.;
  if(sd) {
    float up=max(dot(sun.xyz,n0),.08)/ls;
    sh=(1.-.75*smoothstep(.03,.4,bo.z-r0.x-.5*up))*(1.-.75*smoothstep(.03,.4,bo.w-r0.x-1.6*up));
  }
  float thick=smoothstep(.35,.65,r0.z),run=smoothstep(.40,.60,zz.b*.6+z2.g*.4)*mix(.5,1.,thick);
  // three pictures: the whole wall, one or the other cut of stone, torn where they meet, and close by a finer one, right in front
  // of the eyes the finest
  vec3 c=vec3(1.),pn=vec3(0.); float hh=0.,nr=1.-smoothstep(70.,210.,d); bool up=run+(am.b-.5)*.7>.5,ne=d<22.+14.*am.a;
  for(int i=0;i<(nr>0.?3:2)*ONE;i++) {
    Face A=face(i==0?11:i==1?(up?12:10):ne?4:10,p,i==2?p.y:y0,dx,dy,w,i==0?118.:i==1?(up?24.:29.):ne?1.9:6.3);
    if(i==2&&ne)A.c=vec3(lum(A.c)); c*=mix(vec3(1.),A.c,i<2?.75:(ne?.62:.42)*nr); pn+=A.n*(i==0?1.05:i==1?1.:.68*nr);
    hh+=i==0?A.h*2.-1.:i==1?A.h-.5:0.;
  }
  c=mix(vec3(lum(c)),c,.42); float lw=lum(wide),steep=1.-smoothstep(.30,.62,n0.y);
  c=rk.rgb*(1.+.26*S*r0.y)*clamp(pow(c,vec3(.86)),vec3(.22),vec3(1.9)); c*=mix(1.,clamp(pow(lw/.17,.40),.66,1.25),own);
  c=mix(c,lum(c)*wide/max(lw,.02),.25*own);
  float och=smoothstep(.52,.76,N[4].b);
  c=mix(c,c*vec3(1.20,1.0,.70),och*.5*mix(.4,1.,S)*steep); float wet=smoothstep(.52,.74,N[2].g*.60+N[3].r*.44)*steep;
  c*=1.-vec3(.52,.50,.46)*wet; c*=1.-.45*gul; c*=.84+.32*z2.b; float ao=clamp(1.+gv*.12+hh*.10-.35*gul,.5,1.1);
  float led=smoothstep(.40,.62,n.y+(tf.g-.5)*.62+(t4.r-.5)*.62+(z2.r-.5)*.30+(hh-.2)*.05+pn.y*.25-.12*wet)
    *smoothstep(.10,.32,n0.y)*(1.-smoothstep(lk.x-160.,lk.x+60.,p.y+(zz.b-.5)*200.));
  n=normalize(n+pn*mix(.85,.6,led)+vec3(0.,.5*led,0.)); return Wall(n,c,ao,sh,led);
}
`;
// colour of the land for kinds 0, 2 and 3. comes after GROUND, NOISE and GROW
export const RICHLAND =
  SWARD +
  GROUNDS +
  `
in vec3 rel,bn; in vec3 s; in float opn; out vec4 o;
void main() {
  vec3 p=rel+cam.xyz,dx=dFdx(rel),dy=dFdy(rel); float d=length(rel); vec3 v=-rel/d;
  float lx=length(dx),ly=length(dy),foot=max(lx,ly),fine=mix(foot,min(lx,ly),.6),w=rim(p.xz);
  vec4 b=norL(p.xz,clamp(log2(foot/CELL)+.3,0.,10.)); vec3 n0=upN(b.xy); float ny=n0.y,craggy=1.-smoothstep(.44,.70,ny);
  vec4 nb=norL(p.xz,clamp(max(log2(foot/CELL)+.3,log2(12./CELL)),0.,10.)); vec3 n=normalize(n0-bn*(1.-.55*craggy));
  float ao=b.z*(1.-.35*max(s.z,0.));
  vec4 cv=textureLod(tC,(p.xz/CELL+.5)/FINE,0.); float inn=w;
  vec4 zz=hn(p.xz/310.,0.),z2=hn(p.xz/47.,clamp(log2(foot*5.),0.,8.)),z3=textureLod(tZ,p.xz/2300.,0.);
  float mac=zz.r*.5+z2.g*.2+z3.b*.3,vf=smoothstep(900.,5000.,d);
  vec3 alb=vec3(.3),pn=vec3(0.); float ro=.92,wrap_=0.,thin=0.,rsh=1.,stand=0.,lake=0.,white=0.,l1=clamp(log2(fine*12.),0.,8.);
  vec4 t1=hn(p.xz/21.,l1),t3=hn((p.xz+sun.xz*max(foot,.35))/21.,l1);
#if KIND==3
  vec3 wide=photoM(p.xz,max(foot*1.5,14.)),mid=photoM(p.xz,max(foot*1.5,6.)),ph=vec3(0.);
  if(w>0.)ph+=w*textureGrad(tP,(p.xz/1.5+1.)/4096.,dx.xz/6144.,dy.xz/6144.).rgb;
#if RINGED
  vec4 ou=vec4(0.); if(w<1.){ph+=(1.-w)*photoF(p.xz,dx.xz,dy.xz);ou=(1.-w)*outer(p.xz);}
#else
  if(w<1.)ph+=(1.-w)*textureGrad(tPf,((p.xz-FOFF)/FCELL+.5)/2048.,dx.xz/40960.,dy.xz/40960.).rgb;
#endif
  ph=clamp(ph+(ph-mid)*.6,mid*.35,mid*2.2); ph=mix(ph,mid*lum(ph)/max(lum(mid),.004),CELL<2.?.30:.55);
  float wood=cv.b*inn*(1.-smoothstep(700.,2200.,d));
  vec3 fl=mix(vec3(.034,.048,.020),vec3(.082,.066,.040),smoothstep(.42,.70,z2.b*.6+zz.r*.4))*(.6+.8*z2.r); ph=mix(ph,fl,wood*.90);
  wide=mix(wide,fl,wood*.6);
  float veg=max(cv.r*(1.-.6*wood),wood*.45)*inn+(1.-inn)*smoothstep(.02,.16,(wide.g-wide.b)/(lum(wide)+.02))
    *(RINGED==1?smoothstep(-.16,.04,(wide.g-wide.r)/(lum(wide)+.02)):1.),snowy=max(cv.g*inn,(1.-inn)*smoothstep(.42,.62,lum(ph)));
#if RINGED
  snowy=max(snowy,ou.w*smoothstep(.20,.42,lum(ph)));
#endif
  float cliff=(1.-smoothstep(.46,.68,ny+(z2.r-.5)*.14))*(1.-snowy*step(.5,ny));
  // the ground unrolled: where it goes up in a step, the pictures go up with it and are not drawn out into stripes
  vec2 pg=p.xz,pgx=dx.xz,pgy=dy.xz; float ne_=1.-smoothstep(260.,520.,d);
  if(ne_>0.) {
    vec3 e=upN(nb.xy); e.y=max(e.y,.2); float h=tanh(clamp((p.y-land(p.xz,12.).x)/2.,-9.,9.));
    vec2 hd=e.xz/max(length(e.xz),.3)*ne_; pg-=hd*h*2.; hd*=1.-h*h; pgx-=hd*(dx.y+dot(e.xz,dx.xz)/e.y);
    pgy-=hd*(dy.y+dot(e.xz,dy.xz)/e.y);
    // and where they would still be drawn out, they are laid on from the side
    vec3 gn=cross(dx,dy);
    if(abs(pgx.x*pgy.y-pgx.y*pgy.x)<(.70+(z2.b-.5)*.3)*length(gn)) {
      vec2 t=side(gn.xz).a; pg=vec2(dot(p.xz,t),p.y); pgx=vec2(dot(dx.xz,t),dx.y); pgy=vec2(dot(dy.xz,t),dy.y);
    }
  }
  if(cliff<1.) {
    vec4 t2=hn(mat2(.8,.6,-.6,.8)*pg/5.3,clamp(log2(fine*48.),0.,8.));
    Sward S=sward(p,n0,b.z,mix(wide,mid,.4),(t2.rg-.5)*7.+(t1.rg-.5)*9.); float V=veg*(1.-wood),gr=1.; vec2 gn=vec2(0.);
    float a0=1.-smoothstep(.7,2.6,fine);
    if(a0>0.) {
      bool st=veg<.5+(t2.r-.5)*.6; int L=st?3:2; float sc=st?8.7:13.; Hx g=hx(L,pg/sc,pgx/sc,pgy/sc,1.,2.);
      gr=lum(g.c)/lum(m3(L)); gr=mix(1.,gr,st?mix(1.,.55,smoothstep(.25,1.,fine)):mix(.55,1.,max(S.bare,S.heath)));
      gn=g.n.xy*(st?1.2*mix(1.,.3,smoothstep(.10,.60,fine)):.8);
    }
    float a1=1.-smoothstep(.5,2.4,fine),a2=1.-smoothstep(.12,.6,fine),tf=mix(.32,1.,smoothstep(.05,.55,V));
    gr*=1.+((t1.r-.5)*.95*a1+(t2.g-.5)*.85*a2)*tf;
    float hang=smoothstep(.945,.86,ny)*smoothstep(.62,.72,ny)*V*smoothstep(.46,.62,z2.a*.5+zz.b*.5),
      st_=fract(p.y/1.05+(t1.b-.5)*2.6+(z2.b-.5)*5.),show=1.-smoothstep(.12,.42,fine);
    gr*=1.-.30*hang*show*smoothstep(.55,.95,st_);
    gr*=1.+(t1.r-t3.r)*2.6*tf*(1.-sun.y)*a1; gr=mix(1.,gr,a0);
    vec3 fc=mix(ph,tinted(ph,S),V)*clamp(pow(max(gr,.02),1.35),.28,2.3),tl=vec3(0.);
    float tu=(1.-smoothstep(.09,.34,fine))*V;
    if(tu>.01) {
      vec4 a=crowns(pg+(z2.rg-.5)*4.+(t2.rg-.5)*.9,.78);
      float q=tu*mix(.25,.9,max(max(S.dry,S.heath),smoothstep(.40,.65,t1.a)))*(1.-.6*S.hay)*smoothstep(12.,55.,d)
        *step(a.w,mix(1.,.62,S.dry));
      fc*=mix(1.,(.58+.62*(1.-a.z*a.z))*mix(.82,1.22,fract(a.w*7.)),q); tl+=vec3(a.x,0.,a.y)*.42*q;
    }
    float gb=S.heath*V;
    if(gb>.01) {
      vec4 a=crowns(pg+(z2.ba-.5)*5.+(t2.rg-.5)*2.2,2.3);
      float s2=1.-smoothstep(.40,1.5,fine),is=mix(gb*.42,smoothstep(-.06,.06,gb*.62-fract(a.w*5.3))
        *(1.-smoothstep(.25,.80,a.z+(t2.a-.5)*.7)),s2);
      fc=mix(fc,mix(vec3(.032,.050,.020),mix(vec3(.052,.070,.025),vec3(.078,.060,.038),step(.8,fract(a.w*23.))),fract(a.w*9.))
        *(1.25-.7*a.z*s2)*mix(1.,clamp(gr,.5,1.6),.8)*(.6+.8*t2.r),is*.92);
      tl=mix(tl,vec3(a.x,.0,a.y)*.8*s2,is);
    }
    float so=smoothstep(.60,.72,z2.g*.5+t1.a*.5)*V*(1.-S.hay)*(1.-smoothstep(.12,.5,fine));
    if(so>.01) {
      vec4 a=crowns(pg*vec2(1.,1.2)+(t2.ba-.5)*1.1,2.9);
      float k=step(fract(a.w*3.),so*.30)*(1.-smoothstep(.02,.07+.10*fract(a.w*11.),a.z+(t2.g-.5)*.12));
      fc=mix(fc,rk.rgb*mix(.35,.75,t2.r),k); tl=mix(tl,vec3(a.x,.3,a.y)*1.4,k);
    }
    // close by: what one could pick up. one kind of ground, torn where it meets the next
    float nr=1.-smoothstep(26.,105.,d);
    if(nr>0.) {
      float W[5]; W[0]=.38*veg; W[1]=max(S.dry,S.hay*.8)*veg; W[2]=S.lush*veg; W[3]=max(S.heath,S.herb*.7)*veg;
      W[4]=max(1.-veg,S.bare); float H[5]; H[0]=t2.b; H[1]=t2.a; H[2]=t1.b; H[3]=t1.a; H[4]=t2.r; int a=0; float best=-1.;
      for(int k=0;k<5;k++){float x=W[k]*(.7+.6*H[k]);if(x>best){best=x;a=k;}} int L=a==0?6:a==1?14:a==2?13:a==3?15:3;
      float sa=a==4?2.9:2.05; Hx A=hx(L,pg/sa,pgx/sa,pgy/sa,1.,2.); vec3 q=A.c/m3(L);
      q=clamp(mix(vec3(lum(q)),q,.35),vec3(.2),vec3(2.5)); fc*=mix(vec3(1.),q,.85*nr); gn=mix(gn,A.n.xy*1.2,.8*nr);
    }
    ao*=1.-.35*wood*(1.-t1.r); alb=fc; pn=vec3(gn.x,0.,-gn.y)*1.5+tl; thin=veg*(1.-cliff)*(1.-snowy);
  }
  if(cliff>0.) {
    Wall W=rockWall(p,n0,nb.xy,dx,dy,d,fine,wide,1.,zz,z2); float k=W.led*(1.-snowy);
    vec3 turf=mix(vec3(.050,.066,.026),wide*vec3(.85,1.,.80),.35*veg)
      *(.45+1.1*hn(p.xz/4.1+p.y/3.7,clamp(log2(fine*62.),0.,8.)).r);
    alb=mix(alb,mix(W.c,turf,k),cliff); n=normalize(mix(n,normalize(n+W.n-n0),cliff)); pn*=1.-cliff; ao*=mix(1.,W.ao,cliff);
    rsh=mix(1.,W.sh,cliff); thin=max(thin,k*cliff*.8);
  }
#if RINGED
  // near by the trees out there stand one by one, only their shade lies on the ground
  float k0=ou.x*(1.-smoothstep(ms.w*.55,ms.w,d)),fo=ou.x-k0; alb*=1.-.55*k0; pn*=1.-.7*k0;
#else
  float fo=woods(p)*(1.-inn);
#endif
  if(fo>.01) {
    vec4 a=crowns(p.xz+(z2.rg-.5)*9.,7.),c2=crowns(p.xz+31.+(zz.rg-.5)*60.,41.);
    float s2=1.-smoothstep(1.,3.4,fine),dome=mix(.60,1.-.85*a.z*a.z,s2),
      fir=smoothstep(900.,1350.,p.y+(z2.r-.5)*500.+(a.w-.5)*700.*s2+(zz.g-.5)*400.),to=mix(.5,a.w,s2);
    vec3 gc=mix(mix(vec3(.030,.050,.018),vec3(.070,.088,.030),to),mix(vec3(.013,.026,.014),vec3(.036,.052,.023),to),fir);
    gc*=mix(.62,1.38,t1.r)*mix(.80,1.20,c2.w)*mix(.78,1.22,zz.b); gc=RINGED==1?mix(gc,ph*.9,.70):mix(gc,wide*.75,.30);
    vec3 lean=vec3(a.x,.0,a.y)*1.25*s2+vec3(c2.x,0.,c2.y)*.25+vec3(z2.r-.5,0.,z2.g-.5)*.9; alb=mix(alb,gc*(.35+.90*dome),fo);
    n=normalize(mix(n,normalize(n0+lean),fo)); pn*=1.-fo; ao*=mix(1.,.40+.60*dome,fo); thin=mix(thin,.35,fo); stand=fo;
    rsh*=mix(1.,mix(1.,smoothstep(-.75,.35,dot(-a.xy,-sun.xz)*1.3+.35-a.z*.5),s2),fo);
  }
  white=snowy;
  if(snowy>.01) {
    Hx s1=hx(5,pg/6.,pgx/6.,pgy/6.,1.,2.),s2=hx(5,p.xz/41.,dx.xz/41.,dy.xz/41.,1.,2.);
    float sn=snowy*smoothstep(.40,.60,ny+(z2.r-.5)*.1);
    alb=mix(alb,max(min(lum(ph)*vec3(.95,1.,1.09),vec3(.95)),vec3(.80,.85,.93)*(.88+.2*z2.g)),sn*.9);
    pn=mix(pn,vec3(s1.n.x*.45+s2.n.x*.5,0.,-(s1.n.y*.45+s2.n.y*.5)),sn); wrap_=sn*.28; ro=mix(ro,.5,sn);
  }
#if RINGED
  lake=smoothstep(.45,.75,ou.z);
  if(lake>0.) {
    alb=mix(alb,vec3(.012,.030,.034)+.10*ph,lake); n=normalize(mix(n,vec3((z2.r-.5)*.02,1.,(z2.g-.5)*.02),lake)); pn*=1.-lake;
    wrap_*=1.-lake;
  }
#endif
#else
  float steep=1.-smoothstep(.60,.80,ny+(z2.r-.5)*.22+(zz.g-.5)*.12),soil=mix(.5,cv.g,inn);
  if(steep>0.) {
    Wall W=rockWall(p,n0,nb.xy,dx,dy,d,fine,vec3(.17),0.,zz,z2);
    alb=mix(W.c*(.72+.56*mac)*tint.rgb,vec3(.075,.088,.036)*(.65+.8*z2.b),W.led*.8);
    n=normalize(mix(n,normalize(n+W.n-n0),steep)); ao*=mix(1.,W.ao,steep); rsh=mix(1.,W.sh,steep);
  }
  if(steep<1.) {
    float line=(KIND==2?980.:2230.)+(z3.r-.5)*380.+(zz.g-.5)*160.,gm_=smoothstep(line+130.,line-170.,p.y)
      *smoothstep(.62,.84,ny+(z2.g-.5)*.2+(soil-.5)*.25);
    bool gz=gm_>.5+(t1.g-.5)*.7; float sc=gz?14.:17.; Hx A=hx(gz?2:1,p.xz/sc,dx.xz/sc,dy.xz/sc,1.,2.);
    A.c=mix(A.c,m3(gz?2:1),.7*smoothstep(400.,2200.,d)); vec3 fc;
    if(gz) {
      vec3 gc=A.c; gc=mix(gc,gc*vec3(1.35,1.02,.55),smoothstep(.35,.7,zz.b));
      gc=mix(vec3(lum(gc)),gc,.82)*(KIND==2?vec3(.66,.74,.58):vec3(.92,.80,.62)); gc*=(1.+(t1.r-.5)*.5)*(1.+(t1.r-t3.r)*1.3);
      float fo=vf*smoothstep((KIND==2?560.:1750.)+(zz.r-.5)*400.,KIND==2?300.:1450.,p.y)*smoothstep(.62,.74,ny)*(1.-inn);
      if(fo>.01) {
        vec4 a=crowns(p.xz,8.5); float s2=1.-smoothstep(1.4,5.5,fine),dome=mix(.62,1.-.8*a.z*a.z,s2);
        gc=mix(gc,mix(vec3(.022,.036,.018),vec3(.042,.054,.024),a.w)*(.45+.75*dome)*(.7+.6*z2.r),fo*.9);
        n=normalize(n+vec3(a.x,0.,a.y)*fo*s2*1.1);
      }
      fc=gc; thin=1.-steep;
    }
    else fc=A.c*vec3(.86,.84,.84)*tint.rgb;
    float cls=1.-smoothstep(16.,72.,d);
    if(cls>0.) {
      int L=gz?6:3; float sc=gz?2.3:2.9; Hx q=hx(L,p.xz/sc,dx.xz/sc,dy.xz/sc,1.,2.); vec3 k=q.c/lum(m3(L));
      fc*=mix(vec3(1.),clamp(mix(vec3(lum(k)),k,.55),vec3(.25),vec3(2.4)),.80*cls); A.n=mix(A.n,q.n*1.15,.75*cls);
    }
    fc*=1.-.30*smoothstep(.45,.8,cv.r*inn); alb=mix(fc,alb,steep); pn=vec3(A.n.x,0.,-A.n.y)*.85*(1.-steep);
  }
  if(snow()) {
    float ln=misc.y+(z3.r-.5)*520.+(zz.r-.5)*240.,hold=ny+(z2.r-.5)*.17+(zz.b-.5)*.13+s.z*.16-dot(n0.xz,sun.xz)*.10+(n.y-n0.y)
      *.30,sn=smoothstep(ln-150.,ln+230.,p.y+(soil-.5)*300.)*smoothstep(.565,.665,hold);
    white=sn;
    if(sn>0.) {
      Hx s1=hx(5,p.xz/6.,dx.xz/6.,dy.xz/6.,1.,2.),s2=hx(5,p.xz/41.,dx.xz/41.,dy.xz/41.,1.,2.);
      vec2 u=vec2(dot(p.xz,vec2(.8,.6)),dot(p.xz,vec2(-.6,.8))),w1=hn(u/vec2(9.,46.),clamp(log2(foot*30.),0.,8.)).rg-.5;
      alb=mix(alb,vec3(.86,.885,.93)*(.93+.10*z2.g),sn);
      pn=mix(pn,vec3(s1.n.x*.45+s2.n.x*.5+w1.x*.55,0.,-(s1.n.y*.45+s2.n.y*.5)+w1.y*.35),sn); n=normalize(mix(n,n0,sn*.65));
      wrap_=sn*.30; ro=mix(ro,.55,sn); thin*=1.-sn; ao=mix(ao,min(1.,ao*1.15),sn);
    }
  }
#endif
  if(misc.x>-1000.){float q=smoothstep(misc.x+7.,misc.x+1.5,p.y+z2.r*4.);alb*=1.-.62*q;ro=mix(ro,.35,q);}
  {
    vec4 c=cloth(p.xz,foot);
    if(c.a>0.) {
      if(c.b>.5&&lum(alb)>.42&&alb.b>alb.r*.95)c.rgb=vec3(.03,.07,.22);
      alb=mix(alb,c.rgb*(.74+.42*textureLod(tZ,p.xz/2.7,0.).r),c.a); pn*=1.-.8*c.a; n=normalize(mix(n,n0,.6*c.a)); thin*=1.-c.a;
      ro=mix(ro,.8,c.a); ao=mix(ao,1.,.5*c.a);
    }
  }
  n=normalize(n+pn*mix(.85,.55,vf)*(1.-stand));
  float up=(b.w*2.-1.)*(1.-lake),bare=1.-.75*white;
  alb*=mix(vec3(1.),up>0.?vec3(1.42,1.35,1.22):vec3(.50,.58,.54),abs(up)*bare); ao=pow(ao,1.35)*(1.+.35*bare*min(up,0.));
  n=normalize(vec3(n.x*1.5,n.y,n.z*1.5));
  float nl=dot(n,sun.xyz),sh=shSoft(p+vec3(0.,1.2*ny,0.),foot)*opn*smoothstep(-.10,.12,dot(n0,sun.xyz)+.06)*rsh;
  if(sh>0.&&w>0.) {
    sh*=1.-w*textureGrad(tTs,p.xz/SIZE,dx.xz/SIZE,dy.xz/SIZE).r*.94;
    if(me.w>0.) {
      vec3 q=rel-me.xyz; float t=-dot(q,sun.xyz); vec2 u=vec2(dot(q,SX.xyz),dot(q,SY.xyz))/me.w*.5+.5;
      if(t>0.&&t<160.&&all(greaterThan(u,vec2(0.)))&&all(lessThan(u,vec2(1.))))sh*=1.
        -textureLod(tMe,u,clamp(log2(t*.0093*.5*float(textureSize(tMe,0).x)/me.w),0.,6.)).r;
    }
  }
  vec3 Es=sunC(p.y),L=alb*(Es*sh*max((nl+wrap_)/(1.+wrap_),0.)/PI+ambient(n)*vec3(.80,.86,.96)*mix(ao,1.,.06));
  L+=alb*Es*sh*thin*.17*pow(sat(dot(-v,sun.xyz)*.5+.5),3.)*vec3(1.2,1.05,.4);
  L+=alb*Es*tint.rgb*(.052*(1.-sh)*sat(.7-dot(n,sun.xyz))+.020*sat(.45-n.y))*ao;
  if(sh>0.&&d<2500.) {
    vec3 h=normalize(v+sun.xyz); float a=ro*ro,nh=sat(dot(n,h)),k=nh*nh*(a*a-1.)+1.;
    L+=Es*sh*a*a/(PI*k*k)*.25*(.035+.965*pow(1.-sat(dot(h,v)),5.))*sat(nl);
  }
#if RINGED
  // the sky in the lakes comes from the light of the six sides: the 16 pictures a shader may use are all taken
  if(lake>0.){vec3 r=reflect(-v,n);L=mix(L,ambient(vec3(r.x,max(r.y,0.),r.z))*1.15,lake*(.02+.98*pow(1.-sat(dot(n,v)),5.)));}
#endif
  vec4 A=air(rel,s.y); o=vec4(tone(L*A.a+A.rgb),1.);
}`;
// ---------- a block of lumps for the clouds, painted slice by slice, once
const FULL = `void main(){gl_Position=vec4(float(gl_VertexID&1)*4.-1.,float(gl_VertexID>>1)*4.-1.,0.,1.);}`;
export const LUMPS = {
  vs: FULL,
  fs: `
uniform float Z,N; out vec4 o;
vec3 g3(ivec3 q,int n) {
  uvec3 c=uvec3(((q%n)+n)%n)+uvec3(uint(n)*7u),v=c*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u;
  v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return vec3(v&0xffffffu)/16777215.;
}
float cell(vec3 p,int n) {
  vec3 q=p*float(n),f=fract(q); ivec3 i=ivec3(floor(q)); float d=1.;
  for(int k=0;k<27;k++){ivec3 a=ivec3(k%3-1,(k/3)%3-1,k/9-1);vec3 r=vec3(a)+g3(i+a,n)-f;d=min(d,dot(r,r));} return 1.-sqrt(d);
}
float soft(vec3 p,int n) {
  vec3 q=p*float(n),f=fract(q),u=f*f*f*(f*(f*6.-15.)+10.); ivec3 i=ivec3(floor(q)); float s=0.;
  for(int k=0;k<8;k++) {
    ivec3 c=ivec3(k&1,(k>>1)&1,k>>2); vec3 g=g3(i+c,n)*2.-1.,w=mix(1.-u,u,vec3(c)); s+=w.x*w.y*w.z*dot(g,f-vec3(c));
  }
  return s;
}
void main() {
  vec3 p=vec3(gl_FragCoord.xy,Z+.5)/N;
  float c4=cell(p,4),c8=cell(p,8),c16=cell(p,16),c32=cell(p,32),v=soft(p,3)*.55+soft(p,6)*.28+soft(p,12)*.14,
    s=clamp(v*1.25+.5,0.,1.),w=c4*.62+c8*.26+c16*.12;
  o=clamp(vec4((s*.45+w*.75-.25)*1.25,c8*.60+c16*.28+c32*.12,c16*.62+c32*.38,s),0.,1.);
}`,
};
// ---------- the sky, painted once on the six sides of a box: veils, heaped clouds, and range behind range out to the horizon
const HEAP = `
const float CTOP=1700.;
float cover(vec2 a) {
  vec2 q=a+(vec2(textureLod(tL,vec3(a.x,3900.,a.y)/9100.,0.).a,textureLod(tL,vec3(a.x,7300.,a.y)/9100.,0.).a)-.5)*5200.;
  float c=textureLod(tL,vec3(dot(q,vec2(.88,.47)),0.,dot(q,vec2(-.47,.88)))/31000.+vec3(0.,.31,0.),0.).a*.68
    +textureLod(tL,vec3(dot(q,vec2(.6,-.8)),0.,dot(q,vec2(.8,.6)))/9700.+vec3(0.,.77,0.),0.).a*.32;
  return smoothstep(0.,1.,(c-mix(.62,.40,lk.w))/.15);
}
float heap(vec3 p,bool fine) {
  float h=(p.y-lk.z)/CTOP; if(h<=0.||h>=1.)return 0.; vec3 w=vec3(p.x,p.y*1.15,p.z);
  vec4 l=textureLod(tL,w/4100.,0.); float c=cover(p.xz+(l.ra-.45)*2400.*h); if(c<=0.)return 0.;
  float body=l.r*.55+l.g*.45,u=mix(.30,1.05,c),g=smoothstep(0.,.035,h)*(1.-smoothstep(u*.45,u,h)),a=body*g-(.84-c*.58);
  if(a<=0.)return 0.;
  if(fine){vec4 e=textureLod(tL,w/1300.+.3,0.);a-=(1.-(e.g*.6+e.b*.4)*1.3)*.30*(1.-.75*sat(a*3.));} float s=sat(a*6.);
  return s*s*(3.-2.*s)*smoothstep(.12,.55,c);
}
`;
// the shade the clouds throw, painted once
export const SKYSHADE = {
  vs: `void main(){gl_Position=vec4(float(gl_VertexID&1)*4.-1.,float(gl_VertexID>>1)*4.-1.,0.,1.);}`,
  fs:
    `
precision highp sampler3D; out vec4 o; uniform sampler3D tL;
` +
    HEAP +
    `
void main() {
  vec2 g=cl.xy+gl_FragCoord.xy/1024.*cl.z; float st=CTOP/sun.y/48.,a=0.; if(lk.w<=0.){o=vec4(0.);return;}
  for(int k=0;k<48;k++)a+=heap(vec3(g.x,lk.z,g.y)+sun.xyz*(float(k)+.5)*st,true); o=vec4(1.-exp(-a*st*.018));
}`,
};
export const SKYBAKE = {
  vs: `out vec2 q;void main(){q=vec2(float(gl_VertexID&1)*4.-1.,float(gl_VertexID>>1)*4.-1.);gl_Position=vec4(q,0.,1.);}`,
  fs:
    `
precision highp sampler3D; in vec2 q; out vec4 o; uniform sampler3D tL; uniform vec3 X,Y,Z; uniform vec3 at,up;
const float RG=6360.;
` +
    HEAP +
    `
vec3 sky(vec3 d) {
  float r=RG+sun.w,hz=-acos(min(1.,RG/r)),el=asin(clamp(d.y,-1.,1.)); vec2 a=normalize(d.xz+1e-6),sa=normalize(sun.xz);
  float az=acos(clamp(dot(a,sa),-1.,1.)),v=el<hz?.5-.5*sqrt(clamp((hz-el)/(PI*.5+hz),0.,1.)):.5+.5
    *sqrt(clamp((el-hz)/(PI*.5-hz),0.,1.));
  return textureLod(tX,vec2(sqrt(az/PI),v),0.).rgb;
}
float fb(vec2 p) {
  return textureLod(tZ,p,0.).r*.5+textureLod(tZ,p*2.13+.3,0.).g*.27+textureLod(tZ,p*4.7+.7,0.).b*.15+textureLod(tZ,p*10.3,0.).a
    *.08;
}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main() {
  vec3 d=normalize(Z+X*q.x+Y*q.y),c0=sky(d),c=c0; float co=dot(d,sun.xyz),pM=mix(hg(co,.80),hg(co,.35),.45);
  if(d.y>.008) {
    vec3 far=sky(normalize(vec3(d.x,.03,d.z)));
    {
      float t=max(9800.-at.y,4500.)/d.y;
      vec2 u=(at.xz+d.xz*t)/71000.,m=vec2(dot(u,vec2(.86,.5)),dot(u,vec2(-.5,.86))*1.7),w=m+.16*vec2(fb(m*1.3),fb(m*1.3+.5));
      float a=smoothstep(.50,.92,fb(w))*smoothstep(.02,.22,d.y); c=mix(c,sHi.rgb*(pM*.8+.055)+up*.9,a*.42);
    }
    float u=lk.z-at.y,t0=max(u,0.)/d.y,t1=min((u+CTOP)/d.y,t0+9000.);
    if(t1>0.&&t0<70000.&&lk.w>0.) {
      // long steps through the empty sky, short ones within a cloud
      float st=(t1-t0)/(LITE==1?22.:44.),sf=st/(LITE==1?4.:8.),th=1.,at_=0.,j=ign(gl_FragCoord.xy),pc=pM*.42+.055,t=t0+j*sf,
        in_=0.;
      vec3 L=vec3(0.),Es=sunC(lk.z+600.);
      for(int k=0;k<(LITE==1?64:300);k++) {
        if(t>t1)break; vec3 p=at+d*t;
        if(in_<=0.){if(heap(p,false)<=0.){t+=st;continue;}if(k>0)t=max(t-st+sf,t0);in_=LITE==1?5.:10.;p=at+d*t;}
        float a=heap(p,true);
        if(a>.004) {
          in_=LITE==1?5.:10.;
          float od=heap(p+sun.xyz*80.,LITE==0)*1.2+heap(p+sun.xyz*280.,false)*2.4+(LITE==1?0.:heap(p+sun.xyz*700.,false)*3.2),
            h=sat((p.y-lk.z)/CTOP);
          vec3 S=Es*(pc*exp(-od*.95)+.070*exp(-od*.20)*(.45+.55*h))+amb[2].rgb*(.42+.55*h)+amb[3].rgb*.20*(1.-h);
          float e=exp(-a*sf*.018); L+=th*S*(1.-e); at_+=th*(1.-e)*t; th*=e; if(th<.01)break;
        }
        in_-=1.; t+=sf;
      }
      float a=1.-th;
      if(a>.003){float hz=exp(-pow(at_/a/34000.,1.5));c=mix(c,L/a*hz+mix(c,far,.6)*(1.-hz),a*smoothstep(.008,.045,d.y));}
    }
  }
  if(lk.y>0.&&d.y<.085) {
    float a=atan(d.z,d.x)/6.2831853; vec3 sk=sky(normalize(vec3(d.x,.035,d.z))),Es=sunC(2000.);
    for(int k=0;k<4;k++) {
      float D=k==0?74000.:k==1?52000.:k==2?36000.:25000.,s=float(k),r=textureLod(tZ,vec2(a*3.+s*.37,.11+s*.23),0.).g*.62
        +textureLod(tZ,vec2(a*11.+s*.61,.43+s*.17),0.).b*.26+(1.-abs(textureLod(tZ,vec2(a*31.+s*.21,.77+s*.31),0.).r*2.-1.))*.12,
        top=(lk.y+(r-.42)*2600.-at.y)/D-D/12742000.,e=smoothstep(-.0010,.0010,top-d.y);
      if(e>0.) {
        float T=exp(-D/21000.); vec4 sl=textureLod(tZ,vec2(a*40.+s*.3,d.y*9.+s*.4),0.);
        vec3 g=mix(vec3(.035,.050,.026),vec3(.16,.155,.15),smoothstep(.45,.75,r+.25*sl.r)),L=g*(Es*(.05+.22*sl.g)+amb[2].rgb*.9);
        c=mix(c,mix(mix(c0,sk,.5)*vec3(.70,.80,.90),L,T*.9),e);
      }
    }
  }
  o=vec4(min(c,vec3(60.)),1.);
}`,
};
// ---------- banks of cloud beside and below, each lump in a box of its own. a: middle and half its height, b: half its length
// and width, which way it lies
export const CLOUDBANK = {
  vs: `
uniform vec4 a,b; out vec3 rel;
void main() {
  int f=gl_VertexID/6,e=gl_VertexID%6; vec2 q=e==0||e==3?vec2(-1.):e==1?vec2(1.,-1.):e==5?vec2(-1.,1.):vec2(1.);
  float s=f%2==0?1.:-1.; vec3 c=f<2?vec3(s,q.x*s,q.y):f<4?vec3(q.y,s,q.x*s):vec3(q.x*s,q.y,s); c*=vec3(b.x,a.w,b.y);
  rel=vec3(c.x*b.z-c.z*b.w,c.y,c.x*b.w+c.z*b.z)+a.xyz-cam.xyz; gl_Position=vp*vec4(rel,1.);
}`,
  fs: `
precision highp sampler3D; uniform sampler3D tL; uniform vec4 a,b; in vec3 rel; out vec4 o;
float lump(vec3 p,bool fine) {
  vec3 r=p-a.xyz,q=vec3((r.x*b.z+r.z*b.w)/b.x,r.y/a.w*(r.y<0.?1.8:1.),(r.z*b.z-r.x*b.w)/b.y); float e=1.-dot(q,q);
  if(e<=0.)return 0.; vec3 w=p*vec3(1.,1.25,1.)+vec3(cam.w*2.6,0.,cam.w*1.1); vec4 l0=textureLod(tL,w/2300.,0.);
  float l=l0.r*.44+l0.g*.22; if(fine){vec4 l1=textureLod(tL,w/610.+.3,0.);l+=l1.g*.26+l1.b*.12;} else l+=.19;
  return sat((l-(1.-min(e*1.5,1.))*.40-.41)*5.5);
}
void main() {
  vec3 d=normalize(rel),r=cam.xyz-a.xyz,O=vec3((r.x*b.z+r.z*b.w)/b.x,r.y/a.w,(r.z*b.z-r.x*b.w)/b.y),
    V=vec3((d.x*b.z+d.z*b.w)/b.x,d.y/a.w,(d.z*b.z-d.x*b.w)/b.y);
  float A=dot(V,V),B=dot(O,V),C=B*B-A*(dot(O,O)-1.); if(C<=0.)discard; float q=sqrt(C),t0=max((-B-q)/A,0.),t1=(-B+q)/A;
  if(t1<=t0)discard;
  const int N=16; float st=(t1-t0)/float(N),co=dot(d,sun.xyz),ph=mix(hg(co,.72),hg(co,.1),.45)*.75+.050,W=0.,th=1.,at_=0.,j=.5;
  vec3 c=vec3(0.);
  for(int i=0;i<N;i++) {
    float t=t0+(float(i)+j)*st; vec3 p=cam.xyz+d*t; float over=p.y-lay(p.xz).x; if(over<-25.)break; float x=lump(p,true);
    if(x<.003)continue; x*=smoothstep(-4.,55.,over)*mix(.10,1.,smoothstep(30.,520.,t));
    float od=lump(p+sun.xyz*60.,true)*1.2+lump(p+sun.xyz*190.,false)*2.6,h=sat((p.y-a.y)/a.w*.5+.5);
    vec3 S=sunC(p.y)*shLand(p+vec3(0.,30.,0.))*(ph*exp(-od*1.1)+.062*exp(-od*.25)*(.3+.7*h))+amb[2].rgb*(.30+.60*h)+amb[3].rgb
      *.15*(1.-h);
    float e=exp(-x*st*.0075),w=th*(1.-e); c+=w*S; W+=w; at_+=w*t; th*=e; if(th<.02)break;
  }
  if(W<.004)discard; vec4 R=air(d*(at_/W),1.); o=vec4(tone(c/W*R.a+R.rgb),1.-th);
}`,
};

// the red canyon keeps its own way of laying the ground, but with pictures that do not come back
export const RIFT =
  HEX +
  TILE +
  `
in vec3 rel,bn; in vec3 s; out vec4 o;
vec3 dx,dy,p;
void wall(float l,vec3 n,float s,out vec3 c,out vec3 g) {
  float w=smoothstep(.36,.64,abs(n.x)/(abs(n.x)+abs(n.z)+1e-5)); c=vec3(0.); g=c;
  if(w>.01){Hx h=hx(int(l),vec2(p.z,-p.y)/s,vec2(dx.z,-dx.y)/s,vec2(dy.z,-dy.y)/s,0.,1.25);c+=w*h.c;g+=w*vec3(0.,h.n.y,h.n.x);}
  if(w<.99) {
    Hx h=hx(int(l),vec2(p.x,-p.y)/s+.37,vec2(dx.x,-dx.y)/s,vec2(dy.x,-dy.y)/s,0.,1.25); c+=(1.-w)*h.c; g+=(1.-w)*vec3(h.n.xy,0.);
  }
}
void flat_(float l,float s,out vec3 c,out vec2 n){Hx h=hx(int(l),p.xz/s,dx.xz/s,dy.xz/s,1.,2.);c=h.c;n=h.n.xy;}
`;
