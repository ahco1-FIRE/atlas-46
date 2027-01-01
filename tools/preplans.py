"""Builds the preplan directory that tablets keep for use with no internet. The result goes to the locked company Drive, NEVER into this public code.
Run: python3 tools/preplans.py --iar map.json --docs folder --archive archive.json --open folder --out folder
  --iar      copy of the IamResponding map (hydrants, markers, zones, documents)
  --near     the same map's pins, box lines and files from neighboring companies (each entry carries its station number as co). --neardocs is the folder with those files
  --mileposts made by tools/miles.py: highway mile markers and the ways on and off Interstate 78
  --docs     the files attached to it            --archive  the company's own older preplans, typed up as facts
  --county   county-wide roads.json, towns.json and stations.json (checked fire house list), so the map reaches every station
  --photos   folder made by tools/photos.py: photos.json and photo-*.bin, passed along as they are
  --packed   the data folder from the last build (the one in Drive): its document pages are used again
  --open     New Jersey's free map data (roads, addr, parcels, structs, towns .json and the Census water and rail files)
Out: index.json (what is where), map.json (the map drawing), docs-0 to docs-f (the documents, their pages as pictures, grouped so there are few files to fetch), manifest.json (the list with fingerprints)."""
import argparse,collections,datetime,glob,hashlib,html,html.parser,json,math,os,re,struct,subprocess,sys,tempfile,time,zoneinfo
import shapefile
from shapely.geometry import shape,box,LineString,Polygon
A=argparse.ArgumentParser();A.add_argument('--around',default='');A.add_argument('--miles',type=float,default=5);[A.add_argument('--'+k) for k in ['iar','docs','archive','open','out','county','photos','ground','erg','form23','complexes','streets','oneway','sites','boxes','packed','near','neardocs','mileposts','public','lines','heights','legs','fixes','drives','roofs']];A=A.parse_args()
os.makedirs(A.out,exist_ok=True);read=lambda p:json.load(open(p)) if p and os.path.exists(p) else None
said=[];say=lambda *a:(said.append(' '.join(map(str,a))),print(*a))

# ---- IamResponding: plain text lines out of each marker's box ----
LABELS={'Flow rate':'flow','Water Source Type':'source','Outlets':'outlets','Outlet Size':'size','Direction to Open':'turn','Thread Type':'thread','Hydrant Location':'addr','Marker location':'addr','Notes':'notes','Coordinates':'gps','Coordinates (Aviation)':'air','Cross Street':'cross','Main Located on':'main','Last Updated By':'by'}
LOOK={k.lower():v for k,v in LABELS.items()}
class Words(html.parser.HTMLParser):
    """A real page reader, not a pattern: "< 500 GPM" is words, not page code. 253 hydrant flows were once lost that way."""
    def __init__(s): super().__init__();s.out=[]
    def handle_data(s,d): s.out+=[re.sub(r'\s+',' ',html.unescape(x)).strip() for x in d.split('\n')]
def lines(h): w=Words();w.feed(h);w.close();return [x for x in w.out if x]
squash=lambda v:re.sub(r'[^a-z0-9]','',v.lower())
def parse(h):
    """The first line is the title. After that, a known label starts a box and everything up to the next label belongs to it."""
    out=collections.defaultdict(list);now='head'
    seen=set()
    for s in lines(h):
        k=LOOK.get(s.rstrip(' :').lower())
        if re.match(r'last updated by\b',s,re.I): now='by';continue # a member's name: never kept
        if k and k not in seen: now=k;seen.add(k);s=''
        if s: out[now].append(s)
    return out
# Health details about a person at home never go on a tablet (the company is asked first). This is a second net behind the two already held back.
MEDICAL=re.compile(r'bed ?ridden|oxygen|wheel ?chair|handicap|disabled|dialysis|patient|autis|\bdeaf\b|\bblind\b|special needs|invalid|hospice|dementia|alzheimer',re.I)
iar=read(A.iar) or {'hydrants':[],'markers':[],'zones':[],'documents':[]}
near=read(A.near) or {'hydrants':[],'markers':[],'zones':[],'documents':[]}
docfile={};docs=[];lost=collections.defaultdict(list);bodies={};docof=collections.defaultdict(list)
made={q['h']:q for q in ((read(A.packed+'/index.json') if A.packed else None) or {}).get('docs',[])}
def pack(path,name,date=''):
    """Turn a PDF or picture into pages a tablet can show by itself. With --packed, pages already made for an earlier build are used again, so the original file is not needed."""
    f=os.path.splitext(os.path.basename(path))[0]
    if f in docfile: return docfile[f]
    if f in made: q=made[f];b=open(f"{A.packed}/{q['f']}",'rb').read()[q['o']:q['o']+q['z']];docs.append({'f':f'docs-{f[0]}.bin','n':q['n'],'h':f,'z':len(b)});bodies[f]=b;docfile[f]=len(docs)-1;return docfile[f]
    raw=open(path,'rb').read();f=hashlib.sha256(raw).hexdigest()[:16]
    if f in docfile: return docfile[f]
    with tempfile.TemporaryDirectory() as t:
        if raw[:4]==b'%PDF': r=subprocess.run(['pdftoppm','-jpeg','-jpegopt','quality=72,optimize=y','-scale-to','2000',path,t+'/p'],capture_output=True,text=True)
        else:
            from PIL import Image,ImageOps
            im=ImageOps.exif_transpose(Image.open(path)).convert('RGB');im.thumbnail((2000,2000));im.save(t+'/p-1.jpg',quality=75)
        pages=[open(p,'rb').read() for p in sorted(glob.glob(t+'/p*.jpg'))]
    if not pages: say('COULD NOT OPEN',name);return None
    body=struct.pack('<I',len(pages))+b''.join(struct.pack('<I',len(p)) for p in pages)+b''.join(pages)
    docs.append({'f':f'docs-{f[0]}.bin','n':len(pages),'h':f,'z':len(body)});bodies[f]=body;docfile[f]=len(docs)-1;return docfile[f]
