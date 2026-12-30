"""Adds softer photos of the whole map to a folder made by tools/photos.py, so Satellite never runs out at the edge of town.
Run: python3 tools/photos_wide.py --masters folder --photos folder-with-photos.json --year 2020
A master is one square of .01108 by .0084 degrees, 1536 dots wide, named column_row.jpg, from New Jersey's free 2020 photos (NJOGIS). Two levels come out: w (4 feet a dot) and o (32 feet a dot, for looking at all of it)."""
import argparse,collections,glob,json,os
import cv2,numpy as np
A=argparse.ArgumentParser();[A.add_argument('--'+k) for k in ['masters','photos','year']];A=A.parse_args()
P=json.load(open(A.photos+'/photos.json'));P['files']=[f for f in P['files'] if not f.startswith('photo-w')];P['t'].pop('w',0);P['t'].pop('o',0);[os.remove(f) for f in glob.glob(A.photos+'/photo-w*')]
have=sorted(tuple(map(int,os.path.basename(p)[:-4].split('_'))) for p in glob.glob(A.masters+'/*.jpg'));enc=lambda im,q:cv2.imencode('.webp',im,[cv2.IMWRITE_WEBP_QUALITY,q])[1].tobytes()
body=bytearray();t={'w':[],'o':[]};made=0
def close():
    global body,made
    if body: n=f'photo-w{made:02d}.bin';open(f'{A.photos}/{n}','wb').write(body);P['files'].append(n);body=bytearray();made+=1
def put(k,i,j,b): t[k].append([i,j,len(P['files']),len(body),len(b)]);body.extend(b)
far=collections.defaultdict(lambda:np.zeros((768,768,4),'u1'))
for i,j in have:
    f=far[(i//8,j//8)];u,v=i%8,7-j%8;f[v*96:v*96+96,u*96:u*96+96,:3]=cv2.resize(cv2.imread(f'{A.masters}/{i}_{j}.jpg'),(96,96),interpolation=cv2.INTER_AREA);f[v*96:v*96+96,u*96:u*96+96,3]=255
for (i,j),im in sorted(far.items()): put('o',i,j,enc(im,60))
close()
for i,j in sorted(have,key=lambda q:(q[1]//6,q[0]//6,q)):
    if len(body)>4_500_000: close()
    put('w',i,j,enc(cv2.resize(cv2.imread(f'{A.masters}/{i}_{j}.jpg'),(768,768),interpolation=cv2.INTER_AREA),44))
close();P['old']=A.year;P['t'].update(t);json.dump(P,open(A.photos+'/photos.json','w'),separators=(',',':'));print({k:(len(v),round(sum(q[4] for q in v)/1048576,1)) for k,v in t.items()},'files',made)
