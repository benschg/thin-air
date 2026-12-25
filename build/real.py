# Fetches a real piece of Switzerland for the game: ground, trees and houses from the surface model, and the aerial photo.
#   python build/real.py <place> <work folder>      needs numpy and opencv-python. about 200 MB of downloads per place, kept in the work folder
# writes into <work folder>/<place>/: near.f32 far.f32 (heights), surf.f32 (with the woods on top), trees.f32 houses.f32, and assets/<place>/{near,far}.webp (photos)
# Sources: swisstopo (swissALTI3D, swissSURFACE3D Raster, SWISSIMAGE), Sentinel-2 cloudless 2016 by EOX, terrain tiles by Mapzen/Tilezen. See README, Credits.
import sys,os,json,math,struct,urllib.request,concurrent.futures as cf
os.environ.setdefault('OPENCV_LOG_LEVEL','ERROR')
import numpy as np,cv2
# west edge and north edge of the 6.1 km square in the Swiss grid (LV95). then: below which height the woods are beech rather than spruce, and above which there are none
PLACES={'churfirsten':(2736200,1225900,1150,1900),'eiger':(2640400,1164300,1050,2050),'lauterbrunnen':(2632900,1161100,1100,2080),'matterhorn':(2616500,1097000,0,2420)}
name,work=sys.argv[1],sys.argv[2];E0,N1,DECID,LINE=PLACES[name];W=os.path.join(work,name);os.makedirs(W+'/raw',exist_ok=True);OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets',name);os.makedirs(OUT,exist_ok=True)
FINE,CELL,FAR,FCELL=2048,3,2048,20;SIZE=FINE*CELL;FOFF=(SIZE-FAR*FCELL)/2
def wgs(E,N):
    y=(E-2600000)/1e6;x=(N-1200000)/1e6
    return (2.6779094+4.728982*y+.791484*y*x+.1306*y*x*x-.0436*y**3)*100/36,(16.9023892+3.238272*x-.270978*y*y-.002528*x*x-.0447*y*y*x-.0140*x**3)*100/36
def web(E,N,z):
    lo,la=wgs(E,N);n=2.**z;return (lo+180)/360*n,(1-np.arcsinh(np.tan(np.radians(la)))/np.pi)/2*n
def fetch(u,p=None,rng=None):
    if p and os.path.exists(p):return open(p,'rb').read()
    for t in range(4):
        try:
            h={'User-Agent':'Mozilla/5.0 terrain-bake'};
            if rng:h['Range']='bytes=%d-%d'%rng
            d=urllib.request.urlopen(urllib.request.Request(u,headers=h),timeout=90).read()
            if p:open(p+'.t','wb').write(d);os.replace(p+'.t',p)
            return d
        except Exception as e:err=e
    print('missing',u,err);return None
def items(c):
    a=wgs(E0-200,N1-SIZE-200);b=wgs(E0+SIZE+200,N1+200);u='https://data.geo.admin.ch/api/stac/v0.9/collections/%s/items?bbox=%f,%f,%f,%f&limit=100'%(c,a[0],a[1],b[0],b[1]);o=[]
    while u:j=json.loads(fetch(u));o+=j['features'];u=next((l['href'] for l in j['links'] if l['rel']=='next'),None)
    return o
def newest(c,res):
    J={}
    for f in items(c):
        k=f['id'].split('_')[-1];y=int(f['id'].split('_')[1][:4]);e,n=map(int,k.split('-'))
        if e*1000+1000<=E0-50 or e*1000>=E0+SIZE+50 or n*1000+1000<=N1-SIZE-50 or n*1000>=N1+50:continue
        for q,v in f['assets'].items():
            if q.endswith('.tif') and res in q and (k not in J or J[k][0]<y):J[k]=(y,v['href'])
    return J
