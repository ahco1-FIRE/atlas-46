"""No internet: the symbol shows on every tablet screen, and everything that needs internet turns gray and opens nothing. Run: python3 tests/offline.py"""
import functools,http.server,os,sys,threading,time
from playwright.sync_api import sync_playwright
import unlocked
root=unlocked.copy(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'));fails=0;shots=os.environ.get('SHOTS');ping=['ok']
def check(n,ok,saw=''):
    global fails;fails+=not ok;print('PASS' if ok else 'FAIL',n,'| saw:',saw,flush=True)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
    def do_GET(s):
        if 'ping.txt' in s.path and ping[0]!='ok':
            if ping[0]=='once': ping[0]='ok'
            b=b'<html>Sign in to this Wi-Fi</html>';s.send_response(200);s.send_header('Content-Length',str(len(b)));s.end_headers();s.wfile.write(b);return
        super().do_GET()
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=root+'/app'));srv.daemon_threads=True;threading.Thread(target=srv.serve_forever,daemon=True).start();u=f'http://127.0.0.1:{srv.server_address[1]}/'
OFF='document.documentElement.classList.contains("offline")'
MARK="()=>[...document.querySelectorAll('.offmark')].filter(e=>e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {w:Math.round(r.width),h:Math.round(r.height),inside:r.left>=0&&r.right<=innerWidth&&r.top>=0,clear:e.contains(hit)}})"
pages=['','sizeup.html','plans.html','preplans.html','boxes.html','reports.html','walk.html','uploads.html','conditions.html']
with sync_playwright() as p:
    b=p.chromium.launch();c=b.new_context(viewport={'width':800,'height':1280});pg=c.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.goto(u);pg.wait_for_selector('#saved[data-state=good]');pg.wait_for_selector('#net[data-state=good]')
    check('WITH internet: no symbol, nothing gray',not pg.evaluate(OFF) and pg.evaluate(MARK)==[],pg.inner_text('#net .value'))
    high="()=>[...document.querySelectorAll('.apps a')].filter(e=>!e.hidden).map(e=>Math.round(e.getBoundingClientRect().top))"
    size=[(800,1280),(1280,800),(1024,600),(960,540),(360,740)];pg.evaluate("document.querySelector('#officers').hidden=false");before={}
    for w,h in size: pg.set_viewport_size({'width':w,'height':h});pg.wait_for_timeout(80);before[w]=pg.evaluate(high)
    c.set_offline(True);pg.wait_for_function(OFF);pg.evaluate("document.querySelector('#officers').hidden=false")
    for w,h in size:
        pg.set_viewport_size({'width':w,'height':h});pg.wait_for_timeout(80);m=pg.evaluate(MARK);v=pg.evaluate(high);o=pg.evaluate('document.documentElement.scrollWidth-innerWidth')
        check(f'HOME {w}x{h}: the symbol shows, fits, and is not covered',len(m)==1 and m[0]['inside'] and m[0]['clear'] and m[0]['h']>=(40 if w>600 else 32) and o<=0,m)
        check(f'HOME {w}x{h}: no button moves when the internet goes',v==before[w],v)
        check(f'HOME {w}x{h}: the symbol is clear of the name, slogan and chat',pg.evaluate("()=>{const r=document.querySelector('.offmark').getBoundingClientRect();return ['h1','.slogan','#gchat'].every(q=>{const e=document.querySelector(q),g=document.createRange();g.selectNodeContents(e);return [...(q[0]==='#'?[e.getBoundingClientRect()]:g.getClientRects())].every(t=>t.left>=r.right||t.right<=r.left||t.top>=r.bottom||t.bottom<=r.top)})}"))
        if shots: pg.screenshot(path=f'{shots}/off-{w}.png')
    pg.set_viewport_size({'width':800,'height':1280});check('the words on the home screen say so too',pg.inner_text('#net .value')=='Offline. Tablet data only.' and pg.inner_text('#conditions small')=='Needs internet',pg.inner_text('#net .value'))
    for k in ('gchat','officers','conditions'):
        pg.evaluate("document.querySelector('#officers').hidden=false");pg.click('#'+k);pg.wait_for_timeout(250);check(f'GRAY {k}: a tap opens nothing and says why',pg.url==u and 'needs internet' in pg.inner_text('#netnote') and pg.locator('#chatrules').count()==0,pg.inner_text('#netnote'))
    pg.click('.offmark');check('a tap on the symbol explains it','saved on this tablet' in pg.inner_text('#netnote'),pg.inner_text('#netnote'))
    pg.click('#reports');pg.wait_for_url('**/reports.html');check('what works offline still opens',True,pg.url[-13:])
    for w,h in ((800,1280),(360,740)):
        pg.set_viewport_size({'width':w,'height':h})
        for q in pages:
            pg.goto(u+q);pg.wait_for_timeout(350);hidden=pg.evaluate("![...document.querySelectorAll('#top2,header.bar,main>header')].some(e=>e.getClientRects().length)");m=pg.evaluate(MARK);o=pg.evaluate('document.documentElement.scrollWidth-innerWidth')
            check(f'{w}: {q or "home"} shows the symbol',(hidden and q=='walk.html') or (len(m)==1 and m[0]['inside'] and m[0]['clear'] and o<=0),m if not hidden else 'screen not open without company data')
    pg.set_viewport_size({'width':800,'height':1280});pg.goto(u+'reports.html');pg.click('text=New call');pg.wait_for_timeout(500);m=pg.evaluate(MARK);check('inside a call in Field Notes it shows too',len(m)==1 and m[0]['clear'],m)
    pg.evaluate("()=>{const a=document.createElement('a');a.href='https://example.com/';a.textContent='x';a.id='zz';document.querySelector('header.bar').append(a);self.hit=0;a.onclick=()=>{self.hit=1};}");pg.evaluate("document.querySelector('#zz').click()");check('any link to another website is caught by itself',pg.evaluate('hit')==0 and 'reports.html' in pg.url,pg.url[-20:])
    c.set_offline(False);pg.wait_for_function('!'+OFF,timeout=9000);check('INTERNET BACK: the symbol goes away by itself',pg.evaluate(MARK)==[])
    pg.goto(u);pg.wait_for_selector('#net[data-state=good]');check('and the buttons work again',pg.inner_text('#conditions small')!='Needs internet',pg.inner_text('#conditions small'))
    ping[0]='once';pg.evaluate('SIGNAL.check()');pg.wait_for_timeout(300);v=pg.evaluate(OFF);pg.wait_for_timeout(2200);check('ONE slow answer does not flash the symbol',not v and not pg.evaluate(OFF))
    ping[0]='portal';pg.evaluate('SIGNAL.check()');pg.wait_for_timeout(2500);check('WI-FI WITH NO INTERNET (a sign-in page) counts as offline',pg.evaluate(OFF) and pg.evaluate('navigator.onLine'),pg.inner_text('#net .value'))
    check('no script errors',not errs,errs)
print('RESULT:','ALL PASSED' if not fails else f'{fails} FAILED');sys.exit(bool(fails))
