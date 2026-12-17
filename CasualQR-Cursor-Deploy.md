# CasualQR v1.9.0 | Cursor, phone testing and deployment

Open the extracted **CasualQR** folder in Cursor. This file is already in the ZIP. Start with the prompt below. You can get a shareable practice link before setting up GitHub or a Cloudflare account. For a permanent link, go directly to section 5 after verifying the build. You can publish before your first GitHub push.

## 1. First prompt for Cursor

Use a local project chat in Cursor. Paste this block as one message.

```text
I own CasualQR v1.9.0. Read CasualQR-Cursor-Deploy.md, README.md, .cursor/rules/casualqr.mdc and package.json from this folder. Keep the existing Worker, D1 database, bundled QR encoder, Excel/CSV importer and permission model.

My first milestone is an attendee check-in link that opens on any phone over mobile data before GitHub setup. My second is a permanent workers.dev site that still works when the laptop is off. I will push to GitHub myself.

Check that this is the package root. Run node --version, npm --version, npm pkg get name version, and cloudflared --version. A missing cloudflared affects the temporary preview only. Run npm run verify. Show actual results, including any failing check, and distinguish offline checks from real network or phone tests. If the release is intact, do not rewrite the app or install extra packages.

Trace the temporary and permanent request paths and distinguish attendee, staff and owner-only QR links. Give me the single next command for my computer. I will start npm run share myself in a private terminal because it prints temporary credentials. Do not read my ignored files, secrets, spreadsheets, database, terminal credentials, private URLs or tokens. Use fictional data only. Leave cloud changes and Git pushes for my explicit deployment instructions.
```

