// What the pilot is made of: the cloth with its seams and patterns, helmet, pack, gloves and shoes. Places are those of the rest
// pose (build/pilot.mjs: x right, y out of the back, z to the feet).
// Written once, in the part of WGSL that can be turned into GLSL word by word (every name with its type), for the game (gpu.js),
// the headset (gl.js) and the wardrobe (wardrobe.js).
// Materials: 0 suit 1 pack 2 webbing 3 helmet 4 visor 5 black plastic 6 glove 7 shoe 8 handle 9 sole 10 grip 11 lens 12 carbon.
// f: how much a point may shiver, how much sky it sees, how far it is from the trailing edge (1 = 5 cm), how thin the cloth is
// D, the look (suits.js): 0 dark, 1 main, 2 second, 3 light, 4 helmet, 5 its stripe, 6 visor, 7 glow, 8 pack, 9 carbon. fourth
// numbers: pattern, glow, how much light comes through, metal, helmet kind, -, -, size of the arm wings, size of the leg wing,
// how much of the body has the pattern
const BASE = `
fn st(d:f32,w:f32)->f32{return clamp(d/w+.5,0.,1.);}
fn ln(d:f32,h:f32,w:f32)->f32{return clamp((h-abs(d))/w+.5,0.,1.)*min(1.,2.*h/w);}
fn near_(a:f32,b:f32)->f32{return select(a,b,abs(b)<abs(a));}
fn h1(p:vec2f)->f32{return fract(sin(dot(p,vec2f(12.9898,78.233)))*43758.547);}
`;
// the cloth moves. flap gives x: along its normal, y: up and down, both skins together. a: flutter, air in the suit. sl: how far
// the arm is pulled in, then the wing falls into folds that run out from the shoulder
const MOVE = `
// feet: in the net they are stretched as in flight. ft: how far each is pulled up, right and left, rad (rig.js). p: where the
// point lies in the net, v: the point (d 1) or a direction (d 0), k: what it is made of; only shoe and sole turn
fn ankle(p:vec3f,v:vec3f,d:f32,k:f32,ft:vec2f)->vec3f {
  if(abs(abs(k-8.)-1.)>.3){return v;} let s:f32=select(-1.,1.,p.x>0.); let t:f32=select(ft.y,ft.x,p.x>0.); if(t==0.){return v;}
  let o:vec3f=vec3f(s*.355,.02,.95); let w:f32=t*smoothstep(-.05,.03,dot(p-o,vec3f(s*.281,.047,.959)));
  let a:vec3f=vec3f(.9597,0.,-.2808*s); let q:vec3f=v-o*d; let c:f32=cos(w); return o*d+q*c+cross(a,q)*sin(w)+a*dot(a,q)*(1.-c);
}
// under the parachute he has opened the zips along his arms: the arm wings hang down from the armpits, in folds, and follow the
// body and no longer the hands. freed: which part of the cloth that is, unzipped: the gap between it and the sleeve, drape: where
// it hangs then, dropN: which way it faces there
fn side_(z:f32)->f32{return mix(.17,.107+.309*z,smoothstep(.0,.2,z));}
fn aft(p:vec3f)->f32{return (p.z+.455-(abs(p.x)-.185)*.4)*.928;}
fn freed(p:vec3f)->f32{return smoothstep(.065,.11,aft(p))*smoothstep(.24,.33,abs(p.x))*smoothstep(0.,.05,abs(p.x)-side_(p.z));}
fn unzipped(p:vec3f)->bool{let a:f32=aft(p);return a>.068&&a<.106&&abs(p.x)>.31;}
fn drape(p:vec3f,t:f32)->vec3f {
  let q:f32=abs(p.x); let b:f32=side_(p.z); let d:f32=max(0.,q-b); let e:f32=smoothstep(0.,.12,d);
  return vec3f(sign(p.x)*(min(q,b)+d*.27+.02*e*sin(p.z*9.+t*3.1)*(.3+d)),p.y*.7+e
    *(.045*sin(d*38.+p.z*3.)*(1.-.4*d)+.05*d+.016*sin(t*4.3+p.z*7.-d*8.)),p.z+.30*d*d+.10*d);
}
fn dropN(p:vec3f,n:vec3f)->vec3f {
  let d:f32=max(0.,abs(p.x)-side_(p.z));
  return normalize(vec3f(-sign(p.x)*1.7*cos(d*38.+p.z*3.)*smoothstep(0.,.12,d),.42,-.05)*sign(n.y+1e-4));
}
fn wide_(p:vec3f,ka:f32,kl:f32)->vec3f {
  let q:f32=abs(p.x); let bs:f32=mix(.17,.107+.309*p.z,smoothstep(.0,.2,p.z)); let d:f32=max(0.,q-bs);
  let s:f32=smoothstep(-.12,.55,p.z); let b:f32=smoothstep(-.12,.35,p.z)*(1.-smoothstep(.62,.92,p.z));
  let k:f32=max(.06,1.+min(ka,0.)*s+max(ka,0.)*b); let ty:f32=mix(1.,k,step(ka,0.)*smoothstep(0.,.04,d));
  let lw:f32=smoothstep(.55,1.03,p.z)*(1.-smoothstep(.55,.95,q/max(.062+.309*p.z,.05)));
  return vec3f(sign(p.x)*(q-d+d*k),mix(p.y,.012+(p.y-.012)*ty,smoothstep(0.,.04,d)),p.z+kl*lw);
}
fn flap(p:vec3f,f:vec4f,a:vec4f,sl:f32,t:f32)->vec2f {
  let q:f32=abs(p.x); let e:f32=(1.-f.z)*(1.-f.z); let lo:f32=1.-a.y; let cx:f32=q-.13; let cz:f32=p.z+.50;
  let rr:f32=sqrt(cx*cx+cz*cz); let ph:f32=atan2(cx,cz);
  let taut:f32=a.x*(sin(p.z*21.-t*58.+p.x*9.)*.0014+sin(p.x*33.+p.z*11.-t*83.)*.0010);
  let edge:f32=a.x*e*(sin(p.x*41.+t*97.)*.0026+sin(p.x*19.-p.z*9.-t*61.)*.0036);
  let fold:f32=sl*rr*(sin(ph*19.+rr*3.)*.034+sin(ph*41.-rr*9.+sin(t*21.+rr*9.)*.6*a.x)*.008)*smoothstep(.12,.45,rr)
    *smoothstep(.02,.10,q-.062-.309*p.z)*smoothstep(-.01,.12,p.z+.541-.495*q*q-mix(.092,.050,clamp(q/.8,0.,1.)));
  let beat:f32=lo*(sin(p.x*17.+p.z*9.-t*37.)*.013+sin(p.x*31.-p.z*15.+t*52.)*.006);
  let sag:f32=min((lo*.022+sl*.012)*(.8+.2*sin(p.x*13.+p.z*9.-t*20.)),abs(p.y-.012)*.45);
  return f.x*vec2f(taut-sag,edge+fold+beat);
}
`;
const LOOK_ = `
struct M{alb:vec3f,ro:f32,f0:f32,coat:f32,thin:f32,sheen:f32,g:vec3f,met:f32,env:vec3f,glow:f32};
fn m0()->M {
  var m:M; m.alb=vec3f(.02); m.ro=.7; m.f0=.04; m.coat=0.; m.thin=0.; m.sheen=0.; m.g=vec3f(0.); m.met=0.; m.env=vec3f(1.);
  m.glow=0.; return m;
}
// cells of random shape. x: distance to the border, y: a number for the cell, z: distance to its middle
fn vor(p:vec2f)->vec3f {
  let i:vec2f=floor(p); let f:vec2f=p-i; var a:f32=9.; var b:f32=9.; var n:f32=0.; let N:i32=9+i32(min(D[0].w,0.));
  for(var j:i32=0;j<N;j++) {
    {
      let c:vec2f=vec2f(f32(j-3*(j/3)-1),f32(j/3-1)); let h:f32=h1(i+c); let o:vec2f=c+vec2f(h,h1(i+c+7.3))*.9-f;
      let d:f32=length(o); if(d<a){b=a;a=d;n=h;} else if(d<b){b=d;}
    }
  }
  return vec3f((b-a)*.5,fract(n*7.31),a);
}
// the patterns. c: colour and how much it glows. X from the middle outward, z to the feet, v: way from the front edge, u: which
// cell between two ribs, s: grows toward the trailing edge
fn print_(id:i32,X:f32,z:f32,sx:f32,r:vec3f,v:f32,u:f32,s:f32,w:f32)->vec4f {
  let A:vec3f=D[1].rgb; let B:vec3f=D[2].rgb; let C:vec3f=D[3].rgb; let K:vec3f=D[0].rgb; var c:vec3f=A; var gl:f32=0.;
  let P:vec2f=vec2f(X*sx,z);
  // the soft noise they use, up to three times. in one loop: a compiler writes out every call in full, and all patterns together
  // took it a quarter of a minute
  var qa:vec3f=vec3f(0.); var qb:vec3f=vec3f(0.); var qc:vec3f=vec3f(0.); var m_:i32=0; var n1:vec4f=vec4f(0.);
  var g:vec4f=vec4f(0.); var n2:vec4f=vec4f(0.);
  if(id==1){m_=2;qa=vec3f(r.x*9.,z*7.,3.);qb=vec3f(r.x*120.+z*20.,z*22.,1.);}
  else if(id==2){m_=3;qa=vec3f(r.x*4.,z*3.,2.);qb=vec3f(r.x*38.,z*90.,5.);qc=vec3f(r.x*11.,z*13.,9.);}
  else if(id==3){m_=2;qa=vec3f(r.x*3.1,z*3.1,1.);qb=vec3f(r.x*7.,z*7.,6.);} else if(id==5){m_=1;qa=vec3f(r.x*5.,z*5.,4.);}
  else if(id==6){m_=1;qa=vec3f(r.x*2.,z*2.,4.);}
  else if(id==9){m_=3;qa=vec3f(r.x*6.,z*6.,4.);qb=vec3f(r.x*60.,z*60.,2.);qc=vec3f(r.x*2.6,z*2.6,8.);}
  else if(id==10){m_=1;qa=vec3f(r.x*3.,z*2.,2.);}
  for(var j:i32=0;j<m_;j++){let e:vec4f=vnd(select(select(qc,qb,j==1),qa,j==0));if(j==0){n1=e;}else if(j==1){g=e;}else{n2=e;}}
  // and the cells, up to twice
  var va:vec2f=vec2f(0.); var vb:vec2f=vec2f(0.); var k_:i32=0; var ca:vec3f=vec3f(0.); var cb:vec3f=vec3f(0.);
  if(id==2){k_=1;let b:f32=(z*.92+X*.42+.10*n1.x)/.052;va=vec2f(r.x*9.,b*.22+floor(b)*3.);}
  else if(id==5){k_=2;va=P*7.+n1.x*.9;vb=P*17.+3.;} else if(id==9){k_=1;va=P*6.2+n1.x*1.3;}
  for(var j:i32=0;j<k_;j++){let e:vec3f=vor(select(vb,va,j==0));if(j==0){ca=e;}else{cb=e;}}
  if(id==1) {
    c=mix(A,B,.6*n1.x); c*=.75+.5*g.x;
    for(var k:i32=0;k<2;k++) {
      let sc:f32=.15-.045*f32(k); let q:vec2f=P/sc+f32(k)*3.7; let i:vec2f=floor(q); let h:f32=h1(i+f32(k)*11.);
      let o:vec2f=(q-i-.5-(vec2f(h,h1(i+5.1))-.5)*.36)*sc; let l:f32=length(o); let an:f32=atan2(o.y,o.x)+h*6.;
      let R:f32=sc*(.16+.17*abs(cos(an*3.5))*(.8+.4*h)); let on:f32=st(R-l,w)*step(.30,h); let ve:f32=.80+.20*abs(cos(an*3.5));
      c=mix(c,C*ve,on); c=mix(c,vec3f(.60,.40,.06),st(sc*.085-l,w)*step(.30,h));
    }
  }
  else if(id==2) {
    let b:f32=(z*.92+X*.42+.10*n1.x)/.052; let i:f32=floor(b); let h:f32=h1(vec2f(i,3.)); c=mix(A,B,h)*(.72+.5*g.x);
    let e:f32=min(b-i,1.-b+i)*.052; c*=1.-.6*ln(e,.0022,w); c*=1.-.5*st(.0025-ca.x*.10,w);
    c=mix(c,C*(.7+.6*g.x),smoothstep(.62,.70,n2.x)*step(.55,h));
  }
  else if(id==3) {
    let h:f32=n1.x+.32*g.x; let g_:f32=length(vec2f(n1.y*3.1+g.y*2.24,n1.w*3.1+g.w*2.24))+.02; let a:f32=h*15.;
    let d:f32=(abs(fract(a+.5)-.5))/(15.*g_); let f5:f32=abs(fract(a/5.+.1)-.1)*5.; c=mix(A,B*.0+A*.86,smoothstep(.75,1.05,h));
    c=mix(c,D[7].rgb,st((.42-h)/g_,w)); c=mix(c,B,ln(d,select(.0017,.0036,f5<.5),w));
  }
  else if(id==4) {
    let H:f32=.104; let W:f32=.060; let q:f32=X*1.02+z*.10; var k:f32=floor(v/H); var t:f32=v/H-k;
    var a:f32=(fract(q/W+.5*k)-.5)*2.; let ed:f32=1.-.42*a*a; var tip:f32=ed-t;
    if(t>ed){k=k+1.;t=t-ed;a=(fract(q/W+.5*k)-.5)*2.;tip=1.;} let id_:f32=h1(vec2f(floor(q/W+.5*k),k+sx));
    let far:f32=smoothstep(.30,.62,s); c=mix(A,B,far)*(.75+.5*id_); let br:f32=smoothstep(.0,.35,sin((t+a*a*.18)*15.+id_*2.));
    c=mix(c,C*(.8+.3*id_),br*.62*(1.-.5*far)); c=mix(c,K,st((.10+.08*far-tip)*H,w)); c*=1.-.35*smoothstep(.22,.0,t)*step(.5,tip);
    c*=1.-.45*ln(a*W*.5,.0011,w); c*=.93+.14*sin((abs(a)*1.2+t*.8)*60.)*clamp(.0016/w,0.,1.);
  }
  else if(id==5) {
    let q:vec3f=ca; let q2:vec3f=cb; c=mix(A,B,q.y)*(.82+.30*q2.y); c=mix(c,C,.55*smoothstep(.10,.0,q.x));
    c=mix(c,D[7].rgb,st(.006-q.x/7.,w)); c=mix(c,C,st(.0009-q2.x/17.,w)*.6);
  }
  else if(id==6){c=mix(A,B,n1.x*.6);gl=0.;}
  else if(id==7) {
    let rr:f32=length(vec2f(X,(z+.36)*.62)); let b:f32=(rr-.25)/.062; let i:f32=floor(b); let m:f32=i-4.*floor(i/4.);
    c=select(select(select(K,A,m<2.5),B,m<1.5),C,m<.5); c=select(K,c,b>0.); let e:f32=min(b-i,1.-b+i)*.062;
    c*=1.-.3*ln(e,.0010,w);
  }
  else if(id==8) {
    let p:vec2f=P/.118; let q:vec2f=vec2f(p.x+p.y*.577,p.y*1.1547); let i:vec2f=floor(q); let f:vec2f=q-i;
    let up:f32=step(1.,f.x+f.y); let h:f32=h1(i*2.+up*17.); let h2:f32=h1(i*3.+up*5.+2.);
    c=select(select(select(K*2.,C,h<.93),B,h<.76),A,h<.42)*(.62+.75*h2);
    let e:f32=min(min(select(f.x,1.-f.x,up>.5),select(f.y,1.-f.y,up>.5)),abs(1.-f.x-f.y)*.7)*.1; c=mix(c,C*.9,ln(e,.0011,w)*.55);
  }
  else if(id==9) {
    let q:vec3f=ca; c=mix(A,B,q.y)*(.55+.9*g.x); let hot:f32=smoothstep(.35,.62,n2.x+.10*s); let e:f32=q.x/6.2;
    gl=(st(.0030-e,w)+.30*exp(-e/.007))*hot; c=mix(c,C,gl*.8);
  }
  else if(id==10){c=A;c=mix(c,B,ln(s-.47,.013,w));c=mix(c,C,ln(s-.52,.006,w));c*=.9+.2*n1.x;}
  else if(id==11) {
    let a:f32=atan2(X,z+.62); let rr:f32=length(vec2f(X,z+.62)); let ray:f32=abs(fract(a*14.)-.5)/14.*rr; let H:f32=.13;
    let i:f32=floor(rr/H); let q:f32=(fract(a*7.+.5*i)-.5)*2.; let e:f32=abs(rr-H*(i+1.)+.05*q*q); c=mix(A,B,.5+.5*sin(rr*9.));
    c*=1.-.40*max(ln(ray,.0010,w),ln(e,.0016,w));
  }
  else if(id==12) {
    let k:f32=floor(u); let m:f32=k-2.*floor(k*.5); c=select(A,B,m>.5); let f:f32=u-k;
    let tip:f32=s-.36-.16*abs(f-.5)*2.*(1.-m)-.05*m; c=mix(c,C,st(tip,w)); c=mix(c,K,st(tip-.10,w));
  }
  else if(id==13) {
    let k:f32=floor(u*2.); let h:f32=h1(vec2f(k,4.)); let f:f32=(u*2.-k-.5)*.0425; let L:f32=.18+.62*h; let wd:f32=.017*(1.-v/L);
    c=select(A,mix(A,B,.85),X>.45); let on:f32=st(wd-abs(f),w)*step(v,L); c=mix(c,select(C,B,h<.45),on);
  }
  else{c=mix(c,C,st(s-.452,w));c=mix(c,B,st(s-.472,w));}
  return vec4f(c,gl);
}
fn mouth(X:f32,z:f32)->f32 {
  var q:f32=length(vec2f((X-.376)/.032,(z+.385)/.019)); q=min(q,length(vec2f((X-.461)/.032,(z+.352)/.019)));
  q=min(q,length(vec2f((X-.546)/.030,(z+.307)/.017))); return min(q,length(vec2f((X-.052)/.036,(z-.262)/.024)));
}
fn seam(X:f32,z:f32,leg:bool)->f32{return select((X+.05*z-.25)/.085,X/max(.062+.309*z,.05)/.4+.5,leg);}
fn drawn(k:i32,r:vec3f,w:f32)->f32 {
  let id:i32=i32(D[0].w+.5); let X:f32=abs(r.x); let z:f32=r.z; let hat:bool=k==3; if(k!=0&&!(hat&&i32(D[4].w+.5)==3)){return 0.;}
  let lx:f32=.062+.309*z; let u:f32=seam(X,z,X<lx&&z>.10);
  let bx:f32=mix(.205-.045*smoothstep(-.42,.05,z),lx+.052,smoothstep(.03,.17,z))-X; let sx:f32=select(-1.,1.,r.x>0.||hat);
  let a:vec4f=select(vec4f(X,z,z+.541-.495*X*X,X*.917+z*.40),vec4f(X*1.7+.1,z*1.7+1.5,1.1+z,.2),hat);
  let b:vec4f=vec4f(X*1.6+.05,z-.22,z-.12,select(z-.55,.0,id==0)); let n:i32=select(1,2,k==0&&bx>-.02&&z>.12);
  for(var i:i32=0;i<n;i++) {
    let q:vec4f=select(b,a,i==0);
    let e:vec4f=print_(id,q.x,q.y,sx,select(r,r*1.7,hat),q.z,select(u,2.,hat),q.w,select(w,w*1.7,hat)); if(i==0){pA=e;}
    else{pB=e;}
  }
  return 1.;
}
fn cloth(r:vec3f,n0:vec3f,f:vec4f,w:f32)->M {
  let X:f32=abs(r.x); let sx:f32=select(-1.,1.,r.x>0.); let z:f32=r.z; let top:bool=n0.y>0.; let lx:f32=.062+.309*z;
  let leg:bool=X<lx&&z>.10; let id:i32=i32(D[0].w+.5); let dark:vec3f=D[0].rgb; let main_:vec3f=D[1].rgb;
  let light:vec3f=D[3].rgb; var m:M=m0(); m.ro=.58; m.f0=.036; m.sheen=.22; m.thin=f.w*D[2].w;
  // the ribs inside show as seams
  let u:f32=seam(X,z,leg); let stp:f32=select(.085,.4*lx,leg); let e:f32=(fract(u+.5)-.5)*stp;
  let on:f32=smoothstep(.25,.6,f.x)*select(step(-.4,u),1.,leg);
  // the panels: a sleeve along the front, the dark middle with the legs, the tail between the feet, and the wings with their
  // pattern
  let s:f32=X*.917+z*.40; let v:f32=z+.541-.495*X*X; let fr:f32=v-mix(.092,.050,clamp(X/.8,0.,1.));
  let bx:f32=mix(.205-.045*smoothstep(-.42,.05,z),lx+.052,smoothstep(.03,.17,z))-X; let tl:f32=z-.20*X-.700; let pr:vec4f=pA;
  var c:vec3f=pr.rgb; var gl:f32=pr.a; var sm:f32=9.;
  if(!top){c=mix(D[2].rgb,c*.85,st(s-.455,w));gl=gl*.5;sm=s-.455;} else if(id==0){sm=near_(s-.452,s-.472);}
  let own:f32=D[9].w; let bd:vec3f=mix(dark,pr.rgb*.55+dark*.2,own);
  let over:f32=st(r.y-mix(.024,-.010,clamp((X-.185)/.55,0.,1.)),w); c=mix(c,mix(main_,dark*1.5,over),st(-fr,w));
  sm=select(near_(sm,fr),fr,fr<-.01); let ib:f32=st(bx,w); c=mix(c,bd,ib); gl=gl*max(own,1.-ib)*st(fr,w); if(bx>.004){sm=9.;}
  sm=near_(sm,bx);
  if(bx>-.02&&z>.12) {
    let tp:vec4f=pB; let q:f32=st(tl,w); let l2:f32=st(tl+.024,w); let bb:vec3f=mix(bd,light,l2); let cc:vec3f=mix(bb,tp.rgb,q);
    c=mix(c,cc,ib); gl=mix(gl,max(tp.a*q,gl*own),ib); if(bx>.004){sm=near_(tl,tl+.024);}
  }
  // cuffs: tough dark cloth round ankle, neck and wrist
  let cu:f32=max(max(z-(.905-.05*(X-.35)),-z-.548+.10*X),min(X-.700+.45*(z+.25),.045-fr));
  if(leg||z<0.||z>.8){c=mix(c,dark*.8,st(cu,w)*step(.29,max(X,step(z,-.4))));}
  let sd:f32=select(9.,e,on>.5); let gr:f32=exp(-abs(e)/.0035)*on+exp(-abs(sm)/.0025)*.7;
  m.g=vec3f(sign(e)*exp(-abs(e)/.0045)*on*.35*sx,0.,0.);
  c*=1.-.42*max(ln(sd,.0009,w),ln(sm,.0009,w));
  // some glow along the seams
  if(id==6) {
    let gs:f32=max(ln(sd,.0024,w),max(ln(sm,.0030,w),ln(f.z*.05-.012,.003,w)*smoothstep(.14,.24,f.x)));
    gl=max(gl,gs+.22*exp(-min(abs(sd),abs(sm))/.010));
  }
  if(FINE_) {
    let th:f32=max(ln(abs(sd)-.0036,.00045,w),ln(abs(sm)-.0032,.00045,w))
      *mix(.62,step(.34,fract((z+X*.35)*190.)),clamp(.0016/w-.5,0.,1.));
    c=mix(c,mix(c,light,.55)+.01,th*.65);
    // gathers beside the seams, small creases, and the fine squares woven into the cloth against tearing
    let nz:vec4f=vnd(vec3f(X*9.,z*31.,r.y*9.+sx*3.));
    m.g+=vec3f(0.,0.,1.)*(sin(z*265.+nz.x*9.)*exp(-abs(e)/.011)*on*.20*(1.-smoothstep(.0025,.008,w)));
    let b:vec4f=vnd(vec3f(r.x*24.+z*9.,r.y*18.,z*10.-r.x*4.)); let b2:vec4f=vnd(r*vec3f(61.,61.,53.));
    m.g+=b.yzw*vec3f(24.,18.,10.)*.0022+b2.yzw*vec3f(61.,61.,53.)*.00042;
    let fg:f32=1.-smoothstep(.0007,.0024,w);
    if(fg>0.) {
      let q:vec2f=abs(fract(vec2f(r.x+r.y*.6,z+r.y*.3)/.0056)-.5)*.0056;
      c*=1.+(.20*max(ln(q.x,.00032,w),ln(q.y,.00032,w))-.03)*fg;
    }
  }
  else{let b:vec4f=vnd(vec3f(r.x*24.+z*9.,r.y*18.,z*10.-r.x*4.));m.g+=b.yzw*vec3f(24.,18.,10.)*.0030;}
  // zips: down the front to each ankle
  let zz:f32=select(X-(.030+.235*smoothstep(-.60,.93,z)),9.,top);
  if(abs(zz)<.02&&z>-.5&&z<.90) {
    c=mix(c,dark*.55,ln(zz,.0095,w)); c=mix(c,vec3f(.10),ln(zz,.0024,w)*mix(.5,step(.5,fract(z*330.)),clamp(.0012/w-.4,0.,1.)));
    m.g.x+=sx*sign(zz)*exp(-abs(abs(zz)-.0095)/.002)*.35;
  }
  // tape sewn round the trailing edge
  let ed:f32=f.z*.05; let has:f32=smoothstep(.14,.24,f.x); let tp:f32=st(.0125-ed,w)*has;
  c=mix(c,select(dark*1.4,light,top&&!leg),tp); c*=1.-.35*ln(ed-.0125,.0008,w)*has; m.ro=mix(m.ro,.75,tp); m.thin*=1.-.8*tp;
  // the mouths for the air: a net behind a stiff rim
  if(!top) {
    let q:f32=mouth(X,z);
    if(q<1.5) {
      let net:f32=max(step(.62,abs(fract(r.x*160.)-.5)*2.),step(.62,abs(fract(z*160.)-.5)*2.));
      c=mix(c,vec3f(.006)+.012*net,st((1.-q)*.02,w)); c=mix(c,dark*1.7,ln((q-1.13)*.02,.0026,w)); m.thin*=step(1.,q);
      m.sheen*=step(1.,q); gl*=step(1.,q);
    }
  }
  m.thin*=1.-.45*clamp(gr,0.,1.); m.alb=c; m.glow=gl*D[1].w;
  if(D[3].w>.5&&((ib<.5&&fr>0.)||(z>.12&&tl>0.&&cu<0.))){m.met=.85*(1.-tp);m.ro=.36;} return m;
}
fn pl(p:vec2f,a:vec2f,b:vec2f)->f32{let e:vec2f=b-a;let v:vec2f=p-a;return length(v-e*clamp(dot(v,e)/dot(e,e),0.,1.));}
fn slot_(r:vec3f)->f32 {
  let a:f32=atan2(abs(r.x),-(r.z+.745)); let y:f32=r.y-.102-.006*cos(a*2.);
  let q:vec2f=abs(vec2f(a*.125,y))-vec2f(.150,.0475-.010*smoothstep(.5,1.25,a))+.036;
  return length(max(q,vec2f(0.)))+min(max(q.x,q.y),0.)-.036;
}
fn gear(k:i32,r:vec3f,n0:vec3f,w:f32)->M {
  let X:f32=abs(r.x); let dark:vec3f=D[0].rgb; let main_:vec3f=D[5].rgb; let light:vec3f=D[3].rgb; var m:M=m0();
  let weave:f32=1.-smoothstep(.0006,.0020,w);
  if(k==1) {
    m.alb=D[8].rgb; m.ro=.62; m.sheen=.18;
    if(FINE_){m.g=vec3f(sin(r.x*2600.),0.,sin(r.z*2600.))*.16*weave+vnd(r*vec3f(38.,38.,30.)).yzw*.055;} let P:vec2f=vec2f(X,r.z);
    let lid:f32=min(min(pl(P,vec2f(.106,-.50),vec2f(.100,-.27)),pl(P,vec2f(.100,-.27),vec2f(.050,-.165))),
      min(pl(P,vec2f(.050,-.165),vec2f(.040,-.075)),pl(P,vec2f(.040,-.075),vec2f(.030,-.066))));
    let up:f32=step(.35,n0.y)*step(.12,r.y);
    // binding along the flap, thread beside it, a window for the pin, and coloured piping where top and sides meet
    m.alb=mix(m.alb,main_,ln(lid-.0045,.0022,w)*up); m.alb*=1.-.5*ln(lid-.0015,.0012,w)*up;
    m.alb=mix(m.alb,vec3f(.11),ln(lid-.0105,.0005,w)*up*.6);
    let kk:f32=clamp((r.z+.50)/.53,0.,1.); let pip:f32=X-mix(.128,.098,kk)+.0165;
    m.alb=mix(m.alb,main_,ln(pip,.0021,w)*step(.05,n0.y)*step(r.z,.012)*step(-.47,r.z)*step(.13,r.y));
    let tg:f32=max(X-.020,abs(r.z+.118)-.024); m.alb=mix(m.alb,D[8].rgb*1.7,st(-tg,w)*up);
    m.alb=mix(m.alb,light,ln(tg+.0045,.0007,w)*up);
    if(r.z>.014){m.alb=vec3f(.020);m.ro=.5;m.sheen=.4;}
  }
  else if(k==2) {
    m.alb=vec3f(.085,.087,.092); m.ro=.6; m.sheen=.2; m.alb*=1.-.35*ln(abs(fract(X*90.)-.5)/90.,.0012,w);
    if(abs(r.z+.335)<.0205&&abs(X-.088)<.0265&&r.y<0.){m.alb=vec3f(.55,.56,.58);m.met=1.;m.ro=.32;}
  }
  else if(k==3) {
    let hk:i32=i32(D[4].w+.5); let cr:f32=X-.043-.02*(r.z+.75); m.alb=D[4].rgb; m.ro=.32; m.coat=1.;
    let black:vec3f=vec3f(.016,.017,.019); let up:f32=step(.10,r.y);
    if(hk==0) {
      // crown and nape dark between the ribs, a flash of colour down each side
      m.alb=mix(m.alb,black,st(-cr-.009,w)*up); let ax:f32=r.y-.118-(r.z+.70)*.55; let fz:f32=r.z+.79-(r.y-.10)*.5;
      let on:f32=st(cr-.013,w)*st(fz,w); m.alb=mix(m.alb,main_,st(.016-abs(ax-.035),w)*on);
      m.alb=mix(m.alb,main_,st(.004-abs(ax-.006),w)*on);
    }
    else if(hk==1){m.alb=mix(m.alb,main_,st(-cr-.009,w)*up);m.alb=mix(m.alb,light,ln(cr+.004,.0022,w)*up);}
    else if(hk==2) {
      let a:f32=atan2(r.x,r.y-.02); let b:f32=abs(fract(a*3.5)-.5); m.alb=mix(m.alb,main_,st((b-.27)*.05,w)*step(.05,r.y));
    }
    else if(hk==3){let q:vec4f=pA;m.alb=mix(q.rgb,black,st(-cr-.009,w)*up);m.glow=q.a*D[1].w;}
    else{m.alb=mix(m.alb,main_,ln(cr+.002,.0020,w)*up);m.glow=ln(cr+.002,.0020,w)*up*D[1].w;}
    m.alb=mix(m.alb,black,st(.020-r.y-(r.z+.80)*.35,w));
    if(r.z<-.70) {
      let sl:f32=slot_(r); let rim:f32=st(.0062-abs(sl+.0005),w); m.alb=mix(m.alb,vec3f(.012),max(rim,st(-sl,w))); m.coat*=1.-rim;
      m.ro=mix(m.ro,.6,rim);
    }
    if(length(vec2f(r.y-.106,r.z+.752))<.0235&&X>.105){m.alb=vec3f(.02);m.ro=.45;m.coat=.3;}
    let vt:f32=min(max(abs(X-.080)-.013,abs(r.y-.135)-.0065),max(abs(X-.018)-.011,abs(r.y-.135)-.0065));
    if(r.z>-.70){let vv:f32=st(-vt+.001,w);m.alb=mix(m.alb,vec3f(.005),vv);m.coat*=1.-vv;}
    if(D[3].w>.5&&hk==1){m.alb=mix(m.alb,D[1].rgb,.0);}
  }
  else if(k==4){m.alb=vec3f(.010,.009,.010);m.ro=.05;m.f0=.30;m.coat=1.;m.env=D[6].rgb;}
  else if(k==5){m.alb=vec3f(.017);m.ro=.42;if(FINE_){m.g=vnd(r*900.).yzw*.10*weave;}}
  else if(k==11){m.alb=vec3f(.004,.004,.007);m.ro=.05;m.coat=1.;m.f0=.08;m.env=vec3f(.75,.65,1.);}
  else if(k==6) {
    m.alb=vec3f(.017,.018,.020); m.ro=.52; m.sheen=.12;
    if(FINE_){m.g=vnd(r*vec3f(420.,420.,420.)).yzw*.12*weave+vnd(r*95.).yzw*.05;} let q:vec3f=vec3f(X,r.y,r.z);
    let h:vec3f=q-vec3f(.8136,-.024,-.1957); let a:f32=dot(h,vec3f(-.4472,0.,.8944)); let o:f32=dot(h,vec3f(.8932,-.0515,.4466));
    let y:f32=r.y+.024;
    // a pad over the knuckles, a strap at the wrist
    m.alb=mix(m.alb,main_*.9,st(.0115-abs(o+.013),w)*st(.034-abs(a),w)*st(y-.047,w)); let b:f32=o+.088;
    m.alb=mix(m.alb,vec3f(.045),st(.0095-abs(b-.004),w)*step(o,-.055)); m.alb=mix(m.alb,light*.8,st(.004-abs(b+.034),w));
  }
  else if(k==7||k==9) {
    let q:vec3f=vec3f(X,r.y,r.z)-vec3f(.355,.02,.95); let e:f32=dot(q,vec3f(.1014,-.6289,.7709))*1.08;
    let s:f32=dot(q,vec3f(.0820,.7775,.6235))*1.08;
    if(k==7) {
      m.alb=vec3f(.024,.025,.027); m.ro=.62; m.sheen=.2;
      if(FINE_){m.g=vec3f(sin(r.x*1900.),sin(r.y*1900.),sin(r.z*1900.))*.12*weave;}
      m.alb=mix(m.alb,main_,st(.0125-abs(e-.052+s*.25),w)); m.alb=mix(m.alb,vec3f(.015),st(e-.135,w));
    }
    else {
      let y:f32=s-.078+.010*smoothstep(.13,.215,e); let bt:f32=st(y-.0035,w);
      m.alb=mix(vec3f(.42,.41,.38),vec3f(.020,.020,.022),bt); m.alb=mix(m.alb,main_*.9,bt*st(.026-abs(e-.066),w)); m.ro=.75;
    }
  }
  else if(k==10) {
    m.alb=vec3f(.022); m.ro=.6; let a:f32=dot(vec3f(X,r.y,r.z)-vec3f(.8136,-.024,-.1957),vec3f(-.4472,0.,.8944));
    m.alb=mix(m.alb,main_,st(-a-.058,w)); m.g=vec3f(-.4472,0.,.8944)*sin(a*1400.)*.35*weave;
  }
  else if(k==12) {
    // woven carbon under clear lacquer, colour at the tips
    let q:vec2f=vec2f(r.x+r.y,r.z)/.0085; let i:vec2f=floor(q); let tw:f32=i.x+i.y; let t4:f32=step(1.5,tw-4.*floor(tw*.25));
    m.alb=vec3f(.020,.021,.023)*mix(1.25,.55+1.35*t4,clamp(.006/w-.5,0.,1.)); m.ro=.30; m.coat=.9;
    m.g=vec3f(t4-.5,0.,.5-t4)*.10*clamp(.004/w-.5,0.,1.);
    let tip:f32=select(select(r.y-.190-(r.z-.90)*.35,X-.742,r.z<0.),X-1.02,X>.95||r.y<-.12); m.alb=mix(m.alb,D[9].rgb,st(tip,w));
    m.alb=mix(m.alb,vec3f(.6),ln(tip+.012,.0025,w));
  }
  else{m.alb=main_;m.ro=.6;m.sheen=.2;m.g=vec3f(0.,0.,sin(r.x*1500.))*.2*weave;if(r.z<.047){m.alb=vec3f(.03);}}
  return m;
}
`;
const TYPE = { f32: 'float', i32: 'int', u32: 'uint', vec2f: 'vec2', vec3f: 'vec3', vec4f: 'vec4', bool: 'bool', M: 'M' };
export const toGLSL = s =>
  s
    .replace(
      /struct (\w+)\s*\{([^}]*)\}/g,
      (_, n, b) =>
        `struct ${n}{${b
          .split(',')
          .map(q => {
            const [a, t] = q.trim().split(':');
            return `${TYPE[t]} ${a};`;
          })
          .join('')}}`,
    )
    .replace(
      /fn (\w+)\(([^)]*)\)\s*->\s*(\w+)\s*\{/g,
      (_, n, a, t) =>
        `${TYPE[t]} ${n}(${
          a
            ? a
                .split(',')
                .map(q => {
                  const [x, y] = q.trim().split(':');
                  return `${TYPE[y]} ${x}`;
                })
                .join(',')
            : ''
        }){`,
    )
    .replace(/\b(?:let|var) (\w+)\s*:\s*(\w+)/g, (_, n, t) => `${TYPE[t]} ${n}`)
    .replace(/\bvec([234])f\(/g, 'vec$1(')
    .replace(/\bf32\(/g, 'float(')
    .replace(/\bi32\(/g, 'int(')
    .replace(/\batan2\(/g, 'atan(');
// ---------- for the game: WebGPU
export const SUIT_WGSL = `
var<private> D:array<vec4f,10>; var<private> pA:vec4f; var<private> pB:vec4f; const FINE_:bool=true;
${BASE}${MOVE}${LOOK_}
struct I {
  @location(0) p:vec3f,@location(1) n:vec4f,@location(2) w:vec4f,@location(3) b:vec4u,@location(4) f:vec4f,
    @builtin(instance_index) i:u32
};
struct V {
  @builtin(position) p:vec4f,@location(0) rel:vec3f,@location(1) n:vec3f,@location(2) r:vec3f,@location(3) cp:vec4f,
    @location(4) pp:vec4f,@location(5) f:vec4f,@location(6) @interpolate(flat) k:vec2u,@location(7) X:vec3f,@location(8) Z:vec3f,
    @location(9) n0:vec3f,@location(10) s:f32
};
fn slack(i:I)->f32 {
  let w=&W[i.i]; let b=select(7u,3u,i.p.x>0.); return smoothstep(.05,.55,1.-dot((*w).b[b][0].xyz,(*w).b[1][0].xyz));
}
fn bones(i:I)->mat4x4f{let w=&W[i.i];return (*w).b[i.b.x]*i.w.x+(*w).b[i.b.y]*i.w.y+(*w).b[i.b.z]*i.w.z+(*w).b[i.b.w]*i.w.w;}
fn bonesO(i:I)->mat4x4f{let w=&W[i.i];return (*w).o[i.b.x]*i.w.x+(*w).o[i.b.y]*i.w.y+(*w).o[i.b.z]*i.w.z+(*w).o[i.b.w]*i.w.w;}
fn trunk(i:I)->mat4x4f{let g=smoothstep(-.32,.10,i.p.z);let w=&W[i.i];return (*w).b[1]*(1.-g)+(*w).b[0]*g;}
fn trunkO(i:I)->mat4x4f{let g=smoothstep(-.32,.10,i.p.z);let w=&W[i.i];return (*w).o[1]*(1.-g)+(*w).o[0]*g;}
fn cut(i:I,p:vec3f)->vec3f {
  let a=W[i.i].d[7].w; let l=W[i.i].d[8].w-.15*W[i.i].c.x; if(a==0.&&l==0.){return p;}
  return mix(p,wide_(p,a,l),min(1.,i.f.x*3.));
}
@vertex fn vs(i:I)->V {
  let w=W[i.i].a; var n=normalize(i.n.xyz); var p=i.p; var po=i.p;
  if(i.f.x>.004) {
    let sl=slack(i); let d=flap(p,i.f,w,sl,w.w); let u=flap(p+vec3f(.012,0.,0.),i.f,w,sl,w.w)-d;
    let v=flap(p+vec3f(0.,0.,.012),i.f,w,sl,w.w)-d; let d1=flap(p,i.f,w,sl,w.w-F.dcam.w); p=cut(i,p);
    po=p+n*d1.x+vec3f(0.,d1.y,0.); p+=n*d.x+vec3f(0.,d.y,0.); n=normalize(n-vec3f(u.x+u.y*n.y,0.,v.x+v.y*n.y)/.012);
  }
  let fk=i.n.w*127.996; let ft=W[i.i].c.yz; p=ankle(i.p,p,1.,fk,ft); po=ankle(i.p,po,1.,fk,ft); n=ankle(i.p,n,0.,fk,ft);
  var m=bones(i); var o:V; o.rel=(m*vec4f(p,1.)).xyz; var ro=(bonesO(i)*vec4f(po,1.)).xyz; o.n=(m*vec4f(n,0.)).xyz;
  let fr=W[i.i].c.x*freed(i.p)*step(fk,.5);
  if(fr>0.) {
    let q=drape(p,w.w); let T=trunk(i); o.rel=mix(o.rel,(T*vec4f(q,1.)).xyz,fr);
    ro=mix(ro,(trunkO(i)*vec4f(drape(po,w.w-F.dcam.w),1.)).xyz,fr); o.n=mix(o.n,(T*vec4f(dropN(p,n),0.)).xyz,fr);
    m=m*(1.-fr)+T*fr;
  }
  o.p=F.vp*vec4f(o.rel,1.); o.cp=F.vpN*vec4f(o.rel,1.); o.pp=F.vpP*vec4f(ro,1.); o.X=(m*vec4f(1.,0.,0.,0.)).xyz;
  o.Z=(m*vec4f(0.,0.,1.,0.)).xyz; o.r=i.p; o.n0=i.n.xyz; o.f=i.f; o.s=w.x; o.k=vec2u(u32(round(i.n.w*127.996)),i.i); return o;
}
override LI:u32=0;
fn lightOf()->mat4x4f{if(LI==0u){return F.la;}if(LI==1u){return F.lb;}return F.lp;}
@vertex fn vsS(i:I)->@builtin(position) vec4f {
  let w=W[i.i].a; var p=i.p; if(i.f.x>.004){let d=flap(p,i.f,w,slack(i),w.w);p=cut(i,p)+normalize(i.n.xyz)*d.x+vec3f(0.,d.y,0.);}
  p=ankle(i.p,p,1.,i.n.w*127.996,W[i.i].c.yz); var q=(bones(i)*vec4f(p,1.)).xyz;
  let fr=W[i.i].c.x*freed(i.p)*step(i.n.w*127.996,.5); if(fr>0.){q=mix(q,(trunk(i)*vec4f(drape(p,w.w),1.)).xyz,fr);}
  return lightOf()*vec4f(q,1.);
}
fn self_(rel:vec3f,n:vec3f,px:vec2f)->f32 {
  let a=(F.lp*vec4f(rel+n*.007,1.)).xyz; if(max(abs(a.x),abs(a.y))>.99){return 1.;} var s=0.; let j=ign(px)*6.2832;
  for(var i=0;i<12;i++) {
    let q=j+f32(i)*2.4; let o=vec2f(cos(q),sin(q))*sqrt((f32(i)+.5)/12.)*2.6/2048.;
    s+=textureSampleCompareLevel(tSh,sC,a.xy*vec2f(.5,-.5)+.5+o,2,a.z-.0014);
  }
  return s/12.;
}
@fragment fn fs(i:V)->Out {
  if(W[i.k.y].c.x>.5&&i.k.x==0u&&unzipped(i.r)){discard;} D=W[i.k.y].d; let p=i.rel+F.cam.xyz; let v=normalize(-i.rel);
  let X=normalize(i.X); let Z=normalize(i.Z); let Y=cross(Z,X); let ng=normalize(i.n); let r=i.r; let k=i32(i.k.x);
  let w=max(max(length(dpdx(r)),length(dpdy(r))),1e-5); let n0=normalize(i.n0); var m:M; let dr=drawn(k,r,w);
  if(k==0){m=cloth(r,n0,i.f,w);m.g*=1.+i.s*.25;} else{m=gear(k,r,n0,w);}
  let g=X*m.g.x+Y*m.g.y+Z*m.g.z; var n=normalize(ng-(g-ng*dot(g,ng))); if(dot(n,v)<.02){n=normalize(n+v*(.02-dot(n,v)));}
  let ao=i.f.y; let alb=m.alb;
  let Es=sunC(p.y); let sl=shLand(p); let ss=self_(i.rel,ng,i.p.xy); let sh=sl*ss; let nl=max(dot(n,F.sun.xyz),0.);
  let am=ambient(n)*mix(vec3f(ao),vec3f(1.),alb*ao*.6); let di=1.-m.met;
  var L=alb*di*(Es*sh*nl/PI+am);
  // the sun shines through two layers of cloth
  if(m.thin>0.) {
    let bk=max(-dot(ng,F.sun.xyz),0.); L+=pow(alb,vec3f(.78))*Es*sl*m.thin*bk*.105*(1.+2.2*pow(sat(dot(-v,F.sun.xyz)),4.));
  }
  L+=Es*sh*ggx(n,v,F.sun.xyz,m.ro,mix(m.f0,.6,m.met))*mix(vec3f(1.),alb*1.6,m.met); let fr=pow(1.-sat(dot(n,v)),4.);
  L+=m.sheen*fr*(ambient(n)*.35*ao+Es*sh*.02)*(alb+.1);
  if(m.met>0.) {
    let q=reflect(-v,n);
    L+=alb*mix(ambient(vec3f(0.,-1.,0.))*.7,skyL(normalize(vec3f(q.x,abs(q.y)+.05,q.z))),smoothstep(-.35,.35,q.y))*ao*m.met;
  }
  if(m.coat>0.) {
    let nn=normalize(mix(ng,n,.15)); let q=reflect(-v,nn); let e=skyL(normalize(vec3f(q.x,abs(q.y)*.9+.03,q.z)));
    let gd=smoothstep(.12,-.12,q.y); let fz=m.coat*(m.f0+(1.-m.f0)*pow(1.-sat(dot(nn,v)),5.))*mix(.35,1.,ao);
    let env=mix(e,ambient(vec3f(0.,-1.,0.))*.6,gd)*m.env; L=mix(L,env,fz); L+=Es*sh*m.coat*ggx(nn,v,F.sun.xyz,.11,m.f0)*m.env;
  }
  if(m.glow>0.){L+=D[7].rgb*m.glow*(2.2*lum(ambient(vec3f(0.,1.,0.)))+.25*lum(Es)*sl);}
  return Out(vec4f(L,1.),vel(i.cp,i.pp));
}
`;
// ---------- for the headset: WebGL2. on its own it leaves out the finest things
const GL = toGLSL(BASE + LOOK_),
  SEL = `#define select(a,b,c) ((c)?(b):(a))
`;
export const SKIN_GLSL =
  SEL +
  `
layout(location=0) in vec3 p; layout(location=1) in vec4 n; layout(location=2) in vec4 w; layout(location=3) in uvec4 bi;
layout(location=4) in vec4 f; uniform mat4 B[11]; uniform vec4 a,D[10]; uniform vec2 ft; uniform float loose;
${toGLSL(MOVE)}
mat4 bone(){return B[bi.x]*w.x+B[bi.y]*w.y+B[bi.z]*w.z+B[bi.w]*w.w;}
vec3 cut(vec3 q){float l=D[8].w-.15*loose;return D[7].w==0.&&l==0.?q:mix(q,wide_(q,D[7].w,l),min(1.,f.x*3.));}
vec3 moved() {
  if(f.x<.004)return ankle(p,p,1.,n.w*127.996,ft);
  vec2 d=flap(p,f,a,smoothstep(.05,.55,1.-dot(B[p.x>0.?3:7][0].xyz,B[1][0].xyz)),a.w);
  return cut(p)+normalize(n.xyz)*d.x+vec3(0.,d.y,0.);
}
mat4 trunk(){float g=smoothstep(-.32,.10,p.z);return B[1]*(1.-g)+B[0]*g;}
float wing(){return loose>0.&&n.w*127.996<.5?loose*freed(p):0.;}
vec3 whole(mat4 m,vec3 q){vec3 c=(m*vec4(q,1.)).xyz;float k=wing();return k>0.?mix(c,(trunk()*vec4(drape(q,a.w),1.)).xyz,k):c;}
`;
export const SUIT_VS = `
out vec3 rel,N,r,n0,X_,Z_; out vec4 fl; flat out int k; out float sh; uniform float inside;
void main() {
  mat4 m=bone(); vec3 q=moved(),nn=ankle(p,normalize(n.xyz),0.,n.w*127.996,ft);
  if(inside>.5&&abs(p.x)<.2&&p.z<-.50) {
    /* the head is left out: what was round it lies flat on the shoulders and is closed in the middle */if(n.w*127.996<.5) {
      q.xy=mix(vec2(0.,.055),q.xy,smoothstep(-.665,-.60,q.z)); nn=normalize(mix(vec3(0.,0.,-1.),nn,smoothstep(-.60,-.50,q.z)));
    }
    if(q.z<-.522)q.z=-.522+(q.z+.522)*(n.w*127.996<.5?.1:.16); m=B[1];
  }
#if LITE==0
  if(f.x>.004) {
    float sl=smoothstep(.05,.55,1.-dot(B[p.x>0.?3:7][0].xyz,B[1][0].xyz));
    vec2 d=flap(p,f,a,sl,a.w),u=flap(p+vec3(.012,0.,0.),f,a,sl,a.w)-d,v=flap(p+vec3(0.,0.,.012),f,a,sl,a.w)-d;
    nn=normalize(nn-vec3(u.x+u.y*nn.y,0.,v.x+v.y*nn.y)/.012);
  }
#endif
  rel=whole(m,q); {float k=wing();if(k>0.){mat4 T=trunk();nn=mix(nn,dropN(q,nn),k);m=m*(1.-k)+T*k;}} N=(m*vec4(nn,0.)).xyz;
  X_=(m*vec4(1.,0.,0.,0.)).xyz; Z_=(m*vec4(0.,0.,1.,0.)).xyz; r=p; n0=n.xyz; fl=f; k=int(n.w*127.996+.5); sh=SUN_AT(rel);
  gl_Position=vp*vec4(rel,1.); if(inside>.5&&(k==3||k==4||k==5||k==11))gl_Position=vec4(0.,0.,-2.,1.);
}`;
// light: an own little world for the wardrobe, or that of the headset
export const SUIT_FS = `
in vec3 rel,N,r,n0,X_,Z_; in vec4 fl; flat in int k; in float sh; out vec4 o; uniform vec4 D[10]; uniform float loose;
#define FINE_ (LITE==0)
vec4 pA,pB;
${SEL}${GL}
float ggx_(vec3 n,vec3 v,vec3 l,float r,float f0) {
  vec3 h=normalize(v+l);
  float a=r*r,nh=sat(dot(n,h)),d=nh*nh*(a*a-1.)+1.,nl=sat(dot(n,l)),nv=abs(dot(n,v))+1e-4,k=(r+1.)*(r+1.)/8.,g=1.
    /((nv*(1.-k)+k)*(nl*(1.-k)+k)*4.);
  return a*a/(PI*d*d)*g*(f0+(1.-f0)*pow(1.-sat(dot(h,v)),5.))*nl;
}
void main() {
  if(loose>.5&&k==0&&abs(r.x)>.31){float a=(r.z+.455-(abs(r.x)-.185)*.4)*.928;if(a>.068&&a<.106)discard;}
  vec3 v=normalize(-rel),ng=normalize(N),X=normalize(X_),Z=normalize(Z_),Y=cross(Z,X);
  float w=max(max(length(dFdx(r)),length(dFdy(r))),1e-5); M m; drawn(k,r,w); if(k==0)m=cloth(r,normalize(n0),fl,w);
  else m=gear(k,r,normalize(n0),w);
  vec3 g=X*m.g.x+Y*m.g.y+Z*m.g.z,n=normalize(ng-(g-ng*dot(g,ng))); if(dot(n,v)<.02)n=normalize(n+v*(.02-dot(n,v)));
  float ao=fl.y,s=sh*smoothstep(.0,.35,ao); vec3 alb=m.alb,Es=sunC(rel.y+cam.y); float nl=max(dot(n,sun.xyz),0.);
  vec3 L=alb*(1.-m.met)*(Es*s*nl/PI+ambient(n)*mix(vec3(ao),vec3(1.),alb*ao*.6));
  if(m.thin>0.)L+=pow(alb,vec3(.78))*Es*sh*m.thin*max(-dot(ng,sun.xyz),0.)*.105*(1.+2.2*pow(sat(dot(-v,sun.xyz)),4.));
  if(FINE_||m.met>0.)L+=Es*s*ggx_(n,v,sun.xyz,m.ro,mix(m.f0,.6,m.met))*mix(vec3(1.),alb*1.6,m.met);
  L+=m.sheen*pow(1.-sat(dot(n,v)),4.)*(ambient(n)*.35*ao+Es*s*.02)*(alb+.1);
  if(m.met>0.) {
    vec3 q=reflect(-v,n); L+=alb*mix(amb[3].rgb*.7,skyL(normalize(vec3(q.x,abs(q.y)+.05,q.z))),smoothstep(-.35,.35,q.y))*ao*m.met;
  }
  if(m.coat>0.) {
    vec3 nn=normalize(mix(ng,n,.15)),q=reflect(-v,nn); float fz=m.coat*(m.f0+(1.-m.f0)*pow(1.-sat(dot(nn,v)),5.))*mix(.35,1.,ao);
    L=mix(L,mix(skyL(normalize(vec3(q.x,abs(q.y)*.9+.03,q.z))),amb[3].rgb*.6,smoothstep(.12,-.12,q.y))*m.env,fz);
    L+=Es*s*m.coat*ggx_(nn,v,sun.xyz,.13,m.f0)*m.env;
  }
  if(m.glow>0.)L+=D[7].rgb*m.glow*(2.2*lum(amb[2].rgb)+.25*lum(Es)*sh);
  END(L)
}`;
