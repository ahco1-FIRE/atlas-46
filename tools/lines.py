"""Major gas lines, working railroad tracks and road crossings for Recon. All from free public maps, each one checked against a second source.
Run: python3 tools/lines.py --osm osm.json --crossings rrx.json --index index.json --map map.json --out lines.json
Gas lines: OpenStreetMap, traced from the cleared strips and the yellow markers. No public map shows them exactly (the federal one is only good to about 500 feet), so the app draws a band as wide as the doubt and says so.
--seen (optional) is the list of stretches where the cleared strip, or the trail the pipe runs under, shows on the state photos. There the band is 150 feet to each side. Everywhere else it is 500.
A line OpenStreetMap itself marks as a guess is left out. Tracks: only ones trains still use. Crossings: the federal crossing list, kept only where the spot sits on a working track."""
import argparse,json,math
from shapely.geometry import LineString,Point,box as B
from shapely.ops import substring
A=argparse.ArgumentParser();[A.add_argument('--'+k) for k in ['osm','crossings','index','map','seen','out']];A=A.parse_args()
D=json.load(open(A.index));W,S=D['from'];SX,SY=D['size'];K=math.cos(math.radians(S+SY/2e5))*111195;E=json.load(open(A.osm))['elements']
X=lambda g:round((g['lon']-W)*1e5);Y=lambda g:round((g['lat']-S)*1e5);box=lambda x,y,m=0:-m<=x<=SX+m and -m<=y<=SY+m
def pieces(g): # only the part on this map, as steps
    return [steps(l) for l in parts(LineString([(X(q),Y(q)) for q in g]))]
def parts(l):
    c=l.intersection(B(-300,-300,SX+300,SY+300))
    return [l for l in getattr(c,'geoms',[c]) if not l.is_empty and l.geom_type=='LineString']
def steps(l):
    q=[(round(x),round(y)) for x,y in l.simplify(1).coords];s=[*q[0]]
    for a,b in zip(q,q[1:]): s+=[b[0]-a[0],b[1]-a[1]]
    return s
SEEN=json.load(open(A.seen)) if A.seen else {'feet':150,'else':500,'ways':{}}
def sure(way,g): # the line cut into stretches: [how far off it could be, the stretch]
    for l in parts(LineString([(X(q),Y(q)) for q in g])):
        cuts=[]
        for a,b in SEEN['ways'].get(str(way),[]):
            p=[Point((q[0]-W)*1e5,(q[1]-S)*1e5) for q in(a,b)]
            if max(l.distance(q) for q in p)<60: cuts.append(sorted(l.project(q) for q in p))
        at=0
        for a,b in sorted(cuts):
            if a-at>1: yield SEEN['else'],steps(substring(l,at,a))
            yield SEEN['feet'],steps(substring(l,max(a,at),b));at=b
        if l.length-at>1: yield SEEN['else'],steps(substring(l,at,l.length))
# Emergency numbers were each read on the company's own page or the federal list in December 2026.
GAS={'Williams-Transco':('Williams Transco','855-945-5762'),'Columbia Gas Transmission, LLC':('Columbia Gas','800-835-7191'),'Enbridge':('Algonquin Gas (Enbridge)','800-726-8383')}
RAIL={'New Jersey Transit':('NJ Transit','800-242-0236'),'Norfolk Southern Railway':('Norfolk Southern','800-453-2530'),'Dover and Delaware River Railroad':('Dover & Delaware River',''),'Black River and Western Railroad':('Black River & Western','')}
gas=[];rail=[];skip=[]
for w in E:
    t=w['tags']
    if w['type']!='way': continue
    if t.get('man_made')=='pipeline' and t.get('substance')=='gas':
        if 'fixme' in t or t.get('operator') not in GAS: skip.append((t.get('name'),t.get('operator'),t.get('fixme')));continue
        for far,p in sure(w['id'],w['geometry']): gas.append([*GAS[t['operator']],far,p])
    if t.get('railway') in('rail','preserved'):
        o=RAIL.get(t.get('operator'),('',''));main=0 if t.get('service') else 1
        for p in pieces(w['geometry']): rail.append([o[0],(t.get('name') or '') if main and t.get('name')!=t.get('operator') else '',main,p])
