"""Smoke test. Serves a copy of the app, stops the server for real, and proves the app still opens.
Run: python3 tests/smoke.py"""
import http.server, os, shutil, subprocess, sys, tempfile, threading, functools
from playwright.sync_api import sync_playwright
import unlocked
root=unlocked.copy(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
shots=os.environ.get('SHOTS'); tmp=tempfile.mkdtemp(); fails=0
site=f'{tmp}/site/atlas-46'; shutil.copytree(f'{root}/app',site)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
    def copyfile(self,a,b):
        try: super().copyfile(a,b)
        except (BrokenPipeError,ConnectionResetError): pass
def serve(port=0):
    s=http.server.ThreadingHTTPServer(('127.0.0.1',port),functools.partial(H,directory=f'{tmp}/site'))
    s.daemon_threads=True; threading.Thread(target=s.serve_forever,daemon=True).start(); return s
def stop(s): s.shutdown(); s.server_close()
def check(name,ok,saw):
    global fails; fails+=not ok; print(('PASS' if ok else 'FAIL'),name,'| saw:',saw)
val=lambda pg,i: pg.inner_text(f'#{i} .value')
def wait(pg,i,txt):
    try: pg.wait_for_function('([i,t])=>document.querySelector("#"+i+" .value").textContent.includes(t)',arg=[i,txt],timeout=9000)
    except Exception: pass
    return val(pg,i)
s=serve(); port=s.server_address[1]; url=f'http://127.0.0.1:{port}/atlas-46/'
with sync_playwright() as p:
    ctx=p.chromium.launch_persistent_context(f'{tmp}/prof',viewport={'width':800,'height':1280})
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.goto(url)
    v=wait(pg,'saved','Ready'); check('first visit saves every file','Ready' in v,v)
    v=wait(pg,'net','Connected'); check('internet shown as connected',v=='Connected',v)
    cdp=ctx.new_cdp_session(pg); e=cdp.send('Page.getInstallabilityErrors')['installabilityErrors']; check('Chrome says it can be installed',not e,e)
    ctx.close(); stop(s)
    r=subprocess.run(['curl','-s','-o','/dev/null','-w','%{http_code}','--noproxy','*',url],capture_output=True,text=True).stdout
    check('server is really off',r=='000',r)
    ctx=p.chromium.launch_persistent_context(f'{tmp}/prof',viewport={'width':800,'height':1280})
    pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e))); pg.goto(url)
    check('COLD START with no server: name shows',pg.inner_text('h1')=='ATLAS 46',pg.inner_text('h1'))
    check('slogan shows',pg.inner_text('.slogan')=='Situational awareness for every call.',pg.inner_text('.slogan'))
    v=wait(pg,'saved','Ready'); check('files still saved','Ready' in v,v)
    v=wait(pg,'net','Off'); check('internet shown as off','Off' in v,v)
    f=pg.evaluate('document.fonts.ready.then(()=>[...document.fonts].filter(f=>f.status=="loaded").length)'); check('fonts load offline',f==4,f)
    for n,w,h in [('tablet-portrait',800,1280),('tablet-landscape',1280,800),('small-tablet-landscape',960,540),('phone',360,740),('ipad',820,1180)]:
        pg.set_viewport_size({'width':w,'height':h}); pg.wait_for_timeout(150)
        o=pg.evaluate('[document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight]')
        check(f'fits {n} {w}x{h}',o[0]<=0 and o[1]<=0,f'overflow {o}')
        if shots: pg.screenshot(path=f'{shots}/{n}.png')
        if n!='phone': # with every button an officer can have. A phone may scroll.
            pg.evaluate("document.querySelectorAll('#officers,#conditions').forEach(e=>{e.dataset.was=e.hidden;e.hidden=false})"); pg.wait_for_timeout(100)
            o=pg.evaluate('[document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight]')
            check(f'fits {n} {w}x{h} with every button showing',o[0]<=0 and o[1]<=0,f'overflow {o}')
            if shots: pg.screenshot(path=f'{shots}/{n}-all.png')
            pg.evaluate("document.querySelectorAll('#officers,#conditions').forEach(e=>{e.hidden=e.dataset.was==='true'})")
    # update: publish a corrupt version, then a good one
    shutil.copytree(root,f'{tmp}/src',ignore=shutil.ignore_patterns('.git')); open(f'{tmp}/src/VERSION','w').write('9.9.9')
    subprocess.run(['node',f'{tmp}/src/tools/build.mjs'],check=True,capture_output=True)
    shutil.copy(f'{tmp}/src/app/sw.js',site); open(f'{site}/app.css','a').write('/*damaged*/')
    s=serve(port); hide='''v=>{Object.defineProperty(document,"hidden",{value:v,configurable:true});document.dispatchEvent(new Event("visibilitychange"))}'''
    pg.goto(url); pg.wait_for_timeout(2500); pg.evaluate(hide,True); pg.wait_for_timeout(1000); pg.goto(url); wait(pg,'saved','Ready')
    v=pg.inner_text('#version'); check('damaged update is refused, old version kept','9.9.9' not in v and v!='',v)
    shutil.copy(f'{root}/app/app.css',site); pg.goto(url)
    pg.evaluate('navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>1)')
    for _ in range(40):
        if pg.evaluate('navigator.serviceWorker.getRegistration().then(r=>!!r.waiting)'): break
        pg.wait_for_timeout(200)
    v=pg.inner_text('#version'); check('good update waits while app is in use','9.9.9' not in v,v)
    pg.evaluate(hide,True)
    try: pg.wait_for_function('document.querySelector("#version").textContent.includes("9.9.9")',timeout=9000)
    except Exception: pass
    v=pg.inner_text('#version'); check('good update applies once app is put away','9.9.9' in v,v)
    ctx2=p.chromium.launch_persistent_context(f'{tmp}/new',viewport={'width':800,'height':1280})
    ip=ctx2.new_page(); ip.on('pageerror',lambda e:errs.append(str(e))); ip.goto(url+'install.html')
    ip.evaluate('navigator.serviceWorker.ready.then(()=>1)'); ip.goto(url+'install.html'); h=ip.inner_text('h1'); check('new device: install page opens and is not replaced by the app',h.startswith('Put ATLAS 46'),h)
    ip.evaluate('document.fonts.ready.then(()=>1)')
    e=ctx2.new_cdp_session(ip).send('Page.getInstallabilityErrors')['installabilityErrors']; check('new device: can install from that page',not e,e)
    o=ip.evaluate('document.documentElement.scrollWidth-innerWidth'); check('install page fits',o<=0,o)
    if shots: ip.screenshot(path=f'{shots}/install.png',full_page=True)
    ctx2.set_offline(True); ip.goto(url); v=wait(ip,'saved','Ready'); check('new device: app opens offline after install page only','Ready' in v,v); ctx2.close()
    check('no script errors',not errs,errs); ctx.close(); stop(s)
print('RESULT:', 'ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(bool(fails))
