# CasualQR · Private Google Sheets report

Use this option if you want a spreadsheet that refreshes itself while people arrive. CasualQR keeps the event records in Cloudflare D1. The spreadsheet reads a copy of one event. Staff can continue using the mobile dashboard if Google is slow or the refresh fails. Changes made in the spreadsheet never update CasualQR.

For an Excel copy on demand, use the administrator's Excel export inside CasualQR. You can skip Google setup if that is enough. A downloaded workbook is a snapshot.

## One-time setup for each event

Use a computer for this initial connection. You can then monitor the report from the Sheets app and run the event from your phone.

1. Confirm your CasualQR production Worker is deployed. In the admin dashboard, confirm the active event and open **Event setup → Connect Google Sheets → Generate read-only token**. Keep this dialog open until you copy its two values. Generating another token immediately invalidates the previous one. Confirm the Worker address belongs to you. The token grants access to names and phone numbers. Keep it out of screenshots, source files, QR codes, Git and AI conversations.
2. Open [a blank Google Sheet](https://sheets.new) from your own Google account. Keep it private and name the file for this event. Start with **one empty tab**. Keep any previous reports separate.
3. Open **Extensions → Apps Script**. Replace the default Code.gs text with the complete contents of the Code.gs file in this reporting folder and save. This is a bound script. It needs no web deployment, no Google service account and no advanced Sheets service.
4. In the script editor, open **Project Settings → Script Properties**. Add the two properties below and save them. Do not put the token in a cell.

| Property | Value |
|---|---|
| CASUALQR_URL | Use **Copy URL** to paste the entire **Report URL**, including `/api/report`. For example, `https://casualqr.your-account.workers.dev/api/report`. A previously saved Worker origin also works. |
| CASUALQR_TOKEN | Use **Copy token** to paste the **Read-only token**. It contains 48 lowercase hexadecimal characters. Leave out quotes and the Bearer prefix. |

The connector accepts your deployed HTTPS `workers.dev` address. Localhost, the attendee QR link, custom domains and URLs with query parameters are rejected.

5. Return to **Editor**. Select **startCasualQR** and click **Run**. Review and approve access if you trust the script. It needs to update this spreadsheet, fetch its report over HTTPS and manage its scheduled trigger. If Google prompts for consent, confirm that the execution completes after consent. Run again if necessary.
6. Refresh the spreadsheet. Verify the event ID, name and last successful refresh on **Summary**. Confirm a test check-in changes both the dashboard and the report after a refresh. You can run **CasualQR → Refresh now** in the desktop spreadsheet.
7. The first successful run schedules a refresh roughly every five minutes. On event day you can switch to **CasualQR → Refresh every minute** on desktop before leaving for the venue. The mobile dashboard remains the fastest way to see current counts. Scheduled updates can be delayed by Apps Script quotas.

Use a fresh workbook and a different event token for your next event. The connector pins the initial event ID and managed tab IDs. Rotating a token for the same event only requires replacing CASUALQR_TOKEN and refreshing.

## Read the report

| Tab | What to check |
|---|---|
| Summary | Event details, version, refresh time in Dhaka, attendance, approved guests and held food orders. |
| Attendance | Registered and check-in phones as text, attendance, time, three choices and review reason. Unlisted entries are red. |
| Orders | For every choice on the event menu: confirmed quantity, held quantity, any change staff made with minus and plus in the app, and the final quantity to order. Give the café the Final to order column. |
| Order details | One row per selected option, sorted by item and choice. Find a choice to see everyone who ordered it. Held rows appear in red. |

One person choosing three items counts as one person with an order and three selections. Skips have no detail row. A guest approval moves their choices into confirmed totals on the next refresh.

Keep the workbook owner-only. Its full report includes phone numbers. Editors can also access the bound project and its Script Properties. Give co-admins the appropriate dashboard permissions instead. Use the app for corrections and approvals. Renaming tabs, adding formulas or typing notes into managed cells may prevent refreshes or result in overwritten edits.

## After the event

Close check-in, finish guest approvals and confirm the final order in the app. On desktop, click **CasualQR → Refresh now**, compare totals with the app, then **CasualQR → Stop scheduled refreshes**. Remove CASUALQR_TOKEN from Script Properties. To invalidate that token, generate a replacement in CasualQR and discard it, or start the next event after exporting the current report. Stopping refreshes alone does not invalidate the token. Remove copies and personal information when no longer needed.

For an Excel copy from Sheets use **File → Download → Microsoft Excel (.xlsx)**. The Google Apps Script stays in the private Google Sheet. The Excel file contains private event records and reflects the latest successful refresh only.

## If numbers disagree

- Look at the refresh timestamp on Summary. Check the current phone dashboard before sending a food order.
- In **Extensions → Apps Script → Executions**, inspect the latest execution. HTTP 401 means the Worker did not receive a properly formatted bearer token. For 404 check the Report URL and whether the token was replaced or the event archived. For a temporary network or quota error retry later.
- This connector validates the report and independently checks confirmed quantities before writing. A fetch or validation failure leaves the existing tables untouched. Each tab is replaced in one range write and the summary is written last. If a write fails the script attempts to restore the previous data. The four tabs do not update as a single transaction. If interrupted, refresh again and reconcile with the app or use Sheets version history.
- Compare **Summary → App version** with the dashboard after deployment. The report displays the deployed Worker version and validates its release label and data structure. Compatible releases require no manual version setting in Sheets. If the report format changes, review the release notes and update Code.gs when instructed. If a managed tab was deleted, restore the workbook or set up a fresh blank spreadsheet. Use no real guest data when testing changes.

## Developer verification

From the CasualQR project folder, run `node --test reporting/report.test.mjs`. The tests exercise the report parser, order accounting, text handling, request settings and simulated recovery. They do not authorize a Google account or prove that the scheduled trigger works. Verify with a test event before using a real roster.

Google references: [Bound scripts](https://developers.google.com/apps-script/guides/bound), [clock triggers](https://developers.google.com/apps-script/reference/script/clock-trigger-builder), [UrlFetchApp](https://developers.google.com/apps-script/reference/url-fetch/url-fetch-app), [Apps Script quotas](https://developers.google.com/apps-script/guides/services/quotas), and [Excel downloads](https://support.google.com/a/users/answer/9331167?hl=en).
