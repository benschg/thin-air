# Turns the jpg pictures under assets/ into webp, about a fifth smaller, and takes the jpg away once the webp has been read back.
#   python build/webp.py            needs numpy and opencv-python
import sys,os,glob,concurrent.futures as cf
import cv2,numpy as np
A=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets')
def one(f):
    a=cv2.imread(f);q=90 if f.endswith('_n.jpg') else 88 if os.sep+'tex'+os.sep in f else 86;w=f[:-4]+'.webp';cv2.imwrite(w,a,[cv2.IMWRITE_WEBP_QUALITY,q]);b=cv2.imread(w)
    if b is None or b.shape!=a.shape:raise SystemExit('could not read back '+w)
    e=np.mean([cv2.norm(x,y,cv2.NORM_L2SQR)/x.size for x,y in zip(np.array_split(a,16),np.array_split(b,16))]);n=os.path.getsize(f),os.path.getsize(w);os.remove(f);return f,*n,10*np.log10(65025/max(e,1e-9))
if __name__=='__main__':
    F=sorted(glob.glob(os.path.join(A,'**','*.jpg'),recursive=True))
    with cf.ThreadPoolExecutor(6) as x:
        s=t=0
        for f,a,b,p in x.map(one,F):s+=a;t+=b;print('%-44s %6d -> %6d KB  %.1f dB'%(os.path.relpath(f,A),a//1024,b//1024,p),flush=True)
    print(len(F),'pictures, %.1f -> %.1f MB'%(s/2**20,t/2**20))
