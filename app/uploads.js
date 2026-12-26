'use strict';
const $ = id => document.getElementById(id);
const clock = t => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const memory = { get: k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* draft only */ } } };

async function show() {
  let s;
  try { s = await ATLAS.status(); } catch { $('wait').dataset.state = 'bad'; $('wait').querySelector('.value').textContent = 'Storage problem. Close and reopen.'; return; }
  $('wait').dataset.state = s.waiting ? 'wait' : 'good';
  $('wait').querySelector('.value').textContent = s.waiting;
  $('detail').textContent =
    !s.on ? 'Uploads are not turned on yet. Entries stay saved on this tablet.' :
    s.problem && s.problem.why === 'key' ? 'Uploads are turned off for this tablet. Entries stay saved here. Link it again below.' :
    !s.tablet ? 'Not linked yet. Entries stay saved on this tablet.' :
    s.sending && s.waiting ? 'Uploading now' :
    s.waiting && s.problem && s.problem.why === 'server' ? s.problem.message + ' It will keep trying.' :
    s.waiting ? 'Saved here. Uploads by itself on Wi-Fi.' :
    s.last ? `Last upload ${clock(s.last.time)}. Folder: ${s.tablet}` : `Linked. Folder: ${s.tablet}`;
  $('setup').hidden = !s.on || !!(s.tablet && !(s.problem && s.problem.why === 'key'));
  $('listbox').hidden = !s.waiting;
  $('list').replaceChildren(...s.list.map(e => {
    const li = document.createElement('li'), n = e.files.length - 1;
    li.textContent = `${clock(e.created)}  ${e.title || 'No note'}${n ? `  (${n} photo${n > 1 ? 's' : ''})` : ''}`;
    return li;
  }));
}

/* What is typed is kept as it is typed, so leaving the page or a restart does not lose it. */
for (const id of ['by', 'text']) { $(id).value = memory.get('atlas46-draft-' + id); $(id).addEventListener('input', () => memory.set('atlas46-draft-' + id, $(id).value)); }
$('photo').addEventListener('change', () => { const n = $('photo').files.length; $('picked').textContent = n ? `${n} photo${n > 1 ? 's' : ''} added` : 'Add a photo'; });

$('entry').addEventListener('submit', async e => {
  e.preventDefault();
  const b = $('entry').querySelector('button'), text = $('text').value.trim(), files = [...$('photo').files];
  if (!text && !files.length) { $('savemsg').textContent = 'Type a note or add a photo first.'; return; }
  b.disabled = true;
  try {
    await ATLAS.save({ app: 'Test', by: $('by').value.trim(), text, files });
    $('text').value = ''; $('photo').value = ''; memory.set('atlas46-draft-text', ''); $('picked').textContent = 'Add a photo';
    $('savemsg').textContent = 'Saved on this tablet at ' + new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  } catch (err) { $('savemsg').textContent = 'NOT saved. ' + err.message; }
  b.disabled = false;
});
$('setup').addEventListener('submit', async e => {
  e.preventDefault();
  const b = $('setup').querySelector('button'); b.disabled = true; $('setupmsg').textContent = 'Linking';
  try { await ATLAS.setup($('code').value, $('tablet').value.trim()); $('code').value = ''; $('setupmsg').textContent = ''; }
  catch (err) { $('setupmsg').textContent = err.message; }
  b.disabled = false;
});
ATLAS.start(show);
