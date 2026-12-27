"""Button test. Presses every button on every tab for many kinds of call, at three screen sizes, and flags any that do nothing, cause an error,
are too small for a gloved finger, or do not fit. Made-up people only. Run: python3 tests/buttons.py"""
import functools,http.server,os,sys,threading
from playwright.sync_api import sync_playwright
import unlocked
app=unlocked.copy(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))+'/app'
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=app));srv.daemon_threads=True;threading.Thread(target=srv.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{srv.server_address[1]}/reports.html';fails=0
R=[['901','Pat Example','pexample@ahco1.com','Yes'],['902','Sam Sample','ssample@ahco1.com','Yes'],['FM9','Pat Example','pexample@ahco1.com',''],['J99','Kim Junior','','']]
def check(n,ok,saw):
    global fails;fails+=not ok;print('PASS' if ok else 'FAIL',n,'| saw:',saw)
# Runs inside the page. Before each press it checks that the middle of the button is really what a finger would hit.
CRAWL="""async([steps,size])=>{
 const out={pressed:0,dead:[],small:[],over:[],hidden:[]},nap=n=>new Promise(o=>setTimeout(o,n)),seen=e=>e.offsetParent&&!e.disabled,add=(k,v)=>out[k].includes(v)||out[k].push(v);
 const look=()=>document.getElementById('one').innerHTML+[...document.querySelectorAll('input,textarea')].map(e=>e.value).join('|')+scrollY+(document.activeElement||{}).id;
 for(const st of steps){const done=new Set();
  for(let n=0;n<220;n++){
   if(step!==st){step=st;showStep()}
   const list=[...document.querySelectorAll('#one button,#one summary,#one label.pick,#one a.back')].filter(seen);
   if(document.documentElement.scrollWidth>innerWidth)add('over',size+' '+st+': page too wide');
   for(const e of list){const b=e.getBoundingClientRect(),t=size+' '+st+': '+e.innerText.trim().replace(/\\s+/g,' ').slice(0,45);if(b.height<44||b.width<44)add('small',t+' '+Math.round(b.width)+'x'+Math.round(b.height));if(e.scrollWidth>e.clientWidth+1||b.right>innerWidth+1||b.left<-1)add('over',t)}
   const key=e=>(e.id||e.dataset.t||e.dataset.a||e.dataset.p||e.dataset.c||'')+e.innerText,e=list.find(e=>!done.has(key(e))&&e.id!=='next'&&!e.closest('#tabs')&&!e.matches('a,label'));
   if(!e)break;const name=size+' '+st+': '+e.innerText.trim().replace(/\\s+/g,' ').slice(0,45);done.add(key(e));
   e.scrollIntoView({block:'center'});const b=e.getBoundingClientRect(),hit=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);if(!hit||!(e===hit||e.contains(hit)))add('hidden',name);
   const was=look();e.click();out.pressed++;let ok=false;for(let k=0;k<16&&!ok;k++){await nap(k<3?8:30);ok=look()!==was}
   if(!ok)add('dead',name);
  }}
 return out}"""
with sync_playwright() as p:
    b=p.chromium.launch();errs=[];all={k:[] for k in ['dead','small','over','hidden']};pressed=0
    for w,h in [(800,1280),(1280,800),(360,740)]:
        c=b.new_context(viewport={'width':w,'height':h},permissions=['geolocation'],geolocation={'latitude':40.64,'longitude':-74.88});pg=c.new_page();pg.set_default_timeout(60000);pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('console',lambda m:m.type=='error' and errs.append(m.text));pg.on('dialog',lambda d:(errs.append('dialog '+d.message),d.dismiss()))
        kinds=[None,'Structural Involvement','Hazardous Situation|Hazard Non-Chemical|Motor Vehicle Collision']+(['CO Alarm','Cancelled','Medical Support','Vehicle Fire - Passenger','Gas Leak / Gas Odor','Elevator / Escalator Rescue'] if w==800 else [])
        for t in kinds:
            pg.goto(url);pg.wait_for_timeout(500);pg.evaluate('r=>{ATLAS.roster=async()=>r}',R);pg.click('#new');pg.wait_for_selector('#one:not([hidden])');pg.wait_for_timeout(200);pg.fill('#address','1 Example Rd');pg.fill('#number','26-00001')
            if t: pg.evaluate("async t=>{await change(r=>{r.types=[QUESTIONS.ALL.find(p=>p.join('|')===t||p[p.length-1]===t)]});drawTypes();drawAsks()}",t)
            o=pg.evaluate(CRAWL,[['media','typestep','actstep','crewstep','finish','call'],f'{w}px']);pressed+=o['pressed']
            for k in all: all[k]+=[x for x in o[k] if x not in all[k]]
        c.close()
    check('every button does something',not all['dead'],f'{pressed} presses; dead: {all["dead"]}');check('no button is covered by something else',not all['hidden'],all['hidden'][:12])
    check('no errors while pressing',not errs,errs[:5]);check('every button is big enough for a finger',not all['small'],all['small'][:20]);check('nothing is cut off or runs off the screen',not all['over'],all['over'][:20])
print('RESULT:','ALL PASSED' if not fails else f'{fails} FAILED');sys.exit(bool(fails))
