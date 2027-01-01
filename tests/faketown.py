"""A made-up town for testing Preplans. Nothing here is real: no real address, building, code or person."""
import json,os,sys
W,S=-74.90,40.60;MUN='999001'
def marker(i,kind,title,addr,lat,lng,notes='',files=()):
    links=''.join(f'<a href="#file">{f}</a>' for f in files);title='' if title==kind else title
    return {'id':str(i),'icon':'x.png','lat':lat,'lng':lng,'html':f'<b>{kind}</b><div>{title}</div><div>{notes}</div>{links}<div>Marker location</div><div>{addr}, Sampleton Township, New Jersey, United States</div><div>Last Updated By:</div><div>Pat Example[99 Fire]</div><span>999</span><span>Marker</span>'}
def hydrant(i,name,flow,addr,lat,lng,status='In Service'):
    return {'id':str(i),'icon':'H1.png','lat':lat,'lng':lng,'html':f'<b>{name}</b><i>{status}</i><p>Flow rate:</p><p>{flow}</p><p>Water Source Type:</p><p>Hydrant</p><p>Outlets:</p><p>3</p><p>Outlet Size:</p><p>5&amp;quot;, 2.5&amp;quot; (2)</p><p>Direction to Open:</p><p>Counterclockwise</p><p>Thread Type:</p><p>SAMPLE THREAD</p><p>Hydrant Location:</p><p>{addr}, Sampleton Township, New Jersey, United States</p><p>Notes:</p><p>BEHIND FENCE</p><p>Cross Street:</p><p>FIRST ST</p><p>Main Located on:</p><p>8&amp;quot;_MAIN ST</p><p>Last Updated By: Pat Example[99 Fire]</p><span>999</span><span>Hydrant</span>'}
