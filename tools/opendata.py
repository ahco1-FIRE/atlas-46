"""Builds open.json: what public agencies publish that helps on a call. It goes to the locked company Drive with the rest of the directory, NEVER into this public code.
Every source is one LAYER. An update throws the old layer away and puts the new one in its place, so nothing old is left behind on a tablet. The old copy goes to the archive.
Run: python3 tools/opendata.py --index index.json --out folder [--before old-open.json] [--keep folder-with-raw-copies] [--only flood,dams]
  --index   the directory from tools/preplans.py. Gives the corner of the map, the towns and the addresses
  --before  the open.json that is on the tablets now. Layers that fail a check are kept from it, and changes are listed
  --keep    use the raw copies saved there and do not go to the internet
  --local   the company's own hand-checked list, from the locked Drive: signs people looked up, businesses and public places
  --map     map.json from tools/preplans.py, for the building outlines. Needed for the access roads
  --only    pull just these layers. The rest come from --before
Out: open.json, changes.md (what was added, removed or refused, in plain words), raw/ (what each agency sent, to archive).
Rules for a layer: it has to change what an officer does in the first hour, it has to have a place on the map, and it has to have a source that can be asked again. No residents, no patients, no names of people."""
import argparse,collections,csv,datetime,io,json,math,os,re,subprocess,sys,time,urllib.parse,urllib.request,zipfile
from shapely.geometry import Polygon,Point,box
from shapely.ops import unary_union
A=argparse.ArgumentParser();[A.add_argument('--'+k,default='') for k in ['index','out','before','keep','only','local','map']];A=A.parse_args()
LOCAL=json.load(open(A.local)) if A.local else {};D=json.load(open(A.index));W,S=D['from'];E,N=W+D['size'][0]/1e5,S+D['size'][1]/1e5;BOX=f'{W},{S},{E},{N}';FRAME=box(W,S,E,N)
X=lambda v:round((v-W)*1e5);Y=lambda v:round((v-S)*1e5);inside=lambda x,y:W<=x<=E and S<=y<=N
today=datetime.date.today();RAW=A.keep or A.out+'/raw';os.makedirs(RAW,exist_ok=True);os.makedirs(A.out,exist_ok=True)
DEP='https://mapsdep.nj.gov/arcgis/rest/services/Features/';OGIS='https://services2.arcgis.com/XVOqAjTOJ5P6ngMu/arcgis/rest/services/';FEMA='https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/';EIA='https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/'
DOT='https://services.arcgis.com/HggmsDF7UJsNN1FK/arcgis/rest/services/';COUNTY='https://services.arcgis.com/7lArfgDCUxJzYemD/arcgis/rest/services/'
# id: name, who publishes it, how often to look again (months), what it is for
ABOUT={
 'chem':('Chemical Sites','NJ DEP and US EPA',12,'What is stored or used at a plant, by name where a public report names it'),
 'power':('Battery, Solar & Power Plants','US Energy Information Administration and NJ DEP',12,'Battery fires, solar fields that stay live in daylight, generators'),
 'dams':('Dams','US Army Corps of Engineers, National Inventory of Dams',6,'Who is downstream, and whether the dam has an emergency plan'),
 'care':('Nursing & Assisted Living','NJ Department of Health',6,'People who cannot walk out'),
 'senior':('Senior & Apartment Housing','Hunterdon County',12,'Many people, some who need help'),
 'kids':('Child Care Centers','NJ Department of Children and Families',3,'How many children, and how old'),
 'schools':('Schools','NJ Office of GIS',12,'Many people in one place'),
 'mines':('Old Mines','NJ Geological and Water Survey',60,'A person or a rig through the ground, open shafts'),
 'quarry':('Quarries & Mills','US Mine Safety and Health Administration',12,'High walls, deep water, blasting, heavy machines'),
 'towers':('Registered Towers','Federal Communications Commission',12,'Height and who to call before anyone climbs'),
 'land':('Public & Preserved Land','NJ DEP Green Acres',12,'Whose land it is for a brush fire or a search'),
 'flood':('Flood Zones','FEMA National Flood Hazard Layer',6,'Where water goes'),
 'wells':('Public Well Areas','NJ DEP',24,'A spill here can reach drinking water'),
 'bridges':('Bridges: Weight & Height','US DOT National Bridge Inventory, with county, town and company records',6,'Where an engine cannot cross, and what a rig will not fit under'),
 'business':('Businesses With Hazards','Business list (Overture Maps) and state tax records, picked by hand',12,'What is likely inside, by the type of business'),
 'public':('Public Places','Business list (Overture Maps) and state tax records, picked by hand',12,'Many people, or people who sleep there'),
 'town':('Township Line','NJ Office of GIS',12,'The edge of the Township of Clinton on the Box Info map'),
 'sun':('Solar Seen From Above','NJ Office of GIS aerial photos of 2025. Each one was found on the photo and looked at',12,'Panels that are on no company pin: a roof that cannot be cut there, and wires that stay live in daylight'),
 'fresh':('New & Changed Buildings','NJ Department of Community Affairs building permits, township minutes and news, looked up by hand',6,'A building no map shows yet, or one that is not what it was'),
 'built':('Building Facts','Federal laser survey, state tax record, National Register papers, Census',60,'How far the ground drops around a building, where the garage is, shared walls, slate roofs and what the area heats with'),
 'ways':('Access Roads & Ways In','OpenStreetMap, with state parcel lines',12,'Emergency cut-throughs, drives behind a building, and every opening to a property'),
 'calls':('Who to Call','Each company or agency, read off its own page',6,'Utility, pipeline, railroad and state numbers')}
DROP={'chem':['Chemicals on site'],'care':['Nursing home'],'schools':['School or day care'],'bridges':['Weight or height limit']}
said=[];layers={};say=lambda t:(said.append(t),print(t))
def web(u,p=None,tries=3):
    for k in range(tries):
        try: return urllib.request.urlopen(urllib.request.Request(u+('?'+urllib.parse.urlencode(p) if p else ''),headers={'User-Agent':'ATLAS46-preplan-data/1.0'}),timeout=150).read()
        except Exception as e: bad=e;time.sleep(3*k+2)
    raise RuntimeError(f'{u.split("?")[0]}: {bad}')
def raw(name,get):
    """What the agency sent, saved as it came. With --keep it is read back instead."""
    p=f'{RAW}/{name}'
    if not A.keep: b=get();open(p,'wb').write(b)
    return open(p,'rb').read()
