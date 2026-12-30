"""Ground heights for the topographic view: one height about every 33 feet across the whole map, squeezed into one file.
Run: python3 tools/heights.py --tiles folder-with-USGS_13_n41w075.tif-and-n41w076 --index index.json --out heights.bin [--check ground.bin]
Source: USGS 3D Elevation Program, 1/3 arc-second (free). Heights are bare ground in half feet. The tablet draws the hills and the contour lines itself."""
import argparse,glob,gzip,json,math,struct
import numpy as np,rasterio
from rasterio.windows import from_bounds
from scipy.ndimage import map_coordinates,gaussian_filter
A=argparse.ArgumentParser();[A.add_argument('--'+k) for k in ['tiles','index','out','check']];A=A.parse_args()
D=json.load(open(A.index));W,S=D['from'];DX,DY=12,9;nx,ny=D['size'][0]//DX+3,D['size'][1]//DY+3
lon=W+(np.arange(nx)-1)*DX/1e5;lat=S+(np.arange(ny)-1)*DY/1e5;H=np.full((ny,nx),np.nan,'f4')
for f in sorted(glob.glob(A.tiles+'/*.tif')):
    with rasterio.open(f) as t:
        b=t.bounds;c=(lon>b.left+2e-4)&(lon<b.right-2e-4);r=(lat>b.bottom+2e-4)&(lat<b.top-2e-4)
        if not c.any() or not r.any(): continue
        w=from_bounds(lon[c][0]-2e-4,lat[r][0]-2e-4,lon[c][-1]+2e-4,lat[r][-1]+2e-4,t.transform).round_offsets().round_lengths();a=t.read(1,window=w);k=t.window_transform(w)
        gx,gy=np.meshgrid((lon[c]-k.c)/k.a-.5,(lat[r]-k.f)/k.e-.5);v=map_coordinates(a,[gy,gx],order=1);q=H[np.ix_(r,c)];H[np.ix_(r,c)]=np.where(np.isnan(q),v,q)
assert not np.isnan(H).any(),np.isnan(H).sum()
H=gaussian_filter(H,.7)*3.28084;V=np.round(H*2).astype('<i2')
d=V.copy();d[:,1:]-=V[:,:-1];d[1:,0]=V[1:,0]-V[:-1,0]
raw=d.astype('<i2').tobytes();z=np.frombuffer(raw,'u1');body=gzip.compress(z[0::2].tobytes()+z[1::2].tobytes(),9)
head=json.dumps({'made':'USGS 3D Elevation Program, 1/3 arc-second','nx':nx,'ny':ny,'x':-DX,'y':-DY,'dx':DX,'dy':DY,'per':2},separators=(',',':')).encode();head+=b' '*(len(head)%2)
open(A.out,'wb').write(struct.pack('<I',len(head))+head+body);print(nx,ny,'MB',round(len(body)/1048576,2),'feet',V.min()/2,V.max()/2)
if A.check: # against the 1 meter laser scan heights the hose tool uses
    b=open(A.check,'rb').read();n=struct.unpack('<I',b[:4])[0];h=json.loads(b[4:4+n]);N=h['side'];g=np.frombuffer(b[4+n:],'<i2').reshape(-1,N,N)/10;I=np.array(h['squares'])
    c=(I[:,0][:,None,None]*N+np.arange(N)[None,None,:]).repeat(N,1)+1;r=(I[:,1][:,None,None]*N+np.arange(N)[None,:,None]).repeat(N,2)+1;ok=(g>-3000)&(c>=0)&(c<nx)&(r>=0)&(r<ny)
    e=V[r[ok],c[ok]]/2-g[ok];print('compared with the laser scan at',ok.sum(),'spots. middle error',round(float(np.median(np.abs(e))),1),'ft, 95 of 100 within',round(float(np.percentile(np.abs(e),95)),1),'ft, lean',round(float(np.median(e)),2))
