/* THE ATTENDANCE RECORD. Jason, 1 January 2027: one master spreadsheet in the folder of record that shows how many calls each member was on, filled in from Station 1, Station 2, the apparatus tablets and the officer tablets.
   Totals (one tab a year): every active member and the number of calls. These are ordinary formulas over the Attendance tab.
   Attendance: one line for each person on each call. Somebody on three sheets for one call is one line, so nobody is counted twice.
   Calls: one line for each call, who filed for it, and what needs a person to look.
   It is worked out from the calls list, never typed. Only what was submitted counts. When a call changes, its lines are changed. A line somebody deletes by mistake comes back when that call changes.
   Runs when a station screen or a tablet asks for news and something changed since the last time. */
const TALLY = 'ATLAS 46 attendance record', T_PEOPLE = ['Run number', 'Date', 'Year', 'Address', 'Line number', 'Name', 'Unit or station', 'Where', 'Filed from', 'Officer in charge', 'Needs attention', 'Call ID'], T_CALLS = ['Run number', 'Date', 'Year', 'Address', 'Officer in charge', 'People', 'Station 1', 'Station 2', 'Tablets', 'Needs attention', 'Call ID', 'Mark'], T_SUMS = ['Line number', 'Name', 'Calls', 'Share of calls', 'On apparatus', 'At a station', 'No run number yet', 'Note'];
function tallySheet() {
  const p = store(), at = p.getProperty('ARCHIVE'), known = p.getProperty('TALLY_SHEET'); if (!at) return null;
  if (known) try { if (!DriveApp.getFileById(known).isTrashed()) return known; } catch (err) { /* looked for again below */ }
  const found = DriveApp.getFolderById(at).getFilesByName(TALLY); let id = null; while (found.hasNext() && !id) { const f = found.next(); if (!f.isTrashed()) id = f.getId(); }
  if (!id) id = Drive.Files.create({ name: TALLY, mimeType: 'application/vnd.google-apps.spreadsheet', parents: [at] }, null, { supportsAllDrives: true }).id;
  p.setProperty('TALLY_SHEET', id); return id;
}
/* Makes the tabs that are missing. Gives back { name: tab }. */
function tallyTabs(id, years) {
  const have = {}, read = () => calm('', 'get', id).sheets.forEach(s => { have[s.properties.title] = s.properties; }); read();
  const want = years.map(y => 'Totals ' + y).concat(['Attendance', 'Calls']).filter(t => !have[t]); if (!want.length) return have;
  const blank = have.Sheet1, first = Object.keys(have).length === 1 && blank;
  calm('', 'batchUpdate', { requests: want.map(t => ({ addSheet: { properties: { title: t, index: /^Totals/.test(t) ? 0 : undefined, gridProperties: { frozenRowCount: /^Totals/.test(t) ? 4 : 1, rowCount: 1000, columnCount: 12 } } } })).concat(first ? [{ deleteSheet: { sheetId: blank.sheetId } }] : []) }, id);
  delete have.Sheet1; read();
  const face = (o, bold) => Object.assign({ fontFamily: 'Arial', fontSize: 10, bold: !!bold }, o), R = [], data = [];
  want.forEach(t => {
    const sums = /^Totals/.test(t), heads = sums ? T_SUMS : t === 'Calls' ? T_CALLS : T_PEOPLE, top = sums ? 3 : 0, s = have[t].sheetId, wide = sums ? [90, 210, 70, 100, 100, 100, 130, 260] : t === 'Calls' ? [90, 90, 50, 240, 190, 60, 190, 190, 230, 420, 90, 90] : [90, 90, 50, 240, 90, 180, 160, 90, 190, 190, 260, 90], body = (from, to, format) => R.push({ repeatCell: { range: { sheetId: s, startRowIndex: top + 1, startColumnIndex: from, endColumnIndex: to }, cell: { userEnteredFormat: { numberFormat: format } }, fields: 'userEnteredFormat.numberFormat' } });
    R.push({ repeatCell: { range: { sheetId: s }, cell: { userEnteredFormat: { textFormat: face({}), verticalAlignment: 'MIDDLE', wrapStrategy: 'WRAP' } }, fields: 'userEnteredFormat(textFormat,verticalAlignment,wrapStrategy)' } });
    R.push({ repeatCell: { range: { sheetId: s, startRowIndex: top, endRowIndex: top + 1, startColumnIndex: 0, endColumnIndex: heads.length }, cell: { userEnteredFormat: { backgroundColor: { red: .7, green: .07, blue: .1 }, textFormat: face({ foregroundColor: { red: 1, green: 1, blue: 1 } }, true) } }, fields: 'userEnteredFormat(backgroundColor,textFormat)' } });
    if (sums) { body(0, 1, { type: 'TEXT' }); body(3, 4, { type: 'PERCENT', pattern: '0%' }); R.push({ repeatCell: { range: { sheetId: s, startRowIndex: 0, endRowIndex: 1 }, cell: { userEnteredFormat: { textFormat: face({ fontSize: 14 }, true), wrapStrategy: 'OVERFLOW_CELL' } }, fields: 'userEnteredFormat(textFormat,wrapStrategy)' } }, { repeatCell: { range: { sheetId: s, startRowIndex: 1, endRowIndex: 3 }, cell: { userEnteredFormat: { wrapStrategy: 'OVERFLOW_CELL' } }, fields: 'userEnteredFormat.wrapStrategy' } }); }
    else { body(0, 1, { type: 'TEXT' }); body(1, 2, { type: 'DATE', pattern: 'mm/dd/yyyy' }); body(4, 5, { type: 'TEXT' }); }
    wide.forEach((w, n) => { const hide = !sums && n >= heads.indexOf('Call ID'); R.push({ updateDimensionProperties: { range: { sheetId: s, dimension: 'COLUMNS', startIndex: n, endIndex: n + 1 }, properties: hide ? { pixelSize: w, hiddenByUser: true } : { pixelSize: w }, fields: hide ? 'pixelSize,hiddenByUser' : 'pixelSize' } }); });
    data.push({ range: "'" + t + "'!A" + (top + 1), values: [heads] });
    if (sums) data.push({ range: "'" + t + "'!A1", values: [['Calls for each member, ' + t.slice(7)], ['Filled in by ATLAS 46 from what was submitted. A person is counted once for each call, however many sheets they are on. This is not the RMS record.']] });
  });
  calm('', 'batchUpdate', { requests: R }, id); calm('Values', 'batchUpdate', { valueInputOption: 'RAW', data: data }, id);
  return have;
}
/* What the spreadsheet says about one call. */
function tallyOf(c, list) {
  const only = filed(c), all = everybody(only), year = Number(String(c.date).slice(0, 4)), say = [], from = {}, key = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  Object.keys(only.stations).sort().forEach(s => only.stations[s].people.forEach(p => { const k = nameKey(p.who); (from[k] = from[k] || []).push('Station ' + s); })); Object.keys(only.reports).forEach(r => only.reports[r].people.forEach(p => { const k = nameKey(p.who); (from[k] = from[k] || []).push(only.reports[r].tablet); }));
  if (!c.number) say.push('No run number yet'); if (!c.oic) say.push('No officer in charge'); else if (all.length && !all.some(p => nameKey(p.who) === nameKey(c.oic))) say.push('The officer in charge, ' + c.oic + ', is not on any attendance sheet, so this call is not counted for them');
  /* Jason, 1 January 2027: only the officer in charge should submit attendance from a tablet. It is still taken, so nothing is lost, and it is pointed out here. */
  const tablets = Object.keys(only.reports).filter(r => only.reports[r].people.length), who = r => c.reports[r].paper.writer || c.reports[r].paper.by || '';
  tablets.forEach(r => { if (who(r) && c.oic && nameKey(who(r)) !== nameKey(c.oic)) say.push(only.reports[r].tablet + ' was submitted by ' + who(r) + ', who is not the officer in charge'); }); if (tablets.length > 1) say.push('More than one tablet submitted attendance');
  const twin = list.filter(x => x.id !== c.id && x.date === c.date && (!x.number || !c.number) && key(x.address) && key(x.address) === key(c.address) && everybody(filed(x)).length)[0]; if (twin) say.push('May be the same call as ' + (twin.number || 'another one with no run number') + ', so people could be counted twice');
  all.filter(p => p.clash).forEach(p => say.push(p.who + ' is listed on ' + p.units.join(' and ')));
  const st = s => only.stations[s] && only.stations[s].people.length ? only.stations[s].people.length + ', by ' + (c.stations[s].by || 'nobody named') : '';
  const people = all.map(p => { const w = split(p.who), rode = p.units.some(u => !/^Station/.test(u)); return [c.number, serial(c.date), year, c.address || (c.cad ? 'CAD ' + c.cad : ''), w[0], w[1], p.units.join(' and ') || 'No unit', rode ? 'Apparatus' : 'Station', (from[nameKey(p.who)] || []).filter((x, n, l) => l.indexOf(x) === n).join(', '), c.oic || '', p.clash ? 'Listed in two places' : '', c.id]; });
  const line = [c.number, serial(c.date), year, c.address || (c.cad ? 'CAD ' + c.cad : ''), c.oic || '', all.length, st('1'), st('2'), tablets.map(r => only.reports[r].tablet + ': ' + only.reports[r].people.length + ', by ' + (who(r) || 'nobody named')).join('. '), say.join('. '), c.id];
  return { people: people, line: all.length ? line : null, year: year, mark: hash(JSON.stringify([people, line])).slice(0, 16) };
}
function tally(force) {
  const p = store(), rev = p.getProperty('CALLS_REV') || ''; if (!p.getProperty('ARCHIVE') || (!force && (p.getProperty('TALLY_REV') || '') === rev)) return 0;
  /* Once a minute at most, because Google counts every read of a sheet, for all devices together. */
  const gap = Number(p.getProperty('TALLY_GAP') || 60) * 1000; if (!force && Date.now() - Number(p.getProperty('TALLY_AT') || 0) < gap) return 0; const lock = LockService.getScriptLock(); if (!lock.tryLock(1500)) return 0; /* a sheet is coming in. The next look is in a minute. */
  try {
    p.setProperty('TALLY_AT', String(Date.now())); const from = callSheet(false); if (!from) return 0; const now = p.getProperty('CALLS_REV') || '', list = readCalls(from).list, id = tallySheet(), facts = {}; list.forEach(c => { facts[c.id] = tallyOf(c, list); });
    const years = Object.keys(facts).filter(k => facts[k].line).map(k => facts[k].year).concat([Number(dayOf(Date.now()).slice(0, 4))]).filter((y, n, l) => y > 2000 && l.indexOf(y) === n), tabs = tallyTabs(id, years);
    const calls = (calm('Values', 'get', id, "'Calls'!A2:L20000", { valueRenderOption: 'UNFORMATTED_VALUE' }).values || []), rows = (calm('Values', 'get', id, "'Attendance'!A2:L200000", { valueRenderOption: 'UNFORMATTED_VALUE' }).values || []), mine = l => l.map(r => String(r[l === calls ? 10 : 11] || ''));
    const put = [], drop = [], grow = {}, ids = { Calls: mine(calls), Attendance: mine(rows) }; let changed = 0;
    const place = (tab, key, lines, wide) => { const l = ids[tab], at = l.map((x, n) => x === key ? n : -1).filter(n => n >= 0); lines.forEach((v, n) => { let k = at[n]; if (k === undefined) { k = l.length; l.push(key); } put.push({ range: "'" + tab + "'!A" + (k + 2) + ':' + A1(wide - 1) + (k + 2), values: [v] }); }); at.slice(lines.length).forEach(n => drop.push([tab, n + 1])); grow[tab] = l.length + 1; };
    Object.keys(facts).forEach(k => { const f = facts[k], old = ids.Calls.indexOf(k); if (old >= 0 ? f.line && String(calls[old] && calls[old][11]) === f.mark && ids.Attendance.filter(x => x === k).length === f.people.length : !f.line) return; changed++; place('Attendance', k, f.people, 12); place('Calls', k, f.line ? [f.line.concat([f.mark])] : [], 12); });
    const size = Object.keys(grow).filter(t => grow[t] > tabs[t].gridProperties.rowCount).map(t => ({ appendDimension: { sheetId: tabs[t].sheetId, dimension: 'ROWS', length: grow[t] - tabs[t].gridProperties.rowCount + 1000 } })); if (size.length) calm('', 'batchUpdate', { requests: size }, id);
    for (let n = 0; n < put.length; n += 2000) calm('Values', 'batchUpdate', { valueInputOption: 'RAW', data: put.slice(n, n + 2000) }, id);
    drop.sort((a, b) => b[1] - a[1]); if (drop.length) calm('', 'batchUpdate', { requests: drop.map(d => ({ deleteDimension: { range: { sheetId: tabs[d[0]].sheetId, dimension: 'ROWS', startIndex: d[1], endIndex: d[1] + 1 } } })) }, id);
    /* The names on each Totals tab: everybody active, and anybody else who was on a call that year. Written again only when that list changes. */
    years.forEach(y => {
      const seen = {}, names = []; memberRows().filter(r => r[1]).forEach(r => { const k = r[1].toLowerCase(); if (!seen[k]) { seen[k] = 1; names.push([r[0], r[1], '']); } });
      rows.filter(r => Number(r[2]) === y && !facts[r[11]]).map(r => [String(r[4] || ''), String(r[5] || '')]).concat(Object.keys(facts).filter(k => facts[k].year === y).reduce((l, k) => l.concat(facts[k].people.map(v => [v[4], v[5]])), [])).forEach(w => { const k = w[1].toLowerCase(); if (w[1] && !seen[k]) { seen[k] = 1; names.push([w[0], w[1], 'Not on the active member list']); } });
      names.sort((a, b) => (a[0] || 'zz').localeCompare(b[0] || 'zz', 'en', { numeric: true }) || a[1].localeCompare(b[1])); const sign = hash(JSON.stringify(names)).slice(0, 16), slot = 'TALLY_NAMES ' + y; if (p.getProperty(slot) === id + sign) return;
      const t = "'Totals " + y + "'!", on = (col, v) => 'COUNTIFS(Attendance!$C:$C,' + y + ',Attendance!$F:$F,$B#,Attendance!$' + col + ':$' + col + ',"' + v + '")', f = n => ['=COUNTIFS(Attendance!$C:$C,' + y + ',Attendance!$F:$F,$B#)', '=IF($C$3=0,0,C#/$C$3)', '=' + on('H', 'Apparatus'), '=' + on('H', 'Station'), '=' + on('A', '')].map(x => x.replace(/#/g, String(n)));
      const tab = tabs['Totals ' + y]; if (names.length + 5 > tab.gridProperties.rowCount) calm('', 'batchUpdate', { requests: [{ appendDimension: { sheetId: tab.sheetId, dimension: 'ROWS', length: names.length } }] }, id);
      const old = (calm('Values', 'get', id, t + 'A5:H5000').values || []).length, pad = Math.max(0, old - names.length), none = k => Array.from({ length: pad }, () => Array(k).fill(''));
      calm('Values', 'batchUpdate', { valueInputOption: 'RAW', data: [{ range: t + 'A5', values: names.map(v => [v[0], v[1]]).concat(none(2)) }, { range: t + 'H5', values: names.map(v => [v[2]]).concat(none(1)) }, { range: t + 'A3', values: [['Calls on record']] }] }, id);
      calm('Values', 'batchUpdate', { valueInputOption: 'USER_ENTERED', data: [{ range: t + 'C3', values: [['=COUNTIFS(Calls!$C:$C,' + y + ')']] }, { range: t + 'C5', values: names.map((v, n) => f(n + 5)).concat(none(5)) }] }, id);
      p.setProperty(slot, id + sign);
    });
    p.setProperty('TALLY_REV', now); p.deleteProperty('TALLY_BAD'); return changed;
  } catch (err) { p.setProperty('TALLY_BAD', String(err).slice(0, 200)); throw err; } finally { lock.releaseLock(); }
}
/* Run this by hand to make the spreadsheet, or to put it right, at once. */
function makeTally() { const n = tally(true); console.log((n || 0) + ' calls written. ' + (tallySheet() ? 'https://docs.google.com/spreadsheets/d/' + tallySheet() : 'No archive folder is set.')); }
