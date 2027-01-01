import sys,json,threading,http.server,functools
from playwright.sync_api import sync_playwright
import os;R=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'app')
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=R));threading.Thread(target=srv.serve_forever,daemon=True).start();U=f'http://127.0.0.1:{srv.server_port}/'
STUB='''const T=new Date(),D=n=>{const d=new Date(Date.now()-n*864e5);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const P=(n,u)=>Array.from({length:n},(_,i)=>({who:(901+i)+' Sample Member',unit:u}));const C=(id,o)=>({id,number:'',cad:'',date:D(0),address:'',oic:'',notes:[],all:[],stations:{},printed:{},told:{},field:[],forms:[],...o});
const BIG=%s;
const LIST=BIG===0?[]:[C('a',{address:BIG>1?'1234 Very Long Old Mountain Turnpike Extension, Clinton Township, commercial fire alarm':'12 Sample Road, fire alarm',stations:BIG>1?{1:{id:'1',people:P(38,'E461'),by:'901 X'},2:{id:'2',people:P(29,'E462'),by:'901 X'}}:{2:{id:'2',people:P(6,'E462'),by:'x'}},notes:['LT-4']}),C('b',{address:'I-78 West, mile 19.5',date:D(1),number:'26-00631',stations:{1:{id:'3',people:P(9,'E461'),by:'x'}},notes:['LT-1'],changed:BIG>1}),C('c',{address:'48 Example Street',date:D(2),number:'26-00630',stations:{1:{id:'4',people:P(11,'E461'),by:'x'},2:{id:'5',people:P(4,'E462'),by:'x'}}}),C('d',{address:'9 Done Ave',finished:1,oic:'901 X',date:D(5),number:'26-00620',stations:{1:{id:'6',people:P(3,'E461'),by:'x'}}})];
const BOARD=BIG===0?[]:BIG>1?Array.from({length:6},(_,i)=>({text:('Message '+(i+1)+' ').padEnd(300,'made up words here '),on:D(i),hot:i<1})):[{text:'Bay 2 floor is wet. Walk, do not run.',on:D(0),hot:1},{text:'Drill Monday, 7 PM, Station 1. Bring your gear.',on:D(1)}];
window.ATLAS={station:async()=>'1',calls:async()=>({list:LIST,fresh:navigator.onLine,board:BOARD,jobs:[],prints:[],last:'26-00631',time:Date.now()}),roster:async()=>Array.from({length:48},(_,i)=>[String(901+i),['Alex Sample','Jo Placeholder','Chris Verylonglastname-Example'][i%%3],'',i<7?'Yes':'']),status:async()=>({list:[]}),queue:async()=>{},start:()=>{},desk:async()=>({}),getConfig:async()=>null,access:async()=>({state:'on',left:30})};'''
def page(p,w,h,big=1,hash_=''):
    b=p.chromium.launch();c=b.new_context(viewport={'width':w,'height':h},service_workers='block');g=c.new_page();g.errs=[]
    g.on('pageerror',lambda e:g.errs.append(str(e)));g.route('**/sync.js',lambda r:r.fulfill(body=STUB%big,content_type='text/javascript'));g.route('**/www.ahco1.com/**',lambda r:r.fulfill(body='site'))
    g.goto(U+'homebase.html'+hash_);g.wait_for_timeout(500);return b,g
FIT='[document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight]'
# How Home Base looks and holds up with nothing in it, an ordinary day, and far too much in it. Made-up names only.
fails=0
def check(n,ok,why=''):
    global fails; fails+=not ok; print(('PASS ' if ok else 'FAIL ')+n,'' if ok else why)
