# The country round a real place, for computers: what is seen beyond the 6 km square one flies in.
#   python build/ring.py <place> <work folder>      after build/real.py. about 700 MB of downloads per place, kept in <work folder>/<place>/ring
# writes assets/<place>/
#   ring.bin ring.webp  16.4 km round the middle: heights every 4 m, photo with a dot every 2 m
#   wide.bin wide.webp  the 41 km of far.bin and far.webp once more: heights every 10 m, photo every 5 m
#   wood.bin            two maps of 2048 x 2048, one every 8 m over the ring, one every 20 m over the 41 km: how much of the ground lies under trees and which
#   stand.bin           every tree and house of the ring, as the survey saw them
#   ring.json           how to read them
# Sources: swisstopo (swissALTI3D, swissALTIRegio, swissSURFACE3D Raster, SWISSIMAGE), BAFU/WSL Landesforstinventar (Waldmischungsgrad), Sentinel-2 cloudless 2016 by EOX. See README, Credits.
import sys,os,json,math,struct,glob,gzip,time,urllib.request,concurrent.futures as cf
os.environ.setdefault('OPENCV_LOG_LEVEL','ERROR')
import numpy as np,cv2
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));import s2;from ringlib import *
# west and north edge of the inner square (LV95), the height below which woods are beech where nobody mapped them, the last trees, the last houses, the lake one flies over: its box in the game and its level
PLACES={'churfirsten':(2736200,1225900,1150,1900,1950,((-11100,3700,5450,8200),418.9)),'eiger':(2640400,1164300,1050,2050,2150,None),'lauterbrunnen':(2632900,1161100,1100,2080,2150,None),'matterhorn':(2616500,1097000,0,2420,2650,None)}
name,work=sys.argv[1:3];E0,N1,DECID,LINE,LIVE,LAKE=PLACES[name];W=os.path.join(work,name);RAW=W+'/ring';os.makedirs(RAW,exist_ok=True);OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets',name)
T0=time.time()
say=lambda *a:print(name,'%4d s'%(time.time()-T0),*a,flush=True)
def wgs(E,N):
    y=(E-2600000)/1e6;x=(N-1200000)/1e6
    return (2.6779094+4.728982*y+.791484*y*x+.1306*y*x*x-.0436*y**3)*100/36,(16.9023892+3.238272*x-.270978*y*y-.002528*x*x-.0447*y*y*x-.0140*x**3)*100/36
def web(E,N,z):
    lo,la=wgs(E,N);n=2.**z;return (lo+180)/360*n,(1-np.arcsinh(np.tan(np.radians(la)))/np.pi)/2*n
# what any place has fetched before need not be fetched again
KNOWN={}
for d in('raw','ring'):
    for p in glob.glob(f'{work}/*/{d}/*'):
        if not p.endswith('.t'):KNOWN.setdefault(os.path.basename(p),p)
def fetch(u,n=None,rng=None):
    p=n and KNOWN.get(n)
    if p:return open(p,'rb').read()
    for t in range(5):
        try:
            h={'User-Agent':'Mozilla/5.0 terrain-bake'}
            if rng:h['Range']='bytes=%d-%d'%rng
            d=urllib.request.urlopen(urllib.request.Request(u,headers=h),timeout=90).read()
            if n:p=f'{RAW}/{n}';open(p+'.t','wb').write(d);os.replace(p+'.t',p);KNOWN[n]=p
            return d
        except urllib.error.HTTPError as e:
            err=e
            if e.code in(400,404):break
            time.sleep(1+2*t)
        except Exception as e:err=e;time.sleep(1+t)
    if n:open(f'{RAW}/missing.txt','a').write(f'{u} {err}\n')
    return None
def at(A,x,y):   # A at single points
    x=np.clip(x,0,A.shape[1]-1.001);y=np.clip(y,0,A.shape[0]-1.001);i,j=x.astype(int),y.astype(int);u,v=x-i,y-j;return (A[j,i]*(1-u)+A[j,i+1]*u)*(1-v)+(A[j+1,i]*(1-u)+A[j+1,i+1]*u)*v
