# ATLAS 46

Situational awareness for every call. Offline officer tablet for Annandale Hose Company No. 1.

App: https://atlas46.ahco1.com  Install page: https://atlas46.ahco1.com/install

**This code is public.** Never put passwords, keys, SOGs, pre-plans, rosters or call information here.

| Folder | What it holds |
| --- | --- |
| `app/` | Everything the tablet downloads. GitHub Pages publishes this folder. |
| `app/sync.js` | ATLAS Sync. Every app saves through `ATLAS.save()`. It uploads by itself and clears the tablet only after Drive confirms. |
| `app/chatnotice.js` | Operations Chat: the rules people agree to before Google Chat opens. First press each day on a tablet, every time on a station computer. Test: `tests/chatbutton.py` |
| `app/signal.js` | No internet: shows the symbol on every tablet screen and grays out what needs internet. Links to other websites are caught by themselves. Anything else gets the class `needsnet`. Test: `tests/offline.py` |
| `app/gate.js` | The lock screen. Each device needs a one-time code, and can be turned off from Master Control. The company list in the receiver decides. |
| `control/` | Master Control, the page that makes codes and turns devices on and off. It does nothing without a key file, which must NEVER be put here. |
| `app/reports.js` | Field reports: notes, labeled photos, locations and the finished PDF. Uses jsPDF (`app/jspdf.js`, MIT license). |
| `app/questions.js` | Which questions show for which type of call. `app/neris.js` holds the official NERIS answer lists, made by `tools/neris.py`. |
| `app/plans*` | Recon. One bar at the bottom (My Location, Show, Closest, Map View, Tools), one panel at a time, and an address card with three sizes. Hydrants are blue drops, the dot inside is the flow color. the offline map, address and coordinate search, My Location, aerial photos, fire houses, trails and tools (Add a Pin, Measure, Danger Zone). The building data is NOT here: it comes from the locked company Drive. |
| `app/topo.js`, `app/plans-lines.js` | Map, Satellite, Hybrid and Topographic views; gas lines, tracks and crossings. FEMA flood zones show in every view, the floodway striped, with their warning on the map. Gas lines are approximate and always say so: 150 ft where the photos prove it, 500 ft where they do not. |
| `app/conditions*`, `app/live.js` | Conditions: weather warnings, wind and river levels from the National Weather Service, and where to find the state traffic cameras. Its button only shows with internet. Sends no location. |
| `tools/photos_wide.py` | Adds softer 2020 state photos of the whole map, so Satellite does not end at the edge of town. |
| `tools/heights.py` | Turns free USGS ground heights into one file for the Topographic view. |
| `tools/power.py` | Power lines of 34,500 volts and up, added to lines.json after `tools/lines.py`. Smaller street wires are on no free map and stay off. |
| `tools/lines.py` | Major gas lines, working railroad tracks and road crossings, each checked against a second source. |
| `tools/photos.py` | Turns New Jersey's free 2025 aerial photos into the photo files a tablet stores. Those files go to the locked company Drive, not here. |
| `app/gps.js`, `app/plans-gps.js` | The one place that finds the tablet, and GPS Check. Waits 5 minutes, never shows a rough position as a good one. New screens that need a position use `GPS.start`. |
| `app/plans-road.js`, `tools/miles.py` | Highway mile markers (NJDOT) with the way on and off Interstate 78, and Report a Bad Hydrant. |
| `tools/preplans.py --near` | Adds what neighboring fire companies put on the shared IamResponding map: hydrants, Knox boxes, box lines. Each carries its station number (`co`) so the screens say whose it is. |
| `tools/names.mjs` | Puts public business names on the addresses they match. Called by `preplans.py`. |
| `tools/opendata.py` | Pulls what public agencies publish (chemical sites, dams, child care, land, access roads, solar seen on aerial photos and more) into `open.json`. One layer for each source. An update replaces the whole layer. Never commit its input or output. |
| `tools/preplans.py` | Builds that data into a folder for the company Drive. Never commit its input or output. |
| `app/route.js` | Closest landing zone and fill site by road: one-way streets, overpasses, posted bridges. `app/plans-near.js` is its screen. Test: `tests/route.mjs` |
| `app/hose.js` | Works out 5-inch routes, handline lengths, streets with one way in, and where each rig goes: a street with one way in, a one-way street or a narrow one is kept clear. `app/plans-hose.js` is its screen. |
| `app/boxes*`, `app/plans-box.js` | Box Info, and the line at the top of a Recon address that says which fire box it is and whether a hydrant is in reach. `app/boxes.js` is shared by both. The Box Info has a search box, who is sent on each alarm, and the date of every source. What the boxes are comes from the company Drive. `app/viewer.js` opens the cards. |
| `app/plans-hazmat.js` | Placard lookup that feeds the Danger Zone. |
| `app/sizeup.html`, `app/sizeup.js` | SizeUp: one address, one screen, seven buttons. It loads Recon's own files and only adds the bar of buttons, so both give the same answers. A part added to plans.html must be added to sizeup.html too: tests/plans.py checks. |
| `app/preplans.html`, `app/preplans.js` | Preplans: a reference to the buildings we have a plan, a drawing or map notes for. Building facts come from the company Drive, never from here. |
| `app/walk.html`, `app/walkdb.js`, `app/plans-walk.js` | Walkthrough: fills in the company's Form 23. The blank form comes from the company Drive, never from here. |
| `tools/ground.py`, `tools/erg.py` | Make the ground heights (USGS) and the 2024 Emergency Response Guidebook tables. Their output goes to the company Drive. |
| `tools/width.py` | First pass at finding tight streets from aerial photos. A person checks each one before it is used. |
| `tests/hose.mjs` | Proves the hose math. Must also pass. |
| `app/atlas-map.js` | THE ONE MAP. Every app opens its map here: data, layers, symbols, views, pins, new data. `app/plans-map.js` only draws. |
| `tools/onemap.mjs` | The lock. `tools/build.mjs` runs it first and stops if any app has its own map, layer list or symbols. |
| `tests/onemap.py` | Proves every app shows the same map, dot by dot, and that the lock works. Must pass before publishing. |
| `tools/preplans.py` extras | `--drives` driveway mouth and length for buildings set far back. `--roofs` roof height and floors to count, from the 2017 federal laser survey, where the tax record does not say or is clearly low |
| `tests/find.mjs` | Proves that a typed address never opens a different one. Must also pass. |
| `tests/plans.py` | Proves Recon with a made-up town (`tests/faketown.py`), with everything switched off. Must also pass. |
| `tests/notes_stress.py` | Field Notes stress test: leaves mid-save, kills the app, fills the tablet, taps at random. Nothing may be lost. Must also pass (also with `ENGINE=webkit`). |
| `receiver/` | The Google Apps Script that files uploads into the company Drive. Pasted into script.google.com, not published by GitHub. |
| `tools/build.mjs` | Run after any change. Lists and fingerprints each file the tablet stores. |
| `tools/icons.py` | Redraws the icons. |
| `tests/smoke.py` | Proves the app opens with the server off. Must pass before publishing. |
| `tests/fleet.py` | Proves one publish updates several tablets, including one that was offline. Must also pass. |
| `tests/reports.py` | Proves a report written offline survives a crash and arrives as one folder with a readable PDF. Must also pass. |
| `tests/access.py`, `tests/control.py` | Prove the lock screen and Master Control. Must also pass. |
| `tests/sync.py` | Proves entries saved offline survive a crash and reach Drive once, byte for byte. Must also pass. |

