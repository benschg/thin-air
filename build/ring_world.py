# The country round a place outside Switzerland, in the same form as ring.py does: python build/ring_world.py <place> <work folder>      after build/world.py
# maunakea: heights USGS 3DEP, photo USGS (both public domain). everest: the heights are those of the present files (Copernicus GLO-30: there is nothing finer that is open),
# with ribs made up along the fall line as in world.py, for Everest, Lhotse and Nuptse themselves lie in the ring. the photo is Sentinel-2 at its full 10 m, where the present one has 20.
# There are no trees and houses in the two: woods there are left to the photo.
import sys,os,time,urllib.request,concurrent.futures as cf
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));import s2;from ringlib import *
name,work=sys.argv[1:3];W=os.path.join(work,name);RAW=W+'/ring';os.makedirs(RAW,exist_ok=True);OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets',name);T0=time.time()
say=lambda *a:print(name,'%4d s'%(time.time()-T0),*a,flush=True)
# as in world.py
LAT,LON={'everest':(28.0005,86.8745),'maunakea':(19.8215,-155.4730)}[name]
R1=6378137.;e2=.00669438;sl_=math.sin(math.radians(LAT));KN=math.pi/180*R1*(1-e2)/(1-e2*sl_**2)**1.5;KE=math.pi/180*R1*math.cos(math.radians(LAT))/(1-e2*sl_**2)**.5
geo=lambda x,z:(LAT-(z-SIZE/2)/KN,LON+(x-SIZE/2)/KE);web=lambda la,lo,z:((lo+180)/360*2.**z,(1-np.arcsinh(np.tan(np.radians(la)))/np.pi)/2*2.**z)
def fetch(u,p):
    if os.path.exists(p):return open(p,'rb').read()
    for t in range(5):
        try:d=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0 terrain-bake'}),timeout=120).read();open(p+'.t','wb').write(d);os.replace(p+'.t',p);return d
        except urllib.error.HTTPError as e:
            if e.code in(400,404):return None
            time.sleep(1+2*t)
        except Exception:time.sleep(1+2*t)
    say('missing',u);return None
ring,wide=grid(RN,RC,RO),grid(WN,WC,WO);old=np.fromfile(W+'/far.f32',f32).reshape(2048,2048);nr=np.fromfile(W+'/near.f32',f32).reshape(2048,2048);cut=lambda A:cv2.resize(A,(2048,2048),interpolation=cv2.INTER_AREA)
def seam(H):x,z=ring;b=np.minimum(np.minimum(x,z),SIZE-np.maximum(x,z));m=(b>40)&(b<230);d=np.abs(H-rem(nr,x/3,z/3))[m];say('ring heights',H.min(),H.max(),'at the seam to the inner square: middle %.2f m, 99%% below %.1f m'%(np.median(d),np.percentile(d,99)))
if name=='maunakea':
    M0=20037508.342789244;wm=lambda la,lo:(lo/180*M0,np.arcsinh(np.tan(np.radians(la)))/np.pi*M0)
    def heights(g,o,s,tag,m,n=1100):   # out of the survey's own server, in m x m pieces. in web metres, where a square stays a square
        a=wm(*geo(o-60,o+s+60));b=wm(*geo(o+s+60,o-60));L=max(b[0]-a[0],b[1]-a[1]);x,y=a[0],b[1];G=np.zeros((m*n,m*n),f32)
        def q(t):
            i,j=t;bb=f'{x+L*i/m},{y-L*(j+1)/m},{x+L*(i+1)/m},{y-L*j/m}';return i,j,img(fetch(f'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?bbox={bb}&bboxSR=3857&imageSR=3857&size={n},{n}&format=tiff&pixelType=F32&interpolation=RSP_BilinearInterpolation&f=image',f'{RAW}/{tag}_{i}{j}.tif'))
        with cf.ThreadPoolExecutor(4) as ex:
            for i,j,a in ex.map(q,[(i,j) for i in range(m) for j in range(m)]):G[j*n:j*n+n,i*n:i*n+n]=a
        G[G<-50]=0;X,Y=wm(*geo(*g));return rem(cv2.GaussianBlur(G,k0,.5),(X-x)/L*m*n-.5,(y-Y)/L*m*n-.5)
    H=heights(ring,RO,RS,'dem',4);seam(H);F=heights(wide,WO,WS,'demw',4);d=np.abs(F[::2,::2]-old);say('wide heights',F.min(),F.max(),'against the present far map: middle %.1f m, 95%% below %.0f m'%(np.median(d),np.percentile(d,95)))
    US=lambda z,x,y:f'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}'
    def photo(n,c,o,z,blur):
        p=f'{RAW}/photo_us_{z}.npy'
        if os.path.exists(p):return np.load(p)
        P=np.zeros((n,n,3),np.uint8);s=2048;i=(np.arange(n)+.5)*c+o
        for a in range(0,n,s):
            for b in range(0,n,s):
                X,Y=web(*geo(*np.meshgrid(i[b:b+s],i[a:a+s])),z);x0,x1,y0,y1=int(X.min()),int(X.max()),int(Y.min()),int(Y.max());M=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256,3),np.uint8)
                with cf.ThreadPoolExecutor(12) as ex:
                    for (u,v),t in ex.map(lambda t:(t,img(fetch(US(z,*t),f'{RAW}/us_{z}_{t[0]}_{t[1]}.jpg'),cv2.IMREAD_COLOR)),[(u,v) for u in range(x0,x1+1) for v in range(y0,y1+1)]):
                        if t is not None:M[(v-y0)*256:(v-y0+1)*256,(u-x0)*256:(u-x0+1)*256]=t
                P[a:a+s,b:b+s]=cv2.remap(cv2.GaussianBlur(M,k0,blur),((X-x0)*256-.5).astype(f32),((Y-y0)*256-.5).astype(f32),cv2.INTER_LINEAR)
        np.save(p,P);return P
    PN=8192;V=photo(PN,5,WO-5,15,.5);say('wide photo');R=photo(PN,2,RO-2,16,.45);say('ring photo, empty %.4f, wide %.4f'%((R.max(2)<3).mean(),(V.max(2)<3).mean()))
    lut=np.clip((np.arange(256)/255.)**.86*1.12*255,0,255).astype(np.uint8);R,V=lut[R],lut[V]
    # the wide picture is patched together from many flights, some of them over clouds: it only gives the fine marks, the colours come from the cloudless year of the satellite
    S=cv2.resize(cv2.imread(OUT+'/far.webp'),(PN,PN),interpolation=cv2.INTER_CUBIC);G=cv2.cvtColor(V,cv2.COLOR_BGR2GRAY).astype(f32);bad=cv2.GaussianBlur(cv2.dilate(((V.min(2)>185)|(V.max(2)<3)).astype(np.uint8),np.ones((41,41))).astype(f32),k0,15);k=(1-bad);low=cv2.GaussianBlur(G*k,k0,24)/np.maximum(cv2.GaussianBlur(k,k0,24),.02);q=np.clip((G+6)/(low+6),.45,1.9);q=1+(q-1)*k*.9;own=cv2.GaussianBlur(S,k0,1.)
    for y in range(0,PN,1024):V[y:y+1024]=np.clip(own[y:y+1024]*q[y:y+1024,:,None],0,255)
    say('clouds and gaps on %.3f of the wide picture'%(bad>.5).mean());del S,G,q,own,low,k,bad;w1=w2=np.zeros((2048,2048),np.uint8)
