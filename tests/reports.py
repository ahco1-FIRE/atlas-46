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
# The report is in tabs. Before using something on another tab, tap that tab, the way a person would. Nothing is forced: if a tab is broken, the click fails.
from playwright.sync_api import Page,Locator
def reach(pg,l):
    try: tab=l.first.evaluate('e=>{const s=e.closest(".step");return s&&s.hidden?s.id:""}',timeout=3000)
    except Exception: return
    if tab: pg.locator(f'#tabs [data-step={tab}]').click();pg.wait_for_timeout(250)
def tabbed(cls,name):
    real=getattr(cls,name)
    def f(self,*a,**k):
        if cls is Page: reach(self,self.locator(a[0]))
        else: reach(self.page,self)
        return real(self,*a,**k)
    setattr(cls,name,f)
for n in ['click','fill','inner_text','set_input_files']: tabbed(Page,n);tabbed(Locator,n)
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
def files(): return {(f['folder'],f['name']):f for f in peek()['files'] if not f['name'].startswith('Tablet profile')}
def shot(pg,n):
    if shots: pg.screenshot(path=f'{shots}/{n}.png',full_page=True)
def note(pg,x): pg.click('#addnote');pg.fill('#note',x);pg.click('#noteform button');pg.wait_for_selector('#noteform',state='hidden')
def done(pg): pg.click('#calls');pg.wait_for_selector('#all:not([hidden])')
def waiting(pg,n,sec=25):
    for _ in range(sec*5):
        d=pg.evaluate('db("reports","readonly",s=>s.getAll()).then(a=>a.filter(r=>r.dirty).length)');v=pg.evaluate('ATLAS.status().then(s=>s.waiting)') # in this order: a report stops being dirty only after it is in the line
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
    c,pg=opened(p,'A',True,'reports.html',here);pg.wait_for_selector('#list li');v=pg.inner_text('#list');check('app killed mid-note, reopened offline: report is there with 8 items','No call number yet' in v and '8 items' in v,v)
    v=waiting(pg,5);check('5 things waiting (4 photos and the finished report)',v==5,v);check('nothing in Drive yet',not files(),0);shot(pg,'r-list')
    c.set_offline(False);v=waiting(pg,0);f=files();fo={k[0] for k in f};check('RECONNECTED: everything arrives in one folder',v==0 and len(fo)==1 and list(fo)[0].__contains__(' NO NUMBER (') and len(f)==5,sorted(f))
    x=pdf([v for k,v in f.items() if k[1]=='Report.pdf'][0]);seen=[x.find(k) for k in ['Address not given','Attendance' if 'Attendance log\n' in x else 'Before you file','Note 1','Second note','note never saved','Location 1: Hydrant, 12 Main St','Where this report came from','Full-size copies','Photo 1: Side A','Photo 3']];check('finished report reads in order: call, notes, locations, where it came from, photos last',seen==sorted(seen) and min(seen)>=0 and all(w in x for w in ['Pole is cracked at the base','Photo 2','Photo 4','typed then walked away']),[seen,x])
    n=x.count('40.640100');check('report has GPS on the one photo that asked for it, and on the marker',n==2,n)
    check('curly quotes and dashes come out readable',"Driver's side damage - wires down ?." in x,"Driver's side damage - wires down ?.")
    if shots: subprocess.run(['pdftoppm','-r','60','-png',t+'/r.pdf',shots+'/pdf'])
    # number added later
    pg.click('#list a');pg.fill('#number','26/1234');done(pg);v=waiting(pg,0);f=files();fo={k[0] for k in f};check('case number added later: same folder is renamed, still one report',len(fo)==1 and list(fo)[0].__contains__(' AHCO 26-1234 (') and len(f)==5,sorted(f))
    x=pdf([v for k,v in f.items() if k[1]=='Report.pdf'][0]);check('number is in the report','26/1234' in x and 'AHCO 26/1234' in x,x.split('\n')[3:9])
    # edit and email, offline
    c.set_offline(True);pg.click('#list a');pg.fill('#to','me@gmail.com');pg.click('#mailgo');pg.wait_for_function('document.querySelector("#mailmsg").textContent.includes("company")');check('email to a personal address is refused',True,pg.inner_text('#mailmsg'))
    pg.locator('#items button:has-text("Edit")').first.click();pg.fill('#note','CORRECTED first note');pg.click('#noteform button');pg.wait_for_selector('#noteform',state='hidden')
    b=pg.locator('#items li').nth(2).locator('button:has-text("Remove")');b.click();pg.locator('text="Tap again"').click();pg.wait_for_timeout(500)
    pg.fill('#to','me@ahco1.com');pg.click('#mailgo');pg.wait_for_function('document.querySelector("#mailmsg").textContent.startsWith("Set to send")');check('no email leaves while offline',not peek()['mails'],0)
    mode('lostanswer');c.set_offline(False);pg.wait_for_timeout(5000);mode('ok');v=waiting(pg,0);m=peek()['mails'];f=files();check('email goes out once with the report attached, even when the answer is lost',v==0 and len(m)==1 and m[0]['to']=='me@ahco1.com' and m[0]['attached'][0].__contains__(' AHCO 26-1234 ('),m)
    x=pdf([v for k,v in f.items() if k[1]=='Report.pdf'][0]);check('Drive has the corrected report, not a second copy','CORRECTED first note' in x and 'Car into pole' not in x and 'Photo 2' not in x and 'Photo 3' in x and len(f)==5,sorted(f))
    done(pg);pg.click('#new');pg.wait_for_selector('#one:not([hidden])');done(pg);pg.wait_for_timeout(500);v=pg.locator('#list li').count();check('an empty report is thrown away',v==1,v)
    # the streamlined screen
    HAZ='Hazardous Situation|Hazardous Materials|Gas Leak / Gas Odor';MVC='Hazardous Situation|Hazard Non-Chemical|Motor Vehicle Collision';HURT='Medical|Medical Support'
    def typ(x):
        if pg.locator('#types >> text="Add another type"').count(): pg.click('#types >> text="Add another type"')
        b=pg.locator(f'#types [data-t="{x}"]')
        if not b.count(): pg.click(f'#types [data-c="{x.split("|")[0]}"]')
        if pg.locator(f'#types [data-t="{x}"]').count(): pg.locator(f'#types [data-t="{x}"]').first.click()
        pg.wait_for_timeout(200)
    def act(x):
        b=pg.locator(f'.q[data-id=actions] [data-a="{x}"]')
        if not b.count() and pg.locator('.q[data-id=actions] >> text="Back to the short list"').count(): pg.click('.q[data-id=actions] >> text="Back to the short list"');pg.wait_for_timeout(100)
        if not b.count(): pg.click(f'.q[data-id=actions] [data-c="{x.split(" / ")[0]}"]');pg.wait_for_timeout(100)
        b.first.click();pg.wait_for_timeout(100)
    def pick(q,x): pg.locator(f'.q[data-id={q}] button',has_text=re.compile('^'+re.escape(x))).first.click();pg.wait_for_timeout(80)
    def fill(q,x): pg.fill(f'.q[data-id={q}] >> css=input,textarea',x);pg.wait_for_timeout(500)
    ids=lambda:pg.evaluate('[...document.querySelectorAll(".q[data-id]")].map(e=>e.dataset.id)')
    rows=lambda:pg.evaluate('[...document.querySelectorAll("#groups > details")].map(e=>e.dataset.name)')
    def row(x): pg.click(f'#groups > details[data-name="{x}"] > summary');pg.wait_for_selector(f'#groups > details[data-name="{x}"][open]')
    c.set_offline(True);pg.click('#new');pg.wait_for_selector('#one:not([hidden])');shot(pg,'q-new');pg.click('#tabs [data-step=typestep]');pg.wait_for_timeout(250);check('new call asks only: type of call, what we did, mutual aid',ids()==['aid','actions'] and pg.is_visible('#types [data-c=Fire]'),ids())
    seen=lambda:pg.evaluate('[...document.querySelectorAll("#one > .step")].filter(e=>e.offsetParent).map(e=>e.id)')
    pg.click('#tabs [data-step=call]');order=[seen()]
    for _ in range(5): pg.click('#next');pg.wait_for_timeout(250);order.append(seen())
    check('one part on the screen at a time, and Next walks through all six',order==[[x] for x in ['call','media','typestep','actstep','crewstep','finish']] and pg.inner_text('#next')=='Done',order)
    v=pg.evaluate('[...document.querySelectorAll("#tabs button")].map(b=>[b.innerText,b.className])');check('a new call has no check marks',v==[[x,''] for x in ['Call','Photos','Type','Actions','Attendance','Finish']],v)
    pg.click('#tabs [data-step=media]');pg.click('#addnote');pg.fill('#note','half typed');pg.click('#tabs [data-step=typestep]');pg.wait_for_timeout(400);v=[pg.inner_text('#items'),pg.is_visible('#noteform')];check('half-typed note is kept when another tab is tapped',v[0].startswith('Note 1\nhalf typed') and not v[1],v);pg.click('#items >> text="Remove"');pg.click('#items >> text="Tap again"');pg.wait_for_timeout(300)
    typ(HAZ);v=pg.get_attribute('#tabs [data-step=typestep]','class');check('picking a type puts a check mark on its tab',v=='ok',v);pg.wait_for_timeout(200);check('picking gas leak adds no more questions to the main screen',ids()==['aid','actions'],ids());check('it adds one folded row for the hazard, none for fire, vehicles or medical',rows()[0]=='The hazard' and not {'The fire','Vehicles','Medical'}&set(rows()),rows())
    [act(x) for x in ['Command And Control / Establish Incident Command','Investigation','Hazardous Situation Mitigation / Atmospheric Monitoring (Interior)','Hazardous Situation Mitigation / Remove Hazard','Ventilation / Positive Pressure','Provide Equipment / Provide Light']];pick('aid','Aid Received');v=pg.evaluate('[...document.querySelectorAll(".q[data-id=aiddept] button")].map(b=>b.innerText.replace("\\n"," "))');check('mutual aid: the closest companies are one tap, in number order',v==['14 Fire High Bridge','18 Fire Lebanon Borough','19 Fire Lebanon Township','21 Fire Raritan Township','22 Fire Whitehouse','25 Fire Pattenburg','45 Fire Clinton','91 Fire Quakertown','See all'],v);pick('aiddept','45 Fire');pick('aiddept','18 Fire');pick('aiddept','See all');v=pg.locator('.q[data-id=aiddept] button').count();pick('aiddept','92 Fire');pick('aiddept','Short list');v=[v]+pg.evaluate('[...document.querySelectorAll(".q[data-id=aiddept] [aria-pressed=true]")].map(b=>b.innerText.slice(0,2))');check('See all has every county company, and a far one picked stays on the short list',v==[29,'18','45','92'],v);fill('aidother','Test Mutual Aid Co');shot(pg,'q-gas');done(pg);c.set_offline(False);waiting(pg,0)
    x=pdf([f for k,f in files().items() if k[1]=='Report.pdf' and 'NO NUMBER' in k[0]][-1]);check('main screen alone makes a usable report, and lists what is left for the station','Gas Leak' in x and all(w in x for w in ['FD45 Clinton Fire Department','FD18 Lebanon Fire Company','FD92 Milford Fire Company','Test Mutual Aid Co']) and 'Still needed for the RMS' in x and 'Disposition' in x,x)
    c.set_offline(True);pg.click('#list li >> nth=0 >> a');pg.wait_for_selector('#one:not([hidden])');row('The hazard');i=ids();pick('released','Yes');check('saying it leaked opens the follow-up questions','chemical' in ids() and 'chemical' not in i,[x for x in ids() if x not in i]);pick('chemical','Natural gas');fill('evacuated','0');pick('disposition','Released to Property Owner');shot(pg,'q-open')
    row('Location type');check('only one row is open at a time',pg.locator('#groups > details[open]').count()==1,1);pg.fill('#address','1 Example Road, Clinton Twp');v=pg.evaluate('''(()=>{const seen=QUESTIONS.build(report).find(q=>q.id=='use').cats.flatMap(c=>c[1]);return [seen.length,new Set(seen).size,NERIS.use.length,NERIS.use.filter(p=>!seen.includes(p.join(' / '))).length]})()''');check('location type: every RMS choice is there once',v[0]==v[1]==v[2] and v[3]==0,v);pg.click('.q[data-id=use] [data-c="Health Care"]');pg.wait_for_timeout(150);v=pg.locator('.q[data-id=use] [data-p]').count();pg.click('.q[data-id=use] [data-c=Residential]');pg.wait_for_timeout(150);pg.click('.q[data-id=use] [data-p^="Residential / Multi-Family Low"]');pg.wait_for_timeout(250);v=[v,pg.locator('.q[data-id=use] [data-p]').count(),pg.locator('.q[data-id=use] [data-c]').count()];check('location type: category, then type, then it folds away',v==[4,1,0],v);pick('inuse','Yes');pick('intended','Yes')
    row('People and other agencies');pick('people','Yes');pick('nonfd','EMS');pick('nonfd','Law enforcement');pick('aidtype','Mutual / automatic aid in support')
    row('What happened');v=pg.evaluate('document.querySelector(".q[data-id=outcome] textarea").getBoundingClientRect().height');check('what happened: a big box to type in',v>=380,v);pg.fill('.q[data-id=outcome] textarea','Small leak at the stove.');row('People and other agencies');row('What happened');v=pg.input_value('.q[data-id=outcome] textarea');check('half-typed answer is kept when another row is opened at once',v=='Small leak at the stove.',v);kill('A')
    try: c.close()
    except Exception: pass
    c,pg=opened(p,'A',True,'reports.html',here);pg.wait_for_selector('#list li');v=pg.inner_text('#list li >> nth=0');check('call list shows the type of call','Gas Leak' in v,v);pg.click('#list li >> nth=0 >> a');pg.wait_for_selector('#one:not([hidden])');row('Location type');v=pg.input_value('#address');check('answers survive the app being killed',v.startswith('1 Example') and pg.get_attribute('#types [aria-pressed=true]','data-t')==HAZ,v)
    done(pg);c.set_offline(False);waiting(pg,0)
    x=pdf([f for k,f in files().items() if k[1]=='Report.pdf' and 'NO NUMBER' in k[0]][-1]);x=' '.join(x.split());want=['Incident Primary Type Hazardous Situation / Hazardous Materials / Gas Leak / Gas Odor','1 Example Road','Hazardous Situation Mitigation / Atmospheric Monitoring (Interior)','Ventilation / Positive Pressure','Residential / Multi-Family Lowrise Dwelling (<=4 Stories)','Released to Property Owner','Natural gas','Law enforcement','Aid Received','Outcome Narrative','not the official report'];check('full report uses the RMS box names and wording, nothing left over',all(w in x for w in want) and 'Still needed' not in x,[w for w in want if w not in x] or x)
    if shots: subprocess.run(['pdftoppm','-r','60','-png',t+'/r.pdf',shots+'/qpdf'])
    pg.click('#new');pg.wait_for_selector('#one:not([hidden])');typ(MVC);pg.wait_for_timeout(200);check('crash: Vehicles is the first optional row',rows()[0]=='Vehicles' and ids()==['aid','actions'],rows());row('Vehicles');car=lambda n,k:f'.car >> nth={n} >> [data-car={k}]'
    pg.click('.car >> nth=0 >> text="Sedan"');pg.fill(car(0,'make'),'Honda Civic');pg.fill(car(0,'color'),'Blue');pg.fill(car(0,'plate'),'TEST12');pg.click('.car >> nth=0 >> text="NJ"');pg.click('.car >> nth=0 >> text="Front"');pg.click('.car >> nth=0 >> text="Airbags"');pg.fill(car(0,'notes'),'Towed by owner')
    pg.click('text="Add another vehicle"');pg.click('.car >> nth=1 >> text="Pickup truck"');pg.fill(car(1,'state'),'Ohio');pg.fill(car(1,'damage'),'Broken mirror');pg.click('text="Add another vehicle"');shot(pg,'q-crash');row('Location type');row('Vehicles')
    v=pg.evaluate('report.answers.vehicles');check('two vehicles saved with every box, typed or tapped; the third, left empty, is dropped',v==[{'type':'Sedan','make':'Honda Civic','color':'Blue','plate':'TEST12','state':'NJ','damage':'Front, Airbags','notes':'Towed by owner'},{'type':'Pickup truck','state':'Ohio','damage':'Broken mirror'}] and pg.locator('.car').count()==2,v)
    x=pdf({'b64':pg.evaluate('''async()=>{const a=new Uint8Array(await buildPdf(report));let s="";for(const c of a)s+=String.fromCharCode(c);return btoa(s)}''')});check('the report lists each vehicle',all(w in x for w in ['Vehicle 1: Blue Honda Civic','TEST12 (NJ)','Front, Airbags','Vehicle 2','Pickup truck','Ohio']) and 'Vehicle 3' not in x and '[object' not in x,x)
    pg.click('.car >> nth=1 >> text="Remove"');pg.click('.car >> nth=1 >> text="Tap again"');pg.wait_for_timeout(300);v=pg.evaluate('report.answers.vehicles.length');check('a vehicle can be removed, with a second tap to be sure',v==1,v)
    v=pg.evaluate('''(async()=>{const r=structuredClone(report);r.id=crypto.randomUUID();r.answers={vehicle1:'old plate one',vehicle2:'old plate two',aiddept:'Old Fire Co'};await db('reports','readwrite',s=>s.put(r));const was=location.hash;location.hash=r.id;await new Promise(o=>setTimeout(o,700));const a=structuredClone(report.answers);location.hash=was;await new Promise(o=>setTimeout(o,700));await db('reports','readwrite',s=>s.delete(r.id));return a})()''');check('a report started in 1.3.0 keeps its vehicles and department',v=={'vehicles':[{'notes':'old plate one'},{'notes':'old plate two'}],'aidother':'Old Fire Co'},v);row('Vehicles')
    typ(HURT);pg.wait_for_timeout(200);check('adding a second type keeps the vehicle, and no patient care is ever asked','Medical' not in rows() and pg.locator('#types [aria-pressed=true]').count()==2 and pg.input_value(car(0,'plate'))=='TEST12',rows())
    pg.click(f'#types [data-t="{HURT}"]');pg.wait_for_timeout(200);v=pg.locator('#types [data-t]').count();check('tapping a picked type takes it off',v==1,v);done(pg)
    pg.click('#new');pg.wait_for_selector('#one:not([hidden])');typ('No Emergency|Cancelled');pg.wait_for_timeout(200);act('Cancelled');v=[pg.locator('.q[data-id=actions] [data-a]').count(),rows()];check('canceled call is almost nothing',v[0]<=4 and len(v[1])==2,v);done(pg)
    pg.click('#new');pg.wait_for_selector('#one:not([hidden])');done(pg);n=pg.locator('#list li').count();check('opening and leaving a new call still leaves nothing behind',n==4,n);waiting(pg,0)
    pg.evaluate('db("reports","readwrite",s=>{const q=s.getAll();q.onsuccess=()=>q.result.forEach(r=>{if(!r.number)s.delete(r.id)})}).then(()=>1)');pg.reload();pg.wait_for_selector('#list li');base=len(files())
    # who was there. Made-up people only: this file is public.
    staff=[['46-901','Pat Example'],['46-902','Sam Sample'],['46-903','Lee O\u2019Test'],['J99','Kim Junior'],['','']]+[[f'46-{n}',f'Member {n}'] for n in range(910,950)]
    op.open(G+'/people',data=json.dumps(staff).encode()).read();n=pg.evaluate('ATLAS.roster().then(a=>a.length)');check('member list is empty until the tablet asks for it',n==0,n)
    ask='(async()=>{while(await ATLAS.upload()==="busy")await new Promise(o=>setTimeout(o,100));const d=await new Promise(o=>{const r=indexedDB.open("atlas46-sync",1);r.onsuccess=()=>o(r.result)});const t=d.transaction("config","readwrite");t.objectStore("config").delete("rosterTried");await new Promise(o=>t.oncomplete=o);d.close();while(await ATLAS.upload()==="busy")await new Promise(o=>setTimeout(o,100));return (await ATLAS.roster()).length})()'
    n=pg.evaluate(ask);check('linked tablet gets the member list, blank rows dropped',n==44,n)
    raw=json.loads(op.open(G+'/exec',data=json.dumps({'do':'roster','key':'wrong'}).encode()).read());check('a tablet that is not linked gets no names','list' not in raw and raw['why']=='key',raw)
    c.set_offline(True);pg.click('#new');pg.wait_for_selector('#one:not([hidden])');crew='#crew .head'
    pg.click(crew)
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
    F('913','913');shot(pg,'w-full');pg.click('#tabs [data-step=call]');v=[pg.get_attribute('#tabs [data-step=crewstep]','aria-label'),pg.inner_text(crew)];check('leaving the tab with someone unassigned keeps them, and the tab says so',v[0]=='Attendance, someone needs a unit' and '1 needs a unit' in v[1],v);kill('A')
    try: c.close()
    except Exception: pass
    c,pg=opened(p,'A',True,'reports.html',here);pg.wait_for_selector('#list li');pg.click('#list li >> nth=0 >> a');pg.wait_for_selector('#one:not([hidden])');v=pg.inner_text(crew);check('people survive the app being killed, still flagged','1 needs a unit' in v,v)
    done(pg);pg.click('#new');pg.wait_for_selector('#one:not([hidden])');pg.click(crew);v=names();check('next call offers the people picked lately, one tap each, in line number order',v[:-1]==sorted(v[:-1]) and '46-913 Member 913' in v and '46-901 Pat Example' in v and len(v) in (7,8) and 'Visiting Chief' not in v,v)
    pg.click('#people >> text="See all"');v=names();check('See all shows everyone in line number order',len(v)==45 and v[:4]==['46-901 Pat Example','46-902 Sam Sample','46-903 Lee O\u2019Test','46-910 Member 910'] and v[-2]=='J99 Kim Junior',v[:4]+v[-2:])
    v=pg.evaluate('''["P51 E","FM2 D","C01 C","184 B","003 A","FM1 D","Visitor","J27 F"].sort(byLine)''');check('order with real style numbers',v==['003 A','184 B','C01 C','FM1 D','FM2 D','J27 F','P51 E','Visitor'],v)
    v=pg.evaluate('''(async()=>{await pick("46-901 Pat Example");await pick("FM9 Pat Example");const a=report.crew.map(c=>c.who);await pick("FM9 Pat Example");return [a,report.crew.length]})()''');check('someone with two numbers is on a call once, under the last one tapped',v==[['FM9 Pat Example'],0],v);pg.wait_for_timeout(300);P('Member 920');P('Member 920');pg.wait_for_timeout(200);done(pg);v=pg.locator('#list li').count();check('picked and unpicked: the empty call is thrown away',v==2,v)
    c.set_offline(False);waiting(pg,0);x=pdf([f for k,f in files().items() if k[1]=='Report.pdf' and 'NO NUMBER' in k[0]][-1]);check('finished report lists people by unit',all(w in ' '.join(x.split()) for w in ['Attendance log','NOT ASSIGNED YET','Station 46: 2','E461: 1','S46: 3',"46-903 Lee O'Test",'Visiting Chief']) and x.count('Pat Example')==1,x)
    check('someone without a unit is flagged at the top of the report','Check the attendance log' in x and '1 person needs a unit or Station 46' in x and 'Nobody is listed' not in x,x[:500])
    v=pg.evaluate('''[{by:'Lt. Pat Example',crew:[{who:'46-901 Pat Example',unit:'E461'}]},{by:'Pat Example',crew:[{who:'46-902 Sam Sample',unit:'E461'}]},{by:'Example',crew:[{who:'46-901 Pat Example III',unit:'E461'}]},{by:'Pat Example Jr.',crew:[{who:'Example, Pat',unit:'S46'}]},{by:'',crew:[{who:'46-902 Sam Sample',unit:'E461'}]},{by:'46-901',crew:[{who:'46-902 Sam Sample',unit:'E461'}]},{by:'Pat Example',crew:[]},{by:'Pat'}].map(crewGaps).map(g=>g.length)''');check('writer left off is caught; writer listed, blank or a number is not a false alarm',v==[0,1,0,0,0,0,1,1],v)
    pg.click('#new');pg.wait_for_selector('#one:not([hidden])');pg.fill('#number','26/NOBODY');pg.wait_for_timeout(200);v=pg.inner_text('#crew');done(pg);waiting(pg,0);v2=pg.inner_text('#list li >> nth=0');y=pdf([f for k,f in files().items() if k[1]=='Report.pdf' and 'NOBODY' in k[0]][-1]);check('a call with nobody on it says so in the list and at the top of the report, not on the call screen','Nobody' not in v and 'Nobody listed yet' in v2 and 'Nobody is listed on this call yet' in y,[v,v2,y[:400]])
    pg.evaluate('db("reports","readwrite",s=>{const q=s.getAll();q.onsuccess=()=>q.result.forEach(r=>{if(r.number=="26/NOBODY")s.delete(r.id)})}).then(()=>1)');pg.reload();pg.wait_for_selector('#list li')
    keys=[k for k in files() if k[1]!='Report.pdf' and 'Photo' not in k[1]];check('the member list itself is never uploaded or filed',not keys,keys)
    # version 1.3.0: the call block, the attendance table and sending to other officers. Made-up people only.
    staff[0]+=['pexample@ahco1.com','Yes'];staff[1]+=['ssample@ahco1.com','Yes'];staff[2]+=['ltest@ahco1.com',''];staff[3]+=['someone@gmail.com','Yes'];op.open(G+'/people',data=json.dumps(staff).encode()).read()
    pg.evaluate(ask);v=pg.evaluate('ATLAS.roster().then(a=>a[0])');check('linked tablet gets company emails with the names',v==['46-901','Pat Example','pexample@ahco1.com','Yes'],v)
    k=pg.evaluate('(async()=>{const d=await new Promise(o=>{const r=indexedDB.open("atlas46-sync",1);r.onsuccess=()=>o(r.result)});const v=await new Promise(o=>{const q=d.transaction("config").objectStore("config").get("link");q.onsuccess=()=>o(q.result)});d.close();return v.key})()')
    raw=json.loads(op.open(G+'/exec',data=json.dumps({'do':'roster','key':k}).encode()).read())['list'];check('a tablet still on 1.2.0 gets names only, so nothing breaks before it updates',all(len(r)==2 for r in raw),raw[:2])
    c.set_offline(True);pg.click('#new');pg.wait_for_selector('#one:not([hidden])');v=pg.evaluate('[...document.querySelectorAll("#one input:not([type=file]),#one select")].filter(e=>e.offsetParent).map(e=>e.id)');check('first fields in order: address, CAD, AHCO call, officer in charge, contact',v[:7]==['address','cad','number','by','writer','poc','pocphone'],v)
    pg.fill('#address','336 Example Dr, Clinton Twp');pg.fill('#cad','26-123456');pg.fill('#by','901');pg.click('#bylist button');pg.focus('#writer');v=pg.evaluate('[...document.querySelectorAll("#bylist button")].map(b=>b.innerText)');check('writer box offers the officer in charge as one tap, and never fills itself in',v==['46-901 Pat Example'] and pg.input_value('#writer')=='',v);pg.fill('#writer','sam');pg.click('#bylist button');pg.fill('#poc','Jane Doe');pg.fill('#pocphone','908-555-0100');check('officer in charge is found by line number',pg.input_value('#by')=='46-901 Pat Example' and not pg.is_visible('#bylist'),pg.input_value('#by'))
    v=[pg.locator('#types [data-t]').count(),pg.inner_text('#types [data-t] >> nth=0'),pg.locator('#types [data-c]').count()];check('type of call: ten most used first, then the RMS categories',v==[10,'Malfunctioning Alarm\nNo Emergency',7],v)
    v=pg.evaluate('[...document.querySelectorAll("#types [data-t]")].map(b=>b.innerText).filter(x=>x.startsWith("Motor Vehicle"))');check('the two crash choices can be told apart',v==['Motor Vehicle Collision\nHazardous Situation','Motor Vehicle Collision\nMedical / Injury / Trauma'],v)
    v=pg.evaluate("""(()=>{const N=NERIS.incident.map(p=>p.join('|')),seen=QUESTIONS.TYPES.flatMap(c=>c[1].flatMap(h=>h[1])).map(p=>p.join('|')),want=N.filter(x=>!x.startsWith('Medical'));return {missing:want.filter(x=>!seen.includes(x)),twice:seen.length-new Set(seen).size,unofficial:seen.filter(x=>!N.includes(x)),medical:seen.filter(x=>x.startsWith('Medical'))}})()""");check('every non-medical RMS type is there once, in RMS words; medical is two choices',v=={'missing':[],'twice':0,'unofficial':['Medical|Medical Support'],'medical':['Medical|Medical Support','Medical|Injury / Trauma|Motor Vehicle Collision']},v)
    v=pg.evaluate("""(()=>{const O=[...NERIS.action.filter(p=>p[0]!='Emergency Medical Care').map(p=>p.join(' / ')),...NERIS.noaction],out=[];for(const t of [null,...QUESTIONS.ALL]){const all=QUESTIONS.build({types:t?[t]:[],answers:{}}),q=all.find(q=>q.id=='actions'),n=t?t.join():'none',l=q.cats.flatMap(c=>c[1]);if(l.length!=O.length||O.some(x=>!l.includes(x)))out.push('list '+n);if(q.options.some(x=>!O.includes(x)))out.push('unofficial '+n);if(new Set(q.options).size!=q.options.length)out.push('twice '+n);if(q.options.length>16)out.push('long '+n+q.options.length);if(!(t&&t[0]=='No Emergency'&&t[1]!='False Alarm')&&!q.options.includes('Provide Services / Control Traffic'))out.push('traffic '+n);if(all.some(q=>/care|transport|medkind/.test(q.id)))out.push('ems '+n)}return out})()""");check('every type: all RMS actions reachable, Control Traffic one tap, nothing unofficial, doubled or about patient care',not v,v[:5])
    for say,rms in [('Faulty detector','No Emergency|False Alarm|Malfunctioning Alarm'),('Cooking mishap','No Emergency|False Alarm|Accidental Alarm'),('Cooking fire','Fire|Structure Fire|Confined Cooking / Appliance Fire')]:
        pg.click(f'#types [data-say="{say}"]');pg.wait_for_timeout(250);v=pg.evaluate('[report.types.map(t=>t.join("|")),document.querySelector("#types [aria-pressed=true]").innerText]');x=pg.evaluate('''async()=>{const a=new Uint8Array(await buildPdf(report));let s="";for(const c of a)s+=String.fromCharCode(c);return btoa(s)}''');x=pdf({'b64':x})
        check(f'{say}: one tap, files as the RMS type, report shows both',v==[[rms],say+'\n'+rms.replace('|',' / ')] and 'Incident Primary Type '+rms.replace('|',' / ') in ' '.join(x.split()) and 'Cause '+say in ' '.join(x.split()),v)
        pg.click('#types [aria-pressed=true]');pg.wait_for_timeout(250)
    typ('No Emergency|False Alarm|Accidental Alarm');v=pg.evaluate('[Object.keys(report.said||{}).length,document.querySelector("#types [aria-pressed=true]").innerText]');check('taking it off clears the cause: a plain Accidental Alarm says nothing about cooking',v==[0,'Accidental Alarm\nNo Emergency / False Alarm'],v);pg.click('#types [aria-pressed=true]');pg.wait_for_timeout(250)
    typ('Public Service|Alarms (Non Medical)|CO Alarm');v=[pg.locator('#types [data-t]').count(),pg.locator('#types [data-c]').count()];check('CO Alarm is one tap, then the list folds away',v==[1,0],v);typ('Public Service|Alarms (Non Medical)|CO Alarm') if 0 else pg.click('#types [data-t]');pg.wait_for_timeout(200);v=pg.locator('#types [data-t]').count();check('tap it again to change your mind',v==10,v)
    typ('Rescue|Structure|Elevator / Escalator Rescue');shot(pg,'x-type');v=pg.inner_text('#types [aria-pressed=true]');check('anything else is two taps: category, then type',v.startswith('Elevator / Escalator Rescue'),v);pg.click('#types [data-t]');pg.wait_for_timeout(200)
    typ('Medical|Medical Support');act('Provide Services / Control Traffic');act('Provide Equipment / Provide Drone / Video Equipment');v=pg.inner_text('.q[data-id=actions]');check('actions from any RMS category join the call, with a count on the category','1 picked' in v and 'Emergency Medical Care' not in v,v[:200]);shot(pg,'x-act')
    pg.click(crew)
    for a,b,u in [('902','Sam','TL46'),('901','Pat','E461'),('j99','Kim','Station 46')]: F(a,b);U(u);pg.wait_for_timeout(200)
    pg.fill('#find','Mutual Aid Mike');P('Add')
    v=pg.evaluate('[...document.querySelectorAll("#mailto button")].map(b=>b.innerText)');check('officers with a company address are one tap; a personal address is never offered; nobody is picked for you',v==['Pat Example','Sam Sample'] and not pg.locator('#mailform [aria-pressed=true]').count() and '2 people' in pg.inner_text('#mailall'),v)
    pg.click('#mailgo');v=pg.inner_text('#mailmsg');check('nothing is sent until someone is picked',v=='Tap who should get it first.' and pg.evaluate('ATLAS.status().then(s=>s.list.filter(e=>e.mail).length)')==0,v)
    pg.click('#mailroster');v=pg.evaluate('[...document.querySelectorAll("#mailfound button")].map(b=>[b.innerText.replace(/\\s+/g," "),b.disabled])');check('full roster in line number order with company emails; no email or a personal one cannot be tapped',v[0]==['Pat Example 46-901 pexample@ahco1.com',False] and v[-1]==['Kim Junior J99 No company email',True] and len(v)==44,[v[0],v[-1],len(v)]);shot(pg,'x-roster');pg.click('#mailroster')
    for x in 'abcd': pg.evaluate(f'sendTo.set("{x}@ahco1.com","{x}")')
    pg.evaluate('drawMail()');pg.click('#mailto >> text="Sam Sample"');v=[pg.inner_text('#mailmsg'),pg.evaluate('sendTo.size')];check('a fifth person is refused, with the reason',v==['Up to 4 people. Tap one to take them off first.',4],v);pg.evaluate('sendTo.clear();drawMail()')
    pg.fill('#to','lee');pg.click('#mailfound button');pg.click('#mailall');v=pg.inner_text('#mailgo');check('all line officers in one tap, plus someone found by name',v=='Send to all line officers and 1 more',v);shot(pg,'x-mail');pg.click('#mailgo');pg.wait_for_function('document.querySelector("#mailmsg").textContent.startsWith("Set to send")');had=len(peek()['mails']);shot(pg,'x-full');done(pg);v=pg.inner_text('#list li >> nth=0');check('call list leads with the number and address','CAD 26-123456' in v and '336 Example Dr' in v and 'Medical Support' in v,v)
    c.set_offline(False);waiting(pg,0);m=peek()['mails'][had:];check('RECONNECTED: each person gets the report once, and replies are not steered to the officer in charge',sorted(x['to'] for x in m)==['ltest@ahco1.com','pexample@ahco1.com','ssample@ahco1.com'] and all(not x.get('reply') and x['attached'][0].__contains__(' CAD 26-123456, 336 Example Dr, Clinton Twp (') and 'Pat Example' in x['body'] for x in m),m)
    raw=json.loads(op.open(G+'/exec',data=json.dumps({'do':'mail','key':k,'id':'0'*36,'to':'x@gmail.com','folder':{'id':'0'*36,'name':'x'}}).encode()).read());check('the receiver itself refuses a personal address',raw['ok'] is False,raw)
    x=pdf([f for q,f in files().items() if q[1]=='Report.pdf' and 'CAD 26-123456' in q[0]][0]);L=[(re.sub(r' +',' ',l) if l.startswith('CAD') else re.sub(r' {2,}','|',l.strip())) for l in x.split('\n')];check('report opens with the address, both numbers, officer and contact','336 Example Dr, Clinton Twp Medical Support Report Prep: working notes for the RMS. This is not the official report. CAD # AHCO Call # 26-123456 not entered Officer in charge of report Report written by 46-901 Pat Example 46-902 Sam Sample Point of contact Date started Jane Doe, 908-555-0100' in ' '.join(x.split()),L[:16])
    check('attendance log: line number, name, apparatus, one row each, in line number order',[l for l in L if l.count('|')==2 and 'CAD' not in l and ': ' not in l]==['Line #|Name|Apparatus','46-901|Pat Example|E461','46-902|Sam Sample|TL46','J99|Kim Junior|Station 46','-|Mutual Aid Mike|NOT ASSIGNED YET'],[l for l in L if '|' in l])
    me=pg.evaluate('ATLAS.profile()');y=' '.join(x.split());check('the report says who wrote it and which tablet it came from',re.fullmatch('T-[A-HJKMNP-Z2-9]{5}',me['id']) and me['name'] and f"Tablet {me['name']} ID {me['id']}" in y and y.count(me['id'])>=2 and 'Report written by 46-902 Sam Sample' in y and 'Report ID' in y,[me,y[-600:]])
    card=[f for f in peek()['files'] if f['name'].startswith('Tablet profile')];txt=base64.b64decode(card[0]['b64']).decode() if card else '';check('the tablet filed one profile card in its own Drive folder',len(card)==1 and card[0]['name']==f"Tablet profile {me['id']}.txt" and card[0]['folder']==me['name'] and me['id'] in txt and me['version'] in txt,[len(card),txt])
    v=pg.evaluate('''[{by:'1 Al Chief',writer:'2 Bo Writer',crew:[{who:'3 Cy Other',unit:'E461'}]},{by:'1 Al Chief',writer:'1 Al Chief',crew:[{who:'3 Cy Other',unit:'E461'}]},{by:'1 Al Chief',writer:'3 Cy Other',crew:[{who:'3 Cy Other',unit:'E461'},{who:'1 Al Chief',unit:'E461'}]}].map(crewGaps)''');check('officer in charge and writer are told apart, and each is named once',len(v[0])==2 and 'officer in charge' in v[0][0] and 'wrote this' in v[0][1] and len(v[1])==1 and v[2]==[],v)
    # the hardest report to lay out: long story, long notes, a full house and nine pictures
    big=pg.evaluate('''async()=>{const ids=[];for(let n=0;n<9;n++){const v=document.createElement('canvas');v.width=n%2?900:1600;v.height=n%2?1600:900;v.getContext('2d').fillRect(9,9,99,99);const b=await(await new Promise(o=>v.toBlob(o,'image/jpeg'))).arrayBuffer(),id=crypto.randomUUID();await db('photos','readwrite',s=>s.put(b,id));ids.push(id)}
      const long='This is a long sentence that keeps going so the page has to turn in the middle of it. ',r={id:crypto.randomUUID(),address:'12345 A Very Long Road Name Near The Old Mill, Township Of Somewhere Far Away, NJ 08801',cad:'26-123456',number:'26-00001',by:'901 Pat Example With A Remarkably Long Name Here',writer:'902 Sam Sample',poc:'Jane Q. Doe-Something',pocphone:'908-555-0100 ext 12',started:Date.now(),changed:Date.now(),types:[['Hazardous Situation','Hazard Non-Chemical','Motor Vehicle Collision'],['Medical','Medical Support']],
      answers:{actions:NERIS.action.slice(20,45).map(p=>p.join(' / ')),aid:'Aid Received',aiddept:['FD45 Clinton Fire Department'],outcome:long.repeat(70),vehicles:Array.from({length:5},(_,n)=>({type:'Sedan',make:'Make '+n,plate:'TEST'+n,state:'NJ',notes:long.repeat(n)}))},crew:Array.from({length:45},(_,n)=>({who:`${100+n} Member With A Long Name ${n}`,unit:n%3?'E461':'Station 46'})),
      items:[{id:'n1',kind:'note',no:1,text:long.repeat(60)},{id:'p1',kind:'place',no:1,text:long,lat:40.64,lon:-74.88,acc:5},...ids.map((id,n)=>({id,kind:'photo',no:n+1,mime:'image/jpeg',label:'Side A',text:n==3?long.repeat(12):n%3?long:'',lat:n%2?40.64:null,lon:-74.88,acc:5}))]};
      const a=new Uint8Array(await buildPdf(r));let s='';for(let i=0;i<a.length;i+=9999)s+=String.fromCharCode(...a.subarray(i,i+9999));return btoa(s)}''')
    open(t+'/big.pdf','wb').write(base64.b64decode(big));box=subprocess.run(['pdftotext','-bbox',t+'/big.pdf','-'],capture_output=True,text=True).stdout;W=[tuple(map(float,m[:4]))+(m[4],) for m in re.findall(r'xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)',box)];out=[w for w in W if w[0]<53 or w[2]>560 or w[3]>762 or 724<w[1]<742]
    if shots: shutil.copy(t+'/big.pdf',shots+'/big.pdf')
    pages=box.count('<page ');bottoms=[]
    for pt in box.split('<page ')[1:]:
        q=[(float(m[1]),float(m[0]),m[2]) for m in re.findall(r'xMin="([\d.]+)" yMin="([\d.]+)" xMax="[\d.]+" yMax="[\d.]+">([^<]*)',pt) if float(m[1])<735];last=max(y for y,_,_ in q);bottoms.append(' '.join(w for y,_,w in q if abs(y-last)<3))
    heads=['Photos','Notes','Locations','Attendance log','Vehicles','What happened','The call','Where this report came from'];check('biggest report: nothing outside the margins or over the footer, no heading left alone at the bottom of a page',not out and pages>5 and not [z for z in bottoms if any(z.startswith(h) and len(z)<70 for h in heads)],[pages,out[:5],bottoms])
    pg.click('#list li >> nth=0 >> a');pg.wait_for_selector('#one:not([hidden])');pg.fill('#number','26-00999');done(pg);waiting(pg,0);fo={q[0] for q in files() if 'Example Dr' in q[0]};check('folder name: date, call, address, then the report ID printed in the report',re.fullmatch(r'\d{4}-\d\d-\d\d AHCO 26-00999, 336 Example Dr, Clinton Twp \([0-9A-F]{8}\)',list(fo)[0]) is not None and list(fo)[0][-9:-1] in x,fo);check('adding the AHCO number later renames the same folder',len(fo)==1 and list(fo)[0].__contains__(' AHCO 26-00999, 336 Example Dr'),fo)
    pg.evaluate('db("reports","readwrite",s=>{const q=s.getAll();q.onsuccess=()=>q.result.forEach(r=>{if(r.number=="26-00999")s.delete(r.id)})}).then(()=>1)');pg.reload();pg.wait_for_selector('#list li')
    # the Home button
    pg.click('#new');pg.wait_for_selector('#one:not([hidden])');pg.fill('#address','9 Home Test Rd');pg.click('#tabs [data-step=media]');pg.click('#addnote');pg.fill('#note','typed then went home');pg.click('#one .home');pg.wait_for_selector('#reports');dirty=lambda:pg.evaluate('new Promise(o=>{const q=indexedDB.open("atlas46-reports");q.onsuccess=()=>{const g=q.result.transaction("reports").objectStore("reports").getAll();g.onsuccess=()=>{q.result.close();o(g.result.filter(r=>r.dirty).length)}}})')
    v=[pg.url==url,dirty()];check('Home goes straight to the ATLAS home screen, with the report already in the upload line',v==[True,0],v);count(pg,0,25,'#uploads .value');f={k:v for k,v in files().items() if '9 Home Test Rd' in k[0]};check('a half-typed note is in the report sent by Home',len(f)==1 and 'typed then went home' in pdf(list(f.values())[0]),list(f))
    pg.click('#reports');pg.click('#list li:has-text("9 Home Test Rd") a');pg.wait_for_selector('#one:not([hidden])');pg.fill('#cad','CUTOFF');pg.wait_for_timeout(300);pg.evaluate('void (finishAll=()=>new Promise(()=>{}))');pg.goto(url);n=dirty();pg.wait_for_timeout(6000);v=[n,dirty()];count(pg,0,25,'#uploads .value');f=[k for k in files() if 'CUTOFF' in k[0]];check('a report cut off before it could be sent is finished from the home screen',v==[1,0] and len(f)==1,[v,f])
    pg.click('#reports');pg.wait_for_timeout(500);had=pg.locator('#list li').count();pg.click('#new');pg.wait_for_selector('#one:not([hidden])');pg.click('#one .home');pg.wait_for_selector('#uploads');pg.click('#uploads');pg.click('.home');pg.wait_for_selector('#reports');pg.click('#reports');pg.wait_for_timeout(500);v=pg.locator('#list li').count();pg.click('#all .home');pg.wait_for_selector('#reports');check('Home works on every screen, and an empty call is thrown away',v==had>0,[had,v])
    pg.goto(url+'reports.html');pg.wait_for_selector('#list li');pg.evaluate('db("reports","readwrite",s=>{const q=s.getAll();q.onsuccess=()=>q.result.forEach(r=>{if(!r.number)s.delete(r.id)})}).then(()=>1)');base=len(files())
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
