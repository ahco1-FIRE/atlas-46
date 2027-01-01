/* The rules of Operations Chat, in Jason's words (1 January 2027). Shown before Google Chat opens.
   A tablet shows it on the first press of each day, so it does not slow anybody down again on a call. A station computer shows it every time, because the next person is somebody else. */
'use strict';
const CHATNOTICE = (() => {
  const KEY = 'atlas46-chat-rules', today = () => new Date().toDateString();
  const css = `#chatrules{position:fixed;inset:0;margin:auto;width:min(94vw,44rem);max-height:94dvh;overflow:auto;box-sizing:border-box;padding:1.4rem 1.6rem;background:#0b0f12;color:#f4f7f8;border:2px solid #ffb84d;border-radius:0;font:600 1.2rem/1.35 Barlow,sans-serif}
#chatrules::backdrop{background:#000c}#chatrules h2{margin:0 0 .7rem;font:700 2.1rem/1 "Barlow Condensed",sans-serif;color:#ffb84d}#chatrules ul{margin:0;padding:0;list-style:none;display:grid;gap:.6rem}#chatrules li{border-left:5px solid #60717d;padding:.1rem 0 .1rem .9rem;color:#f4f7f8}#chatrules li.stop{border-color:#f23b3b}
#chatrules .acts{display:grid;grid-template-columns:1fr 2fr;gap:.8rem;margin-top:1.1rem}#chatrules .acts>*{display:grid;place-items:center;box-sizing:border-box;margin:0;min-height:4.2rem;padding:.5rem;border:2px solid #60717d;border-radius:0;background:#141b20;color:#f4f7f8;font:700 1.6rem/1.05 "Barlow Condensed",sans-serif;text-align:center;text-decoration:none;cursor:pointer}#chatrules .acts .yes{background:#5fe08a;border-color:#5fe08a;color:#0b0f12}
@media(max-height:620px){#chatrules{padding:.9rem 1.2rem;font-size:1.05rem}#chatrules h2{font-size:1.7rem}#chatrules ul{gap:.4rem}#chatrules .acts{margin-top:.8rem}}@media(max-width:480px){#chatrules{padding:1rem;font-size:1.08rem}}`;
  const RULES = [
    ['', 'For active firefighters only.'],
    ['stop', 'For sharing information, never for giving orders. All official direction comes from Incident Command by radio or direct landline.'],
    ['', 'For emergency communications only, to increase situational awareness and reduce radio chatter.'],
    ['stop', 'Non-sensitive information only. Never include PII (personal information), such as a name, date of birth, phone number or medical details.'],
    ['', 'Chats may be retained.'],
  ];
  const seen = () => { try { return localStorage.getItem(KEY) === today(); } catch { return false; } };
  /* href: the button is a real link, so the tablet still lets it open the Google Chat app. go: run this instead. */
  function show({ href, blank, go, daily }) {
    const old = document.getElementById('chatrules'); if (old) old.remove();
    if (!document.getElementById('chatrulescss')) { const s = document.createElement('style'); s.id = 'chatrulescss'; s.textContent = css; document.head.append(s); }
    const d = document.createElement('dialog'); d.id = 'chatrules'; const gone = () => { if (d.open) d.close(); d.remove(); }; d.setAttribute('aria-labelledby', 'chatrulesname');
    d.innerHTML = `<h2 id="chatrulesname">Operations Chat</h2><ul>${RULES.map(([c, t]) => `<li class="${c}">${t}</li>`).join('')}</ul><div class="acts"></div>`;
    const back = document.createElement('button'); back.type = 'button'; back.className = 'no'; back.textContent = 'Back'; back.onclick = () => gone();
    const yes = document.createElement(href ? 'a' : 'button'); yes.className = 'yes'; yes.textContent = 'I agree. Open chat'; if (href) { yes.href = href; if (blank) { yes.target = '_blank'; yes.rel = 'noopener'; } } else yes.type = 'button';
    yes.addEventListener('click', () => { if (daily) try { localStorage.setItem(KEY, today()); } catch { /* it asks again next time */ } setTimeout(gone, 0); if (go) go(); });
    d.addEventListener('close', () => d.remove()); d.querySelector('.acts').append(back, yes); document.body.append(d); d.showModal(); yes.focus();
  }
  return { show, seen };
})();