def make(t):
    os.makedirs(t+'/docs/docs',exist_ok=True);os.makedirs(t+'/open',exist_ok=True)
    from reportlab.pdfgen import canvas
    for n,words in [('a',['FIRE BOX 9901','Second page']),('b',['SAMPLE MILL FLOOR PLAN'])]:
        c=canvas.Canvas(f'{t}/docs/docs/{n}.pdf')
        for w in words: c.setFont('Helvetica',30);c.drawString(60,600,w);c.showPage()
        c.save()
    m=[marker(1,'Knox Box','Knox Box','10 Main Street',40.6101,-74.8901,'FRONT DOOR RIGHT SIDE. PANEL CODE 0000'),marker(2,'Floor and Roof Truss Construction','Sample Mill','10 Main Street',40.6102,-74.8899,'LIGHTWEIGHT WOOD'),marker(3,'FDC','FDC','10 Main Street',40.6102,-74.8902,'SIDE D'),marker(4,'Pre-Plans','Sample Mill','10 Main Street',40.6101,-74.8900,'',['Mill floor plan']),marker(5,'Solar Panel','Solar Panel','7 State Route 99',40.6151,-74.8851,'SHUTOFF SIDE B'),marker(6,'Non-Hydrant Water Source','Sample Pond','200 Far Road',40.6300,-74.8700,'DRY HYDRANT'),marker(7,'Building/House Number','PATIENT ON OXYGEN','12 Main Street',40.6103,-74.8898),*[marker(30+k,'Solar Panel','SAMPLE HIGH - SOLAR ARRAY','40 Main Street',40.6135+k*.0001,-74.8901) for k in range(9)],marker(50,'Building/House Number','1445 RT. 99 SOUTH','1440 New Jersey 99',40.6160,-74.8800),marker(51,'Knox Box','','1445 New Jersey 99',40.6161,-74.8801,'Sample Electric- Knox Box located on Side A adjacent to front door of the main building'),{**marker(60,'Mile/Road','','7 State Route 99',40.6150,-74.8860),'html':marker(60,'Mile/Road','','7 State Route 99',0,0)['html'].replace('<span>Marker</span>','<span>MarkerWithLabel</span><span>MM18</span>')},marker(61,'Knox Box','','20 Main Street',40.6114,-74.8900,'Typed Shop- 22 Main Street- Knox Box on side B'),marker(8,'Helicopter Landing Zone','Sample Field','300 Nowhere Lane',40.6200,-74.8800)]
    h=[hydrant(20,'ST-1','1500+ GPM','9 Main Street',40.6105,-74.8900),hydrant(23,'ST-4','< 500 GPM','35 Main Street',40.6131,-74.8900),hydrant(24,'PRIVATE_DOT','Unknown','11 Main Street',40.6103,-74.8899)|({'html':hydrant(24,'PRIVATE_DOT','Unknown','11 Main Street',0,0)['html'].replace('BEHIND FENCE','NOT FOR FIRE DEPARTMENT USE')}),{**hydrant(25,'ST-PVT-CIST-001','Unknown','16 Main Street',40.6111,-74.8898),'html':hydrant(25,'ST-PVT-CIST-001','Unknown','16 Main Street',0,0)['html'].replace('<p>Hydrant</p>','<p>TANK_UNDERGROUND</p>').replace('BEHIND FENCE','30,000 GALLON TANK')},{**hydrant(26,'ST-PVT-EM-1','Unknown','15 Main Street',40.6109,-74.8898),'html':hydrant(26,'ST-PVT-EM-1','Unknown','15 Main Street',0,0)['html'].replace('BEHIND FENCE','HYDRANT MONITOR and FOAM')},hydrant(21,'ST-2','500-999 GPM','30 Main Street',40.6120,-74.8900),hydrant(22,'ST-3','1000-1499 GPM','14 Main Street',40.6102,-74.8895,'Out of Service')]
    z=[{'id':'5','name':'BOX 9901','path':'POLYGON((40.60 -74.90,40.612 -74.90,40.612 -74.88,40.60 -74.88,40.60 -74.90))','html':''},{'id':'6','name':'BOX 9921','path':'POLYGON((40.6103 -74.8906,40.6109 -74.8906,40.6109 -74.8896,40.6103 -74.8896,40.6103 -74.8906))','html':''}]
    json.dump({'readAt':'2026-12-26T00:00:00Z','heldBack':0,'hydrants':h,'markers':m,'zones':z,'documents':[{'owner':'zone 5','label':'FIRE BOX','file':'docs/a.pdf'},{'owner':'marker 4','label':'Mill floor plan','file':'docs/b.pdf'},{'owner':'marker 4','label':'Old plan','missing':True}]},open(t+'/iar.json','w'))
    json.dump({'list':{'BOX 9901':{'k':'fire','t':'Sample Village and the mill.','o':[['Pumper-Tender 99'],['Engine 99','Unless it is raining.']],'w':50,'h':5,'v':1,'s':'Sample Village','f':[{'a':[[['99 Fire'],[]],[[],[]],[[],[]],[[],[]],[[],[]]]},{'a':[[['99 Fire','E-98'],[]],[['L-97'],['E-96']],[[],[]],[[],[]],[[],[]]]},{'a':[[['99 Fire','RIT-95'],[]],[['TTFX'],['L-94']],[[],[]],[[],[]],[[],[]]],'n':['Back-up RIT: 93.']}],'r':{k:[[['99FD',k+str(n)],[],[],[],[]] for n in(1,2,3)] for k in('mva','water','rescue')}},'BOX 9921':{'k':'high','of':'BOX 9901','i':['Sample Mill'],'h':0,'v':0}},'towns':['Sampleton Township'],'dates':{'fire':{'n':'Fire cards','d':'2023-03-22','s':'Printed on it'},'rescue':{'n':'Rescue cards','d':'2023-08-30','m':1,'s':'File date'},'order':{'n':'Our rigs','d':'2020-04-25','s':'Sample order'},'lines':{'n':'Box lines','d':'','c':'2026-12-26','s':'Sample map'},'streets':{'n':'Streets','d':'','c':'2026-12-26','s':'Sample list'},'hyd':{'n':'Hydrants','d':'','c':'2026-12-26','s':'Sample map'},'codes':{'n':'Codes','d':'','e':'2027 edition','s':'Sample guide'}},'key':[['E','Engine']],'co':[[99,'Sample Company']],'ttf':[['TTFX','Extra',[['T-1',3000],['T-2',2500]],['E-1']]],'all':['Crash',['Squad 99','Engine 99']],'levels':[['Level 1','Small things'],['Level 2','Bigger things'],['Level 3','Biggest things']]},open(t+'/boxes.json','w'))
    json.dump([{'file':'docs/docs/b.pdf','name':'Sample Tavern','a':'20 Main Street, Sampleton','date':'January 2, 2017','alert':['Bulk CO2 tank outside'],'f':[['Building','One story'],['Electric','Panel in the office']]}],open(t+'/archive.json','w'))
    ad=[];pc=[]
    def add(n,st,y,x,cls='2',code='2SF',loc=None,year=1960,mun=MUN,post='Sampleton'):
        g=f'g{len(ad)}';ad.append({'attributes':{'PRIMARYPT':'Y','ADD_NUMBER':n,'ADDNUM_PRE':None,'ADDNUM_SUF':None,'PRIMENAME':st,'INC_MUNI':mun,'POST_COMM':post,'UNIT':None,'BUILDING':None,'FULLSUBADD':None,'LANDMKNAME':None,'PCL_GUID':g},'geometry':{'x':x,'y':y}})
        pc.append({'attributes':{'PCL_GUID':g,'PROP_CLASS':cls,'BLDG_DESC':code,'YR_CONSTR':year,'PROP_LOC':loc or f'{n} {st.upper()}','FAC_NAME':'DISABLED VETERAN' if cls=='15F' else None,'PCL_PBDATE':1754888400000}})
    for k in range(1,41): add(k,'Main Street',40.6095+k*.0001,-74.8901+(k%2)*.0004)
    pc[9]['attributes'].update(PROP_CLASS='4A',BLDG_DESC='1SCB',YR_CONSTR=1972);pc[10]['attributes'].update(PROP_LOC='99 OTHER ROAD');pc[12]['attributes'].update(PROP_CLASS='15F')
    add(7,'State Highway 99',40.6151,-74.8851,'4A','1SS');add(5,'Main Court',40.6050,-74.8950);add(200,'Far Road',40.6300,-74.8700);add(6,'Twin Road',40.6040,-74.8950);add(6,'Twin Road',40.6320,-74.8720,mun='999002',post='Otherton')
    json.dump(ad,open(t+'/open/addr.json','w'));json.dump(pc,open(t+'/open/parcels.json','w'))
    rd=lambda n,c,p:{'attributes':{'PRIMENAME':n,'ROADCLASS':c,'STATUSTYP':'A'},'geometry':{'paths':[p]}}
    L=-74.8899;json.dump([rd('Main Street','S1400',[[L,40.60],[L,40.605]]),rd('Main Street','S1400',[[L,40.605],[L,40.615]]),rd('Main Street','S1400',[[L,40.615],[L,40.62]]),rd('First Street','S1400',[[-74.90,40.605],[L,40.605]]),rd('State Highway 99','S1200',[[-74.90,40.615],[L,40.615]]),rd('State Highway 99','S1200',[[L,40.615],[-74.87,40.615]]),rd('Interstate 999','S1100',[[-74.89,40.6147],[-74.88,40.6147]]),rd('Pond Road','S1400',[[-74.8722,40.62],[-74.8722,40.64]])],open(t+'/open/roads.json','w'))
    json.dump([{'attributes':{'SITE_TYPE_CODE':'H','ARPT_STATUS':'O','ARPT_NAME':'SAMPLE HOSPITAL','ARPT_ID':'ZZ99','FACILITY_USE_CODE':'PR','CITY':'SAMPLETON','EFF_DATE':'2026/11/26'},'geometry':{'x':-74.86,'y':40.625}}],open(t+'/open/faa.json','w'))
    json.dump({'elements':[{'lon':-74.875,'lat':40.62,'timestamp':'2024-01-01T00:00:00Z','tags':{'emergency':'fire_hydrant'}},{'lon':-74.8900,'lat':40.6105,'timestamp':'2024-01-01T00:00:00Z','tags':{'emergency':'fire_hydrant'}}]},open(t+'/open/osm.json','w'))
    sq=lambda x,y,w,h:[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]]
    J=lambda n,o:json.dump(o,open(f'{t}/open/{n}.json','w'))
    J('structs',[{'attributes':{'SQFEET':2412},'geometry':{'rings':[sq(-74.8902,40.6104,.0002,.00012)]}},{'attributes':{'SQFEET':900},'geometry':{'rings':[sq(-74.8899,40.6120,.0002,.0001)]}}])
    J('ponds',[{'attributes':{'WATERBODY_NAME':'Mill Pond','GNIS_NAME':None,'AREASQKM':.01,'FTYPE_DESCRIPTION':'Lake/Pond'},'geometry':{'rings':[sq(-74.8720,40.6300,.001,.001)]}},{'attributes':{'WATERBODY_NAME':'Far Pond','GNIS_NAME':None,'AREASQKM':.02,'FTYPE_DESCRIPTION':'Lake/Pond'},'geometry':{'rings':[sq(-74.9000,40.6450,.0015,.0015)]}}])
    J('flood',[{'attributes':{'SFHA_TF':'T','FLD_ZONE':'AE','ZONE_SUBTY':'FLOODWAY'},'geometry':{'rings':[sq(-74.8705,40.6295,.002,.002)]}},{'attributes':{'SFHA_TF':'F','FLD_ZONE':'X','ZONE_SUBTY':None},'geometry':{'rings':[sq(-74.95,40.55,.1,.1)]}}])
    J('hv',[{'attributes':{'VOLTAGE':230},'geometry':{'paths':[[[-74.8854,40.60],[-74.8854,40.63]]]}}])
    pt=lambda x,y,**k:{'attributes':k,'geometry':{'x':x,'y':y}}
    J('ust',[pt(-74.8851,40.6151,PI_NAME='SAMPLE GAS',ADDRESS='7 RT 99',MUNICIPALITY='Sampleton Twp ',ACTIVE_USTS_COUNT=4,ACTIVE_GASOLINE_COUNT=0,ACTIVE_DIESEL_COUNT=1,ACTIVE_HEATINGOIL_COUNT=0,DATALOAD_DATE=1796860800000),pt(-74.8851,40.6151,PI_NAME='CLOSED TANKS',ADDRESS='7 RT 99',MUNICIPALITY='Sampleton Twp ',ACTIVE_USTS_COUNT=0,DATALOAD_DATE=1796860800000)])
    J('nbi',[pt(-74.8860,40.6160,OPEN_CLOSED_POSTED_041='P',VERT_CLR_OVER_MT_053=4.11,VERT_CLR_UND_054B=0,VERT_CLR_UND_REF_054A='N',DATE_OF_INSPECT_090='423',FACILITY_CARRIED_007='MILL ROAD',FEATURES_DESC_006A='MILL CREEK'),pt(-74.8861,40.6161,OPEN_CLOSED_POSTED_041='A',VERT_CLR_OVER_MT_053=99.99,VERT_CLR_UND_054B=0,VERT_CLR_UND_REF_054A='N',DATE_OF_INSPECT_090='423',FACILITY_CARRIED_007='GOOD ROAD',FEATURES_DESC_006A='CREEK')])
    J('rrx',[pt(-74.8855,40.6155,CrossingID='999999X',COUNTYNAME='MORRIS',CrossingPosition='At Grade',STREET='WRONG COUNTY',RailroadMilepostNumber='0001.00',RailroadCode='NJTR',CrossingType='Public')])
    J('schools',[pt(-74.8895,40.6130,SCHOOLNAME='Sample High',ADDRESS1='40 Main St',CITY='Sampleton',PHONE='(908)555-0100',LAST_UPDATE=1637095442000)])
    biz=lambda n,a,x,y,c=.95,st='open',ph='+19085550111':{'type':'Feature','geometry':{'type':'Point','coordinates':[x,y]},'properties':{'confidence':c,'operating_status':st,'names':{'primary':n},'basic_category':'coffee_shop','phones':[ph],'addresses':[{'freeform':a}]}}
    json.dump({'features':[biz('Sample Coffee','10 Main St Ste 4',-74.8901,40.6105),biz('Sample Coffee LLC','10 Main Street',-74.8901,40.6105),biz('Closed Cafe','10 Main St',-74.8901,40.6105,st='permanently_closed'),biz('Doubtful Cafe','10 Main St',-74.8901,40.6105,c=.4),biz('Kitchen Table Crafts','12 Main St',-74.8901,40.6107),biz('Plaza Shoes','1 Unlisted Plz',-74.8850,40.6152)]},open(t+'/open/ov_place.json','w'))
    inf=lambda k,x,y,**g:{'type':'Feature','geometry':{'type':'Point','coordinates':[x,y]},'properties':{'class':k,'names':{'primary':g.pop('nm',None)},'source_tags':[[a,b] for a,b in g.items()],'sources':[{'update_time':'2024-05-05T00:00:00Z'}]}}
    json.dump({'features':[inf('substation',-74.8855,40.6153,nm='Sample Substation',operator='Jersey Central Power and Light'),inf('motorway_junction',-74.8850,40.6148,ref='99'),inf('gate',-74.8900,40.6106,locked='yes'),inf('mobile_phone_tower',-74.8850,40.6200,**{'tower:construction':'monopole'})]},open(t+'/open/ov_infrastructure.json','w'))
    tr=lambda n,c,p:{'attributes':{'TRAIL_NAME':n,'TRL_COLOR':c,'TRL_SRFACE':'Gravel','PARK_NAME':'Sample State Park'},'geometry':{'paths':[p]}}
    J('trails',[tr('Sample Ridge Trail','White',[[-74.8712,40.6290],[-74.8706,40.6300],[-74.8690,40.6330]]),tr('Sample Ridge Trail','White',[[-74.8690,40.6330],[-74.8660,40.6350]])])
    J('parkpoi',[pt(-74.8704,40.6292,FEATURE_TYPE='Gate - Metal',FEATURE_NAME='North Gate',FACILITY_LABEL='Sample State Park',SCRCE_DATE='8/22/22',OPNS_STAT='NA'),pt(-74.8704,40.6293,FEATURE_TYPE='Restroom',FEATURE_NAME='Restroom',FACILITY_LABEL='Sample State Park',SCRCE_DATE='8/22/22',OPNS_STAT='NA')])
    J('altfuel',[pt(-74.8851,40.6151,FUEL_TYPE='ELEC',STATUS_CODE='E',STATION_NAME='Sample Charging',STREET_ADDRESS='7 Rt 99',CITY='Sampleton',EV_DC_FAST=4,EV_LEVEL_2=None,UPDATED_AT='2025-02-12')])
    # past the edge of the detailed map: a road, a town and fire houses
    os.makedirs(t+'/county',exist_ok=True);K=lambda n,o:json.dump(o,open(f'{t}/county/{n}.json','w'))
    K('stations',[{'no':46,'name':'Home Company, Station 1','addr':'1 Main Street','town':'Sampleton Township','lng':-74.8897,'lat':40.6096},{'no':98,'name':'Distant Fire Company','addr':'5 Faraway Road','town':'Farville','lng':-74.70,'lat':40.72}])
    K('roads',[rd('Faraway Road','S1400',[[-74.71,40.72],[-74.69,40.72]]),rd('Corner Street','S1400',[[-74.69,40.72],[-74.69,40.71]])]);K('towns',[{'attributes':{'MUN_LABEL':'Farville Borough'},'geometry':{'rings':[sq(-74.73,40.70,.06,.04)]}}])
    # aerial squares, each with its own color, around 10 Main Street
    import numpy as np,cv2,math
    os.makedirs(t+'/masters',exist_ok=True);i0,j0=math.floor(-74.8901/.00277),math.floor(40.6105/.0021)
    for i in range(i0-2,i0+3):
        for j in range(j0-2,j0+3): cv2.imwrite(f'{t}/masters/{i}_{j}.jpg',np.full((1024,1024,3),(40,(i-i0+2)*50+20,(j-j0+2)*50+20),'u1'))
    J('rcra',[pt(-74.8851,40.6151,REGISTRY_ID='1',PRIMARY_NAME='SAMPLE PLATING',LOCATION_ADDRESS='7 RT 99',CITY_NAME='SAMPLETON',INTEREST_TYPE='LQG',ACTIVE_STATUS='Y'),pt(-74.8851,40.6151,REGISTRY_ID='2',PRIMARY_NAME='SMALL SHOP',LOCATION_ADDRESS='7 RT 99',CITY_NAME='SAMPLETON',INTEREST_TYPE='VSQG',ACTIVE_STATUS='Y')])
    json.dump([{'attributes':{'MUN_LABEL':'Sampleton Township','GNIS':MUN},'geometry':{'rings':[[[-74.95,40.55],[-74.95,40.68],[-74.82,40.68],[-74.82,40.55],[-74.95,40.55]]]}}],open(t+'/open/towns.json','w'))
