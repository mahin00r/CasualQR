# CasualQR release log

## 1.9.0 · Remove and flag people, and a site logo

- Admins can tick people on the Attendance list and remove them, after a confirmation that names who will go. A walk-in or guest leaves the list. A person from the imported list stays on it and goes back to waiting. The answers leave the order totals and the phone can submit again. A copy of every removed answer is kept in a separate table with who removed it and when. It is not shown in the dashboard or any export.
- Every staff member with the attendance list can flag or unflag a person with the flag button. Flagged rows are highlighted, the status filter has Flagged, and the private workbook has a Flag column.
- A quantity change made with minus can no longer exceed the count after responses are removed.
- The site now has a logo for the browser tab and the phone home screen, drawn by the build with no image files in the project.
- New migration 0004 adds the flag column and the removed table. It is additive. Apply it before deploying this release.

## 1.8.0 · Google Sheet shows question names and final quantities

- The read-only report now carries the question names and the staff changes to quantities. With the Code.gs from this release, the Orders tab in the sheet has Changed by staff and Final to order, and the groups use names such as Coffee 1. The optional email and extra registration columns are still never sent.
- Paste this release's Code.gs when you set up a sheet. A sheet still running the older script keeps working and shows counted quantities under Item 1 to 3. No migration.

## 1.7.0 · Final quantities with minus and plus, and a print sheet

- Orders shows the quantity to order for each option with minus and plus buttons. A change is saved on the server, so all staff see the same final number. It is added on top of the counted responses, which are never altered, and the final quantity cannot go below zero. Each change records who made it.
- Admins can always change quantities. A co-admin needs the new permission Change final order quantities in Team access, which requires order access. New events give it to co-admin 1. Events created before 1.7.0 give it to no co-admin until an admin ticks it.
- Added Print or save PDF on Orders. The phone's print screen shows only the event, the time and the final quantities, and can save them as a PDF. Export totals and the private workbook now carry the final quantity. The workbook also shows the counted number and the change.
- The Google Sheets report is unchanged and shows counted quantities only.
- New migration 0003 adds the adjustments table. It is additive. Apply it before deploying this release.

## 1.6.0 · Must-choose questions and your own short link

- A food question can be marked Everyone must choose. It then has no Skip, nothing is preselected, and the server refuses an answer without a choice for it. Tick it in Food menu or give `required` in the event file.
- An event can carry the organizer's own short link, for example tinyurl.com/name, set in Event setup or as `shortUrl` in the event file. Show QR and the printed poster show it for typing. The QR itself always holds the full link, so scanning never depends on another service. The link must be a plain https address with one short path part. A short link made elsewhere keeps pointing where it was made to point, so make a new one for each event. No migration.

## 1.5.0 · Skip first

- A food question can show Skip as its first choice instead of its last, for example a second coffee that most people decline. Tick Show Skip as the first choice in Food menu, or give `skipFirst` in the event file. Skip stays preselected and is never counted. Totals and exports are unchanged. No migration.

## 1.4.0 · Short link and a visible QR

