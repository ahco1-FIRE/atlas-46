"""Public data test: a made-up town, made-up answers from the agencies. Checks that new data replaces old, and that a bad answer never does.
Run: python3 tests/opendata.py"""
import json,os,subprocess,sys,tempfile
root=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..');fails=0
def check(n,ok,saw):
    global fails;fails+=not ok;print('PASS' if ok else 'FAIL',n,'| saw:',saw)
W,S=-74.90,40.60
INDEX={'from':[W,S],'size':[8000,8000],'streets':['Main Street','Mill Road'],'towns':['Sampleton Township'],'places':{'n':['10','40','79'],'s':[0,0,1],'t':[0,0,0],'x':[1000,1040,3000],'y':[1000,1300,3000]}}
pt=lambda x,y,**a:{'attributes':a,'geometry':{'x':W+x/1e5,'y':S+y/1e5}}
def svc(d,n,l,edited='2026-11-01'): json.dump({'url':'https://example.org','edited':edited,'read':'2026-12-29','features':l},open(f'{d}/{n}.json','w'))
kid=lambda n,a,c,x,y:pt(x,y,center_name=n,address=a,city='SAMPLETON',center_phone='(908) 555-0100',licensed_capacity=c,age_range='2 1/2 - 6 years',sessions='',download_date=1796688000000)
sch=lambda n,a,x,y,t='PUBLIC':pt(x,y,SCHOOLTYPE=t,SCHOOLNAME=n,ADDRESS1=a,CITY='SAMPLETON',PHONE='(908)555-0101')
sen=lambda n,a,x,y:pt(x,y,Complex_Na=n,Complex_St=a,Complex__2='Main Street',Complex_To='Sampleton',Age_Restri='55+',Phone_Num_='908-555-0102')
LOC={'rig':{'name':'Engine 9','tons':20,'src':'test'},'checked':'2026-12-29','bridges':{'B2':{'tons':6,'src':'Town code'},'B5':{'tons':30,'src':'Sign'},'B7':{'at':[S+.03,W+.03],'tons':5}},'business':[['40 Main Street','Sampleton Township','Sample Pools','Pool chemicals']],'public':[['10 Main Street','Sampleton Township','Sample Church','House of worship'],['99 Nowhere Lane','Sampleton Township','Lost Hall','x']]}
sq=lambda x,y,w:[[W+a/1e5,S+b/1e5] for a,b in((x,y),(x,y+w),(x+w,y+w),(x+w,y),(x,y))]
HEAD='National Inventory of Dams, 2026-12-01\n';COL=['Dam Name','Owner Names','State','City','Longitude','Latitude','Hazard Potential Classification','NID Height (Ft)','River or Stream Name','Condition Assessment','EAP Prepared','EAP Last Revision Date']
def fill(d,few=False,stale=False):
    os.makedirs(d,exist_ok=True)
    svc(d,'nj-childcare',[kid('SAMPLE KIDS','79 WRONG ROAD',40,3005,3005),kid('SAMPLE KIDS AFTER SCHOOL','79 WRONG ROAD',90,3005,3005),*([] if few else [kid(f'CENTER {k}',f'{k} OAK LANE',10,500+k*300,5000) for k in range(1,7)])])
    svc(d,'nj-schools',[sch('SAMPLE HIGH','40 MAIN STREET',1040,1300),sch('TINY NURSERY','41 MAIN STREET',1050,1310,'NURSERY SCHOOL')],'2023-05-10' if not stale else '2019-05-10')
    svc(d,'hc-senior',[sen('Sample Homes','30',1200,1200)])
    svc(d,'fema-flood',[{'attributes':{'FLD_ZONE':'AE','ZONE_SUBTY':'FLOODWAY'},'geometry':{'rings':[sq(2900,2900,400),sq(3200,3200,50)]}}]);svc(d,'fema-panels',[{'attributes':{'FIRM_PAN':'1','EFF_DATE':1794528000000}}])
    br=lambda id,name,over,code,x,y,v=0:{'attributes':{'STRUCTURE_NUMBER_008':id,'RECORD_TYPE_005A':'1','FACILITY_CARRIED_007':name,'FEATURES_DESC_006A':over,'LATDD':S+y/1e5,'LONGDD':W+x/1e5,'OPEN_CLOSED_POSTED_041':code,'VERT_CLR_OVER_MT_053':99.99,'VERT_CLR_UND_054B':v,'VERT_CLR_UND_REF_054A':'H' if v else 'N','DATE_OF_INSPECT_090':'423'}}
    svc(d,'nbi',[br('B1','OLD ROAD','CREEK','P',900,900),br('B2','MILL ROAD','CREEK','P',950,900),br('B3','NEW ROAD','CREEK','A',990,900),br('B4','RAMP','LOW STREET','A',995,900,3.5),br('B5','BIG ROAD','CREEK','P',999,900),br('B6','GONE ROAD','CREEK','K',999,950),br('B7','WRONG SPOT','CREEK','P',7000,7000)],'2025-08-11')
    row=lambda n,o,h,x:','.join([n,o,'New Jersey','Sampleton',str(W+x/1e5),str(S+.02),h,'20','Sample Creek','Poor','Yes','01/01/2025'])
    open(d+'/nid.csv','w').write(HEAD+','.join(COL)+'\n'+row('Sample Lake Dam','Pat Example','High',2000)+'\n'+row('Town Dam','Sampleton Township','Low',2500)+'\n')
