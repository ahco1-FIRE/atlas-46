"""Adds power lines to lines.json and leaves the gas lines, tracks and crossings in it exactly as they were.
Run: python3 tools/power.py --osm osm_power.json --index index.json --lines lines.json --out new/lines.json
--osm is an Overpass answer: way[power] for the map's box, with "out geom". Free data, OpenStreetMap (ODbL).
Only 34,500 volts and up is kept. Smaller street wires are on no free map, and a few stray pieces would make every other street look clear.
An answer with no lines, or with under 70 percent of the miles we hold, stops the run, so a bad download never empties the map."""
import argparse,json,math
from shapely.geometry import LineString,box
from shapely.ops import linemerge
A=argparse.ArgumentParser();[A.add_argument('--'+k,required=True) for k in ['osm','index','lines','out']];A=A.parse_args()
D=json.load(open(A.index));W,S=D['from'];SX,SY=D['size'];K=math.cos(math.radians(S+SY/2e5));O=json.load(open(A.osm));old=json.load(open(A.lines))
WHO={'Jersey Central Power and Light':'JCP&L','Jersey Central Power & Light':'JCP&L','FirstEnergy':'JCP&L','Public Service Enterprise Group':'PSE&G','Public Service Electric and Gas':'PSE&G'}
def parts(l): c=l.intersection(box(-300,-300,SX+300,SY+300));return [q for q in getattr(c,'geoms',[c]) if q.geom_type=='LineString' and not q.is_empty]
def steps(l):
    q=[(round(x),round(y)) for x,y in l.simplify(1).coords];s=[*q[0]]
    for a,b in zip(q,q[1:]): s+=[b[0]-a[0],b[1]-a[1]]
    return s
def miles(list): return sum(math.hypot(p[i]*K,p[i+1])*1.11195/1609.3 for *_,p in list for i in range(2,len(p),2))
by={};left={}
for w in O['elements']:
    t=w['tags']
    if w['type']!='way' or t.get('power') not in('line','minor_line','cable'): continue
    v=max([int(q) for q in str(t.get('voltage','')).split(';') if q.isdigit()] or [0]);l=parts(LineString([((g['lon']-W)*1e5,(g['lat']-S)*1e5) for g in w['geometry']]))
    if v<34500 or 'fixme' in t: left[v]=left.get(v,0)+len(l);continue
    by.setdefault((WHO.get(t.get('operator'),''),v,1 if t['power']=='cable' or t.get('location')=='underground' else 0),[]).extend(l)
new=[]
for (who,v,under),l in sorted(by.items()):
    m=linemerge(l) if len(l)>1 else l[0] if l else None;new+=[[who,v,under,steps(q)] for q in getattr(m,'geoms',[m]) if q is not None]
assert new,'No power lines in that answer. Nothing was written.'
assert miles(new)>=.7*miles(old.get('power',[])),'Too few miles against what we hold. Nothing was written.'
json.dump({**old,'power':new,'powerDate':O['osm3s']['timestamp_osm_base'][:10]},open(A.out,'w'),separators=(',',':'))
for k in sorted({tuple(w[:3]) for w in new}): print(k,round(miles([w for w in new if tuple(w[:3])==k]),1),'mi')
print('lines',len(new),'left out by volts',left)
