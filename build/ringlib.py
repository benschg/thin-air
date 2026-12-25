# What build/ring.py and build/ring_world.py share: the measures of the two maps, and how they are written.
import os,json,math,gzip
os.environ.setdefault('OPENCV_LOG_LEVEL','ERROR')
import numpy as np,cv2
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
# the ring: 16.4 km with a height every 4 m. the wide map: 41 km with one every 10 m. trees and houses lie in tiles of 128 m
SIZE=6144;RN,RC=4096,4;RS=RN*RC;RO=(SIZE-RS)//2;WN,WC=4096,10;WS=WN*WC;WO=(SIZE-WS)//2;TL=128;NT=RS//TL;f32=np.float32;k0=(0,0);QR,QW=5,2   # steps per metre
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
img=lambda d,f=cv2.IMREAD_UNCHANGED:None if d is None else cv2.imdecode(np.frombuffer(d,np.uint8),f)
rem=lambda A,x,y,i=cv2.INTER_CUBIC:cv2.remap(A,x.astype(f32),y.astype(f32),i,borderMode=cv2.BORDER_REPLICATE)
grid=lambda n,c,o:np.meshgrid(np.arange(n)*float(c)+o,np.arange(n)*float(c)+o)

# the colours of the finer picture are carried on outwards for a while
def meet(P,c,o,Q,qc,qo,reach):
    n=1024;C=len(P)*c/n;x,z=grid(n,C,o+C/2);a=cv2.resize(P,(n,n),interpolation=cv2.INTER_AREA).astype(f32);w=len(Q)*qc;m=max(1,round(w/C));b=rem(cv2.resize(Q,(m,m),interpolation=cv2.INTER_AREA).astype(f32),(x-qo)/w*m-.5,(z-qo)/w*m-.5,cv2.INTER_LINEAR);e=np.minimum(np.minimum(x-qo,z-qo),qo+w-np.maximum(x,z));k=(e>C).astype(f32)*(e<reach*1.5);s=reach/C/2
    B=lambda q:cv2.GaussianBlur(q.astype(f32),k0,s);W_=np.maximum(B(k),1e-4)[...,None];r=np.clip((B(b*k[...,None])/W_+4)/(B(a*k[...,None])/W_+4),.7,1.4);d=np.maximum(0,-e);r=1+(r-1)*(np.exp(-(d/reach)**2)*np.clip(W_[...,0]*50,0,1))[...,None]
    j=float(np.median(np.abs((a+4)/(b+4)-1)[k>0]))
    for y in range(0,len(P),1024):
        Y,X=np.mgrid[y:y+1024,0:len(P)].astype(f32);P[y:y+1024]=np.clip(P[y:y+1024]*cv2.remap(r.astype(f32),(X+.5)*n/len(P)-.5,(Y+.5)*n/len(P)-.5,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE),0,255)
    return P,j

def pack(M,q):   # as build/store.mjs does: steps from the neighbours, low and high bytes apart
    low=math.floor(M.min())-1;Q=np.round((M.astype(np.float64)-low)*q).astype(np.int64);e=np.zeros_like(Q);e[1:,1:]=Q[1:,:-1]+Q[:-1,1:]-Q[:-1,:-1];e[0,1:]=Q[0,:-1];e[1:,0]=Q[:-1,0];d=(Q-e)&65535;z=np.where(d&32768,((~d&65535)<<1|1),d<<1)&65535;return low+500,np.concatenate([(z&255).astype(np.uint8).ravel(),(z>>8).astype(np.uint8).ravel()]).tobytes()
# where a finer map lies on top anyway the file only holds something smooth: the game fills the middle of the heights from the finer map (outward in src/land.js)
RH=[math.ceil((260-RO)/RC),math.floor((SIZE-260-RO)/RC)];WH=[math.ceil((RO+760-WO)/WC),math.floor((RO+RS-760-WO)/WC)]
def hollow(A,h):k=len(A)//4096;a,b=h[0]*k,h[1]*k;B=A.copy();n=(b-a)//64;B[a:b,a:b]=cv2.resize(cv2.resize(A[a:b,a:b],(n,n),interpolation=cv2.INTER_AREA),(b-a,b-a),interpolation=cv2.INTER_LINEAR);return B
def picture(out,n,P,q):p=f'{out}/{n}.webp';Image.fromarray(hollow(P,RH if n=='ring' else WH)[...,::-1]).save(p,quality=q,method=6);return os.path.getsize(p)/1e6
# the game looks into path.json. build/place.mjs copies ring.json in there when it writes it, and this does the same to one that is there already: python build/ringlib.py assets/*
def note(out):
    a,b=out+'/path.json',out+'/ring.json'
    if os.path.exists(a) and os.path.exists(b):p=json.load(open(a,encoding='utf8'));p['ring']=json.load(open(b));json.dump(p,open(a,'w',encoding='utf8'),separators=(',',':'),ensure_ascii=False)
# ring, wide: heights. w1, w2: the maps of what grows there. stand: trees and houses, see ring.py. photo: dots along the side of the pictures. returns the sizes in MB
def store(out,ring,wide,w1,w2,stand,trees,houses,photo):
    def put(n,b):z=gzip.compress(bytes(b),9,mtime=0);open(f'{out}/{n}','wb').write(z);return len(z)/1e6
    a,A=pack(hollow(ring,RH),QR);b,B=pack(hollow(wide,WH),QW);S=[put('ring.bin',A),put('wide.bin',B),put('wood.bin',w1.tobytes()+w2.tobytes()),put('stand.bin',stand)]
    j={'ring':{'n':RN,'cell':RC,'off':RO,'near':[a,QR],'hole':RH},'wide':{'n':WN,'cell':WC,'off':WO,'near':[b,QW],'hole':WH},'wood':[{'n':2048,'cell':8,'off':RO+2},{'n':2048,'cell':20,'off':WO+5}],'stand':{'tile':TL,'n':NT,'off':RO,'trees':trees,'houses':houses},'photo':photo};json.dump(j,open(out+'/ring.json','w'))
    note(out);return S
# a look at it: photo, ground, woods
def look(n,P,M,c,o,w,houses=()):
    v=cv2.resize(P,(1400,1400),interpolation=cv2.INTER_AREA);gx=cv2.Sobel(M,cv2.CV_32F,1,0,scale=1/8/c);gz=cv2.Sobel(M,cv2.CV_32F,0,1,scale=1/8/c);s=cv2.resize(np.clip((gx*.5+gz*.5+.6)/np.sqrt(1+gx*gx+gz*gz),0,1),(1400,1400),interpolation=cv2.INTER_AREA)[...,None];a,b=(w>>4)/15.,(w&15);col=np.where((a>0)[...,None],(1-a[...,None])*200+a[...,None]*np.stack([40+0*b,90+b*9,20+b*9],-1),np.where((b==1)[...,None],[200,120,40],np.where((b==2)[...,None],[255,255,255],[190,200,205])));col=cv2.resize(col.astype(f32),(1400,1400),interpolation=cv2.INTER_AREA)*(.35+.8*s)
    for q in houses:cv2.circle(col,(int((q[0]-o)/(len(M)*c)*1400),int((q[1]-o)/(len(M)*c)*1400)),1,(0,0,255),-1)
    cv2.imwrite(n,np.hstack([v,np.clip(col,0,255).astype(np.uint8)]))
if __name__=='__main__':
    import sys,glob
    for a in sys.argv[1:]:
        for d in glob.glob(a):note(d)