To release: change `VERSION`, run `node tools/build.mjs`, run all the tests, commit, push to `main`.
Tablets check for a new version when opened, when Wi-Fi returns, and every 5 minutes while open. They switch when the app is put away or closed.

Recon map: New Jersey Office of Information Technology, Office of GIS (NJOGIS); NJDEP; US Census Bureau; FEMA; US DOT; FAA; hydrants outside the district, substations and highway exits (c) OpenStreetMap contributors, ODbL; US EPA; US DOE; business names from the Overture Maps Foundation, CDLA Permissive 2.0.

Fonts: Barlow and Barlow Condensed, SIL Open Font License (`app/fonts/LICENSE.txt`).

## Locked look (approved 25 December 2026)

Do not change without his OK. ATLAS and slogan: white `#f4f7f8`. 46, icon ring and main button: red `#f23b3b`.
Background: `#0b0f12` with contour lines. Icon: white 46 inside the red ring.

## Home Base (station computers)

Forms: Station 2 prints like Form 15 and the Station 1 call report like Form 14 (PAGES in receiver/Code.gs, screen in app/callreport.js). If a controlled form is revised, change it there too. Members are emailed the attendance only, never the call report.

Folder of record: a numbered copy of every paper and every submitted Field Notes, apart from the officers' folders. Nothing there is moved or deleted by the program. All emails go through send() in the receiver.

Field Notes has one Submit button (Finish tab). It files the notes, the attendance and the run report in the call folder and the folder of record, prints the attendance and the run report at Station 1, and sends the officer in charge the link. Station 2 is one extra tap. What did not change is not printed again.

**One email for each person on a call.** A sheet starts a clock. 30 minutes after the last sheet, two hours after the first at most, everybody gets one email with every sheet (crewDue and crewMail in Code.gs, minutes in the Script Property `MAIL_WAIT`). Nobody is emailed again unless who was on it changed. The clock is looked at when a station screen asks for news. Test: `python3 tests/onemail.py`.

