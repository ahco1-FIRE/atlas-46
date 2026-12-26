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
for (const id of ['by', 'text']) { $(id).value = memory.get('atlas46-draft-' + id); $(id).addEventListener('input', () => { memory.set('atlas46-draft-' + id, $(id).value); $('savemsg').textContent = ''; }); }
/* Android's photo picker has no camera in it, so the camera gets its own button. Photos from both buttons add up. */
let photos = [];
function showPhotos() { const n = photos.length; $('picked').hidden = !n; $('picked').textContent = `${n} photo${n > 1 ? 's' : ''} added`; }
for (const id of ['camera', 'photo']) $(id).addEventListener('change', () => { photos.push(...$(id).files); $(id).value = ''; $('savemsg').textContent = ''; showPhotos(); });

$('entry').addEventListener('submit', async e => {
  e.preventDefault();
  const b = $('entry').querySelector('button'), text = $('text').value.trim(), files = photos;
  if (!text && !files.length) { $('savemsg').textContent = 'Type a note or add a photo first.'; return; }
  b.disabled = true;
  try {
    await ATLAS.save({ app: 'Test', by: $('by').value.trim(), text, files });
    $('text').value = ''; photos = []; showPhotos(); memory.set('atlas46-draft-text', '');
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
/* What every report from this tablet is signed with. */
async function showProfile() { const me = await ATLAS.profile(); $('pname').textContent = me.name || 'Not linked yet'; $('pid').textContent = me.id; $('pdevice').textContent = me.device || 'Not known'; $('pversion').textContent = me.version || 'Not known'; $('profile').hidden = false; }
ATLAS.start(() => { show(); showProfile().catch(() => {}); });
/* The test form is only for checking a tablet: uploads.html#test */
const testing = () => { $('entry').hidden = location.hash !== '#test'; };
testing(); addEventListener('hashchange', testing);
