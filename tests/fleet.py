"""Fleet test: three separate tablets, one publish. One tablet is offline when it goes out.
Uses the app's real 5 minute timer with a fast-forwarded clock."""
import http.server,threading,functools,shutil,subprocess,tempfile,os,sys
from playwright.sync_api import sync_playwright
root=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..');t=tempfile.mkdtemp();fails=0
shutil.copytree(root,t+'/src',ignore=shutil.ignore_patterns('.git'))
g_=t+'/src/app/gate.js';x_=open(g_).read();assert 'const LOCK = true' in x_;open(g_,'w').write(x_.replace('const LOCK = true','const LOCK = false')) # the lock screen has its own test: tests/access.py
subprocess.run(['node',t+'/src/tools/build.mjs'],check=True,capture_output=True);shutil.copytree(t+'/src/app',t+'/s/a')
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
    def copyfile(s,a,b):
        try: super().copyfile(a,b)
        except (BrokenPipeError,ConnectionResetError): pass
# Each tablet gets its own connection to the same published files, so one can be truly cut off.
def serve(port=0):
    s=http.server.ThreadingHTTPServer(('127.0.0.1',port),functools.partial(H,directory=t+'/s'));s.daemon_threads=True
    threading.Thread(target=s.serve_forever,daemon=True).start();return s
def stop(s): s.shutdown();s.server_close()
srv=[serve() for _ in range(3)];port=[x.server_address[1] for x in srv];url=[f'http://127.0.0.1:{q}/a/' for q in port]
def check(n,ok,saw):
    global fails;fails+=not ok;print('PASS' if ok else 'FAIL',n,'| saw:',saw)
HIDE='v=>{Object.defineProperty(document,"hidden",{value:v,configurable:true});document.dispatchEvent(new Event("visibilitychange"))}'
WAIT='navigator.serviceWorker.getRegistration().then(r=>!!r.waiting)'
def until(pg,js,want=True):
    for _ in range(40):
        try:
            if pg.evaluate(js)==want: return True
        except Exception: pass
        pg.wait_for_timeout(200)
    return False
ver=lambda pg:pg.inner_text('#version')
with sync_playwright() as p:
    b=p.chromium.launch();tabs=[]
    for i in range(3):
        u=url[i]
        c=b.new_context();pg=c.new_page();pg.goto(u);pg.wait_for_selector('#saved[data-state=good]');pg.close()
        pg=c.new_page();pg.clock.install();pg.goto(u);pg.wait_for_selector('#saved[data-state=good]');tabs.append((c,pg))
    check('all three start on the same version',len({ver(x) for _,x in tabs})==1,[ver(x) for _,x in tabs])
    stop(srv[2])
    open(t+'/src/VERSION','w').write('2.0.0');subprocess.run(['node',t+'/src/tools/build.mjs'],check=True,capture_output=True);shutil.copy(t+'/src/app/sw.js',t+'/s/a')
    for _,x in tabs: x.clock.run_for(5*60*1000+1000)
    r=[until(x,WAIT) for _,x in tabs[:2]];r2=tabs[2][1].evaluate(WAIT);check('offline tablet has not received it',not r2,r2);check('both connected tablets fetched it with nobody touching them',all(r),r)
    for _,x in tabs: x.evaluate(HIDE,True)
    r=[until(x,'document.querySelector("#version").textContent','Version 2.0.0') for _,x in tabs[:2]];check('both switched when put away',all(r),[ver(x) for _,x in tabs[:2]])
    x=tabs[2][1];x.reload();x.wait_for_selector('#saved[data-state=good]');check('offline tablet still opens and works on the old version','2.0.0' not in ver(x),ver(x)+', '+x.inner_text('#saved .value'))
    srv[2]=serve(port[2]);x.evaluate('dispatchEvent(new Event("online"))');r=until(x,WAIT);check('it fetched the update when Wi-Fi came back',r,r)
    x.evaluate(HIDE,True);until(x,'document.querySelector("#version").textContent','Version 2.0.0');check('all three end on the same version',{ver(x) for _,x in tabs}=={'Version 2.0.0'},[ver(x) for _,x in tabs])
    for q in srv: stop(q)
    for c,x in tabs: x.reload();x.wait_for_selector('#saved[data-state=good]')
    check('all three open offline on the new version',all('2.0.0' in ver(x) for _,x in tabs),[x.inner_text('#saved .value') for _,x in tabs])
print('RESULT:','ALL PASSED' if not fails else f'{fails} FAILED');sys.exit(bool(fails))
