# The fine version of a Swiss place, for computers: the ground with a point every metre, the photo with a dot every 75 cm.
#   python build/fine.py <place> <work folder>      after build/real.py. about 1 GB of downloads per place, kept in the work folder
# writes <work folder>/<place>/fine.f32 and assets/<place>/fine.jpg. build/place.mjs then makes assets/<place>/fine.bin of it
# Sources: swisstopo (swissALTI3D 0.5 m, SWISSIMAGE). See README, Credits.
import sys,os,json,time,urllib.request,concurrent.futures as cf
os.environ.setdefault('OPENCV_LOG_LEVEL','ERROR')
import numpy as np,cv2
PLACES={'churfirsten':(2736200,1225900),'eiger':(2640400,1164300),'lauterbrunnen':(2632900,1161100),'matterhorn':(2616500,1097000)}
name,work=sys.argv[1:3];E0,N1=PLACES[name];W=os.path.join(work,name);OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets',name);S=6144;os.makedirs(W+'/fine',exist_ok=True)
def wgs(E,N):
    y=(E-2600000)/1e6;x=(N-1200000)/1e6
    return (2.6779094+4.728982*y+.791484*y*x+.1306*y*x*x-.0436*y**3)*100/36,(16.9023892+3.238272*x-.270978*y*y-.002528*x*x-.0447*y*y*x-.0140*x**3)*100/36
def fetch(u,p=None):
    if p and os.path.exists(p):return open(p,'rb').read()
    for t in range(4):
        try:
            d=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0 terrain-bake'}),timeout=90).read()
            if p:open(p+'.t','wb').write(d);os.replace(p+'.t',p)
            return d
        except Exception as e:err=e
    print('missing',u,err);return None
# ---------- ground
J={};a=wgs(E0-200,N1-S-200);b=wgs(E0+S+200,N1+200);u='https://data.geo.admin.ch/api/stac/v0.9/collections/ch.swisstopo.swissalti3d/items?bbox=%f,%f,%f,%f&limit=100'%(*a,*b)
while u:
    j=json.loads(fetch(u))
    for f in j['features']:
        k=f['id'].split('_')[-1];y=int(f['id'].split('_')[1][:4]);e,n=map(int,k.split('-'))
        if e*1000+1000<=E0-20 or e*1000>=E0+S+20 or n*1000+1000<=N1-S-20 or n*1000>=N1+20:continue
        for q,v in f['assets'].items():
            if q.endswith('.tif') and '_0.5_2056' in q and (k not in J or J[k][0]<y):J[k]=(y,v['href'])
    u=next((l['href'] for l in j['links'] if l['rel']=='next'),None)
# a point of the game every metre, at whole metres of the Swiss grid: the mean of the four half-metre squares that meet there
H=np.zeros((S+1,S+1),np.float32);M=np.zeros((S+1,S+1),np.float32)
def one(kv):
    k,(y,u)=kv;p=f'{W}/fine/h_{k}.tif'
    if fetch(u,p) is None:return
    d=cv2.imread(p,cv2.IMREAD_UNCHANGED);e,n=map(int,k.split('-'));d=d.astype(np.float32);ok=(d>-100).astype(np.float32);d*=ok;return e*1000,n*1000+1000,d,ok
t=time.time();G={}
with cf.ThreadPoolExecutor(8) as x:
    for r in x.map(one,J.items()):
        if r is None:continue
        # half-metre column c lies between the metres x0+c/2 and x0+c/2+.5: it belongs to the whole metres on either side of it
        ex,ny,d,ok=r;x0=ex-E0;z0=N1-ny
        for dy in(0,1):
            for dx in(0,1):
                # columns 2m-1 and 2m are the two neighbours of metre m
                a=d[1-dy::2,1-dx::2];o=ok[1-dy::2,1-dx::2];xs=x0+(1-dx);zs=z0+(1-dy);h,w=a.shape
                i0,j0=max(0,xs),max(0,zs);i1,j1=min(S+1,xs+w),min(S+1,zs+h)
                if i1<=i0 or j1<=j0:continue
                H[j0:j1,i0:i1]+=a[j0-zs:j1-zs,i0-xs:i1-xs];M[j0:j1,i0:i1]+=o[j0-zs:j1-zs,i0-xs:i1-xs]