for d in iar['documents']:
    if d.get('missing'): say('MISSING at the source:',d['owner'],d['label']);lost[d['owner']].append(d['label']);continue
    n=pack(os.path.join(A.docs,d['file']),d['label'])
    if n is not None: docof[d['owner']].append([d['label'] or 'Document',n])
for d in near['documents']:
    n=pack(os.path.join(A.neardocs,d['file']),d['label'])
    if n is not None: docof[d['owner']].append([d['label'] or 'Document',n])
pts=[(h['lng'],h['lat']) for h in iar['hydrants']+iar['markers']] or [(-74.98,40.56),(-74.78,40.70)]
W,E=min(p[0] for p in pts)-.02,max(p[0] for p in pts)+.02;S,N=min(p[1] for p in pts)-.02,max(p[1] for p in pts)+.02
# With --around "Clinton Township" the map reaches that many miles past the town line on every side.
if A.around:
    c=[p for t in json.load(open(A.open+'/towns.json')) if t['attributes']['MUN_LABEL'].strip()==A.around for q in t['geometry']['rings'] for p in q];assert c,'no such town'
    dy=A.miles*1609.344/111195;dx=dy/math.cos(math.radians(sum(p[1] for p in c)/len(c)))
    W,E,S,N=min(W,min(p[0] for p in c)-dx),max(E,max(p[0] for p in c)+dx),min(S,min(p[1] for p in c)-dy),max(N,max(p[1] for p in c)+dy)
X=lambda v:round((v-W)*1e5);Y=lambda v:round((v-S)*1e5);inside=lambda x,y:W<=x<=E and S<=y<=N
kinds=[];items=[];hyd=[];held=0
for m in iar['markers']+[m for m in near['markers'] if inside(m['lng'],m['lat'])]:
    p=parse(m['html']);k=p['head'][0] if p['head'] else '';text=' '.join(sum((v for q,v in p.items() if q!='by'),[]))
    if MEDICAL.search(text): held+=1;continue
    if k not in kinds: kinds.append(k)
    mine=docof['marker '+str(m['id'])];labels={x[0] for x in mine}|{'Documents','Name','Marker Information'};note=[x for x in p['head'][1:]+p['notes'] if x not in labels]
    # A short first line reads as a name. Anything longer is a note.
    t=note.pop(0) if note and len(note[0])<=48 else ''
    # Mile markers and house numbers carry their number in a tag at the very end.
    end=lines(m['html']);tag=next((end[i+1] for i,x in enumerate(end[:-1]) if x.startswith('MarkerWithLabel')),'')
    if tag and tag not in ' '.join(note+[t]).split(): t=(tag+' '+t).strip() if k=='Mile/Road' or not t else t;note+=['Marked '+tag] if squash(tag) not in squash(t+''.join(note)) else []
    note=[x for x in note if x not in lost['marker '+str(m['id'])]]
    if p['air']: note.append('Aviation: '+p['air'][0])
    if p['gps']: note.append('GPS: '+p['gps'][0])
    items.append({'i':str(m['id']),'k':kinds.index(k),'t':t,'n':' / '.join(note),'a':re.sub(r'\s*,(\s*,)*\s*',', ',' '.join(p['addr'])).strip(', '),'x':X(m['lng']),'y':Y(m['lat']),'d':mine,**({'co':m['co']} if m.get('co') else {})})
for m in iar['hydrants']+[m for m in near['hydrants'] if inside(m['lng'],m['lat'])]:
    p=parse(m['html']);g=lambda k:' '.join(s for s in p[k] if s!='Hydrant' or k=='source')
    st=[s for s in p['head'] if re.fullmatch(r'(in|out of) service',s.strip(),re.I)] or [s for s in p['head'][1:] if 'service' in s.lower()];name=next((s for s in p['head'][:1] if s not in st),'')
    if m.get('co') and name.strip().lower() in('','hydrant'): name=re.sub(r'\s*,.*','',' '.join(p['addr'])).strip() or 'Hydrant' # pins with no name of their own go by their address
    hyd.append({'i':str(m['id']),'t':name,'ok':0 if st and 'out' in st[0].lower() else 1,'s':st[0] if st else 'Not known','x':X(m['lng']),'y':Y(m['lat']),**{k:g(k) for k in ['flow','source','outlets','size','turn','thread','addr','notes','cross','main'] if g(k)},**({'co':m['co']} if m.get('co') else {})})
def ring(path):
    """Zone corners arrive as text or as a list. Latitude is the one near 40."""
    n=[float(v) for v in re.findall(r'-?\d+\.\d+',path if isinstance(path,str) else json.dumps(path))];out=[]
    for a,b in zip(n[::2],n[1::2]): la,ln=(a,b) if a>0 else (b,a);out+= [X(ln),Y(la)]
    return out
zones=[{'n':z['name'],'p':ring(z['path']),'d':docof['zone '+str(z['id'])],**({'co':z['co']} if z.get('co') else {})} for z in iar['zones']+near['zones']]
say('IamResponding:',len(hyd),'hydrants,',len(items),'markers,',len(zones),'zones,',len(docs),'documents. Held back for health details:',held+iar.get('heldBack',0))