with sync_playwright() as p:
    for w,h in [(960,953),(1920,1080),(2560,1440),(1440,900),(1366,768),(1280,800),(1280,720),(960,1040)]:
        for big in (0,1,2):
            b,g=page(p,w,h,big,'#station-helper');f=g.evaluate(FIT);v=g.evaluate("(()=>{const r=e=>document.querySelector(e).getBoundingClientRect();return [r('#formsgo').bottom<=innerHeight,Math.min(...[...document.querySelectorAll('#home button,#home a')].filter(x=>x.offsetHeight).map(x=>x.offsetHeight)),[...document.querySelectorAll('#home .words,#home #calllist b')].every(x=>x.scrollWidth<=x.clientWidth+1)]})()")
            check(f'{w}x{h}, {["empty","ordinary","overloaded"][big]}: fits, Forms is in view, nothing is cut off',f[0]<=0 and (f[1]<=0 or big==2 and w<1000) and v[0] and v[1]>=34 and v[2],[f,v])
            g.click('#formsgo');f=g.evaluate(FIT);check('   the Forms screen fits with nothing to scroll',f[0]<=0 and f[1]<=0 and g.locator('#formlist a:visible').count()==16,f);g.click('#formsback')
            if big:
                g.click('#earlier');check('   earlier calls open and can be scrolled to',g.locator('#calllist li').count()==4 and g.evaluate("document.querySelector('#calllist li:last-child').scrollIntoView()||document.querySelector('#calllist li:last-child').getBoundingClientRect().top<innerHeight"));g.click('#earlier')
                if big==2: check('   every long message can be reached',g.evaluate("(()=>{const n=document.querySelector('#notes');n.scrollTop=1e6;return n.lastElementChild.getBoundingClientRect().bottom<=n.getBoundingClientRect().bottom+2&&n.children.length===6})()"))
            check('   no errors',not g.errs,g.errs);b.close()
    b,g=page(p,1366,768,1);n=len(g.context.pages);g.click('#gchat');g.wait_for_timeout(300);check('with no station setup Google Chat does not open, so nobody is left signed in, and it says why',len(g.context.pages)==n and 'station setup' in g.inner_text('#toast'))
    g.context.set_offline(True);g.evaluate("dispatchEvent(new Event('offline'))");g.wait_for_timeout(200);g.click('#gchat');check('with no internet it says so',g.is_visible('#toast') and 'needs the internet' in g.inner_text('#toast') and g.is_visible('#siteoff'));b.close()
    b,g=page(p,1366,768,1,'#station-helper')
    for w,h in ((1366,768),(1920,1080),(1280,720),(960,1040)):
        g.set_viewport_size({'width':w,'height':h});v=g.evaluate("(()=>{const r=e=>document.querySelector(e).getBoundingClientRect(),a=r('#gchat'),o=['#clock','#iar','#where','#brand h1'].filter(q=>{const b=r(q);return b.width&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top});return [o,a.right<=innerWidth,Math.round(a.top-r('#iar').top)]})()")
        check(f'{w}x{h} Operations Chat sits beside I Am Responding and covers nothing',not v[0] and v[1] and abs(v[2])<=2,v)
    g.set_viewport_size({'width':1366,'height':768});g.click('#gchat');v=[g.inner_text('#gchat').strip(),g.is_visible('#chatrules'),g.is_visible('#toast')]
    if os.environ.get('SHOTS'): g.screenshot(path=os.environ['SHOTS']+'/rules-station.png')
    g.click('#chatrules .no');v+=[g.locator('#chatrules').count(),g.is_visible('#toast')];g.click('#gchat');g.click('#chatrules .yes');g.wait_for_timeout(200);v+=[g.inner_text('#toast')];g.wait_for_timeout(6200);g.click('#gchat');v+=[g.is_visible('#chatrules')]
    check('Operations Chat shows the rules every time on a station, opens only after I agree',v[:5]==['Operations Chat',True,False,0,False] and 'Opening Operations Chat' in v[5] and v[6],v);b.close()
    b,g=page(p,1366,768,1,'#station-helper');g.evaluate("window.went=[];document.addEventListener('click',e=>{const a=e.target.closest('a');if(a){went.push(a.getAttribute('href'));e.preventDefault()}},true)");g.click('#links a');g.wait_for_timeout(100)
    check('pressing a website button says what is happening and ignores a second press',g.evaluate('went.join()')=='atlas46-form:members/sec-mem-signups' and 'Sign in with your own' in g.inner_text('#toast') and g.evaluate("getComputedStyle(document.querySelector('#links a')).pointerEvents")=='none',g.evaluate('went'));g.wait_for_timeout(6200);check('and the buttons work again after a moment',g.locator('.busy').count()==0);b.close()
    b,g=page(p,1366,768,1,'#station-helper');g.evaluate("localStorage.setItem('atlas46-station-draft',JSON.stringify({id:'x',station:'1',call:'',number:'',date:'2026-12-01',address:'Forgotten Rd',by:'',people:[{who:'901 Alex Sample',unit:'E461'}],step:1,report:null}))");g.reload();g.wait_for_timeout(400)
    g.evaluate("reg={waiting:{postMessage:m=>{window.asked=m}},update:async()=>{}};touched=0");g.wait_for_timeout(21000);check('a forgotten attendance does not hold an update back, and is still there',g.evaluate('window.asked')=='ACTIVATE' and g.is_visible('#unfinished'),g.evaluate('window.asked'));b.close()
with sync_playwright() as p:
    b,g=page(p,1366,768,1);g.click('#other');g.keyboard.type('12 Main St');g.click('#find');P=lambda:g.locator('#people [aria-pressed=true]').all_inner_texts()
    g.keyboard.type('904');g.keyboard.press('Enter');v=P();g.keyboard.type('905');g.keyboard.press('Enter');check('a line number and Enter picks that person, one after another',v==['904 Alex Sample'] and len(P())==2 and g.input_value('#find')=='',[v,P()])
    g.keyboard.type('alex');g.keyboard.press('Enter');g.fill('#find','');v=len(P());g.fill('#find','zzz');g.press('#find','Enter');g.fill('#find','');check('Enter never guesses when it could be several people, and never adds a typing mistake',v==2 and len(P())==2);g.fill('#find','')
    g.click('#units button:has-text("E461")');check('after a truck is picked the search box is ready for the next name',g.evaluate('document.activeElement.id')=='find' and '2 people' in g.inner_text('#left'));g.click('#formback');g.click('#formsgo');g.keyboard.press('Escape');check('Escape goes back from Forms',g.is_visible('#home'))
    g.click('#links button');check('every button under More has a picture',g.evaluate("[...document.querySelectorAll('#morelinks>*')].every(x=>x.querySelector('svg').children.length)") and g.locator('#morelinks>*').count()==4);g.click('#moreback')
    g.click('#calllist .acts button');g.evaluate("toast('Filed: Station 1, 46 Both Printers. Sent to the Station 1 printer. Sent to the Station 2 printer. Nobody on it has a company email, so no copies went out.',true)")
    check('a message never covers the title or the Home button',g.evaluate("(()=>{const t=document.querySelector('#toast').getBoundingClientRect(),h=document.querySelector('#formtitle'),r=document.createRange();r.selectNodeContents(h);return t.left>r.getBoundingClientRect().right&&t.right<=innerWidth&&t.top>=0})()"));g.screenshot(path='/tmp/pv/toast.png');b.close()
print('RESULT:','ALL PASSED' if not fails else f'{fails} FAILED');sys.exit(fails>0)
