# CasualQR v1.9.0 | Cursor to launch

**For phone access from the first run, use [CasualQR-Cursor-Deploy.md](CasualQR-Cursor-Deploy.md).** It contains the copyable prompts, temporary HTTPS link and permanent deployment workflow. No GitHub push is required to deploy. The longer desktop rehearsal below uses a separate empty practice event. Do not mix its sample counts with the shorter phone exercise.

Run a practice event on your computer, check the numbers, then use your own GitHub and Cloudflare accounts. Each numbered step has a result you can verify. The boxes labelled **Cursor prompt** are for your local coding assistant. Run **Terminal** commands in the project folder. Use a private terminal for anything that prints credentials.

## 1. Open the right project

Extract the v1 ZIP to a new folder such as `C:\Projects\CasualQR`. Open the folder that directly contains `package.json`, `src`, `tools` and `sample-registration.xlsx`. Avoid opening the parent directory with other projects or personal files. For a previous installation, read **Upgrade an existing project** in README.md before changing any files.

Install the [Cursor desktop editor](https://cursor.com/download), [Node.js 24 LTS](https://nodejs.org/en/download) and [Git](https://git-scm.com/downloads). This release was checked on Node 24.24.0. Choose a supported 24.x patch. Newer Cursor downloads may use the name Grok Build. From the Agents Window, use **File → Open IDE** or **Open in IDE** on your local project, then open the CasualQR folder. Choose a local agent working on this folder.

In the editor choose **Terminal → New Terminal**. On Windows, use the Command Prompt profile if PowerShell blocks npm scripts. You can also use `npm.cmd` and `npx.cmd`. Do not disable your system's security settings.

```shell
node --version
npm --version
git --version
npm pkg get name version
```

**Pass when** you see Node 24.x and the package `casualqr` at `1.9.0`. No npm install, paid plugin, hosted database or Google account is needed for the local test. An AI subscription is optional. Keep actual guest files, staff logins, QR links, exports and cloud tokens outside this project and outside chat.

**Cursor prompt 1 · Understand the project**

```prompt
I own CasualQR v1.9.0 and want to learn it. Read README.md, START-HERE.md, .cursor/rules/casualqr.mdc and package.json. Work in this local project. Trace a registration from the Excel picker to the database, a QR submission, guest review, and an order export. Show the relevant filenames and which parts are public, admin-only and co-admin. Do not edit anything, install anything, read private files or run account, cloud or Git commands. Give me the first local check.
```

## 2. Verify the software

Run this once after opening the project and again after each code change.

```shell
npm run verify
```

It builds the client and Worker with the same version, runs the tests and starts an isolated server for an eight-step check. The isolated server creates temporary credentials and removes its own files. Your configured event is untouched. The check includes a local simulation of 100 check-ins and 100 retries. It does not measure Cloudflare performance.

**Pass when** the unmodified release reports 76 tests passed, zero failures, eight OK lines and “CasualQR local checks passed.” The test count can grow as you add tests. Read the error above any final npm error. A SQLite experimental warning by itself is acceptable when every check passes.

**Cursor prompt 2 · Verify the actual result**

```prompt
Run npm run verify in this folder. Report the package version, test count, failure count and each local smoke-test result from the actual output. Explain what these tests cover and what still requires a browser, Cloudflare, a real phone or a Google account. If any test fails, identify the first failure and propose the smallest fix. Do not edit yet. Never inspect .dev.vars, .secrets files, local databases or real attendee data.
```

## 3. Start a disposable practice event

Use a private terminal that is not shared with an agent or a screen recording. The following command prints four temporary logins. Do not send the output to Cursor.

```shell
npm run demo
```

Keep the terminal running. Open [the practice site](http://127.0.0.1:8788) on the same computer. Enter ID `1001` and the corresponding password from your terminal. Use different browser profiles for simultaneous staff logins. Signing into another staff account in a second ordinary tab can change the session in the first.

| Staff ID | Initial access | Expected restriction |
|---|---|---|
| 1001 | Owner and full app admin | Cloudflare and GitHub accounts are separately controlled |
| 1002 | Full app admin | Same app permissions as 1001 |
| 2001 | Door, QR, masked phones, orders and names | Cannot import, edit menus, approve guests or export private Excel |
| 2002 | Orders, names by choice and café CSV | Cannot see attendance, complete phone numbers or event settings |

**Pass when** you see Attendance and version 1.9.0. This run has a blank database in memory. Pressing Ctrl+C loses all demo records and logins. Run it again to rehearse from zero. For a saved local rehearsal see step 8.

## 4. Import your roster and prepare the menu

Use the fictional workbook for this first run. On a phone, Event setup, Food menu and Team access can appear as Setup, Menu and Team.

1. Open **Event setup**. Enter CasualQR Practice, choose today's date and enter Dhaka. Save. Keep check-in closed.
2. Select **Import Excel or CSV**. Choose `sample-registration.xlsx`. The workbook stays on your device. Only the selected data of accepted rows goes into the app when you confirm.
3. Confirm worksheet **Registration** and header **Row 3**. Map **Full name**, **Mobile number** and **Approval status**. Leave Last name as Already included. Select Approved and Going. Under **Keep extra columns in Excel**, select Registration ID and Team.
4. Expect **5 to import, 3 skipped, 5 phones**. Check both Rafi Ahmed rows. Confirm replacement. Reopen Attendance to see five participants and zero checked in.
5. Open **Food menu**. The default menu has three groups of four options, one option per line. Test changing one option, save, refresh and restore it. Use the default choices for the rehearsal below. The attendee may skip any group. For your own event you can keep one to three groups with two to eight options each.
6. Review **Team access**, then choose **Open check-in → Show QR → Copy link**. Visit that link in a private browser window on the same computer. The attendee should see the name, phone and food form without a staff login.

This rehearsal uses an approved list, so keep **Open form** unticked in Event setup. Tick it for an event without a list. Anyone with the link can then respond and is counted at once, each phone once. See README.md for the open form and `npm run event`.

For a real event, use your own ordinary unencrypted .xlsx workbook or a UTF-8 CSV up to 3 MB. In Luma, filter to your approved guests and download the guest CSV. The free workflow is manual. Collect mobile numbers in registration if possible. Excel-hidden or filtered rows can still be read. Check the status choices and preview. When there is no status column, use only a list that is already approved. See docs/Excel-import.md for column limits and special cases.

**Pass when** the registration count is correct and the public form shows 3 groups of 4 choices plus Skip. Uploading again replaces the list while closed before the first submission. After the first submission the roster and menu lock, even if you close check-in.

**Cursor prompt 3 · Review your mapping**

```prompt
Review the importer in src/roster.js, src/validation.js and src/xlsx-reader.js. Use only the bundled fictional sample and the mapping in step 4. Explain which rows are accepted and why, how 01, +880 and Bengali digits are handled, how duplicate names and phones differ, and which extra fields reach the co-admin view or Google report. Show me how to select different column headers from the UI without editing code.
```

## 5. Simulate arrivals and a walk-in

Reopen the copied link for each submission. First try a blank name and an invalid mobile. Neither should create an arrival. Then enter the following fictional records in order. A dash means Skip this item.

| Name | Mobile | Item 1 | Item 2 | Item 3 |
|---|---|---|---|---|
| Nadia Islam | 01700000048 | Chicken sandwich | Water | Brownie |
| Nadia Islam | +8801700000048 | Veg wrap | Americano | Fruit cup |
| Nusrat Jahan | 01700000003 | Veg wrap | Water | Cookie |
| Rafi Ahmed | 01700000005 | Veg wrap | Water | - |
| Tania Noor | 01700000011 | - | Lemonade | Fruit cup |
| Guest Example | 01700000009 | Chicken sandwich | Iced latte | Brownie |
| Walk-in Example | 01700000012 | Veg wrap | - | Brownie |

Return to the admin dashboard and press **Refresh**. The public receipt deliberately hides the registration match. Check the results on the staff side.

- The second Nadia submission repeats the first phone. The original order remains intact.
- Of the two Rafi Ahmed entries, CQ-004 is present. CQ-003 is waiting. A registered phone must match the name. Without a registered number, a unique name can match. Check the ticket at the door.
- Before approval you should see four registered arrivals, two unlisted entries and four confirmed orders.
- Under **Attendance → Unlisted**, open **Guest Example → Make guest → Approve as guest**. Leave Walk-in Example unlisted. Only an admin may approve. A new guest counts once and does not change the original registration list.

**Pass when** the dashboard shows 5 registrations, 4 registered arrivals, 1 waiting, 1 approved guest and 1 red unlisted entry. Confirmed headcount is 5. A shared phone, misspelt name or incorrect submitted meal needs manual reconciliation in v1. Approving a typo as a guest can double-count one person.

## 6. Check the café order and Excel report

Open **Orders** and refresh. Tap Water. You should see Nadia Islam, Nusrat Jahan and Rafi Ahmed. Tap Veg wrap. Only Nusrat Jahan and Rafi Ahmed should appear in the confirmed list.

| Menu group | Confirmed quantities | On hold |
|---|---|---|
| Item 1 | 2 chicken sandwiches + 2 veg wraps = 4 | 1 veg wrap |
| Item 2 | 3 waters + 1 iced latte + 1 lemonade = 5 | 0 |
| Item 3 | 2 brownies + 1 cookie + 1 fruit cup = 4 | 1 brownie |

**Five people ordered 13 individual items.** One person has a held order containing two items. A person can order up to three selections. Hold quantities never go into the café CSV.

Use **Excel** from Attendance or Orders. Open its five tabs. Check **Overview** for headcount, **Updated roster** for source row, ID, Team and the three choices, **Attendance** for guests and the red row, **Orders** for the 12 options, and **Order details** for the 13 confirmed and 2 held selections. The workbook is a new snapshot. The original remains untouched. It retains selected values for accepted rows, not styling, formulas or unrelated worksheets.

Choose **Orders → Export totals**. Give the café this separate CSV only. It should have 12 data rows, zeroes for unused options, a sum of 13 and only Item, Choice and Quantity. Check names and phones are absent. Re-export after changes.

**Pass when** the dashboard, private workbook and café quantities agree. If totals differ, close check-in, refresh, resolve the red list and export again before ordering.

**Cursor prompt 4 · Reconcile the totals**

```prompt
Use the seven fictional submissions in steps 5 and 6. Work out the distinct people, duplicate, guest, held order and quantities by choice. Compare your answer with the assertions in tests/server.test.mjs and the exporter in src/excel.js. Explain why the café receives 13 selections rather than 15. Report any discrepancy with its filename and test case. Do not open any private workbook or database.
```

## 7. Test staff permissions and closing

1. Sign in as 2001 in another profile. Check the phone suffixes, QR and Orders. Neither guest approval nor the full Excel download should be offered. Sign in as 2002. Confirm Orders is available without the roster.
2. As 1002, open **Team access** and turn off Names for 2002 while keeping Orders. Save. Both co-admin sessions should require sign-in again on a fresh request. Sign back in as 2002 and confirm only quantities are visible. Restore the intended permissions. Clearing all permissions disables that co-admin.
3. Keep an attendee form open. As an admin, close check-in and try to submit the old form with a new phone. Confirm it fails. Refresh the admin dashboard and verify the prior counts are unchanged.
4. Export the practice report. In this disposable demo only, use **Start new event**. Confirm the new roster is empty, the old link stops working, and staff permissions remain. Previous events on a persistent database are archived and have no archive browser in v1.

**Pass when** permission changes work after refresh, a closed event blocks new submissions, and the previous event link cannot enter a new event. Press Ctrl+C to stop the demo.

**Cursor prompt 5 · Verify permissions**

```prompt
Read src/worker.js, src/logic.js and tests/server.test.mjs. For IDs 1001, 1002, 2001 and 2002 show a table of which data the server returns and which edits the server permits. Confirm co-admin approval is rejected, permissions are revoked on save, an old form fails after closing, old event links expire, and personal data is absent from the public form. Use test evidence and list any gaps. Do not contact a deployed site.
```

## 8. Keep a local practice event

This step is optional. Use it if you want to continue on another day without losing practice records. Run the first command only once in an ordinary private terminal from the project root. Save the four generated local passwords in a password manager. They are shown once. Never give terminal output containing credentials to a coding assistant.

```shell
npm run accounts -- local
npm start
```

Use [the saved practice site](http://127.0.0.1:8787). Stop it with Ctrl+C and use `npm start` next time. Confirm that a saved event survives a restart. If credentials already exist, simply start the app. To deliberately replace all four test passwords, stop it and run `npm run accounts -- local --rotate`. This does not rotate cloud accounts.

| Environment | Records | Credentials |
|---|---|---|
| npm run share | Separate public practice event via a temporary HTTPS link | New logins every run |
| Demo on 8788 | Temporary memory | New logins every run |
| npm start on 8787 | .local/test.sqlite | Local .dev.vars |
| Wrangler dev | Separate local D1 under .wrangler | Same local .dev.vars |
| Public HTTPS site | Remote Cloudflare D1 | Separate Worker secret named STAFF |

**Pass when** you can explain which database you are using. A localhost link only works on the computer running the app. Stop local servers before switching modes. You can go straight from the demo to step 9 and create local credentials later for Wrangler preview.

## 9. Prepare a safe Git commit

You can finish this step without any cloud account. Keep real names, spreadsheets, backups, QR codes, tokens and screenshots outside the project. Never replace either fictional sample with a private file. The checks below can detect common mistakes, but they cannot recognize every piece of personal information.

**Cursor prompt 6 · Review before committing**

```prompt
Review the source, .gitignore, .gitattributes, tools/gitcheck.mjs and the public asset guard. Explain what will be tracked and which files must stay on my machine. Do not inspect ignored files, real rosters or credentials. Run npm run verify. Do not initialize Git, stage, commit, push, install tools or deploy. Give me a short go or no-go report with evidence.
```

For a fresh ZIP only, start Git at the folder containing package.json. If you see that this is already a Git repository, skip initialization and review the existing branch and history first.

```shell
git init -b main
git status --short
```

Check the list before staging. Use explicit paths to stage the release. It includes a safe configuration template and the original two fictional examples. The web assets rebuild from source.

```shell
git add .cursor .cursorignore .gitignore .gitattributes .nvmrc README.md START-HERE.md CasualQR-Cursor-Deploy.md CHANGELOG.md THIRD-PARTY.txt package.json wrangler.example.jsonc sample-luma.csv sample-registration.xlsx docs migrations reporting src tests tools
git diff --cached --stat
npm run gitcheck
git diff --cached
```

Press `q` if Git opens a pager. Inspect the complete staged change locally. Do not paste a private diff into chat. If a file was staged accidentally, use `git rm --cached -- "PATH_TO_FILE"` for that newly added file, move the local copy outside the project, then review again. This keeps your local copy. Never force-add ignored files. If a password was committed, replace it and address the earlier history before pushing.

**Pass when** `npm run gitcheck` succeeds and you personally recognize the staged files. No .dev.vars, production verifier file, active config, database, backup, node_modules, public folder or real export should be tracked. The checker reads the current Git index. It cannot review prior commits for you.

```shell
git commit -m "Prepare CasualQR v1.9.0"
git status --short
```

If Git requests your identity, configure your own commit name and verified GitHub email or private GitHub no-reply address in this repository. Retry the commit. A clean `git status --short` prints nothing.

## 10. Push to your own GitHub account

When you are ready, go to [GitHub's new repository page](https://github.com/new). Name the repository **CasualQR**. I recommend Private for the first release. Leave README, license and .gitignore unchecked because the local directory has its own files. Copy the repository's HTTPS URL. If you have already connected a remote, inspect `git remote -v` first. Never paste an access token into a URL.

Substitute your GitHub username or organization for YOUR-USERNAME. Run the first line only if origin has not already been set. Use Git's browser sign-in or an approved local credential manager if prompted.

```shell
git remote add origin https://github.com/YOUR-USERNAME/CasualQR.git
git remote -v
```

Confirm that origin is yours. Run the push yourself.

```shell
git push -u origin main
git rev-parse HEAD
git ls-remote origin refs/heads/main
```

**Pass when** the two commit hashes agree and the GitHub page shows the project files. If push is rejected, check the selected account, remote, branch and remote history. Do not force-push over existing work. The repository stores your source. A working QR for other people requires the hosted Worker and its database. No auto-deployment or paid CI is configured.

For an independent check after pushing, open another terminal in a new empty parent folder, replace YOUR-USERNAME and use the following. This also verifies the two sample files were included.

```shell
git clone https://github.com/YOUR-USERNAME/CasualQR.git CasualQR-check
cd CasualQR-check
npm run verify
npm run gitcheck
```

Return to your original project for the following steps. Keep its credentials private. The disposable clone has none.

## 11. Configure free hosting and test Wrangler locally

Skip to step 14 if you are updating an existing deployment. For first publication, use your own [Cloudflare dashboard](https://dash.cloudflare.com/), stay on Workers Free and use a workers.dev subdomain. The free target assumes usage inside quotas and no paid add-ons. Check the current plan in your account. Use Windows 11 or another supported development OS for Wrangler. Do not put a secret in GitHub.

Install the deployment tool once in the project. This pins the installed release and creates a lockfile. For a future clone that already includes the pin and lockfile, use `npm ci` in its place.

```shell
npm install --save-dev --save-exact wrangler@latest
npx wrangler --version
npx wrangler login
npx wrangler whoami
```

Check the account shown. If this is a new project with no existing database, run the next command once. It creates a remote database. If prompted about modifying files, choose manual configuration. Use the original database if one already exists.

```shell
npx wrangler d1 create casualqr-db --location apac
```

Copy the database UUID returned by Cloudflare. Replace YOUR-D1-UUID below. The helper creates a private local `wrangler.jsonc` from the tracked template. It refuses to overwrite a file. If the CLI already wrote a config, compare it with `wrangler.example.jsonc` and ensure the single D1 binding is named DB, the migrations folder is migrations, the Worker is casualqr and the database name and ID match your account. The helper expects strict JSON without comments.

If you skipped step 8, first run `npm run accounts -- local` once in a private terminal and save the generated test logins. Then run the following commands.

```shell
npm run configure -- YOUR-D1-UUID
npm run verify
npm run check
npx wrangler d1 migrations apply DB --local
npx wrangler dev
```

Open the local URL Wrangler prints and repeat a small sample import, login, check-in and export. This preview has its own database. Stop the process with Ctrl+C.

**Pass when** the Wrangler preview works with fictional data and the app still reports 1.9.0. Keep the pinned deployment tool in Git. Review the diff and commit it from the original project.

```shell
git add package.json package-lock.json
git diff --cached --stat
npm run gitcheck
git diff --cached
```

Once reviewed, save and push that change.

```shell
git commit -m "Pin Wrangler for reproducible CasualQR deployments"
git push
```

**Cursor prompt 7 · Check hosting readiness**

```prompt
Review wrangler.example.jsonc, package.json, package-lock.json, migrations, tools/preflight.mjs and tools/deploy-config.mjs. Do not open local config, credential files, database files or exports. Check the expected Worker entry, assets, DB binding and version pin. Explain the difference between local and remote D1 and tell me which steps will change Cloudflare. Give me a checklist only. Do not run Wrangler, log in, migrate, publish or change Git.
```

## 12. Publish and rehearse on real phones

For the first deployment only, in a private terminal, create a separate set of production passwords. Store them immediately and give each staff member only their own login. The file holds the verifiers. It cannot recover the original passwords. Confirm that this Worker name and database belong to your project and that the target Worker name is unused for a new project.

```shell
npm run accounts -- production
npm run check:first
npx wrangler deploy --dry-run
```

The configuration checks are local. If they pass, apply the remote schema and deploy. These next commands change your Cloudflare account and make the app available at a public URL. Read each prompt and stop if it names the wrong account, database or Worker.

```shell
npx wrangler d1 migrations apply DB --remote
npx wrangler deploy --secrets-file .secrets.production.json
```

Open the HTTPS workers.dev URL printed by Wrangler. The database should be empty for a fresh installation. The private staff sign-in page can be reached at the root. Only the event QR or copied attendee link should go to participants. Use the **sample** workbook first. Avoid sharing the rehearsal link publicly.

| Device check | Pass condition |
|---|---|
| Staff phone on mobile data | Production login works. The footer and sign-in screen show 1.9.0. |
| Admin phone | Save a practice event, select the worksheet, import five people and open check-in. The buttons and modal fit and scroll. |
| Second phone | Scan the QR. Check-in opens without a staff login. Submit a known registration and verify it after Refresh. |
| Two phones submitting together | Submit different registrations, then repeat one phone. Confirm only the original two orders exist. |
| Co-admin accounts | Verify 2001 and 2002 separately, disable Names and repeat after signing back in. |
| Admin review | A walk-in is red. Approval adds exactly one guest and moves only that person's selections into confirmed quantities. |
| Download | Open the private Excel report and the café CSV on the phone. Compare all quantities. |
| Closure | A page left open cannot submit after closing. A new event has a different QR. |

If possible, rehearse 5 to 10 near-simultaneous arrivals on the venue connection. Look at errors, response times and free usage in Cloudflare. Test a retry after a connection interruption. The local 100-person simulation cannot establish venue performance. Never promise attendance until a staff refresh confirms the submission.

**Pass when** the real mobile workflow works end to end. Record the date, Git commit, Cloudflare version ID, migrations 0001 and 0002, devices and any outstanding issues in your private notes. Resolve failures before sharing a real event link. If the deployed version matches your clean Git commit, you can tag it.

```shell
git status --short
git rev-parse HEAD
git tag -a v1.9.0 -m "CasualQR v1.9.0"
git push origin v1.9.0
```

Create the tag only once, after the checks. A tag identifies the tested code. A tag does not deploy the app.

## 13. Connect Sheets and run event day

**Optional Google Sheets.** Excel works without this step. On the deployed practice event, use Event setup → Connect Google Sheets → Generate read-only token. Create an owner-only [Google Sheet](https://sheets.new). In Extensions → Apps Script, paste `reporting/Code.gs`. Set Script Properties `CASUALQR_URL` to the full Report URL and `CASUALQR_TOKEN` to the private token. Select `startCasualQR`, run and review the Google consent prompt. Confirm the correct event ID and a recent refresh time in Summary. Make one test check-in and compare Attendance, Orders and Order details after refreshing. The default schedule is about five minutes. Use the dashboard for immediate decisions.

The Google report is one-way. It includes full phone numbers, while the optional extra Excel fields stay admin-only inside CasualQR. Keep this Sheet owner-only. Staff should use their restricted dashboards. At the end, run a final refresh and stop the trigger. Use a fresh Sheet and a new token for every event. See reporting/README.md for complete setup and recovery.

**Before the real event**

1. Export the practice event if needed, close it and choose Start new event. Check the name, date and venue. Reconfirm the menu because every new event starts with example options.
2. Export the latest approved list from Luma or use your own Excel sheet. Include one phone per person if possible. Check the participant count and skipped rows. Explain to guests how you will use the data and how to request a correction.
3. Verify the two co-admin permissions. Get a hotspot ready and carry a minimal private paper roster and food tally for outages. Open check-in at the venue. Display the new event QR. A copied link can be forwarded. Check tickets at the door.

**At the café** refresh, review red entries, confirm guests, close check-in if arrivals are finished and compare the confirmed quantities. Hand over only Export totals. During an outage use one manual list and reconcile each entry before ordering. There is no offline submission queue.

**After the event** download the final private workbook, finish the optional Sheet refresh, stop the schedule and sign out. Keep only necessary records. Archived rows stay in D1 until you remove them. Cloud database backups, if needed, should stay encrypted outside the project. Never use an Excel report as a database restore file.

**Pass when** the number of people, number of orders and item quantities have been reconciled separately and the café has no private details.

## 14. Maintain the next release

For a future change, create a branch from an up-to-date main. For example, add an admin correction screen with an audit history. Treat this as a future change. It is outside v1.

```shell
git switch main
git pull --ff-only
git switch -c fix/order-label
```

**Cursor prompt 8 · Fix a specific problem**

```prompt
I am maintaining CasualQR v1.9.0. My observed result is [describe it using fictional data]. I expected [expected result]. Reproduce it with a failing local test first. Explain the root cause and make the smallest code change that fixes it. Preserve staff permissions, one order per phone, excluded holds, selected Excel fields, Google report compatibility and the current architecture. Add a regression test. Run npm run verify and tell me what I must retest manually. Do not change the version, install dependencies, stage, commit, push, deploy or modify private data.
```

Keep `package.json` as the version source. Use a patch for a correction such as 1.1.1, a minor release for a compatible feature such as 1.2.0, and a major release for a breaking change. A new event needs no code update. Use the installed pinned Wrangler and `npm ci` when restoring from the lockfile. Do not update dependencies during check-in.

After the fix, document it in CHANGELOG.md. For a patch, run the following.

```shell
npm version patch --no-git-tag-version
npm run verify
git status --short
```

Verify the staged changes and any new test files. Stage only intended files, including package.json, package-lock.json if present and the generated src/version.js. Run `npm run gitcheck`, inspect `git diff --cached`, commit and merge after the rehearsal. If working with others, use your normal pull request process. Do not push the old release tag onto a new commit.

**Existing deployment.** Restore your own Cloudflare binding on a new computer using `npm run configure -- YOUR_EXISTING_D1_UUID`. Reuse your existing Worker and database. For routine code-only changes, with the correct account selected, use these checks.

```shell
npm run verify
npm run check
npx wrangler whoami
npx wrangler d1 migrations list DB --remote
npx wrangler deploy --dry-run
```

Verify there is no unexpected pending migration. If a future release includes a migration, rehearse it locally and back up D1 before applying it remotely. Use a new numbered migration. Never edit one already applied. Normal updates use the existing STAFF secret.

```shell
npx wrangler deploy
```

Reload staff phones and check the version. Tag only a verified commit. If the new code fails, close check-in if possible, use the paper fallback and consider a known compatible Worker rollback. A Worker rollback can restore old credentials or configuration and does not reverse D1 writes. Verify the database schema and staff access before reopening.

For deliberate credential replacement, run `npm run accounts -- production --rotate` privately, save four new passwords, check with `npm run check:first` and deploy with the secrets file. This replaces every staff login. To immediately disable a co-admin, clear their Team access permissions first.

**Pass when** the running app, package, Git tag and recorded Worker version all refer to your tested release.

## Troubleshooting and references

| What you see | First thing to check |
|---|---|
| npm cannot find package.json | Open the inner CasualQR folder. Use the terminal there. |
| PowerShell refuses npm.ps1 | Choose the Command Prompt profile or use npm.cmd and npx.cmd. |
| Node cannot find node:sqlite | Install a supported Node 24 patch and restart the editor. |
| EADDRINUSE | Stop the earlier terminal with Ctrl+C. Close any older local preview on the same port. |
| Sign-in fails | Check demo, local or production mode. A demo restart creates new passwords. Check the STAFF secret for production. |
| Wrong counts | Check status mapping and rejected rows. Refresh. Confirm you are comparing the same event and count only confirmed choices. |
| Excel file will not open | Save a clean unencrypted .xlsx copy or UTF-8 CSV. Keep only the needed table and values. |
| Old link or version error | Reload the staff page. Copy the current event link again. Check the version in the footer. |
| Cloudflare setup fails | Check supported OS, account, DB UUID, local config, Worker name, migrations, secret and installed Wrangler version. |
| Git check fails | Review git ls-files and git diff --cached --stat. Keep unmodified sample files, move private copies outside and review all prior commits. |

Official documentation for the tools in this guide follows.

- [Cursor desktop changes](https://forum.cursor.com/t/cursor-is-now-grok-build/179623) and [project rules](https://cursor.com/docs/context/rules)
- [Node.js releases](https://nodejs.org/en/download), [Git installation](https://git-scm.com/downloads) and [pushing local code to GitHub](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github)
- [Luma guest CSV](https://help.luma.com/p/download-guest-csv) and [calendar API eligibility](https://help.luma.com/p/luma-api)
- [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) and [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/)
- [Wrangler setup](https://developers.cloudflare.com/workers/wrangler/install-and-update/), [D1 commands](https://developers.cloudflare.com/workers/wrangler/commands/d1/), [deployment commands](https://developers.cloudflare.com/workers/wrangler/commands/workers/), [secrets](https://developers.cloudflare.com/workers/configuration/secrets/) and [asset rules](https://developers.cloudflare.com/workers/static-assets/binding/)
- [Google Apps Script scheduled triggers](https://developers.google.com/apps-script/guides/triggers/installable)