# ---------- a window out of one of the nationwide files. wraps each tile up as a small tiff of its own, for opencv to unpack
def cog(u,lv,E,N,E1,N0,tag):
    p=f'{RAW}/{tag}.npz'
    if os.path.exists(p):z=np.load(p);return z['a'],float(z['c'])
    L=s2.ifds(u);T=L[lv];c=L[0][33550][0]*L[0][256][0]/T[256][0];c=round(c*2)/2;ox,oy=L[0][33922][3:5];x0,y0,x1,y1=(int(v) for v in((E-ox)/c,(oy-N)/c,(E1-ox)/c,(oy-N0)/c));tw,th=T[322][0],T[323][0];nx=(T[256][0]+tw-1)//tw;bits,sf=T[258][0],T.get(339,(1,))[0];O=np.full((y1-y0,x1-x0),-9999,f32)
    def one(ij):
        i,j=ij;k=j*nx+i;a,l=T[324][k],T[325][k]
        if not l:return i,j,None
        g=[(256,4,1,tw),(257,4,1,th),(258,3,1,bits),(259,3,1,T[259][0]),(262,3,1,1),(273,4,1,0),(277,3,1,1),(278,4,1,th),(279,4,1,l),(317,3,1,T.get(317,(1,))[0]),(339,3,1,sf if bits>8 else 1)];o=8+2+12*len(g)+4;g[5]=(273,4,1,o)
        return i,j,img(b'II*\0'+struct.pack('<IH',8,len(g))+b''.join(struct.pack('<HHII',*q) for q in g)+b'\0\0\0\0'+fetch(u,None,(a,a+l-1)))
    with cf.ThreadPoolExecutor(8) as x:
        for i,j,b in x.map(one,[(i,j) for j in range(y0//th,(y1-1)//th+1) for i in range(x0//tw,(x1-1)//tw+1)]):
            if b is None:continue
            b=b.astype(f32);ax,ay,bx,by=max(x0,i*tw),max(y0,j*th),min(x1,i*tw+tw),min(y1,j*th+th);O[ay-y0:by-y0,ax-x0:bx-x0]=b[ay-j*th:by-j*th,ax-i*tw:bx-i*tw]
    # a: values, c: metres. its first value stands at E,N rounded down to the file's own grid
    np.savez(p,a=O,c=c,e=ox+x0*c,n=oy-y0*c);return O,c
def spot(tag,E,N):z=np.load(f'{RAW}/{tag}.npz');c=float(z['c']);return (E-float(z['e']))/c-.5,(float(z['n'])-N)/c-.5
GEO='https://data.geo.admin.ch/'
# ---------- the wide heights: one model of the whole country and what lies round it
wx,wz=grid(WN,WC,WO);WE,WNo=E0+wx,N1-wz;box=(E0+WO-300,N1-WO+300,E0+WO+WS+300,N1-WO-WS-300)
A,_=cog(GEO+'ch.swisstopo.swissaltiregio/swissaltiregio/swissaltiregio_2056_5728.tif',0,*box,'regio');bad=(A<-100)|(A>5000)
if bad.any():say('regio missing %.4f'%bad.mean());A=np.where(bad,cv2.resize(cv2.GaussianBlur(np.where(bad,A[~bad].mean(),A),k0,30),A.shape[::-1]),A).astype(f32)
F=rem(cv2.GaussianBlur(A,k0,.45),*spot('regio',WE,WNo));old=np.fromfile(W+'/far.f32',f32).reshape(2048,2048);d=np.abs(F[::2,::2]-old);say('wide heights',F.min(),F.max(),'against the present far map: middle %.1f m, 95%% below %.0f m'%(np.median(d),np.percentile(d,95)))
# ---------- the ring: 2 m ground and 2 m surface, square by square
gx0,gy0=(E0+RO-60)//1000*1000,((N1-RO+60)//1000+1)*1000;gw=(E0+RO+RS+60-gx0)//1000+1;gh=(gy0-(N1-RO-RS-60)-1)//1000+1
def items(c):
    p=f'{RAW}/list_{c[14:30]}.json'
    if os.path.exists(p):return json.load(open(p))
    a=wgs(gx0,gy0-gh*1000);b=wgs(gx0+gw*1000,gy0);u=GEO+'api/stac/v0.9/collections/%s/items?bbox=%f,%f,%f,%f&limit=100'%(c,a[0],a[1],b[0],b[1]);o=[]
    while u:j=json.loads(fetch(u));o+=[(f['id'],[v['href'] for q,v in f['assets'].items() if q.endswith('.tif')]) for f in j['features']];u=next((l['href'] for l in j['links'] if l['rel']=='next'),None)
    json.dump(o,open(p,'w'));return o
def newest(c,res):
    J={}
    for i,h in items(c):
        k=i.split('_')[-1];y=int(i.split('_')[1][:4]);e,n=map(int,k.split('-'))
        if not(gx0<=e*1000<gx0+gw*1000 and gy0-gh*1000<=n*1000<gy0):continue
        for v in h:
            if res in v and (k not in J or J[k][0]<y):J[k]=(y,v)
    return J
def small(u,n):   # the 2 m copy inside a large tiff, without loading the rest
    if n in KNOWN:return cv2.imread(KNOWN[n],cv2.IMREAD_UNCHANGED)
    d=fetch(u,None,(0,65535));o=struct.unpack('<I',d[4:8])[0] if d else 0
    while o and o<len(d)-2:
        m=struct.unpack('<H',d[o:o+2])[0];t={a:(ty,c,v) for a,ty,c,v in(struct.unpack('<HHII',d[o+2+i*12:o+14+i*12]) for i in range(m))};o=struct.unpack('<I',d[o+2+m*12:o+6+m*12])[0]
        if t[256][2]!=500:continue
        n_=t[324][1];rd=lambda q:[t[q][2]] if n_==1 else list(struct.unpack('<%dI'%n_,d[t[q][2]:t[q][2]+4*n_]));of,by=rd(324),rd(325);s16=lambda q:t[q][2]&65535 if t[q][0]==3 else t[q][2]
        # the pieces lie one behind the other: ask for all of them at once
        a,z=min(of),max(q+l for q,l in zip(of,by));w=fetch(u,None,(a,z-1)) if z-a<2*sum(by)+9999 else None;b=[w[q-a:q-a+l] if w else fetch(u,None,(q,q+l-1)) for q,l in zip(of,by)]
        g=[(256,4,1,500),(257,4,1,500),(258,3,1,32),(259,3,1,s16(259)),(262,3,1,1),(277,3,1,1),(317,3,1,s16(317) if 317 in t else 1),(322,4,1,s16(322)),(323,4,1,s16(323))];tab=8+2+12*(len(g)+3)+4;pos=[];q=tab+8*n_
        for x in b:pos.append(q);q+=len(x)
        g+=[(324,4,n_,pos[0] if n_==1 else tab),(325,4,n_,by[0] if n_==1 else tab+4*n_),(339,3,1,3)];f=b'II*\0'+struct.pack('<IH',8,len(g))+b''.join(struct.pack('<HHII',*x) for x in g)+b'\0\0\0\0'+struct.pack('<%dI'%n_,*pos)+struct.pack('<%dI'%n_,*by)+b''.join(b);p=f'{RAW}/{n}';open(p+'.t','wb').write(f);os.replace(p+'.t',p);KNOWN[n]=p;return img(f)
    return None
def join1(J,read,who):
    G=np.full((gh*500,gw*500),np.nan,f32)
    with cf.ThreadPoolExecutor(10) as x:
        for k,a in zip(J,x.map(lambda kv:read(kv[0],kv[1][1]),J.items())):
            e,n=map(int,k.split('-'));c,r=(e*1000-gx0)//2,(gy0-(n+1)*1000)//2
            if a is not None:a=a[:500,:500].astype(f32);a[a<-100]=np.nan;G[r:r+500,c:c+500]=a
    say(who,len(J),'squares, missing %.3f'%np.isnan(G).mean());return G
G=join1(newest('ch.swisstopo.swissalti3d','_2_2056'),lambda k,u:img(fetch(u,f'g_{k}.tif')),'ground')
D=join1(newest('ch.swisstopo.swisssurface3d-raster','_0.5_2056'),lambda k,u:small(u,f's_{k}.tif'),'surface')
rx,rz=grid(RN,RC,RO);cx,cy=(E0+rx-gx0)/2-.5,(gy0-N1+rz)/2-.5;have=(~np.isnan(G)).astype(f32);cF=rem(F,(rx-WO)/WC,(rz-WO)/WC)
h=rem(cv2.GaussianBlur(np.nan_to_num(G),k0,.9)/np.maximum(cv2.GaussianBlur(have,k0,.9),1e-3),cx,cy);m=(rem(cv2.erode(have,np.ones((5,5))),cx,cy,cv2.INTER_LINEAR)>.99).astype(f32)
if m.min()<1:   # abroad: the wide map takes over, shifted so that the two meet
    d=np.where(m>0,h-cF,0).astype(f32);w=cv2.GaussianBlur(m,k0,40);off=cv2.GaussianBlur(d,k0,40)/np.maximum(w,1e-3)*np.clip(w*4,0,1);t=ss(0,14,cv2.distanceTransform((m>0).astype(np.uint8),cv2.DIST_L2,5));h=h*t+(cF+off)*(1-t);say('filled abroad %.3f'%(1-m.mean()))
H=h.astype(f32);i0=-RO//RC;nr=np.fromfile(W+'/near.f32',f32).reshape(2048,2048)
q=rem(nr,(rx-0)/3,(rz-0)/3);b=(np.minimum(np.minimum(rx,rz),SIZE-np.maximum(rx,rz)));seam=(b>40)&(b<230);say('ring heights',H.min(),H.max(),'at the seam to the inner square: middle %.2f m, 99%% below %.1f m'%(np.median(np.abs(H-q)[seam]),np.percentile(np.abs(H-q)[seam],99)))
# still water is level to the centimetre
def water(M,c,area):
    f=cv2.GaussianBlur(np.maximum(np.abs(cv2.Sobel(M,cv2.CV_32F,1,0)),np.abs(cv2.Sobel(M,cv2.CV_32F,0,1))),k0,.8)<.02*c;n,l,s,_=cv2.connectedComponentsWithStats(f.astype(np.uint8),connectivity=4);k=np.zeros(n,bool);k[1:]=s[1:,4]*c*c>area;return cv2.dilate(k[l].astype(np.uint8),np.ones((3,3)))
wr,ww=water(H,RC,6000),water(F,WC,40000);say('water %.4f of the ring, %.4f of the wide map'%(wr.mean(),ww.mean()))
def bed(M,N,c,o,x,z):   # as in build/place.mjs: the lake gets a bed, and all other low ground stays above its level
    if not LAKE:return M
    (x0,z0,x1,z1),L=LAKE;wet=(M<L+(1 if c<9 else 2))&(x>x0)&(x<x1)&(z>z0)&(z<z1);d=cv2.distanceTransform(wet.astype(np.uint8),cv2.DIST_L2,5);return np.where(wet,L-.6-np.minimum(60,d*c*.33),np.maximum(M,L+.8)).astype(f32)
Hb,Fb=bed(H,RN,RC,RO,rx,rz),bed(F,WN,WC,WO,wx,wz)
# ---------- photos
def mosaic(url,tag,z,E,N,th=16):
    X,Y=web(E,N,z);x0,x1,y0,y1=int(X.min()),int(X.max()),int(Y.min()),int(Y.max());M=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256,3),np.uint8)
    with cf.ThreadPoolExecutor(th) as x:
        for (a,b),im in x.map(lambda t:(t,img(fetch(url(z,*t),f'{tag}_{z}_{t[0]}_{t[1]}.jpg'),cv2.IMREAD_COLOR)),[(x,y) for x in range(x0,x1+1) for y in range(y0,y1+1)]):
            if im is not None:M[(b-y0)*256:(b-y0+1)*256,(a-x0)*256:(a-x0+1)*256]=im
    return M,((X-x0)*256-.5).astype(f32),((Y-y0)*256-.5).astype(f32)
SI=lambda z,x,y:f'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg'
S2=lambda z,x,y:f'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'
def photo(n,c,o,z,blur,url=SI,tag='si.jpg'):   # in quarters, the numbers for all of it at once would fill the memory
    p=f'{RAW}/photo_{tag[:2]}_{z}.npy'
    if os.path.exists(p):return np.load(p)
    P=np.zeros((n,n,3),np.uint8);s=2048;i=(np.arange(n)+.5)*c+o
    for a in range(0,n,s):
        for b in range(0,n,s):E,N=np.meshgrid(E0+i[b:b+s],N1-i[a:a+s]);M,X,Y=mosaic(url,tag,z,E,N);P[a:a+s,b:b+s]=cv2.remap(cv2.GaussianBlur(M,k0,blur) if blur else M,X,Y,cv2.INTER_LINEAR)
    np.save(p,P);return P
PN=8192;V=photo(PN,5,WO-5,15,.6);say('wide photo');R=photo(PN,2,RO-2,16,.45);say('ring photo')
blank=lambda I:cv2.morphologyEx(((I.min(2)>=252)|(I.max(2)<=3)).astype(np.uint8),cv2.MORPH_OPEN,np.ones((9,9)))
def join(a,b,bad,grow,near=None):   # a where there is a picture, b elsewhere, in a's colours
    ok=1-cv2.dilate(bad,np.ones((grow,grow)));o=cv2.resize(ok,(1024,1024),interpolation=cv2.INTER_NEAREST)[...,None].astype(f32);A,B=(cv2.resize(q,(1024,1024),interpolation=cv2.INTER_AREA).astype(f32) for q in(a,b));mean=lambda q:(q*o).sum((0,1))/o.sum();ka,kb=mean(A),mean(B);g=np.minimum(1.6,(mean((A-ka)**2)/mean((B-kb)**2))**.5);t=np.clip(cv2.distanceTransform(ok,cv2.DIST_L2,5)/grow/2,0,1)
    for r in range(0,len(a),1024):q=t[r:r+1024,:,None];a[r:r+1024]=np.clip(a[r:r+1024]*q+((b[r:r+1024].astype(f32)-kb)*g+ka)*(1-q),0,255)
    return a
bad=blank(V);say('no picture on %.3f of the wide map'%bad.mean())
if bad.mean()>.0001:V=join(V,photo(PN,5,WO-5,14,0,S2,'s2.jpg'),bad,31)
bad=blank(R)
if bad.mean()>.0001:say('no picture on %.3f of the ring'%bad.mean());x,z=grid(PN,2,RO-1);R=join(R,rem(V,(x-WO+5)/5-.5,(z-WO+5)/5-.5),bad,41);del x,z
# lifted shadows and pale snow, exactly as in build/real.py, and over the same number of metres: so all pictures of a place look as if taken in one light
def tone(P,c,wet):   # wet: a lake is blue of itself
    n=round(len(P)*c/12);l=cv2.GaussianBlur(cv2.resize(P,(n,n),interpolation=cv2.INTER_AREA).astype(f32)@(np.array([.1,.6,.3],f32)/255),k0,9);w=cv2.resize(cv2.dilate(wet,np.ones((3,3))),P.shape[:2],interpolation=cv2.INTER_LINEAR).astype(f32);O=np.empty_like(P);S=lambda a,c,x:ss(a,c,x)
    for r in range(0,len(P),1024):
        e=8;a,b=max(0,r-e),min(len(P),r+1024+e);B=cv2.GaussianBlur(P[a:b],k0,1.2)[r-a:r-a+1024].astype(f32)/255;b_,g,r_=B[...,0],B[...,1],B[...,2];t=(S(1.05,1.27,b_/np.maximum(g,.02))*S(1.05,1.34,b_/np.maximum(r_,.02))*S(.10,.20,b_)*(1-w[r:r+1024]))[...,None]
        q=P[r:r+1024].astype(f32)/255;v=q[...,0]*(1.02+.42*S(.22,.60,b_));f=np.clip(q*(1-t)+np.minimum(v,.93)[...,None]*np.array([1.,.985,.965],f32)*t,0,1)
        y,x=np.mgrid[r:r+1024,0:len(P)].astype(f32);s=cv2.remap(l,(x+.5)*n/len(P)-.5,(y+.5)*n/len(P)-.5,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE);L=f@np.array([.1,.6,.3],f32);g=np.clip(.40/np.clip(s,.06,1),.75,2.6)**.62;d=np.clip((.33-L)/.25,0,1)[...,None]
        blue=np.clip((f[...,0]-f[...,2])/np.maximum(L,.03),0,.6)[...,None]*d;f=f*g[...,None]*(1-.75*blue*np.array([1,.02,-.06],f32));O[r:r+1024]=np.clip(f*255,0,255)
    return O
raw=R.copy();rawV=V.copy();near=cv2.imread(OUT+'/near.webp');R,j=meet(tone(R,2,wr),2,RO-2,near,1.5,-1.5,500);say('ring beside the near photo: colours were %.1f%% apart in the middle'%(j*100));V,j=meet(tone(V,5,ww),5,WO-5,R,2,RO-2,1500);say('wide beside the ring: %.1f%%'%(j*100))
print('  photos %.1f + %.1f MB'%(picture(OUT,'ring',R,55),picture(OUT,'wide',V,50)),flush=True)
# ---------- which trees: the forest inventory knows the share of leaf trees for every 20 m of wood
MX,_=cog(GEO+'ch.bafu.landesforstinventar-waldmischungsgrad/landesforstinventar-waldmischungsgrad/landesforstinventar-waldmischungsgrad_2056.tif',1,*box,'mix');MX=np.where(MX>127,-1,MX);MX[MX>100]=-1;mw=(MX>=0).astype(f32);say('woods on %.3f of the wide map, leaf trees %.2f of them'%(mw.mean(),(MX*mw).sum()/mw.sum()/100))
ms=cv2.GaussianBlur(MX*mw/100,k0,.7);mb=cv2.GaussianBlur(mw,k0,.7)
def share(x,z):
    q=spot('mix',E0+x,N1-z);f=at if x.ndim==1 else lambda A,x,y:rem(A,x,y,cv2.INTER_LINEAR);b=f(mb,*q);return f(ms,*q)/np.maximum(b,1e-3),b
# ---------- what stands in the ring, found as in build/real.py: trees where the crowns peak, houses as boxes
C=np.nan_to_num(D-G,nan=0);C[(C<0)|(C>60)]=0;pe,pn=np.meshgrid(np.arange(C.shape[1],dtype=f32)*2+1+gx0-E0,np.arange(C.shape[0],dtype=f32)*2+1+N1-gy0);p2=rem(cv2.GaussianBlur(raw,k0,.6),(pe-RO+2)/2-.5,(pn-RO+2)/2-.5,cv2.INTER_LINEAR).astype(f32)
b_,g_,r_=p2[...,0],p2[...,1],p2[...,2];green=((g_>r_)&(g_>b_*.98))|(p2.mean(2)<62);g=np.nan_to_num(G);sl=np.hypot(cv2.Sobel(g,cv2.CV_32F,1,0,scale=1/16),cv2.Sobel(g,cv2.CV_32F,0,1,scale=1/16))
rough=cv2.GaussianBlur(np.abs(cv2.Laplacian(C,cv2.CV_32F)),k0,1.2);solid=cv2.morphologyEx(((C>2.6)&(C<22)&(rough<2.4)&~green&(sl<.75)&(g<LIVE)).astype(np.uint8),cv2.MORPH_OPEN,np.ones((3,3),np.uint8));n,lab,st,_=cv2.connectedComponentsWithStats(solid,connectivity=4);HS=[];roof=np.zeros_like(solid)
for k in range(1,n):
    x,y,w,l,ar=st[k]
    if not 9<=ar<=900:continue
    q=lab[y:y+l,x:x+w]==k;(mx,my),(a,c),an=cv2.minAreaRect(np.argwhere(q)[:,::-1].astype(f32));a+=1;c+=1
    if a*c<9 or ar/(a*c)<.55 or max(a,c)/min(a,c)>5:continue
    if a<c:a,c,an=c,a,an+90
    p=p2[y:y+l,x:x+w][q].mean(0);HS.append([pe[0,0]+(x+mx)*2,pn[0,0]+(y+my)*2,a*2,c*2,float(np.percentile(C[y:y+l,x:x+w][q],70)),an%180,*p]);roof[y:y+l,x:x+w][q]=1
HS=np.array(HS,f32).reshape(-1,9)
# a box with no other within 250 m, or on ground that is wood or scree for the inventory, is a rock more often than a hut: only the lower ones stay
c_=np.zeros((gh*4+3,gw*4+3),int);ix,iy=((HS[:,0]-pe[0,0])/250+1).astype(int),((HS[:,1]-pn[0,0])/250+1).astype(int);np.add.at(c_,(iy,ix),1);nb=sum(c_[iy+a,ix+b] for a in(-1,0,1) for b in(-1,0,1));hy=at(H,(HS[:,0]-RO)/RC,(HS[:,1]-RO)/RC);inside=lambda x,z:(x>30)&(z>30)&(x<SIZE-30)&(z<SIZE-30);part=lambda x,z:(x>RO+60)&(z>RO+60)&(x<RO+RS-60)&(z<RO+RS-60)&~inside(x,z)
HS=HS[((nb>1)|(hy<1300))&part(HS[:,0],HS[:,1])]
C[cv2.dilate(roof,np.ones((3,3)))>0]=0;S=cv2.GaussianBlur(C,k0,.7);pk=(S==cv2.dilate(S,np.ones((3,3))))&(S>2.4)&green&((S>=cv2.dilate(S,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5)))-.01)|(S<16))&(sl<1.75)&(g<LINE)&~((sl>1.15)&(g>LINE-450));y,x=np.nonzero(pk);rn=np.random.default_rng(5);tx=pe[0,x]+rn.uniform(-.8,.8,len(x));tz=pn[y,0]+rn.uniform(-.8,.8,len(x));th=C[y,x];p=p2[y,x];lum=p.mean(1);warm=(p[:,1]-p[:,0])/np.maximum(lum,1)
sh,kn=share(tx,tz);guess=(g[y,x]+rn.normal(0,110,len(x))-(lum-70)*3.5-(warm-.12)*700<DECID);leaf=np.where(kn>.25,rn.random(len(x))<sh,guess);inn=inside(tx,tz)
tr=np.fromfile(W+'/trees.f32',f32).reshape(-1,4);say('inside the inner square: %d trees here, %d in the present file. leafy %.2f, there %.2f'%(inn.sum(),len(tr),leaf[inn].mean() if inn.any() else 0,tr[:,3].mean() if len(tr) else 0))
k=part(tx,tz)&(th>3);tx,tz,th,leaf,p=tx[k],tz[k],th[k],leaf[k],p[k];say(len(tx),'trees, %.2f leafy, mean height %.0f m,'%(leaf.mean(),th.mean()),len(HS),'houses in the ring')
# ---------- the two maps: high half how much is covered, low half how much of that is leaf trees. where nothing grows the low half says 1 water 2 snow and ice
crown=(cv2.dilate(C*(green|(C>8)),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(3,3)))>3)&(g<LINE+80);mapx,mapz=grid(2048,8,RO+2);cr=rem(cv2.GaussianBlur(crown.astype(f32),k0,1.8),(E0+mapx-gx0)/2-.5,(gy0-N1+mapz)/2-.5,cv2.INTER_LINEAR);hr=cv2.resize(H,(2048,2048),interpolation=cv2.INTER_AREA);a,b=share(mapx,mapz);lr=np.where(b>.1,a,ss(DECID+200,DECID-200,hr))
vx,vz=grid(2048,20,WO+5);a,cw=share(vx,vz);cut=lambda A:cv2.resize(A,(2048,2048),interpolation=cv2.INTER_AREA);hw=cut(F);lw=np.where(cw>.05,a,ss(DECID+200,DECID-200,hw))
# the inventory draws its woods with a broad brush and ends at the border. the survey of the ring knows better: learn from it how woods look from above, once with the help of the inventory and once without
wet=cut(ww.astype(f32));inv=cw.copy();q=cut(V).astype(f32);l=q.mean(2)+2;gl=cv2.cvtColor(V,cv2.COLOR_BGR2GRAY).astype(f32);sd=cut(np.abs(gl-cv2.GaussianBlur(gl,k0,1.6)));gx,gz=cv2.Sobel(hw,cv2.CV_32F,1,0,scale=1/160),cv2.Sobel(hw,cv2.CV_32F,0,1,scale=1/160);w9=cv2.GaussianBlur(q,k0,3);sd9=cv2.GaussianBlur(sd,k0,2)
X=np.stack([l,np.log(l),q[...,1]/l,q[...,0]/l,sd,sd9/l,hw/1000,np.hypot(gx,gz),np.log(w9.mean(2)+2),w9[...,1]/w9.sum(2),inv,cv2.GaussianBlur(inv,k0,2)],-1).astype(f32).reshape(-1,12);truth=rem(cr,(vx-RO-4)/8,(vz-RO-4)/8,cv2.INTER_LINEAR).ravel();known=((np.abs(vx-3072)<7900)&(np.abs(vz-3072)<7900)&(wet<.5)&(hw<LINE+100)).ravel()
rn=np.random.default_rng(3);i=rn.permutation(np.nonzero(known)[0])[:120000];t,v=i[:90000],i[90000:]
def learn(n):   # which of the first n columns to use; all their products too
    a=X[t][:,:n];m,s=a.mean(0),a.std(0)+1e-6;u=[(j,k) for j in range(n) for k in range(j,n)];ex=lambda o:(lambda z:np.concatenate([np.ones((len(z),1),f32),z]+[(z[:,j]*z[:,k])[:,None] for j,k in u],1))(np.clip((X[o][:,:n]-m)/s,-4,4));A=ex(t).astype(np.float64);y=truth[t].astype(np.float64);w=np.zeros(A.shape[1])
    for _ in range(12):p=1/(1+np.exp(-np.clip(A@w,-30,30)));r=p*(1-p)+1e-4;w+=np.linalg.solve(A.T@(A*r[:,None])+np.eye(len(w))*3,A.T@(y-p)-3*w)
    return lambda o:np.concatenate([1/(1+np.exp(-np.clip(ex(o[k:k+200000])@w.astype(f32),-30,30))) for k in range(0,len(o),200000)]) if len(o) else np.zeros(0,f32)
