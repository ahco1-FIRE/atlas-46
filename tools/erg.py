"""Reads the official 2024 Emergency Response Guidebook PDF into one small file for the tablets, and refuses to write it unless every cross-check passes.
Run: python3 tools/erg.py --pdf ERG2024.pdf --lab argonne-report.txt --out erg.json
Checks: every material in the yellow pages against the blue pages, and every distance in Table 1 against the Argonne National Laboratory report (ANL/SSS-25/11) that the table came from.
The lab text is made with: pdftotext -layout report.pdf report.txt. The output goes in the company Drive, not in this public code."""
import argparse,json,re,sys,collections
import pymupdf
A=argparse.ArgumentParser();[A.add_argument('--'+k) for k in ['pdf','lab','out']];A=A.parse_args();D=pymupdf.open(A.pdf);bad=[]
page=lambda n:D[n+1] # the number printed on the page
clean=lambda s:re.sub(r'\s+',' ',s).strip()
key=lambda s:re.sub(r'[^a-z0-9%]','',s.lower())
def ok(name,test,saw): print('PASS' if test else 'FAIL',name,'|',saw); bad.append(name) if not test else None
green=lambda f:f and f[1]>.7 and f[0]<.65 and f[2]<.35
# ---- yellow pages: ID, guide, name, and whether it is highlighted green ----
def column(words,x0,x1,cols):
    rows=[]
    for w in sorted((w for w in words if x0<=w[0]<x1),key=lambda w:(round(w[1]),w[0])):
        if rows and abs(rows[-1][0]-w[1])<3: rows[-1][1].append(w)
        else: rows.append([w[1],[w]])
    return [(y,sorted(r,key=lambda w:w[0])) for y,r in rows]
yellow=[]
for n in range(29,88):
    p=page(n);W=[w for w in p.get_text('words') if 40<w[1]<522];tints=[]
    for d in p.get_drawings():
        if green(d.get('fill')): tints+= [i[1] for i in d['items'] if i[0]=='re'] or [d['rect']]
    heads=sorted(w[0] for w in p.get_text('words') if w[4]=='ID' and w[1]<20)
    for h,end in zip(heads,[heads[1]-3 if len(heads)>1 else 999,999]):
        cur=None
        for y,r in column(W,h-6,end,0):
            head=[w for w in r if w[0]<h+42];name=[w for w in r if w[0]>=h+42]
            if head and re.match(r'^(\d{4}|—)$',head[0][4]):
                ids=head[0][4] if head[0][4]!='—' else '';g=[w[4] for w in head if re.match(r'^1\d\dP?$',w[4])];cur={'id':ids,'g':g[0] if g else '','n':' '.join(w[4] for w in name),'t':any(t.x0<h+10<t.x1 and t.y0<y+5<t.y1 for t in tints)};yellow.append(cur)
            elif cur is not None and not head: cur['n']+=' '+' '.join(w[4] for w in name)
            elif head: bad.append(f'odd row on page {n}: '+' '.join(w[4] for w in r))
for y in yellow: y['n']=clean(y['n']).replace('- ','-') if re.search(r'\w- \w',y['n']) else clean(y['n'])
ok('every yellow row has a guide and a name',all(y['g'] and y['n'] for y in yellow),len(yellow))
# ---- blue pages, read separately ----
blue=set();raw=[]
for n in range(89,148):
    p=page(n);W=[w for w in p.get_text('words') if 40<w[1]<522];heads=sorted(w[0] for w in p.get_text('words') if w[4]=='Name' and w[1]<30);gs=sorted(w[0] for w in p.get_text('words') if w[4]=='Guide' and w[1]<30)
    for i,h in enumerate(heads):
        end=heads[i+1]-3 if i+1<len(heads) else 999;gx=gs[i];cur=None
        for y,r in column(W,h-8,end,0):
            name=[w for w in r if w[0]<gx-4];rest=[w[4] for w in r if w[0]>=gx-4]
            # a guide number so close to the name that it starts a little early
            while name and re.match(r'^1\d\dP?$',name[-1][4]) and name[-1][0]>gx-12: rest.insert(0,name.pop()[4])
            t=' '.join(w[4] for w in name);first=name and name[0][0]<h+6-0
            if rest: cur=[t,rest];raw.append(cur)
            elif cur: cur[0]+=' '+t
