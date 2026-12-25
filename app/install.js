'use strict';
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
let ask; const go = document.getElementById('go');
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; go.hidden = false; });
go.addEventListener('click', async () => { if (!ask) return; ask.prompt(); await ask.userChoice; ask = null; go.hidden = true; });
document.querySelector('.qr').addEventListener('load', () => { document.getElementById('share').hidden = false; });
