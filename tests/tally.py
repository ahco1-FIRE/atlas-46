# THE ATTENDANCE RECORD: how many calls each member was on, from both stations and every tablet. Made-up people. The formulas are worked out by LibreOffice.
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
    import tempfile,openpyxl;get('/prop/TALLY_GAP/0.001')
    Y=DAY_[:4];book=lambda:next((b for b in json.loads(get('/books')) if b['name']=='ATLAS 46 attendance record'),None)
    def people(): return [dict(zip(book()['tabs']['Attendance'][0],r)) for r in book()['tabs']['Attendance'][1:]]
    def calls(): return [dict(zip(book()['tabs']['Calls'][0],r)) for r in book()['tabs']['Calls'][1:]]
    def sums():
        w=openpyxl.Workbook();w.remove(w.active)
        for n,g in book()['tabs'].items():
            x=w.create_sheet(n)
            for r in g: x.append([None if v=='' else v for v in r])
        d=tempfile.mkdtemp();w.save(d+'/a.xlsx');subprocess.run(['soffice','--headless','--convert-to','xlsx:Calc MS Excel 2007 XML','--outdir',d+'/o',d+'/a.xlsx'],capture_output=True,timeout=90);x=openpyxl.load_workbook(d+'/o/a.xlsx',data_only=True)['Totals '+Y]
        return x['C3'].value,{r[1]:dict(calls=r[2],share=r[3],rode=r[4],station=r[5],none=r[6],note=r[7] or '') for r in x.iter_rows(min_row=5,values_only=True) if r[1]}
    def tablet(t,addr,no,who,by='901'):
        t.set_default_timeout(20000);t.goto(url+'index.html');t.goto(url+'reports.html#quick');t.wait_for_selector('#one:not([hidden])');t.fill('#address',addr)
        if no: t.fill('#number',no)
        t.fill('#by',by);t.locator('#bylist button').first.click();t.click('#tabs [data-step=crewstep]')
        for w,u in who: t.fill('#find',w);t.wait_for_timeout(900);t.locator('#people button',has_text=w).first.click();t.wait_for_timeout(500);t.click(f'#units [data-unit="{u}"]');t.wait_for_timeout(900)
        t.click('#tabs [data-step=finish]');t.wait_for_timeout(600);v=t.inner_text('#goesto');t.click('#mailgo');t.wait_for_function('/was sent the link/.test(document.querySelector("#receipts").textContent)',timeout=30000);return v
    c4,en=dev(p,'E46-1')
    i2,r=file(s2,'30 Triple Road',[('904 Ray Mockup','E462'),('906 Al Standin','Station 2')],number='27-0030');look();b=book()
    ok('the spreadsheet is made by itself, in the folder of record',b and b['folder']=='ATLAS 46 folder of record' and list(b['tabs'])==['Totals '+Y,'Attendance','Calls'],b and [b['folder'],list(b['tabs'])])
    file(s1,'30 Triple Road',[('904 Ray Mockup','E462'),('903 Kim Tester','E461')],by='903 Kim Tester',number='27-0030')
    v=tablet(tb,'30 Triple Road','30',[('904','E462'),('905','E461')]);ok('the tablet says who should submit','Only the officer in charge should submit attendance from a tablet' in v,v);look()
    v=people();ray=[x for x in v if 'Ray Mockup' in x['Name']];ok('Station 1, Station 2 and an officer tablet, one call: each person is on it ONCE, with every place it came from',len(v)==4 and len(ray)==1 and ray[0]['Filed from']=='Station 1, Station 2, LT-4' and ray[0]['Run number'][2:]=='-0030',v)
    tablet(en,'31 Engine Street','31',[('904','E461')]);look();v=[x for x in people() if x['Run number'].endswith('-0031')];w=[c for c in calls() if c['Run number'].endswith('-0031')][0]['Needs attention'];ok('an officer in charge who is on no sheet is pointed out','901 Pat Example, is not on any attendance sheet' in w,w);ok('an apparatus tablet is recorded',len(v)==1 and v[0]['Filed from']=='E46-1' and v[0]['Where']=='Apparatus',v)
    n,t=sums();ok('TOTALS: Ray 2, Kim 1, Al 1 at the station, somebody on no call 0',n==2 and t['Ray Mockup']['calls']==2 and t['Ray Mockup']['share']==1 and t['Ray Mockup']['rode']==2 and t['Kim Tester']['calls']==1 and t['Al Standin']['station']==1 and t['Al Standin']['rode']==0 and any(x['calls']==0 for x in t.values()),[n,t])
    a=people();look();look();file(s2,'30 Triple Road',[('904 Ray Mockup','E462'),('906 Al Standin','Station 2')],by='903 Kim Tester',id=i2,number='27-0030');look();ok('the same sheet again adds nothing',len(people())==len(a) and len(calls())==2,len(people()))
    file(s2,'30 Triple Road',[('904 Ray Mockup','E462')],id=i2,number='27-0030');look();n,t=sums();ok('taken off a sheet: the count goes down',t['Al Standin']['calls']==0 and len(people())==4,[t['Al Standin'],len(people())])
    i3,r=file(s2,'32 No Number Court',[('906 Al Standin','E462'),('999 Somebody New','E462')]);look();n,t=sums();c_=[c for c in calls() if c['Address']=='32 No Number Court'][0];ok('no run number yet: counted, and said',t['Al Standin']['calls']==1 and t['Al Standin']['none']==1 and 'No run number yet' in c_['Needs attention'],[t['Al Standin'],c_]);ok('somebody not on the member list is counted and marked',t['Somebody New']['calls']==1 and 'Not on the active' in t['Somebody New']['note'],t['Somebody New'])
    file(s1,'32 No Number Court',[('906 Al Standin','E462')],by='903 Kim Tester',number='27-0033');look();v=[c for c in calls() if c['Address']=='32 No Number Court'];ok('a number that comes later joins the same call, or the sheet warns that it may be counted twice',len(v)==1 or all('May be the same call' in c['Needs attention'] for c in v),v)
    c_=[c for c in look()['calls'] if c['number'].endswith('-0031')][0];api(s1,{'do':'finish','call':c_['id'],'number':'35','officer':'901 Pat Example','print':[]});look();v=[x for x in people() if x['Address']=='31 Engine Street'];ok('the run number is corrected: the same lines change, none are added',len(v)==1 and v[0]['Run number'].endswith('-0035'),v)
    t2=[c for c in calls() if c['Run number'].endswith('-0030')][0];ok('the call says who filed: both stations and the tablet',t2['Station 1'].startswith('2, by 903') and t2['Station 2'].startswith('1, by') and t2['Tablets'].startswith('LT-4: 2, by'),t2)
    tablet(en,'30 Triple Road','30',[('906','E461')],by='904');look();v=[c for c in calls() if c['Run number'].endswith('-0030')][0];ok('a tablet that is not the officer in charge: still counted, and pointed out','not the officer in charge' in v['Needs attention'] and 'More than one tablet' in v['Needs attention'] and any(x['Name']=='Al Standin' and x['Run number'].endswith('-0030') for x in people()),v['Needs attention'])
    file(s2,'40 Last Year Road',[('904 Ray Mockup','E462')],date=str(int(Y)-1)+'-12-31',number='26-0999');look();b=book();ok('a call dated last year goes to its own Totals tab','Totals '+str(int(Y)-1) in b['tabs'] and sums()[1]['Ray Mockup']['calls']==2,list(b['tabs']))
    ok('run by hand it changes nothing when all is right','0 calls written' in get('/run/makeTally'),get('/run/makeTally'))
    for s in(c1,c2,c3,c4): s.close()
g.kill();ok('no script errors',not errs,errs);print('RESULT:','ALL PASSED' if not bad else 'FAILED '+str(bad));sys.exit(1 if bad else 0)
