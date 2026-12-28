"""Turns the USGS 1 meter ground heights (from New Jersey's 2017 laser scan) into one small file a tablet can carry: a height every 10 meters, only near hydrants.
Run: python3 tools/ground.py --tiles folder-of-tif --index index.json --out ground.bin
Heights are bare ground, in tenths of a foot. Buildings and trees are already taken out by the USGS."""
import argparse,glob,json,math,re,struct
import cv2,numpy as np,rasterio
from pyproj import Transformer
A=argparse.ArgumentParser();[A.add_argument('--'+k) for k in ['tiles','index','out']];A.add_argument('--reach',type=float,default=1700);A=A.parse_args()
D=json.load(open(A.index));W,S=D['from'];DX,DY,N=12,9,32;KX=math.cos((S+D['size'][1]/2e5)*math.pi/180)*1.11195;KY=1.11195
squares=set();pad=math.ceil(A.reach/(DX*KX*N))+1
for h in D['hydrants']:
    c,r=h['x']/DX/N,h['y']/DY/N
    for i in range(math.floor(c)-pad,math.floor(c)+pad+1):
        for j in range(math.floor(r)-pad,math.floor(r)+pad+1):
            if math.hypot((i+.5-c)*N*DX*KX,(j+.5-r)*N*DY*KY)<A.reach: squares.add((i,j))
squares=sorted(squares);out=np.full((len(squares),N,N),-32768,'<i2')
I=np.array(squares);col=(I[:,0][:,None,None]*N+np.arange(N)[None,None,:]).repeat(N,1);row=(I[:,1][:,None,None]*N+np.arange(N)[None,:,None]).repeat(N,2)
crs=26918;E,Nn=Transformer.from_crs(4326,crs,always_xy=True).transform(W+col*DX/1e5,S+row*DY/1e5)
for f in sorted(glob.glob(A.tiles+'/*.tif')):
    with rasterio.open(f) as t:
        assert t.crs.to_epsg()==crs or 'UTM zone 18N' in t.crs.to_wkt(),t.crs
        a=t.read(1);b=t.bounds;hit=(E>b.left+8)&(E<b.right-8)&(Nn>b.bottom+8)&(Nn<b.top-8)&(out==-32768)
        if not hit.any(): continue
        bad=(a<-500)|(a==t.nodata) if t.nodata is not None else a<-500;a[bad]=np.nan;px,py=(E[hit]-b.left)/t.res[0]-.5,(b.top-Nn[hit])/t.res[1]-.5
        vals=np.zeros(hit.sum(),'f4');X,Y=np.round(px).astype(int),np.round(py).astype(int)
        for dx in(-2,0,2):
            for dy in(-2,0,2): vals+=a[Y+dy,X+dx]/9
        v=vals*3.28084*10;out[hit]=np.where(np.isnan(v),-32768,np.round(v)).astype('i2');print(f.split('/')[-1],hit.sum(),flush=True)
head=json.dumps({'made':'USGS 1 meter ground heights, New Jersey laser scan, 2017','side':N,'x':0,'y':0,'dx':DX,'dy':DY,'squares':[list(s) for s in squares]},separators=(',',':')).encode();head+=b' '*(len(head)%2)
open(A.out,'wb').write(struct.pack('<I',len(head))+head+out.tobytes());print('squares',len(squares),'MB',round((len(head)+out.nbytes)/1048576,2),'empty',float((out==-32768).mean()),'feet',out[out>-32768].min()/10,out.max()/10)