# ---- the company's older preplans ----
plans=[]
for a in read(A.archive) or []:
    n=pack(os.path.join(os.path.dirname(A.archive),a['file']),a['name']);plans.append({**{k:v for k,v in a.items() if k!='file'},'d':[['Preplan '+a['date'],n]]})
say('Archived preplans:',len(plans))

# ---- New Jersey's free data ----
O=lambda n:read(f'{A.open}/{n}.json') or []
town={};edges=[]
for t in O('towns'):
    a=t['attributes'];nm=re.sub(r' Borough$','',a['MUN_LABEL'].strip());town[str(a['GNIS']).lstrip('0')]=nm
    for r in t['geometry']['rings']: edges.append((nm,r))
towns=[];streets=[];ti={};si={};up=lambda d,l,v:d.setdefault(v,len(l)) if v in d else (l.append(v),d.__setitem__(v,len(l)-1),len(l)-1)[2]
parcel={};facts=[];fi={};where={}
STRUCT={'B':'Brick','CB':'Concrete block','F':'Frame','M':'Metal','RC':'Reinforced concrete','ST':'Stone','AL':'Aluminum siding'}
def wall(s):
    """Only the state manual's own letters are put into words. "SS" could be stucco or steel, so it stays as written."""
    code=r'(\d(?:\.\d)?)\s?S[- ]?(AL|CB|RC|ST|B|F|M)(?![B-FH-KM-QS-Z])';m=re.match(code,s)
    one='&' not in s and len(re.findall(r'\d(?:\.\d)?\s?S',s))==1 # two buildings on one record: show the code as written
    if m and one: return m[1],STRUCT[m[2]]
    m=re.match(r'(\d(?:\.\d)?)\s?S(?:TORY|TY)?(?![A-Z]*HED)',s) # the floors are clear even when the wall letter is not on the state's list
    return (m[1],'') if m and one else ('','')
USE={}
if os.path.exists(f'{A.open}/m.txt'): # the state tax manual's own list, Reference B
    book=open(f'{A.open}/m.txt').read();book=book[book.index('Class 4 Use Codes (Field 67)'):];book=book[:book.index('NOT CATEGORIZED')]
    for c,t in re.findall(r'(?<!\d)(\d{3})\s{2,}([A-Z][A-Za-z0-9 /&\'.*\u2013-]+?)(?=\s{3,}|\n)',book): USE[c]=re.sub(r'\s+',' ',t.replace('*','').replace('\u2013','-')).strip()
CLASS={'1':'Vacant land','2':'Home, 1 to 4 families','3A':'Farm house','3B':'Farm land','4A':'Commercial','4B':'Industrial','4C':'Apartments','15A':'Public school','15B':'Other school','15C':'Public property','15D':'Church or charity','15E':'Cemetery','5A':'Railroad','5B':'Railroad'}
stamp=lambda v:time.strftime('%Y-%m',time.gmtime(v/1000)) if v else ''
newest=''
for r in O('parcels'):
    a=r['attributes'];c=(a['PROP_CLASS'] or '').strip();s=re.sub(r'\s+',' ',(a['BLDG_DESC'] or '').strip());y=a['YR_CONSTR'] or 0
    # Class 15F is mostly disabled veterans' homes, and the owner and facility boxes can name people. None of that is ever copied.
    f=(CLASS.get(c,''),*wall(s),s if re.search(r'\d',s) else '',y if 1650<y<2100 else 0,USE.get((a.get('PROP_USE') or '').strip(),'') if c[:1]=='4' else '');newest=max(newest,stamp(a['PCL_PBDATE']));where[a['PCL_GUID']]=(a['PROP_LOC'] or '').upper()
    if any(f[1:]) or c[:1]=='4': parcel[a['PCL_GUID']]=up(fi,facts,f)
    elif f[0]: parcel[a['PCL_GUID']]=up(fi,facts,f)
# The state ties each address to a tax record, and some ties are wrong. The house numbers have to agree before anything is used.
def match(guid,num,street):
    w=where.get(guid,'');m=re.match(r'\s*(\d+)(?:\s*-\s*(\d+))?\b',w) or re.search(r',\s*(\d+)()\s*$',w)
    if not m or not (int(m[1])==num or m[2] and int(m[1])<=num<=int(m[2])): return 0
    return 2 if street.upper().split()[0][:4] in w or re.search(r'\d',street) else 1
rows={};wrong=0;twice=0
for r in O('addr'):
    a,g=r['attributes'],r['geometry']
    if not inside(g['x'],g['y']) or not a['ADD_NUMBER'] or not a['PRIMENAME']: continue
    n=f"{a['ADDNUM_PRE'] or ''}{a['ADD_NUMBER']}{(' ' if '/' in (a['ADDNUM_SUF'] or '') else '')+(a['ADDNUM_SUF'] or '').strip()}".replace(chr(0xfeff),"");t=town.get(str(a['INC_MUNI']).lstrip('0'),a['POST_COMM'] or '')
    k=(n,a['PRIMENAME'].strip(),t);w=rows.get(k);sure=match(a['PCL_GUID'],a['ADD_NUMBER'],k[1]);wrong+=not sure;unit=a['UNIT'] or a['BUILDING'] or a['FULLSUBADD']
    better=(sure,a['PRIMARYPT']=='Y')
    if w and math.hypot(w[0]-X(g['x']),w[1]-Y(g['y']))>150: twice+=1
    if w is None or better>w[4]: w=rows[k]=[X(g['x']),Y(g['y']),parcel.get(a['PCL_GUID'],-1) if sure else -1,w[3] if w else 0,better,(a['LANDMKNAME'] or '').strip()]
    if unit: w[3]+=1
