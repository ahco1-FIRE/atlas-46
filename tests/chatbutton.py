"""The Chat button on the tablet home screen. Run: python3 tests/chatbutton.py"""
import http.server, os, sys, threading, functools
from playwright.sync_api import sync_playwright
import unlocked
root=unlocked.copy(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')); shots=os.environ.get('SHOTS'); fails=0
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=f'{root}/app')); s.daemon_threads=True; threading.Thread(target=s.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{s.server_address[1]}/'; ROOM='chat.google.com/room/AAQAkBnSObs'
def check(n,ok,saw):
    global fails; fails+=not ok; print('PASS' if ok else 'FAIL',n,'| saw:',saw)
DROID='Mozilla/5.0 (Linux; Android 14; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
IPAD='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'
with sync_playwright() as p:
    b=p.chromium.launch()
    for name,ua in (('Android',DROID),('iPad',IPAD)):
        c=b.new_context(user_agent=ua,viewport={'width':1280,'height':800}); pg=c.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.goto(url)
        pg.wait_for_selector('#gchat:not([hidden])',timeout=9000); h=pg.get_attribute('#gchat','href')
        if name=='Android': check('Android opens the Google Chat app, web page if missing',h.startswith('intent://'+ROOM+'#Intent;') and 'package=com.google.android.apps.dynamite' in h and 'browser_fallback_url=https%3A%2F%2F' in h and h.endswith(';end'),h)
        else: check('iPad gets the ordinary address',h=='https://'+ROOM and pg.get_attribute('#gchat','target')=='_blank',h)
        # every button at once: the fullest the screen can be
        for w,hh in ((800,1280),(1280,800),(1024,600),(960,540),(820,1180),(1180,820),(360,740)):
            pg.set_viewport_size({'width':w,'height':hh})
            # every button showing at once, with Chat and without it: Chat must never take room or cover the name
            o=pg.evaluate("""()=>{const $=i=>document.getElementById(i);for(const i of ['officers','conditions'])$(i).hidden=false;$('officers').querySelector('small').textContent='2 calls need an officer';$('conditions').querySelector('small').textContent='Weather, rivers, traffic cameras';
              const tall=()=>document.documentElement.scrollHeight;$('gchat').hidden=true;const before=tall();$('gchat').hidden=false;const r=$('gchat').getBoundingClientRect(),hit=[];
              for(const q of ['h1','.slogan','.apps']){const e=document.querySelector(q),g=document.createRange();g.selectNodeContents(e);for(const t of g.getClientRects())if(t.width&&t.left<r.right&&t.right>r.left&&t.top<r.bottom&&t.bottom>r.top)hit.push(q)}
              return {added:tall()-before,wide:document.documentElement.scrollWidth-innerWidth,size:[r.width|0,r.height|0],hit}}""")
            check(f'{name} {w}x{hh} takes no room, covers nothing, big enough for gloves',o['added']<=0 and o['wide']<=0 and not o['hit'] and min(o['size'])>=48,o)
            if shots: pg.screenshot(path=f'{shots}/{name}-{w}x{hh}.png')
        check(f'{name} the button says Operations Chat',pg.inner_text('#gchat').strip()=='Operations Chat' and pg.get_attribute('#gchat','aria-label')=='Operations Chat',pg.inner_text('#gchat'))
        # the rules, before the chat opens
        pg.evaluate("window.went=[];document.addEventListener('click',e=>{const a=e.target.closest('a[href*=\"chat.google\"]');if(a&&!e.defaultPrevented){went.push([a.href,a.target]);e.preventDefault()}})")
        for w,hh in ((1280,800),(960,540),(820,1180),(360,740)):
            pg.set_viewport_size({'width':w,'height':hh}); pg.click('#gchat'); d=pg.locator('#chatrules'); t=d.inner_text()
            f=pg.evaluate("()=>{const d=document.getElementById('chatrules'),r=d.getBoundingClientRect();return [d.scrollHeight-d.clientHeight,r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth,Math.min(...[...d.querySelectorAll('.acts>*')].map(x=>x.offsetHeight))]}")
            check(f'{name} {w}x{hh} the rules show first, whole, nothing to scroll',all(x in t for x in ('active firefighters only','never for giving orders','Incident Command by radio or direct landline','emergency communications only','situational awareness','radio chatter','Non-sensitive','Never include PII','may be retained')) and f[0]<=0 and f[1] and f[2]>=56,f)
            if shots: pg.screenshot(path=f'{shots}/rules-{name}-{w}x{hh}.png')
            pg.click('#chatrules .no'); check(f'{name} {w}x{hh} Back opens nothing',pg.locator('#chatrules').count()==0 and pg.evaluate('went.length')==0,pg.evaluate('went'))
        pg.click('#gchat'); pg.keyboard.press('Escape'); pg.wait_for_timeout(100); check(f'{name} the Escape key opens nothing either',pg.locator('#chatrules').count()==0 and pg.evaluate('went.length')==0,pg.evaluate('went'))
        pg.click('#gchat'); pg.click('#chatrules .yes'); pg.wait_for_timeout(200); v=pg.evaluate('went'); check(f'{name} I agree opens the right place and the rules go away',len(v)==1 and v[0][0]==h and pg.locator('#chatrules').count()==0,v)
        pg.click('#gchat'); pg.wait_for_timeout(100); check(f'{name} the next press that day goes straight in',pg.evaluate('went.length')==2 and pg.locator('#chatrules').count()==0,pg.evaluate('went.length'))
        pg.evaluate("localStorage.setItem('atlas46-chat-rules',new Date(Date.now()-864e5).toDateString())"); pg.click('#gchat'); check(f'{name} the next day the rules show again',pg.is_visible('#chatrules') and pg.evaluate('went.length')==2,pg.evaluate('went.length')); pg.click('#chatrules .no')
        c.set_offline(True); pg.evaluate("dispatchEvent(new Event('offline'))"); pg.wait_for_timeout(700)
        n=pg.evaluate('went.length'); pg.click('#gchat'); pg.wait_for_timeout(200); check(f'{name} no internet: the Chat button is gray and opens nothing',pg.evaluate('went.length')==n and pg.locator('#chatrules').count()==0 and 'needs internet' in pg.inner_text('#netnote'),pg.inner_text('#netnote'))
        c.set_offline(False); pg.evaluate("dispatchEvent(new Event('online'))")
        try: pg.wait_for_selector('html:not(.offline) #gchat',timeout=8000)
        except Exception: pass
        check(f'{name} internet back: Chat button back',pg.is_visible('#gchat'),pg.is_visible('#gchat')); check(f'{name} no script errors',not errs,errs); c.close()
    b.close()
print('RESULT:','ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(bool(fails))