- Fixed the QR in the Show QR window. The page style for line icons set fill:none on every svg, so the code's squares were invisible there since 0.1.0. The squares now carry their own colour. Saved QR files and posters were not affected.
- Added a short link, the site address plus /j/ and the first eight characters of the event token. It redirects to the same public form, works only for the current event, and is limited per network. Show QR displays it with a Copy short link button, and the printed poster uses it for people who cannot scan. The QR itself still holds the full link.
- Added node tools/event.mjs --current to make the link file, QR images and poster again for the event that is already live. It only reads the database.
- The Wrangler template now sends /j/* to the Worker. Add it to run_worker_first in an existing local wrangler.jsonc. No migration.

## 1.3.1 · Staff sign-in works in the browser

- Fixed the staff sign-in form. Its Staff ID field is named id, and in a browser that makes form.id return the field, so the submit handler never recognised the sign-in form and Open dashboard did nothing. The handler now reads the id attribute. The fault was present since 0.1.0 because sign-in was only tested through the API. A browser-like regression test covers it.
- No migration. Deploy with plain npx wrangler deploy.

## 1.3.0 · Question names

- A food question can have its own name, such as Main dish or Coffee 1. Admins type it in Food menu, or give `labels` in the event file. The name appears on the attendee form, in Orders, in the private Excel workbook and in the café CSV. Without names the questions stay Item 1 to 3, and the café CSV keeps its item numbers.
- The Google Sheets report keeps Item 1 to 3 and needs no change.
- Per-version preview addresses are now off in the Wrangler template, so only the main workers.dev address serves the app. No migration.

## 1.2.1 · Always https

- A workers.dev site also answers on plain http. The page now moves itself to https before any form appears, the API refuses http requests on a deployed site before reading a name, phone, password or token, and every response asks the browser to keep using https for a year. The rehearsal server on this computer still uses http on 127.0.0.1.
- No migration. Deploy with plain npx wrangler deploy. Open pages reload once because the version changed.

## 1.2.0 · Open form, flexible menu and live dashboard

- Added an open form setting for each event. Anyone with the link can respond without an approved list, and each response counts at once as a confirmed guest. Events with an imported list work as before, and their unlisted arrivals stay on hold.
- Added an optional email on the public form. Admins see it in the dashboard and the private Excel workbook. Co-admins, the public form, the café CSV and the Google Sheets report never receive it.
- The food menu now takes one to three questions with two to eight options each. The editor uses one option per line. Excel, the café CSV and the Sheets connector follow the questions in use.
- Attendance and Orders refresh on their own every 20 seconds while the tab is visible. Refresh still works on demand.
- Added npm run event to create the next event from a small JSON file. It refuses while check-in is open, keeps staff permissions, and writes the attendee link, a QR as PNG and SVG and a printable poster into the ignored exports folder with the bundled encoder.
- Staff passwords from the setup tool are now ten random characters without look-alikes, easier to type on a phone. Existing 32-character passwords keep working. Human-chosen passwords are still refused.
- New migration 0002 adds the email column. It is additive, so apply it before deploying this release. If you use the Sheets connector with a menu other than three groups of four, paste the updated Code.gs.

## 1.1.0 · Mobile rehearsal and permanent link checks

- Added npm run share for a temporary HTTPS rehearsal with five preloaded fictional registrations, separate staff and attendee destinations and a private local QR display.
- Added native attendee link sharing when supported, clipboard fallback and distinct warnings for computer-only and temporary practice links.
- Added a signed-out permanent Worker check, QR and tunnel tests, and the mobile Cursor deployment guide. No new migration, real credentials or cloud account is included.
- The network tunnel is an optional external tool. Production remains a Cloudflare Worker plus D1.

## 1.0.0 · Community event release

- Bundled the dual-admin and restricted co-admin workflows, Excel and Luma CSV import, event-specific QR, guest review, menus, order details, café quantities and optional Google Sheet.
- Added a disposable practice mode, a seven-step local HTTP test, and checks for mismatched versions, deployment inputs and tracked private files.
- Added confirmed headcount including guests and separate quantities on hold for each food option.
- Added a local Wrangler setup template and separate first-deploy and update checks. The public build rejects unexpected files.
- Added a guided Cursor rehearsal, safe GitHub steps and a phone checklist. The schema remains at migration 0001.

## 0.2.0 · Excel registration and reporting

- Added an Excel and CSV import preview with worksheet, header row, name, phone, approval values and optional source columns.
- Added row numbers for invalid records, duplicate phone checks and review of ambiguous names.
- Added Updated roster with attendance and food choices per accepted registration. Overview now lists item group totals. Older events can still use the previous four reports.
- Added a fictional Excel workbook, import tests and a complete local import, check-in and export test.
- This release uses migration 0001. No new dependency or credential is required.

## 0.1.0 · Pilot

- Added four staff logins, revocable co-admin permissions and a mobile event desk.
- Added filtered Luma import, event QR codes, attendance review, guest approval and event rollover.
- Added counts and named orders, private Excel export, café totals and optional Google Sheets refresh.
- Added a local SQLite rehearsal server, D1 migration 0001 and browser version checks.

Local verification is described in README.md. No Worker deployment ID has been assigned here.

## Release record template

| Git tag | Worker version ID | D1 migration | Verified on phones | Sheet verified | Notes |
|---|---|---|---|---|---|
| v1.3.0 | Pending | 0002 | Pending | Pending | Check the question names on the form and in Orders |
| v1.2.1 | Pending | 0002 | Pending | Pending | Confirm an http link moves to https on a phone |
| v1.2.0 | Pending | 0002 | Pending | Pending | Apply migration 0002 first. Rehearse an open form on two phones |
| v1.1.0 | Pending | 0001 | Pending | Pending | Rehearse with two physical phones |
| v1.0.0 | Pending | 0001 | Pending | Pending | Record the tested deployment privately |
| v0.2.0 | Pending | 0001 | Pending | Pending | Rehearse an Excel upload and download |
| v0.1.0 | Pending | 0001 | Pending | Pending | Record only after your rehearsal |
