"""One Map test: every ATLAS screen with a map must show the same map. Opens them at the same spot with the same layers and compares the pictures dot by dot,
adds a pin in one and looks for it in the others, loads new data and compares the fingerprints, and breaks the rule on purpose to prove the build stops.
Run: python3 tests/onemap.py"""
import base64,functools,http.server,json,os,re,shutil,subprocess,sys,tempfile,threading,time,urllib.parse,urllib.request
from playwright.sync_api import sync_playwright
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));import faketown
root=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..');t=tempfile.mkdtemp();fails=0;shots=os.environ.get('SHOTS');engine=os.environ.get('ENGINE','chromium');errs=[]
def check(n,ok,saw=''):
    global fails;fails+=not ok;print('PASS' if ok else 'FAIL',n,'| saw:',saw,flush=True)
def until(f,sec=25):
    for _ in range(sec*5):
        try:
            if f(): return True
        except Exception as e:
            if not any(w in str(e) for w in('context','navigat','not defined','undefined')): raise
        time.sleep(.2)
    return False
# ---- the lock: break each rule once, on a copy
shutil.copytree(root,t+'/lock',ignore=shutil.ignore_patterns('.git'));bld=lambda:subprocess.run(['node',t+'/lock/tools/build.mjs'],capture_output=True,text=True)
r=bld();check('LOCK: the real code passes',r.returncode==0,(r.stdout+r.stderr).strip()[:200])
for name,f,add,want in [('a second map','boxes-page.js',"\nconst m2 = PlanMap(document.createElement('canvas'), book, {}, {});",'starts its own map'),('an app that reads the directory by itself','preplans.js',"\nconst b2 = PLANS.join({}, null);",'reads the directory'),
    ('an app that reads map data by itself','reports.js',"\nATLAS.plans.file('map.json');",'reads the map data'),('its own layer list','box-map.js',"\nconst LAYERS = [['hydrants', 'Hydrants']];",'own list of layers'),('its own symbols','plans-near.js',"\nconst s2 = { shape: 'circle' };",'own list of layers'),
    ('its own Sun choice','boxes-page.js',"\nlocalStorage.getItem('atlas46-sun');",'keeps its own'),('an outside map library','index.html','\n<script src="https://cdn.example/leaflet.js"></script>','outside map library'),('a brand new app with its own map','chat.js',"'use strict';\nPlanMap(1);",'starts its own map')]:
    p=t+'/lock/app/'+f;was=open(p).read() if os.path.exists(p) else None;open(p,'w').write((was or '')+add);sw=open(t+'/lock/app/sw.js').read();r=bld();same=open(t+'/lock/app/sw.js').read()==sw
    check(f'LOCK: {name} stops the build, and nothing is built',r.returncode!=0 and want in r.stderr and f in r.stderr and same,r.stderr.strip().split('\n')[-1][:170]);open(p,'w').write(was) if was is not None else os.remove(p)
open(t+'/lock/app/boxes-page.js','a').write("\n/* a comment may say PlanMap( or leaflet */");r=bld();check('LOCK: a comment does not trip it, and the build runs again once it is fixed',r.returncode==0,r.stdout.strip()[:120])
wf=open(root+'/.github/workflows/publish.yml').read();check('LOCK: GitHub runs this build before every publish','node tools/build.mjs' in wf and wf.index('node tools/build.mjs')<wf.index('deploy-pages'),'in publish.yml')