# the 2 m copy inside a large cloud-optimised tiff, without loading the rest
def small(u,p):
    if os.path.exists(p):return cv2.imread(p,cv2.IMREAD_UNCHANGED)
    d=fetch(u,None,(0,65535));o=struct.unpack('<I',d[4:8])[0]
    while o and o<len(d)-2:
        n=struct.unpack('<H',d[o:o+2])[0];t={a:(ty,c,v) for a,ty,c,v in(struct.unpack('<HHII',d[o+2+i*12:o+14+i*12]) for i in range(n))};o=struct.unpack('<I',d[o+2+n*12:o+6+n*12])[0]
        if t[256][2]==500:
            n_=t[324][1];rd=lambda q:[t[q][2]] if n_==1 else list(struct.unpack('<%dI'%n_,d[t[q][2]:t[q][2]+4*n_]));of,by=rd(324),rd(325);b=[fetch(u,None,(a,a+l-1)) for a,l in zip(of,by)]
            tags=[(256,4,1,500),(257,4,1,500),(258,3,1,32),(259,3,1,t[259][2]&65535),(262,3,1,1),(277,3,1,1),(317,3,1,t.get(317,(0,0,1))[2]&65535),(322,4,1,t[322][2]&65535 if t[322][0]==3 else t[322][2]),(323,4,1,t[323][2]&65535 if t[323][0]==3 else t[323][2])]
            base=8+2+12*(len(tags)+3)+4;tab=base;data=tab+8*n_;pos=[];q=data
            for x in b:pos.append(q);q+=len(x)
            tags+=[(324,4,n_,pos[0] if n_==1 else tab),(325,4,n_,by[0] if n_==1 else tab+4*n_),(339,3,1,3)]
            f=b'II*\0'+struct.pack('<I',8)+struct.pack('<H',len(tags))+b''.join(struct.pack('<HHII',*x) for x in tags)+b'\0\0\0\0'+struct.pack('<%dI'%n_,*pos)+struct.pack('<%dI'%n_,*by)+b''.join(b);open(p,'wb').write(f);return cv2.imread(p,cv2.IMREAD_UNCHANGED)
    return None
# ---------- 2 m grids over the square and 100 m beyond
gx0,gy0=E0//1000*1000,(N1//1000+1)*1000;gw=(E0+SIZE-gx0)//1000+1;gh=(gy0-(N1-SIZE))//1000+1
def grid(J,read):
    G=np.full((gh*500,gw*500),np.nan,np.float32)
    def one(kv):
        k,(y,u)=kv;e,n=map(int,k.split('-'));a=read(k,u);return e,n,a
    with cf.ThreadPoolExecutor(10) as x:
        for e,n,a in x.map(one,J.items()):
            c,r=(e*1000-gx0)//2,(gy0-(n+1)*1000)//2
            if a is not None and 0<=c<gw*500 and 0<=r<gh*500:a=a[:500,:500].astype(np.float32);a[a<-100]=np.nan;G[r:r+500,c:c+500]=a
    return G
def tif(k,u):
    p=f'{W}/raw/g_{k}.tif'
    return cv2.imread(p,cv2.IMREAD_UNCHANGED) if fetch(u,p) else None
G=grid(newest('ch.swisstopo.swissalti3d','_2_2056'),tif);print(name,'ground',G.shape,'missing %.3f'%np.isnan(G).mean(),flush=True)
D=grid(newest('ch.swisstopo.swisssurface3d-raster','_0.5_2056'),lambda k,u:small(u,f'{W}/raw/s_{k}.tif'));print(name,'surface missing %.3f'%np.isnan(D).mean(),flush=True)
# ---------- pictures and coarse heights in web tiles
def mosaic(url,ext,z,E,N,flag=cv2.IMREAD_COLOR):
    X,Y=web(E,N,z);x0,x1,y0,y1=int(X.min()),int(X.max()),int(Y.min()),int(Y.max());M=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256,3),np.uint8);T=[(x,y) for x in range(x0,x1+1) for y in range(y0,y1+1)]
    def one(t):
        d=fetch(url(z,*t),f'{W}/raw/{ext[1:]}_{z}_{t[0]}_{t[1]}'+ext[:1]*0+('.png' if 'png' in ext else '.jpg'));return t,None if d is None else cv2.imdecode(np.frombuffer(d,np.uint8),flag)
    with cf.ThreadPoolExecutor(12) as x:
        for (a,b),im in x.map(one,T):
            if im is not None:M[(b-y0)*256:(b-y0+1)*256,(a-x0)*256:(a-x0+1)*256]=im[:256,:256,:3]
    return M,((X-x0)*256-.5).astype(np.float32),((Y-y0)*256-.5).astype(np.float32)
