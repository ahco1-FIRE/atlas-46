"""iPad test: one whole call from start to finish on WebKit, the browser engine inside every iPad.
It is the engine, not a real iPad, so camera, microphone, GPS and the home-screen icon still need a real one.
Run: python3 tests/ipad.py   (first time: python3 -m playwright install webkit)"""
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
g_=t+'/src/app/gate.js';x_=open(g_).read();assert 'const LOCK = true' in x_;open(g_,'w').write(x_.replace('const LOCK = true','const LOCK = false')) # the lock screen has its own test: tests/access.py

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

def pdf(b): open(t+'/r.pdf','wb').write(base64.b64decode(b));return subprocess.run(['pdftotext','-layout',t+'/r.pdf','-'],capture_output=True,text=True).stdout
def until(f,sec=30):
    for _ in range(sec*4):
        if f(): return True
        time.sleep(.25)
    return False
op.open(G+'/people',data=json.dumps([['901','Pat Example','pexample@ahco1.com','Yes'],['902','Sam Sample','ssample@ahco1.com','Yes']]).encode()).read()
with sync_playwright() as p:
    b=p.webkit.launch()
    for name,w,h in [('iPad upright',810,1080),('iPad sideways',1080,810)]:
        c=b.new_context(viewport={'width':w,'height':h},has_touch=True,device_scale_factor=2,user_agent='Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1');pg=c.new_page();pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.goto(url);ok=True
        try: pg.wait_for_selector('#saved[data-state=good]',timeout=20000)
        except Exception: ok=False
        check(name+': every file is stored for no-signal use',ok,pg.inner_text('#saved'))
        pg.click('#uploads');pg.wait_for_function('typeof ATLAS==="object"');pg.evaluate('c=>ATLAS.setup(c)',get('/code/SPARE-'+('A' if w<h else 'B')).decode());pg.click('#renameopen');pg.click('#renamepick >> text="E461"');pg.click('#renamepick >> text="'+('A' if w<h else 'B')+'"');tab=pg.input_value('#newname');pg.click('#namer > button');pg.wait_for_function('t=>document.querySelector("#pname").textContent===t',arg=tab);check(name+': links to Drive with a tapped name',tab in ('E461-A','E461-B') and pg.inner_text('#pname')==tab,tab)
        until(lambda:pg.evaluate('ATLAS.roster().then(r=>r.length)')==2);pg.click('.home');pg.wait_for_selector('#reports')
        # Signal goes away: the stand-in for Google stops answering
        mode('portal');pg.click('#reports');pg.click('#new');pg.wait_for_selector('#one:not([hidden])');ad=f'{w} iPad Rd';pg.fill('#address',ad);pg.fill('#number','105' if w<h else '106');pg.fill('#by','901');pg.click('#bylist button');pg.fill('#writer','902');pg.click('#bylist button')
        pg.set_input_files('#photo',{'name':'a.png','mimeType':'image/png','buffer':png});pg.wait_for_selector('#labels:not([hidden])');pg.click('#chips >> text="Side A"');pg.click('#drawopen');pg.wait_for_selector('#drawpanel:not([hidden])');pg.locator('#canvas').scroll_into_view_if_needed();q=pg.locator('#canvas').bounding_box();pg.mouse.move(q['x']+60,q['y']+60);pg.mouse.down();pg.mouse.move(q['x']+160,q['y']+120,steps=5);pg.mouse.up();pg.wait_for_timeout(300);v=pg.evaluate('report.items[0].marks.length');pg.click('#drawdone');check(name+': photo, label and drawing',v==1,v)
        pg.click('#addnote');pg.fill('#note','Smoke from the oven, no fire.');pg.click('#noteform button');pg.click('#types [data-say="Cooking mishap"]');pg.wait_for_timeout(300);pg.click('[data-a="Investigation"]') if pg.locator('[data-a="Investigation"]').count() else pg.locator('.q[data-id=actions] button').first.click()
        pg.click('#people >> text="901 Pat Example"');pg.click('#units [data-unit="E461"]');pg.wait_for_timeout(200)
        wide=[]
        for s in ['call','media','typestep','actstep','crewstep','finish']:
            pg.click(f'#tabs [data-step={s}]');pg.wait_for_timeout(150);wide.append(pg.evaluate('document.documentElement.scrollWidth-innerWidth'))
            if shots: pg.screenshot(path=f'{shots}/ipad-{w}-{s}.png')
        check(name+': every tab fits the screen',max(wide)<=0,wide)
        pg.click('#mailgo');pg.wait_for_function('document.querySelector("#mailgo").textContent=="Submit"');v=pg.inner_text('#receipts');check(name+': with no connection it says it has not been sent','Confirmed' not in v and v!='',v)
        pg.reload();pg.wait_for_selector('#one:not([hidden])');v=pg.input_value('#address');check(name+': nothing lost when the app is closed and opened',v==ad,v)
        no=__import__('time').strftime('%y')+('-0105' if w<h else '-0106')
        mode('ok');pg.click('#tabs [data-step=finish]');pg.click('#mailgo');ok=until(lambda:'Confirmed' in pg.inner_text('#receipts'));f={x['name']:x for x in peek()['files'] if ad in x['folder'] or no in x['folder']};x=pdf(f['Field notes.pdf']['b64']) if 'Field notes.pdf' in f else ''
        check(name+': CONFIRMED in Drive: notes, photo and drawing, with the RMS number',ok and {n for n in f if not n.startswith('Attendance, ')}=={'Field notes.pdf','Photo 1.png','Photo 1 marked.jpg'} and sum(n.startswith('Attendance, ') for n in f)==1 and no in x and 'Smoke from the oven' in x and 'Side A' in x and 'Pat Example' in x,[pg.inner_text('#receipts'),sorted(f)])
        n=len(peek()['mails']);pg.click('#mailto >> text="Sam Sample"');pg.click('#mailgo');ok=until(lambda:'Email to Sam Sample: sent' in pg.inner_text('#receipts'));check(name+': one email to the one person picked',ok and [m['to'] for m in peek()['mails'][n:]]==['ssample@ahco1.com'],[m['to'] for m in peek()['mails'][n:]])
        pg.click('#one .home');pg.wait_for_selector('#reports');check(name+': Home works',pg.inner_text('#uploads .value').startswith('0'),pg.inner_text('#uploads'))
        if w>h:
            srv.shutdown();srv.server_close();pg.goto(url);pg.wait_for_selector('#reports');pg.click('#reports');pg.click('#new');pg.wait_for_selector('#one:not([hidden])');pg.fill('#address','No Site Rd');pg.click('#calls');pg.wait_for_selector('#list li');until(lambda:'No Site Rd' in pg.inner_text('#list'));v=pg.inner_text('#list');check('the website switched off completely: the app still opens and takes a new call','No Site Rd' in v,v[:120])
        c.close()
    b.close()
errs=[e for e in errs if not ('api.weather.gov' in e and 'access control checks' in e)] # the weather service refusing or being down is not our error
check('no script errors',not errs,errs);g.kill();print('RESULT:','ALL PASSED' if not fails else f'{fails} FAILED');sys.exit(bool(fails))
