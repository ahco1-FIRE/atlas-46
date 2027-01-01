# ONE EMAIL for each person on a call, however many sheets come in. Uses made-up people.
# The company's own forms: read from Drive, filled in, kept, emailed and printed. Made-up people and blank made-up forms. Put the real forms in a folder and name it in ATLAS_FORMS to run the same checks on them.
import os,re,sys,uuid,base64,tempfile
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));src=open(R+'/tests/homebase.py').read().split('with sync_playwright() as p:')[0];__file__=R+'/tests/homebase.py';exec(compile(src,__file__,'exec'))
B=tempfile.mkdtemp();subprocess.run(['node',R+'/tests/blank-forms.mjs',B],check=True);real=os.environ.get('ATLAS_FORMS');n_pass=[0];bad=[]
def ok(name,cond,saw=''):
    print('PASS' if cond else 'FAIL',name,'| saw:',str(saw)[:300],flush=True);(n_pass.__setitem__(0,n_pass[0]+1) if cond else bad.append(name))
post_=lambda path,b:op.open(G+path,data=base64.b64encode(b)).read()
load=lambda k,d=B:open(f'{real or d}/{k}.pdf','rb').read()
def text(b,pages=''):
    f=tempfile.mktemp('.pdf');open(f,'wb').write(b);assert b[:4]==b'%PDF',b[:20];q=subprocess.run(['qpdf','--check',f],capture_output=True,text=True);assert 'No syntax' in q.stdout,q.stdout+q.stderr;return subprocess.run(['pdftotext','-layout',f,'-'],capture_output=True,text=True).stdout