def extras(t,I):
    for q_ in [next((h for h in D_['hydrants'] if h['t']=='ST-PVT-CIST-001'),None) for D_ in [json.load(open(t+'/out/index.json'))]]: q_ and json.dump([{'t':'F','name':'Sample Tank','ids':[q_['i']],'x':q_['x'],'y':q_['y'],'g':[q_['x'],q_['y']],'inn':10,'off':'Main Street','note':'In-ground tank.','gal':30000,'tags':'ST-PVT-CIST-001'}],open(t+'/sites.json','w'))
    """Made-up ground heights, one made-up material, and a made-up copy of Form 23 with the same box names."""
    import struct,subprocess,numpy as np
    root=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..');nx,ny=I['size'][0]//(12*32)+1,I['size'][1]//(9*32)+1;sq=[[i,j] for i in range(nx) for j in range(ny)];h=json.dumps({'made':'test','side':32,'x':0,'y':0,'dx':12,'dy':9,'squares':sq}).encode();h+=b' '*(len(h)%2)
    a=np.array([[[2000+(i*32+c)*2]*1 for c in range(32)]*32 for i,j in sq],'<i2').reshape(len(sq),32,32);open(t+'/ground.bin','wb').write(struct.pack('<I',len(h))+h+a.tobytes())
    G={'t':'Gases, sample','p':1,'s':[['HEALTH',[['b','TOXIC sample.']]],['FIRE OR EXPLOSION',[['b','Does not burn.']]]],'r':[['Isolate now',330,0]]}
    json.dump({'v':1,'book':'Test book','m':[['9999','124','Sample gas',1]],'g':{str(n):G for n in range(111,175)},'t1':{'9999':[['Sample gas',200,'0.2','0.9',500,'0.5','2.0']]},'t3':{},'gas':{}},open(t+'/erg.json','w'))
    json.dump([{'name':'Sample Homes','a':'30 Main Street, Sampleton Township','s':['Main Street'],'h':'BEHIND FENCE'}],open(t+'/complexes.json','w'))
    json.dump({'v':1,'tight':[['Main Street','Sampleton Township',14]]},open(t+'/streets.json','w'));js=root+'/app/walkdb.js';subprocess.run(['node','-e',"""const fs=require('fs'),P=require(process.argv[1]+'/app/pdf-lib.js');global.self=global;const B=eval(fs.readFileSync(process.argv[1]+'/app/walkdb.js','utf8').replace("'use strict';",'')+';BOXES');(async()=>{const d=await P.PDFDocument.create(),f=d.getForm();let p,n=0;for(const k of [...B.keys(),'Date','Occupancy Id Number']){if(n++%30===0)p=d.addPage([612,792]);const t=f.getTextField?.length&&null,x=(()=>{try{return f.createTextField(k)}catch(e){return null}})();if(!x)continue;const big=k==='Other Factors';if(big)x.enableMultiline();x.addToPage(p,big?{x:300,y:100,width:280,height:150}:{x:40,y:760-(n%30)*24,width:200,height:14})}fs.writeFileSync(process.argv[2],await d.save())})()""",os.path.abspath(root),t+'/form23.pdf'],check=True)