both,eye=learn(12),learn(10);ok=lambda f:((f(v)>.5)==(truth[v]>.5)).mean();say('woods of the ring: survey %.3f, inventory %.3f. of ground not learnt from is right: inventory alone %.3f, with the picture %.3f, picture alone %.3f'%((truth[known]>.5).mean(),(inv.ravel()[known]>.5).mean(),((inv.ravel()[v]>.5)==(truth[v]>.5)).mean(),ok(both),ok(eye)))
gone=ss(200,450,cv2.distanceTransform((inv<.05).astype(np.uint8),cv2.DIST_L2,5)*20);o=np.nonzero((hw.ravel()<LINE+60)&(wet.ravel()<.5))[0];pa,pb=np.zeros(2048*2048,f32),np.zeros(2048*2048,f32);pa[o]=both(o);pb[o]=eye(o);g_=gone*ss(LINE+60,LINE-250,hw);cw=ss(.12,.88,pa.reshape(2048,2048)*(1-g_)+pb.reshape(2048,2048)*g_);say('wide map: woods on %.3f; beyond the inventory (%.3f of it) on %.3f'%((cw>.5).mean(),(g_>.5).mean(),(cw[g_>.5]>.5).mean() if (g_>.5).any() else 0))
def half(c,l,wet,pic,h):
    q=pic.astype(f32);m=q.mean(2)+1;white=(m>150)&((q.max(2)-q.min(2))/m<.16)&(h>2300);c=np.clip(c,0,1)*(wet<.5);a=(np.round(c*5)*3).astype(np.uint8);b=np.where(a>0,np.round(np.clip(l,0,1)*3)*5,np.where(wet>=.5,1,np.where(white,2,0))).astype(np.uint8);return a<<4|b
