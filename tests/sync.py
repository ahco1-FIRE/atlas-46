"""Sync test. Saves with no internet, kills the app, brings the internet back, and checks what reached the (stand-in) Drive byte for byte.
Runs the real receiver code. Run: python3 tests/sync.py"""
import base64,functools,http.server,json,os,re,shutil,signal,subprocess,sys,tempfile,threading,time,urllib.parse,urllib.request
from playwright.sync_api import sync_playwright
root=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..');t=tempfile.mkdtemp();fails=0;shots=os.environ.get('SHOTS')
def check(n,ok,saw):
    global fails;fails+=not ok;print('PASS' if ok else 'FAIL',n,'| saw:',saw)
g=None
def google(port=0):
    global g;g=subprocess.Popen(['node',root+'/tests/fake-google.mjs',str(port)],stdout=subprocess.PIPE,text=True);return int(g.stdout.readline())
gp=google();G=f'http://127.0.0.1:{gp}'
op=urllib.request.build_opener(urllib.request.ProxyHandler({}));get=lambda p:op.open(G+p,data=b'').read()
cards=lambda:[f for f in json.loads(get('/peek'))['files'] if f['name'].startswith('Tablet profile')]
def peek(): # the card each tablet files about itself is checked on its own at the end
    a=json.loads(get('/peek'));a['files']=[f for f in a['files'] if not f['name'].startswith('Tablet profile')];return a
mode=lambda m:get('/mode/'+m)
shutil.copytree(root,t+'/src',ignore=shutil.ignore_patterns('.git'));js=t+'/src/app/sync.js';s=open(js).read()
s,n=re.subn(r"const RECEIVER = '.*?';",f"const RECEIVER = '{G}/exec';",s);assert n==1;assert s.count('go(); }, 30000);')==1;s=s.replace("go(); }, 30000);","go(); }, 3000);");open(js,'w').write(s)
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
def opened(p,prof,offline,page='uploads.html#test'):
    c=p.chromium.launch_persistent_context(f'{t}/{prof}',viewport={'width':800,'height':1280},args=['--remote-debugging-port=0']);c.set_offline(offline)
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
def link(pg,name,code=None): # through the real lock screen
    pg.wait_for_selector('#gatecode');pg.fill('#gatecode',code or get('/code/'+urllib.parse.quote(name)).decode());pg.click('#gatego')