SI=lambda z,x,y:f'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg'
S2=lambda z,x,y:f'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'
TE=lambda z,x,y:f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
i=np.arange(FAR)*FCELL+FOFF;FE,FN=np.meshgrid(E0+i,N1-i);M,X,Y=mosaic(TE,'-png',12,FE,FN);R=M[...,2].astype(np.float32)*256+M[...,1]+M[...,0]/256.-32768;F=cv2.remap(cv2.GaussianBlur(R,(0,0),.6),X,Y,cv2.INTER_CUBIC)
i=np.arange(FINE)*CELL;NE,NN=np.meshgrid((E0+i).astype(np.float64),(N1-i).astype(np.float64));cx=((NE-gx0)/2-.5).astype(np.float32);cy=((gy0-NN)/2-.5).astype(np.float32)
# abroad there is no fine ground: the coarse one takes over, shifted so that the two meet
cF=cv2.remap(F,((NE-E0-FOFF)/FCELL).astype(np.float32),((N1-NN-FOFF)/FCELL).astype(np.float32),cv2.INTER_CUBIC)
have=(~np.isnan(G)).astype(np.float32);g=cv2.GaussianBlur(np.nan_to_num(G),(0,0),.6)/np.maximum(cv2.GaussianBlur(have,(0,0),.6),1e-3);h=cv2.remap(g,cx,cy,cv2.INTER_CUBIC);m=(cv2.remap(cv2.erode(have,np.ones((5,5))),cx,cy,cv2.INTER_LINEAR)>.99).astype(np.float32)
if m.min()<1:
    d=np.where(m>0,h-cF,0);k=(0,0);w=cv2.GaussianBlur(m,k,60);off=cv2.GaussianBlur(d.astype(np.float32),k,60)/np.maximum(w,1e-3)*np.clip(w*4,0,1);dist=cv2.distanceTransform((m>0).astype(np.uint8),cv2.DIST_L2,5);t=np.clip(dist/14,0,1);t=t*t*(3-2*t);h=h*t+(cF+off)*(1-t);print(name,'filled abroad %.3f'%(1-m.mean()))
H=h.astype(np.float32);H.tofile(W+'/near.f32');F.astype(np.float32).tofile(W+'/far.f32');print(name,'heights',H.min(),H.max(),'far',F.min(),F.max(),flush=True)
# ---------- photos: the near one at 1.5 m, the far one at 10 m
i=np.arange(4096)*1.5+.75-1.5;PE,PN=np.meshgrid(E0+i,N1-i);M,X,Y=mosaic(SI,'-si.jpg',16,PE,PN);P=cv2.remap(M,X,Y,cv2.INTER_LINEAR)
i=np.arange(4096)*10+FOFF-5;GE,GN=np.meshgrid(E0+i,N1-i);M,X,Y=mosaic(S2,'-s2.jpg',13,GE,GN);Q=cv2.remap(M,X,Y,cv2.INTER_LINEAR);M,X,Y=mosaic(SI,'-si.jpg',14,GE,GN);V=cv2.remap(cv2.GaussianBlur(M,(0,0),.7),X,Y,cv2.INTER_LINEAR)
blank=lambda I:((I.min(2)>=252)|(I.max(2)<=3)).astype(np.uint8)
def join(a,b,grow):   # a where there is a picture, b elsewhere, in a's colours
    bad=cv2.morphologyEx(blank(a),cv2.MORPH_OPEN,np.ones((9,9)));ok=1-cv2.dilate(bad,np.ones((grow,grow)));okf=ok.astype(np.float32);print('  no picture %.3f'%(1-ok.mean()))
    if ok.mean()>.9999:return a
    fa,fb=a.astype(np.float32),b.astype(np.float32);ka=[(fa[...,c]*okf).sum()/okf.sum() for c in range(3)];kb=[(fb[...,c]*okf).sum()/okf.sum() for c in range(3)];s=[((fa[...,c]-ka[c])**2*okf).sum()/okf.sum() for c in range(3)];r=[((fb[...,c]-kb[c])**2*okf).sum()/okf.sum() for c in range(3)]
    fb=np.stack([(fb[...,c]-kb[c])*min(1.6,(s[c]/r[c])**.5)+ka[c] for c in range(3)],-1);t=np.clip(cv2.distanceTransform(ok,cv2.DIST_L2,5)/grow/2,0,1)[...,None];return np.clip(fa*t+fb*(1-t),0,255).astype(np.uint8)
