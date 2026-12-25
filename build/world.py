# Fetches a real place outside Switzerland, in the same form as real.py does: python build/world.py <place> <work folder>
# everest: heights Copernicus DEM GLO-30, colours from the raw bands of one clear day of Sentinel-2 (1 April 2024). maunakea: heights and photo USGS (3DEP, public domain), far photo Sentinel-2 cloudless 2016
# The satellite sees 30 m where the game needs 3: the fine flutes, ribs and ice blocks in the Himalaya are made up, along the fall line of the measured slopes.
import sys,os,json,math,urllib.request,concurrent.futures as cf
os.environ.setdefault('OPENCV_LOG_LEVEL','ERROR')
import numpy as np,cv2
name,work=sys.argv[1],sys.argv[2];W=os.path.join(work,name);os.makedirs(W+'/raw',exist_ok=True);OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets',name);os.makedirs(OUT,exist_ok=True)
FINE,CELL,FAR,FCELL=2048,3,2048,20;SIZE=FINE*CELL;FOFF=(SIZE-FAR*FCELL)/2;k0=(0,0)
# the middle of the 6.1 km square
LAT,LON={'everest':(28.0005,86.8745),'maunakea':(19.8215,-155.4730)}[name]
R1=6378137.;e2=.00669438;sl_=math.sin(math.radians(LAT));KN=math.pi/180*R1*(1-e2)/(1-e2*sl_**2)**1.5;KE=math.pi/180*R1*math.cos(math.radians(LAT))/(1-e2*sl_**2)**.5
geo=lambda x,z:(LAT-(z-SIZE/2)/KN,LON+(x-SIZE/2)/KE)   # metres in the square to latitude and longitude
web=lambda la,lo,z:((lo+180)/360*2.**z,(1-np.arcsinh(np.tan(np.radians(la)))/np.pi)/2*2.**z)
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1));f32=np.float32
def fetch(u,p):
    if os.path.exists(p):return open(p,'rb').read()
    for t in range(4):
        try:
            d=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0 terrain-bake'}),timeout=60).read();open(p+'.t','wb').write(d);os.replace(p+'.t',p);return d
        except Exception as e:er=e
    print('missing',u,er);return None
def mosaic(url,tag,z,la,lo):
    X,Y=web(la,lo,z);x0,x1,y0,y1=int(X.min()),int(X.max()),int(Y.min()),int(Y.max());M=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256,3),np.uint8)
    def one(t):d=fetch(url(z,*t),f'{W}/raw/{tag}_{z}_{t[0]}_{t[1]}');return t,None if d is None else cv2.imdecode(np.frombuffer(d,np.uint8),1)
    with cf.ThreadPoolExecutor(12) as ex:
        for (a,b),im in ex.map(one,[(x,y) for x in range(x0,x1+1) for y in range(y0,y1+1)]):
            if im is not None:M[(b-y0)*256:(b-y0+1)*256,(a-x0)*256:(a-x0+1)*256]=im
    return M,((X-x0)*256-.5).astype(f32),((Y-y0)*256-.5).astype(f32)
grid=lambda n,c,o:np.meshgrid(np.arange(n)*c+o,np.arange(n)*c+o)
near,far,photo,wide=grid(FINE,CELL,0),grid(FAR,FCELL,FOFF),grid(4096,1.5,-.75),grid(4096,10,FOFF-5)
rem=lambda A,x,y,i=cv2.INTER_CUBIC:cv2.remap(A,x.astype(f32),y.astype(f32),i,borderMode=cv2.BORDER_REPLICATE)
def slopes(H,c):return cv2.Sobel(H,cv2.CV_32F,1,0,scale=1/8/c),cv2.Sobel(H,cv2.CV_32F,0,1,scale=1/8/c)
def lit(H,c,az,el,reach):   # sunlight on every slope that day, with the shadows of the mountains
    a,e=math.radians(az),math.radians(el);S=(math.sin(a)*math.cos(e),math.sin(e),-math.cos(a)*math.cos(e));gx,gz=slopes(H,c);n=1/np.sqrt(1+gx*gx+gz*gz);L=np.clip((-gx*S[0]+S[1]-gz*S[2])*n,0,1);n_=H.shape[0];i,j=np.meshgrid(np.arange(n_,dtype=f32),np.arange(n_,dtype=f32));sh=np.full(H.shape,1.,f32);t=c*2.
    while t<reach:sh=np.minimum(sh,1-ss(-.02*t-2,.02*t+4,rem(H,i+S[0]*t/c,j+S[2]*t/c,cv2.INTER_LINEAR)-H-S[1]*t));t*=1.12
    return L*sh,n
