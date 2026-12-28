"""Measures how wide streets are from the state's 2025 aerial photo squares (see tools/photos.py for where those come from).
It cuts across the street every 4 m, finds the strip of pavement nearest the center line, and compares two methods.
It is a FIRST PASS ONLY: shade, parked cars and striping fool it. Every street it calls tight must be looked at by a person, with a ruler drawn on the photo,
before it goes in streets.json: {"v":1,"made":"date","from":"source","tight":[["Street Name","Town",feet],...]}. That file goes to the company Drive, not here."""
import json,math,sys,os,numpy as np,cv2,collections
DY=.0021;DX=.00277;PX=1024;M=os.environ.get('MASTERS','masters/')
KX=111320*math.cos(40.64*math.pi/180);KY=111045
cache=collections.OrderedDict()
def tile(i,j):
    k=(i,j)
    if k in cache: cache.move_to_end(k);return cache[k]
    f=f'{M}{i}_{j}.jpg';a=cv2.imread(f) if os.path.exists(f) else None
    if a is not None: a=cv2.cvtColor(cv2.GaussianBlur(a,(3,3),0),cv2.COLOR_BGR2LAB)
    cache[k]=a
    if len(cache)>40: cache.popitem(last=False)
    return a
def sample(lon,lat):
    i=np.floor(lon/DX).astype(int);j=np.floor(lat/DY).astype(int);o=np.zeros(lon.shape+(3,),'f4');ok=np.zeros(lon.shape,bool)
    for a,b in set(zip(i.ravel().tolist(),j.ravel().tolist())):
        t=tile(a,b);m=(i==a)&(j==b)
        if t is None: continue
        x=np.clip(((lon[m]/DX-a)*PX).astype(int),0,PX-1);y=np.clip(((b+1-lat[m]/DY)*PX).astype(int),0,PX-1);o[m]=t[y,x];ok[m]=True
    return o,ok
ST=.2;R=11;off=np.arange(-R,R+ST/2,ST)
def cuts(line):
    p=np.array(line)*[KX,KY];s=np.hypot(*np.diff(p,axis=0).T);L=s.sum();at=np.r_[0,s.cumsum()];q=np.arange(8,L-8,4.0)
    if len(q)<4: q=np.linspace(L*.25,L*.75,4) if L>16 else []
    if not len(q): return None
    k=np.clip(np.searchsorted(at,q)-1,0,len(s)-1);t=(q-at[k])/np.maximum(s[k],1e-6);c=p[k]+(p[k+1]-p[k])*t[:,None];d=(p[k+1]-p[k])/np.maximum(s[k],1e-6)[:,None];n=np.c_[-d[:,1],d[:,0]]
    xy=c[:,None,:]+n[:,None,:]*off[None,:,None];lab,ok=sample(xy[...,0]/KX,xy[...,1]/KY);return lab,ok,c,n
def measure(line):
    r=cuts(line)
    if r is None: return None
    lab,ok,c,n=r;good=ok.all(1)
    if good.sum()<4: return None
    lab=lab[good];c=c[good];n=n[good]
    # straighten the stack: how much each dot across the street looks like pavement, compared with the middle of this street
    L,a,b=lab[...,0],lab[...,1]-128,lab[...,2]-128;mid=np.abs(off)<1.6
    ref=np.array([np.median(x[:,mid]) for x in(L,a,b)])
    chroma=np.hypot(a-ref[1],b-ref[2]);light=np.abs(L-ref[0])
    gx=np.abs(np.gradient(L,axis=1))
    prof=np.median(lab,axis=0) # the typical slice of this street: cars, trees and driveways drop out
    d=np.sqrt(((prof[:,1]-128-ref[1])*2.2)**2+((prof[:,2]-128-ref[2])*2.2)**2+((prof[:,0]-ref[0])*.45)**2)
    out=[]
    lawn=[np.median(d[(off>7.5)]),np.median(d[(off<-7.5)])]
    for side,far in((1,lawn[0]),(-1,lawn[1])):
        th=max(5.5,min(14,far*.5));z=off*side;o=np.argsort(z);z=z[o];e=d[o];w=None
        for i in np.where(z>=1.2)[0]:
            if (e[i:i+4]>th).all(): # cross between dots for a finer answer
                w=z[i-1]+ST*(th-e[i-1])/(max(e[i]-e[i-1],1e-3));break
        out.append((w,far))
    if out[0][0] is None or out[1][0] is None: return dict(w=None,n=len(lab),why='no edge',prof=prof,c=c,nn=n)
    w=out[0][0]+out[1][0]
    # agreement: the same thing on thirds of the street
    return dict(w=w*3.28084,l=out[0][0],r=out[1][0],n=len(lab),contrast=min(lawn),c=c,nn=n)
def runs(m):
    o=[];i=0
    while i<len(m):
        if m[i]:
            j=i
            while j<len(m) and m[j]: j+=1
            o.append([i,j]);i=j
        else: i+=1
    return o
def measure2(line):
    """Looks at the street in 20 m pieces. In each, finds the strip of pavement closest to the center line, wherever it sits, then asks how well the pieces agree."""
    r=cuts(line)
    if r is None: return None
    lab,ok,c,n=r;good=ok.all(1)
    if good.sum()<4: return None
    lab=lab[good];c=c[good];n=n[good];L=lab[...,0];a=lab[...,1]-128;b=lab[...,2]-128
    near=np.abs(off)<4.5;bb=b[:,near].ravel();aa=a[:,near].ravel()
    # pavement is the greyest thing near the middle: the lower third of the yellow scale
    cut=np.percentile(bb,45);ref_b=np.median(bb[bb<=cut]);ref_a=np.median(aa[bb<=cut])
    out=[]
    for i in range(0,len(lab)-2,3):
        g=slice(i,i+5);B=np.median(b[g],0);A=np.median(a[g],0);l=np.median(L[g],0)
        d=np.hypot((B-ref_b)*1.0,(A-ref_a)*1.3);wide=np.abs(off)>6;far=np.percentile(d[wide],60);th=max(2.6,min(6,far*.5));m=d<th
        # curbs and sidewalks are grey too, but bright: stop there
        core=np.median(l[(np.abs(off)<3)&m]) if ((np.abs(off)<3)&m).any() else None
        if core is None: continue
        m&=(l<core+34)
        q=runs(m);k=[]
        for s,e in q: # paint lines leave thin gaps
            if k and (s-k[-1][1])*ST<=1.6: k[-1][1]=e
            else: k.append([s,e])
        k=[z for z in k if (z[1]-z[0])*ST>2 and off[z[0]]<3 and off[z[1]-1]>-3]
        if not k: continue
        z=max(k,key=lambda z:z[1]-z[0]);touch=z[0]==0 or z[1]==len(off);out.append((off[z[0]]-ST/2,off[z[1]-1]+ST/2,touch,i,far))
    P=[o for o in out if not o[2]]
    if len(P)<3: return dict(w=None,n=len(out),c=c,nn=n)
    w=np.array([o[1]-o[0] for o in P])*3.28084;q1,q2,q3=np.percentile(w,[25,50,75]);b0=min(P,key=lambda o:abs((o[1]-o[0])*3.28084-q2))
    return dict(w=q2,q1=q1,q3=q3,all=w,pieces=len(out),used=len(P),l=b0[1],r=-b0[0],at=b0[3]+1,contrast=np.median([o[4] for o in P]),n=len(lab),c=c,nn=n)