FP=join(V,Q,15);up=cv2.remap(FP,((PE-E0-FOFF)/10+.5).astype(np.float32),((N1-PN-FOFF)/10+.5).astype(np.float32),cv2.INTER_CUBIC);P=join(P,up,41)
# the photo was taken in some other light: lift its large shadows and take the blue out of them, so that the game's own sun can shine on it
raw=P.copy()
def even(P,r):
    f=P.astype(np.float32)/255;l=f@np.array([.1,.6,.3],np.float32);k=(0,0);s=cv2.resize(l,(512,512),interpolation=cv2.INTER_AREA);s=cv2.GaussianBlur(s,k,r);s=cv2.resize(s,(P.shape[1],P.shape[0]),interpolation=cv2.INTER_CUBIC);g=np.clip(.40/np.clip(s,.06,1),.75,2.6)**.62;lf=l*g;d=np.clip((.33-l)/.25,0,1)[...,None]
    blue=np.clip((f[...,0]-f[...,2])/np.maximum(l,.03),0,.6)[...,None]*d;f=f*g[...,None];f=f*(1-.75*blue*np.array([1,.02,-.06],np.float32));return np.clip(f*255,0,255).astype(np.uint8)
# snow and rock in the shade of a wall are deep blue in the picture, by the light of the sky alone. nothing up there is blue of itself, lakes are as green as they are blue
def pale(P):
    f=cv2.GaussianBlur(P,(0,0),1.2).astype(np.float32)/255;b,g,r=f[...,0],f[...,1],f[...,2];S=lambda a,c,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(c-a),0,1));t=(S(1.05,1.27,b/np.maximum(g,.02))*S(1.05,1.34,b/np.maximum(r,.02))*S(.10,.20,b))[...,None]
    q=P.astype(np.float32)/255;v=q[...,0]*(1.02+.42*S(.22,.60,b));return np.clip((q*(1-t)+np.minimum(v,.93)[...,None]*np.array([1.,.985,.965],np.float32)*t)*255,0,255).astype(np.uint8)