rn=np.random.default_rng(9)
def noise(n,s):a=cv2.GaussianBlur(rn.standard_normal((n,n)).astype(f32),k0,s);return a/a.std()
def combed(N,gx,gz,steps,st):   # noise drawn out along the fall line: what water, ice and falling stones do to a slope
    l=np.sqrt(gx*gx+gz*gz)+1e-3;u,v=gx/l,gz/l;n=N.shape[0];i,j=np.meshgrid(np.arange(n,dtype=f32),np.arange(n,dtype=f32));A=N.copy();q=1.
    for s in(1,-1):
        x,y=i.copy(),j.copy()
        for k in range(steps):a,b=rem(u,x,y,cv2.INTER_LINEAR),rem(v,x,y,cv2.INTER_LINEAR);x+=s*st*a;y+=s*st*b;w=1-(k+1)/(steps+1);A+=w*rem(N,x,y,cv2.INTER_LINEAR);q+=w
    return A/A.std()
if name=='everest':
    import s2
    D={(a,b):None for a in(28,27) for b in(86,87)}
    for a,b in D:p=f'{W}/raw/cop_N{a}_00_E0{b}.tif';n=f'Copernicus_DSM_COG_10_N{a}_00_E0{b}_00_DEM';fetch(f'https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif',p);D[a,b]=cv2.imread(p,-1)
    A=np.vstack([np.hstack([D[28,86],D[28,87]]),np.hstack([D[27,86],D[27,87]])]);h=lambda g:(lambda la,lo:rem(A,(lo-86)*3600-.5,(29-la)*3600-.5))(*geo(*g))
    H=cv2.GaussianBlur(h(near),k0,4.2);F=cv2.GaussianBlur(h(far),k0,.5);TOP=8749/A.max();F*=1+(TOP-1)*ss(8300,8740,F)
    # ---------- colours: reflected light by day, divided by the sunlight that fell there, gives the ground's own colour
    s2.day(W,name,('45RVL','45RWL','45RVM','45RWM'),28.,86.874,87,'20240401');bands={}
    for b in('red','green','blue','nir'):
        for w in('near','far'):bands[b,w]=np.load(f'{W}/raw/{b}_{w}.npy').astype(f32)/1e4
    def look(g,w):
        la,lo=geo(*g);E,N=s2.utm(la,lo,87);x0,y1,px=(484020,3100800,10) if w=='near' else(466020,3118800,20);x,y=(E-x0)/px-.5,(y1-N)/px-.5;return np.stack([rem(bands[b,w],x,y) for b in('blue','green','red','nir')],-1)
    SUN=(138,60.8);Lf,_=lit(F,FCELL,*SUN,9000);Hs=cv2.GaussianBlur(H,k0,3);Ln,_=lit(Hs,CELL,*SUN,3000);fl=rem(Lf,(near[0]-FOFF)/FCELL,(near[1]-FOFF)/FCELL,cv2.INTER_LINEAR)
    def own(C,L):
        L=cv2.GaussianBlur(L,k0,1.5)[...,None];s=math.sin(math.radians(SUN[1]));sky=np.array([.20,.15,.11,.08],f32);return np.clip(C*s/(L*.86+sky*.75+.02),0,1.1)
    P4=own(look(photo,'near'),rem(np.minimum(Ln,.25+fl),photo[0]/CELL,photo[1]/CELL,cv2.INTER_LINEAR));Q4=own(look(wide,'far'),rem(Lf,(wide[0]-FOFF)/FCELL,(wide[1]-FOFF)/FCELL,cv2.INTER_LINEAR))
    def snowy(C):l=C[...,:3].mean(-1);return ss(.34,.62,l)*ss(1.42,1.12,C[...,2]/np.maximum(C[...,0],.02))
    sP,sQ=snowy(P4),snowy(Q4)
    # ---------- the fine shape. ribs and flutes on the steep, broken blocks where the glacier falls
    gx,gz=slopes(cv2.GaussianBlur(H,k0,9),CELL);st=np.sqrt(gx*gx+gz*gz);steep=ss(.55,1.25,st);sn=rem(sP,near[0]/1.5+.5,near[1]/1.5+.5,cv2.INTER_LINEAR)
    big=combed(noise(FINE,7),gx,gz,26,2.);mid=combed(noise(FINE,3.),gx,gz,20,1.4);fin=combed(noise(FINE,1.3),gx,gz,9,1.);sharp=lambda a:np.abs(a)**.8*1.25-1
    rib=-sharp(big)*7.5-sharp(mid)*3.2-fin*.8;H1=H+rib*steep*(1-.35*sn)
    x,z=near;ice=ss(5250,5420,H)*ss(6250,6050,H)*ss(.62,.40,st)*ss(.45,.75,cv2.GaussianBlur(sn,k0,12));fall=ice*ss(.10,.26,st)
    # blocks: the nearest of scattered points, with cracks between them
    wx,wz=noise(FINE,9)*9+noise(FINE,3)*3.2,noise(FINE,9)*9+noise(FINE,3)*3.2;rough=np.clip(.75+.55*noise(FINE,45),.15,1.7)
    def cells(s,stretch):
        n=int(SIZE/s)+3;px_=rn.uniform(0,1,(n,n)).astype(f32);py=rn.uniform(0,1,(n,n)).astype(f32);hh=rn.uniform(-1,1,(n,n)).astype(f32);u,v=(x+wx*min(1,s/40))/s*stretch,(z+wz*min(1,s/40))/s;d1=np.full(H.shape,9.,f32);d2=d1.copy();v1=np.zeros(H.shape,f32);iu,iv=np.floor(u).astype(int),np.floor(v).astype(int)
        for a in(-1,0,1):
            for b in(-1,0,1):cu,cv_=np.clip(iu+a,0,None)%n,np.clip(iv+b,0,n-1);d=np.hypot(iu+a+px_[cv_,cu]-u,iv+b+py[cv_,cu]-v).astype(f32);m=d<d1;d2=np.where(m,d1,np.minimum(d2,d));v1=np.where(m,hh[cv_,cu],v1);d1=np.where(m,d,d1)
        return v1,d2-d1
    a,g1=cells(58,.62);b,g2=cells(23,.7);c_,g3=cells(9.5,.9);sz=cv2.GaussianBlur((a*9.5+b*5.2+c_*1.9-10*ss(.13,.0,g1)-4.5*ss(.17,.02,g2)*ss(-.6,.6,b)).astype(f32),k0,.7);H1+=fall*sz*rough+fall*noise(FINE,2.2)*.7;H1+=ice*(1-fall)*(noise(FINE,5)*1.6+noise(FINE,2)*.5);H1+=(1-steep)*(1-ice)*(noise(FINE,6)*.9+noise(FINE,2)*.35);H=H1.astype(f32)
    # ---------- the picture: sharper than the satellite, by the same fine shape
    fine=H-cv2.GaussianBlur(H,k0,4);fp=rem(fine,photo[0]/CELL,photo[1]/CELL);stp=rem(steep,photo[0]/CELL,photo[1]/CELL,cv2.INTER_LINEAR);fr=rem(fall,photo[0]/CELL,photo[1]/CELL,cv2.INTER_LINEAR);gn=np.stack([noise(4096,1.2),noise(4096,5)],-1)
    # snow lies in the grooves and slides off the ribs
    snow=np.clip(sP+(ss(1.2,-1.6,fp)-.5)*stp*1.1*ss(.02,.3,sP+.10*stp)*ss(1.02,.6,sP),0,1);snow=ss(.30,.70,snow);rock=np.where((sP<.35)[...,None],P4[...,:3],0);w=(sP<.35).astype(f32);rock=cv2.GaussianBlur(rock,k0,12)/np.maximum(cv2.GaussianBlur(w,k0,12),.02)[...,None];wq=np.clip(cv2.GaussianBlur(w,k0,12)*5,0,1)[...,None];rock=rock*wq+np.array([.105,.130,.150],f32)*(1-wq)
    rk=np.where((sP<.35)[...,None],P4[...,:3]*.6+rock*.4,rock);rk=np.clip(rk,.035,.42)*(1+.13*gn[...,:1]+.10*gn[...,1:])*(1+np.clip(fp*.07,-.3,.3)*stp)[...,None];white=np.array([.86,.83,.80],f32)*(1+.018*gn[...,1:])*(1-.10*fr[...,None]*ss(0,-4,fp)[...,None]*np.array([.2,.7,1.4],f32));white=white*(.86+.14*np.clip(P4[...,:3].mean(-1)/.75,0,1.1))[...,None]
    Pn=rk*(1-snow[...,None])+white*snow[...,None];Qn=np.clip(Q4[...,:3],.03,.36)*(1-sQ[...,None])+np.array([.86,.83,.80],f32)*sQ[...,None]
    srgb=lambda a:np.clip(np.where(a<.0031308,a*12.92,1.055*np.clip(a,1e-4,1)**(1/2.4)-.055)*255,0,255).astype(np.uint8);P,FP=srgb(Pn),srgb(Qn);snowmap=snow;veg=ss(.12,.42,(P4[...,3]-P4[...,2])/(P4[...,3]+P4[...,2]+.02))*(1-snow)*.6;T=np.zeros((0,4),f32);HS=np.zeros((0,6),f32)