def run(out,keep,*more):
    r=subprocess.run([sys.executable,root+'/tools/opendata.py','--index',T+'/index.json','--out',T+'/'+out,'--keep',keep,'--local',T+'/local.json',*more],capture_output=True,text=True);assert r.returncode==0,r.stderr
    o=json.load(open(f'{T}/{out}/open.json'));return r.stdout,{l['id']:l for l in o['layers']},open(f'{T}/{out}/open.json').read()
if __name__=='__main__':
    T=tempfile.mkdtemp();INDEX['names']=[];json.dump(INDEX,open(T+'/index.json','w'));json.dump(LOC,open(T+'/local.json','w'));fill(T+'/r1');said,L,raw=run('a',T+'/r1')
    k=L['kids']['items'];one=[i for i in k if i['t']=='Sample Kids'][0]
    check('two programs in one building are one entry with the larger number, not the sum',len(k)==7 and 'up to 90 children' in one['n'] and '130' not in one['n'],one)
    check('a street name that does not exist takes the name of the door the pin is on',one['a'].startswith('79 Mill Road') and 'corrected' in said,one['a'])
    check('a preschool is not listed a second time as a school',[i['t'] for i in L['schools']['items']]==['Sample High'],[i['t'] for i in L['schools']['items']])
    check('a dam shows its hazard, condition and plan date, and never a private owner','HIGH HAZARD' in L['dams']['items'][0]['n'] and 'poor' in L['dams']['items'][0]['n'] and '01/01/2025' in L['dams']['items'][0]['n'] and 'Pat Example' not in raw and 'Owner: Sampleton Township' in L['dams']['items'][1]['n'],L['dams']['items'][0]['n'])
    B={i['t'].split(' over')[0]:i for i in L['bridges']['items']};K=lambda n:(B[n]['kind']!='Bridge',B[n]['n'])
    check('a bridge posted with no number says stop until the sign is read',K('Old Road')[0] and 'until the sign is read' in K('Old Road')[1],K('Old Road'))
    check('a limit under the weight of the engine says do not cross, with the source',K('Mill Road')[0] and 'DO NOT CROSS. 6 TON LIMIT. Engine 9 is up to 20 tons' in K('Mill Road')[1] and 'Town code' in B['Mill Road']['src'],K('Mill Road'))
    check('an open bridge, and one posted above the weight of the engine, are not flagged',not K('New Road')[0] and not K('Big Road')[0] and '30 ton limit' in K('Big Road')[1],[K('New Road'),K('Big Road')])
    check('a low bridge and a closed one are flagged',K('Ramp')[0] and 'LOW: 11 ft 5 in under it' in K('Ramp')[1] and K('Gone Road')==(True,'CLOSED'),[K('Ramp'),K('Gone Road')])
    check('a wrong spot on the federal list is moved to the checked one',(B['Wrong Spot']['x'],B['Wrong Spot']['y'])==(3000,3000),B['Wrong Spot'])
    check('hand-picked places land on their address, and one with no address is reported',L['public']['items'][0]['x']==1000 and len(L['public']['items'])==1 and 'Not found on the address list: Lost Hall' in said,L['business']['items'])
    LOC2=json.loads(json.dumps(LOC));LOC2['rig']['tall']=[9,6];LOC2['rest']={'tons':15,'needs':40,'over':'Too heavy too: Tower 9','near':'Keep Tower 9 off','tall':'Keep Tower 9 out','src':'No plate'};LOC2['small']={'name':'Brush 9','tons':8};LOC2['bridges']['B1']={'tons':12};LOC2['bridges']['LOW']={'new':1,'t':'Railroad over High Street','at':[S+.03,W+.03],'low':[12,6]}
    json.dump(LOC2,open(T+'/local.json','w'));_,Q,_2=run('rigs',T+'/r1','--only','bridges');q={i['t'].split(' over')[0]:i for i in Q['bridges']['items']}
    check('every rig is spoken for at a light bridge, and the brush truck by its own weight','Too heavy too: Tower 9. Brush 9 may be too: it can weigh 8 tons' in q['Mill Road']['n'] and 'Brush 9 is under it' in q['Old Road']['n'],[q['Mill Road']['n'],q['Old Road']['n']])
    check('a limit the engine is under still keeps the heavy rigs off','30 TON LIMIT. Engine 9 is under it' in q['Big Road']['n'] and 'Keep Tower 9 off' in q['Big Road']['n'] and q['Big Road']['kind']!='Bridge',q['Big Road']['n'])
    check('a very low crossing gives the height of the engine; a merely low one gives the sign','Engine 9 is 9 ft 6 in tall. Keep Tower 9 out' in q['Ramp']['n'] and 'tall' not in q['Railroad']['n'] and 'LOW: 12 ft 6 in' in q['Railroad']['n'],[q['Ramp']['n'],q['Railroad']['n']]);json.dump(LOC,open(T+'/local.json','w'))
    check('every layer says who, how old and why',all(l['by'] and l['why'] and l['copied'] and l['again'] for l in L.values()),len(L))
    check('a source that does not answer is left out and reported',said.count('REFUSED')>3 and 'chem' not in L,said.count('REFUSED'))
    old=T+'/a/open.json';fill(T+'/r2',few=True,stale=True);said,M,_=run('b',T+'/r2','--before',old)
    check('a half-empty answer is refused, and the tablets keep what they have',M['kids']==L['kids'] and 'REFUSED Child Care Centers: came back with 1 where there were 7' in said,[s for s in said.split('\n') if 'Child' in s])
    check('older data never replaces newer data',M['schools']==L['schools'] and 'is older' in said,[s for s in said.split('\n') if 'Schools' in s])
    fill(T+'/r3');svc(T+'/r3','hc-senior',[sen('New Homes','31',1300,1200)],'2026-12-01');said,N,raw=run('c',T+'/r3','--before',old,'--only','senior')
    check('an update puts the new list in and takes the old one out',[i['t'] for i in N['senior']['items']]==['New Homes'] and 'Sample Homes' not in raw and 'Added: New Homes. Removed: Sample Homes' in said,[s for s in said.split('\n') if 'Senior' in s])
    check('the other layers stay as they were',N['kids']==L['kids'] and N['dams']==L['dams'],len(N))
    check('what changed is written down',os.path.exists(T+'/c/changes.md') and 'New Homes' in open(T+'/c/changes.md').read(),'changes.md')
    # access roads and ways in, from made-up streets
    d=T+'/r4';os.makedirs(d,exist_ok=True);ll=lambda x,y:{'lat':S+y/1e5,'lon':W+x/1e5};way=lambda i,n,pts,**t:{'type':'way','id':i,'nodes':n,'geometry':[ll(*q) for q in pts],'tags':t}
    W4=[way(1,[1,2,3],[(500,900),(1000,900),(1500,900)],highway='trunk',ref='US 22',oneway='yes'),way(2,[2,4,5,6,7,4],[(1000,900),(1000,950),(900,950),(900,1150),(1100,1150),(1000,950)],highway='service'),way(3,[8,9],[(3000,3000),(3000,3050)],highway='service',service='driveway',access='private'),way(4,[5,10],[(900,950),(500,1300)],highway='service',service='emergency_access'),way(5,[11,12],[(4000,4000),(4300,4000)],highway='service',service='emergency_access')]
    json.dump({'osm3s':{'timestamp_osm_base':'2026-12-20T00:00:00Z'},'elements':W4},open(d+'/osm-ways.json','w'));json.dump({'elements':[{'type':'node','id':10,'tags':{'barrier':'gate'}}]},open(d+'/osm-gates.json','w'))
    box4=lambda a,b,c,e:[[W+x/1e5,S+y/1e5] for x,y in((a,b),(a,e),(c,e),(c,b),(a,b))];svc(d,'nj-towns3',[{'attributes':{'MUN':'CLINTON TWP'},'geometry':{'rings':[box4(0,0,6000,6000)]}}])
    svc(d,'nj-parcels',[{'attributes':{'PCL_MUN':'1006','PROP_CLASS':c,'PROP_LOC':n},'geometry':{'rings':[box4(*q)]}} for c,n,q in(('4A','10 ROUTE 22',(850,920,1200,1200)),('2','79 MILL ROAD',(2900,2900,3100,3100)))])
    json.dump({'buildings':[[960,1040,20,0,0,40,-20,0],[2990,3060,20,0,0,20,-20,0]]},open(T+'/map.json','w'));LOC['cuts']=[[S+.01125,W+.007,'Back lane','Behind the shop']];LOC['solar']=[['79 Mill Road','Sampleton Township',W+.03,S+.03,'roof']];LOC['fresh']=[];json.dump(LOC,open(T+'/local.json','w'))
    INDEX.update(kinds=['Highway Turnaround Point'],items=[{'k':0,'x':4150,'y':4000}]);json.dump(INDEX,open(T+'/index.json','w'));said,Y,_=run('d',d,'--only','ways,sun','--map',T+'/map.json');y=Y['ways'];q=y['sites']
    check('ways in: the opening, its road and the side of the highway, for a business only',len(q)==1 and [z[2:] for z in q[0][2]]==[['Route 22','eastbound']],q)
    check('ways in: a house driveway is never in the file',len(y['shapes'])==3,[z[0] for z in y['shapes']])
    check('an emergency lane is a pin with its hand-checked name, and one the company map has is not repeated',[i['t'] for i in y['items']]==['Back lane'] and 'already on the company map' in said,y['items'])
    check('solar from a photo says it is not confirmed',Y['sun']['items'][0]['t']=='On the roof' and 'No officer has confirmed it' in Y['sun']['items'][0]['n'],Y['sun']['items'][0])
    LOC['built']=[[100,200,{'d':[8,90],'g':'U'}]];LOC['builtDate']='2027-01-01';json.dump(LOC,open(T+'/local.json','w'));_,Y,_2=run('built',T+'/b5','--only','built');check('building facts go in with their date',Y['built']['sites']==LOC['built'] and Y['built']['date']=='2027-01-01',Y['built'])
    print('RESULT:','ALL PASSED' if not fails else f'{fails} FAILED');sys.exit(bool(fails))
