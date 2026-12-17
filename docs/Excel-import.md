# Using an existing Excel registration list

CasualQR 1.9.0 can read a small .xlsx file or a UTF-8 comma-separated CSV. You can use your current column names. For a practice run, choose sample-registration.xlsx in the project folder. It contains fictional people. Keep real registrations and downloads outside your project.

## Before check-in

1. Sign in as 1001 or 1002. Go to **Event setup**, check the event name, date and venue, and save. Keep check-in closed.
2. Tap **Import Excel or CSV**. Choose a file from your phone or computer. The browser reads it on your device. Choosing the file does not change your database.
3. Choose a visible worksheet. The header row is the row containing labels such as Name and Phone, even if the event title is above it. Check the app's suggestions.
4. Choose the correct fields. For separate first and last names, map each column. For a full name, leave Last name as Already included. Use a phone column when available. If you collect numbers in Excel, format them as text to preserve leading zeros.
5. Check the approval statuses. If your list uses Confirmed or Yes, select those values as appropriate. If every row has already been approved, choose List is already approved. Excel filters and hidden rows do not exclude records. Use an explicit status filter or a file containing only the records you want.
6. Under **Keep extra columns in Excel**, select only necessary fields, such as Registration ID and Team. Look at Saved fields. Admins can see these fields in the new workbook. The extra fields are excluded from co-admin views, the public check-in form and the optional Google report.
7. Check the preview, phone count and skipped count. Fix any errors at the indicated row and select the corrected file again. Confirm replacement and tap **Import**. A successful import replaces the previous list for this event. It does not append rows.
8. Review **Food menu**. The default has three groups of four choices, with a skip option for attendees. An event can use one to three groups with two to eight choices each. The workbook shows one Item column per group in use. Open check-in and show the event QR. The first submission locks both the menu and roster for this event. Closing check-in later does not remove that lock.

### Settings for the included example

| Control | Choose |
|---|---|
| Worksheet and header | Registration, row 3 |
| Name or first name | B, Full name |
| Last name | Already included |
| Registration mobile | C, Mobile number |
| Approval status | D, Approval status |
| Include these statuses | Approved and Going |
| Keep extra columns in Excel | A, Registration ID and E, Team |
| Expected preview | 5 accepted, 3 skipped, 5 phones |

## During the event

Attendees enter their registration name and Bangladesh mobile number. The app standardizes case and spacing in names, plus local and international phone formats. A registered number must match the name. If no number was registered, a unique name can match. Verify the invitation at the door in that case. A registration ID kept in the report is a reference, not an additional check-in field.

Unmatched or ambiguous submissions appear in red in **Attendance → Unlisted**. Look at the ticket. If the person is a legitimate walk-in, an admin can make them a guest. Their selections then move into the confirmed totals. A guest approval leaves the original registrations unchanged. A typo in a submitted name cannot be merged into an existing participant in this version. Check with the organizer before approving a possible duplicate.

In **Orders**, tap a food option to see who picked it. Admins can give a co-admin the Orders and Names permissions in Team access. Repeat submissions with the same phone leave the first order intact.

## Get the updated workbook

Close check-in when arrivals finish. Review any red entries, then tap **Excel** from Attendance or Orders. Download again after any changes. A new private workbook is created from the latest saved data.

| Tab | What to use it for |
|---|---|
| Overview | Compare registration, attendance, guest and unlisted counts. Check the food totals by group. |
| Updated roster | Follow the original row numbers and selected registration fields in their input order. See attendance, the check-in time in Dhaka, the submitted phone, three choices and order status on one line. |
| Attendance | Check everyone together, including registered people still waiting, guests and red unlisted entries. The last column holds the optional email an attendee typed on the form. It appears in this admin workbook only, never in a co-admin view, the café CSV or the Google report. |
| Orders | Read the quantities for each option. Only the Confirmed column should go into the café order. |
| Order details | Filter by food option or person to see each selection. Filter Order status to Confirmed before handing out food. |

**For the café**, choose **Orders → Export totals**. This downloads a separate CSV of quantities without names or phone numbers. The private Excel report contains personal information. Share it only with authorized organizers.

The source file remains unchanged. The new workbook carries over selected values from accepted rows. It does not reproduce source formulas, cell styles, merged headings, filtered views or other worksheets. Formula cells supply their last saved result if available. For IDs with special number formats, dates or important formulas, paste the displayed values into text columns on a copy first. Phone numbers are normalized to local digits. Editing a downloaded report does not change CasualQR.

## Reproduce the example report

Use the sample settings above and the default menu. In local rehearsal, open **Show QR → Copy link** in a private window on the same computer. Submit these fictional examples in order. Skip a group wherever the table shows a dash.

| Name | Mobile | Item 1 | Item 2 | Item 3 | Expected outcome |
|---|---|---|---|---|---|
| Nadia Islam | 01700000048 | Chicken sandwich | Water | Brownie | Present |
| Nadia Islam | +8801700000048 | Veg wrap | Americano | Fruit cup | Retry keeps the first meal |
| Nusrat Jahan | 01700000003 | Veg wrap | Water | Cookie | Present |
| Rafi Ahmed | 01700000005 | Veg wrap | Water | - | CQ-004 present, CQ-003 waiting |
| Tania Noor | 01700000011 | - | Lemonade | Fruit cup | Present |
| Guest Example | 01700000009 | Chicken sandwich | Iced latte | Brownie | Make this person a guest |
| Walk-in Example | 01700000012 | Veg wrap | - | Brownie | Leave on hold |

Refresh the dashboard. Expect four registered attendees present plus one guest. Five people have 13 confirmed selections. Two selections remain on hold. Check that Water has three confirmed and Veg wrap has two confirmed plus one on hold. The exported event ID and timestamps will vary.

## File limits and troubleshooting

- Choose a macro-free, unencrypted .xlsx file or UTF-8 CSV up to 3 MB. Open .xls files in a spreadsheet editor and save a new .xlsx copy. Renaming the extension does not convert the format.
- Use one person per row. The app accepts 1 to 300 approved people, up to 12 selected columns in total and up to 256 characters per selected value. Names are limited to 90 characters. Repeated registered numbers block the import. Distinct numbers can distinguish two identical names.
- A worksheet can have up to 5,000 rows and 256 columns, with a maximum rectangular area of 250,000 cells for Excel. Complex workbooks can hit additional size limits. If needed, copy only the registration table into a smaller file, omit optional columns or save as CSV.
- For compressed Excel files, use a browser that supports raw DEFLATE decompression. If the browser asks for an update and you are already at the venue, use the CSV option.
- If an event has already received a submission, download the current report. For the next event, start a new event and import its fresh registration list. Importing a report cannot restore its old attendance or orders.

## Running or upgrading

See [START-HERE.md](../START-HERE.md) for the practice run, GitHub and hosting. For an existing project, see [Upgrade an existing project](../README.md#upgrade-an-existing-project).