def layer_(name,url,fields='*',where='1=1',shape_=True):
    """Everything an agency's map service holds inside our area."""
    def get():
        out=[];o=0;meta=json.loads(web(url,{'f':'json'}))
        while 1:
            r=json.loads(web(url+'/query',{'where':where,'geometry':BOX,'geometryType':'esriGeometryEnvelope','inSR':4326,'spatialRel':'esriSpatialRelIntersects','outFields':fields,'outSR':4326,'geometryPrecision':6,'returnGeometry':str(shape_).lower(),'f':'json','resultOffset':o,'resultRecordCount':500}))
            if 'error' in r: raise RuntimeError(f'{url}: {r["error"]}')
            f=r.get('features',[]);out+=f;o+=len(f)
            if not f or not r.get('exceededTransferLimit'): break
        e=meta.get('editingInfo') or {};e=e.get('dataLastEditDate') or e.get('lastEditDate')
        return json.dumps({'url':url,'edited':time.strftime('%Y-%m-%d',time.gmtime(e/1000)) if e else '','read':today.isoformat(),'features':out}).encode()
    return json.loads(raw(name+'.json',get))
at=lambda f:(f['geometry']['x'],f['geometry']['y']);clean=lambda s:re.sub(r'\s+',' ',str(s or '').replace('\xa0',' ')).strip()
GRID=collections.defaultdict(list);[GRID[str(n)].append(j) for j,n in enumerate(D['places']['n'])];DOORS={f"{n} {D['streets'][s]}".upper() for n,s in zip(D['places']['n'],D['places']['s'])}
SMALL={'Of','And','At','The','For','In','On'};KEEP=r'^(LLC|NJ|USA?|II|III|IV|AZ|3M|YMCA|JCP&L|NJDOT|DPW|WMA|MRI|CSC|BASF|AR|CIP|N|S|E|W|RD|RT|US)$'
def nice(s):
    s=clean(s)
    if re.search(r'[a-z]',s): return s
    w=[q if re.match(KEEP,q.strip('.,')) and q not in('RD','RT') else q.capitalize() for q in s.split(' ')];return re.sub(r"\bMc([a-z])",lambda m:'Mc'+m[1].upper(),' '.join(q.lower() if k and q in SMALL else q for k,q in enumerate(w)))
FIXED=[]
def pin(kind,t,n,a,x,y,src,**more):
    """An address that does not exist, on a pin that sits right on a door with the same number, takes the name of that door's street."""
    a=re.sub(r'\bTwp\b\.?','Township',clean(a));m=re.match(r'(\d+)\s+(.+?)(,.*|$)',a)
    if m and a.split(',')[0].upper() not in DOORS:
        P=D['places'];near=[j for j in GRID.get(m[1],[]) if math.hypot((P['x'][j]-X(x))*.76,P['y'][j]-Y(y))*1.11<60]
        if near and not re.search(r'\b(RT|ROUTE|HWY|HIGHWAY|NJ|US|PO)\b|#',m[2].upper()):
            st=D['streets'][P['s'][near[0]]]
            if st.upper().split()[0]!=m[2].upper().split()[0]: FIXED.append(f'{t}: {m[1]} {m[2]} is {m[1]} {st}');a=f'{m[1]} {st}{m[3]}'
    return {"kind":kind,'t':clean(t).rstrip('. '),'n':clean(n),'a':clean(a),'x':X(x),'y':Y(y),'d':[],'src':src,**more}
month=lambda d:datetime.date.fromisoformat(d).strftime('%B %Y') if d else today.strftime('%B %Y')
key=lambda s:re.sub(r'[^A-Z0-9]','',re.sub(r'\b(INCORPORATED|INC|LLC|CORP(ORATION)?|CO(MPANY)?|USA?|DBA.*)\b','',clean(s).upper()))
def step(r):
    o=[];px=py=0
    for x,y in r:
        x,y=X(x),Y(y)
        if o and (x,y)==(px,py): continue
        o+=[x-px,y-py] if o else [x,y];px,py=x,y
    return o
def poly(rings):
    g=None
    for r in rings:
        if len(r)>3: p=Polygon(r).buffer(0);g=p if g is None else g.symmetric_difference(p)
    return g or Polygon()
def rings(g,fine):
    g=g.intersection(FRAME).simplify(fine);out=[]
    for p in getattr(g,'geoms',[g]):
        if p.geom_type=='Polygon' and p.area>3e-9: out+=[r for r in [step(p.exterior.coords),*[step(i.coords) for i in p.interiors if Polygon(i).area>3e-9]] if len(r)>=8]
    return out
def put(id,date,items=None,note='',**extra):
    """date is the day the agency says the data is from. Empty when the agency does not say: then the tablet shows the day it was copied."""
    layers[id]={'id':id,'name':ABOUT[id][0],'by':ABOUT[id][1],'date':date,'copied':today.isoformat(),'again':ABOUT[id][2],'why':ABOUT[id][3],'note':note,**({'drop':DROP[id]} if id in DROP else {}),**({'items':items} if items is not None else {}),**extra}

