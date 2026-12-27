"""Recon test: builds a directory for a made-up town, sends it through the real receiver code, switches everything off, then looks up addresses.
Run: python3 tests/plans.py"""
import base64,functools,http.server,json,os,re,shutil,subprocess,sys,tempfile,threading,time,urllib.parse,urllib.request
from playwright.sync_api import sync_playwright
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));import faketown
root=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..');t=tempfile.mkdtemp();fails=0;shots=os.environ.get('SHOTS');engine=os.environ.get('ENGINE','chromium')
def check(n,ok,saw):
    global fails;fails+=not ok;print('PASS' if ok else 'FAIL',n,'| saw:',saw)
g=subprocess.Popen(['node',root+'/tests/fake-google.mjs','0'],stdout=subprocess.PIPE,text=True);G=f'http://127.0.0.1:{int(g.stdout.readline())}'
op=urllib.request.build_opener(urllib.request.ProxyHandler({}));get=lambda p,d=b'':op.open(G+p,data=d).read();peek=lambda:json.loads(get('/peek'));mode=lambda m:get('/mode/'+m)
faketown.make(t)
def build(out):
    r=subprocess.run([sys.executable,root+'/tools/preplans.py','--iar',t+'/iar.json','--docs',t+'/docs','--archive',t+'/archive.json','--open',t+'/open','--out',out],capture_output=True,text=True);assert r.returncode==0,r.stderr;return r.stdout
said=build(t+'/out');I=json.load(open(t+'/out/index.json'));raw=open(t+'/out/index.json').read()
check('directory built: 7 hydrants, 20 of 21 markers, 1 box, documents opened',sum(not h.get('src') for h in I['hydrants'])==7 and sum(not m.get('src') for m in I['items'])==20 and len(I['zones'])==1 and [d['n'] for d in I['docs']]==[2,1],said.replace('\n',' / '))
check('a resident\'s health note never reaches the directory','OXYGEN' not in raw and 'health details: 1' in said,'held back 1')
check('"disabled veteran" on a tax record is never copied','VETERAN' not in raw.upper(),'not in the file')
check('"< 500 GPM" keeps its number and shows red',any(h.get('flow')=='< 500 GPM' for h in I['hydrants']),[h.get('flow') for h in I['hydrants']])
check('the date shown is the day here, not in London',I['iar']=='2026-12-25',I['iar'])
check('a mile marker keeps its number',any(m['t']=='MM18' for m in I['items']),'MM18')
check('no member name gets into the directory','Pat Example' not in raw and 'Last Updated' not in raw,'none')
check('a community hydrant is added only where we have none, and says so',[h['src'] for h in I['hydrants'] if h.get('src')]==['OpenStreetMap volunteers, 2024'],[h['src'] for h in I['hydrants'] if h.get('src')])
check('a missing document is reported',"MISSING at the source: marker 4 Old plan" in said,'reported')
def upload(d):
    for f in os.listdir(d): get('/drop/'+urllib.parse.quote(f),base64.b64encode(open(f'{d}/{f}','rb').read()))