pages=lambda b:text(b).count('\f')
def kept(where,name): return [base64.b64decode(x) for x in json.loads(get('/pdf/'+urllib.parse.quote(where+'|'+name)))]
import urllib.parse
with sync_playwright() as p:
    grab="if(navigator.pdfViewerEnabled===false)Object.defineProperty(navigator,'pdfViewerEnabled',{value:true,configurable:true});const o=URL.createObjectURL.bind(URL);URL.createObjectURL=b=>{if(b.type!=='application/pdf')return o(b);b.arrayBuffer().then(x=>{top.pdfs=(top.pdfs||[]).concat(btoa(String.fromCharCode.apply(0,[...new Uint8Array(x)].slice(0,0))+[...new Uint8Array(x)].map(c=>String.fromCharCode(c)).join('')))});return 'about:blank'}"
    c1,s1=dev(p,'STATION-1');c2,s2=dev(p,'STATION-2');c3,tb=dev(p,'LT-4')
    for c in(c1,c2): c.add_init_script(grab)
    for s in(s1,s2): s.goto(url+'homebase.html');s.wait_for_selector('#calllist')
    for k in('FORM_15','FORM_14','FORM_S1'): post_('/form/'+k,load(k))
    get('/prop/ARCHIVE_FOR/jason@ahco1.com');get('/run/makeArchive')
    for n in '12': get(f'/prop/PRINTER_{n}/station')
    upd=lambda s:(s.evaluate('refresh()'),s.wait_for_timeout(2600));out=lambda s:[base64.b64decode(x) for x in s.evaluate('top.pdfs||[]')];clear=lambda s:s.evaluate('top.pdfs=[];top.papers=[]')
    def file(s,addr,people,by='906 Al Standin',**k): i=k.pop('id',str(uuid.uuid4()));pr=k.pop('print',[]);return i,api(s,{'do':'attend','id':i,'attend':{'number':k.pop('number',''),'date':DAY_,'address':addr,'by':by,'people':[{'who':w,'unit':u,**({'guest':1} if g else {})} for w,u,*g in people],'print':pr,**k}})
    get('/prop/PRINTER_1/station');get('/prop/PRINTER_2/station')
    mail=lambda:[m for m in json.loads(get('/peek'))['mails'] if 'Who is on' in m['subject']];to=lambda m:sorted([m['to']]+[x for x in (m.get('bcc') or '').split(',') if x]);look=lambda:api(s1,{'do':'calls','rev':'x'});wait=lambda minutes:get('/clock/'+str(minutes))
    PEOPLE.append(['907','Sky Double','sky@ahco1.com','','']) if 'PEOPLE' in globals() else None
    # three sheets for one call, the same person on all three
    i2,r=file(s2,'30 Triple Road',[('904 Ray Mockup','E462'),('906 Al Standin','Station 2')],number='27-0030');ok('the first sheet sends nobody an email yet, and says when',mail()==[] and [c for c in look()['calls'] if c['number']=='27-0030'][0]['told']['all'].get('later') is True,mail())
    wait(20);look();file(s1,'30 Triple Road',[('904 Ray Mockup','E462'),('903 Kim Tester','E461')],by='903 Kim Tester',number='27-0030');wait(40);look();ok('a second sheet after 20 minutes starts the 30 minutes again',mail()==[],mail())
    tb.set_default_timeout(20000);tb.goto(url+'reports.html#quick');tb.wait_for_selector('#one:not([hidden])');tb.fill('#address','30 Triple Road');tb.fill('#number','30');tb.fill('#by','901');tb.locator('#bylist button').first.click();tb.click('#tabs [data-step=crewstep]');tb.fill('#find','904');tb.wait_for_timeout(900);tb.locator('#people button',has_text='904').first.click();tb.wait_for_timeout(600);tb.click('#units [data-unit="E462"]');tb.wait_for_timeout(900);tb.click('#tabs [data-step=finish]');tb.wait_for_timeout(600);tb.click('#mailgo');tb.wait_for_function('/was sent the link/.test(document.querySelector("#receipts").textContent)');v=tb.inner_text('#receipts');ok('the tablet says one email is coming',"gets one email" in v,v);ok('still nothing sent',mail()==[],mail())
    wait(71);look();look();m=mail();ok('THREE SHEETS, ONE EMAIL: each person gets exactly one',len(m)==1 and to(m[0])==['ray@ahco1.com'],[(to(x),x['subject']) for x in m]);ok('it has every sheet and the whole list, each person once',sorted(m[0]['attached'])==['Attendance, LT-4.pdf','Station 1 attendance.pdf','Station 2 attendance.pdf'] and m[0]['body'].count('904 Ray Mockup')==1 and all(x in m[0]['body'] for x in ['906 Al Standin','903 Kim Tester']) and 'narrative' not in m[0]['body'],[m[0]['attached'],m[0]['body'][:700]])
    for k in range(3): wait(100+40*k);look()
    ok('it is never sent again by itself',len(mail())==1,len(mail()))
    file(s2,'30 Triple Road',[('904 Ray Mockup','E462'),('906 Al Standin','Station 2')],by='903 Kim Tester',id=i2,number='27-0030');wait(300);look();ok('a sheet filed again with the same people sends nothing',len(mail())==1,[x['subject'] for x in mail()])
    c_=[c for c in look()['calls'] if c['number']=='27-0030'][0];api(s1,{'do':'finish','call':c_['id'],'number':'30','officer':'901 Pat Example','print':[]});wait(400);look();ok('finishing the call sends the members nothing new',len(mail())==1,[x['subject'] for x in mail()])
    # a real change
    file(s2,'30 Triple Road',[('906 Al Standin','Station 2'),('905 Jo Placeholder','E462')],id=i2,number='27-0030');wait(500);look();m=mail();ok('somebody was added: ONE more, marked CORRECTED',len(m)==2 and m[1]['subject'].startswith('CORRECTED') and '905 Jo Placeholder' in m[1]['body'],[x['subject'] for x in m])
    # taken off a call
    i3,r=file(s2,'31 Gone Lane',[('904 Ray Mockup','E462'),('906 Al Standin','E462')]);wait(600);look();n=len(mail());file(s2,'31 Gone Lane',[('906 Al Standin','E462')],id=i3);wait(700);look();m=mail();ok('taken off: the person who was removed is told',len(m)==n+1 and to(m[-1])==['ray@ahco1.com'] and 'Taken off since the last copy: 904 Ray Mockup' in m[-1]['body'],[(to(x),x['subject']) for x in m[n:]])
    # a list that keeps changing cannot wait forever
    i4,r=file(s2,'32 Slow Street',[('904 Ray Mockup','E462')]);n=len(mail())
    for k in range(1,8): wait(700+25*k);look();file(s2,'32 Slow Street',[('904 Ray Mockup','E462')]+[(f'9{k}{j} Extra Number{k}{j}','E462') for j in range(1)],id=i4)
    ok('sheets that keep coming: it still goes out after two hours',len(mail())-n==1,[(x['subject'],x['body'].count('Extra')) for x in mail()[n:]])
    # Google cannot send for a moment
    wait(1000);look();n=len(mail());file(s2,'34 Mail Down Drive',[('904 Ray Mockup','E462')]);get('/nomail/1');wait(1040);look();v=[c for c in look()['calls'] if c['address']=='34 Mail Down Drive'][0]['told']['all'];ok('the email could not go: the screen says so',len(mail())==n and v.get('failed') is True,v);get('/nomail/0');wait(1045);look();a_=len(mail())-n;wait(1055);look();wait(1090);look();ok('it is tried again ten minutes later, and goes once',a_==0 and len(mail())==n+1,[a_,len(mail())-n])
    # the switch that turns copies off, and the wait
    wait(1200);look();n=len(mail());get('/prop/COPIES_OFF/yes');file(s2,'33 Off Avenue',[('904 Ray Mockup','E462')]);wait(1300);look();ok('copies turned off: nobody is emailed',len(mail())==n);get('/prop/COPIES_OFF/no')
    for s in(c1,c2,c3): s.close()
g.kill();ok('no script errors',not errs,errs);print('RESULT:','ALL PASSED' if not bad else 'FAILED '+str(bad));sys.exit(1 if bad else 0)