# --fixes: real buildings the state's address list leaves out, found by checking every tax lot. [number, street, town, lng, lat, tax lot id]
for n,s,t,x,y,g in read(A.fixes) or []:
    if (n,s,t) not in rows: rows[(n,s,t)]=[X(x),Y(y),parcel.get(g,-1),0,(2,True),'']
placed={};P={'n':[],'s':[],'t':[],'x':[],'y':[],'f':[],'u':{},'l':{}}
for (n,s,t),w in sorted(rows.items(),key=lambda r:(r[0][1],r[0][2],int(re.sub(r'\D','',r[0][0]) or 0),r[0][0])):
    j=len(P['n']);P['n'].append(n);P['s'].append(up(si,streets,s));P['t'].append(up(ti,towns,t));P['x'].append(w[0]);P['y'].append(w[1]);P['f'].append(w[2])
    if w[3]>1: P['u'][j]=w[3]
    if w[5]: P['l'][j]=w[5]
    placed[f'{n}|{s}|{t}']=j
say('Addresses:',len(P['n']),'on',len(streets),'streets in',len(towns),'towns. Tax records not used because the house number did not agree:',wrong,'. Same address listed in two far apart spots:',twice)

# ---- the map drawing: whole numbers, about one yard each, each point written as the step from the last ----
frame=box(W,S,E,N)
def steps(c):
    o=[];px=py=0
    for x,y in c: x,y=X(x),Y(y);o+=[x-px,y-py];px,py=x,y
    return o
def cut(g,tol):
    g=g.intersection(frame).simplify(tol);return [p for p in getattr(g,'geoms',[g]) if not p.is_empty and p.geom_type in('LineString','Polygon')]
def lay(geo,tol): return [steps(p.exterior.coords if p.geom_type=='Polygon' else p.coords) for p in cut(geo,tol)]
roads=[];rn=[];ri={}
# One-way streets and overpasses: --oneway is a list of [first point, last point, number of points, 1 or -1 or 0, tons if it is a posted bridge, levels of its two ends (first times 4, plus last)]. 1 runs from the first point to the last. Two sources and the town codes were compared by hand.
ones={(tuple(a),tuple(b),n):t for a,b,n,*t in (read(A.oneway) or [])}
for r in O('roads'):
    a=r['attributes'];
    if a['STATUSTYP'] not in('A',None): continue
    c={'S1100':0,'S1630':1,'S1200':2,'S1400':3}.get(a['ROADCLASS'],4)
    for q in r['geometry']['paths']:
        for s in lay(LineString(q),.00002): roads.append([c,up(ri,rn,(a['PRIMENAME'] or '').strip()),s,*ones.get((tuple(q[0]),tuple(q[-1]),len(q)),[])])
# Other names for a road: the route number on its signs, by town. Route 173 is Old Highway 22 in Clinton.
also=set()
for r in O('roads'):
    a=r['attributes'];no=str(a.get('SHLD_NUM') or '').strip();nm=(a['PRIMENAME'] or '').strip();tn=town.get(str(a.get('INCMUNI_L')).lstrip('0'))
    if no.isdigit() and tn and nm in si and not re.search(r'(?<!\d)'+no+r'(?!\d)',nm): also.add(('Route '+no,nm,tn))
also=sorted(also)+[['Kinter Street','Lakeview Avenue','Clinton Town']]
# Past the edge of the detailed map: just the roads and town lines, out to every fire house in the county.
C=lambda n:read(f'{A.county}/{n}.json') if A.county else None
stations=[{'no':t['no'],'name':t['name'],'addr':t['addr'],'town':t['town'],'x':X(t['lng']),'y':Y(t['lat'])} for t in C('stations') or []];edge_=None
if stations:
    fx=[t['lng'] for t in C('stations')];fy=[t['lat'] for t in C('stations')];FAR=box(min(W,min(fx)-.03),min(S,min(fy)-.03),max(E,max(fx)+.03),max(N,max(fy)+.03));b=FAR.bounds;edge_=[X(b[0]),Y(b[1]),X(b[2]),Y(b[3])];outer=FAR.difference(frame);inner=len(roads)
    for r in C('roads') or []:
        a=r['attributes']
        if a['STATUSTYP'] not in('A',None): continue
        c={'S1100':0,'S1630':1,'S1200':2,'S1400':3}.get(a['ROADCLASS'],4)
        for q in r['geometry']['paths']:
            g=LineString(q)
            if not g.intersects(outer): continue
            g=g.intersection(outer).simplify(.00004)
            for p in getattr(g,'geoms',[g]):
                if p.geom_type=='LineString' and not p.is_empty: roads.append([c,up(ri,rn,(a['PRIMENAME'] or '').strip()),steps(p.coords)])
    say('Fire houses:',len(stations),'Road pieces past the detailed map:',len(roads)-inner)
bld=[];foot=[]
for r in O('structs'):
    for q in r['geometry'].get('rings',[])[:1]:
        c=q[0]
        if inside(*c) and len(q)>3: bld.append(steps(q));foot.append((Polygon([(X(x),Y(y)) for x,y in q]),round(r['attributes'].get('SQFEET') or 0)))
def shp(f,tol,keep=lambda r:True):
    out=[]
    for z in glob.glob(f'{A.open}/{f}*.zip'):
        for r in shapefile.Reader(z).iterShapeRecords(bbox=[W,S,E,N]):
            if r.shape.points and keep(r.record):
                g=shape(r.shape.__geo_interface__)
                if not g.is_valid: g=g.buffer(0)
                for s in lay(g,tol): out.append([r.record['FULLNAME'] or '',s])
    return out