else:
    la,lo=geo(*near);TE=lambda z,x,y:f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';S2=lambda z,x,y:f'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg';US=lambda z,x,y:f'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}'
    M,X,Y=mosaic(TE,'te.png',12,*geo(*far));F=rem(cv2.GaussianBlur(M[...,2].astype(f32)*256+M[...,1]+M[...,0]/256.-32768,k0,.6),X,Y)
    # the fine ground from the survey's own server, in quarters
    # (in web metres, where a square stays a square: the server stretches anything else)
    M0=20037508.342789244;wm=lambda la,lo:(lo/180*M0,np.arcsinh(np.tan(np.radians(la)))/np.pi*M0);n=1100;a=wm(*geo(-60,SIZE+60));b=wm(*geo(SIZE+60,-60));L=max(b[0]-a[0],b[1]-a[1]);x_,y_=a[0],b[1];G=np.zeros((2*n,2*n),f32)
    def q(t):
        i,j=t;bb=f'{x_+L*i/2},{y_-L*(j+1)/2},{x_+L*(i+1)/2},{y_-L*j/2}';p=f'{W}/raw/dem3857_{i}{j}.tif';fetch(f'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?bbox={bb}&bboxSR=3857&imageSR=3857&size={n},{n}&format=tiff&pixelType=F32&interpolation=RSP_BilinearInterpolation&f=image',p);return i,j,cv2.imread(p,-1)
    with cf.ThreadPoolExecutor(4) as ex:
        for i,j,a in ex.map(q,[(i,j) for i in(0,1) for j in(0,1)]):G[j*n:j*n+n,i*n:i*n+n]=a
    gp=lambda g:(lambda X_,Y_:((X_-x_)/L*2*n-.5,(y_-Y_)/L*2*n-.5))(*wm(*geo(*g)));H=rem(G,*gp(near));print('  survey against coarse map: %.1f m apart'%float(np.median(H-rem(F,(near[0]-FOFF)/FCELL,(near[1]-FOFF)/FCELL))))
    M,X,Y=mosaic(US,'us.jpg',16,*geo(*photo));P=rem(M,X,Y);M,X,Y=mosaic(S2,'s2.jpg',13,*geo(*wide));FP=rem(M,X,Y,cv2.INTER_LINEAR)
    # the two pictures were taken in other light: bring the wide one to the near one's colours
    a=cv2.resize(P,(1024,1024),interpolation=cv2.INTER_AREA).astype(f32);i0=int((0-FOFF)/10);c=FP[i0:i0+614,i0:i0+614].astype(f32);FP=np.clip((FP-c.mean((0,1)))*np.clip(a.std((0,1))/c.std((0,1)),.6,1.3)+a.mean((0,1)),0,255).astype(np.uint8)
    # what looks white up there is a telescope
    l=P.min(2);m=cv2.morphologyEx((l>205).astype(np.uint8),cv2.MORPH_CLOSE,np.ones((5,5),np.uint8));k,lab,sta,ce=cv2.connectedComponentsWithStats(m);print('  white spots',[(round(ce[i][0]*1.5-.75),round(ce[i][1]*1.5-.75),int(sta[i,4]*2.25)) for i in np.argsort(-sta[:,4]) if i and sta[i,4]>40][:26])
    P=np.clip((P.astype(f32)/255)**.86*1.12*255,0,255).astype(np.uint8);FP=np.clip((FP.astype(f32)/255)**.86*1.12*255,0,255).astype(np.uint8);snowmap=np.zeros(P.shape[:2],f32);veg=snowmap*0;T=np.zeros((0,4),f32);HS=np.zeros((0,6),f32)
