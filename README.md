# ATLAS 46

Situational awareness for every call. Offline officer tablet for Annandale Hose Company No. 1.

App: https://atlas46.ahco1.com  Install page: https://atlas46.ahco1.com/install

**This code is public.** Never put passwords, keys, SOGs, pre-plans, rosters or call information here.

| Folder | What it holds |
| --- | --- |
| `app/` | Everything the tablet downloads. GitHub Pages publishes this folder. |
| `app/sync.js` | ATLAS Sync. Every app saves through `ATLAS.save()`. It uploads by itself and clears the tablet only after Drive confirms. |
| `receiver/` | The Google Apps Script that files uploads into the company Drive. Pasted into script.google.com, not published by GitHub. |
| `tools/build.mjs` | Run after any change. Lists and fingerprints each file the tablet stores. |
| `tools/icons.py` | Redraws the icons. |
| `tests/smoke.py` | Proves the app opens with the server off. Must pass before publishing. |
| `tests/fleet.py` | Proves one publish updates several tablets, including one that was offline. Must also pass. |
| `tests/sync.py` | Proves entries saved offline survive a crash and reach Drive once, byte for byte. Must also pass. |

To release: change `VERSION`, run `node tools/build.mjs`, run all three tests, commit, push to `main`.
Tablets check for a new version when opened, when Wi-Fi returns, and every 5 minutes while open. They switch when the app is put away or closed.

Fonts: Barlow and Barlow Condensed, SIL Open Font License (`app/fonts/LICENSE.txt`).

## Locked look (approved by Lt. Beim, 25 December 2026)

Do not change without his OK. ATLAS and slogan: white `#f4f7f8`. 46, icon ring and main button: red `#f23b3b`.
Background: `#0b0f12` with contour lines. Icon: white 46 inside the red ring.
