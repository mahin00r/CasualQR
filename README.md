# CasualQR

**v1.9.0** · Mobile event check-in and food orders for a community of 40 to 100 people per event.

[Start here for a phone link](CasualQR-Cursor-Deploy.md) · [Local walkthrough](START-HERE.md) · [Import your Excel file](docs/Excel-import.md) · [Connect a private Google Sheet](reporting/README.md) · [Developer reference](docs/Cursor-workflow.md) · [Changes](CHANGELOG.md)

## Open the app on a phone first

Install [Node.js 24 LTS](https://nodejs.org/en/download) and [cloudflared](https://developers.cloudflare.com/tunnel/downloads/). In a private terminal at the project root, run:

```shell
npm run verify
npm run share
```

Keep the terminal open. It prints a local page with two QR codes, a public HTTPS attendee URL, a separate staff sign-in URL and four temporary staff passwords. Use only the attendee URL for testers. Use the five preloaded fictional registrations. Ctrl+C shuts down the tunnel and discards the in-memory database. This is public practice data. Never load a real list in a Quick Tunnel.

For a permanent event link, deploy to your own Worker with D1 using [section 5 of the mobile guide](CasualQR-Cursor-Deploy.md#5-get-a-permanent-link-before-github). Your laptop can then be offline. No GitHub push or tunnel is needed first. Full staff controls still require login. The Google report is only available with the permanent setup.

## Computer-only alternative

Install Node.js 24 LTS. Open the folder containing package.json in Cursor. Run the checks first. Run the demo in a private terminal because it prints four one-time practice logins.

```shell
npm run verify
npm run demo
```

Visit [127.0.0.1:8788](http://127.0.0.1:8788) on the same computer. Use staff ID 1001 and its temporary password. Save a practice event, import sample-registration.xlsx with header row 3, review the menu and open check-in. Use Show QR → Copy link and open the link in a private window. Details and expected totals are in steps 3 to 7 of the guide. Ctrl+C ends the demo and clears its in-memory database.

For persistent practice, run `npm run accounts -- local` once privately. Keep all four passwords safe. Run `npm start` to use [127.0.0.1:8787](http://127.0.0.1:8787). Use separate logins for production. No password is included with the project.

## How it works

| Component | Responsibility |
|---|---|
| Registration | Admin selects a Luma CSV or existing .xlsx. Browser previews approved names, optional registered phones and selected extra fields. |
| Attendee | A venue QR or shared link opens a mobile web form. Name and Bangladesh mobile are required, email is optional. Choose up to one option in each food question. An event has one to three questions with two to eight options each. A question can have its own name, such as Coffee 1, set in Food menu. |
| Open form | Turn on **Open form** in Event setup for an event without an approved list. Anyone with the link can respond and counts at once as a confirmed guest, each phone once. With the setting off, unknown people stay on hold for an admin. |
| Matching | Compare standardized name and phone. A unique name can match an entry with no registered phone. Ambiguous or unknown entries are red and their meals stay on hold. A repeated phone preserves the first submission. |
| Staff | 1001 and 1002 have equal admin rights in the app. 2001 starts with attendance, masked phones, QR, orders and names. 2002 starts with orders and names. Admins can edit co-admin access and approve guests. |
| Reports | Attendance and Orders refresh every 20 seconds while the tab is visible, and on demand. Tap food options for confirmed names. Admins can download private Excel. Export totals supplies a separate café CSV without names or phones. A private Google Sheet can refresh on a schedule. |
| Hosting | One Worker for the web app and API, one D1 database and a workers.dev address. Google and GitHub are independent of live check-in. Stay within the free plans and review quotas. |

Source code lives in src/. The browser reads workbooks locally. The same validation rules run again on the server. Production data is in D1. The local server uses built-in SQLite. The release has no npm package dependencies for local testing. The optional mobile rehearsal requires the cloudflared executable on PATH. The bundled QR code library and its license are included. Wrangler is installed and pinned when you choose to deploy. The public directory is generated and never needs to be committed. Do not host this as a static-only GitHub Pages site. Staff login and attendance require the backend.

## Commands

| Command | Purpose |
|---|---|
| npm run verify | Build, run automated tests and run an eight-step HTTP rehearsal against an isolated temporary database |
| npm run event -- EVENT.json --check | Validate an event file and print what would be created. Add --local for the saved rehearsal or --remote with --origin for your deployed Worker. See the section below. |
| npm run smoke | Run the temporary end-to-end server rehearsal on its own |
| npm run share | Start a public temporary HTTPS practice event, a separate local QR card and four temporary logins |
| npm run check:live -- https://casualqr.YOUR-SUBDOMAIN.workers.dev | Verify your own permanent Worker root, assets, version and signed-out API response |
| npm run demo | Temporary event, fresh practice passwords, port 8788 |
| npm run accounts -- local | Create four local staff credentials once in a private terminal |
| npm start | Build and run the saved local rehearsal on port 8787 |
| npm run gitcheck | Read the Git index after staging. Check required files, original fixture hashes and common sensitive paths or credentials. |
| npm run configure -- YOUR-D1-UUID | Create a local, ignored Wrangler configuration without overwriting an existing file |
| npm run check | Check local deployment settings, web assets and pinned Wrangler for a routine update |
| npm run check:first | Also validate a locally generated production verifier file. This is for initial deployment or credential rotation. |

## Create an event from a file

Use this when you want the next event, its link, QR and poster in one step. Write a small UTF-8 JSON file inside the ignored exports folder. Use fictional names for practice.

```json
{
  "name": "Sample winter meetup",
  "date": "2027-01-08",
  "venue": "Practice hall, Dhaka",
  "menu": [["Chicken biryani", "Beef tehari", "Vegetable khichuri"], ["Cola", "Water"]]
}
```

The menu has one to three questions with two to eight options each. To name the questions add `"labels": ["Main dish", "Drink"]`, one name per question. To show Skip first for some questions add `"skipFirst": [false, true]`, one value per question. To make a question must-choose with no Skip add `"required": [true, false]`. To print your own short link on the poster add `"shortUrl": "tinyurl.com/name"`. The event is an open form unless you add `"walkin": false`. An open form is created with check-in open. A list-based event is created closed so you can import the approved list first.

```shell
node tools/event.mjs exports/my-event.json --check
node tools/event.mjs exports/my-event.json --remote --origin https://casualqr.YOUR-SUBDOMAIN.workers.dev
```

The first command only validates. The second changes your deployed D1 database through the pinned Wrangler, so run it yourself or confirm it first. It archives the current event, keeps staff permissions and stops if check-in is still open. Close check-in and export what you need before running it. The old link stops working. The tool prints a short link, the full attendee link and the staff sign-in, and writes `qr.png`, `qr.svg`, `poster.html` and `attendee-link.txt` to a new folder under exports. The short link is your site address plus `/j/` and eight characters, for example `casualqr.YOUR-SUBDOMAIN.workers.dev/j/0a1b2c3d`. It redirects to the same form and stops working when the event is replaced. To make these files again for the event that is already live, run `node tools/event.mjs --current --remote --origin https://casualqr.YOUR-SUBDOMAIN.workers.dev`. That only reads the database. Open the poster in a browser and print it or save it as PDF. Use `--local --origin http://127.0.0.1:8787` for the saved local rehearsal. You can do the same in the dashboard with Start new event, Food menu and Show QR.

## Upgrade an existing project

For a new ZIP, follow [the mobile steps](CasualQR-Cursor-Deploy.md). If you already have an older project, extract v1 alongside it. Keep your own Git history, Worker name, D1 database, migrations, account verifiers, local database and exact Wrangler pin. Do not overwrite account files or regenerate production credentials. Back up your data before a release. Use a branch and merge the app, tests, tools, reporting files, sample data, rules, ignore files and guides. Compare changes with your own edits first.

Adopt the v1 package version and scripts. Preserve configured devDependencies. If a package-lock.json exists, update its root version with `npm install --package-lock-only --ignore-scripts` and review the diff. Keep your own local wrangler.jsonc. V1 tracks only wrangler.example.jsonc. If you tracked wrangler.jsonc in an earlier private project, first save a separate private backup and use `git rm --cached -- wrangler.jsonc` to untrack just that file. Verify the local file remains and that it matches the schema in the template. Check earlier commits before sharing. Version 1.9.0 adds migration 0004 for the staff flag and the copy of removed answers, and version 1.7.0 adds migration 0003 for staff changes to order quantities. Both are additive and are applied before deploying. Version 1.2.0 adds migration 0002 for the optional email column. It is additive and the previous app keeps working with it, so apply it with `npx wrangler d1 migrations apply DB --remote` before deploying 1.2.0. No other migration is required from v0.2.0, v1.0.0 or v1.1.0. The new files include tools/serve.mjs, tools/share.mjs, tools/mobile.mjs, tools/launch-card.mjs, tools/check-live.mjs, tools/qr-lib.mjs and src/qr-svg.js. Merge all app, test, guide and build changes together. A former v0.1 event without original source fields still exports the four core tabs.

Run `npm run verify`, review a practice event, and follow section 9 of the mobile guide for an existing deployment. If you use the Google connector, review the updated Code.gs on a test sheet before updating your script. A new deployment under a different URL should be treated as separate until you verify the old event and its data.

## Operating limits

- One active event. Import 1 to 300 approved people from a file up to 3 MB. The event allows 500 rows including guests and reviews. The first submission locks the roster and menu. One submitted phone per event. No SMS or identity verification. Keep the QR in the venue and check tickets.
- Attendance and Orders update every 20 seconds while open and on Refresh. An open form accepts anyone who has the link, so share it only with your attendees and close check-in before ordering. Excel creates a snapshot of selected data. Original spreadsheet formulas and layout are not copied. Luma import is manual. The Google report is optional and one-way.
- An admin can remove a wrong or test answer on the Attendance list. The person can then submit again with the same phone. Removal cannot be undone in the dashboard. A shared phone or a misspelling requiring a merge still needs organizer review. A guest approval does not mark a similarly named participant present. There is no offline queue, automatic payment or archive browser. Old rows remain in D1 until removed.
- Sessions expire after eight hours. Permissions are enforced by the server. Keep the Google report and tokens private. The app uses generated ten-character passwords and one-way verifiers. Each has about 49 bits of randomness and sign-in attempts are throttled, which resists guessing against the live site. They are shorter than the 32-character passwords issued before 1.2.0, which still work, so keep the local verifier file private and rotate all four passwords if that file or your Cloudflare account is ever exposed. The app is designed for generated credentials only. Do not substitute human-chosen passwords. Keep real records out of Git and agent chat.
- Local automated tests do not verify live cloud throughput, phone browsers or Google permissions. Complete the real-device rehearsal in the guide before admitting attendees.
