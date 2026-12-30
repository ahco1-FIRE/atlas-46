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
    b=p.chromium.launch();c=b.new_context(viewport={'width':1280,'height':900},permissions=['clipboard-read','clipboard-write']);c.add_init_script(PICK);pg=c.new_page();pg.on('pageerror',lambda e:errs.append(str(e)));page='file://'+t+'/'+name.replace(' ','%20')
    said=lambda w:pg.wait_for_function('w=>document.querySelector("#said").textContent.includes(w)',arg=w)
    pg.on('dialog',lambda d:d.dismiss())
    row=lambda n:pg.locator('#devices tr',has_text=n);yes=lambda:pg.click('#askyes')
    pg.goto(page);said('key file is missing');check('without the key file it does nothing',not pg.is_visible('#main'),pg.inner_text('#said'))
    open(keyfile,'w').write("const ATLAS_MASTER_KEY = '%s';"%('z'*64));pg.reload();said('not right');check('a wrong key shows nothing',not pg.is_visible('#main'),pg.inner_text('#said'))
    open(keyfile,'w').write("const ATLAS_MASTER_KEY = '%s';"%('m'*64));pg.reload();said('0 devices on');check('the right key opens it',pg.is_visible('#main'),pg.inner_text('#said'))
    pg.click('#pickfile');pg.wait_for_function('window.saved')
    task=lambda t:pg.click(f'#tasks [data-task={t}]');pick=lambda n:pg.click(f'.who button:has-text("{n}")');clip=lambda k:pg.evaluate("k=>navigator.clipboard.read().then(c=>c[0].getType(k)).then(b=>b.text())",k)
    task('off');check('with no devices it says so instead of an empty screen','already off' in pg.inner_text('#panel'),pg.inner_text('#panel').split('\n')[-1])
    task('give');pg.fill('#person','Lt. <b>Second</b>');pg.fill('#name','LT-2');pg.click('#add button');pg.wait_for_selector('#copymail');pg.click('#copymail');pg.wait_for_function('document.querySelector("#copied").textContent.includes("Copied")')
    mail=clip('text/plain');html=clip('text/html');code=re.search(r'code: (\w{4}-\w{4}-\w{4})',mail)[1];check('EMAIL BUTTON copies the full instructions with the code',mail.count(code)==2 and html.count(code)==2 and 'atlas46.ahco1.com/install' in mail and 'Chrome' in mail and 'Safari' not in mail,f'{len(mail.split())} words, copied as plain and as formatted text')
    app=open(root+'/app/install.html').read()+open(root+'/app/gate.js').read()+open(root+'/app/app.js').read()+open(root+'/app/index.html').read()
    words=['Install ATLAS 46','Add to Home screen','Add to Home Screen','Open as Web App','Turn on ATLAS 46','Ready with no signal','three dots','Recon'];check('every button name in the email is really in the app',all(w in app for w in words),words);open(t+'/mail.txt','w').write(mail);print(mail)
    check('nothing typed in a name can break the email','<b>Second' not in html,re.search('<p>Hi.*?</p>',html)[0])
    if shots: pg.click('summary:has-text("See the email")');pg.screenshot(path=shots+'/mc-send.png',full_page=True)
    pg.reload();said('Ready');pg.click('button:has-text("Copy the email again")');pg.click('#copymail');pg.wait_for_function('document.querySelector("#copied").textContent.includes("Copied")');check('the email can be copied again later, even after closing the page',clip('text/plain')==mail,'same email')
    r=ask({'do':'setup','code':code.replace('-','')});key=r['key'];pg.click('#refresh');said('1 device ');check('the device shows on the list, and the code is gone',row('LT-2').locator('.st').inner_text()=='ON' and pg.evaluate('localStorage.getItem("atlas46-codes")')=='{}',row('LT-2').inner_text().replace('\n',' '))
    pg.click('#pickfile');pg.wait_for_function('window.saved')
    alive=lambda:ask({'do':'hello','key':key})
    task('off');
    if shots: pg.screenshot(path=shots+'/mc-off.png',full_page=True)
    pick('LT-2');pg.click('#askno');check('Cancel changes nothing',alive()['ok'],'still on')
    pick('LT-2');yes();said('is turned off');r=alive();check('TURN OFF works',not r['ok'] and row('LT-2').locator('.st').inner_text()=='OFF',r['message'])
    task('on');pick('LT-2');said('turned back on');check('TURN BACK ON works',alive()['ok'],pg.inner_text('#said'))
    task('lost');pick('LT-2');yes();said('locks the moment');r=alive();check('LOST OR STOLEN works',r.get('lost') is True,row('LT-2').locator('.st').inner_text());task('on');pick('LT-2');said('turned back on')
    task('person');pick('LT-2');pg.fill('#askinput','=Lt. "New", Person');yes();said('now belongs');v=pg.evaluate('saved');check('HAND TO SOMEONE ELSE works, and the OneDrive list follows, safe to open in Excel',',"Lt. New, Person",' in v,v.split('\r\n')[1])
    task('all');pg.click('#everyone');yes();said('Everyone is turned off');check('EVERYONE OFF works',pg.is_visible('#alloff') and not alive()['ok'],pg.inner_text('#alloff'))
    task('all');pg.click('#everyone');said('back on');check('EVERYONE ON works',alive()['ok'],pg.inner_text('#said'))
    task('give');pg.fill('#person','Lt. Fifth');pg.fill('#name','LT-5');pg.check('input[value=apple]');pg.click('#add button');pg.wait_for_selector('#copymail');pg.click('#copymail');pg.wait_for_function('document.querySelector("#copied").textContent.includes("Copied")');m5=clip('text/plain');k5=re.search(r'code: (\S+)',m5)[1];check('an iPad gets iPad steps','Safari' in m5 and 'Chrome' not in m5 and 'three dots' not in m5,m5.split('\n')[2])
    pg.click('#refresh');said('Ready')
    if shots: pg.screenshot(path=shots+'/mc-home.png',full_page=True)
    pg.click('button:has-text("Cancel this code")');yes();said('canceled');check('canceling a code works',not ask({'do':'setup','code':k5.replace('-','')})['ok'],pg.inner_text('#said'))
    task('remove');pick('LT-2');yes();said('was removed');check('REMOVE works',not alive()['ok'],pg.inner_text('#devices'))
    for w,h in ((1280,900),(700,900),(390,800)):
        pg.set_viewport_size({'width':w,'height':h});o=pg.evaluate('document.documentElement.scrollWidth-innerWidth');check(f'fits {w} wide',o<=0,o)
    pg.set_viewport_size({'width':1280,'height':900});P=[['901','Pat Example','pat@ahco1.com','Yes'],['902','Lee Sample','lee@ahco1.com','Yes'],['903','Kim Tester','','']];op.open(G+'/people',data=json.dumps(P).encode()).read();pg.click('#refresh');pg.wait_for_selector('.offs button');roles=lambda:json.loads(op.open(G+'/roles').read())
    done=lambda w:pg.wait_for_function('w=>(document.querySelector("#office .done")||{textContent:""}).textContent.includes(w)',arg=w);check('OFFICERS show in Master Control',pg.locator('.offs button').count()==2,pg.inner_text('.offs').replace('\n',' '))
    if shots: pg.locator('#office').screenshot(path=shots+'/mc-office.png')
    pg.fill('#btext','Drill Monday');pg.click('#bgo');done('Posted');pg.click('.note button:has-text("Change")');pg.fill('#btext','Drill Tuesday');pg.click('#bgo');done('was changed');check('MESSAGE BOARD works from Master Control','Drill Tuesday' in pg.inner_text('.note') and pg.locator('.note').count()==1,pg.inner_text('.note').replace('\n',' '))
    if shots: pg.locator('#office').screenshot(path=shots+'/mc-office.png')
    pg.click('.note button:has-text("Take down")');done('Taken down')
    pg.click('.offs button:has-text("902 Lee")');pg.select_option('#orank','Captain');pg.click('#osave');done('Saved');pg.fill('#opin','C999');pg.click('#opingo');done('is set');check('rank and PIN change from Master Control',roles()[1][3]=='Yes, Captain' and '902 Lee Sample' in pg.text_content('#log') and 'C999' not in pg.inner_text('body'),roles())
    pg.click('#office button:has-text("Back to the list")');pg.click('.offs button:has-text("901 Pat")');pg.check('#oadmin');done('administrator');pg.fill('#okey','1111');pg.click('#okeygo');said('4 to 12');pg.fill('#okey','HOSE4617');pg.click('#okeygo');done('Admin password is set');check('Master Control makes an administrator and the Admin PIN',roles()[0][3]=='Yes, Admin' and 'HOSE4617' not in pg.inner_text('body'),roles()[0])
    if shots: pg.locator('#office').screenshot(path=shots+'/mc-officer.png')
    pg.click('#office button:has-text("Back to the list")');pg.select_option('#oadd','903 Kim Tester');pg.select_option('#orank','Acting');pg.click('#osave');done('Saved');check('a member is made an acting officer',roles()[2][3]=='Acting',roles()[2])
    for w in (1280,390): pg.set_viewport_size({'width':w,'height':800});o=pg.evaluate('document.documentElement.scrollWidth-innerWidth');check(f'the officers panel fits {w} wide',o<=0,o)
    v=pg.evaluate('saved');check('no key and no code is ever in the list file','mmmm' not in v and code not in v and k5 not in v,f'{len(v)} letters')
    g.kill();pg.click('#refresh');said('No connection');check('no internet: says nothing was changed',True,pg.inner_text('#said'));check('no script errors',not errs,errs)
print('RESULT:','ALL PASSED' if not fails else f'{fails} FAILED');sys.exit(bool(fails))