Install [Node.js 24 LTS](https://nodejs.org/en/download) and the [Cursor desktop editor](https://cursor.com/download) if needed. If the current desktop app opens its Agents Window, choose **Open in IDE** on the local folder. On Windows select **Terminal → New Terminal**. Use Command Prompt or the `npm.cmd` and `npx.cmd` commands if PowerShell blocks npm scripts. Do not change your security policy.

If you already have a working v1.0.0 project, extract this release next to it. Keep your existing Git history, local data, Worker name, D1 ID, password files and pinned Wrangler version. Follow the upgrade section in README.md. For a fresh installation simply open the directory that directly contains package.json.

```shell
node --version
npm --version
npm pkg get name version
npm run verify
```

**Expected result** is Node 24.x, package casualqr 1.9.0, 76 tests passing, zero failures and eight OK lines from the temporary server check. The unmodified project requires no npm install for these local tests. Run the commands yourself if you prefer working without an AI plan.

## 2. Get the first phone link

**On Windows**, install [Cloudflare's official cloudflared MSI](https://developers.cloudflare.com/tunnel/downloads/#windows) for your processor, normally the 64-bit MSI. Reopen the terminal after installation. On macOS use `brew install cloudflared` if you use Homebrew. On Linux follow the package instructions on the same download page. No tunnel account or domain is required for this temporary test.

In a private terminal opened in the CasualQR folder, run these commands yourself. The second explicitly opens a short-lived public practice site. Never paste that output into Cursor, a group chat or a screenshot.

```shell
cloudflared --version
npm run share
```

The command builds the latest version, starts a separate in-memory database, adds five fictional registrations, opens a practice event, starts a Quick Tunnel and prints three destinations. The random hostname may take a moment to become reachable. Keep this computer awake, online and running the command.

| Terminal label | Who uses it | What it opens |
|---|---|---|
| LOCAL page | You, on the computer running Cursor | Two QR codes. This page never goes through the tunnel. |
| ATTENDEE LINK | Testers using their own phones | Public event form. No staff login. Includes `/?event=` and a random event token. |
| STAFF SIGN-IN | Admins and co-admins | Password-protected dashboard at the root of the same HTTPS site. |

Open the LOCAL page on your computer. Turn off Wi-Fi on your phone and scan the first QR using mobile data. To share the form remotely, send only the attendee URL or use **Show QR → Share attendee link** from a permitted staff account. If the browser lacks native sharing, tap **Copy link**. If clipboard access fails, the app shows the link for manual copying. You can also save the QR as an SVG.

The four random practice passwords are displayed only in your terminal. The local QR page does not contain them. Send an individual tester only their own test login if they need one.

| ID | Initial view | What to test |
|---|---|---|
| 1001 and 1002 | Full admin | Edit event, staff access, menu and list. Approve guests. Export private Excel. |
| 2001 | Door co-admin | Masked mobiles, attendance, QR, order counts and names. No guest approvals. |
| 2002 | Food co-admin | Counts and names for each choice, café CSV. No attendance list or full phones. |

**End the test** with Ctrl+C in that terminal. The temporary link, four logins, in-memory records and local QR page expire. Previously downloaded reports and messages remain with whoever received them. Running the command again creates a new hostname, QR, passwords and event. Use only fictional data. Never use this mode for your live roster.

## 3. Prove that it works from a phone

Use the ready-made event. Do not upload a second roster for the first trial. The included sample-registration.xlsx has the same fictional registrations. Each phone number can submit once per event.

1. On the attendee page enter **Nadia Islam** and **01700000048**. Pick Chicken sandwich, Water and Brownie. Tap Submit check-in.
2. Open the staff URL on a second device or another browser profile. Sign in as 1001, tap **Refresh** and find Nadia. Check Attendance and tap Water in Orders.
3. Open the attendee link again. Submit Nadia with **+8801700000048** and different food choices. Refresh. Expect one registered arrival and the original three choices.
4. Submit **Rafi Ahmed**, **01700000005**, with Veg wrap and Water. Skip Item 3. The approved roster contains two Rafi Ahmed entries. Only CQ-004 should be present in the Excel export. CQ-003 should still be waiting.
5. Submit **Guest Example**, **01700000009**, with Chicken sandwich, Iced latte and Brownie. Submit **Walk-in Example**, **01700000012**, with Veg wrap and Brownie, skipping Item 2. Both appear red in Unlisted. All five of their selections start on hold.
6. Log in as 2001 or 2002 in a different browser profile. Verify the co-admin cannot approve a guest. As 1001 or 1002 approve **Guest Example only**. Leave Walk-in Example unlisted.
7. Refresh Attendance and Orders. Export Excel privately and use **Orders → Export totals** for the café CSV. Compare with the table below. A person who skips all choices counts in attendance only.
8. Close check-in. Try another submission from a tab that was already open. It should fail. Starting a new event changes the event link. If you do that, use **Show QR** for its current QR. The original terminal links and QR page refer to the initial practice event.

| Result for this short phone test | Expected |
|---|---|
| Registered / present / waiting | 5 / 2 / 3 |
| Approved guests / unlisted | 1 / 1 |
| Confirmed headcount / people with orders | 3 / 3 |
| Item 1 | 2 chicken sandwiches and 1 veg wrap |
| Item 2 | 2 waters and 1 iced latte |
| Item 3 | 2 brownies |
| Confirmed selections / on hold | 8 / 2 |
| Café file | 12 option rows, sum of quantities 8, no personal columns |

The longer test in START-HERE.md includes two additional registered arrivals. It yields 13 confirmed selections. Run it in a fresh event, separately from this eight-selection test.

**Cursor prompt for a failed phone test**

```text
I tested the short phone rehearsal in CasualQR-Cursor-Deploy.md. Step [number] should have produced [expected]. I observed [actual result with no private information]. Check tools/share.mjs, tools/serve.mjs, tools/mobile.mjs, the mobile UI and worker request path. Reproduce locally with a fictional fixture and the simulated tunnel tests. Do not start a real public tunnel, log credentials, disable origin checks, loosen permissions or bind to every network interface. If there is an app bug, add a failing regression test, apply a small fix and run npm run verify. Tell me the exact phone retest.
```

## 4. Architecture and data ownership

The attendee needs a browser and an internet connection. Staff use the same website with individual logins. No app store, local Wi-Fi, public spreadsheet, inbound router port or external QR generation service is required.

```mermaid
flowchart TD
  A["Attendee phone and event token"] --> B{"Which site?"}
  C["Staff phone and password"] --> B
  B -->|Practice| D["Quick Tunnel over HTTPS"]
  D --> E["Temporary Node server on laptop"]
  E --> F["In-memory practice database"]
  B -->|Permanent| G["Cloudflare Worker over HTTPS"]
  G --> H["D1 event records"]
  I["Admin uploads Excel or Luma CSV"] --> G
  H --> J["Authorized reports"]
  J --> K["Private Excel and optional Sheets"]
  J --> L["Café quantities only"]
```

The practice server uses the same Worker code with a local SQLite adapter. It accepts only its configured origin, uses secure staff cookies on HTTPS, serves a small list of static files and disables the Google report endpoint. Only the independent QR card is on a second loopback port. A Quick Tunnel does not publish the rest of the project folder.

The permanent Worker holds the API and browser interface. D1 is the source of truth. Admins preview .xlsx or CSV data and select allowed fields. Matching requires the normalized name and registered phone when one exists. A name-only match must be unique. An unmatched submission stays on hold until an admin approves it as a guest. The current dashboard refreshes on request. Export a new workbook after changes. Luma import is manual. Optional Google Sheets reads a private report on a schedule.

Anyone who receives a valid attendee URL can forward it. The link and phone matching do not prove physical presence. Open check-in only during your event and check tickets at the door. Never distribute the root URL as the attendee link, the Google token, your passwords, or the private workbook.

## 5. Get a permanent link before GitHub

Choose this path for a real event or whenever your laptop needs to be off. The short phone rehearsal is optional. You can skip cloudflared entirely if you go straight to permanent hosting. A GitHub push is independent of this deployment.

Use an account you control in the [Cloudflare dashboard](https://dash.cloudflare.com/). Choose Workers Free and configure the offered workers.dev subdomain if prompted. The app targets free usage at 40 to 100 people per event. Verify current quotas on your account. Avoid paid upgrades and custom domains if zero hosting cost is required. Supported native Wrangler environments include Windows 11. Check [Wrangler's requirements](https://developers.cloudflare.com/workers/wrangler/install-and-update/) for your machine.

**Cursor prompt to prepare Cloudflare**

```text
Prepare the current workspace for a first CasualQR deployment. Confirm package 1.9.0, Node 24, the template and migrations 0001 and 0002. Preserve any existing Worker, D1 database, lockfile, local configuration and staff credentials. If this is a fresh project with no Wrangler pin, install Wrangler as an exact dev dependency using the command in section 5. If it is already pinned and the lockfile exists, use npm ci when installation is needed. Report the installed version and local test result. Stop before creating cloud resources. Do not open credentials, read a roster or run password generation. I will handle Cloudflare login and account selection.
```

### First deployment only

Run these commands from the project root. Skip the first command if Cursor just installed Wrangler. On another computer with an existing pin and lockfile use `npm ci`.

```shell
npm install --save-dev --save-exact wrangler@latest
npx wrangler --version
npx wrangler login
npx wrangler whoami
```

Check the account that Wrangler shows. For a brand-new installation create the remote database once. If you already have a CasualQR D1 database, use its existing UUID instead. The APAC option is a location preference.

```shell
npx wrangler d1 create casualqr-db --location apac
```

Copy the database UUID. Choose manual configuration if the CLI offers to add a binding. Substitute the actual ID for YOUR-D1-UUID. The helper makes a local, ignored wrangler.jsonc from wrangler.example.jsonc and refuses to overwrite a file. If a config already exists, verify its Worker name, database ID and single binding DB manually. Use strict JSON without comments. The default Worker name is casualqr. If you already use this name for an unrelated Worker, choose an unused name in your local config.

```shell
npm run configure -- YOUR-D1-UUID
npm run verify
npm run check
```

Use a **private terminal** for the next step. The local preview, permanent website and temporary tunnel have separate passwords. Run the production generator once for a new Worker. It displays four random passwords once and stores their verifiers in the ignored .secrets.production.json file. Put each password into your password manager. No credentials should go into Cursor chat or Git.

```shell
npm run accounts -- production
npm run check:first
npx wrangler deploy --dry-run
```

The dry run checks the build. It does not prove the cloud account or database is the intended one. Check the target, then apply the schema and publish. Either run these commands yourself or use the next deployment prompt once. Do not do both.

```shell
npx wrangler d1 migrations apply DB --remote
npx wrangler deploy --secrets-file .secrets.production.json
```

**Cursor deployment prompt for the first release only**

```text
I have selected my Cloudflare account, created the intended new D1 database, generated production credentials privately and reviewed the intended Worker. This is the first publication of this new project. Run npm run verify, npm run check:first, npx wrangler whoami and npx wrangler deploy --dry-run. Use the project-pinned Wrangler. Keep the secret file opaque. Never print or open the file in chat.

Show me the Worker and database names, the migration number and the deployment plan. Wait for my explicit confirmation of the destination because the next step modifies my remote database and publishes the app. Then run npx wrangler d1 migrations apply DB --remote followed by npx wrangler deploy --secrets-file .secrets.production.json. Stop on errors or a surprising target. Do not create a second database, rotate credentials, change plans, push to GitHub or replace an existing unrelated Worker.

Return the actual public workers.dev root and version from the successful deployment. Run npm run check:live -- followed by that exact root and report its real result. Never invent an event token or claim a phone test was performed.
```

## 6. Verify the permanent deployment

Use the actual root printed by Wrangler. Replace YOUR-SUBDOMAIN and the Worker name if you changed it. Do not include an event query, authentication token or staff password. Check only your own deployment.

```shell
npm run check:live -- https://casualqr.YOUR-SUBDOMAIN.workers.dev
```

The checker tests the page, CSS, deployed browser version and signed-out staff API response. The expected HTTP 401 is a passing result. The check does not sign in, write an attendance record or confirm the database is usable.

1. Stop `npm run share` if it is still running. Open the permanent root on your phone over mobile data. Sign in with a **production** admin password. The temporary practice event does not transfer into D1.
2. Save a practice event, import sample-registration.xlsx and choose Registration, row 3. Map Full name, Mobile number and Approval status. Include Approved and Going. Select Registration ID and Team as extra fields. Check 5 accepted and 3 skipped.
3. Review the food menu. The default has three groups of four options. Open check-in. Tap **Show QR**, then **Share attendee link** or **Copy link**. The public link should start with the same workers.dev address and include `/?event=`. Only share this event link with attendees.
4. Switch off the development computer. On a second phone, open the copied link with no staff login. Submit Nadia's test order. Refresh on the first phone. Check that the row, meal and totals are saved. Sign out and back in to verify persistence. Repeat the short test if desired.
5. Check co-admin limits, a red unmatched arrival and approval. Check Excel, café CSV and the visual layout in both Android Chrome and iPhone Safari if available. Verify the file picker, scrolling, keyboard and Share or Copy link. Test several arrivals together on your venue connection with fictional data before admitting real attendees.
6. Close the practice event, export what you need and choose **Start new event**. The new event gets a fresh QR. Confirm the old link no longer accepts submissions. Give attendees only the new QR link.
7. On the staff phone, bookmark or add the stable root to the home screen. Keep the event link separate. A new event requires no redeployment.

**Pass when** the second phone records a check-in over mobile data while the laptop is off, the signed-in dashboard sees the correct person, and the report totals agree. A Quick Tunnel cannot satisfy this test.

### Open form without an approved list

For an event where anyone with the link may respond, skip the import. In **Event setup** tick **Open form**, save, set the food menu with one to three groups, open check-in and share the link from **Show QR**. Each person gives a name and Bangladesh mobile, an optional email and their food choice. Every response counts at once as a confirmed guest and each phone counts once. Attendance and Orders refresh every 20 seconds.

On a second phone over mobile data, submit a fictional name with 01700000048 and one food choice. Expect one response and one order on the staff phone within 20 seconds. Submit again with +8801700000048 and another choice. The totals must stay the same. Close check-in before placing the food order, then use **Orders → Export totals**.

You can also create the event, its link, QR image and printable poster from a small file with `node tools/event.mjs`. The README section **Create an event from a file** has the format. The `--remote` form changes the deployed database, so confirm it first.

## 7. Run real events

Export the final approved Luma guest list or use your existing Excel file. For .xlsx, prefer one row per person with text-formatted Bangladesh numbers. Admins can import 1 to 300 approved people from a file up to 3 MB. Use the status filter carefully. A spreadsheet's hidden rows can still be read. A replacement import overwrites the current list before the first submission. That first submission locks both roster and menu. Use the sample in a separate event.

During check-in, refresh the dashboard before making decisions. Approve genuine guests only. A saved typo, shared phone or wrong meal needs organizer review. Before ordering, close check-in and resolve red entries. Download the private five-tab Excel workbook for organizers. The café should receive only Export totals. The Excel download is a fresh snapshot with selected fields and values. It leaves the original workbook unchanged. The app has no offline queue. Keep a hotspot and a private fallback tally for unreliable venues.

**Optional Sheets** works on your permanent workers.dev site. Generate a read-only token under Event setup. Create a new private Google Sheet for the event. Paste reporting/Code.gs into Extensions → Apps Script and store CASUALQR_URL and CASUALQR_TOKEN in Script Properties. Run startCasualQR and review Google authorization. Check the event ID, timestamps and quantities. Full instructions are in reporting/README.md. Stop the trigger after the final refresh. Never share the report token or grant staff spreadsheet access that bypasses their app permissions.

## 8. Save the tested release in GitHub

Keep private data, exported QR files, credential files and local deployment settings out of Git. For a new project only, initialize Git once. For an existing repository skip initialization. Use a private empty GitHub repository for your first push.

```shell
git init -b main
git status --short
git add .cursor .cursorignore .gitignore .gitattributes .nvmrc README.md START-HERE.md CasualQR-Cursor-Deploy.md CHANGELOG.md THIRD-PARTY.txt package.json wrangler.example.jsonc sample-luma.csv sample-registration.xlsx docs migrations reporting src tests tools
```

If Wrangler is installed and package-lock.json exists, stage that file with `git add package-lock.json`. Review all staged files and earlier commits yourself. The checker catches common mistakes, not all private content.

```shell
git diff --cached --stat
npm run gitcheck
git diff --cached
```

After your review, replace YOUR-USERNAME with your GitHub username or organization. Only add origin if one is not set. Confirm the remote before pushing. Use `git remote -v` to check it.

```shell
git commit -m "Release CasualQR v1.9.0 with mobile rehearsal and sharing"
git remote add origin https://github.com/YOUR-USERNAME/CasualQR.git
git remote -v
```

```shell
git push -u origin main
```

After testing the deployed commit on real phones, create the tag once.

```shell
git tag -a v1.9.0 -m "CasualQR mobile release"
git push origin v1.9.0
```

## 9. Update an existing Worker

For an existing deployment, keep the current Worker name, account, D1 ID and STAFF secret. Restore your existing ID using the configuration helper if this is a fresh clone. Use the pinned Wrangler version. This release adds migration 0002 for the optional email column. It is additive. Apply it to the existing database before deploying the new code. Do not rerun production account setup for ordinary updates.

```shell
npm run verify
npm run check
npx wrangler whoami
npx wrangler d1 migrations list DB --remote
npx wrangler deploy --dry-run
```

If the target is correct and the only pending migration is 0002, apply it, then deploy the updated code and repeat the live check.

```shell
npx wrangler d1 migrations apply DB --remote
npx wrangler deploy
npm run check:live -- https://casualqr.YOUR-SUBDOMAIN.workers.dev
```

**Cursor prompt for future changes**

```text
This is an existing CasualQR Worker. Review my requested change [describe it], implement the smallest compatible change with regression tests, and preserve the Worker name, D1 database, STAFF, existing events, URLs, permission model and private columns. Do not reset data or regenerate credentials. Follow package.json versioning and rebuild. Run npm run verify and explain a two-phone test. If I request a release, use the existing account and a dry run. Flag any pending migration or change of target before publishing. Use plain npx wrangler deploy for an approved code-only update. Verify the owner-supplied workers.dev root with npm run check:live. I will push Git myself.
```

## Troubleshooting

| Problem | What to do |
|---|---|
| Phone cannot open 127.0.0.1 | Use the HTTPS attendee link. The local QR card is only for the computer. |
| cloudflared cannot be found | Install the official binary, reopen the terminal and confirm `cloudflared --version`. |
| Tunnel does not connect | Check the internet connection, allow the tunnel to finish connecting, retry on an allowed network or use permanent hosting. Do not disable origin checks, open router ports or tunnel the saved local database. |
| Staff page appears instead of the form | Use the full event link from Show QR. The root is staff sign-in. |
| A QR stops working | The temporary host stopped, the event was replaced or check-in is closed. Generate the current link. |
| App version mismatch | Reload the page and confirm the deployed version. Run verify before publishing. |
| Empty cloud database | The temporary demo and local databases are separate from D1. Set up the event in the deployed app. |
| No Share button | Use Copy link or Save QR. Browser support for native sharing differs. |
| Need the app available overnight | Use the permanent Worker. Quick Tunnels are temporary and have no uptime guarantee. |

## Official setup references

- [Quick Tunnels and limitations](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) and [cloudflared downloads](https://developers.cloudflare.com/tunnel/downloads/)
- [Workers.dev addresses](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/), [Wrangler installation](https://developers.cloudflare.com/workers/wrangler/install-and-update/), [deployment flags](https://developers.cloudflare.com/workers/wrangler/commands/workers/) and [D1 commands](https://developers.cloudflare.com/workers/wrangler/commands/d1/)
- [Workers Free quotas](https://developers.cloudflare.com/workers/platform/limits/), [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) and [Web Share availability](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share)
- [Cursor project rules](https://cursor.com/docs/context/rules) and [GitHub instructions](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github)
