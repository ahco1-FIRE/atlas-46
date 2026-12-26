"""Makes app/neris.js, the official NERIS answer lists, from the public NERIS V1 Core Schemas.
Get them: https://neris-prod-public.s3.us-east-2.amazonaws.com/docs/NERIS_V1_Core_Schemas.zip
Run: python3 tools/neris.py FOLDER_WITH_THE_XLSX_FILES"""
import json,os,re,sys,openpyxl
src=sys.argv[1];out=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','app','neris.js')
want={'incident_type_files.xlsx':dict(type_incident='incident',type_action_tactic='action',type_noaction='noaction',type_aid='aid',type_aid_nonfd='nonfd',type_alarm_smoke='smoketype',type_alarm_operation='alarmop',type_alarm_fire='firealarm',type_fire_bldg_damage='damage',type_fire_cause_in='causein',type_fire_cause_out='causeout',type_fire_condition_arrival='arrival',type_fire_invest_need='invest',type_hazard_disposition='disposition',type_hazard_released_into='into',type_hazard_cause='relcause',type_medical_patient_care='care',type_medical_transport='transport',type_room='room',type_water_supply='water',type_suppress_fire='sprinkler',type_suppress_operation='sprinklerop',type_rr_presence='presence'),'shared_type_files.xlsx':dict(type_location_use='use',type_vacancy='vacancy')}
fix=lambda s:re.sub(r'\s+',' ',str(s)).strip().replace('Fire Sevice','Fire Service').replace('Arching','Arcing')   # as the RMS spells it
N={}
for f,m in want.items():
    w=openpyxl.load_workbook(os.path.join(src,f),read_only=True,data_only=True)
    for sheet,key in m.items():
        rows=list(w[sheet].iter_rows(values_only=True));h=rows[0];d=[i for i,c in enumerate(h) if str(c).startswith('description')];a=h.index('active') if 'active' in h else None;N[key]=[]
        for r in rows[1:]:
            if not r[0] or (a is not None and r[a] is False): continue
            p=[fix(r[i]) for i in d if r[i]]
            N[key].append(p if key in('incident','action','use') else p[-1])
open(out,'w').write("/* Official NERIS V1 answer lists. Made by tools/neris.py. Do not edit by hand. */\nself.NERIS = "+json.dumps(N,ensure_ascii=False,separators=(',',':')).replace('],"','],\n"')+";\n")
print({k:len(v) for k,v in N.items()})
