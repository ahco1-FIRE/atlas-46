"""Master Control test. Opens the real control page from a folder, the way Jason does, against the real receiver code. Run: python3 tests/control.py"""
import json,os,re,shutil,subprocess,sys,tempfile,urllib.request
from playwright.sync_api import sync_playwright
root=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..');t=tempfile.mkdtemp();fails=0;shots=os.environ.get('SHOTS')
def check(n,ok,saw):
    global fails;fails+=not ok;print('PASS' if ok else 'FAIL',n,'| saw:',saw)
g=subprocess.Popen(['node',root+'/tests/fake-google.mjs','0'],stdout=subprocess.PIPE,text=True);G=f'http://127.0.0.1:{int(g.stdout.readline())}'
op=urllib.request.build_opener(urllib.request.ProxyHandler({}));ask=lambda o:json.loads(op.open(G+'/exec',data=json.dumps(o).encode()).read())
name='ATLAS 46 Master Control.html';s=open(f'{root}/control/{name}').read();s,n=re.subn(r"const RECEIVER = '.*?';",f"const RECEIVER = '{G}/exec';",s);assert n==1;open(f'{t}/{name}','w').write(s);keyfile=t+'/KEY - never share this file.js'
errs=[]
# A stand-in for the Windows save window, which a test cannot press. It keeps what the page writes.
PICK="window.showSaveFilePicker=async()=>({name:'ATLAS 46 master list.csv',queryPermission:async()=>'granted',createWritable:async()=>({write:async x=>{window.saved=x},close:async()=>{}})})"
with sync_playwright() as p:
    b=p.chromium.launch();c=b.new_context(viewport={'width':1280,'height':900});c.add_init_script(PICK);pg=c.new_page();pg.on('pageerror',lambda e:errs.append(str(e)));page='file://'+t+'/'+name.replace(' ','%20')
    said=lambda w:pg.wait_for_function('w=>document.querySelector("#said").textContent.includes(w)',arg=w)
    row=lambda n:pg.locator('#devices tr',has_text=n);yes=lambda:pg.click('#askyes')
    pg.goto(page);said('key file is missing');check('without the key file it does nothing',not pg.is_visible('#main'),pg.inner_text('#said'))
    open(keyfile,'w').write("const ATLAS_MASTER_KEY = '%s';"%('z'*64));pg.reload();said('not right');check('a wrong key shows nothing',not pg.is_visible('#main'),pg.inner_text('#said'))
    open(keyfile,'w').write("const ATLAS_MASTER_KEY = '%s';"%('m'*64));pg.reload();said('0 devices');check('the right key opens it',pg.is_visible('#main'),pg.inner_text('#said'))
    pg.click('#pickfile');pg.wait_for_function('window.saved')
    pg.fill('#name','LT-2');pg.fill('#person','Lt. <b>Second</b>');pg.click('#add button');pg.wait_for_selector('#code:not([hidden])');code=pg.inner_text('#codetext');check('makes a one-time code',re.match(r'^\w{4}-\w{4}-\w{4}$',code) is not None and pg.locator('#codes tr').count()==1,'a 12-letter code')
    r=ask({'do':'setup','code':code.replace('-','')});key=r['key'];pg.click('#refresh');said('1 device.');check('the device shows on the list',row('LT-2').locator('.st').inner_text()=='ON' and not pg.is_visible('#codebox'),row('LT-2').inner_text().replace('\n',' '))
    row('LT-2').get_by_text('Turn off',exact=True).click();pg.click('#askno');check('Cancel changes nothing',ask({'do':'hello','key':key})['ok'],'still on')
    row('LT-2').get_by_text('Turn off',exact=True).click();yes();said('is turned off');r=ask({'do':'hello','key':key});check('TURN OFF works',not r['ok'] and row('LT-2').locator('.st').inner_text()=='OFF',r['message'])
    row('LT-2').get_by_text('Turn on',exact=True).click();said('is turned on');check('TURN ON works',ask({'do':'hello','key':key})['ok'],pg.inner_text('#said'))
    row('LT-2').get_by_text('Lost or stolen').click();yes();said('locks the moment');r=ask({'do':'hello','key':key});check('LOST OR STOLEN works',r.get('lost') is True,row('LT-2').locator('.st').inner_text());row('LT-2').get_by_text('Turn on',exact=True).click();said('is turned on')
    row('LT-2').get_by_text('Change person').click();pg.fill('#askinput','=Lt. "New", Person');yes();said('now listed');v=pg.evaluate('saved');check('CHANGE PERSON works, and the OneDrive list follows, safe to open in Excel',',"Lt. New, Person",' in v,v.split('\r\n')[1])
    pg.click('#everyone');yes();said('Everyone is turned off');check('EVERYONE OFF works',pg.is_visible('#alloff') and not ask({'do':'hello','key':key})['ok'],pg.inner_text('#alloff'))
    if shots: pg.screenshot(path=shots+'/control-alloff.png')
    pg.click('#everyone');yes();said('back on');check('EVERYONE ON works',ask({'do':'hello','key':key})['ok'],pg.inner_text('#said'))
    pg.fill('#name','LT-5');pg.fill('#person','Lt. Fifth');pg.click('#add button');pg.wait_for_selector('#codes button')
    if shots: pg.screenshot(path=shots+'/control.png',full_page=True)
    k5=pg.inner_text('#codetext');pg.click('#codes button');yes();said('canceled');check('canceling a code works',not ask({'do':'setup','code':k5.replace('-','')})['ok'],pg.inner_text('#said'))
    row('LT-2').get_by_text('Remove').click();yes();said('was removed');check('REMOVE works',not ask({'do':'hello','key':key})['ok'],pg.inner_text('#devices'))
    v=pg.evaluate('saved');check('no key and no code is ever in the list file','mmmm' not in v and code not in v and k5 not in v,f'{len(v)} letters')
    g.kill();pg.click('#refresh');said('No connection');check('no internet: says nothing was changed',True,pg.inner_text('#said'));check('no script errors',not errs,errs)
print('RESULT:','ALL PASSED' if not fails else f'{fails} FAILED');sys.exit(bool(fails))