else:
    PN=4096;rn=np.random.default_rng(21)
    def noise(s):a=cv2.GaussianBlur(rn.standard_normal((4096,4096)).astype(f32),k0,s);return a/a.std()
    def slopes(H,c):return cv2.Sobel(H,cv2.CV_32F,1,0,scale=1/8/c),cv2.Sobel(H,cv2.CV_32F,0,1,scale=1/8/c)
    I,J=np.meshgrid(np.arange(4096,dtype=f32),np.arange(4096,dtype=f32))
    def combed(N,gx,gz,steps,st):   # noise drawn out along the fall line
        l=np.sqrt(gx*gx+gz*gz)+1e-3;u,v=gx/l,gz/l;A=N.copy();q=1.
        for s in(1,-1):
            x,y=I.copy(),J.copy()
            for k in range(steps):a,b=rem(u,x,y,cv2.INTER_LINEAR),rem(v,x,y,cv2.INTER_LINEAR);x+=s*st*a;y+=s*st*b;w=1-(k+1)/(steps+1);A+=w*rem(N,x,y,cv2.INTER_LINEAR);q+=w
        return A/A.std()
    def lit(H,c,reach):   # sunlight on every slope that day, with the shadows of the mountains
        a,e=math.radians(138),math.radians(60.8);S=(math.sin(a)*math.cos(e),math.sin(e),-math.cos(a)*math.cos(e));gx,gz=slopes(H,c);L=np.clip((-gx*S[0]+S[1]-gz*S[2])/np.sqrt(1+gx*gx+gz*gz),0,1);sh=np.full(H.shape,1.,f32);t=c*2.
        while t<reach:sh=np.minimum(sh,1-ss(-.02*t-2,.02*t+4,rem(H,I+S[0]*t/c,J+S[2]*t/c,cv2.INTER_LINEAR)-H-S[1]*t));t*=1.15
        return L*sh
    D={(a,b):cv2.imread(f'{W}/raw/cop_N{a}_00_E0{b}.tif',-1) for a in(28,27) for b in(86,87)};A=np.vstack([np.hstack([D[a,86],D[a,87]]) for a in(28,27)]);h=lambda g:(lambda la,lo:rem(A,(lo-86)*3600-.5,(29-la)*3600-.5))(*geo(*g))
    TOP=8749/A.max();lift=lambda M:M*(1+(TOP-1)*ss(8300,8740,M));H0,F0=lift(cv2.GaussianBlur(h(ring),k0,3.1)),lift(cv2.GaussianBlur(h(wide),k0,.8));say('heights')
    # the bands of that day at 10 m, over all of the wide map
    E,N=s2.utm(28.,86.874,87);x0,y1=round((E-21600)/20)*20,round((N+21600)/20)*20;bands={}
    for b in('blue','green','red','nir'):
        p=f'{RAW}/{b}_10.npy'
        if not os.path.exists(p):
            M=np.zeros((4320,4320),np.uint16)
            for q in('45RVL','45RWL','45RVM','45RWM'):
                a=json.loads(fetch(f'https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_{q}_20240401_0_L2A',f'{RAW}/{q}.json'))['assets'][b];T=a['proj:transform'];X,Y=int((x0-T[2])/10),int((T[5]-y1)/10)
                if X<10980 and Y<10980 and X+4320>0 and Y+4320>0:w=s2.window(a['href'],0,X,Y,X+4320,Y+4320);M=np.where((M==0)&(w>0),w,M)
            np.save(p,M);say(b,'empty %.4f'%(M==0).mean())
        bands[b]=np.load(p).astype(f32)/1e4
    def sat(c,o):   # what the satellite saw, dots of c metres
        E,N=s2.utm(*geo(*grid(4096,c,o+c/2)),87);return np.stack([rem(bands[b],(E-x0)/10-.5,(y1-N)/10-.5) for b in('blue','green','red','nir')],-1)
    def skin(H0,c,o,amount):   # the made up shape, and a picture that goes with it: as in world.py
        P4=sat(c,o-c/2);S=cv2.GaussianBlur(H0,k0,9/c);L=lit(S,c,9000);L=cv2.GaussianBlur(L,k0,max(.8,2.2/c))[...,None];P4=np.clip(P4*math.sin(math.radians(60.8))/(L*.86+np.array([.20,.15,.11,.08],f32)*.75+.02),0,1.1);l=P4[...,:3].mean(-1);sP=ss(.34,.62,l)*ss(1.42,1.12,P4[...,2]/np.maximum(P4[...,0],.02))
        gx,gz=slopes(cv2.GaussianBlur(H0,k0,27/c),c);steep=ss(.55,1.25,np.sqrt(gx*gx+gz*gz));sharp=lambda a:np.abs(a)**.8*1.25-1;q=4./c
        H=(H0+(-sharp(combed(noise(5.2*q),gx,gz,26,2.*q))*7.5-sharp(combed(noise(2.3*q),gx,gz,20,1.4*q))*3.2)*steep*(1-.35*sP)*amount).astype(f32)
        fp=(H-cv2.GaussianBlur(H,k0,max(1.5,12/c)));gn=np.stack([noise(1.),noise(4*q)],-1);snow=np.clip(sP+(ss(1.2,-1.6,fp)-.5)*steep*1.1*ss(.02,.3,sP+.10*steep)*ss(1.02,.6,sP),0,1);snow=ss(.30,.70,snow)
        w=(sP<.35).astype(f32);b=18/c;W_=cv2.GaussianBlur(w,k0,b);rock=cv2.GaussianBlur(np.where((sP<.35)[...,None],P4[...,:3],0),k0,b)/np.maximum(W_,.02)[...,None];wq=np.clip(W_*5,0,1)[...,None];rock=rock*wq+np.array([.105,.130,.150],f32)*(1-wq)
        rk=np.where((sP<.35)[...,None],P4[...,:3]*.6+rock*.4,rock);rk=np.clip(rk,.035,.42)*(1+.10*gn[...,:1]+.08*gn[...,1:])*(1+np.clip(fp*.07,-.3,.3)*steep)[...,None];white=np.array([.86,.83,.80],f32)*(1+.018*gn[...,1:])*(.86+.14*np.clip(l/.75,0,1.1))[...,None];C=rk*(1-snow[...,None])+white*snow[...,None]
        return H,np.clip(np.where(C<.0031308,C*12.92,1.055*np.clip(C,1e-4,1)**(1/2.4)-.055)*255,0,255).astype(np.uint8),snow
    H,R,s1=skin(H0,RC,RO,1.);seam(H);F,V,s2_=skin(F0,WC,WO,.75);say('shape and pictures');w1,w2=(np.where(cut(s)>.5,2,0).astype(np.uint8) for s in(s1,s2_))
near=cv2.imread(OUT+'/near.webp');c1,c2=RS/PN,WS/PN;R,j=meet(R,c1,RO-RC/2,near,1.5,-1.5,500);say('ring beside the near photo: colours were %.1f%% apart in the middle'%(j*100));V,j=meet(V,c2,WO-WC/2,R,c1,RO-RC/2,1500);say('wide beside the ring: %.1f%%'%(j*100))
size=picture(OUT,'ring',R,80 if PN<5000 else 62)+picture(OUT,'wide',V,80 if PN<5000 else 60);S=store(OUT,H,F,w1,w2,bytes(NT*NT*2),0,0,PN);H.tofile(RAW+'/ring.f32');F.tofile(RAW+'/wide.f32');say('ring %.1f + wide %.1f + wood %.1f + stand %.1f MB, with the photos %.1f MB'%(*S,sum(S)+size))
look(RAW+'/look_ring.jpg',R,H,RC,RO,w1);look(RAW+'/look_wide.jpg',V,F,WC,WO,w2);say('done')
