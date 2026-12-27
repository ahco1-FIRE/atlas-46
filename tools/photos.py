"""Turns master aerial squares into the photo files a tablet stores. The masters come from New Jersey's free 2025 aerial photos (NJOGIS, 6 inch).
Run: python3 tools/photos.py --masters folder --index index.json --out folder --year 2025
A master is one square, .00277 by .0021 degrees (about 767 feet), 1024 dots wide, named column_row.jpg.
Four sharpness levels come out: b (sharpest, only around businesses, schools, churches, apartments and company markers), a (everywhere), h and c (for looking from farther out)."""
import argparse,collections,glob,io,json,math,os
import cv2,numpy as np
A=argparse.ArgumentParser();[A.add_argument('--'+k) for k in ['masters','index','out','year']];A=A.parse_args();os.makedirs(A.out,exist_ok=True)
DX,DY=.00277,.0021;D=json.load(open(A.index));P=D['places'];W,S=D['from'];F=D['facts'];Q={'b':46,'a':46,'h':50,'c':50}
have={tuple(map(int,os.path.basename(p)[:-4].split('_'))) for p in glob.glob(A.masters+'/*.jpg')}
at=lambda x,y,k=1:(math.floor((W+x/1e5)/(DX/k)),math.floor((S+y/1e5)/(DY/k)))
sharp=set()
def around(x,y,m=45):
    for a in(-m,0,m):
        for b in(-m,0,m): sharp.add(at(x+a*1.18,y+b*.9,2))
for x,y,f in zip(P['x'],P['y'],P['f']):
    if f>=0 and F[f][0].startswith(('Commercial','Industrial','Apartment','Church','Public school','Public property','Other')): around(x,y)
for m in D['items']:
    if not m.get('src') and D['kinds'][m['k']]!='Solar Panel': around(m['x'],m['y'])
for s in D.get('stations',[]): around(s['x'],s['y'])
read=lambda t:cv2.imread(f'{A.masters}/{t[0]}_{t[1]}.jpg')
enc=lambda im,q:cv2.imencode('.webp',im,[cv2.IMWRITE_WEBP_QUALITY,q])[1].tobytes()
half=lambda im:cv2.resize(im,(im.shape[1]//2,im.shape[0]//2),interpolation=cv2.INTER_AREA)
groups=collections.defaultdict(list) # squares that sit together go in the same file
for t in have: groups[(t[0]//4,t[1]//4)].append(t)
order=sorted(groups,key=lambda g:(g[1]//2,g[0]//2,g[1],g[0]));tiles=collections.defaultdict(list);files=[];body=bytearray();size=collections.Counter()
def put(n,i,j,data): tiles[n].append([i,j,len(files),len(body),len(data)]);body.extend(data);size[n]+=len(data)
def close():
    global body
    if body: files.append(f'photo-{len(files):02d}.bin');open(f'{A.out}/{files[-1]}','wb').write(body);body=bytearray()
for old in glob.glob(A.out+'/photo*'): os.remove(old)
for g in order:
    part={}
    if len(body)>4_300_000: close()
    for t in sorted(groups[g]):
        im=read(t)
        for u in(0,1):
            for v in(0,1):
                if (t[0]*2+u,t[1]*2+v) in sharp: put('b',t[0]*2+u,t[1]*2+v,enc(im[(1-v)*512:(2-v)*512,u*512:(u+1)*512],Q['b']))
        a=half(im);put('a',*t,enc(a,Q['a']));part[t]=half(a)
    for n,k in(('h',2),('c',4)):
        cells=collections.defaultdict(dict)
        for t,im in part.items(): cells[(t[0]//k,t[1]//k)][(t[0]%k,t[1]%k)]=im
        for (i,j),c in cells.items():
            if len(c)<k*k*.999: # soft squares are only made where they are whole, except that a part one is filled with see-through
                big=np.zeros((256*k,256*k,4),'u1')
            else: big=np.zeros((256*k,256*k,3),'u1')
            for (u,v),im in c.items():
                y=(k-1-v)*256;big[y:y+256,u*256:(u+1)*256,:3]=im
                if big.shape[2]==4: big[y:y+256,u*256:(u+1)*256,3]=255
            put(n,i,j,enc(big if k==2 else half(big),Q[n]))
close();json.dump({'v':1,'year':A.year,'dx':DX,'dy':DY,'files':files,'t':tiles},open(A.out+'/photos.json','w'),separators=(',',':'))
print('squares',{n:len(t) for n,t in tiles.items()},'MB',{n:round(v/1048576,1) for n,v in size.items()},'files',len(files),'total MB',round(sum(size.values())/1048576,1))