# How big is the building at each address? The outline the address point sits in, or the closest one within about 25 yards.
from shapely import STRtree
from shapely.geometry import Point
P['a']=[0]*len(P['n'])
if foot:
    tree=STRtree([f[0].buffer(0) for f in foot]);sq=math.cos(math.radians((S+N)/2))
    for j,(x,y) in enumerate(zip(P['x'],P['y'])):
        k=tree.nearest(Point(x,y))
        if foot[k][0].buffer(0).distance(Point(x,y))<21: P['a'][j]=foot[k][1]
rings=lambda g:[steps(q) for q in g['rings'] if len(q)>3]
ponds=[]
for r in O('ponds'):
    a=r['attributes'];ac=(a['AREASQKM'] or 0)*247.105
    if any(inside(*c) for q in r['geometry']['rings'] for c in q[:1]): ponds.append([(a['WATERBODY_NAME'] or a['GNIS_NAME'] or '').strip(),round(ac,2) if a['FTYPE_DESCRIPTION'] in('Lake/Pond','Reservoir') else 0,rings(r['geometry'])])
flood=[]
for r in O('flood'):
    a=r['attributes']
    if a['SFHA_TF']=='T' and any(inside(*c) for q in r['geometry']['rings'] for c in q[::20]): flood.append([a['FLD_ZONE']+(', floodway' if 'FLOODWAY' in (a['ZONE_SUBTY'] or '') else ''),rings(r['geometry'])])
hv=[[a['VOLTAGE'] if (a['VOLTAGE'] or 0)>0 else 0,s] for r in O('hv') for a in [r['attributes']] for q in r['geometry']['paths'] for s in lay(LineString(q),.00001)]
# Public lists become markers too, each one saying where it came from. They never count as company information.
def pub(kind,t,n,addr,x,y,src):
    if not inside(x,y): return
    if kind not in kinds: kinds.append(kind)
    items.append({'i':'','k':kinds.index(kind),'t':t,'n':n,'a':addr,'x':X(x),'y':Y(y),'d':[],'src':src})
name=lambda v:re.sub(r"'S\b","'s",v.strip().title())
for r in O('ust'): # state plane feet are given, but the server also sends latitude and longitude
    a=r['attributes'];n=a['ACTIVE_USTS_COUNT'] or 0
    if n>0:
        # The gasoline column reads 0 even at gas stations, so only the total, diesel and heating oil are used.
        w=[f"{a[c]} {l}" for c,l in [('ACTIVE_DIESEL_COUNT','diesel'),('ACTIVE_HEATINGOIL_COUNT','heating oil')] if a[c]]
        pub('Underground fuel tanks',a['PI_NAME'].strip(),f"{n} in use"+(f" (listed: {', '.join(w)})" if w else ''),f"{a['ADDRESS'].split(' - ')[0].strip()}, {a['MUNICIPALITY'].strip()}",r['geometry']['x'],r['geometry']['y'],'NJ DEP tank list, '+stamp(a['DATALOAD_DATE']))
for r in O('nbi'):
    a=r['attributes'];posted=a['OPEN_CLOSED_POSTED_041'];o=a['VERT_CLR_OVER_MT_053'] or 99.99;u=a['VERT_CLR_UND_054B'] or 0;n=[]
    if posted in('P','R'): n.append('POSTED FOR WEIGHT. Read the sign before crossing')
    if posted=='K': n.append('CLOSED')
    ft=lambda m:f"{int(m*39.3701//12)} ft {int(m*39.3701%12)} in"
    if o<4.35: n.append(f'Clearance on the bridge {ft(o)}')
    if 0<u<4.35 and a['VERT_CLR_UND_REF_054A']=='H': n.append(f'Clearance under it {ft(u)}')
    d=str(a['DATE_OF_INSPECT_090'] or '').zfill(4)
    if n: pub('Weight or height limit',name(a['FACILITY_CARRIED_007'])+' over '+name(a['FEATURES_DESC_006A']),'. '.join(n),'',r['geometry']['x'],r['geometry']['y'],f'Federal bridge list, inspected {int(d[:2])}/20{d[2:]}')
rl=[LineString(q) for z in glob.glob(f'{A.open}/tl_2025_us_rails.zip') for t in shapefile.Reader(z).iterShapes(bbox=[W,S,E,N]) if len(t.points)>1 for q in [t.points]]
for c in (read(A.lines) or {}).get('cross',[]) if A.lines else []: # made by tools/lines.py: only crossings that sit on a working track
    pub('Railroad crossing ID',c[0],'. '.join(q for q in [c[1] or 'Private crossing',c[2] and 'Milepost '+c[2],c[3]+(f', trains up to {c[6]} mph' if c[6] else ''),c[4] and 'To stop trains call '+c[4],c[5] and 'Also on the federal list: '+c[5]] if q),'',W+c[7]/1e5,S+c[8]/1e5,'Federal crossing list. The blue sign at the crossing is the final word')
for r in O('rrx') if not A.lines else []:
    a,g=r['attributes'],r['geometry'];off=min([l.distance(Point(g['x'],g['y'])) for l in rl] or [1])
    # The federal list puts some Morris and Warren County crossings here by mistake. Keep only Hunterdon ones that sit on the tracks.
    if a['COUNTYNAME']=='HUNTERDON' and a['CrossingPosition']=='At Grade' and off<.0006:
        pub('Railroad crossing ID',a['CrossingID'],f"{name(a['STREET'])}. Milepost {a['RailroadMilepostNumber'].lstrip('0')}. {({'NJTR':'NJ Transit','NS':'Norfolk Southern'}).get(a['RailroadCode'],a['RailroadCode'])}. {a['CrossingType']} crossing",'',g['x'],g['y'],'Federal crossing list')
