# ATLAS 46

Situational awareness for every call. Offline officer tablet for Annandale Hose Company No. 1.

App: https://atlas46.ahco1.com  Install page: https://atlas46.ahco1.com/install

**This code is public.** Never put passwords, keys, SOGs, pre-plans, rosters or call information here.

| Folder | What it holds |
| --- | --- |
| `app/` | Everything the tablet downloads. GitHub Pages publishes this folder. |
| `tools/build.mjs` | Run after any change. Lists and fingerprints each file the tablet stores. |
| `tools/icons.py` | Redraws the icons. |
| `tests/smoke.py` | Proves the app opens with the server off. Must pass before publishing. |
| `tests/fleet.py` | Proves one publish updates several tablets, including one that was offline. Must also pass. |

To release: change `VERSION`, run `node tools/build.mjs`, run `python3 tests/smoke.py`, commit, push to `main`.
Tablets check for a new version when opened, when Wi-Fi returns, and every 5 minutes while open. They switch when the app is put away or closed.

Fonts: Barlow and Barlow Condensed, SIL Open Font License (`app/fonts/LICENSE.txt`).

## Locked look (approved by Lt. Beim, 25 December 2026)

Do not change without his OK. ATLAS and slogan: white `#f4f7f8`. 46, icon ring and main button: red `#f23b3b`.
Background: `#0b0f12` with contour lines. Icon: white 46 inside the red ring.