P=even(pale(P),9);FP=even(pale(FP),7)
cv2.imwrite(OUT+'/near.webp',P,[cv2.IMWRITE_WEBP_QUALITY,86]);cv2.imwrite(OUT+'/far.webp',FP,[cv2.IMWRITE_WEBP_QUALITY,86])
# ---------- what stands on the ground: trees one by one where the crowns peak, houses as boxes
C=np.nan_to_num(D-G,nan=0);C[(C<0)|(C>60)]=0;pe,pn=np.meshgrid(gx0+np.arange(C.shape[1])*2+1.,gy0-np.arange(C.shape[0])*2-1.);p2=cv2.remap(cv2.GaussianBlur(raw,(0,0),.8),((pe-E0)/1.5).astype(np.float32),((N1-pn)/1.5).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
b,g_,r=p2[...,0],p2[...,1],p2[...,2];green=((g_>r*1.0)&(g_>b*.98))|(p2.mean(2)<62);tall=(C>3.2).astype(np.uint8)
# a roof is smooth and not green, a crown is neither
rough=cv2.GaussianBlur(np.abs(cv2.Laplacian(C,cv2.CV_32F)),(0,0),1.2);solid=cv2.morphologyEx(((C>2.6)&(C<22)&(rough<2.4)&~green).astype(np.uint8),cv2.MORPH_OPEN,np.ones((3,3),np.uint8))
sl=np.hypot(cv2.Sobel(np.nan_to_num(g),cv2.CV_32F,1,0,scale=1/16),cv2.Sobel(np.nan_to_num(g),cv2.CV_32F,0,1,scale=1/16));solid[sl>.75]=0
n,lab,st,ce=cv2.connectedComponentsWithStats(solid,connectivity=4);HS=[];roof=np.zeros_like(solid)
for k in range(1,n):
    if not 9<=st[k,4]<=900:continue
    x,y,w,l=st[k,:4];q=(lab[y:y+l,x:x+w]==k);pts=np.argwhere(q)[:,::-1].astype(np.float32);(mx,my),(a,c),an=cv2.minAreaRect(pts);a+=1;c+=1
    if a*c<9 or st[k,4]/(a*c)<.55 or max(a,c)/min(a,c)>5:continue
    if a<c:a,c,an=c,a,an+90
    HS.append([gx0+(x+mx)*2+1-E0,N1-(gy0-(y+my)*2-1),a*2,c*2,float(np.percentile(C[y:y+l,x:x+w][q],70)),math.radians(an)]);roof[lab==k]=1
HS=np.array(HS,np.float32).reshape(-1,6);HS=HS[(HS[:,0]>30)&(HS[:,1]>30)&(HS[:,0]<SIZE-30)&(HS[:,1]<SIZE-30)];
# nobody lives on the glacier: a box far above the valley with no other one near it is a rock
hy=H[np.clip((HS[:,1]/3).astype(int),0,2047),np.clip((HS[:,0]/3).astype(int),0,2047)];HS=HS[hy<(2150 if name!='matterhorn' else 2650)];HS.tofile(W+'/houses.f32')
# what the flight must stay clear of: the ground with the woods on it
K=C.copy();K[K<2.5]=0;K=cv2.GaussianBlur(cv2.dilate(K,np.ones((3,3))),(0,0),1.);(H+cv2.remap(K,cx,cy,cv2.INTER_LINEAR)).astype(np.float32).tofile(W+'/surf.f32')
C[cv2.dilate(roof,np.ones((3,3)))>0]=0;S=cv2.GaussianBlur(C,(0,0),.7);pk=(S==cv2.dilate(S,np.ones((3,3))))&(S>2.4)&green;big=(S>=cv2.dilate(S,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5)))-.01)|(S<16);y,x=np.nonzero(pk&big)
rn=np.random.default_rng(5);tx=gx0+x*2+1+rn.uniform(-.8,.8,len(x))-E0;tz=N1-(gy0-y*2-1)+rn.uniform(-.8,.8,len(x));th=C[y,x];gy_=np.nan_to_num(G)[y,x];lum=p2[y,x].mean(1);warm=(p2[y,x,1]-p2[y,x,0])/np.maximum(lum,1)
leaf=(gy_+rn.normal(0,110,len(x))-(lum-70)*3.5-(warm-.12)*700<DECID).astype(np.float32);T=np.stack([tx,tz,th,leaf],1).astype(np.float32);keep=(sl[y,x]<1.75)&(gy_<LINE)&~((sl[y,x]>1.15)&(gy_>LINE-450));T,tx,tz=T[keep],tx[keep],tz[keep];T=T[(tx>30)&(tz>30)&(tx<SIZE-30)&(tz<SIZE-30)];T.tofile(W+'/trees.f32')
print(name,len(T),'trees, %.0f%% leafy,'%(T[:,3].mean()*100 if len(T) else 0),len(HS),'houses, photo',os.path.getsize(OUT+'/near.webp')//1000,'+',os.path.getsize(OUT+'/far.webp')//1000,'KB')
# where plants grow and where snow lies, as the picture shows it. one number in 6 m
q=cv2.resize(pale(raw),(1024,1024),interpolation=cv2.INTER_AREA).astype(np.float32);b_,g2,r_=q[...,0],q[...,1],q[...,2];l_=q.mean(2)+1;ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1));hh=cv2.resize(H,(1024,1024),interpolation=cv2.INTER_AREA)
veg=ss(.05,.24,(g2-b_)/l_)*ss(.90,.98,g2/np.maximum(r_,1));veg=np.maximum(veg,ss(75,45,l_)*ss(1.0,1.06,g2/np.maximum(b_,1))*(hh<2100));snow=ss(150,205,l_)*ss(.16,.07,(q.max(2)-q.min(2))/l_)*ss(2350,2650,hh);wood=cv2.remap(cv2.GaussianBlur((cv2.dilate(C,np.ones((3,3)))>3).astype(np.float32),(0,0),1.5),cv2.resize(cx,(1024,1024),interpolation=cv2.INTER_AREA),cv2.resize(cy,(1024,1024),interpolation=cv2.INTER_AREA),cv2.INTER_LINEAR)*(hh<LINE);np.stack([veg*255,snow*255,wood*255]).astype(np.uint8).tofile(W+'/cover.u8')
# a look at it
v=cv2.resize(P,(1024,1024),interpolation=cv2.INTER_AREA);gx=cv2.Sobel(H,cv2.CV_32F,1,0,scale=1/24);gy=cv2.Sobel(H,cv2.CV_32F,0,1,scale=1/24);nn=1/np.sqrt(1+gx*gx+gy*gy);s=cv2.resize(np.clip((gx*.5+gy*.5+.6)*nn,0,1),(1024,1024),interpolation=cv2.INTER_AREA);s=np.stack([s*255]*3,-1).astype(np.uint8)
for a in HS:cv2.circle(v,(int(a[0]/6),int(a[1]/6)),2,(0,0,255),-1)
cv2.imwrite(W+'/look.jpg',np.hstack([v,s]))