shutil.copytree(root,t+'/src',ignore=shutil.ignore_patterns('.git'));js=t+'/src/app/sync.js';s=open(js).read()
s,n=re.subn(r"const RECEIVER = '.*?';",f"const RECEIVER = '{G}/exec';",s);assert n==1;open(js,'w').write(s)
subprocess.run(['node',t+'/src/tools/build.mjs'],check=True,capture_output=True)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
    def copyfile(s,a,b):
        try: super().copyfile(a,b)
        except (BrokenPipeError,ConnectionResetError): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=t+'/src/app'));srv.daemon_threads=True;threading.Thread(target=srv.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{srv.server_address[1]}/';errs=[]
ask=lambda b:json.loads(op.open(G+'/exec',data=json.dumps(b).encode()).read())
def until(f,sec=20):
    for _ in range(sec*5):
        if f(): return True
        time.sleep(.2)
    return False
with sync_playwright() as p:
    b=getattr(p,engine).launch();c=b.new_context(viewport={'width':800,'height':1280},has_touch=True,geolocation={'latitude':40.6101,'longitude':-74.88985,'accuracy':12},permissions=['geolocation']);pg=c.new_page();pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(url);pg.wait_for_selector('#saved[data-state=good]',timeout=20000);pg.click('#plans');pg.wait_for_selector('#empty:not([hidden])');v=pg.inner_text('#why');check('an unlinked tablet has nothing and says why','not linked' in v,v)
    pg.click('#link');pg.fill('#tablet','TEST-A');pg.fill('#code',peek()['code']);pg.click('#setup > button');pg.wait_for_selector('#setup',state='hidden')
    pg.click('.home');pg.click('#plans');pg.wait_for_selector('#empty:not([hidden])');until(lambda:'no preplans' in pg.inner_text('#howfar'));v=pg.inner_text('#howfar');check('linked, with nothing in Drive yet: says so','no preplans' in v,v)
    upload(t+'/out');r=[ask({'do':'plans','key':'made-up'}),ask({'do':'plan','key':'made-up','name':'index.json'})];check('a stranger gets nothing',all(x['ok'] is False and x['why']=='key' and 'files' not in x and 'data' not in x for x in r),r)
    key=pg.evaluate("new Promise(ok=>{indexedDB.open('atlas46-sync').onsuccess=e=>{e.target.result.transaction('config').objectStore('config').get('link').onsuccess=q=>ok(q.target.result.key)}})")
    r=ask({'do':'plan','key':key,'name':'ATLAS 46 active members'});check('a linked tablet cannot ask for any other file in Drive',r['ok'] is False,r)
    get('/drop/index.json',base64.b64encode(raw.replace('FRONT DOOR','XXXXX DOOR').encode()));mode('ok');pg.evaluate('ATLAS.plans.refresh()');v=pg.evaluate('ATLAS.plans.status()');check('a damaged file is refused',v['have']==0 and 'damaged' in (v['problem'] or {}).get('message',''),v['problem']);upload(t+'/out')
    mode('ok');pg.click('#fetch');pg.wait_for_function('self.planMap',timeout=20000);ok=until(lambda:pg.evaluate('ATLAS.plans.status().then(s=>s.have===s.need&&s.need>3&&!s.busy)'));v=pg.evaluate('ATLAS.plans.status()');check('the whole directory is on the tablet',ok,{k:v[k] for k in ['have','need','problem']})
    # everything off
    mode('portal');srv.shutdown();srv.server_close();pg.goto(url);pg.wait_for_selector('#plans');pg.click('#plans');pg.wait_for_function('self.planMap');pg.wait_for_timeout(400);v=pg.evaluate('planMap.state()');check('WEBSITE AND DRIVE OFF: the map opens',v['w']>0 and v['drawn']>0,v)
    if shots: pg.screenshot(path=shots+'/town-map.png')
    pg.fill('#q','10 main');pg.wait_for_selector('#found li');v=pg.inner_text('#found li:first-child');check('typing "10 main" finds it first','10 Main Street' in v and 'Company information on file' in v,v);pg.press('#q','Enter');pg.wait_for_selector('#card:not([hidden])');v=pg.inner_text('#card')
    want=['10 Main Street','BOX 9901','LIGHTWEIGHT WOOD','Knox Box','FRONT DOOR RIGHT SIDE. PANEL CODE 0000','SIDE D','1500+ GPM','500-999 GPM','OUT OF SERVICE','SAMPLE THREAD','Commercial','About 2,400 sq ft','Concrete block','1972','No officer has checked it','Mill floor plan','BOX 9901 FIRE BOX']
    check('the card has everything for that address',not [w for w in want if w.lower() not in v.lower()],{'missing':[w for w in want if w.lower() not in v.lower()]})
    o=[v.lower().index(w.lower()) for w in ['LIGHTWEIGHT WOOD','Mill floor plan','PANEL CODE','1500+ GPM','Commercial']];check('hazards come first, then plans, getting in, water, building',o==sorted(o),o)
    check('hydrant size reads as inches, not as code','5", 2.5" (2)' in v,'5", 2.5" (2)')
    if shots: pg.screenshot(path=shots+'/town-card.png')
    pg.click('#card .docs >> text="BOX 9901 FIRE BOX"');pg.wait_for_function('document.querySelector("#vimg").naturalWidth>500');v=pg.inner_text('#vpage');pg.click('#vnext');pg.wait_for_timeout(300);v2=pg.inner_text('#vpage');check('box card opens offline and turns pages',(v,v2)==('1 of 2','2 of 2'),(v,v2));k=pg.evaluate('document.querySelector("#vimg").style.transform');q=pg.locator('#vbox').bounding_box();pg.mouse.dblclick(q['x']+300,q['y']+300);pg.wait_for_timeout(200);check('double tap zooms in',pg.evaluate('document.querySelector("#vimg").style.transform')!=k,'zoomed')
    pg.click('#vclose')
    def go(q):
        pg.click('#clear') if pg.locator('#clear').is_visible() else None;pg.fill('#q',q);pg.wait_for_selector('#found:not([hidden])');return pg.inner_text('#found')
    v=[go(x).split('\n')[0] for x in ['7 rt 99','7 NJ-99','7 State Route 99','7 highway 99']];check('one road, four spellings, same answer',set(v)=={'7 State Highway 99'},v)
    pg.press('#q','Enter');v=pg.inner_text('#card');check('solar warning, and "1SS" is shown as written, not guessed','Solar Panel' in v and 'SHUTOFF SIDE B' in v and '1SS' in v and 'steel' not in v.lower() and 'stucco' not in v.lower(),[l for l in v.split('\n') if '1SS' in l or 'Solar' in l])
    go('11 main st');pg.press('#q','Enter');v=pg.inner_text('#card');check('a tax record for a different house number is not used','Frame' not in v and '1960' not in v and v.startswith('11 Main'),v[:40])
    go('sample tav');pg.press('#q','Enter');v=pg.inner_text('#card');check('a business name finds the archived preplan, dated and marked out of date','20 Main Street' in v and 'Bulk CO2 tank' in v and 'OUT OF DATE' in v and 'January 2, 2017' in v,v[:160])
    go('300 nowhere');pg.press('#q','Enter');v=pg.inner_text('#card');check('a marker at an address the state does not list is still found','Sample Field' in v,v[:120])
    go('1445 rt 99');n=pg.locator('#found li').count();pg.press('#q','Enter');v=pg.inner_text('#card');check('an address the state does not list is one place, with everything on it',n==1 and 'Sample Electric' in v and v.split('\n')[0]=='1445 State Highway 99' and 'Getting in' in v,(n,v[:90]))
    go('sample elec');pg.press('#q','Enter');v=pg.inner_text('#card');check('a business named only inside a Knox note can be found','Sample Electric' in v,v[:60])
    go('22 main');pg.press('#q','Enter');v=pg.inner_text('#card');check('an address a member typed in a note beats the map\'s guess','Typed Shop' in v.split('Getting in')[1][:80] if 'Getting in' in v else False,v[:90])
    go('40 main');pg.press('#q','Enter');v=pg.inner_text('#card');check('nine solar pins are one warning',pg.locator('#card .warn').count()==1 and '(9 pins)' in v,pg.inner_text('#card .warn'))
    go('7 rt 99');pg.press('#q','Enter');v=pg.inner_text('#card');want=['SAMPLE GAS','4 in use (listed: 1 diesel)','NJ DEP tank list, 2026-12','High-voltage line','230,000 volts','POSTED FOR WEIGHT','13 ft 5 in','inspected 4/2023','MM18'];check('public facts show with their source and date',not [w for w in want if w.lower() not in v.lower()],[w for w in want if w.lower() not in v.lower()]);check('a crossing from the wrong county, a good bridge and closed tanks are left out','999999X' not in v and 'GOOD ROAD' not in v.upper() and 'CLOSED TANKS' not in v,'left out')
    go('200 far');pg.press('#q','Enter');v=pg.inner_text('#card');check('flood zone and open water where there is no hydrant','FEMA zone AE, floodway' in v and 'Mill Pond' in v and '2.5 acres' in v and 'Nobody has checked depth' in v,[l for l in v.split('\n') if 'AE' in l or 'Pond' in l])
    go('5 main ct');n=pg.inner_text('#found');check('public facts alone never read as company information','Company information' not in n,n[:60])
    go('10 main');pg.press('#q','Enter');see={}
    for k in ['fire','alarm','crash','gas','brush','all']: pg.click(f'[data-call={k}]');see[k]=[x.inner_text() for x in pg.locator('#card h3').all()]
    v=see;ok=v['alarm'][0]=='Getting in' and 'Closest hydrant' in v['alarm'] and 'Landing zones' in v['crash'] and 'Getting in' not in v['crash'] and v['crash'].index('Landing zones')<v['crash'].index('Closest hydrant') and 'Landing zones' not in v['fire'] and v['brush'][0]=='Water without a hydrant' and len(v['all'])>=max(len(x) for x in v.values());check('each kind of call shows its own parts, in its own order',ok,v)
    go('10 main');pg.press('#q','Enter');v=pg.inner_text('#card').upper();w=v[v.index('\nWATER\n'):];check('a hydrant the fire department may not use says so, and is never the closest',"NOT FOR FIRE DEPARTMENT USE" in w and w.index('1500+ GPM')<w.index('NOT FOR FIRE'),[l for l in w.split('\n') if 'GPM' in l or 'NOT FOR' in l]);check('tanks and foam monitors are not counted as hydrants',not pg.evaluate("planBook.D.hydrants.some(h=>/EM-1|CIST/.test(h.t))") and pg.evaluate("planBook.D.items.filter(m=>m.kind==='Fill site').length")==1,'moved')
    v=go('20 main st sampleton');check('a town typed at the end without a comma still works','20 Main Street' in v.split('\n')[0],v[:50])
    pg.press('#q','Enter');pg.click('[data-call=fire]');go('20 main');pg.press('#q','Enter');check('the kind of call stays picked for the next address',pg.get_attribute('[data-call=fire]','aria-pressed')=='true','Fire');pg.click('[data-call=all]')
    v=go('9901');pg.press('#q','Enter');check('a box number opens its box card','FIRE BOX' in pg.inner_text('#card'),v[:60])
    v=go('zzz qqq');check('nothing found says so','Nothing found' in v,v)
    v=go('main');check('a street on its own asks for the house number','Type the house number' in v,v[:120])
    pg.click('#clear');pg.evaluate("(()=>{const h=planBook.D.hydrants.find(h=>h.t=='ST-1');planMap.go(h.x,h.y,1)})()");q=pg.evaluate("(()=>{const h=planBook.D.hydrants.find(h=>h.t=='ST-1');return planMap.spot(h.x,h.y)})()");m=pg.locator('#map').bounding_box();pg.mouse.click(m['x']+q[0],m['y']+q[1]);pg.wait_for_selector('#card:not([hidden])');v=pg.inner_text('#card');check('tapping a hydrant on the map opens it','ST-1' in v and 'This hydrant' in v and 'BEHIND FENCE' in v,v[:100])
    pg.click('#cardclose');n=lambda:pg.evaluate('planMap.state().drawn');a=n();pg.click('#alloff');z=n();check('"All off" clears the map in one tap',a>0 and z==0,(a,z));pg.click('#quick [data-layer=landing]');pg.evaluate('planMap.zoom(.1)');pg.wait_for_timeout(200);v=pg.evaluate("planMap.state().drawn");check('then one tap shows only the landing zones, ours and the FAA one',v==2,v);pg.click('#quick [data-layer=landing]');pg.click('#quick [data-layer=water]');v=n();check('or only the fill sites',v>=1,v)
    pg.click('#layers');pg.wait_for_selector('#layerbox:not([hidden])');k=pg.locator('#layerlist button').count();pg.click('#layersdone');check('everything else is under More',k>=10,k);pg.reload();pg.wait_for_function('self.planMap');v=pg.locator('#quick [data-layer][aria-pressed=true]').count();check('the filter is remembered',v==1,v);pg.click('#alloff');pg.click('#alloff')
    pg.click('#where');pg.wait_for_selector('#card:not([hidden])');v=pg.inner_text('#card');want=['My location','On or near Main Street','Between State Highway 99 (','and First Street (','Position good to about 39 ft','N40°36.61','W74°53.39','Closest address: 7 Main Street','BOX 9901','1500+ GPM','Landing zones','SAMPLE HOSPITAL','FAA ID ZZ99'];check('MY LOCATION brings up road, cross streets, box, hydrants and landing zones',not [w for w in want if w.lower() not in v.lower()],[w for w in want if w.lower() not in v.lower()] or v[:330]);pg.click('[data-call=crash]');v=pg.inner_text('#card');check('it works with the kind of call too','My location' in v and 'and First Street' in v and 'Rescue' not in v,v[:60]);pg.click('[data-call=all]');pg.click('#closest');v=pg.inner_text('#card');check('one more tap opens the closest address, cross streets included',v.startswith('7 Main Street') and 'and First Street' in v,v[:120])
    c.set_geolocation({'latitude':41.5,'longitude':-74.0,'accuracy':12});pg.click('#cardclose');pg.click('#where');pg.wait_for_selector('#note:not([hidden])');pg.wait_for_timeout(600);v=pg.inner_text('#note');check('far away, it says so and shows nothing wrong','outside the area' in v,v)
    wide=[]
    for w,h in [(800,1280),(1280,800),(960,540),(360,740),(820,1180)]:
        pg.set_viewport_size({'width':w,'height':h});go('10 main');pg.press('#q','Enter');pg.wait_for_timeout(150);wide.append(pg.evaluate('[document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight,document.querySelector("#card").scrollWidth-document.querySelector("#card").clientWidth]'));small=pg.evaluate("[...document.querySelectorAll('button,a')].filter(e=>e.offsetParent&&e.getBoundingClientRect().height<44).map(e=>e.id||e.textContent)");wide[-1].append(small)
        if shots: pg.screenshot(path=f'{shots}/town-{w}.png')
    check('fits five screen sizes, and every button is big enough for gloves',all(max(x[:3])<=0 and not x[3] for x in wide),wide)
    # only what we have, business names, power
    pg.set_viewport_size({'width':800,'height':1280});seen=''
    for x in ['200 far','11 main st','7 rt 99','5 main ct','300 nowhere','10 main']: go(x);pg.press('#q','Enter');seen+=pg.inner_text('#card')
    bad=[w for w in ['not known','missing','No hydrant','does not mean','probably'] if w.lower() in seen.lower()];check('ONLY WHAT WE HAVE: no card talks about data that is not there',not bad and pg.locator('#layerlist [data-layer=gaps]').count()==0 and 'systems' not in I and 'w' not in I['places'],bad or 'nothing');v=pg.inner_text('#card');check('a business name shows once, with unit, phone and source','Sample Coffee' in v and v.count('Sample Coffee')==2 and 'Unit 4' in v and '908-555-0111' in v and 'Overture' in v,[l for l in v.split('\n') if 'Coffee' in l])
    n=pg.evaluate("planBook.D.names.map(r=>r[1])");check('closed, doubtful and home businesses are left out',sorted(n)==['Plaza Shoes','Sample Coffee'],n);v=go('plaza sho');pg.press('#q','Enter');v=pg.inner_text('#card');check('a business with no matching address is found, and says the pin may be off','Plaza Shoes' in v and 'may be off' in v,v[:60]);v=go('sample coffee');check('a business name finds its address','10 Main Street' in v,v[:60])
    go('7 rt 99');pg.press('#q','Enter');v=pg.inner_text('#card');check('substation, exit and chemicals show, small generators do not',all(w in v for w in ['Electric substation','Stay out until JCP&L','Exit 99','Interstate 999','SAMPLE PLATING','EPA list']) and 'SMALL SHOP' not in v,[l for l in v.split('\n') if 'ubstation' in l or 'Exit' in l or 'PLATING' in l])
    pg.click('#cardclose')
    # add to the map, with everything off
    pg.evaluate("(()=>{const P=planBook.D.places,j=planBook.door('200 Far Road');planMap.go(P.x[j]+20,P.y[j],2)})()");pg.click('#add');pg.wait_for_selector('#adder:not([hidden])')
    if shots: pg.screenshot(path=shots+'/town-add.png')
    pg.click('#addhere');pg.wait_for_selector('#addkind');off=pg.is_disabled('#addsave');pg.click('#addkind [data-kind="Hydrant"]');pg.click('#addcap >> text="Green"');pg.fill('#addnote','Behind the hedge');pg.fill('#addwho','Lt. Sample')
    from PIL import Image;Image.new('RGB',(900,600),(90,120,60)).save(t+'/pin.jpg');pg.set_input_files('.shots label:nth-child(2) input',t+'/pin.jpg')
    if shots: pg.screenshot(path=shots+'/town-addform.png')
    pg.click('#addsave');pg.wait_for_function("document.querySelector('#card').innerText.includes('Behind the hedge')");v=pg.inner_text('#card');check('ADD TO MAP with no signal: the hydrant is on the map at once, marked not checked',off and '1000-1499 GPM' in v and 'Added by Lt. Sample' in v and 'Not checked yet' in v,[l for l in v.split('\n') if 'GPM by' in l or 'Added' in l]);go('200 far');pg.press('#q','Enter');v=pg.inner_text('#card');check('the address now shows it as the closest hydrant','GPM by cap color' in v,[l for l in v.split('\n') if 'GPM by' in l])
    pg.evaluate("planMap.go(planBook.D.places.x[0],planBook.D.places.y[0],2)");pg.click('#cardclose');pg.click('#add');c.set_geolocation({'latitude':40.6101,'longitude':-74.8901,'accuracy':5});pg.click('#addme');pg.wait_for_function("planMap.state().m>2.1");pg.click('#addhere');pg.click('#addkind [data-kind="Knox Box"]');pg.fill('#addnote','=1+1 side C');pg.click('#addsave');pg.wait_for_function("document.querySelector('#card').innerText.includes('side C')");v=pg.inner_text('#card');check('a Knox box added by GPS joins the address it stands at','Main Street' in v.split('\n')[0] and 'Getting in' in v,v.split('\n')[0])
    pg.reload();pg.wait_for_function('self.planMap');v=pg.evaluate("planBook.pinned().length");check('both are still there after closing the app with no signal',v==2,v)
    # from a report to the preplan and back
    pg.set_viewport_size({'width':800,'height':1280});pg.click('#home');pg.wait_for_selector('#reports');pg.click('#reports');pg.click('#new');pg.wait_for_selector('#one:not([hidden])');a=pg.is_visible('#preplan');pg.fill('#address','10 Main Street, Sampleton');pg.click('#tabs [data-step=typestep]');pg.click('#types >> text="Fire / Smoke Alarm"');pg.wait_for_timeout(300);pg.click('#tabs [data-step=call]');pg.click('#preplan');pg.wait_for_function('self.planMap');pg.wait_for_selector('#card:not([hidden])');v=pg.inner_text('#card');check('Field Notes opens the preplan for its address, set to the kind of call',not a and v.startswith('10 Main Street') and pg.get_attribute('[data-call=alarm]','aria-pressed')=='true',v[:60]);pg.click('#backnotes');pg.wait_for_selector('#one:not([hidden])');v=pg.input_value('#address');check('and back to the same report, nothing lost',v=='10 Main Street, Sampleton',v);pg.click('#one .home');pg.wait_for_selector('#plans');pg.click('#plans');pg.wait_for_function('self.planMap')
    # an update, then a lost tablet
    srv=http.server.ThreadingHTTPServer(('127.0.0.1',srv.server_address[1]),functools.partial(H,directory=t+'/src/app'));srv.daemon_threads=True;threading.Thread(target=srv.serve_forever,daemon=True).start();mode('ok')
    d=json.load(open(t+'/iar.json'));d['markers'][0]['html']=d['markers'][0]['html'].replace('FRONT DOOR','BACK DOOR');json.dump(d,open(t+'/iar.json','w'));build(t+'/out2');upload(t+'/out2');before=peek()['posts'];pg.evaluate('ATLAS.plans.refresh()');n=peek()['posts']-before;pg.goto(url+'plans.html');pg.wait_for_function('self.planMap');go('10 main');pg.press('#q','Enter');v=pg.inner_text('#card');check('an update arrives, and only the changed files are sent again','BACK DOOR' in v and n<=3,f'{n} requests')
    ok=until(lambda:len(json.loads(get('/pins')))==3);G2=json.loads(get('/pins'));h=G2[0] if G2 else [];L=[dict(zip(h,r)) for r in G2[1:]];check('back on Wi-Fi: both pins are lines in the company sheet, with the photo and a map link',ok and [r['What'] for r in L]==['Hydrant','Knox Box'] and 'drive.google.com' in L[0]['Photo'] and L[0]['Map link'].startswith('https://www.google.com/maps?q=40.63') and L[1]['Position'].startswith('Tablet GPS') and L[1]['Note']=='=1+1 side C',L)
    c2=b.new_context();q2=c2.new_page();q2.goto(url+'uploads.html');q2.fill('#tablet','TEST-B');q2.fill('#code',peek()['code']);q2.click('#setup > button');q2.wait_for_selector('#setup',state='hidden');q2.evaluate('ATLAS.plans.refresh()');v=q2.evaluate('ATLAS.pins.list()');check('a second tablet gets them too',len(v)==2 and v[0]['kind']=='Hydrant' and v[0]['flow'].startswith('1000'),[(x['kind'],x['tablet']) for x in v])
    r=ask({'do':'pin','key':'made-up','id':'0'*8+'-0000-4000-8000-'+'0'*12,'pin':{'kind':'Hydrant','lat':40.6,'lng':-74.9}});check('a stranger cannot add a pin',r['ok'] is False,r['why'])
    k2=q2.evaluate("new Promise(ok=>{indexedDB.open('atlas46-sync').onsuccess=e=>{e.target.result.transaction('config').objectStore('config').get('link').onsuccess=q=>ok(q.target.result.key)}})");ask({'do':'pin','key':k2,'id':L[0]['Pin ID'],'pin':{'gone':True}});v=json.loads(get('/pins'))[1][0];check('one tablet cannot take off another tablet\'s pin',v=='',repr(v))
    get('/pinstatus/1/Checked');pg.evaluate('ATLAS.plans.refresh()');go('200 far');pg.press('#q','Enter');until(lambda:pg.evaluate("planBook.pinned().some(m=>m.checked)"));go('200 far');pg.press('#q','Enter');v=pg.inner_text('#card');check('marked Checked in the sheet: the tablet says Checked','Checked.' in v and 'Not checked yet' not in v,[l for l in v.split('\n') if 'Added by' in l])
    pg.evaluate("(()=>{const m=planBook.pinned().find(m=>m.kind==='Knox Box'),P=planBook.D.places;document.querySelector('#q').value=planBook.address(m.p)})()");pg.dispatch_event('#q','input');pg.press('#q','Enter');pg.click('[data-pin]');pg.click('[data-pin]');until(lambda:json.loads(get('/pins'))[2][0]=='Remove');v=(json.loads(get('/pins'))[2][0],pg.evaluate("planBook.pinned().length"));q2.evaluate('ATLAS.plans.refresh()');n=q2.evaluate('ATLAS.pins.list().then(l=>l.length)');check('taken off by its own tablet: gone everywhere, its line kept and marked Remove',v==('Remove',1) and n==1,(v,n))
    get('/sweep');c2.close()
    mode('portal');pg.evaluate('ATLAS.plans.refresh()');v=pg.evaluate('ATLAS.plans.status()');check('a Wi-Fi sign-in page cannot wipe the preplans',v['have']==v['need']>3,(v['have'],v['need']));mode('ok')
    get('/block');pg.evaluate('ATLAS.plans.refresh()');n=pg.evaluate("new Promise(ok=>{indexedDB.open('atlas46-plans').onsuccess=e=>{e.target.result.transaction('files').objectStore('files').count().onsuccess=q=>ok(q.target.result)}})");pg.goto(url+'plans.html');pg.wait_for_selector('#empty:not([hidden])');check('a lost tablet that was blocked loses every preplan',n==0,f'{n} files left')
    v=json.loads(get('/check'));check('the receiver self-check covers preplans',any('OK' in x and 'Preplans' in x for x in v) and any('OK' in x and 'Map additions: 2 pins' in x for x in v),[x for x in v if 'Preplans' in x or 'additions' in x])
    b.close()
errs=[e for e in errs if 'access control checks' not in e] # the iPad engine says this when a page closes while a request is still going out
check('no script errors',not errs,errs);g.kill();print('RESULT:','ALL PASSED' if not fails else f'{fails} FAILED');sys.exit(bool(fails))
