# raw sentinel-2 bands out of the cloud-optimised files, only the tiles that are needed. band levels: 0 = 10 m, 1 = 20 m, 2 = 40 m
import struct,urllib.request,json,os,sys,concurrent.futures as cf,zlib,numpy as np
UA={'User-Agent':'Mozilla/5.0 terrain-bake'}
def rng(u,a,b,t=0):
    try:return urllib.request.urlopen(urllib.request.Request(u,headers={**UA,'Range':f'bytes={a}-{b}'}),timeout=40).read()
    except Exception as e:
        if t>3:raise
        return rng(u,a,b,t+1)
TY={1:'B',2:'s',3:'H',4:'I',5:'II',12:'d',16:'Q'}
def ifds(u):
    d=rng(u,0,262143);big=struct.unpack('<H',d[2:4])[0]==43;o=struct.unpack('<Q',d[8:16])[0] if big else struct.unpack('<I',d[4:8])[0];L=[]
    while o and o<len(d)-20:
        n=struct.unpack('<Q',d[o:o+8])[0] if big else struct.unpack('<H',d[o:o+2])[0];p=o+(8 if big else 2);T={}
        for i in range(n):
            if big:t,ty,c=struct.unpack('<HHQ',d[p:p+12]);v=p+12;p+=20
            else:t,ty,c=struct.unpack('<HHI',d[p:p+8]);v=p+8;p+=12
            f=TY.get(ty)
            if not f or ty in(2,5):continue
            s=struct.calcsize(f)*c
            if s>(8 if big else 4):v=struct.unpack('<Q' if big else '<I',d[v:v+(8 if big else 4)])[0]
            if v+s>len(d):e=rng(u,v,v+s-1);T[t]=struct.unpack('<%d%s'%(c,f),e)
            else:T[t]=struct.unpack('<%d%s'%(c,f),d[v:v+s])
        L.append(T);o=struct.unpack('<Q',d[p:p+8])[0] if big else struct.unpack('<I',d[p:p+4])[0]
    return L
def window(u,lv,x0,y0,x1,y1):   # pixels at that level
    T=ifds(u)[lv];W,H,tw,th=T[256][0],T[257][0],T[322][0],T[323][0];nx=(W+tw-1)//tw;O=np.zeros((y1-y0,x1-x0),np.uint16);J=[(i,j) for j in range(max(0,y0)//th,min(H,y1)//th+1) for i in range(max(0,x0)//tw,min(W,x1)//tw+1) if i*tw<W and j*th<H]
    def one(ij):
        i,j=ij;k=j*nx+i;a,l=T[324][k],T[325][k]
        if l==0:return i,j,None
        b=np.frombuffer(zlib.decompress(rng(u,a,a+l-1)),np.uint16).reshape(th,tw)
        if T.get(317,(1,))[0]==2:b=np.cumsum(b,1,dtype=np.uint16)
        return i,j,b
    with cf.ThreadPoolExecutor(8) as ex:
        for i,j,b in ex.map(one,J):
            if b is None:continue
            ax,ay=max(x0,i*tw),max(y0,j*th);bx,by=min(x1,i*tw+tw),min(y1,j*th+th)
            if bx>ax and by>ay:O[ay-y0:by-y0,ax-x0:bx-x0]=b[ay-j*th:by-j*th,ax-i*tw:bx-i*tw]
    return O
def utm(la,lo,cm):
    a=6378137.;f=1/298.257223563;n=f/(2-f);k0=.9996;A=a/(1+n)*(1+n*n/4+n**4/64);la,l=np.radians(la),np.radians(lo-cm);e=2*np.sqrt(n)/(1+n);t=np.sinh(np.arctanh(np.sin(la))-e*np.arctanh(e*np.sin(la)));xi=np.arctan2(t,np.cos(l));et=np.arctanh(np.sin(l)/np.sqrt(1+t*t));al=[n/2-2*n*n/3+5*n**3/16,13*n*n/48-3*n**3/5,61*n**3/240]
    E=et+sum(al[j]*np.cos(2*(j+1)*xi)*np.sinh(2*(j+1)*et) for j in range(3));N=xi+sum(al[j]*np.sin(2*(j+1)*xi)*np.cosh(2*(j+1)*et) for j in range(3));return 5e5+k0*A*E,k0*A*N
# the four bands of one clear day over a place, near and far, as W/raw/<band>_<near|far>.npy
def day(W,name,tiles,LA,LO,zone,stamp):
    E,N=utm(LA,LO,zone)
    for b in('red','green','blue','nir'):
        if all(os.path.exists(f'{W}/raw/{b}_{w}.npy') for w in('near','far')):continue
        I=[]
        for q in tiles:
            a=json.loads(urllib.request.urlopen(urllib.request.Request(f'https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_{q}_{stamp}_0_L2A',headers=UA),timeout=30).read())['assets'][b];I.append((a['href'],a['proj:transform']))
        # near 7 km at 10 m, far 43 km at 20 m
        for nm,lv,px,R in(('near',0,10,3600),('far',1,20,21600)):
            x0,y1=round((E-R)/20)*20,round((N+R)/20)*20;n=2*R//px;M=np.zeros((n,n),np.uint16)
            for u,T in I:
                X,Y=int((x0-T[2])/px),int((T[5]-y1)/px)
                if X>=109800//px or Y>=109800//px or X+n<=0 or Y+n<=0:continue
                w=window(u,lv,X,Y,X+n,Y+n);M=np.where((M==0)&(w>0),w,M)
            np.save(f'{W}/raw/{b}_{nm}.npy',M);print(' ',name,b,nm,'empty %.4f'%(M==0).mean())
