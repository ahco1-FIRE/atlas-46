"""Highway mile markers for Recon. Reads the state's own mileposts (NJDOT Roadway Network, public) and writes a small list: a point every tenth of a mile, on each side of the road.
  python3 tools/miles.py --box WEST SOUTH EAST NORTH --out miles.json          then: tools/preplans.py --mileposts miles.json
Checked 29 December 2026: all 16 mile markers that fire companies pinned on Interstate 78 sit within 0.04 mile of these.
RAMPS is written by hand. Every line is on both the state road map and OpenStreetMap, within 0.1 mile of each other, and an outside route finder drove onto the right side from each one."""
import argparse,json,math,urllib.parse,urllib.request
A=argparse.ArgumentParser();A.add_argument('--box',type=float,nargs=4,required=True);A.add_argument('--out',required=True);A.add_argument('--saved',default='',help='a copy of the state answer, to build again with no internet');A=A.parse_args()
API='https://services.arcgis.com/HggmsDF7UJsNN1FK/arcgis/rest/services/NJDOT_Roadway_Network/FeatureServer/0/query'
# mile, exit, where it starts. "on" is a way in, "off" a way out.
RAMPS={'78':{
 '+':{'on':[[5.8,'4','South Main Street'],[7.7,'7','Route 173'],[12.0,'11','Frontage Road at Baptist Church Road'],[13.7,'12','Frontage Road near Mechlin Corner Road'],[15.1,'13','Frontage Road, Route 173'],[16.3,'15','Pittstown Road, Route 513'],[18.0,'17','Route 31 southbound'],[18.1,'17','Route 31 northbound'],[18.7,'18','Beaver Avenue'],[21.1,'20','Cokesbury Road'],[25.4,'24','Oldwick Road, Route 523'],[27.4,'26','Rattlesnake Bridge Road']],
      'off':[[6.1,'6'],[7.5,'7'],[11.5,'11'],[13.2,'12'],[16.0,'15'],[17.2,'16'],[17.5,'17'],[18.2,'18'],[24.8,'24'],[26.9,'26']]},
 '-':{'on':[[26.8,'26','Rattlesnake Bridge Road'],[24.8,'24','Oldwick Road, Route 523'],[18.4,'18','Route 22 westbound'],[17.5,'17','Route 31 northbound'],[17.2,'','Old Highway 22, Route 173 westbound'],[15.4,'','West Main Street at Village Road'],[13.1,'12','Route 173'],[11.4,'11','Route 173'],[7.2,'7','Route 173'],[6.0,'6','Asbury Bloomsbury Road']],
      'off':[[27.3,'26'],[25.3,'24'],[21.1,'20B'],[20.8,'20A'],[18.9,'18'],[18.0,'17'],[16.3,'15'],[15.1,'13'],[13.7,'12'],[12.0,'11'],[7.5,'7'],[5.8,'4']]}}}
NAMES={'1':'I-','2':'Route ','3':'Route '};NS={'31','202','29','179','206','165'}
W,S,E,N=A.box;C=math.cos(math.radians((S+N)/2));far=lambda a,b:math.hypot((a[0]-b[0])*C,a[1]-b[1])*111195
if A.saved: rows=json.load(open(A.saved))
else:
    q={'where':"ROUTE_SUBTYPE IN (1,2,3) AND ACTIVE='Y'",'geometry':json.dumps({'xmin':W,'ymin':S,'xmax':E,'ymax':N,'spatialReference':{'wkid':4326}}),'geometryType':'esriGeometryEnvelope','inSR':4326,'outSR':4326,'returnM':'true','outFields':'SRI,MP_START,MP_END,ROUTE_SUBTYPE,PARENT_SRI','f':'json'}
    with urllib.request.urlopen(API+'?'+urllib.parse.urlencode(q),timeout=120) as f: r=json.load(f)
    if r.get('exceededTransferLimit') or not r.get('features'): raise SystemExit('The state answer was not complete. Try again.')
    rows=r['features']
# the main side of each road carries the numbers on the signs. The other side is measured from the far end, so it takes its number from the point across the road.
main,other={},{}
for r in rows:
    a=r['attributes'];s=a['SRI'];num=s[:8].lstrip('0');lines=[[(p[0],p[1],p[2]) for p in l] for l in r['geometry']['paths']]
    if s[8:]=='__': main.setdefault(num,[str(a['ROUTE_SUBTYPE']),[]])[1].extend(lines)
    elif s[8:] in('_W','_S','Z_'): other.setdefault(num,[]).extend(lines)
def near(p,lines,most):
    best=(most,None)
    for l in lines:
        for u,v in zip(l,l[1:]):
            dx,dy=(v[0]-u[0])*C,v[1]-u[1];n=dx*dx+dy*dy;t=max(0,min(1,((p[0]-u[0])*C*dx+(p[1]-u[1])*dy)/n)) if n else 0;z=(u[0]+t*(v[0]-u[0]),u[1]+t*(v[1]-u[1]));d=far(p,z)
            if d<best[0]: best=(d,z)
    return best[1]
out=[]
for num,(kind,lines) in sorted(main.items(),key=lambda q:int(q[0])):
    runs=[]
    for l in sorted(lines,key=lambda l:l[0][2]):
        run=None;i=0;first=math.ceil(l[0][2]*10-1e-6);last=math.floor(l[-1][2]*10+1e-6)
        for k in range(first,last+1):
            m=k/10
            while i<len(l)-2 and l[i+1][2]<m: i+=1
            u,v=l[i],l[i+1];t=(m-u[2])/((v[2]-u[2]) or 1);p=(u[0]+t*(v[0]-u[0]),u[1]+t*(v[1]-u[1]))
            if not(W<=p[0]<=E and S<=p[1]<=N): run=None;continue
            o=near(p,other.get(num,[]),130);xy=lambda z:[round((z[0]-W)*1e5),round((z[1]-S)*1e5)]
            if run is None: run={'m':k,'p':[],'q':[]};runs.append(run)
            run['p'].append(xy(p));run['q'].append(xy(o) if o else 0)
    runs=[r for r in runs if len(r['p'])>1]
    for r in runs:
        if not any(r['q']): del r['q']
    if runs: out.append({'n':NAMES[kind]+num,'k':num,'d':['North','South'] if num in NS else ['East','West'],'r':runs,**({'x':RAMPS[num]} if num in RAMPS else {})})
json.dump({'from':[W,S],'roads':out},open(A.out,'w'),separators=(',',':'))
for r in out: print(r['n'],', '.join(f"{q['m']/10} to {(q['m']+len(q['p'])-1)/10}" for q in r['r']),'both sides' if any('q' in q for q in r['r']) else 'one line')
