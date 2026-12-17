# CasualQR developer reference

For mobile use, see [Cursor and mobile deployment](../CasualQR-Cursor-Deploy.md). For a desktop rehearsal, start with [the guided rehearsal and eight prompts](../START-HERE.md). This file is for understanding the code or learning by rebuilding a separate copy.

The source is a reference you can run and modify. If you want to learn by rebuilding it, create a second empty private folder next to this project, copy only this guide and the project rule into that folder and build one milestone at a time. Compare your implementation to the running reference at each checkpoint. Do not try to replace all of the code in one conversation.

## Working method

Open the folder containing package.json. Read README.md first. Use the integrated terminal for builds and tests. Run credential generation yourself in a separate private terminal and do not paste its output into an AI chat. Use Git locally. GitHub is optional. Keep real guest exports outside both folders.

Start Cursor with the following prompt.

> Act as my senior engineering mentor for CasualQR. I am building and maintaining the code myself. Read the project instructions and any existing files. Show me the exact files and request path for one check-in. Explain what each file does and what data reaches the server. Give me the smallest sensible next step. Ask before changing code, adding a dependency or running a command that changes remote data. Use fictional data only.

When comfortable, choose a milestone below. The first seven describe the functionality already present in this starter. For the existing project, replace "build" with "review and test" so Cursor does not rebuild a working feature.

| Step | Prompt to give Cursor | You can move on when |
|---|---|---|
| 1. Project | Build a mobile-first HTML, CSS and vanilla JavaScript app with a single same-origin Worker API, one D1 binding named DB and a local Node 24 SQLite adapter. Keep the staff sign-in at / and the attendee form at /?event=token. Set up a versioned build and node:test. | You can open a local staff sign-in on a narrow screen and run the tests. |
| 2. Login | Implement fixed IDs 1001, 1002, 2001 and 2002 with system-generated random passwords. Keep only one-way verifiers in the environment, opaque session cookies, expiry, throttling, logout, origin checks and server-side permission checks. Never generate a real password in chat. | A co-admin cannot use the approval API. A revoked session cannot read data. |
| 3. Event | Build one current event with ID, title, date, venue, open state, random QR token and revision. Support one to three food groups with two to eight distinct editable choices each, and an open form setting for events without an approved list. Lock roster and menu after the first submission. Prevent stale edits. | Two admins cannot overwrite each other's changes. The old event QR stops working after rollover. |
| 4. Roster | Read a small Excel workbook or Luma CSV in the browser. Choose the sheet, header, name, phone, approval values and optional fields. Validate the preview before replacing the roster. Send only the chosen fields of accepted rows. Preserve the source row numbers. | The sample file yields five approved, three skipped. Matching names stay separate. Duplicate registered phones fail visibly. |
| 5. QR | Generate a QR locally. Collect mandatory name and mobile with three optional food groups. Normalize BD phone formats and Bengali digits. Match name and phone where available. Send doubtful arrivals to review. Protect writes with a unique event and phone index and conditional updates. | A retry never adds food twice. Unlisted names appear in red. No roster leaks in success or error responses. |
| 6. Staff | Build mobile Attendance, Orders, Event setup, Food menu and Team access screens. Restrict actions per role on the server. Show counts by choice. Tap a choice to see only approved names, attendee IDs and list type when allowed. | A confirmed guest increases counts once. Totals-only users receive no names, phone numbers or roster. |
| 7. Reporting | Build an Excel export for admins with Overview, Updated roster, Attendance, Orders and Order details. Skip Updated roster for older events without source fields. Include a totals-only CSV for the café. Add an optional scoped read-only report and a Google Sheets trigger. Validate totals, preserve phone text, mark held rows, show last successful refresh. | The full workbook, sheet and dashboard agree for the same event and time. Staff cannot change app data by editing a report. |
| 8. Release | Review the diff and migrations. Run all local tests. Give me a checklist for a production rehearsal, deployment and rollback. Never deploy or generate live secrets yourself. | You have personally verified the phone workflow and restored a previous compatible release on test data. |

## Development map

| File or folder | Responsibility |
|---|---|
| src/client.js, actions.js, style.css | Mobile staff dashboard, forms, dialogs, order details, QR and downloads |
| src/live.js | Fetch, build version header and initial route |
| src/worker.js | Public and staff HTTP endpoints, sessions, authorization, conditional writes and exports |
| src/logic.js, src/validation.js | Phone formatting, matching, menu rules, order counts, filtering data by role |
| src/csv.js | Luma CSV parsing and café CSV escaping |
| src/xlsx-reader.js | Read values from small Excel files in the browser |
| src/roster.js | Map fields, select statuses, preview and confirm the list |
| docs/Excel-import.md | Example import and output checks |
| src/excel.js | Browser-generated Excel report. No Excel software runs on the server |
| src/QRCode, THIRD-PARTY.txt | Bundled QR encoder and license |
| migrations/ | Numbered schema changes in order |
| tools/db.mjs, local.mjs | Local database and development server |
| tools/accounts.mjs | Creates local or production staff credentials |
| tools/share.mjs, mobile.mjs, serve.mjs, launch-card.mjs | Public practice tunnel, independent in-memory event, origin checks and local QR card |
| tools/check-live.mjs | Signed-out permanent deployment check |
| tools/smoke.mjs | Temporary HTTP server test with synthetic data |
| tools/gitcheck.mjs | Checks the staged Git index, including sample integrity |
| tools/configure.mjs, tools/preflight.mjs | Create local config and check the release |
| tools/build.mjs | Builds browser assets and embeds the version in client and server |
| reporting/ | Optional private Google Sheets connector and its test suite |
| tests/ | Matching, permissions, race conditions, reports and simulated API tests |

## How to change a feature without breaking an event

1. Start a local branch, for example `git switch -c feature/order-handoff`. Open a fresh Cursor chat for the one change.
2. Describe how staff should use it. For example, "Add a collected flag for each person's food order. Both admins can toggle it. Add a separate co-admin permission. Do not change quantities when food is collected."
3. Ask for a plan, data fields, permission changes and test cases. Review the plan first.
4. Make the change in a small diff. Add at least one success test and one denied case. For a database change, use migrations/0002_description.sql. Keep old columns usable until the previous app can safely be retired.
5. Run `npm run verify` and `npm start`. Rehearse with sample-registration.xlsx and the sample CSV. If a test fails, paste the failure and omit IDs, keys, real phones, event URLs and raw report responses.
6. Review `git diff`, `git status --short` and staged files. Update the release number, record the change in CHANGELOG.md, follow the release instructions and tag only a tested release.

## Recommended backlog

1. Admin correction flow for a misspelt name or a wrong item, with an audit record and a before-and-after total.
2. A close-orders switch independent of attendance, then an optional served indicator.
3. Bangla and English text for the public form.
4. Archive search and controlled data removal. For now, D1 holds archived events and the dashboard shows only the current event.
5. Assess automated Luma sync only if the manual export becomes inconvenient and a paid plan is acceptable. Never automate sign-ins or scrape a guest dashboard.

For a first event, measure time to check in, number of exceptions, duplicate retries and differences between the final food order and the app. Fix the largest real issue before adding new features.