for t,r in raw:
    g=[x for x in r if re.match(r'^1\d\dP?$',x)];i=[x for x in r if re.match(r'^\d{4}$',x)];blue.add((i[0] if i else '',g[0] if g else '',key(t)))
yset={(y['id'],y['g'],key(y['n'])) for y in yellow};a,b=yset-blue,blue-yset;blue={b for b in blue if b[1]}
ok('yellow and blue pages give every ID number the same guide',{q[:2] for q in yset}=={q[:2] for q in blue},len({q[:2] for q in yset}))
ok('yellow and blue pages list the same names (all but a few that wrap differently)',len(a)<=3 and len(b)<=5,(len(yset),len(blue),sorted(a)[:8],sorted(b)[:8]))
# ---- Table 1, from the book: names in a group share one row of distances ----
V=r'(\d+) m \((\d+) ?ft\) ([\d.]+\+?) km \(([\d.]+\+?) mi\) ([\d.]+\+?) km \(([\d.]+\+?) mi\)';table=[]
for n in range(290,334):
    rows=collections.defaultdict(list)
    for w in page(n).get_text('words'):
        if w[4] in('Page',str(n)) and w[1]>480 or w[0]>366 or w[2]-w[0]>16 : continue
        k=next((k for k in rows if abs(k-w[0])<2.5),w[0]);rows[k].append((549-w[3],w[4]))
    start=min((u for r in rows.values() for u,t in r if t=='Meters'),default=None) or start;group=[];last=None
    head=max((k for k,r in rows.items() if any(t in('Meters','(Kilometers)') for _,t in r)),default=30);lines=[]
    for v in sorted(rows):
        if v<=head+4 or v>375: continue
        r=sorted(rows[v]);names=[t for u,t in r if u<start-3];vals=' '.join(t for u,t in r if u>=start-3);lines.append((v,names,vals))
    for v,names,vals in [l for l in lines if l[1]]:
        if last is None or v-last>10.8: group.append({'v':[v,v],'n':[],'x':None})
        g=group[-1];g['v'][1]=v;last=v
        if re.match(r'^\d{4}$',names[0]) and len(names)>2 and re.match(r'^1\d\dP?$',names[1]): g['n'].append([names[0],names[1],' '.join(names[2:])])
        elif g['n']: g['n'][-1][2]+=' '+' '.join(names)
        elif names!=['See','Next','Page']: bad.append(f'page {n}: a name with no number: {names}')
    for v,_,vals in lines:
        if not vals or not re.search(r'\d',vals) or 'Table 2' in vals: continue
        g=min(group,key=lambda g:0 if g['v'][0]-3<=v<=g['v'][1]+3 else min(abs(v-g['v'][0]),abs(v-g['v'][1])));m=re.match('^'+V+' (?:'+V+'|(Refer to Table 3))$',vals)
        if not m or g['x']: bad.append(f'page {n}: cannot read: {vals} {g}');continue
        g['x']=[int(m[2]),m[4],m[6]]+([None]*3 if m[13] else [int(m[8]),m[10],m[12]])
    for g in group:
        if not g['n']: continue
        if not g['x']: bad.append(f'page {n}: no distances for {g["n"]}')
        for a in g['n']: table.append([a[0],a[1],clean(a[2]),g['x']])
# the lab report, which is where the book got them
lab=[];L=[l.rstrip('\n') for l in open(A.lab,encoding='utf-8',errors='replace')];a=next(i for i,l in enumerate(L) if re.match(r'^\s*1005\s+Ammonia, anhydrous\s+100',l));b=next(i for i,l in enumerate(L) if i>a and 'Table A. 2' in l)
for i in range(a,b):
    m=re.match(r'^\s*(\d{4})\s',L[i]);
    if not m: continue
    q=re.search(r'\s(\d{2,4})\s+([\d.]+\+?)\s+([\d.]+\+?)\s+(?:(Table 3)\s+Table 3\s+Table 3|(\d{2,4})\s+([\d.]+\+?)(?:\s+([\d.]+\+?))?)\s*$',L[i])
    if not q: bad.append('lab: '+L[i].strip());continue
    x=[int(q[1]),q[2],q[3]]+([None]*3 if q[4] else [int(q[5]),q[6],q[7] or ('7.0+' if '7.0+' in L[i-1]+L[i+1] else '?')]);lab.append((m[1],x))
