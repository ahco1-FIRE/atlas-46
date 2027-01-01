"""Access test: who may use ATLAS 46. Runs the real receiver code and the real lock screen, with a pretend clock for the long waits.
Run: python3 tests/access.py"""
import functools,http.server,json,os,re,shutil,subprocess,sys,tempfile,threading,time,urllib.parse,urllib.request
from playwright.sync_api import sync_playwright
root=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..');t=tempfile.mkdtemp();fails=0;shots=os.environ.get('SHOTS')
def check(n,ok,saw):
    global fails;fails+=not ok;print('PASS' if ok else 'FAIL',n,'| saw:',saw)
g=subprocess.Popen(['node',root+'/tests/fake-google.mjs','0'],stdout=subprocess.PIPE,text=True);G=f'http://127.0.0.1:{int(g.stdout.readline())}'
op=urllib.request.build_opener(urllib.request.ProxyHandler({}));get=lambda p,d=b'':op.open(G+p,data=d).read()
ask=lambda o:json.loads(get('/exec',json.dumps(o).encode()));M='m'*64;adm=lambda act,**k:ask({'do':'admin','master':M,'act':act,**k});slot=lambda n:[d['slot'] for d in adm('list')['devices'] if d['name']==n][0]
shutil.copytree(root,t+'/src',ignore=shutil.ignore_patterns('.git'));js=t+'/src/app/sync.js';s=open(js).read();s,n=re.subn(r"const RECEIVER = '.*?';",f"const RECEIVER = '{G}/exec';",s);assert n==1;open(js,'w').write(s)
subprocess.run(['node',t+'/src/tools/build.mjs'],check=True,capture_output=True)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
    def copyfile(s,a,b):
        try: super().copyfile(a,b)
        except (BrokenPipeError,ConnectionResetError): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=t+'/src/app'));srv.daemon_threads=True;threading.Thread(target=srv.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{srv.server_address[1]}/'
errs=[];CFG='''(k,v)=>new Promise(ok=>{indexedDB.open('atlas46-sync').onsuccess=e=>{const s=e.target.result.transaction('config','readwrite').objectStore('config');if(v!==undefined)s.put(v,k);s.get(k).onsuccess=q=>ok(q.target.result)}})'''
cfg=lambda pg,k,v=None:pg.evaluate(f'([k,v])=>({CFG})(k,v===null?undefined:v)',[k,v])
def person(b,name,who='Lt. Example'):
    r=adm('code',name=name,person=who);c=b.new_context(viewport={'width':667,'height':1016});pg=c.new_page();pg.on('pageerror',lambda e:errs.append(str(e)));pg.goto(url);pg.wait_for_selector('#gatecode');pg.fill('#gatecode',r['code']);pg.click('#gatego');pg.wait_for_selector('#gate',state='detached');pg.wait_for_selector('#reports');return c,pg,r['code']
locked=lambda pg:pg.locator('#gate').count()==1 and not pg.is_visible('#reports') and not pg.is_visible('#new') and not pg.is_visible('#map')
idle=lambda pg,h=1:pg.evaluate('h=>localStorage.setItem("atlas46-used",Date.now()-h*36e5)',h)
def fresh(pg,page=''): pg.goto('about:blank');pg.goto(url+page);pg.wait_for_timeout(900)
with sync_playwright() as p:
    b=p.chromium.launch()
    # a stranger
    c=b.new_context(viewport={'width':667,'height':1016});pg=c.new_page();pg.on('pageerror',lambda e:errs.append(str(e)))
    for page in ('','reports.html','plans.html','boxes.html','preplans.html','sizeup.html','walk.html','uploads.html'):
        pg.goto(url+page);pg.wait_for_selector('#gate');check(f'STRANGER on {page or "home"}: only the lock screen',locked(pg) and pg.evaluate('[...document.querySelectorAll("a,button,input")].filter(e=>getComputedStyle(e).visibility!="hidden"&&e.offsetParent&&!e.closest("#gate")).length')==0,pg.inner_text('#gate h2'))
    for w,h in ((667,1016),(1016,667),(360,740)):
        pg.set_viewport_size({'width':w,'height':h});o=pg.evaluate('document.documentElement.scrollWidth-innerWidth');check(f'lock screen fits {w}x{h}',o<=0,o)
    pg.set_viewport_size({'width':667,'height':1016})
    if shots: pg.screenshot(path=shots+'/lock-new.png')
    pg.fill('#gatecode','AAAA-AAAA-AAAA');pg.click('#gatego');pg.wait_for_function('document.querySelector("#gate .msg").textContent.includes("not right")');check('a made-up code is refused',locked(pg),pg.inner_text('#gate .msg'))
    c.set_offline(True);pg.fill('#gatecode','AAAA-AAAA-AAAA');pg.click('#gatego');pg.wait_for_function('document.querySelector("#gate .msg").textContent.includes("No internet")');check('no internet: says so plainly',True,pg.inner_text('#gate .msg'));c.close()
    for bad in ('','x','n'*64):
        r=ask({'do':'admin','master':bad,'act':'list'});assert not r['ok'] and 'devices' not in r
    check('Master Control refuses a wrong key, and says nothing about the devices',not r['ok'] and list(r)==['ok','why','message'],r)
    # turning one on
    A,a,code=person(b,'LT-2','Lt. Second');check('a one-time code turns a device on',a.is_visible('#reports') and a.is_visible('#plans'),'home screen')
    r=ask({'do':'setup','code':code.replace('-','')});check('the same code never works twice',not r['ok'],r['message'])
    r=adm('code',name='lt-2',person='Other');check('two devices cannot share a name',not r['ok'],r['message'])
    a.wait_for_timeout(700);d=adm('list')['devices'][0];check('the list shows the person, device ID, version and last check-in',d['person']=='Lt. Second' and re.match(r'T-\w{5}$',d['id']) and time.time()*1000-d['seen']<60000,{k:d[k] for k in ('name','person','id','device','version')})
    pr=get('/props').decode();key=cfg(a,'link')['key'];check('no code, device key or master key is kept in readable form',code.replace('-','') not in pr and key not in pr and M not in pr,'fingerprints only')
    check('the list never sends a device key',key not in json.dumps(adm('list')),'not there')
    fresh(a);check('it stays on after closing and opening',not locked(a),'open')
    B,bb,_=person(b,'LT-3','Lt. Third');C,cc,_=person(b,'E461-A','Engine 461')
    # off, politely
    a.click('#reports');a.click('#new');a.wait_for_selector('#one:not([hidden])');a.fill('#address','12 Example Rd');cfg(a,'roster',[['1','Pat Example']])
    adm('off',slot=slot('LT-2'));a.evaluate('ATLAS.checkIn(true)');a.wait_for_timeout(600);check('TURNED OFF in the middle of a call: the notes stay open',not locked(a) and a.is_visible('#address') and a.input_value('#address')=='12 Example Rd','still writing')
    v=a.evaluate('ATLAS.roster().then(r=>r.length)');check('and the names stay until it locks',v==1,v);a.wait_for_timeout(1200)
    idle(a);fresh(a);check('it locks once nobody has used it for half an hour',locked(a),a.inner_text('#gate h2'))
    if shots: a.screenshot(path=shots+'/lock-off.png')
    v=[a.evaluate('ATLAS.roster().then(r=>r.length)'),a.evaluate("new Promise(ok=>{indexedDB.open('atlas46-reports').onsuccess=e=>e.target.result.transaction('reports').objectStore('reports').getAll().onsuccess=q=>ok(q.target.result.map(r=>r.address))})")];check('names are erased, the unsent notes are kept',v[0]==0 and v[1]==['12 Example Rd'],v)
    fresh(a,'reports.html');check('no way around it by opening another page',locked(a),'locked')
    fresh(bb);check('the other devices are not touched',not locked(bb),'LT-3 open')
    r=ask({'do':'roster','key':key});check('the company side refuses it too',r['why']=='key' and 'list' not in r,r['message'])
    adm('on',slot=slot('LT-2'));a.click('#gate button');a.wait_for_selector('#gate',state='detached');fresh(a,'reports.html');a.wait_for_selector('#list li');check('TURNED BACK ON: opens by itself with the notes still there','12 Example Rd' in a.inner_text('#list'),a.inner_text('#list li').split('\n')[0])
    # lost
    a.click('#list li a');a.wait_for_selector('#one:not([hidden])');a.click('#title');adm('lost',slot=slot('LT-2'));a.evaluate('ATLAS.checkIn(true)');a.wait_for_timeout(900);check('LOST OR STOLEN: locks this minute, even in use',locked(a),a.inner_text('#gate h2'));adm('on',slot=slot('LT-2'))
    # the longest it can put it off
    adm('off',slot=slot('LT-3'));bb.click('h1');bb.evaluate('ATLAS.checkIn(true)');bb.wait_for_timeout(500);x=cfg(bb,'access');x['no']['time']-=12.1*36e5;cfg(bb,'access',x);bb.evaluate('ATLAS_GATE()');bb.wait_for_timeout(500);check('constant use cannot hold it open past 12 hours',locked(bb),bb.inner_text('#gate h2'))
    adm('on',slot=slot('LT-3'));bb.click('#gate button');bb.wait_for_selector('#gate',state='detached')
    # everyone
    adm('alloff')
    for q in (bb,cc): q.evaluate('ATLAS.checkIn(true)');q.wait_for_timeout(300);idle(q);fresh(q)
    check('EVERYONE OFF: every device locks',locked(bb) and locked(cc),'both locked');adm('allon')
    for q in (bb,cc): q.click('#gate button');q.wait_for_selector('#gate',state='detached')
    check('everyone back on',not locked(bb) and not locked(cc),'both open')
    # 30 days
    B.set_offline(True);x=cfg(bb,'access');x['seen']=time.time()*1000-25*864e5;cfg(bb,'access',x);bb.evaluate('ATLAS_GATE()');bb.wait_for_timeout(300);v=bb.inner_text('#due');check('NO INTERNET for 25 days: still works, with a warning',not locked(bb) and '5 days' in v,v)
    if shots: bb.screenshot(path=shots+'/due.png')
    x['seen']=time.time()*1000-30.01*864e5;cfg(bb,'access',x);bb.click('h1');bb.evaluate('ATLAS_GATE()');bb.wait_for_timeout(300);check('day 30 comes in the middle of a call: does not lock',not locked(bb),'open')
    cfg(bb,'roster',[['1','Pat Example']]);x['seen']=time.time()*1000-31*864e5;cfg(bb,'access',x);idle(bb,20);bb.evaluate('ATLAS_GATE()');bb.goto(url+'uploads.html') if 0 else None;bb.evaluate('()=>{}');bb.wait_for_timeout(200);
    x['seen']=time.time()*1000-31*864e5;cfg(bb,'access',x);bb.evaluate('ATLAS_GATE()');bb.wait_for_timeout(400);v=bb.evaluate('ATLAS.roster().then(r=>r.length)');check('past 30 days: locks, but erases nothing',locked(bb) and v==1,f"{bb.inner_text('#gate h2')}, names kept: {v}")
    if shots: bb.screenshot(path=shots+'/lock-late.png')
    bb.click('#oncall');bb.wait_for_selector('#gate',state='detached');fresh(bb) if 0 else None;check('ON A CALL with no internet: opens once for 12 hours',not locked(bb),bb.inner_text('#due'))
    x=cfg(bb,'access');x['pass']-=12.1*36e5;cfg(bb,'access',x);bb.evaluate('ATLAS_GATE()');bb.wait_for_timeout(400);check('after that it locks again, and the button is gone',locked(bb) and not bb.is_visible('#oncall'),bb.inner_text('#gate h2'))
    B.set_offline(False);bb.click('#gate button');bb.wait_for_selector('#gate',state='detached');check('back on Wi-Fi: unlocks by itself',not locked(bb),'open')
    # no signal or a broken Google never locks
    get('/mode/portal');cc.evaluate('ATLAS.checkIn(true)');cc.wait_for_timeout(300);idle(cc);fresh(cc);v=locked(cc);get('/mode/ok');check('a Wi-Fi sign-in page never locks anyone out',not v,'open')
    # a tablet that was linked before this version
    o=cfg(cc,'link');cc.evaluate("new Promise(ok=>{indexedDB.open('atlas46-sync').onsuccess=e=>{const t=e.target.result.transaction('config','readwrite');t.objectStore('config').delete('access');t.oncomplete=ok}})");C.set_offline(True);idle(cc);cc.evaluate('ATLAS_GATE()');cc.wait_for_timeout(300);check('a tablet linked before this version stays on, even offline',not locked(cc),o['tablet']);C.set_offline(False)
    # removed
    adm('remove',slot=slot('E461-A'));cc.evaluate('ATLAS.checkIn(true)');cc.wait_for_timeout(300);idle(cc);fresh(cc);check('REMOVED: back to asking for a code',locked(cc) and cc.is_visible('#gatecode'),cc.inner_text('#gate h2'))
    r=adm('code',name='SPARE-A',person='X');k=[q['slot'] for q in r['codes']][0];adm('remove',slot=k);v=ask({'do':'setup','code':r['code'].replace('-','')});check('a canceled code does not work',not v['ok'],v['message'])
    l=adm('list')['log'];check('every change is written down with who did it',any('LOST' in x[2] and 'Test' in x[2] for x in l) and len(l)>10,f'{len(l)} lines, newest: {l[0][1:]}')
    check('no script errors',not errs,errs)
g.kill();print('RESULT:','ALL PASSED' if not fails else f'{fails} FAILED');sys.exit(bool(fails))