# ---- a made-up town on a made-up Drive
g=subprocess.Popen(['node',root+'/tests/fake-google.mjs','0'],stdout=subprocess.PIPE,text=True);G=f'http://127.0.0.1:{int(g.stdout.readline())}'
op=urllib.request.build_opener(urllib.request.ProxyHandler({}));get=lambda p,d=b'':op.open(G+p,data=d).read()
faketown.make(t);faketown.highway(t)
def build(out):
    have=lambda n,*a:list(a) if os.path.exists(t+'/'+n) else []
    r=subprocess.run([sys.executable,root+'/tools/preplans.py',*[x for k,f in dict(iar='iar.json',docs='docs',archive='archive.json',boxes='boxes.json',mileposts='miles.json',open='open',county='county').items() for x in('--'+k,t+'/'+f)],*have('photos/photos.json','--photos',t+'/photos'),*have('ground.bin','--ground',t+'/ground.bin','--erg',t+'/erg.json','--form23',t+'/form23.pdf','--complexes',t+'/complexes.json','--streets',t+'/streets.json'),*have('open.json','--public',t+'/open.json'),*have('lines.json','--lines',t+'/lines.json','--heights',t+'/heights.bin'),'--out',t+'/'+out],capture_output=True,text=True);assert r.returncode==0,r.stderr
def upload(d):
    for f in os.listdir(t+'/'+d): get('/drop/'+urllib.parse.quote(f),base64.b64encode(open(f'{t}/{d}/{f}','rb').read()))