notes=lambda:[f for f in peek()['files'] if f['name'].endswith('.txt')]
with sync_playwright() as p:
    c,pg=opened(p,'A',False,'');pg.wait_for_selector('#saved[data-state=good]',state='attached')
    pg.wait_for_selector('#gate');check('a new device shows only the lock screen',not pg.is_visible('#reports') and not pg.is_visible('#uploads'),pg.inner_text('#gate h2'))
    link(pg,'Test Tablet','WRONGCODE234');pg.wait_for_function('document.querySelector("#gate .msg").textContent.includes("not right")');check('wrong code is refused',True,pg.inner_text('#gate .msg'))
    code=get('/code/Test%20Tablet').decode();link(pg,'Test Tablet',code.lower());pg.wait_for_selector('#gate',state='detached');pg.wait_for_selector('#reports');pg.click('#uploads');pg.wait_for_function('document.querySelector("#detail").textContent.includes("Test Tablet")');check('right code turns the tablet on, dashes and small letters allowed','Test Tablet' in pg.inner_text('#detail'),pg.inner_text('#detail'))
    c.set_offline(True);saveone(pg,'Airplane mode entry with photo',True);v=count(pg,1);check('NO INTERNET: entry saved, count shows 1',v=='1',v);check('nothing in Drive yet',not peek()['files'],len(peek()['files']))
    if shots: pg.screenshot(path=shots+'/uploads-waiting.png',full_page=True)
    kill('A')
    try: c.close()
    except Exception: pass
    c,pg=opened(p,'A',True);v=count(pg,1);check('app killed (like a dead battery) and reopened offline: still 1',v=='1',v)
    pg.fill('#text','half typed');pg.reload();v=pg.input_value('#text');check('half-typed note survives a restart',v=='half typed',v);pg.fill('#text','')
    mode('portal');c.set_offline(False);pg.wait_for_timeout(5000);v=pg.inner_text('#wait .value');check('Wi-Fi sign-in page is not mistaken for arrival',v=='1' and not peek()['files'],v)
    mode('damage');pg.wait_for_timeout(5000);v=pg.inner_text('#wait .value');check('damaged upload is refused and kept',v=='1' and not peek()['files'],v+', '+pg.inner_text('#detail'))
    mode('lostanswer');pg.wait_for_timeout(5000);v=pg.inner_text('#wait .value');check('signal drops before Drive answers: kept on tablet',v=='1',v+f', Drive has {len(peek()["files"])}')
    mode('ok');v=count(pg,0);check('RECONNECTED: uploads with nobody touching it, count 0',v=='0',v)
    f=peek()['files'];check('exactly one note and one photo, no duplicates',len(f)==2,[x['folder']+' / '+x['name'] for x in f])
    ph=[x for x in f if '.png' in x['name']];check('photo matches byte for byte',base64.b64decode(ph[0]['b64'])==png,f'{len(png)} bytes')
    tx=base64.b64decode(notes()[0]['b64']).decode();check('note says what was typed and who wrote it','Airplane mode entry with photo' in tx and 'Written by: Lt. Test' in tx,repr(tx))
    left=pg.evaluate('new Promise(r=>{const q=indexedDB.open("atlas46-sync");q.onsuccess=()=>{const g=q.result.transaction("files").objectStore("files").count();g.onsuccess=()=>r(g.result)}})');check('tablet cleared its copy after arrival',left==0,left)
    if shots: pg.screenshot(path=shots+'/uploads-done.png',full_page=True)
    mode('slow')
    for i in range(3): saveone(pg,f'quick {i}')
    v=count(pg,0,30);n=len(notes());check('saving while another is uploading: all arrive once',v=='0' and n==4,f'count {v}, notes {n}');mode('ok')
    cam=pg.get_attribute('#camera','capture');pg.fill('#text','two photos');v=pg.inner_text('#savemsg');check('old Saved message clears when a new note is started',v=='',repr(v));pg.set_input_files('#camera',root+'/app/icons/icon-192.png');pg.set_input_files('#photo',root+'/app/icons/icon-512.png');v=pg.inner_text('#picked');before=len(peek()['files'])
    if shots: pg.screenshot(path=shots+'/two-photos.png',full_page=True)
    pg.click('#entry button');pg.wait_for_function('document.querySelector("#text").value===""');count(pg,0);n=len(peek()['files'])-before;check('camera button asks for the back camera; a camera photo and a chosen photo both arrive',cam=='environment' and v=='2 photos added' and n==3,f'{cam}, {v}, {n} files arrived')
    # one page closed, background worker finishes
    c.set_offline(True);saveone(pg,'closed app entry');n0=len(notes());pg.goto('about:blank');c.set_offline(False)
    cdp=c.new_cdp_session(pg);regs=[];cdp.on('ServiceWorker.workerRegistrationUpdated',lambda e:regs.extend(e['registrations']));cdp.send('ServiceWorker.enable');pg.wait_for_timeout(500)
    cdp.send('ServiceWorker.dispatchSyncEvent',{'origin':url[:-1],'registrationId':regs[0]['registrationId'],'tag':'atlas46-upload','lastChance':False})
    for _ in range(40):
        if len(notes())>n0: break
        pg.wait_for_timeout(200)
    check('app closed: the background worker uploads by itself when Android wakes it',len(notes())==n0+1,f'notes {n0} then {len(notes())}')
    pg.goto(url+'uploads.html#test');c.set_offline(True);saveone(pg,'two screens entry')
    # two screens open together
    c2pg=c.new_page();c2pg.goto(url+'uploads.html#test');c.set_offline(False);v=count(pg,0);pg.wait_for_timeout(1000);n=len(notes());check('two screens open: still sent only once',v=='0' and n==7,f'count {v}, notes {n}');c2pg.close()
    # second tablet for a different position
    d,pd=opened(p,'B',False,'uploads.html#test');link(pd,'Safety Officer');pd.wait_for_selector('#gate',state='detached');saveone(pd,'second tablet');v=count(pd,0);pd.wait_for_timeout(500);fo=sorted({x['folder'] for x in notes()});check('each tablet files into its own folder',v=='0' and fo==['Safety Officer','Test Tablet'],fo);d.close()
    get('/block');saveone(pg,'after block');pg.wait_for_timeout(1500);v=pg.inner_text('#wait .value');check('blocked tablet cannot upload, and loses nothing',v=='1' and len(notes())==8,v+', '+pg.inner_text('#detail'))
    pg.evaluate('localStorage.removeItem("atlas46-used")');pg.goto('about:blank');pg.goto(url+'uploads.html#test');link(pg,'Test Tablet');pg.wait_for_selector('#gate',state='detached');v=count(pg,0);check('linking it again sends what was waiting',v=='0' and len(notes())==9,v)
    for n,w,h in [('portrait',667,1016),('landscape',1016,667),('phone',360,740)]:
        pg.set_viewport_size({'width':w,'height':h});o=pg.evaluate('document.documentElement.scrollWidth-innerWidth');check('uploads page fits '+n,o<=0,o)
    pg.wait_for_timeout(1500);v=[(f['folder'],f['name']) for f in cards()];ids={n for _,n in v};check('one profile card per tablet, not one per upload, and the two tablets have different IDs',len(v)==2 and len(ids)==2 and {d for d,_ in v}=={'Test Tablet','Safety Officer'},v)
    c.set_offline(True)
    pg.goto(url);v=count(pg,0,5,'#uploads .value');check('home opens offline with the count',v=='0',v)
    if shots: pg.set_viewport_size({'width':667,'height':1016});pg.wait_for_timeout(500);pg.screenshot(path=shots+'/home.png')
    check('no script errors',not errs,errs);c.close()
g.kill();print('RESULT:','ALL PASSED' if not fails else f'{fails} FAILED');sys.exit(bool(fails))