def off(p,g):
    b=1e9
    for u,v in zip(g,g[1:]):
        ax,ay=(u['lon']-p[0])*K,(u['lat']-p[1])*111195;dx,dy=(v['lon']-u['lon'])*K,(v['lat']-u['lat'])*111195;n=dx*dx+dy*dy;t=max(0,min(1,-(ax*dx+ay*dy)/n)) if n else 0;b=min(b,math.hypot(ax+t*dx,ay+t*dy))
    return b
CODE={'NJTR':'New Jersey Transit','NS':'Norfolk Southern Railway','DD':'Dover and Delaware River Railroad','BRW':'Black River and Western Railroad'}
MOVE={'362827U':(-74.79971,40.51984)} # the federal list puts this one on the other railroad's crossing, about 400 feet south on the same street
ways=[w for w in E if w['type']=='way' and w['tags'].get('railway') in('rail','preserved')];cross=[];gone=[]
# The federal street names are old and cut short, so a public crossing takes the name of the road it sits on in our own map. One that sits on no road stops the build.
M=json.load(open(A.map));seg=lambda x,y,a,b,u,v:(lambda dx,dy,q:(lambda t:math.hypot((a+t*dx-x)*K/1e5,(b+t*dy-y)*1.11195))(max(0,min(1,(((x-a)*.5767*dx+(y-b)*dy)/q))) if q else 0))(u-a,v-b,(u-a)**2*.5767+(v-b)**2)
def road(x,y):
    o={}
    for r in M['roads']:
        n,p=M['names'][r[1]],r[2];u,v=p[0],p[1]
        if n=='Unnamed Segment' or abs(u-x)>5000 or abs(v-y)>5000: continue
        for i in range(2,len(p),2): a,b=u,v;u+=p[i];v+=p[i+1];o[n]=min(o.get(n,1e9),seg(x,y,a,b,u,v))
    d,n=min((d,n) for n,d in o.items());return n if d<12 else ''
phone=lambda v:f'{v[:3]}-{v[3:6]}-{v[6:]}' if len(v or '')==10 and v.isdigit() else ''
for f in json.load(open(A.crossings)):
    a=f['attributes'];o=CODE.get(a['RailroadCode'])
    if not o or a['CrossingPosition']!='At Grade': continue
    x,y=MOVE.get(a['CrossingID'],(a['Longitude'],a['LATITUDE']));q=(X({'lon':x}),Y({'lat':y}))
    if not box(*q): continue
    # on a working track, and that track is not another railroad's
    d=min((off((x,y),w['geometry']) for w in ways if w['tags'].get('operator') in(o,None)),default=1e9)
    if d>20: gone.append((a['CrossingID'],a['STREET'],round(d)));continue
    pub=a['CrossingType']=='Public';s=road(*q) if pub else '';assert s or not pub,(a['CrossingID'],a['STREET'])
    mp=a['RailroadMilepostNumber'].lstrip('0');mp=mp.rstrip('0') if '.' in mp else mp;mp+='0' if len(mp.split('.')[-1])==1 else '';mp=mp+'00' if mp.endswith('.') else mp
    own=RAIL[o][1];sign=phone(a.get('EmergencyTelephoneNumber'));print(a['CrossingID'],a['STREET'],'->',s or 'private')
    cross.append([a['CrossingID'],s,mp,RAIL[o][0],own or sign,sign if own and sign!=own else '',int(a.get('MaximumTimetableSpeed') or 0),*q])
json.dump({'v':1,'made':'2026-12-30','gas':gas,'rail':rail,'cross':cross},open(A.out,'w'),separators=(',',':'))
print('gas',len(gas),sorted({g[0] for g in gas}),'left out',skip);print('rail',len(rail),sorted({(r[0],r[1]) for r in rail if r[2]}));print('crossings',len(cross),'left out',gone)