# ---- one function for each layer ----
def chem():
    """One entry for each plant. The state's own lists say it is there now. EPA's yearly report names the chemicals."""
    sites={}
    def add(name,addr,city,x,y,why,rank):
        hit=next((s for s in sites.values() if math.hypot((s['x']-x)*.76,s['y']-y)*111195<350 and (s['key'][:6]==key(name)[:6] or re.match(r'\d+',addr) and re.match(r'\d+',s['a']) and re.match(r'\d+',addr)[0]==re.match(r'\d+',s['a'])[0])),None)
        if not hit: hit=sites.setdefault(len(sites),{'t':nice(name),'key':key(name),'a':f'{nice(addr)}, {nice(city)}','x':x,'y':y,'why':{},'chem':{},'year':0})
        if why: hit['why'][why]=rank
        return hit
    e=DEP+'Environmental/MapServer/'
    for f in layer_('nj-tcpa',e+'128')['features']:
        a=f['attributes']
        if a['TCPA_STATUS']=='REGISTERED': add(a['FAC_NAME'],a['PHYS_ADDR'],a['PHYS_CITY'],*at(f),'On the state list for extremely hazardous substances (TCPA)',0)
    for f in layer_('nj-crtk',e+'126')['features']: a=f['attributes'];add(a['FAC_NAME'],a['PHYS_ADDR'],a['PHYS_CITY'],*at(f),'Reports its chemicals under Right to Know: ask for its Tier II sheet',1)
    for f in layer_('nj-dpcc',e+'127')['features']: a=f['attributes'];add(a['PI_NAME'],a['LINE1_ADDR_DESC'],a['SITE_CITY'],*at(f),'Stores hazardous liquids in bulk (state DPCC list)',2)
    for f in layer_('nj-waste',DEP+'Utilities/MapServer/28')['features']:
        a=f['attributes'];t=a['FACILITY_TYPE'];w='Treats or stores hazardous waste' if 'Hazardous' in t else 'Trash transfer station' if 'Transfer' in t else 'Medical waste' if 'Medical' in t else ''
        if w: add(a['FACILITY_NAME'],a['ADDRESS'],a['MUNICIPALITY'],*at(f),w,3)
    for f in layer_('nj-scrap',DEP+'Utilities/MapServer/31')['features']: a=f['attributes'];add(a['SITE_NAME'],a['ADDRESS_LINE_1'],a['CITY'],*at(f),'Scrap metal and vehicle yard',4)
    last=0
    for c in ['HUNTERDON','SOMERSET','WARREN','MORRIS']:
        for r in json.loads(raw(f'epa-tri-{c.lower()}.json',lambda:web(f'https://data.epa.gov/efservice/tri_facility/state_abbr/NJ/county_name/{c}/tri_reporting_form/reporting_year/>/{today.year-4}/JSON'))):
            la,lo=[(lambda v:v//10000+v//100%100/60+v%100/3600)(int(r[k] or 0)) for k in('fac_latitude','fac_longitude')];y=int(r['reporting_year'])
            if r['fac_closed_ind']!='0' or not inside(-lo,la): continue
            n=clean(re.sub(r'\s*\(.*','',r.get('cas_chem_name') or r.get('generic_chem_name') or ''))
            if not n: continue
            s=add(r['facility_name'],r['street_address'],r['city_name'],-lo,la,'',9);last=max(last,y)
            if y>s['year']: s['year']=y;s['chem']={}
            if y==s['year']: s['chem'][n]=1
    out=[]
    for s in sites.values():
        note=[w for w,_ in sorted(s['why'].items(),key=lambda q:q[1])]
        if s['chem']: note.append(f"Used there in {s['year']} (EPA): {', '.join(sorted(s['chem']))}")
        out.append(pin('Chemicals on site',s['t'],'. '.join(note),s['a'],s['x'],s['y'],f"NJ DEP and EPA lists, {month('')}"))
    put('chem','',out,f'The state lists carry no date. Newest EPA report: {last}. A site can hold more than any list says. Ask for its Tier II sheet.')
def power():
    out=[];seen=[];when=''
    for f in layer_('eia-plants',EIA+'Power_Plants_in_the_US/FeatureServer/0')['features']:
        a=f['attributes'];p=str(a['Period']);when=max(when,f'{p[:4]}-{p[4:]}-01');s=a['PrimSource'];x,y=at(f);kind,n={'batteries':('Battery storage site',f"{a['Bat_MW']:g} megawatts of batteries"),'solar':('Solar field',f"{a['Total_MW']:g} megawatts. Panels stay live in daylight")}.get(s,('Power plant',f"{a['Total_MW']:g} megawatts, {s}"))
        out.append(pin(kind,a['Plant_Name'],f"{n}. Run by {clean(a['Utility_Na']).rstrip('.')}",f"{a['Street_Add']}, {a['City']}",x,y,f'US Energy Information Administration, {month(when)}'));seen.append((x,y))
    for f in layer_('nj-gridsolar',DEP+'Utilities/MapServer/16')['features']:
        a=f['attributes'];x,y=a['LONGITUDE'],a['LATITUDE']
        if inside(x,y) and not any(math.hypot((x-q)*.76,y-r)*111195<700 for q,r in seen): out.append(pin('Solar field',nice(a['COMPNAME']),f"{a['SYSTEMSIZE']/1000:.1f} megawatts. Panels stay live in daylight",f"{nice(a['INSTALLADD'])}, {nice(a['INSTALLCITY'])}",x,y,f"NJ DEP, built {a['YEAR']}"))
    put('power',when,out,'Only sites of 1 megawatt or more are on the federal list. Roof panels are on the company map.')
def dams():
    b=raw('nid.csv',lambda:web('https://nid.sec.usace.army.mil/api/nation/csv')).decode('utf-8-sig');head,rest=b.split('\n',1);when=re.search(r'\d{4}-\d\d-\d\d',head);out=[];rows=[r for r in csv.DictReader(io.StringIO(rest)) if r['State']=='New Jersey' and r['Longitude'] and inside(float(r['Longitude']),float(r['Latitude']))]
    if not A.keep: # keep only our part of a 70 MB file
        with open(RAW+'/nid.csv','w',newline='') as o: o.write(head+'\n');w=csv.DictWriter(o,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
    H={'High':'HIGH HAZARD: if it fails, people are likely to die','Significant':'Significant hazard: if it fails, property and roads are damaged','Low':'Low hazard'}
    for r in rows:
        org=r['Owner Names'] if re.search(r'Authority|Borough|Township|County|Division|Museum|Association|Club|Center|Inc|Mills|NJWSA|Army',r['Owner Names']) else ''
        n=[H.get(r['Hazard Potential Classification'],''),f"{float(r['NID Height (Ft)']):g} ft high" if r['NID Height (Ft)'] else '',f"on {r['River or Stream Name']}" if r['River or Stream Name'] else '',f"Condition: {r['Condition Assessment'].lower()}" if r['Condition Assessment'] and 'Not' not in r['Condition Assessment'] else '',f"Emergency plan: {r['EAP Last Revision Date']}" if r['EAP Prepared']=='Yes' else '',f"Owner: {org}" if org else '']
        out.append(pin('Dam',re.sub(r'\bNew Jersey No Name #\s*(\d+)( Dam)?',r'Unnamed Dam No. \1',r['Dam Name']),'. '.join(q for q in n if q),r['City'],float(r['Longitude']),float(r['Latitude']),f"National Inventory of Dams, {month(when[0] if when else '')}"))
    put('dams',when[0] if when else '',out,'Hazard is about what is downstream. It does not mean the dam is about to fail. Condition is the engineer\'s last rating.')
def care():
    f=layer_('nj-ltc',OGIS+'NJ_Long_Term_Care_Facilities/FeatureServer/0');out=[]
    for q in f['features']: a=q['attributes'];out.append(pin('Nursing home',a['FacilityName'],'',f"{a['Address1']}, {a['City']}",*at(q),f"State map, {month(f['edited'])}"))
    for a,t,n,what,src in LOCAL.get('care',[]):
        q=door(a,t)
        if q: out.append({'kind':'Nursing home','t':n,'n':what,'a':f'{a}, {t}','x':q[0],'y':q[1],'d':[],'src':src})
        else: say(f'Not found on the address list: {n}, {a}, {t}')
    put('care',f['edited'],out,'The state has not updated this map since. It has no bed counts. Newer homes are added by hand.')
def senior():
    f=layer_('hc-senior',COUNTY+'Senior_Citizen_Housing/FeatureServer/0');out=[]
    for q in f['features']:
        a=q['attributes'];r=clean(a.get('Age_Restri'));out.append(pin('Senior or apartment housing',a['Complex_Na'],'. '.join(z for z in [f'Ages {r}' if r and r!='None' else '',f"Office {a['Phone_Num_']}" if a['Phone_Num_'] else ''] if z),f"{clean(a['Complex_St']).split(' to ')[0]} {a['Complex__2']}, {a['Complex_To']}",*at(q),f"Hunterdon County, {month(f['edited'])}"))
    put('senior',f['edited'],out)
def kids():
    f=layer_('nj-childcare',DEP+'Structures/MapServer/4','center_name,address,city,center_phone,licensed_capacity,age_range,sessions,download_date');by={};when=0
    for q in f['features']:
        a=q['attributes'];when=max(when,a['download_date'] or 0);by.setdefault((key(a['address']),key(a['city'])),[]).append((a,at(q)))
    out=[]
    for l in by.values():
        # Before-school and after-school programs in one building are the same children, so the largest number is used, never the sum.
        a,(x,y)=max(l,key=lambda q:q[0]['licensed_capacity'] or 0);names=list(dict.fromkeys(nice(q[0]['center_name']) for q in l));ages=[re.findall(r'\d+(?:\.\d+)?\s*(?:years?|months?|weeks?|yrs?|mos?)?',q[0]['age_range'] or '') for q in l]
        out.append(pin('Child care center',names[0],'. '.join(z for z in [f"Licensed for up to {a['licensed_capacity']} children" if a['licensed_capacity'] else '',f"Ages {clean(a['age_range'])}" if a['age_range'] else '',f"Phone {a['center_phone']}" if a['center_phone'] else '',f"Also here: {', '.join(names[1:3])}" if len(names)>1 else ''] if z),f"{nice(a['address'])}, {nice(a['city'])}",x,y,''))
    d=time.strftime('%Y-%m-%d',time.gmtime(when/1000));[o.__setitem__('src',f'State license list, {month(d)}') for o in out];put('kids',d,out)
def schools():
    f=layer_('nj-schools',OGIS+'School_Point_Locations_of_NJ/FeatureServer/0','SCHOOLTYPE,SCHOOLNAME,ADDRESS1,CITY,PHONE');by={}
    for q in f['features']:
        a=q['attributes']
        if not re.search(r'NURSERY|PRE-?SCHOOL|KINDERGARTEN PREP',(a['SCHOOLTYPE'] or '').upper()): by.setdefault((key(a['ADDRESS1']),key(a['SCHOOLNAME'])),(a,at(q)))
    put('schools',f['edited'],[pin('School or day care',nice(a['SCHOOLNAME']),f"Phone {a['PHONE']}" if a['PHONE'] else '',f"{nice(a['ADDRESS1'])}, {nice(a['CITY'])}",*p,f"State school map, {month(f['edited'])}") for a,p in by.values()],'Preschools are under Child Care Centers.')
def mines():
    out=[];last=''
    for q in layer_('nj-mines',DEP+'Geology/MapServer/0')['features']:
        a=q['attributes'];x,y=at(q);n=nice(a['SITENAME']);gps=clean(a['GPS'])=='YES';yr=re.search(r'20\d\d',a['COMMENTS'] or '');last=max(last,yr[0] if yr else '')
        if inside(x,y): out.append(pin('Old mine',n if n!='Unnamed' else 'Unnamed mine','. '.join(z for z in [f"{nice(a['MJRMINERAL'])} mine" if a['MJRMINERAL'] else '',f"Worked {a['BEGDATE']} to {a['ENDDATE']}" if clean(a['BEGDATE']) and clean(a['ENDDATE']) else '','Spot was found with GPS' if gps else 'Spot is approximate, from old maps','Shafts and tunnels may be open'] if z),nice(a['MUN']).replace(' Twp',' Township'),x,y,'NJ Geological and Water Survey'))
    put('mines',f'{last}-01-01' if last else '',out,'Last field visits were in the 2000s. The mines are from the 1800s and do not move, so age matters less here.',still=1)
def quarry():
    b=raw('msha.zip',lambda:web('https://arlweb.msha.gov/OpenGovernmentData/DataSets/Mines.zip'));z=zipfile.ZipFile(io.BytesIO(b));f=z.namelist()[0];txt=z.read(f).decode('latin-1');out=[];L=txt.split('\n');rows=[L[0]]
    for l,r in zip(L[1:],csv.DictReader(io.StringIO(txt),delimiter='|')):
        if r['STATE']!='NJ' or not r['LATITUDE'] or not r['LONGITUDE']: continue
        y,x=float(r['LATITUDE']),-abs(float(r['LONGITUDE']))
        if not inside(x,y): continue
        rows.append(l)
        if r['CURRENT_MINE_STATUS'] in('Active','Intermittent','Temporarily Idled','NonProducing'): out.append(pin('Quarry or mill',nice(r['CURRENT_MINE_NAME']).replace(' ,',','),'. '.join(q for q in [clean(r['PRIMARY_SIC']).replace('Crushed, Broken','Crushed').replace(' NEC',''),{'Temporarily Idled':'Idle since '+r['CURRENT_STATUS_DT']}.get(r['CURRENT_MINE_STATUS'],'Working'),'High walls, deep water, heavy machines. Ask about explosives' if 'Graphite' not in r['PRIMARY_SIC'] else 'Graphite dust can conduct electricity'] if q),'',x,y,f"Federal mine list, {month('')}"))
    if not A.keep:
        with zipfile.ZipFile(RAW+'/msha.zip','w',zipfile.ZIP_DEFLATED) as o: o.writestr(f,'\n'.join(rows))
    put('quarry',today.isoformat(),out)
def towers():
    b=raw('fcc-towers.zip',lambda:subprocess.run(['curl','-sSf','https://data.fcc.gov/download/pub/uls/complete/r_tower.zip'],capture_output=True,check=True).stdout);z=zipfile.ZipFile(io.BytesIO(b));T=lambda n:[l.split('|') for l in z.read(n).decode('latin-1').split('\n') if l];co={};out=[];keep={'CO.dat':[],'RA.dat':[],'EN.dat':[]}
    for p in T('CO.dat'):
        try: y=int(p[6])+int(p[7])/60+float(p[8])/3600;x=-(int(p[11])+int(p[12])/60+float(p[13])/3600)
        except (ValueError,IndexError): continue
        if inside(x,y): co[p[4]]=(x,y);keep['CO.dat'].append('|'.join(p))
    own={}
    for p in T('EN.dat'):
        if p[4] in co and p[5]=='O': own[p[4]]=(nice(p[9]),re.sub(r'(\d{3})(\d{3})(\d{4})',r'\1-\2-\3',p[14]));keep['EN.dat'].append('|'.join(p[:10]+['']*4+p[14:15]))
    for p in T('RA.dat'):
        if p[4] not in co: continue
        keep['RA.dat'].append('|'.join(p[:9]+['']*14+p[23:34]))
        if p[8]=='C': # built and standing. Names of the people who filed are never kept
            o=own.get(p[4],('',''));out.append(pin('Radio or cell tower','Registered tower','. '.join(q for q in [f'{round(float(p[31])*3.28084):,} ft tall' if p[31] else '',f"Owner {o[0]}, {o[1]}" if o[0] else '',f'FCC number {p[3]}','Power it down before anyone climbs'] if q),f'{nice(p[23])}, {nice(p[24])}',*co[p[4]],f"FCC list, {month('')}"))
    if not A.keep:
        with zipfile.ZipFile(RAW+'/fcc-towers.zip','w',zipfile.ZIP_DEFLATED) as o: [o.writestr(k,'\n'.join(v)) for k,v in keep.items()]
    put('towers',today.isoformat(),out,'Short towers do not have to register.')
def land():
    by=collections.defaultdict(list)
    for q in layer_('nj-openspace',DEP+'Land/MapServer/65')['features']:
        a=q['attributes'];who=clean(a['MANAGED_BY']);n=clean(a.get('FEE_SIMPLE_NAME') or a.get('NAME') or a.get('FACILITY_NAME') or a.get('PARK_NAME') or '')
        if a['MANAGETYPE'] not in('State','County','Municipal','Regional','Federal','Nonprofit') or not q.get('geometry'): continue
        by[(who,nice(n))].append(poly(q['geometry']['rings']))
    out=[]
    for (who,n),l in by.items():
        g=unary_union(l);r=rings(g,.00006)
        if r: out.append([n,who,round(g.area*111195*111195*math.cos(math.radians(S+.1))/4046.86),r])
    out.sort(key=lambda q:-q[2]);put('land','',None,'The state gives no date for the whole map. Land changes hands.',shapes=out)
def flood():
    f=layer_('fema-flood',FEMA+'28','FLD_ZONE,ZONE_SUBTY,DFIRM_ID',"SFHA_TF='T'");p=layer_('fema-panels',FEMA+'3','FIRM_PAN,EFF_DATE',shape_=False);days=sorted({time.strftime('%Y-%m-%d',time.gmtime(q['attributes']['EFF_DATE']/1000)) for q in p['features'] if q['attributes']['EFF_DATE']});out=[]
    for q in f['features']:
        a=q['attributes'];r=rings(poly(q['geometry']['rings']),.00003)
        if r: out.append([a['FLD_ZONE']+(', floodway' if 'FLOODWAY' in (a['ZONE_SUBTY'] or '').upper() else ''),r])
    put('flood',days[-1],None,f"Newest map sheet in our area took effect in {month(days[-1])}. The oldest one still in use is from {month(days[0])}.",shapes=out,oldest=days[0])
def town():
    f=layer_('nj-towns',OGIS+'NJ_Municipalities_3857/FeatureServer/0','MUN,COUNTY',"COUNTY='HUNTERDON' AND MUN='CLINTON TWP'")
    put('town',f['edited'],None,'',shapes=[['Clinton Township',rings(poly(q['geometry']['rings']),.00002)] for q in f['features']])
def wells():
    g=[];
    for q in layer_('nj-wellhead',DEP+'Hydrography/MapServer/25')['features']:
        if q['attributes']['TIER'] in(1,2): g.append(poly(q['geometry']['rings']).buffer(0))
    u=unary_union(g);put('wells','',None,'Water here can reach a public well within about 5 years, by the state\'s math.',shapes=[['',[r]] for r in rings(u,.00004)])
feet=lambda m:f"{int(m*39.3701//12)} ft {int(m*39.3701%12)} in"
def bridges():
    """Every bridge on the federal list. The list says IF a bridge is posted for weight, never the number on the sign. Numbers come from --local, each with its source.
    13 ft 6 in is the tallest a truck may be in New Jersey, so anything at or under that is called low."""
    f=layer_('nbi','https://services.arcgis.com/xOi1kZaI0eWDREZv/arcgis/rest/services/NTAD_National_Bridge_Inventory/FeatureServer/0');L=dict(LOCAL.get('bridges',{}));rig=LOCAL.get('rig') or {};rest=LOCAL.get('rest') or {};small=LOCAL.get('small') or {};out=[];low=4.12
    # rest: the other big rigs, weight and height not on record. small: the brush truck and what it can weigh. Both come from --local with the engine.
    heavy=lambda t:(f". {rig['name']} is up to {rig['tons']:g} tons loaded" if rig else '')+(f". {rest['over']}" if rest and t<=rest['tons'] else '')+(f". {small['name']} may be too: it can weigh {small['tons']:g} tons" if small and t<small['tons'] else f". {small['name']} is under it, at {small['tons']:g} tons or less" if small else '')
    tall=lambda f,i:'' if not rig.get('tall') or f*12+i>144 else (f". {rig['name']} is {rig['tall'][0]} ft {rig['tall'][1]} in tall"+(f". {rest['tall']}" if rest else ''))
    def add(id,name,town,x,y,code,over,under,src,l,rate=0):
        n=[];stop=False
        if 'at' in l: y,x=l['at']
        if l.get('closed') or code=='K': n.append('CLOSED'+(' '+l['closed'] if l.get('closed') else ''));stop=True
        elif l.get('tons') and not (rig and l['tons']>=rig['tons']): n.append(f"DO NOT CROSS. {l['tons']} TON LIMIT"+heavy(l['tons']));stop=True
        elif l.get('tons') and l['tons']<rest.get('needs',0): n.append(f"{l['tons']} TON LIMIT. {rig['name']} is under it, at up to {rig['tons']:g} tons. {rest['near']}");stop=True
        elif l.get('tons'): n.append(f"{l['tons']} ton limit")
        elif code in 'PRBD': n.append('DO NOT CROSS until the sign is read. POSTED FOR WEIGHT, but no public record gives the number');stop=True
        elif 'new' not in l: n.append('No weight limit on the federal list')
        for v,w in((over,'on the bridge'),(under,'under it')):
            if 0<v<=4.42: n.append(('LOW: ' if v<=low else '')+f'{feet(v)} {w}'+tall(0,v/.0254));stop=stop or v<=low
        if l.get('low'): n.append(f"LOW: {l['low'][0]} ft {l['low'][1]} in under it"+tall(*l['low']));stop=True
        if l.get('say'): n.append(l['say'].rstrip('.'))
        out.append(pin('Weight or height limit' if stop else 'Bridge',l.get('t') or name,'. '.join(n),town,x,y,'. '.join(q for q in [l.get('src'),src] if q)))
    seen=set()
    for q in f['features']:
        a=q['attributes'];id=a['STRUCTURE_NUMBER_008'].strip();x,y=a['LONGDD'],a['LATDD'];l=L.get(id,{})
        if not inside(x,y) and 'at' not in l or a['RECORD_TYPE_005A']!='1': continue
        seen.add(id);d=str(a['DATE_OF_INSPECT_090'] or '').zfill(4);water=lambda s:re.sub(r'\bRoad\.','Road',re.sub(r'\bRd\b','Road',re.sub(r'\bS(o|outh)?\b\.? ?(Br|Branch)\b\.?( Of)? ?Raritan (River|Rvr|Riv|Ri|R)\b\.?','South Branch Raritan River',nice(s),flags=re.I),flags=re.I))
        add(id,f"{water(a['FACILITY_CARRIED_007'])} over {water(a['FEATURES_DESC_006A'])}",'',x,y,a['OPEN_CLOSED_POSTED_041'],a['VERT_CLR_OVER_MT_053'] or 0,(a['VERT_CLR_UND_054B'] or 0) if a['VERT_CLR_UND_REF_054A']=='H' else 0,f"Federal bridge list, inspected {int(d[:2])}/20{d[2:]}",l)
    for id,l in L.items():
        if l.get('new'): add(id,l['t'],'',l['at'][1],l['at'][0],'A',0,0,'',l)
        elif id not in seen and l: say(f'Bridge {id} is on the hand-checked list but not on the federal list')
    put('bridges',f['edited'],out,'Signs can change overnight. The sign on the bridge wins.'+(f" {rig['src']}." if rig else '')+(f" {rest['src']}." if rest else ''))
def door(a,t):
    P=D['places'];j=next((j for j in range(len(P['n'])) if f"{P['n'][j]} {D['streets'][P['s'][j]]}".upper()==a.upper() and D['towns'][P['t'][j]].replace(' Town','' if t=='Clinton' else ' Town')==t),None);return None if j is None else (P['x'][j],P['y'][j])
def sun():
    out=[]
    for a,t,lon,lat,what in LOCAL.get('solar',[]): out.append({'kind':'Solar Panel','t':'On the ground, in the yard' if what=='ground' else what if what!='roof' else 'On the roof','n':'Seen on the state photo of 2025. No officer has confirmed it, and the shutoff is not known','a':f'{a}, {t}','x':X(lon),'y':Y(lat),'d':[],'src':'State aerial photo, 2025'})
    put('sun','',out,'Photos of 2025. Panels put up since then are not here. About 1 roof in 10 may have been missed.')
def built():
    """What free records say about a building itself. Each row is [x, y of the address, facts]. Made by built.py in the private kit and kept in the hand list. d: feet the ground drops and toward where. g: garage in the basement (U), built in (B), attached (A) or apart (D). t: row house (R), 2 to 4 families (M), a house used as a business (H). S, N, E: slate roof, mansard roof, lower floor open outside, with the year somebody looked. h: what the census area heats with. c: a long driveway that averages 10 percent or steeper, as feet up (or down, below 0) from the road to the house and its length."""
    rows=LOCAL.get('built',[]);bad=[r for r in rows if len(r)!=3 or not 0<=r[0]<=D['size'][0] or not 0<=r[1]<=D['size'][1] or set(r[2])-set('dgtSNEhc') or 'd' in r[2] and not 6<=r[2]['d'][0]<=60]
    if bad: raise SystemExit(f'Building facts that cannot be right: {bad[:3]}')
    put('built',LOCAL.get('builtDate',''),None,'Nobody has looked at these buildings for ATLAS. A property with nothing on record says nothing.',sites=rows,still=1)
def fresh():
    put('fresh',LOCAL.get('looked',LOCAL['checked']),[{'kind':k,'t':n,'n':what,'a':f'{a}, {t}','x':X(lon),'y':Y(lat),'d':[],'src':src} for a,t,lat,lon,n,what,k,src in LOCAL.get('new',[])],'Permits say what may be built, not that it is finished.')
def ways():
    """Service roads, tracks and emergency cut-throughs, and for each business, school, church, public or apartment property: every opening to a public road, and whether a drive goes all the way around.
    House driveways are left out, and so is anything we could not tell. What is missing is never shown as missing."""
    from shapely.geometry import LineString
    from shapely.ops import polygonize
    from shapely.strtree import STRtree
    towns=layer_('nj-towns3',OGIS+'NJ_Municipalities_3857/FeatureServer/0','MUN,COUNTY',"COUNTY='HUNTERDON' AND MUN IN ('CLINTON TWP','CLINTON TOWN','LEBANON BORO')")
    area=unary_union([poly(f['geometry']['rings']) for f in towns['features']]);b=area.buffer(.01).bounds;box_=f'{b[1]:.3f},{b[0]:.3f},{b[3]:.3f},{b[2]:.3f}'
    osm=lambda name,q:json.loads(raw(name,lambda:web('https://overpass.kumi.systems/api/interpreter',{'data':f'[out:json][timeout:180];({q});out body geom;'.replace('BOX',box_)})))
    roads=osm('osm-ways.json','way["highway"](BOX);');gates={g['id'] for g in osm('osm-gates.json','node["barrier"~"gate|bollard|chain|block|jersey"](BOX);')['elements'] if g['type']=='node'};when=roads['osm3s']['timestamp_osm_base'][:10]
    lots=layer_('nj-parcels',OGIS+'Parcels_Composite_NJ_WM/FeatureServer/0','PCL_MUN,PROP_CLASS,PROP_LOC',"PCL_MUN IN ('1005','1006','1018')")['features']
    M=lambda lon,lat:((lon-W)*1e5*.845,(lat-S)*1e5*1.11);U=lambda x,y:[round(x/.845),round(y/1.11)];home={'2','3A','3B'};biz={'4A','4B','4C','15A','15B','15C','15D','15E','15F','5A','5B'}
    lots=[((f['attributes']['PROP_CLASS'] or '').strip(),f['attributes']['PROP_LOC'] or '',unary_union([Polygon([M(*p) for p in r]).buffer(0) for r in f['geometry']['rings'] if len(r)>3])) for f in lots if f.get('geometry')];LT=STRtree([q[2] for q in lots]);near=area.buffer(.004)
    PUB={k+e for k in('motorway','trunk','primary','secondary','tertiary') for e in('','_link')}|{'unclassified','residential','living_street'}
    def called(t):
        old=bool(re.match(r'Old ',t.get('name','')))
        for q in([t.get('ref','')] if old else [t.get('name',''),t.get('ref','')]):
            m=re.search(r'\b(?:US Highway|US|NJ|Route|State Route|Highway) ?(\d+)\b',q)
            if m and not q.startswith('CR'): return f'Route {m[1]}'
        m=re.search(r'\bI ?-?(\d+)',t.get('name') or t.get('ref') or '');return f'I-{m[1]}' if m else t.get('name') or t.get('ref') or ''
    spot={};pub=collections.defaultdict(list)
    for e in roads['elements']:
        t=e['tags'];g=e['geometry']
        if t['highway'] not in PUB: continue
        for i,n in enumerate(e['nodes']):
            spot[n]=M(g[i]['lon'],g[i]['lat']);a,c=g[max(0,i-1)],g[min(len(g)-1,i+1)];r=called(t);side=''
            if t.get('oneway')=='yes' and t['highway'] in('trunk','primary','motorway'): side=('eastbound' if c['lon']>a['lon'] else 'westbound') if r in('Route 22','Route 173','I-78') else ('northbound' if c['lat']>a['lat'] else 'southbound')
            pub[n].append((r,side))
    L=[]
    for e in roads['elements']:
        t=e['tags'];g=[(p['lon'],p['lat']) for p in e['geometry']]
        if t['highway'] not in('service','track') or t.get('service')=='drive-through' or len(g)<2 or not LineString(g).intersects(near): continue
        l=LineString([M(*p) for p in g]);hit=[lots[i] for i in LT.query(l)];part=lambda ks:sum(l.intersection(q[2]).length for q in hit if q[0] in ks)/(l.length or 1)
        k='E' if t.get('service')=='emergency_access' or t.get('emergency')=='yes' else 'T' if t['highway']=='track' else 'A' if t.get('service')=='parking_aisle' else 'S'
        if k in 'SA' and not(part(biz)>.3 or part(home)<.3 and t.get('service')!='driveway'): continue
        L.append({'k':k,'n':t.get('name',''),'l':l,'g':g,'nodes':e['nodes'],'gate':any(n in gates for n in e['nodes'])})
    WT=STRtree([w['l'] for w in L]);by=collections.defaultdict(set);[by[n].add(i) for i,w in enumerate(L) for n in w['nodes']]
    B=[]
    for c in json.load(open(A.map))['buildings']:
        x=y=0;p=[]
        for i in range(0,len(c),2): x+=c[i];y+=c[i+1];p.append((x*.845,y*1.11))
        B.append(Polygon(p).buffer(0))
    BT=STRtree(B);sites=[]
    for cls,loc,g in lots:
        if cls not in biz: continue
        bl=[B[i] for i in BT.query(g) if B[i].area>90 and B[i].intersection(g).area>.5*B[i].area]
        if not bl: continue
        ks={int(i) for i in WT.query(g.buffer(8)) if L[i]['l'].intersection(g.buffer(8)).length>6};seen={i for i in ks if L[i]['l'].intersection(g.buffer(-3)).length>15};edge=set(seen)
        while edge: edge={q for i in edge for n in L[i]['nodes'] for q in by[n] if q in ks}-seen;seen|=edge
        ins=[]
        for n in {n for i in seen for n in L[i]['nodes'] if n in spot}:
            x,y=spot[n];r=next((q for q in pub[n] if q[0]),None)
            if r and Point(x,y).distance(g)<45 and not any(q[2:]==list(r) and math.hypot(q[0]-x,q[1]-y)<14 for q in ins): ins.append([x,y,*r])
        if not ins: continue
        loops=unary_union(list(polygonize(unary_union([L[int(i)]['l'] for i in WT.query(g.buffer(40))]))));big=[q for q in bl if q.area>230];ring=bool(big) and loc not in LOCAL.get('noloop',[]) and all(loops.intersection(q).area>.97*q.area for q in big)
        rs=[]
        for q in getattr(g.simplify(1.5),'geoms',[g.simplify(1.5)]):
            p=[U(*c) for c in q.exterior.coords];rs.append([v for i,c in enumerate(p) for v in (c if not i else [c[0]-p[i-1][0],c[1]-p[i-1][1]])])
        sites.append([int(ring),int(any(L[i]['gate'] for i in seen)),[[*U(q[0],q[1]),q[2],q[3]] for q in sorted(ins,key=lambda q:q[2:])],rs])
    cuts=[];turn=[(m['x'],m['y']) for m in D.get('items',[]) if D['kinds'][m['k']]=='Highway Turnaround Point']
    for w in L:
        if w['k']!='E': continue
        c=w['l'].interpolate(.5,normalized=True);x,y=U(c.x,c.y);told=min(LOCAL.get('cuts',[]),key=lambda q:math.hypot((X(q[1])-x)*.845,(Y(q[0])-y)*1.11),default=None)
        if told and math.hypot((X(told[1])-x)*.845,(Y(told[0])-y)*1.11)>120: told=None
        if any(math.hypot((q[0]-x)*.845,(q[1]-y)*1.11)<60 for q in turn): say(f"Emergency crossing already on the company map: {told[2] if told else w['n']}");continue
        cuts.append({'kind':'Emergency access road','t':told[2] if told else w['n'],'n':told[3] if told else f"About {round(w['l'].length*3.281,-1):.0f} ft"+('. Gate' if w['gate'] else ''),'a':'','x':x,'y':y,'d':[],'src':f'OpenStreetMap, {month(when)}'+(', and the 2025 state photo' if told else '')})
    put('ways',when,cuts,'Volunteers draw this map. House driveways are left out. No officer has checked it, and a gate may be locked.',shapes=[[w['k'],w['n'],int(w['gate']),[step(w['g'])]] for w in L],sites=sites)
    say(f"Access roads: {len(L)} pieces, {sum(w['k']=='E' for w in L)} emergency. Ways in for {len(sites)} properties, {sum(q[0] for q in sites)} with a drive all the way around")
def hand(id,kind,word):
    out=[]
    for a,t,n,what in LOCAL.get(id,[]):
        j=next((j for j in range(len(D['places']['n'])) if f"{D['places']['n'][j]} {D['streets'][D['places']['s'][j]]}".upper()==a.upper() and D['towns'][D['places']['t'][j]].replace(' Town','' if t=='Clinton' else ' Town')==t),None);P=D['places']
        if j is None:
            m=next((m for m in D['names'] if m[1].split()[0]==n.split()[0] and m[0]<0),None)
            if not m: say(f'Not found on the address list: {n}, {a}, {t}');continue
            x,y=m[5],m[6]
        else: x,y=P['x'][j],P['y'][j]
        out.append({'kind':kind,'t':n,'n':what,'a':f'{a}, {t}','x':x,'y':y,'d':[],'src':f"{word}, {month(LOCAL['checked'])}"})
    put(id,LOCAL['checked'],out,'Clinton, Clinton Township and Lebanon Borough only. What is inside is a best guess from the type of business.' if id=='business' else 'Clinton, Clinton Township and Lebanon Borough only. Schools and child care have their own lists.')
def business(): hand('business','Business hazard','Likely, by type of business. Public business list')
def public(): hand('public','Public place','Public business list')
def calls():
    """Numbers are read off each company's or agency's own page. date is the day somebody last looked."""
    d='2026-12-29';put('calls',d,None,'Dispatch first. These are for when you need the company itself.',list=[
      ['Gas','Elizabethtown Gas, gas leak','1-800-492-4009','elizabethtowngas.com'],['Gas','PSE&G, gas leak','1-800-436-7734','nj.gov/bpu'],
      ['Electric','JCP&L, outage or wires down','1-888-544-4877','clintontwpnj.gov'],
      ['Pipelines','Transco (Williams), natural gas','1-800-440-8475','williams.com'],['Pipelines','Texas Eastern (Enbridge), natural gas','1-800-231-7794','enbridge.com'],['Pipelines','Algonquin (Enbridge), natural gas','1-800-726-8383','enbridge.com'],['Pipelines','Columbia (TC Energy), natural gas','1-800-835-7191','tcenergy.com'],['Pipelines','Buckeye, gasoline, diesel and jet fuel','1-800-331-4115','buckeye.com'],
      ['Railroads','NJ TRANSIT Police','1-800-242-0236','njtransit.com'],['Railroads','Norfolk Southern','1-800-453-2530','norfolksouthern.com'],
      ['State & Federal','NJ DEP hotline: spills, wildfire, state parks, 24 hours','1-877-927-6337','nj.gov/dep'],['State & Federal','National Response Center: oil and chemical spills','1-800-424-8802','phmsa.dot.gov']],
      markers='A pipeline marker post carries the owner\'s name and number. Use that number first.')
ALL=['chem','power','dams','care','senior','kids','schools','mines','quarry','towers','land','flood','wells','bridges','business','public','sun','fresh','built','town','ways','calls']
before={l['id']:l for l in (json.load(open(A.before))['layers'] if A.before else [])};size=lambda l:len(l['id']=='built' and l['sites'] or l['id']=='ways' and l['shapes'] or l.get('items') or l.get('shapes') or l.get('roads') or l.get('list') or [])
for id in ALL:
    old=before.get(id)
    if A.only and id not in A.only.split(','):
        if old: layers[id]=old
        continue
    try:
        globals()[id]();new=layers[id]
        # An empty or half-empty answer is almost always a broken website, not a change in the world. The old layer stays and somebody looks.
        if not size(new): raise RuntimeError('came back empty')
        if old and size(new)<size(old)*.7: raise RuntimeError(f'came back with {size(new)} where there were {size(old)}')
        if old and old.get('date') and new.get('date') and new['date']<old['date']: raise RuntimeError(f"is older ({new['date']}) than what is on the tablets ({old['date']})")
    except Exception as e:
        layers.pop(id,None);say(f'REFUSED {ABOUT[id][0]}: {e}. '+('The copy on the tablets stays.' if old else 'Left out.'))
        if old: layers[id]=old
        continue
    if old and 'items' in new and 'items' in old:
        a,b=({(i['kind'],i['t'],i['a']) for i in l['items']} for l in(old,new));gone,more=sorted(a-b),sorted(b-a)
        say(f"{ABOUT[id][0]}: {size(new)} now, {size(old)} before. Added: {'; '.join(t for _,t,_ in more[:12]) or 'none'}. Removed: {'; '.join(t for _,t,_ in gone[:12]) or 'none'}.")
    else: say(f"{ABOUT[id][0]}: {size(new)}"+(f', {size(old)} before' if old else '')+(f". Data from {new['date']}" if new['date'] else '. The agency gives no date')+'.')
[say('Address corrected from the state address list. '+f) for f in dict.fromkeys(FIXED)]
order=[layers[i] for i in ALL if i in layers];b=json.dumps({'v':1,'made':today.isoformat(),'from':[W,S],'layers':order},separators=(',',':'));open(A.out+'/open.json','w').write(b);say(f'open.json: {len(order)} layers, {len(b)/1048576:.2f} MB')
open(A.out+'/changes.md','w').write(f'# Public data, {today.isoformat()}\n\n'+'\n'.join('- '+s for s in said)+'\n')
