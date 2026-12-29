"""Field Notes stress test. Leaves mid-save, kills the app, fills the tablet, breaks a report on purpose, and taps at random. Nothing entered may be lost or land in the wrong report.
Run: python3 tests/notes_stress.py   (ENGINE=webkit for the iPad engine)"""
import os,subprocess,sys,tempfile,time,threading,functools,http.server,json,re,urllib.request,urllib.parse
from playwright.sync_api import sync_playwright
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));import unlocked
root=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..');fails=0;eng=os.environ.get('ENGINE','chromium')
def check(n,ok,saw):
    global fails;fails+=not ok;print('PASS' if ok else 'FAIL',n,'| saw:',saw,flush=True)
g=subprocess.Popen(['node',root+'/tests/fake-google.mjs','0'],stdout=subprocess.PIPE,text=True);G=f'http://127.0.0.1:{int(g.stdout.readline())}'
op=urllib.request.build_opener(urllib.request.ProxyHandler({}));get=lambda p:op.open(G+p,data=b'').read();files=lambda:json.loads(get('/peek'))['files']
t=unlocked.copy(root);js=t+'/app/sync.js';s=open(js).read();s,n=re.subn(r"const RECEIVER = '.*?';",f"const RECEIVER = '{G}/exec';",s);assert n==1;open(js,'w').write(s);subprocess.run(['node',t+'/tools/build.mjs'],check=True,capture_output=True)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=t+'/app'));srv.daemon_threads=True;threading.Thread(target=srv.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{srv.server_address[1]}/'
prof=tempfile.mkdtemp();errs=[];ALL="db('reports','readonly',s=>s.getAll())"
def opened(p):
    c=getattr(p,eng).launch_persistent_context(prof,viewport={'width':800,'height':1280});pg=c.new_page();pg.on('pageerror',lambda e:errs.append(str(e)[:200]));pg.goto(url+'reports.html');pg.wait_for_timeout(600);return c,pg
# noisy pictures are the hardest to shrink, so they stand in for real 12 MP photos
SHOOT="""async n=>{const o=[];for(let k=0;k<n;k++){const v=document.createElement('canvas');v.width=2000;v.height=1500;const g=v.getContext('2d'),d=g.createImageData(500,375);for(let i=0;i<d.data.length;i++)d.data[i]=i%4==3?255:Math.random()*255;const s=document.createElement('canvas');s.width=500;s.height=375;s.getContext('2d').putImageData(d,0,0);g.drawImage(s,0,0,2000,1500);const b=await new Promise(r=>v.toBlob(r,'image/jpeg',.9));o.push(new File([b],'p.jpg',{type:'image/jpeg'}))}self.shots=o;return Math.round(o[0].size/1024)}"""
new=lambda pg,a:(pg.click('#new'),pg.wait_for_selector('#one:not([hidden])'),pg.fill('#address',a),pg.wait_for_timeout(150))
def out(pg): pg.evaluate("location.hash=''");pg.wait_for_selector('#all:not([hidden])')
def into(pg,a): pg.locator('#list a',has_text=a).first.click();pg.wait_for_selector('#one:not([hidden])')
photos=lambda pg:pg.evaluate(ALL+".then(a=>Object.fromEntries(a.map(r=>[r.address,r.items.filter(i=>i.kind==='photo').length])))")
def settle(pg,sec=60):
    pg.evaluate('finishAll()')
    for _ in range(sec*4):
        v=pg.evaluate(ALL+".then(async a=>[a.filter(r=>r.dirty).map(r=>r.address),(await ATLAS.status()).waiting])")
        if v==[[],0]: break
        pg.evaluate('ATLAS.upload()');pg.wait_for_timeout(250)
    return v
with sync_playwright() as p:
    c,pg=opened(p);pg.goto(url+'uploads.html');pg.evaluate('c=>ATLAS.setup(c)',get('/code/Stress').decode());pg.goto(url+'reports.html');pg.wait_for_timeout(500);kb=pg.evaluate(SHOOT,8)
    new(pg,'1 A St');out(pg);new(pg,'2 B St');out(pg);into(pg,'1 A St');pg.wait_for_timeout(300);pg.evaluate('void addPhotos(shots)');out(pg);into(pg,'2 B St');pg.wait_for_function("adding.size===0",timeout=60000);pg.wait_for_timeout(300);v=photos(pg);check('leave while 8 photos are saving: all 8 are in the right report',v=={'1 A St':8,'2 B St':0},v);out(pg)
    pg.click('#new');pg.wait_for_selector('#one:not([hidden])');pg.evaluate('void addPhotos(shots.slice(0,2))');out(pg);pg.wait_for_function("adding.size===0",timeout=60000);v=photos(pg);check('photos taken before anything is typed, then straight out: kept',v.get('')==2,v)
    new(pg,'3 Many Rd')
    for _ in range(5): pg.evaluate(SHOOT,8);pg.evaluate('addPhotos(shots)')
    v=pg.evaluate("(async()=>{const t=performance.now();await drawItems();const a=performance.now()-t;return [report.items.length,Math.round(a),Math.round((await buildPdf(report)).byteLength/1048576*10)/10]})()");check('40 photos: the list redraws at once, and the report stays small enough to upload and email',v[0]==40 and v[1]<700 and v[2]<18,v)
    out(pg);v=settle(pg);f=[x['name'] for x in files() if 'Many' in (x['folder'] or '')];check('all 40 photos and the report reach Drive',v==[[],0] and len(f)==41,(v,len(f)))
    # a full tablet
    new(pg,'4 Full Rd');pg.evaluate("()=>{const o=IDBObjectStore.prototype.put;self.space=()=>{IDBObjectStore.prototype.put=o};IDBObjectStore.prototype.put=function(v,k){if((v.byteLength||v.bytes&&v.bytes.byteLength||0)>5e4)throw new DOMException('full','QuotaExceededError');return o.call(this,v,k)}}")
    pg.evaluate('addPhotos(shots.slice(0,1))');a=pg.inner_text('#toast');pg.fill('#cad','77');pg.wait_for_timeout(300);v=pg.evaluate(ALL+".then(a=>a.find(r=>r.address==='4 Full Rd'))");check('a full tablet says the photo was NOT saved, and typing still saves','NOT saved' in a and v['cad']=='77' and not v['items'],a);pg.evaluate('space()');pg.evaluate('addPhotos(shots.slice(0,1))');check('with space again, the photo saves',photos(pg)['4 Full Rd']==1,photos(pg));out(pg)
    # storage shut by the system, and one report that cannot be finished
    new(pg,'5 Shut Rd');pg.evaluate("open().then(d=>d.close())");pg.fill('#cad','88');pg.wait_for_timeout(400);v=pg.evaluate(ALL+".then(a=>a.find(r=>r.address==='5 Shut Rd').cad)");check('storage shut by the tablet opens again by itself',v=='88',v);out(pg)
    new(pg,'6 Broken Rd');pg.evaluate("change(r=>{r.items.push({id:'z',kind:'place',no:1,text:'t',lat:'x',lon:1,acc:1})})");out(pg);new(pg,'7 After Rd');out(pg);pg.evaluate('finishAll()');v=pg.evaluate(ALL+".then(a=>a.filter(r=>r.dirty).map(r=>r.address))");check('one report that cannot be finished does not hold up the others',v==['6 Broken Rd'],v)
    pg.evaluate("db('reports','readwrite',s=>{s.getAll().onsuccess=e=>e.target.result.filter(r=>r.address==='6 Broken Rd').forEach(r=>s.delete(r.id))})");settle(pg)
    if eng=='chromium':
        new(pg,'8 Crash Rd');n=0
        for k in range(4):
            pg.evaluate(SHOOT,3);pg.evaluate('void addPhotos(shots)');pg.wait_for_timeout(60+k*140);subprocess.run(['pkill','-9','-f',prof]);time.sleep(1)
            try:c.close()
            except Exception:pass
            c,pg=opened(p);v=pg.evaluate("Promise.all([db('reports','readonly',s=>s.getAll()),db('photos','readonly',s=>s.getAllKeys())]).then(([a,k])=>{const i=a.find(r=>r.address==='8 Crash Rd').items;return [i.length,i.every(x=>k.includes(x.id))]})");n=v[0];assert v[1],v
            if k<3: into(pg,'8 Crash Rd')
        v=settle(pg);f=len([x for x in files() if 'Crash' in (x['folder'] or '') and x['name'].startswith('Photo')]);check('killed 4 times while adding photos: every photo on the report is in Drive',n>0 and f==n and v==[[],0],(n,f,v))
    errs.clear();v=pg.evaluate("""async()=>{let r=11;const f=n=>(r=(r*16807)%2147483647)%n,can=e=>e.offsetParent&&!e.disabled&&!e.closest('[inert]'),dead=[];let kills=0;for(let i=0;i<1500;i++){const b=[...document.querySelectorAll('button,#list a')].filter(e=>can(e)&&!/mailgo/.test(e.id)),w=[...document.querySelectorAll('input[type=text],textarea')].filter(e=>can(e)&&e.id!=='to');const k=f(20);if(k<15&&b.length)b[f(b.length)].click();else if(k<18&&w.length){const e=w[f(w.length)];e.value=['31','','<b>x</b>','12 Main St'][f(4)];e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}else if(k===18&&location.hash)location.hash='';if(i%6===0)await new Promise(o=>setTimeout(o,15));if(i%100===0){let t;do{t=turn;await t.catch(()=>{})}while(t!==turn);if(!$('one').hidden!==!!report)dead.push([i,location.hash.length,!!report])}}return dead}""");pg.wait_for_timeout(800);check('1,500 random taps: no errors, and never a screen that does not save',not v and not errs,(v,errs[:3]))
    c.close()
g.kill();print('RESULT:','ALL PASSED' if not fails else f'{fails} FAILED');os._exit(bool(fails))