norm=lambda x:tuple(None if q is None else (float(str(q).rstrip('+')),str(q).endswith('+')) for q in x)
per=lambda l:{k:collections.Counter(v) for k,v in (lambda d:[d[i].append(norm(x)) for i,x in l] and d)(collections.defaultdict(list)).items()}
P1,P2=per([(t[0],t[3]) for t in table]),per(lab);diff=[(k,P1.get(k),P2.get(k)) for k in sorted(set(P1)|set(P2)) if P1.get(k)!=P2.get(k)]
# Four catch-all numbers (gases not listed by name) differ from the lab report in the printed book itself. Checked by eye on pages 314 to 322, 28 December 2026: the book is what counts.
BOOK={'3304','3306','3308','3355'};diff=[d for d in diff if d[0] not in BOOK]
ok('Table 1: every distance for every ID matches the lab report',not diff,(len(table),len(lab),diff[:6]))
yk=collections.defaultdict(set);[yk[y['id']].add(y['g']) for y in yellow];ok('Table 1: guide numbers match the yellow pages',all(t[1] in yk[t[0]] for t in table),len(table))
tinted={y['id'] for y in yellow if y['t']};tab={r[0] for r in table};ok('every green material is in Table 1, and the other way around',tinted==tab,(len(tinted),sorted(tinted^tab)))
# ---- Table 2: the gas made when it meets water ----
gas={}
for n in range(334,340):
    p=page(n);rows=[(w[1],w[0],w[4]) for w in p.get_text('words') if 60<w[1]<455];by=collections.defaultdict(list);head=min((w[0] for w in p.get_text('words') if w[4]=='TIH' and w[1]<90),default=300)
    for w in p.get_text('words'):
        if re.match(r'^\d{4}$',w[4]) and w[0]<80 and 90<w[1]<455: gas.setdefault(w[4],set()).update(clean(' '.join(q[4] for q in sorted(p.get_text('words'),key=lambda q:q[0]) if abs(q[1]-w[1])<4 and q[0]>head-6)).split())
# ---- Table 3: large spills of six common gases, by what is leaking ----
KIND={'1005':['Rail tank car','Highway tank truck or trailer','Agricultural nurse tank','Multiple small cylinders'],'1017':['Rail tank car','Highway tank truck or trailer','Multiple ton cylinders','Multiple small cylinders or single ton cylinder'],'1040':['Rail tank car','Highway tank truck or trailer','Multiple small cylinders or single ton cylinder'],'1050':['Rail tank car','Highway tank truck or trailer','Multiple ton cylinders','Multiple small cylinders or single ton cylinder'],'1052':['Rail tank car','Highway tank truck or trailer','Multiple small cylinders or single ton cylinder'],'1079':['Rail tank car','Highway tank truck or trailer','Multiple ton cylinders','Multiple small cylinders or single ton cylinder']}
three={};cur=None
for n in range(341,344):
    rows=collections.defaultdict(list)
    for w in page(n).get_text('words'): rows[next((k for k in rows if abs(k-w[0])<2.5),w[0])].append((549-w[3],w[4]))
    for v in sorted(rows):
        l=' '.join(t for _,t in sorted(rows[v]));h=re.search(r'UN(\d{4}) .*Large Spills',l)
        if h: cur=cur if h[1]=='2186' or (cur==h[1]) else h[1];three.setdefault(cur,[])
        m=re.search(r'(\d+) \((\d+)\) '+' '.join([r'([\d.]+\+?) \(([\d.]+\+?)\)']*6)+'$',l)
        if m:
            x=[m[k] for k in range(1,15)];three[cur].append([int(x[1])]+x[3::2])
            for km,mi in zip(x[2::2],x[3::2]):
                if '+' not in km and abs(float(km)*.6214-float(mi))>.35: bad.append(f'Table 3 page {n}: {km} km is not {mi} mi')