def highway(t):
    # a made-up interstate, a point every tenth of a mile, with lanes apart
    pt=lambda k,up:[1000+190*k,1470+up]
    json.dump({'from':[W,S],'roads':[{'n':'I-99','k':'99','d':['East','West'],'r':[{'m':100,'p':[pt(k,0) for k in range(7)],'q':[pt(k,40) for k in range(7)]}],'x':{'+':{'on':[[9.5,'9','Main Street'],[8.0,'8','Mill Road']],'off':[[9.8,'9A']]},'-':{'on':[[11.2,'12','Far Road']],'off':[]}}},{'n':'Route 77','k':'77','d':['North','South'],'r':[{'m':10,'p':[[500,100+160*k] for k in range(5)]}]}]},open(t+'/miles.json','w'))
def boxes(f):
    import subprocess;root=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')
    return json.loads(subprocess.run(['node','-e',"const P=require(process.argv[1]+'/app/pdf-lib.js');P.PDFDocument.load(require('fs').readFileSync(process.argv[2])).then(d=>console.log(JSON.stringify(Object.fromEntries(d.getForm().getFields().map(f=>[f.getName(),f.getText()||''])))))",os.path.abspath(root),f],capture_output=True,text=True,check=True).stdout)
if __name__=='__main__': make(sys.argv[1])