for f,k,c,b,src in [('schools','School or day care','SCHOOLNAME','ADDRESS1','State school list, '),('ltc','Nursing home','FacilityName','Address1','State list')]:
    for r in O(f): a=r['attributes'];pub(k,a[c].strip(),('Phone '+a['PHONE']) if a.get('PHONE') else '',re.sub(r'\s+',' ',a[b].replace('#','')).strip()+', '+(a.get('CITY') or a.get('City') or ''),r['geometry']['x'],r['geometry']['y'],src+(stamp(a['LAST_UPDATE']) if a.get('LAST_UPDATE') else ''))
for r in O('faa'):
    a=r['attributes'];t={'H':'Heliport','A':'Airport'}.get(a['SITE_TYPE_CODE'])
    if t and a['ARPT_STATUS']=='O': pub('Airport or heliport',a['ARPT_NAME'].strip(),f"{t}, FAA ID {a['ARPT_ID']}. {'Open to the public' if a['FACILITY_USE_CODE']=='PU' else 'Private: ask first'}. {a['CITY'].strip().title()}",'',r['geometry']['x'],r['geometry']['y'],'FAA list, '+a['EFF_DATE'][:7].replace('/','-'))
# Hydrants and fill sites that volunteers put on OpenStreetMap. Kept apart from the company's own, and dropped where we already have one.
osm=(read(f'{A.open}/osm.json') or {}).get('elements',[]);far=lambda x,y,l:min([math.hypot((x-h['x'])*.76,y-h['y'])*1.11 for h in l] or [1e9]);ours=list(hyd)
for e in osm:
    t=e.get('tags',{});k=t.get('emergency');x,y=e['lon'],e['lat'];src=f"OpenStreetMap volunteers, {e['timestamp'][:4]}"
    if not inside(x,y): continue
    if k=='fire_hydrant' and far(X(x),Y(y),ours)>40: hyd.append({'i':'','t':t.get('ref',''),'ok':1,'s':'Not known','x':X(x),'y':Y(y),'flow':'','source':'Hydrant','addr':'','notes':'','src':src})
    elif k in('water_tank','suction_point','fire_water_pond'): pub('Fill site',t.get('name',''),k.replace('_',' '),'',x,y,src)
# Where might an engine reach a pond? Half an acre or more, with a public road within about 80 feet of the water. A place to go and look, nothing more.
from shapely.ops import nearest_points
walk=[(LineString([(X(x)*.76,Y(y)) for x,y in q]),(r['attributes']['PRIMENAME'] or '').strip()) for r in O('roads') if r['attributes']['ROADCLASS'] in('S1200','S1400') and r['attributes'].get('ACCESSSTYP') in('N',None) for q in r['geometry']['paths'] if len(q)>1]
if walk:
    tree=STRtree([w[0] for w in walk])
    for r in O('ponds'):
        a=r['attributes'];ac=(a['AREASQKM'] or 0)*247.105
        if ac<.5 or a['FTYPE_DESCRIPTION'] not in('Lake/Pond','Reservoir'): continue
        g=Polygon([(X(x)*.76,Y(y)) for x,y in max(r['geometry']['rings'],key=len)]).buffer(0);k=tree.nearest(g);d=walk[k][0].distance(g)*1.11
        if d<=25:
            p=nearest_points(walk[k][0],g)[1];pub('Possible draft spot',(a['WATERBODY_NAME'] or a['GNIS_NAME'] or '').strip(),f"{ac:,.1f} acres, about {round(d*3.28/5)*5} ft from {'a road' if walk[k][1] in('','Unnamed Segment') else walk[k][1]}. Found on a map. Nobody has checked depth, bank or access",'',W+p.x/.76/1e5,S+p.y/1e5,'State water map, 2020')
# Power, exits and chemicals from public lists.
main=[LineString([(X(x)*.76,Y(y)) for x,y in q]) for r in O('roads') if r['attributes']['ROADCLASS']=='S1100' for q in r['geometry']['paths'] if len(q)>1];mainname=[(r['attributes']['PRIMENAME'] or '').strip() for r in O('roads') if r['attributes']['ROADCLASS']=='S1100' for q in r['geometry']['paths'] if len(q)>1]
exits=[]
for e in (O('ov_infrastructure') or {'features':[]})['features']:
    a=e['properties'];c=shape(e['geometry']).centroid;tags=dict(a.get('source_tags') or {});src='OpenStreetMap volunteers, '+a['sources'][0]['update_time'][:4]
    if a['class']=='substation' and 'Jersey Central' in tags.get('operator',''): pub('Electric substation',(a.get('names') or {}).get('primary') or 'Substation','JCP&L. Stay out until JCP&L says it is off',"",c.x,c.y,src)
    if a['class']=='motorway_junction' and tags.get('ref') and main:
        k=min(range(len(main)),key=lambda k:main[k].distance(Point(X(c.x)*.76,Y(c.y))));exits.append((tags['ref'],mainname[k],c.x,c.y,src))
for n,road,x,y,src in exits: pub('Highway exit','Exit '+n,road,'',x,y,src)
seen=set()
for f,what in [('rcra','Makes a large amount of hazardous waste'),('tri','Reports toxic chemicals')]:
    for r in O(f):
        a=r['attributes']
        if f=='rcra' and a['INTEREST_TYPE'] not in('LQG','TSD') or re.search('CLOSED',str(a['ACTIVE_STATUS'])) or (a['REGISTRY_ID'],f) in seen: continue
        seen.add((a['REGISTRY_ID'],f));pub('Chemicals on site',a['PRIMARY_NAME'].strip(),what+'. The list keeps old and one-time entries, so it may be gone',f"{a['LOCATION_ADDRESS'].strip()}, {(a['CITY_NAME'] or '').strip().title()}",r['geometry']['x'],r['geometry']['y'],'EPA list, December 2026')