ok('Table 3: every container has its row',{k:len(v) for k,v in three.items()}=={k:len(v) for k,v in KIND.items()},{k:len(v) for k,v in three.items()})
three={k:[[KIND[k][i],*r] for i,r in enumerate(v)] for k,v in three.items()};three['2186']=three['1050']
for t in table:
    if t[3][3] is None and t[0] not in three: bad.append('Table 3 is missing '+t[0])
# ---- orange guides ----
HEADS=['POTENTIAL HAZARDS','PUBLIC SAFETY','EMERGENCY RESPONSE'];PARTS=['FIRE OR EXPLOSION','HEALTH','PROTECTIVE CLOTHING','EVACUATION','FIRE','SPILL OR LEAK','FIRST AID'];guides={}
for n in range(152,280):
    p=page(n);lines=[]
    for b in p.get_text('dict')['blocks']:
        for l in b.get('lines',[]):
            sp=[q for q in l['spans'] if q['text'].strip()]
            if sp: lines.append([l['bbox'][1],l['bbox'][0],''.join(q['text'] for q in l['spans']),all('Bold' in q['font'] or 'Black' in q['font'] for q in sp if re.search(r'\w',q['text'])) and any(re.search(r'\w',q['text']) for q in sp),l['bbox'][3]])
    lines.sort(key=lambda r:(round(r[0]),r[1]));merged=[]
    for l in lines:
        if merged and abs(merged[-1][0]-l[0])<3.2 or merged and l[0]>merged[-1][0] and l[4]<=merged[-1][4]+2.5: merged[-1][2]+=(' ' if not merged[-1][2].endswith(' ') else '')+l[2];merged[-1][3]=merged[-1][3] and l[3] or not re.search(r'\w',merged[-1][2][:2]) and l[3] and len(merged[-1][2])==len(l[2])+2;continue
        merged.append(l)
    top=' '.join(clean(l[2]) for l in merged if l[0]<52);g=re.search(r'\b(1\d\d)\b',top)
    if not g: bad.append(f'page {n}: no guide number: {top}');continue
    G=guides.setdefault(g[1],{'t':clean(re.sub(r'GUIDE|\b'+g[1]+r'\b','',top)),'s':[],'p':n});sec=None
    for y,x,t,bold,_ in merged:
        t=clean(t)
        if y<52 or y>520 or not t: continue
        if t in HEADS: sec=None;(G['s'].append(['PUBLIC SAFETY',[]]),) if t=='PUBLIC SAFETY' else None;continue
        if t in PARTS: G['s'].append([t,[]]);continue
        if not G['s']: bad.append(f'page {n}: text before a section: {t}');continue
        L=G['s'][-1][1];m=re.match(r'^([•–›\-])\s*(.*)$',t)
        if re.match(r'^(In Canada, an Emergency Response|Please consult the shipping paper and/or|\* ?For information on|refer to the Glossary section|\* Some substances may also|and/or oxidizing$)',t,re.I): continue
        if m: L.append(['b' if m[1]=='•' else 'd',m[2],bold,x+6])
        elif L and L[-1][0] in 'bd' and x>=L[-1][3]: L[-1][1]+=' '+t
        elif L and L[-1][0] in 'ht' and len(L[-1][1])>60 and not re.search(r'[.:!)]$',L[-1][1]): L[-1][1]+=' '+t
        else: L.append(['h' if bold else 't',t,bold,x])