def lines(t,out,root):
    """Gas lines, tracks, crossings, ground heights and the older wide photos, all made up, run through the real tools."""
    import subprocess,sys,math,glob,numpy as np,rasterio,cv2
    from rasterio.transform import from_origin
    D=json.load(open(out+'/index.json'));M=json.load(open(out+'/map.json'));W,S=D['from'];SX,SY=D['size'];run=lambda *a:(lambda r:(r.returncode==0 or sys.exit(r.stderr)) and r.stdout)(subprocess.run([sys.executable,*a],capture_output=True,text=True))
    # a crossing on a real corner of the made-up road map, and a track straight through it
    best=None
    for c,n,p in M['roads']:
        x,y=p[0],p[1]
        for i in range(2,len(p),2):
            x1,y1=x+p[i],y+p[i+1];d=math.hypot(x1-x,y1-y);q=((x+x1)/2,(y+y1)/2)
            if M['names'][n]!='Unnamed Segment' and 800<q[0]<SX-800 and 800<q[1]<SY-800 and (not best or d>best[0]): best=(d,*q,M['names'][n],(y1-y)/d,-(x1-x)/d)
            x,y=x1,y1
    _,x,y,road,ux,uy=best;x,y=round(x),round(y);ll=lambda a,b:{'lon':W+a/1e5,'lat':S+b/1e5};way=lambda i,g,**k:{'type':'way','id':i,'tags':k,'geometry':[ll(*q) for q in g]}
    py=y+900 if y+900<SY-300 else y-900;osm=[way(1,[(x-700,py),(x+700,py)],man_made='pipeline',substance='gas',operator='Williams-Transco'),way(2,[(x-700,py-200),(x+700,py-200)],man_made='pipeline',substance='gas',operator='Williams-Transco',fixme='position estimated'),
        way(3,[(x-ux*700,y-uy*700),(x+ux*700,y+uy*700)],railway='rail',operator='Norfolk Southern Railway',name='Lehigh Line'),way(4,[(x-600,y-600),(x+600,y-600)],railway='abandoned',operator='New Jersey Transit')]
    json.dump({'elements':osm},open(t+'/osm-lines.json','w'))
    f=lambda i,a,b,**k:{'attributes':{'CrossingID':i,'RailroadCode':'NS','CrossingPosition':'At Grade','CrossingType':'Public','STREET':'OLD NAME','RailroadMilepostNumber':'0055.080','EmergencyTelephoneNumber':'8001112222','MaximumTimetableSpeed':'50',**k,'Longitude':ll(a,b)['lon'],'LATITUDE':ll(a,b)['lat']}}
    json.dump([f('123456A',x,y),f('123457B',x,y-600,RailroadCode='NJTR'),f('123458C',x,y,CrossingPosition='RR Over')],open(t+'/rrx-lines.json','w'))
    json.dump({'feet':150,'else':500,'ways':{'1':[[[ll(x-250,py)['lon'],ll(x,py)['lat']],[ll(x+500,py)['lon'],ll(x,py)['lat']]]]}},open(t+'/gas-seen.json','w'))
    run(root+'/tools/lines.py','--osm',t+'/osm-lines.json','--crossings',t+'/rrx-lines.json','--index',out+'/index.json','--map',out+'/map.json','--seen',t+'/gas-seen.json','--out',t+'/lines.json')
    # power lines: one on poles, one on towers, one buried, and a street wire that must stay off
    pw=lambda i,d,kind,volts,who='Jersey Central Power and Light',**k:way(i,[(x-700,py+d),(x,py+d),(x+700,py+d)],power=kind,voltage=volts,operator=who,**k)
    json.dump({'osm3s':{'timestamp_osm_base':'2026-12-25T00:00:00Z'},'elements':[pw(11,-400,'minor_line','34500'),pw(12,-800,'line','230000;230000'),pw(13,-1200,'cable','34500'),pw(14,-600,'minor_line','7200')]},open(t+'/osm-power.json','w'))
    run(root+'/tools/power.py','--osm',t+'/osm-power.json','--index',out+'/index.json','--lines',t+'/lines.json','--out',t+'/lines.json')
    # a company pin on the same crossing: the two become one
    r=json.load(open(t+'/iar.json'))
    # ground that rises to the east and rolls to the north, so every height can be worked out on paper
    h=lambda a,b:300+a*.2+40*math.sin(b/500);hv=np.vectorize(h);os.makedirs(t+'/dem',exist_ok=True);n=9.2592592593e-5;w0,n0=W-.02,S+SY/1e5+.02;c,rw=int((SX/1e5+.04)/n),int((SY/1e5+.04)/n);A,B=np.meshgrid((w0+(np.arange(c)+.5)*n-W)*1e5,(n0-(np.arange(rw)+.5)*n-S)*1e5)
    with rasterio.open(t+'/dem/a.tif','w',driver='GTiff',width=c,height=rw,count=1,dtype='float32',crs=4269,transform=from_origin(w0,n0,n,n)) as q: q.write((hv(A,B)/3.28084).astype('f4'),1)
    run(root+'/tools/heights.py','--tiles',t+'/dem','--index',out+'/index.json','--out',t+'/heights.bin')
    k=math.cos((S+SY/2e5)*math.pi/180);slope=round(math.hypot(.2/(k*1.11195),40/500*math.cos(y/500)/1.11195)/3.28084*100)
    # the older photos: one flat color a square
    os.makedirs(t+'/wide',exist_ok=True);wide={}
    for i in range(math.floor(W/.01108),math.floor((W+SX/1e5)/.01108)+1):
        for j in range(math.floor(S/.0084),math.floor((S+SY/1e5)/.0084)+1): col=(60+i%4*40,80+j%4*30,170);wide[(i,j)]=col;cv2.imwrite(f'{t}/wide/{i}_{j}.jpg',np.full((1536,1536,3),col[::-1],'u1'))
    run(root+'/tools/photos_wide.py','--masters',t+'/wide','--photos',t+'/photos','--year','2020');near={tuple(map(int,os.path.basename(p)[:-4].split('_'))) for p in glob.glob(t+'/masters/*.jpg')}
    return {'cross':(x,y),'pipe':(x,py),'road':road,'height':h,'slope':slope,'wide':wide,'near':near}