# Trails, and the parts of a park that matter for getting to someone. Restrooms and playgrounds are left out.
trails=[]
for r in O('trails'):
    a=r['attributes'];c=(a['TRL_COLOR'] or '').replace('Lt ','Light ');park=(a['PARK_NAME'] or '').strip()
    for q in r['geometry']['paths']:
        for s in lay(LineString(q),.00001): trails.append([re.sub(r'\s+',' ',a['TRAIL_NAME'] or 'Trail').strip(),'' if c in('NA','') else c,(a['TRL_SRFACE'] or '').replace('Unknown',''),'' if park=='Non-State Land' else park,s])
PARK={'Parking':'Parking','Unpaved Parking':'Parking, unpaved','Pulloff Parking':'Pull-off parking','Gate - Metal':'Metal gate','Gate - Wire':'Wire gate','Gate - Wood':'Wood gate','Boat Launch':'Boat launch','Cartop Boat Launch':'Small boat launch, no trailers','Entrance':'Entrance','Bridge':'Bridge','Boardwalk':'Boardwalk','Campground':'Campground','Group Campground':'Group campground','Office':'Office','Visitor Contact Station':'Visitor station','Shelter':'Shelter','Picnic Pavilion':'Pavilion','Dam':'Dam','Beach Access':'Beach access','Range - Centerfire Rifle':'Rifle range','Range - Shotgun':'Shotgun range','Range - Archery':'Archery range'}
for r in O('parkpoi'):
    a=r['attributes'];k=PARK.get(a['FEATURE_TYPE'])
    if k and a['OPNS_STAT']!='Closed':
        n=re.sub(r'\s+',' ',a['FEATURE_NAME'] or '').strip();y=(a['SCRCE_DATE'] or '')[-2:];pub('Park access',k+('' if not n or n.lower() in k.lower() else ': '+n),(a['FACILITY_LABEL'] or '').strip(),'',r['geometry']['x'],r['geometry']['y'],'NJ DEP parks list'+(', 20'+y if y.isdigit() else ''))
# Gates, towers, charging and propane. Then the places that have something live: river gauges and state cameras. Only cameras that were seen working are on that list.
for e in (O('ov_infrastructure') or {'features':[]})['features']:
    a=e['properties'];k=a['class'];tags=dict(a.get('source_tags') or {});c=shape(e['geometry']).centroid;src='OpenStreetMap volunteers, '+a['sources'][0]['update_time'][:4]
    if k in('gate','lift_gate'): pub('Gate',{'lift_gate':'Lift gate'}.get(k,'Gate'),'. '.join(x for x in [{'yes':'Locked','no':'Not locked'}.get(tags.get('locked'),''),'Private' if tags.get('access') in('private','no') else '',tags.get('description','').strip()] if x),'',c.x,c.y,src)
    if k in('mobile_phone_tower','communication_tower'): pub('Radio or cell tower','Radio tower' if k=='communication_tower' or tags.get('communication:radio')=='yes' else 'Cell tower','. '.join(x for x in [{'monopole':'Single pole','lattice':'Steel lattice','guyed_lattice':'Steel lattice with guy wires','concealed':'Hidden inside something else'}.get(tags.get('tower:construction'),''),tags.get('operator','')] if x),'',c.x,c.y,src)
for r in O('altfuel'):
    a=r['attributes'];n=[f"{a[c]} {l}" for c,l in [('EV_DC_FAST','fast'),('EV_LEVEL_2','regular')] if a[c]];src='US DOE station list, '+(a['UPDATED_AT'] or '')[:7]
    if a['STATUS_CODE']=='E' and a['FUEL_TYPE'] in('ELEC','LPG'): pub('EV charging' if a['FUEL_TYPE']=='ELEC' else 'Propane fuel station',a['STATION_NAME'].strip(),'Chargers: '+', '.join(n) if n else '',f"{a['STREET_ADDRESS'].strip()}, {a['CITY'].strip()}",r['geometry']['x'],r['geometry']['y'],src)
say('Trail pieces:',len(trails),'on',len({(t[0],t[3]) for t in trails}),'trails')
say('Community hydrants added:',sum(1 for h in hyd if h.get('src')))
say('From public lists:',dict(collections.Counter(kinds[m['k']] for m in items if m.get('src'))),'Open water:',len(ponds),'Flood areas:',len(flood),'High-voltage lines:',len(hv),'Addresses with a building size:',sum(1 for v in P['a'] if v))
water=[] if ponds else shp('tl_2025_34019_areawater',.00003);streams=shp('tl_2025_34*_linearwater',.00003);rail=shp('tl_2025_us_rails',.00003)
border=[[n,s] for n,r in edges for s in lay(LineString(r),.0001)]
big={};[big.__setitem__(n,max(big.get(n,Polygon()),Polygon(r).buffer(0).intersection(frame),key=lambda g:g.area)) for n,r in edges]
lab=[[n,X(c.x),Y(c.y)] for n,g in big.items() if g.area>2e-5 for c in [g.representative_point()]] # one label for each town, inside the part you can see
if stations:
    seen=set()
    for t in C('towns') or []:
        n=re.sub(r' Borough$','',t['attributes']['MUN_LABEL'].strip())
        for q in t['geometry']['rings']:
            if len(q)<4: continue
            g=LineString(q).intersection(outer)
            for p in getattr(g,'geoms',[g]):
                if p.geom_type=='LineString' and not p.is_empty: border.append([n,steps(p.coords)])
        g=max((Polygon(q).buffer(0) for q in t['geometry']['rings'] if len(q)>3),key=lambda g:g.area).intersection(FAR)
        if n not in big and g.area>2e-4: c=g.representative_point();lab.append([n,X(c.x),Y(c.y)])