hr2=cut(H);w1,w2=half(cr,lr,cut(wr.astype(f32)),cut(R),hr2),half(cw,lw,wet,cut(V),hw)
# ---------- files
ci=((tz-RO)//TL).astype(int)*NT+((tx-RO)//TL).astype(int);o=np.lexsort((np.random.default_rng(7).random(len(tx)),ci));tx,tz,th,leaf,p,ci=(q[o] for q in(tx,tz,th,leaf,p,ci));u8=lambda a:np.clip(np.round(a),0,255).astype(np.uint8).tobytes();cnt=np.bincount(ci,minlength=NT*NT).astype('<u2').tobytes()
B=cnt+u8(((tx-RO)%TL)*2-.25)+u8(((tz-RO)%TL)*2-.25)+u8(np.round(th*2)*2)+(((leaf>0).astype(np.uint8)<<7)|(np.clip(p.mean(1)/2,0,127)).astype(np.uint8)&0x78).tobytes()
B+=np.round((HS[:,0]-RO)*4).astype('<u2').tobytes()+np.round((HS[:,1]-RO)*4).astype('<u2').tobytes()+u8(HS[:,2]*2)+u8(HS[:,3]*2)+u8(HS[:,4]*4)+u8(HS[:,5]/180*255.9-.5)+u8(HS[:,8])+u8(HS[:,7])+u8(HS[:,6])
S_=store(OUT,Hb,Fb,w1,w2,B,len(tx),len(HS),PN)
Hb.tofile(RAW+'/ring.f32');Fb.tofile(RAW+'/wide.f32')
tot=sum(S_)+sum(os.path.getsize(f'{OUT}/{q}.webp') for q in('ring','wide'))/1e6;say('ring %.1f + wide %.1f + wood %.1f + stand %.1f MB, with the photos %.1f MB'%(*S_,tot))
look(f'{RAW}/look_ring.jpg',R,H,RC,RO,w1,HS);look(f'{RAW}/look_wide.jpg',V,F,WC,WO,w2);say('done')
