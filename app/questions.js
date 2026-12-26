/* Which questions go with which call. Answer lists are the official NERIS ones (neris.js), so the words match the RMS.
   Conditions follow the NERIS V1 Core Schemas ("possible_if" and "neris_core_if"). "need" marks what NERIS asks for on that kind of call.
   Nothing here is ever forced: every question can be skipped. "goes" is the box in the RMS report. */
'use strict';
self.QUESTIONS = (() => {
  const N = self.NERIS, last = p => p[p.length - 1], yes = ['Yes', 'No'];
  const T = (a, b, ...c) => N.incident.filter(p => p[0] === a && (!b || p[1] === b) && (!c.length || c.some(x => last(p).startsWith(x))));
  const HZ = 'Hazardous Situation', NE = 'No Emergency', PS = 'Public Service', ALARM = 'Alarms (Non Medical)', NONCHEM = 'Hazard Non-Chemical', HAZMAT = 'Hazardous Materials';
  /* Types of call use the RMS's own categories and words. This is a fire department without EMS, so Medical is two choices:
     Medical Support covers any medical call, and the injury crash code is there because the company files it often.
     Order: the company's 555 approved reports for 2026, most used first. Types not used in 2026 follow in the official order. */
  const MED = ['Medical', 'Medical Support'];
  const USED = ['Malfunctioning Alarm', 'Fire / Smoke Alarm', 'Accidental Alarm', 'Cancelled', 'Gas Leak / Gas Odor', 'CO Alarm', 'Hazardous Situation|Hazard Non-Chemical|Motor Vehicle Collision', 'Medical|Injury / Trauma|Motor Vehicle Collision', 'Electrical Power Line Down / Arcing / Malfunction', 'Smoke Investigation',
    'Investigate Hazardous Release (Nothing Found)', 'Structural Involvement', 'Odor', 'Other Outside Fire', 'Citizen Assist / Service Call', 'Vehicle Fire - Passenger', 'Confined Cooking / Appliance Fire', 'Vehicle Fire - Commercial', 'Other False Call', 'Aviation Standby', 'No Incident Found Upon Arrival / Location Error', 'Electrical Hazard / Short Circuit',
    'Motor Vehicle Collision Extrication / Entrapment', 'Smoke From Nonhostile Source (Smoke Scare)', 'Other Alarm', 'Vegetation / Grass Fire', 'Carbon Monoxide Release', 'Utility Infrastructure Fire', 'Elevator / Escalator Rescue', 'Chimney Fire', 'Fuel Spill / Fuel Odor', 'Room and Contents Fire', 'Intentional False Alarm', 'Dumpster / Other Outdoor Container Fire', 'Controlled Burning (Authorized)', 'Weather Response', 'Standby', 'Damage Assessment'];
  const rank = p => { const n = USED.findIndex(u => u === last(p) || u === p.join('|')); return n < 0 ? 999 : n; };
  const ALL = [...N.incident.filter(p => p[0] !== 'Medical' || p.join('|') === USED[7]), MED];
  const TOP = USED.slice(0, 10).map(u => ALL.find(p => u.includes('|') ? p.join('|') === u : last(p) === u));
  /* Category, then the RMS's second level as a heading, then the types. Busiest first at every level. */
  const best = list => Math.min(...list.map(rank));
  const split = (list, by) => [...new Set(list.map(by))].map(k => [k, list.filter(p => by(p) === k)]).sort((a, b) => best(a[1]) - best(b[1]));
  const TYPES = split(ALL, p => p[0]).map(([k, list]) => [k, k === 'Medical' ? [['', [MED, ...list.filter(p => p !== MED)]]] : split(list, p => p.length > 2 ? p[1] : '').map(([h, l]) => [h, [...l].sort((a, b) => rank(a) - rank(b))])]);
  const A = (a, b, ...c) => N.action.filter(p => p[0] === a && (!b || (p[1] || '').startsWith(b)) && (!c.length || c.includes(p[2]))).map(p => p.join(' / '));
  const name = p => p.join(' / ');
  const USE = (...x) => N.use.filter(p => x.some(k => last(p).startsWith(k))).map(name);

  function build(r) {
    const types = r.types || [], a = r.answers || {}, out = [];
    const is = (x, y, z) => types.some(p => p[0] === x && (!y || p[1] === y) && (!z || last(p).startsWith(z)));
    const fire = is('Fire'), structure = is('Fire', 'Structure Fire'), outside = is('Fire', 'Outside Fire'), haz = is(HZ), crash = types.some(p => /Motor Vehicle/.test(last(p))), none = types.length > 0 && types.every(p => p[0] === NE && p[1] !== 'False Alarm');
    const alarm = is(PS, ALARM) || is(NE, 'False Alarm'), water = is('Rescue'), gas = types.some(p => /Gas|Carbon|CO Alarm|Odor/.test(last(p)));
    let group; const part = t => { group = t; };
    const q = (id, ask, goes, kind, more = {}) => out.push({ id, ask, goes, kind, group, ...more });

    /* The main screen: these and the type of call. Nothing else shows until it is opened. */
    part('');
    const HM = 'Hazardous Situation Mitigation', PV = 'Provide Services', CC = 'Command And Control', two = (a, b) => N.action.filter(p => p[0] === a && p[1] === b && p.length === 2).map(name);
    const common = none ? [...N.noaction, ...A('Investigation')] : [...A('Investigation'), ...A(CC, 'Establish'), ...A(PV, 'Control Traffic')];
    if (structure) common.push(...A(CC, 'Incident Assess'), ...A('Suppression', 'Structural'), ...A('Forcible Entry'), ...two('Search Structure', 'Door Initiated Search'), ...two('Ventilation', 'Positive Pressure'), ...A('Salvage And Overhaul'));
    else if (fire) common.push(...A('Suppression', 'Outside', 'Fire Control / Extinguishment'), ...(outside ? A('Suppression', 'Outside', 'Establish Fire Lines', 'Structure Protection') : []));
    if (gas || is(HZ, HAZMAT) || is(HZ, 'Investigation') || is(PS, ALARM, 'CO')) common.push(...A(HM, 'Atmospheric Monitoring (Int'), ...A(HM, 'Remove'));
    if (gas) common.push(...two('Ventilation', 'Positive Pressure'), ...A(HM, 'Leak'));
    else if (is(HZ, HAZMAT) || crash) common.push(...A(HM, 'Spill'));
    if (alarm) common.push(...A(PV, 'Restore/Reset'), ...A(PV, 'Shut Down Alarm'));
    if (is('Medical') || is(PS, 'Citizen Assist') || is(PS, 'Other')) common.push(...A(PV, 'Assist Uninjured'));
    if (is(PS, 'Disaster / Weather') || is(HZ, NONCHEM, 'Elec')) common.push(...A(PV, 'Damage'), ...A(PV, 'Secure'));
    if (water) common.push(...A('Provide Equipment', 'Provide Special'), ...A('Provide Equipment', 'Provide Light'));
    if (!types.length || alarm) common.push(...N.noaction);
    /* Everything else, in the RMS's own categories. No patient care: the company has no EMS. */
    const mine = N.action.filter(p => p[0] !== 'Emergency Medical Care');
    q('actions', 'What did we do?', 'Actions', 'many', { need: true, options: [...new Set(common)], alone: N.noaction, cats: [...[...new Set(mine.map(p => p[0]))].map(k => [k, mine.filter(p => p[0] === k).map(name)]), ['No Action', N.noaction]] });
    q('aid', 'Mutual aid', 'Aid Direction', 'one', { options: ['None', 'Aid Received', 'Aid Given'] });
    if (a.aid && a.aid !== 'None') q('aiddept', 'Which departments?', 'Name of Department', 'text', { need: true });

    /* Optional rows. The ones made for this type of call come first. */
    if (crash || is('Fire', 'Transportation Fire')) {
      part('Vehicles');
for (let n = 1; n <= (a.vehicle3 ? 6 : 3); n++) q('vehicle' + n, 'Vehicle ' + n, 'Vehicle ' + n, 'text', n === 1 ? { hint: 'Plate, color and make. Or just take a photo of each plate.' } : {});
    }
    if (fire) {
      part('The fire');
      if (structure) {
        q('arrival', 'What did you see when you got there?', 'Arrival Condition', 'one', { options: N.arrival, need: true });
        q('spread', 'Did it spread after you arrived?', 'Fire Progression', 'one', { options: yes });
        q('damage', 'How bad is the damage?', 'Fire Damage', 'one', { options: N.damage, need: true });
        q('floor', 'What floor did it start on?', 'Floor of Origin', 'number', { need: true, hint: '1 is ground floor, -1 is the basement' });
        q('room', 'What room did it start in?', 'Room of Origin', 'one', { options: N.room, need: true });
        q('causein', 'Likely cause', 'Structure Fire Cause', 'one', { options: N.causein, need: true });
      }
      if (outside) {
        q('causeout', 'Likely cause', 'Outside Fire Cause', 'one', { options: N.causeout, need: true });
        q('acres', 'About how many acres burned?', 'Acres Burned', 'number', { need: true, hint: 'A tenth of an acre is 0.1' });
      }
      q('water', 'Where did the water come from?', 'Water Supply', 'one', { options: N.water });
      q('invest', 'Does it need an investigation?', 'Fire Investigation Needed', 'one', { options: N.invest, need: true });
    }
    if (structure || alarm) {
      part('Alarms and sprinklers');
      q('smoke', 'Smoke alarm?', 'Smoke Alarm Presence', 'one', { options: N.presence, need: structure });
      if (a.smoke === 'Present') {
        q('smoketype', 'What kind?', 'Smoke Alarm Type', 'many', { options: N.smoketype });
        q('smokeworks', 'Does at least one work?', 'Smoke Alarm Working', 'one', { options: yes });
        if (structure) q('smokeop', 'What did it do?', 'Smoke Alarm Operation', 'one', { options: N.alarmop, need: true });
      }
      q('firealarm', 'Fire alarm system?', 'Fire Alarm Presence', 'one', { options: N.presence, need: structure });
      if (a.firealarm === 'Present') {
        q('firealarmtype', 'What kind?', 'Fire Alarm Type', 'one', { options: N.firealarm });
        if (structure) q('firealarmop', 'What did it do?', 'Fire Alarm Operation', 'one', { options: N.alarmop });
      }
      if (structure) {
        q('otheralarm', 'Any other alarm, such as CO or gas?', 'Other Alarm Presence', 'one', { options: N.presence, need: true });
        q('sprinkler', 'Sprinklers or other suppression system?', 'Fire Suppression Presence', 'one', { options: N.presence, need: true });
        if (a.sprinkler === 'Present') { q('sprinklertype', 'What kind?', 'Fire Suppression Type', 'one', { options: N.sprinkler }); q('sprinklerop', 'Did it work?', 'Fire Suppression Operation', 'one', { options: N.sprinklerop }); }
      }
      if (is('Fire', 'Structure Fire', 'Confined Cooking')) q('cooking', 'Built-in cooking fire system?', 'Cooking Fire Suppression Presence', 'one', { options: N.presence, need: true });
    }
    if (haz) {
      part('The hazard');
      q('evacuated', 'How many people or businesses were evacuated?', 'Evacuated', 'number', { need: true, hint: '0 if none' });
      q('disposition', 'Who was it left with?', 'Disposition', 'one', { options: N.disposition, need: true });
      if (is(HZ, HAZMAT)) {
        q('released', 'Did anything leak or spill?', 'Release Occurred', 'one', { options: yes, need: true });
        if (a.released === 'Yes') {
          q('chemical', 'What was it?', 'Chemical Name', 'one', { need: true, type: true, options: gas ? ['Natural gas', 'Propane', 'Carbon monoxide'] : ['Gasoline', 'Diesel', 'Motor oil', 'Home heating oil', 'Antifreeze'] });
          q('amount', 'About how much?', 'Amount Released', 'text', { hint: 'Example: 5 gallons' });
          q('into', 'Where did it go?', 'Released Into', 'many', { options: N.into });
          q('relcause', 'Why did it leak?', 'Release Cause', 'one', { options: N.relcause });
        }
      }
    }
    part('Type of place');
    if (!none) {
      q('use', 'What kind of place is it?', 'Use Type', 'one', { need: true, all: N.use.map(name),
        options: crash || is('Fire', 'Transportation Fire') ? USE('Street', 'Highway', 'Limited Access', 'Parking Lot') : outside ? USE('Forest', 'Ground / Vacant', 'Orchard', 'Detached Single', 'Street') : USE('Detached Single', 'Attached Single', 'Multi-Family Low', 'Office', 'Retail', 'Restaurant', 'K - 12', 'Nursing') });
      if (!crash && !outside) {
        q('inuse', 'Is the building in use?', 'In Use', 'one', { options: yes });
        if (a.inuse === 'Yes') q('intended', 'Used the way it was meant to be?', 'Intended', 'one', { options: yes });
        if (a.inuse === 'No') q('vacancy', 'Why is it empty?', 'Vacancy Cause', 'one', { options: N.vacancy });
      }
    }

    part('People and other agencies');
    q('people', 'Was anyone there when you arrived?', 'People Present', 'one', { options: yes, need: true });
    if (!none) {
      q('hurt', 'Anyone hurt or rescued?', 'Casualty / Rescue', 'many', { options: ['No one', 'Civilian', 'Firefighter'] });
      if (fire || haz || is(PS, 'Disaster / Weather')) q('displaced', 'How many people cannot stay there tonight?', 'Displacement Count', 'number', { hint: '0 if none' });
      q('nonfd', 'Who else was there?', 'Non-FD Aids', 'many', { options: ['EMS', ...N.nonfd] });
    }
    if (a.aid && a.aid !== 'None') q('aidtype', 'How did mutual aid help?', 'Aid Type', 'one', { options: N.aid, need: true });
    part('What happened');
    q('impede', 'Did anything get in your way?', 'Impediment Narrative', 'text', { long: true, hint: 'Example: gate locked, owner refused to leave. Skip it if nothing did.' });
    q('outcome', 'What happened, start to finish?', 'Outcome Narrative', 'text', { long: true, need: true, hint: 'Tap the microphone on the keyboard to talk. Leave out names, since reports can become public.' });
    return out;
  }
  const answered = (r, q) => { const v = (r.answers || {})[q.id]; return Array.isArray(v) ? v.length > 0 : v != null && v !== ''; };
  return { TYPES, TOP, ALL, build, answered, name, last };
})();