H=H[:S,:S];M=M[:S,:S];have=M>0;H=np.where(have,H/np.maximum(M,1),0)
c=np.fromfile(W+'/near.f32',np.float32).reshape(2048,2048);i=(np.arange(S)/3).astype(np.float32);cx,cy=np.meshgrid(i,i);C=cv2.remap(c,cx,cy,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
print(name,len(J),'tiles, %.1f s, measured %.3f, apart from the coarse ground: middle %.2f m, 99%% below %.1f m'%(time.time()-t,have.mean(),np.median(np.abs(H-C)[have]),np.percentile(np.abs(H-C)[have],99)),flush=True)
if not have.all():   # abroad: the coarse ground takes over, over 14 m
    k=np.clip(cv2.distanceTransform(have.astype(np.uint8),cv2.DIST_L2,5)/14,0,1);k=k*k*(3-2*k);H=H*k+C*(1-k)
H.astype(np.float32).tofile(W+'/fine.f32')
# ---------- photo, treated like the coarse one in build/real.py: its colours are taken over from there, the fine part is new
def web(E,N,z):
    lo,la=wgs(E,N);n=2.**z;return (lo+180)/360*n,(1-np.arcsinh(np.tan(np.radians(la)))/np.pi)/2*n
Z=18;n=8192;i=np.arange(n)*.75-1.125;P=np.zeros((n,n,3),np.uint8);old=cv2.imread(OUT+'/near.webp');t=time.time();got=0
def tile(q):
    d=fetch(f'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{Z}/{q[0]}/{q[1]}.jpeg',f'{W}/fine/p_{Z}_{q[0]}_{q[1]}.jpg');return q,None if d is None else cv2.imdecode(np.frombuffer(d,np.uint8),cv2.IMREAD_COLOR)
with cf.ThreadPoolExecutor(24) as x:
    for by in range(0,n,2048):
        for bx in range(0,n,2048):
            PE,PN=np.meshgrid(E0+i[bx:bx+2048],N1-i[by:by+2048]);X,Y=web(PE,PN,Z);x0,x1,y0,y1=int(X.min()),int(X.max()),int(Y.min()),int(Y.max());m=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256,3),np.uint8)
            for(a,b),im in x.map(tile,[(a,b) for a in range(x0,x1+1) for b in range(y0,y1+1)]):
                if im is not None:m[(b-y0)*256:(b-y0+1)*256,(a-x0)*256:(a-x0+1)*256]=im;got+=1
            m=cv2.GaussianBlur(m,(0,0),.75);P[by:by+2048,bx:bx+2048]=cv2.remap(m,((X-x0)*256-.5).astype(np.float32),((Y-y0)*256-.5).astype(np.float32),cv2.INTER_LINEAR)
print(' ',got,'pictures, %.1f s'%(time.time()-t),flush=True)
blank=cv2.dilate(cv2.morphologyEx(((P.min(2)>=252)|(P.max(2)<=3)).astype(np.uint8),cv2.MORPH_OPEN,np.ones((9,9))),np.ones((61,61)))
big=cv2.resize(old,(n,n),interpolation=cv2.INTER_CUBIC).astype(np.float32)
# what the fine photo has beyond the coarse one: brightness relative to its own soft copy
f=P.astype(np.float32);soft=cv2.GaussianBlur(cv2.resize(cv2.resize(f,(4096,4096),interpolation=cv2.INTER_AREA),(n,n),interpolation=cv2.INTER_CUBIC),(0,0),1.);r=np.clip((f+6)/(soft+6),.35,2.6);k=1-cv2.GaussianBlur(blank.astype(np.float32),(0,0),12)[...,None]
R=np.clip(big*(1+(r-1)*1.15*k),0,255).astype(np.uint8);cv2.imwrite(OUT+'/fine.webp',R,[cv2.IMWRITE_WEBP_QUALITY,86]);print(' ',os.path.getsize(OUT+'/fine.webp')//10**6,'MB photo, no picture %.3f'%blank.mean())
