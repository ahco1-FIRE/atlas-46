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
    get('/prop/MAIL_WAIT/0')
    check_=get('/run/checkForms');ok('the built-in check reads all three forms from Drive',check_.count('GOOD')==3,check_)
    # Station 2 -> Form 15
    clear(s1);clear(s2);i2,r=file(s2,'12 Form Street',[('906 Al Standin','E462'),('903 Kim Tester','Station 2'),('904 Ray Mockup','E461'),('901 Pat Example','TL46',1)]);upd(s1);v=out(s1);t_=text(v[0]) if v else ''
    ok('STATION 2: its sheet comes out at Station 1 by itself, on Form 15',r['ok'] and len(v)==1 and '12 Form Street' in t_ and '904 Ray Mockup' in t_ and re.search(r'901\s+.*Pat Example',t_,re.S) is not None,t_)
    w=kept('12 Form','Station 2 attendance.pdf')+kept('12 Form','01 Station 2 attendance.pdf');ok('the same form is in the call folder and the folder of record',len(w)==2 and all('12 Form Street' in text(x) for x in w),len(w));upd(s1);ok('it prints once',len(out(s1))==1)
    clear(s1);file(s2,'12 Form Street',[('906 Al Standin','E462')],id=i2,moved=False);upd(s1);v=out(s1);ok('a changed sheet prints again and says CORRECTED',len(v)==1 and 'CORRECTED' in text(v[0]),[text(x)[:80] for x in v])
    clear(s1);file(s2,'13 Crowd Road',[(f'9{k:02d} Person Number{k}','E462') for k in range(20,62)]);upd(s1);v=out(s1);t_=text(v[0]) if v else '';ok('more people than lines: more pages, and nobody is left off',len(v)==1 and pages(v[0])>1 and all(f'Number{k}' in t_ for k in range(20,62)),[k for k in range(20,62) if f'Number{k}' not in t_])
    # Station 1 -> its own form
    rep={'alarm':'14:02','type':'111 Building fire','actions':'11 Extinguish; 51 Ventilate','last':'Sampleowner','phone':'555-0100','narrative':'Light smoke on arrival.\nChecked <all> floors.','units':{'E461':{'driver':'903 Kim Tester','officer':'901 Pat Example'}}}
    clear(s1);n=len(json.loads(get('/peek'))['mails']);i1,r=file(s1,'14 One Paper Lane',[('903 Kim Tester','E461'),('901 Pat Example','E461'),('904 Ray Mockup','E461'),('906 Al Standin','Station 1')],by='903 Kim Tester',report=rep);upd(s1);v=out(s1);t_=text(v[0]) if v else ''
    ok('STATION 1: ONE paper, its own form, with the crew, the codes and the narrative',r['ok'] and len(v)==1 and all(x in t_ for x in ['111','14:02','Sampleowner','Light smoke on arrival.','Checked <all> floors.','903','904']) and '14 One Paper' in t_,t_)
    ms=[m for m in json.loads(get('/peek'))['mails'][n:] if 'Who is on' in m['subject']];a=kept('14 One','Station 1 attendance.pdf');ok('members are emailed the attendance only: no owner, no phone, no narrative',len(ms)==1 and ms[0]['attached']==['Station 1 attendance.pdf'] and a and all('555-0100' not in text(x) and 'smoke' not in text(x) and '904' in text(x) for x in a),len(a))
    a=kept('14 One','Run report, Station 1.pdf');ok('the full report is kept in the call folder',len(a)==1 and 'Sampleowner' in text(a[0]),len(a))
    clear(s2);clear(s1);r=api(s2,{'do':'paper','call':r['call'],'job':'x'});ok('Station 2 cannot fetch a paper that is waiting for Station 1',r.get('gone') is True and 'pdf' not in r,r)
    # the Print button before filing
    s1.evaluate("goHome()");s1.click('#other');s1.fill('#address','15 Draft Court');s1.evaluate("draft.by='903 Kim Tester';draft.people=[{who:'904 Ray Mockup',unit:'E462'}]");clear(s1);s1.evaluate("document.getElementById('formprint').onclick()");s1.wait_for_timeout(2500);v=out(s1);ok('Print before filing uses the company form too',len(v)==1 and '15 Draft Court' in text(v[0]) and '904' in text(v[0]),[text(x)[:200] for x in v] or s1.evaluate('top.papers'))
    c1.set_offline(True);clear(s1);s1.evaluate("document.getElementById('formprint').onclick()");s1.wait_for_timeout(1500);v=s1.evaluate('top.papers||[]');ok('with no internet Print still works, on the built-in sheet',len(v)==1 and '15 Draft Court' in v[0],v);c1.set_offline(False)
    s1.evaluate("Object.defineProperty(navigator,'pdfViewerEnabled',{value:false,configurable:true})");clear(s1);file(s2,'15 Plain Chrome',[('906 Al Standin','E462')]);upd(s1);v=s1.evaluate('top.papers||[]');ok('Chrome set to download PDFs: the older sheet prints, never a blank page',len(v)==1 and '15 Plain Chrome' in v[0] and not out(s1),v);s1.evaluate("Object.defineProperty(navigator,'pdfViewerEnabled',{value:true,configurable:true})")
    # the form changes in Drive
    if not real:
        subprocess.run(['node',R+'/tests/blank-forms.mjs',B,'NEWVERSION'],check=True);post_('/reform/FORM_15',load('FORM_15'));clear(s1);file(s2,'16 New Form Ave',[('906 Al Standin','E462')]);upd(s1);v=out(s1);ok('SOURCE OF TRUTH: the form is changed in Drive, and the very next sheet uses it',len(v)==1 and 'NEWVERSION' in text(v[0]),[text(x)[:60] for x in v])
        subprocess.run(['node',R+'/tests/blank-forms.mjs',B,'BROKEN'],check=True);post_('/reform/FORM_15',load('FORM_15'));clear(s1);n=len(json.loads(get('/peek'))['mails']);r1=file(s2,'17 Broken Form',[('906 Al Standin','E462')])[1];r2=file(s2,'18 Broken Form',[('906 Al Standin','E462')])[1];upd(s1);v=s1.evaluate('top.papers||[]');ms=[m for m in json.loads(get('/peek'))['mails'][n:] if 'cannot use a form' in m['subject']]
        ok('a form that lost a box: the older sheet still prints, nothing is lost',r1['ok'] and r2['ok'] and sum('Broken Form' in x for x in v)==2,v);ok('an administrator is told once, not for every call',len(ms)==1 and 'Line Number Completing Form' in json.dumps(ms),[(m['to'],m['subject']) for m in ms])
        post_('/reform/FORM_15',open(B+'/FORM_15.pdf','rb').read());subprocess.run(['node',R+'/tests/blank-forms.mjs',B],check=True);post_('/reform/FORM_15',load('FORM_15'));clear(s1);file(s2,'19 Fixed Form',[('906 Al Standin','E462')]);upd(s1);ok('fixed in Drive: the form is used again by itself',len(out(s1))==1)
    if not real:
        # the form is rebuilt, and every box gets another name and another kind
        subprocess.run(['node',R+'/tests/blank-forms.mjs',B,'NEW2027'],check=True);post_('/reform/FORM_15',load('FORM_15'));post_('/reform/FORM_14',load('FORM_14'));v=get('/run/checkForms');ok('the company rebuilds both forms: all three still open',v.count('GOOD')==3,v)
        clear(s1);file(s2,'19 Rebuilt Road',[('906 Al Standin','E462'),('904 Ray Mockup','Station 2'),('908 Montgomery Verylongfirstname Lastname','E461'),('901 Pat Example','TL46',1)]);upd(s1);v=out(s1);t_=text(v[0]) if v else '';ok('Form 15 as rebuilt: written in, names whole',len(v)==1 and 'NEW2027' in t_ and '19 Rebuilt Road' in t_ and '904 Ray Mockup' in t_ and '908 Lastname' in t_ and 'Pat Example' in t_,t_)
    # a tablet: one Submit, nothing picked
    tb.set_default_timeout(20000);upd(s2);upd(s2);clear(s1);clear(s2);n=len(json.loads(get('/peek'))['mails']);tb.goto(url+'reports.html#quick');tb.wait_for_selector('#one:not([hidden])');tb.fill('#address','20 Tablet Trail');tb.fill('#number','7');tb.fill('#by','901');tb.locator('#bylist button').first.click();tb.click('#tabs [data-step=crewstep]')
    for w in('903','904'): tb.fill('#find',w);tb.wait_for_timeout(900);tb.locator('#people button',has_text=w).first.click();tb.wait_for_timeout(600);tb.click('#units [data-unit="E461"]');tb.wait_for_timeout(900)
    tb.click('#tabs [data-step=runstep]');tb.locator('#runform textarea').first.fill('Light smoke on arrival.');tb.wait_for_timeout(700);tb.click('#tabs [data-step=finish]');tb.wait_for_timeout(600);tb.click('#mailgo');tb.wait_for_function('/was sent the link/.test(document.querySelector("#receipts").textContent)',timeout=30000);until(tb,STILL);upd(s1);upd(s2);s1.wait_for_timeout(1500);v=[text(x) for x in out(s1)];N_=DAY_[2:4]+'-0007'
    ok('TABLET: the attendance form and the officer report print at Station 1 by themselves, not at Station 2',len(v)==2 and any('FORM 15' in x or 'Incident Description' in x for x in v) and any(('FORM 14' in x or 'INCIDENT NARR' in x) and 'Light smoke' in x and N_ in x for x in v) and not any('20 Tablet' in text(x) for x in out(s2)),[len(v),len(out(s2)),['FORM 15' in x for x in v],['Light smoke' in x for x in v],[N_ in x for x in v],[text(x)[:200] for x in out(s2)]])
    ms=json.loads(get('/peek'))['mails'][n:];ok('everybody on the call gets an email, and the officer gets the folder',sum('Who is on' in m['subject'] for m in ms)==1 and sum(m['subject'].startswith('Your call folder') for m in ms)==1,[(m['to'],m['subject']) for m in ms])
    if not real: x=[x for x in v if 'FORM 14' in x][0];ok('Form 14 as rebuilt: crew in the drop-downs, by line number',re.search(r'\b903\b.*\b904\b',x) is not None and 'NEW2027' in x,x)
    v=[x['path'] for x in tree() if 'AHCO1 '+N_+', '+DAY_+'/' in x['path']];ok('the call folder and the archive are named by run number and date, with both papers in each',sum(x.startswith('ATLAS 46 folder of record/') for x in v)==2 and sum(not x.startswith('ATLAS 46 folder of record/') for x in v)==2,v)
    clear(s1);tb.click('#mailgo');tb.wait_for_timeout(1500);until(tb,STILL);upd(s1);s1.wait_for_timeout(1000);ok('Submit again with nothing changed: no second paper and no second email',out(s1)==[] and len(json.loads(get('/peek'))['mails'])==n+len(ms),len(out(s1)))
    for s in(c1,c2,c3): s.close()
g.kill();print('errors',errs);ok('no script errors',not errs,errs);print('RESULT:','ALL PASSED' if not bad else 'FAILED '+str(bad));sys.exit(1 if bad else 0)
