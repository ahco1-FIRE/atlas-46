"""Reports test. Writes a full report with no internet, kills the app, reconnects, and reads the finished PDF out of the (stand-in) Drive.
Run: python3 tests/reports.py"""
import base64,functools,http.server,json,os,re,shutil,signal,subprocess,sys,tempfile,threading,time,urllib.request
from playwright.sync_api import sync_playwright
root=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..');t=tempfile.mkdtemp();fails=0;shots=os.environ.get('SHOTS')
def check(n,ok,saw):
    global fails;fails+=not ok;print('PASS' if ok else 'FAIL',n,'| saw:',saw)
g=None
def google(port=0):
    global g;g=subprocess.Popen(['node',root+'/tests/fake-google.mjs',str(port)],stdout=subprocess.PIPE,text=True);return int(g.stdout.readline())
gp=google();G=f'http://127.0.0.1:{gp}'
op=urllib.request.build_opener(urllib.request.ProxyHandler({}));get=lambda p:op.open(G+p,data=b'').read()
peek=lambda:json.loads(get('/peek'));mode=lambda m:get('/mode/'+m)
shutil.copytree(root,t+'/src',ignore=shutil.ignore_patterns('.git'));js=t+'/src/app/sync.js';s=open(js).read()
s,n=re.subn(r"const RECEIVER = '.*?';",f"const RECEIVER = '{G}/exec';",s);assert n==1;s=s.replace("30000);\n  }","3000);\n  }");open(js,'w').write(s)
subprocess.run(['node',t+'/src/tools/build.mjs'],check=True,capture_output=True)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
    def copyfile(s,a,b):
        try: super().copyfile(a,b)
        except (BrokenPipeError,ConnectionResetError): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=t+'/src/app'));srv.daemon_threads=True;threading.Thread(target=srv.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{srv.server_address[1]}/'
png=open(root+'/app/icons/icon-512.png','rb').read()
errs=[]
def opened(p,prof,offline,page='uploads.html',gps=None):
    c=p.chromium.launch_persistent_context(f'{t}/{prof}',viewport={'width':800,'height':1280},args=['--remote-debugging-port=0'],permissions=['geolocation'] if gps else [],geolocation=gps);c.set_offline(offline)
    pg=c.new_page();pg.on('pageerror',lambda e:errs.append(str(e)));pg.goto(url+page);return c,pg
def count(pg,want,sec=12,sel='#wait .value'):
    for _ in range(sec*5):
        v=pg.inner_text(sel)
        if v.split(' ')[0]==str(want): return v
        pg.wait_for_timeout(200)
    return v
def saveone(pg,txt,photo=False):
    pg.evaluate('location.hash="test"');pg.wait_for_selector('#entry:not([hidden])')
    pg.fill('#by','Lt. Test');pg.fill('#text',txt)
    if photo: pg.set_input_files('#photo',root+'/app/icons/icon-512.png')
    pg.click('#entry button');pg.wait_for_function('document.querySelector("#savemsg").textContent.startsWith("Saved")&&document.querySelector("#text").value===""')
def kill(prof):
    subprocess.run(['pkill','-9','-f',f'{t}/{prof}']);time.sleep(1)
def link(pg,name,code=None):
    pg.fill('#tablet',name);pg.fill('#code',code or peek()['code']);pg.click('#setup button')

def pdf(f):
    open(t+'/r.pdf','wb').write(base64.b64decode(f['b64']));return subprocess.run(['pdftotext','-layout',t+'/r.pdf','-'],capture_output=True,text=True).stdout
def files(): return {(f['folder'],f['name']):f for f in peek()['files']}
def shot(pg,n):
    if shots: pg.screenshot(path=f'{shots}/{n}.png',full_page=True)
def note(pg,x): pg.click('#addnote');pg.fill('#note',x);pg.click('#noteform button');pg.wait_for_selector('#noteform',state='hidden')
def done(pg): pg.click('#one .back');pg.wait_for_selector('#all:not([hidden])')
def waiting(pg,n,sec=25):
    for _ in range(sec*5):
        v=pg.evaluate('ATLAS.status().then(s=>s.waiting)');d=pg.evaluate('db("reports","readonly",s=>s.getAll()).then(a=>a.filter(r=>r.dirty).length)')
        if v==n and d==0: return v
        pg.wait_for_timeout(200)
    return f'{v} waiting, {d} unfinished'
with sync_playwright() as p:
    here={'latitude':40.6401,'longitude':-74.8902,'accuracy':6}
    c,pg=opened(p,'A',False,'',here);pg.wait_for_selector('#saved[data-state=good]');pg.click('#uploads');link(pg,'Test Tablet');pg.wait_for_selector('#setup',state='hidden');check('test form stays hidden from officers',not pg.is_visible('#entry'),'hidden')
    pg.goto(url);c.set_offline(True);pg.click('#reports');pg.click('#new');pg.wait_for_selector('#one:not([hidden])')
    pg.fill('#by','Lt. Test');note(pg,'Car into pole. Driver’s side damage – wires down 🔥.')
    pg.set_input_files('#camera',root+'/app/icons/icon-512.png');pg.wait_for_selector('#labels:not([hidden])');pg.click('#chips >> text="Side B"');pg.click('#chips >> text="Side A"');pg.fill('#phototext','Pole is cracked at the base');pg.click('#photogps');pg.wait_for_function('document.querySelector("#photogps").textContent.startsWith("Remove")');pg.wait_for_timeout(900);check('GPS added to a photo only when tapped','40.640100' in pg.inner_text('#items'),pg.inner_text('#photofix'));shot(pg,'r-label')
    pg.set_input_files('#photo',[root+'/app/icons/icon-192.png',root+'/app/icons/icon-512.png']);pg.wait_for_selector('text=2 photos saved');pg.click('#chips >> text="Vehicle"');pg.click('#chips >> text="Vehicle"');pg.click('#photogps');pg.wait_for_function('document.querySelector("#photogps").textContent.startsWith("Remove")');pg.click('#photogps');pg.wait_for_function('document.querySelector("#photogps").textContent.startsWith("Add")');pg.click('#labeldone')
    pg.set_input_files('#camera',root+'/app/icons/icon-192.png');pg.wait_for_selector('text=Photo 4 saved');pg.fill('#phototext','typed then walked away');pg.click('#addplace');pg.wait_for_timeout(250);check('photo note is kept at once when moving on','typed then walked away' in pg.inner_text('#items'),'shown')
    pg.click('#addplace');pg.wait_for_function('document.querySelector("#fix").textContent.includes("20 ft")');shot(pg,'r-gps');pg.fill('#placename','Hydrant, 12 Main St');pg.click('#placeform button');pg.wait_for_selector('#placeform',state='hidden')
    note(pg,'Second note');pg.wait_for_timeout(300);shot(pg,'r-report');v=pg.locator('#items li').count();check('NO INTERNET: 2 notes, 4 photos, 1 location on screen',v==7,v)
    pg.click('#addnote');pg.fill('#note','note never saved by tapping');pg.wait_for_timeout(1200);kill('A')
    try: c.close()
    except Exception: pass
    c,pg=opened(p,'A',True,'reports.html',here);pg.wait_for_selector('#list li');v=pg.inner_text('#list');check('app killed mid-note, reopened offline: report is there with 8 items','No case number yet' in v and '8 items' in v,v)
    v=waiting(pg,5);check('5 things waiting (4 photos and the finished report)',v==5,v);check('nothing in Drive yet',not peek()['files'],0);shot(pg,'r-list')
    c.set_offline(False);v=waiting(pg,0);f=files();fo={k[0] for k in f};check('RECONNECTED: everything arrives in one folder',v==0 and len(fo)==1 and list(fo)[0].startswith('NO NUMBER') and len(f)==5,sorted(f))
    x=pdf([v for k,v in f.items() if k[1]=='Report.pdf'][0]);check('finished report reads in order',[x.find(k) for k in ['not assigned yet','Lt. Test','Note 1','Photo 1: Side A','Pole is cracked at the base','Photo 2\n','Photo 3\n','Photo 4','typed then walked away','Location 1: Hydrant, 12 Main St','Second note','note never saved']]==sorted(x.find(k) for k in ['not assigned yet','Lt. Test','Note 1','Photo 1: Side A','Pole is cracked at the base','Photo 2\n','Photo 3\n','Photo 4','typed then walked away','Location 1: Hydrant, 12 Main St','Second note','note never saved']) and x.find('Pole is')>0 and x.find('Photo 2\n')>0 and x.find('typed then')>0,x)
    n=x.count('40.640100');check('report has GPS on the one photo that asked for it, and on the marker',n==2,n)
    check('curly quotes and dashes come out readable',"Driver's side damage - wires down ?." in x,"Driver's side damage - wires down ?.")
    if shots: subprocess.run(['pdftoppm','-r','60','-png',t+'/r.pdf',shots+'/pdf'])
    # number added later
    pg.click('#list a');pg.fill('#number','26/1234');done(pg);v=waiting(pg,0);f=files();fo={k[0] for k in f};check('case number added later: same folder is renamed, still one report',len(fo)==1 and list(fo)[0].startswith('26-1234 ') and len(f)==5,sorted(f))
    x=pdf([v for k,v in f.items() if k[1]=='Report.pdf'][0]);check('number is in the report','Case number: 26/1234' in x,x.split('\n')[3:7])
    # edit and email, offline
    c.set_offline(True);pg.click('#list a');pg.click('#one > details > summary');pg.fill('#to','me@gmail.com');pg.click('#mailform button');pg.wait_for_function('document.querySelector("#mailmsg").textContent.includes("company")');check('email to a personal address is refused',True,pg.inner_text('#mailmsg'))
    pg.locator('#items button:has-text("Edit")').first.click();pg.fill('#note','CORRECTED first note');pg.click('#noteform button');pg.wait_for_selector('#noteform',state='hidden')
    b=pg.locator('#items li').nth(2).locator('button:has-text("Remove")');b.click();pg.locator('text="Tap again"').click();pg.wait_for_timeout(500)
    pg.fill('#to','me@ahco1.com');pg.click('#mailform button');pg.wait_for_function('document.querySelector("#mailmsg").textContent.startsWith("Set to send")');check('no email leaves while offline',not peek()['mails'],0)
    mode('lostanswer');c.set_offline(False);pg.wait_for_timeout(5000);mode('ok');v=waiting(pg,0);m=peek()['mails'];f=files();check('email goes out once with the report attached, even when the answer is lost',v==0 and len(m)==1 and m[0]['to']=='me@ahco1.com' and m[0]['attached'][0].startswith('26-1234'),m)
    x=pdf([v for k,v in f.items() if k[1]=='Report.pdf'][0]);check('Drive has the corrected report, not a second copy','CORRECTED first note' in x and 'Car into pole' not in x and 'Photo 2' not in x and 'Photo 3' in x and len(f)==5,sorted(f))
    done(pg);pg.click('#new');pg.wait_for_selector('#one:not([hidden])');done(pg);pg.wait_for_timeout(500);v=pg.locator('#list li').count();check('an empty report is thrown away',v==1,v)
    # the streamlined screen
    HAZ='Hazardous Situation|Hazardous Materials|Gas Leak / Gas Odor';MVC='Hazardous Situation|Hazard Non-Chemical|Motor Vehicle Collision';HURT='Medical|Injury / Trauma|Motor Vehicle Collision'
    def pick(q,x): pg.locator(f'.q[data-id={q}] button',has_text=re.compile('^'+re.escape(x))).first.click();pg.wait_for_timeout(80)
    def fill(q,x): pg.fill(f'.q[data-id={q}] >> css=input,textarea',x);pg.wait_for_timeout(500)
    ids=lambda:pg.evaluate('[...document.querySelectorAll(".q")].map(e=>e.dataset.id)')
    rows=lambda:pg.evaluate('[...document.querySelectorAll("#groups > details")].map(e=>e.dataset.name)')
    def row(x): pg.click(f'#groups > details[data-name="{x}"] > summary');pg.wait_for_selector(f'#groups > details[data-name="{x}"][open]')
    c.set_offline(True);pg.click('#new');pg.wait_for_selector('#one:not([hidden])');shot(pg,'q-new');check('new call shows only: type of call, what we did, mutual aid',ids()==['actions','aid'] and pg.is_visible('#type0'),ids())
    pg.select_option('#type0',HAZ);pg.wait_for_timeout(200);check('picking gas leak adds no more questions to the main screen',ids()==['actions','aid'],ids());check('it adds one folded row for the hazard, none for fire, vehicles or medical',rows()[0]=='The hazard' and not {'The fire','Vehicles','Medical'}&set(rows()),rows())
    [pick('actions',x) for x in ['Establish Incident Command','Investigation','Atmospheric Monitoring','Remove Hazard','Positive Pressure']];pick('aid','Aid Received');fill('aiddept','Clinton Fire');shot(pg,'q-gas');done(pg);c.set_offline(False);waiting(pg,0)
    x=pdf([f for k,f in files().items() if k[1]=='Report.pdf' and 'NO NUMBER' in k[0]][-1]);check('main screen alone makes a usable report, and lists what is left for the station','Gas Leak' in x and 'Clinton Fire' in x and 'Still needed for the RMS' in x and 'Disposition' in x,x)
    c.set_offline(True);pg.click('#list li >> nth=0 >> a');pg.wait_for_selector('#one:not([hidden])');row('The hazard');i=ids();pick('released','Yes');check('saying it leaked opens the follow-up questions','chemical' in ids() and 'chemical' not in i,[x for x in ids() if x not in i]);pick('chemical','Natural gas');fill('evacuated','0');pick('disposition','Released to Property Owner');shot(pg,'q-open')
    row('Address and building');check('only one row is open at a time',pg.locator('#groups > details[open]').count()==1,1);fill('address','1 Example Road, Clinton Twp');pick('use','Multi-Family Low');pick('inuse','Yes');pick('intended','Yes')
    row('People and other agencies');pick('people','Yes');pick('nonfd','EMS');pick('nonfd','Law enforcement');pick('aidtype','Mutual / automatic aid in support')
    row('What happened');pg.fill('.q[data-id=outcome] textarea','Small leak at the stove.');row('People and other agencies');row('What happened');v=pg.input_value('.q[data-id=outcome] textarea');check('half-typed answer is kept when another row is opened at once',v=='Small leak at the stove.',v);kill('A')
    try: c.close()
    except Exception: pass
    c,pg=opened(p,'A',True,'reports.html',here);pg.wait_for_selector('#list li');v=pg.inner_text('#list li >> nth=0');check('call list shows the type of call','Gas Leak' in v,v);pg.click('#list li >> nth=0 >> a');pg.wait_for_selector('#one:not([hidden])');row('Address and building');v=pg.input_value('.q[data-id=address] input');check('answers survive the app being killed',v.startswith('1 Example') and pg.input_value('#type0')==HAZ,v)
    done(pg);c.set_offline(False);waiting(pg,0)
    x=pdf([f for k,f in files().items() if k[1]=='Report.pdf' and 'NO NUMBER' in k[0]][-1]);want=['Incident Primary Type: Hazardous Situation / Hazardous Materials / Gas Leak / Gas Odor','1 Example Road','Hazardous Situation Mitigation / Atmospheric Monitoring (Interior)','Ventilation / Positive Pressure','Residential / Multi-Family Lowrise Dwelling (<=4 Stories)','Released to Property Owner','Natural gas','Law enforcement','Aid Received','Outcome Narrative','not the official report'];check('full report uses the RMS box names and wording, nothing left over',all(w in x for w in want) and 'Still needed' not in x,[w for w in want if w not in x] or x)
    if shots: subprocess.run(['pdftoppm','-r','60','-png',t+'/r.pdf',shots+'/qpdf'])
    pg.click('#new');pg.wait_for_selector('#one:not([hidden])');pg.select_option('#type0',MVC);pg.wait_for_timeout(200);check('crash: Vehicles is the first optional row',rows()[0]=='Vehicles' and ids()==['actions','aid'],rows());row('Vehicles');fill('vehicle1','ABC123 blue Honda');shot(pg,'q-crash')
    pg.click('.link');pg.select_option('#type1',HURT);pg.wait_for_timeout(200);check('adding a second type, injuries, adds a Medical row and keeps the vehicle','Medical' in rows() and pg.input_value('.q[data-id=vehicle1] input')=='ABC123 blue Honda',rows())
    pg.select_option('#type1','');pg.wait_for_timeout(200);check('taking it off removes the row','Medical' not in rows(),rows());done(pg)
    pg.click('#new');pg.wait_for_selector('#one:not([hidden])');pg.select_option('#type0','No Emergency|Cancelled');pg.wait_for_timeout(200);pick('actions','Establish') if 0 else pick('actions','Cancelled');v=[pg.locator('.q[data-id=actions] button').count(),rows()];check('canceled call is almost nothing',v[0]<=4 and len(v[1])==3,v);done(pg)
    pg.click('#new');pg.wait_for_selector('#one:not([hidden])');done(pg);n=pg.locator('#list li').count();check('opening and leaving a new call still leaves nothing behind',n==4,n);waiting(pg,0)
    pg.evaluate('db("reports","readwrite",s=>{const q=s.getAll();q.onsuccess=()=>q.result.forEach(r=>{if(!r.number)s.delete(r.id)})}).then(()=>1)');pg.reload();pg.wait_for_selector('#list li');base=len(files())
    # who was there. Made-up people only: this file is public.
    staff=[['46-901','Pat Example'],['46-902','Sam Sample'],['46-903','Lee O\u2019Test'],['J99','Kim Junior'],['','']]+[[f'46-{n}',f'Member {n}'] for n in range(910,950)]
    op.open(G+'/people',data=json.dumps(staff).encode()).read();n=pg.evaluate('ATLAS.roster().then(a=>a.length)');check('member list is empty until the tablet asks for it',n==0,n)
    ask='(async()=>{const d=await new Promise(o=>{const r=indexedDB.open("atlas46-sync",1);r.onsuccess=()=>o(r.result)});const t=d.transaction("config","readwrite");t.objectStore("config").delete("rosterTried");await new Promise(o=>t.oncomplete=o);d.close();await ATLAS.upload();return (await ATLAS.roster()).length})()'
    n=pg.evaluate(ask);check('linked tablet gets the member list, blank rows dropped',n==44,n)
    raw=json.loads(op.open(G+'/exec',data=json.dumps({'do':'roster','key':'wrong'}).encode()).read());check('a tablet that is not linked gets no names','list' not in raw and raw['why']=='key',raw)
    c.set_offline(True);pg.click('#new');pg.wait_for_selector('#one:not([hidden])');crew='#crew > details > summary'
    v=pg.evaluate('document.querySelector("#crew").innerText');check('main screen has one folded row for it','Who was there' in v and not pg.locator('#people').count(),v);pg.click(crew)
    P=lambda x:(pg.locator('#people button',has_text=x).first.click(),pg.wait_for_timeout(120));U=lambda x:(pg.click(f'#units [data-unit="{x}"]'),pg.wait_for_timeout(120));F=lambda f,x:(pg.fill('#find',f),P(x))
    names=lambda:pg.evaluate('[...document.querySelectorAll("#people button")].map(b=>b.innerText.replace("\\n"," / "))');on=lambda u:pg.evaluate('u=>[...document.querySelectorAll(`[data-on="${u}"] button`)].map(b=>b.innerText)',u)
    shot(pg,'w-start');v=names();check('starts with a search box and See all, no long list, no units yet',v==['See all'] and not pg.locator('#units').count(),v)
    pg.fill('#find','901');v=names();check('NO INTERNET: line number finds the person',v[0]=='46-901 Pat Example',v);P('Pat');F('sam','Sam');F('910','910')
    un=pg.evaluate('[...document.querySelectorAll("[data-unit]")].map(b=>b.dataset.unit)');check('units are the company codes',un==['Station 46']+'B46 C46 CAR461 CAR462 CAR463 DC46 E461 E462 GAT46 PT46 S46 TL46 TRL463 U46'.split(),un)
    v=pg.inner_text('#crew');check('three people picked: it asks where they were and flags them','these 3 people' in v and '3 need a unit' in v,pg.inner_text(crew));shot(pg,'w-picked');U('E461');v=on('E461');check('one tap on a unit assigns all three',len(v)==3 and pg.inner_text(crew).endswith('3 people') and not pg.locator('#units').count(),v)
    F('test','Lee');F('911','911');U('S46');check('second unit on the same call',len(on('S46'))==2 and len(on('E461'))==3,[on('E461'),on('S46')])
    F('912','912');pg.fill('#find','Visiting Chief');P('Add');U('Station 46');v=on('Station 46');check('station group works, and someone not on the list can be typed in','Visiting Chief' in v and len(v)==2,v)
    pg.fill('#find','pat');v=names();check('it says where a person already is',v[0]=='46-901 Pat Example / Now on E461',v);P('Pat');U('S46');v=[on('E461'),on('S46')];check('moving someone: on the new unit only, never counted twice',len(v[0])==2 and '46-901 Pat Example' in v[1] and '7 people' in pg.inner_text(crew),v)
    pg.click('[data-on="E461"] >> text=910');pg.wait_for_timeout(150);P('910');v=on('E461');check('tap a name twice to remove',v==['46-902 Sam Sample'] and '6 people' in pg.inner_text(crew),v)
    F('913','913');shot(pg,'w-full');pg.click(crew);v=pg.inner_text(crew);check('closing the row with someone unassigned keeps them and says so','1 needs a unit' in v,v);kill('A')
    try: c.close()
    except Exception: pass
    c,pg=opened(p,'A',True,'reports.html',here);pg.wait_for_selector('#list li');pg.click('#list li >> nth=0 >> a');pg.wait_for_selector('#one:not([hidden])');v=pg.inner_text(crew);check('people survive the app being killed, still flagged','1 needs a unit' in v,v)
    done(pg);pg.click('#new');pg.wait_for_selector('#one:not([hidden])');pg.click(crew);v=names();check('next call offers the people picked lately, one tap each, newest first',v[0]=='46-913 Member 913' and '46-901 Pat Example' in v and len(v) in (7,8) and 'Visiting Chief' not in v,v)
    pg.click('#people >> text="See all"');v=len(names());check('See all shows everyone',v==45,v);P('Member 920');P('Member 920');pg.wait_for_timeout(200);done(pg);v=pg.locator('#list li').count();check('picked and unpicked: the empty call is thrown away',v==2,v)
    c.set_offline(False);waiting(pg,0);x=pdf([f for k,f in files().items() if k[1]=='Report.pdf' and 'NO NUMBER' in k[0]][-1]);check('finished report lists people by unit',all(w in x for w in ['Who was there','Not assigned to a unit yet: 1','Station 46 (46FIRE in the RMS, not on an apparatus): 2','E461: 1','S46: 3',"46-903 Lee O'Test",'Visiting Chief']) and x.count('Pat Example')==1,x)
    check('someone without a unit is flagged at the top of the report','Check who was there' in x and '1 person needs a unit or Station 46' in x and 'Nobody is listed' not in x,x[:500])
    v=pg.evaluate('''[{by:'Lt. Pat Example',crew:[{who:'46-901 Pat Example',unit:'E461'}]},{by:'Pat Example',crew:[{who:'46-902 Sam Sample',unit:'E461'}]},{by:'Example',crew:[{who:'46-901 Pat Example III',unit:'E461'}]},{by:'Pat Example Jr.',crew:[{who:'Example, Pat',unit:'S46'}]},{by:'',crew:[{who:'46-902 Sam Sample',unit:'E461'}]},{by:'46-901',crew:[{who:'46-902 Sam Sample',unit:'E461'}]},{by:'Pat Example',crew:[]},{by:'Pat'}].map(crewGaps).map(g=>g.length)''');check('writer left off is caught; writer listed, blank or a number is not a false alarm',v==[0,1,0,0,0,0,1,1],v)
    pg.click('#new');pg.wait_for_selector('#one:not([hidden])');pg.fill('#number','26/NOBODY');pg.wait_for_timeout(200);v=pg.inner_text('#crew');done(pg);waiting(pg,0);v2=pg.inner_text('#list li >> nth=0');y=pdf([f for k,f in files().items() if k[1]=='Report.pdf' and 'NOBODY' in k[0]][-1]);check('a call with nobody on it says so in the list and at the top of the report, not on the call screen','Nobody' not in v and 'Nobody listed yet' in v2 and 'Nobody is listed on this call yet' in y,[v,v2,y[:400]])
    pg.evaluate('db("reports","readwrite",s=>{const q=s.getAll();q.onsuccess=()=>q.result.forEach(r=>{if(r.number=="26/NOBODY")s.delete(r.id)})}).then(()=>1)');pg.reload();pg.wait_for_selector('#list li')
    keys=[k for k in files() if k[1]!='Report.pdf' and 'Photo' not in k[1]];check('the member list itself is never uploaded or filed',not keys,keys)
    get('/block');n=pg.evaluate(ask);check('a tablet that was turned off loses the list the next time it asks',n==0,n)
    pg.evaluate('db("reports","readwrite",s=>{const q=s.getAll();q.onsuccess=()=>q.result.forEach(r=>{if(!r.number)s.delete(r.id)})}).then(()=>1)');base=len(files())
    # no GPS
    d,pd=opened(p,'B',False,'',None);pd.wait_for_selector('#saved[data-state=good]');pd.click('#reports');pd.click('#new');pd.wait_for_selector('#one:not([hidden])');pd.set_input_files('#camera',root+'/app/icons/icon-192.png');pd.wait_for_selector('#labels:not([hidden])');pd.click('#photogps');pd.wait_for_timeout(800);v=pd.inner_text('#photofix');check('no GPS: the photo is still saved and it says why','not allowed' in v and 'Photo 1' in pd.inner_text('#items'),v);pd.click('#addplace');pd.wait_for_timeout(800);v=pd.inner_text('#fix');pd.click('#placeform button');pd.fill('#placename','Behind barn');pd.click('#placeform button');pd.wait_for_selector('#placeform',state='hidden');check('no GPS: typed location still saves','Behind barn' in pd.inner_text('#items') and 'No GPS position' in pd.inner_text('#items'),v);d.close()
    # tidy
    age='n=>db("reports","readwrite",s=>{const q=s.getAll();q.onsuccess=()=>q.result.forEach(r=>{r.changed-=n*864e5;s.put(r)})}).then(()=>1)'
    pg.evaluate(age,6);pg.reload();pg.wait_for_timeout(1500);a=pg.locator('#list li').count();pg.evaluate(age,2);pg.reload();pg.wait_for_timeout(1500);b=pg.locator('#list li').count();check('numbered report stays 7 days, then clears from the tablet; Drive keeps it',a==1 and b==0 and len(files())==base,f'day 6: {a}, day 8: {b}, Drive files {len(files())}')
    for n,w,h in [('portrait',667,1016),('landscape',1016,667),('phone',360,740)]:
        pg.set_viewport_size({'width':w,'height':h});pg.goto(url+'reports.html');pg.click('#new');pg.wait_for_selector('#one:not([hidden])');o=pg.evaluate('document.documentElement.scrollWidth-innerWidth');check('reports page fits '+n,o<=0,o);done(pg)
    check('no script errors',not errs,errs);c.close()
g.kill();print('RESULT:','ALL PASSED' if not fails else f'{fails} FAILED');sys.exit(bool(fails))