H.astype(f32).tofile(W+'/near.f32');SF=H.copy();D=[]
if name=='maunakea':
    # x, z, radius, height, flat roof
    for x,z,r,t,fl in((3494,2639,16,38,0),(3472,2835,18,46,0),(2935,2499,18.5,33,0),(2884,2567,18.5,33,0),(3174,2540,12,24,0),(2644,2914,13,27,1),(2758,2590,20,43,1),(3440,2901,9,25,0),(3357,2960,9,19,0)):
        i,j=np.meshgrid(np.arange(FINE)*CELL-x,np.arange(FINE)*CELL-z);d=np.hypot(i,j);g=float(H[d<r].min());SF=np.where(d<r+6,np.maximum(SF,g+t+2),SF);D.append([x,round(g,1),z,r,t,fl])
json.dump(D,open(W+'/domes.json','w'));SF.astype(f32).tofile(W+'/surf.f32');F.astype(f32).tofile(W+'/far.f32');T.tofile(W+'/trees.f32');HS.tofile(W+'/houses.f32')
c=lambda a:np.clip(cv2.resize(a.astype(f32),(1024,1024),interpolation=cv2.INTER_AREA)*255,0,255).astype(np.uint8);np.stack([c(veg),c(snowmap),c(veg*0)]).tofile(W+'/cover.u8')
cv2.imwrite(OUT+'/near.webp',P,[cv2.IMWRITE_WEBP_QUALITY,86]);cv2.imwrite(OUT+'/far.webp',FP,[cv2.IMWRITE_WEBP_QUALITY,86]);print(name,'heights',H.min(),H.max(),'far',F.min(),F.max(),'photo',os.path.getsize(OUT+'/near.webp')//1000,'+',os.path.getsize(OUT+'/far.webp')//1000,'KB')
v=cv2.resize(P,(1024,1024),interpolation=cv2.INTER_AREA);gx,gz=slopes(H,CELL);s=np.clip((gx*.5+gz*.5+.6)/np.sqrt(1+gx*gx+gz*gz),0,1)*255;s=np.repeat(cv2.resize(s,(1024,1024),interpolation=cv2.INTER_AREA)[...,None],3,2).astype(np.uint8);cv2.imwrite(W+'/look.jpg',np.hstack([v,s,cv2.resize(FP,(1024,1024),interpolation=cv2.INTER_AREA)]))