build('out');r=subprocess.run([sys.executable,root+'/tools/photos.py','--masters',t+'/masters','--index',t+'/out/index.json','--out',t+'/photos','--year','2025'],capture_output=True,text=True);assert r.returncode==0,r.stderr
I=json.load(open(t+'/out/index.json'));faketown.extras(t,I);faketown.lines(t,t+'/out',root);W,S=I['from'];q=lambda lo,la:(round((lo-W)*1e5),round((la-S)*1e5));x0,y0=q(-74.905,40.595);x1,y1=q(-74.865,40.635);bx,by=q(-74.8905,40.6104)
lay=lambda i,**k:{'id':i,'name':i,'by':'Sample','date':'2026-04-10','copied':'2026-12-29','again':12,'why':'x','note':'',**k}
json.dump({'v':1,'made':'2026-12-29','from':I['from'],'layers':[lay('town',shapes=[['Sampleton Township',[[x0,y0,x1-x0,0,0,y1-y0,x0-x1,0]]]]),lay('bridges',items=[{'kind':'Weight or height limit','t':'Main Street over Sample Creek','n':'DO NOT CROSS. 6 TON LIMIT','a':'','x':bx,'y':by,'src':'Sample'}])]},open(t+'/open.json','w'));build('out')
shutil.copytree(root,t+'/src',ignore=shutil.ignore_patterns('.git'));js=t+'/src/app/sync.js';s,n=re.subn(r"const RECEIVER = '.*?';",f"const RECEIVER = '{G}/exec';",open(js).read());assert n==1;open(js,'w').write(s)
gt=t+'/src/app/gate.js';s=open(gt).read();assert 'const LOCK = true' in s;open(gt,'w').write(s.replace('const LOCK = true','const LOCK = false'))
# a third app that does not exist yet, the way Call Chat will open the map: Hybrid with hydrants, and its own live pins on top
open(t+'/src/app/probe.html','w').write('<!DOCTYPE html><meta charset="utf-8"><link rel="stylesheet" href="app.css"><canvas id="pmap" style="position:fixed;inset:0;width:100%;height:100%"></canvas>'+''.join(f'<script src="{x}"></script>' for x in ['sync.js','gate.js','plans-core.js','plans-open.js','plans-map.js','topo.js','gps.js','atlas-map.js','probe.js']))
open(t+'/src/app/probe.js','w').write("let m = null; ATLAS.start(async () => { if (m) return void ATLASMAP.check(); const q = await ATLASMAP.open(document.getElementById('pmap'), { start: { layers: ['hydrants'], view: 'hybrid' }, tap: (x, y, hits, z, own) => { self.tapped = [Math.round(x), Math.round(y), own && own.name]; } }); if (q && !m) { m = q; self.probeMap = q; } });")
r=subprocess.run(['node',t+'/src/tools/build.mjs'],capture_output=True,text=True);assert r.returncode==0,r.stderr
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
    def copyfile(s,a,b):
        try: super().copyfile(a,b)
        except (BrokenPipeError,ConnectionResetError): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=t+'/src/app'));srv.daemon_threads=True;threading.Thread(target=srv.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{srv.server_address[1]}/'
APPS={'Recon':('plans.html','planMap','#map'),'Box Info':('boxes.html#map','boxMap','#bmap'),'New app':('probe.html','probeMap','#pmap')}
SET="""async ([name,sel,x,y,m,layers,view,sun])=>{const M=self[name],c=document.querySelector(sel);Object.assign(c.style,{position:'fixed',left:0,top:0,right:'auto',bottom:'auto',width:'700px',height:'800px',zIndex:99});delete c.dataset.low;await new Promise(r=>setTimeout(r,250));M.fit();
 if(ATLASMAP.sun.on!==sun)ATLASMAP.sun.flip();ATLASMAP.layers.set(layers);await ATLASMAP.views.set(view);M.keep([]);M.pin(null);M.me(null);M.go(x,y,m);let was=-1;for(let k=0;k<40;k++){await new Promise(r=>setTimeout(r,150));const s=M.state(),n=s.pics.length;if(k>3&&n===was&&!s.owed)break;was=n}M.over({mid:false});M.draw();return [M.state().view,M.state().pics.length,M.state().inside]}"""
SHOT="sel=>document.querySelector(sel).toDataURL('image/png')"
import io
from PIL import Image,ImageChops,ImageDraw,ImageFont
pic=lambda u:Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGB')
def apart(a,b): d=ImageChops.difference(a,b).convert('L').point(lambda v:255 if v>8 else 0);return sum(d.histogram()[255:])
with sync_playwright() as p:
    b=getattr(p,engine).launch();c=b.new_context(viewport={'width':800,'height':1280},has_touch=True);first=c.new_page();first.goto(url+'uploads.html');first.wait_for_selector('#pname');first.evaluate('c=>ATLAS.setup(c)',get('/code/TEST-A').decode());upload('out');get('/mode/ok');first.evaluate('ATLAS.plans.refresh()')
    check('the map data is on the tablet',until(lambda:first.evaluate('ATLAS.plans.status().then(s=>s.have===s.need&&s.need>=3&&!s.busy)')),'loaded');first.close()
    P={}
    for n,(u,v,_) in APPS.items(): P[n]=c.new_page();P[n].on('pageerror',lambda e:errs.append(str(e)));P[n].goto(url+u);P[n].wait_for_function('n=>!!self[n]',arg=v,timeout=30000)
    v=[P['New app'].evaluate('[probeMap.state().view,[...ATLASMAP.layers.on].join()]'),P['Recon'].evaluate('[planMap.state().view,[...ATLASMAP.layers.on].sort().join()]')];check('an app may start with its own view and layers, and Recon keeps what was picked there',v[0]==['hybrid','hydrants'] and v[1]==['map','gas,hydrants,limits,rails'],v)
    # ---- the same spot, the same layers, every view
    D=P['Recon'];hx,hy=D.evaluate("(()=>{const h=planBook.D.hydrants.find(h=>h.t=='ST-1');return [h.x,h.y]})()");lz=D.evaluate("(()=>{const h=planBook.D.items.find(h=>h.kind=='Helicopter Landing Zone');return [h.x,h.y]})()");every=D.evaluate('ATLASMAP.layers.list')
    looks=[('close up',hx,hy,1.6,['hydrants','limits','gas','rails']),('landing zone',*lz,.9,['landing','hydrants','boxes']),('the boxes',hx,hy,.1,['boxes','stations','landing']),('everything on',hx,hy,.45,every)];sheet=[]
    for view in('map','sat','hybrid','topo'):
        for sun in((False,True) if view in('map','topo') else (False,)):
            for name,x,y,m,ls in looks:
                got={};st={}
                for n,(u,v,sel) in APPS.items(): P[n].bring_to_front();st[n]=P[n].evaluate(SET,[v,sel,x,y,m,ls,view,sun]);got[n]=pic(P[n].evaluate(SHOT,sel))
                base=got['Recon'];d={n:apart(base,i) for n,i in got.items() if n!='Recon'};colors=len(base.resize((100,100)).getcolors(10001) or []);ok=all(v==0 for v in d.values()) and all(s==st['Recon'] for s in st.values()) and st['Recon'][0]==view and colors>12
                check(f'SAME MAP: {view}{", sun" if sun else ""}, {name}',ok,f'dots that differ: {d}. View, photo squares, symbols: {st["Recon"]}. Colors: {colors}');sheet.append((view,sun,name,got))
    if shots:
        os.makedirs(shots,exist_ok=True)
        for view,sun,name,got in sheet:
            if sun: continue
            o=Image.new('RGB',(3*700+40,850),'#fff');dr=ImageDraw.Draw(o)
            for k,(n,i) in enumerate(got.items()): o.paste(i.resize((700,800)),(k*720,50));dr.text((k*720+10,10),n,fill='#000',font=ImageFont.load_default(28))
            o.save(f'{shots}/onemap-{view}-{name.replace(" ","-")}.png')
    a=pic(D.evaluate(SHOT,'#map'));P['Recon'].evaluate('planMap.zoom(1.02)');P['Recon'].wait_for_timeout(300);v=apart(a,pic(D.evaluate(SHOT,'#map')));check('the comparison itself works: a 2 percent zoom is caught',v>500,f'{v} dots')
    # ---- one choice, every screen
    for q_ in P.values(): q_.reload();q_.wait_for_timeout(200)
    for n,(u,v,_) in APPS.items(): P[n].wait_for_function('n=>!!self[n]',arg=v,timeout=30000)
    s0=P['Recon'].evaluate('ATLASMAP.sun.on');P['Box Info'].bring_to_front();P['Box Info'].click('#bmsun');v=until(lambda:P['Recon'].evaluate('ATLASMAP.sun.on')!=s0 and P['Recon'].get_attribute('#sun','aria-pressed')==str(not s0).lower());check('Sun turned on in Box Info turns on in Recon',v,v)
    # ---- a pin added in one app shows in all of them
    n0=[P[n].evaluate(f'{v}.book.D.items.length+{v}.book.D.hydrants.length') for n,(u,v,_) in APPS.items()]
    P['Recon'].evaluate("([x,y])=>ATLAS.pins.add({kind:'Hydrant',flow:'',note:'one map test',by:'Lt. Sample',address:'',near:'',lat:planBook.D.from[1]+y/1e5,lng:planBook.D.from[0]+x/1e5,how:'Placed by hand on the map'})",[hx+60,hy+60])
    ok=until(lambda:all(P[n].evaluate(f"{v}.book.D.hydrants.some(h=>h.pin&&/one map test/.test(JSON.stringify(h)))") for n,(u,v,_) in APPS.items()),40);check('A PIN added in Recon shows in every app by itself',ok,[P[n].evaluate(f'{v}.book.pinned().length') for n,(u,v,_) in APPS.items()])
    got={}
    for n,(u,v,sel) in APPS.items(): P[n].bring_to_front();P[n].evaluate(SET,[v,sel,hx+60,hy+60,1.6,['hydrants'],'map',False]);got[n]=pic(P[n].evaluate(SHOT,sel))
    v={n:apart(got['Recon'],i) for n,i in got.items()};check('and the pictures with the new pin still match',not any(v.values()),v)
    # ---- a new app draws its own pins on top, and a tap says which one
    v=P['New app'].evaluate("""([x,y])=>{const c=document.querySelector('#pmap'),a=c.toDataURL();probeMap.mine([{x,y,name:'Engine 9',age:'2 min',wait:true}]);const b=c.toDataURL(),[px,py]=probeMap.spot(x,y);return [a!==b,px,py]}""",[hx-40,hy-40]);P['New app'].mouse.click(v[1],v[2]);w=P['New app'].evaluate('self.tapped');check("an app's own pins go on top, and a tap gives the spot and the pin",v[0] and w and w[2]=='Engine 9',w);P['New app'].evaluate('probeMap.mine([])')
    v=P['Box Info'].evaluate("""async()=>{const real=ATLAS.plans.status,s=await real();ATLAS.plans.status=async()=>({...s,stamp:s.stamp.split(',').reverse().join()});self.kept=1;await ATLASMAP.check();await new Promise(r=>setTimeout(r,400));ATLAS.plans.status=real;return s.stamp.split(',').length}""");P['Box Info'].wait_for_timeout(22000);check('the same files in another order are the same map: nothing opens again',v>3 and P['Box Info'].evaluate('self.kept===1'),v)
    # ---- new data: every open screen changes by itself, but never under an open card
    prints=lambda:[P[n].evaluate('ATLASMAP.print()') for n in APPS];f0=prints();check('every screen shows the same fingerprint',len(set(f0))==1 and len(f0[0])==8,f0)
    for q_ in P.values(): q_.reload()
    for n,(u,v,_) in APPS.items(): P[n].wait_for_function('n=>!!self[n]',arg=v,timeout=30000)
    P['Recon'].bring_to_front();P['Recon'].fill('#q','10 main');P['Recon'].press('#q','Enter');P['Recon'].wait_for_selector('#card:not([hidden])');P['Box Info'].evaluate('([x,y])=>boxMap.go(x,y,.7)',[hx,hy])
    d=json.load(open(t+'/iar.json'));d['markers'][0]['html']=d['markers'][0]['html'].replace('FRONT DOOR','BACK DOOR');json.dump(d,open(t+'/iar.json','w'));build('out2');upload('out2');P['New app'].evaluate('ATLAS.plans.refresh()')
    ok=until(lambda:P['Box Info'].evaluate('self.boxMap?ATLASMAP.print():""') not in('',f0[0]),70);s=P['Box Info'].evaluate('boxMap.state()') if ok else {};check('NEW DATA: Box Info changes over by itself and stays on the same spot',ok and abs(s['cx']-hx)<2 and abs(s['cy']-hy)<2 and abs(s['m']-.7)<.01,{k:round(s[k],2) for k in('cx','cy','m')} if s else 'no change')
    P['Recon'].wait_for_timeout(24000);v=[P['Recon'].is_visible('#card'),P['Recon'].evaluate('ATLASMAP.print()')==f0[0]];check('NEW DATA: Recon waits while a card is open',v==[True,True],v)
    P['Recon'].click('#cardclose');P['Recon'].fill('#q','');ok=until(lambda:P['Recon'].evaluate('self.planMap?ATLASMAP.print():""') not in('',f0[0]),70);f1=prints();check('NEW DATA: it changes over once the card is closed, and every screen shows the same new fingerprint',ok and len(set(f1))==1 and f1[0]!=f0[0],(f0[0],f1))
    P['Recon'].bring_to_front();P['Recon'].fill('#q','10 main');P['Recon'].press('#q','Enter');check('and Recon has the new words','BACK DOOR' in P['Recon'].inner_text('#card'),'BACK DOOR');P['Recon'].click('#cardclose');P['Recon'].click('#toolbtn');P['Recon'].click('#dates');v=P['Recon'].inner_text('#card');check('Data Dates and Box Info both show it to the officer',f1[0] in v and f1[0] in P['Box Info'].inner_text('#bmdate'),P['Box Info'].inner_text('#bmdate'))
    b.close()
check('no script errors',not errs,errs[:3]);g.kill();print('RESULT:','ALL PASSED' if not fails else f'{fails} FAILED');sys.exit(bool(fails))