say('Map:',len(roads),'road pieces,',len(bld),'buildings,',len(water),'ponds and rivers,',len(streams),'streams,',len(rail),'rail lines')
# A document always lands in the same group, so adding one later changes one file and not all of them.
for old in glob.glob(A.out+'/docs-*.bin'): os.remove(old)
for d in sorted(docs,key=lambda d:d['h']):
    # Drive's connection takes about 7.5 MB at a time, so a full group carries on in a second file.
    part=1
    while os.path.exists(f"{A.out}/{d['f']}") and os.path.getsize(f"{A.out}/{d['f']}")+len(bodies[d['h']])>7000000: part+=1;d['f']=f"docs-{d['h'][0]}{part}.bin"
    with open(f"{A.out}/{d['f']}",'ab') as o: d['o']=o.tell();o.write(bodies[d['h']])
today=datetime.date.today().isoformat();put=lambda n,o:open(f'{A.out}/{n}','w').write(json.dumps(o,separators=(',',':')))
# --boxes: what each fire box covers, who goes first, and how much of it has hydrants. From the company's own lists.
# --sites: landing zones and fill sites, one entry each, checked by hand against coordinates and aerial photos.
def mileposts(q):
    # the same points, counted from this map's own corner
    dx,dy=round((q['from'][0]-W)*1e5),round((q['from'][1]-S)*1e5);move=lambda l:[z and [z[0]+dx,z[1]+dy] for z in l]
    return [{**r,'r':[{**u,'p':move(u['p']),**({'q':move(u['q'])} if 'q' in u else {})} for u in r['r']]} for r in q['roads']]
put('index.json',{'v':1,'made':today,'also':also,**({'legs':read(A.legs)} if A.legs else {}),**({k:{placed[q]:(v if k=='roofs' else [X(v[0]),Y(v[1]),v[2]]) for q,v in read(getattr(A,k)).items() if q in placed} for k in('drives','roofs') if getattr(A,k)}),**({'miles':mileposts(read(A.mileposts))} if A.mileposts else {}),**({'sites':read(A.sites)} if A.sites else {}),**({'boxes':read(A.boxes)} if A.boxes else {}),'from':[W,S],'size':[X(E),Y(N)],**({'far':edge_,'stations':stations} if stations else {}),'iar':datetime.datetime.fromisoformat(iar['readAt'].replace('Z','+00:00')).astimezone(zoneinfo.ZoneInfo('America/New_York')).date().isoformat() if iar.get('readAt') else '',**({'near':near['readAt'][:10]} if near.get('readAt') else {}),'tax':newest,'kinds':kinds,'towns':towns,'streets':streets,'facts':facts,'places':P,'items':items,'hydrants':hyd,'zones':zones,'plans':plans,'docs':docs,'ponds':ponds,'flood':flood,'hv':hv,'trails':trails})
# Business names go on the addresses they match. The app's own address reader does the matching, so both always agree.
b=f'{A.open}/ov_place.json'
if os.path.exists(b): say(subprocess.run(['node',os.path.dirname(os.path.abspath(__file__))+'/names.mjs',f'{A.out}/index.json',b],check=True,capture_output=True,text=True).stdout.strip())
put('map.json',{'v':1,'names':rn,'roads':roads,'buildings':bld,'water':water,'streams':streams,'rail':rail,'border':border,'towns':lab})
files=[]
pics=[]
if A.photos:
    import shutil
    for old in glob.glob(A.out+'/photo*'): os.remove(old)
    for p in ['photos.json',*sorted(os.path.basename(p) for p in glob.glob(A.photos+'/photo-*.bin'))]: shutil.copy(f'{A.photos}/{p}',A.out);pics.append(p)
if A.streets: import shutil;shutil.copy(A.streets,A.out+'/streets.json');pics.append('streets.json') # streets of about 20 ft or less, read by eye off the aerial photos with tools/width.py
if A.form23: import shutil;shutil.copy(A.form23,A.out+'/form23.pdf');pics.append('form23.pdf') # the company's blank Form 23, straight from 04 Forms
if A.public: import shutil;shutil.copy(A.public,A.out+'/open.json');pics.append('open.json') # public data from tools/opendata.py, on its own so it can change without the rest
if A.complexes: import shutil;shutil.copy(A.complexes,A.out+'/complexes.json');pics.append('complexes.json') # housing complexes: name, main address, streets, and the word their hydrant notes use
if A.erg: import shutil;shutil.copy(A.erg,A.out+'/erg.json');pics.append('erg.json') # made by tools/erg.py
if A.heights: import shutil;shutil.copy(A.heights,A.out+'/heights.bin');pics.append('heights.bin') # made by tools/heights.py
if A.lines: import shutil;shutil.copy(A.lines,A.out+'/lines.json');pics.append('lines.json') # made by tools/lines.py
if A.ground: import shutil;shutil.copy(A.ground,A.out+'/ground.bin');pics.append('ground.bin') # made by tools/ground.py
for f in ['index.json','map.json',*sorted({d['f'] for d in docs}),*pics]: b=open(f'{A.out}/{f}','rb').read();files.append({'name':f,'size':len(b),'sha':hashlib.sha256(b).hexdigest()})
put('manifest.json',{'made':today,'files':files});say('Files:',len(files),'Total MB:',round(sum(f['size'] for f in files)/1048576,1),'Largest MB:',round(max(f['size'] for f in files)/1048576,1))