**The attendance record** (receiver/Tally.gs) is one spreadsheet in the folder of record: a Totals tab for each year, one line for each person on each call, one line for each call. It is worked out from the calls list. Run `makeTally` to put it right at once. Test: `python3 tests/tally.py` (needs LibreOffice and openpyxl).

Also: Field Notes themselves never print. A Station 2 computer prints its own sheet at both stations. Both directions can be pulled with a button: a station screen brings in what the tablets submitted (field in recentCalls), and a tablet shows who the stations listed for its own call (whoWasThere). Call folders live in AHCO1 Division of Fire, Officers, Run Reports (Script Property RUN_REPORTS). The Field Notes there are a copy made on Submit (mirror in Code.gs), because folders cannot be moved between shared drives with this account's role; it goes to the Trash with the working notes after 60 days. The quick way (reports.html#quick, r.quick) is only those two papers and can be submitted by itself; 'Keep going' turns it into full Field Notes. The tablet never talks to a printer: it goes tablet, Google, station computer, printer, so any internet will do. A tablet says printed only after the station computer confirms it (printCheck). A printer with an email address gets the PDF by email.

**Run numbers** are the year, a dash and four numbers, 27-0003. Every box asks for the last three digits (app/runno.js). Call folders are named by run number and date.

Admin panel (app/office.js): one panel for the tablet and station Admin page (admin.html) and for Master Control. tools/build.mjs copies it into the Master Control page. Ranks live in column D of the member sheet. The Admin page opens with an Admin password, made only in Master Control. Never put a PIN in this code: it is public.

Officer in charge (claim.html): on tablets and both station computers. An officer claims a call nobody is in charge of, or passes one on, with a PIN. `remind` in the receiver emails the Captain once a day while a call has no officer, and from the second day whoever has Backup in column D.

`app/homebase.html` is the screen for the computers in Stations 1 and 2. A device whose one-time code is named STATION-1 or STATION-2 opens it by itself and can open nothing else.

Desktop layout: the first screen fits with nothing to scroll from 1093 x 614 up, full screen or on half of a 1920 screen. The type size follows the window (`html` in homebase.css). Shortcut on each station computer:
`"C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk-printing --disable-popup-blocking --disable-background-timer-throttling --disable-backgrounding-occluded-windows --disable-renderer-backgrounding --user-data-dir="C:\ATLAS" --app=https://atlas46.ahco1.com/#station-helper`
The folder `station` does this for you: SET UP THIS COMPUTER.cmd makes the shortcut, opens Home Base at sign-in, brings it back about a minute after it is closed, turns off sleep and stops Windows from changing the default printer. REMOVE.cmd takes the helper out. Only one Home Base window on a computer prints (`printer` in homebase.js).
Do not add --window-size or --window-position: Chrome then puts I Am Responding on top of Home Base. I Am Responding opens in its own window (`openIar`), because its website refuses to be shown inside another one (frame-ancestors). Nothing is read from it or sent to it.

The receiver joins Field Notes and station attendance by call number (CALLS in `receiver/Code.gs`), one folder per call, inside the folder of the officer in charge.
Officers cannot open those folders until `turnOnSharing` is run in the receiver. Column D of the member sheet says who is an officer: Yes, or Acting. They set their own PIN on `app/pin.html`; only a scrambled copy is kept. Test: `python3 tests/homebase.py`.

**The company's own forms.** Sheets are filled in on the PDF forms kept in the Division drive, read again each time, so a new version of a form is used at once. The files are named in the Script Properties `FORM_15`, `FORM_14` and `FORM_S1`, never in this code. A form's boxes are found by name: the list is at the top of `receiver/Forms.gs`. If a form cannot be used, the older sheet prints and an administrator is emailed once. After a change to a form, run `checkForms` in the receiver. `receiver/PdfLib.gs` is pdf-lib 1.17.1 (MIT), unchanged inside its wrapper. Test: `python3 tests/forms.py`, with made-up forms.

Printer check (`app/printcheck.js`): More, Printer check on a station computer. It prints a test page with no password, asks if it came out, and gives the steps. It also remembers each page handed to the printer (`PRINTS.had`), so a page never prints twice when Google cannot hear "it printed". A browser cannot see paper, so nothing may claim a page came out: say "sent to the printer".

Station 1 paper: the receiver's Script Properties PRINTER_1 and PRINTER_2 (set on `app/admin.html`) is a printer's own email address, or the word `station` to have the Station 1 computer print, or empty for no automatic printing. The page layouts are the PAGES part of `receiver/Code.gs`; the build copies them to `app/pages.js`.