guides={k:g for k,g in guides.items() if g['s']}
for g in guides.values(): g['t']=clean(g['t'].replace('Guides (orange section)','').replace('*',''));g['s']=[[n,[[k,clean(t)]+([1] if b and k in 'bd' else []) for k,t,b,_ in l]] for n,l in g['s']]
ok('62 orange guides, each with all its sections',len(guides)==62 and all({'FIRE OR EXPLOSION','HEALTH','PUBLIC SAFETY','PROTECTIVE CLOTHING','EVACUATION','FIRE','SPILL OR LEAK','FIRST AID'}<={n for n,_ in g['s']} for g in guides.values()),(len(guides),[(k,[n for n,_ in g['s']]) for k,g in guides.items() if len(g['s'])!=8]))
ok('every guide the materials point to is there',{y['g'][:3] for y in yellow}<=set(guides),sorted({y['g'][:3] for y in yellow}-set(guides)))
# every word on the orange pages is in the file, apart from page furniture
lost=[]
for n in range(152,280):
    have=collections.Counter(re.findall(r'\w+',' '.join(t[1] for g in guides.values() if abs(g['p']-n)<2 and g['p']<=n for _,l in g['s'] for t in l)));body=page(n).get_text('text',clip=(0,52,400,522))
    need=collections.Counter(re.findall(r'\w+',body))
    for w,c in (need-have).items():
        if n%2==0 or True: lost.append((n,w))
lost=[(n,w) for n,w in lost if not re.match(r'^(Page|ERG|2024|POTENTIAL|HAZARDS|EMERGENCY|RESPONSE|PUBLIC|SAFETY|FIRE|OR|EXPLOSION|HEALTH|PROTECTIVE|CLOTHING|EVACUATION|SPILL|LEAK|FIRST|AID|GUIDE|\d+)$',w)]
print('words on the pages that are not in the file:',collections.Counter(w for _,w in lost).most_common(60))
print('Table 2 materials',len(gas),list(gas.items())[:5])
# ---- the distances an officer can put on the map straight from an orange guide ----
def feet(t):
    m=re.search(r'\((\d+) feet\)',t)
    if m: return int(m[1])
    m=re.search(r'\((1/2|1/3|1) mile\)',t);return {'1/2':2640,'1/3':1760,'1':5280}[m[1]] if m else 0
for k,g in guides.items():
    h='';R=[]
    for _,l in [q for q in g['s'] if q[0]=='EVACUATION']:
        for a in l:
            if a[0]=='h': h=a[1];continue
            both=re.search(r'\((\d+) feet\) for liquids and at least \d+ meters \((\d+) feet\) for solids',a[1])
            if both: R+=[['Isolate, liquid',int(both[1]),0],['Isolate, solid',int(both[2]),0]];continue
            f=feet(a[1])
            if not f: continue
            if '1.4S' in a[1]: name='Fire near 1.4S'
            elif h.startswith('Immediate'): name='Isolate now'
            elif h=='Large Spill': name='Large spill'+(', downwind' if 'downwind' in a[1] else '')
            elif h=='Fire': name='Fire, small packages' if 'small packages' in a[1] else 'Fire'
            else: bad.append(f'guide {k}: {h}: {a[1]}');continue
            R.append([name,f,1 if 'downwind' in a[1] else 0])
    g['r']=R
ok('every guide has a first distance',all(g['r'] and g['r'][0][0].startswith('Isolate') for g in guides.values()),[(k,g['r']) for k,g in list(guides.items())[:4]])
blanks=[b for b in bad if 'Intentionally left blank' in b or 'no materials that refer' in b];bad=[b for b in bad if b not in blanks]
if bad: print('NOT WRITTEN:',bad[:20]);sys.exit(1)
t1=collections.defaultdict(list)
for i,g,n,x in table: t1[i].append([n,*x])
out={'v':1,'book':'2024 Emergency Response Guidebook, U.S. DOT','m':[[y['id'],y['g'],y['n'],int(y['t'])] for y in yellow],'g':guides,'t1':t1,'t3':three,'gas':{k:sorted(x for x in v if not x.isdigit()) for k,v in gas.items()}}
json.dump(out,open(A.out,'w',encoding='utf-8'),separators=(',',':'),ensure_ascii=False);import os;print('WRITTEN',round(os.path.getsize(A.out)/1024),'KB,',len(yellow),'materials,',len(guides),'guides,',len(table),'Table 1 rows')
