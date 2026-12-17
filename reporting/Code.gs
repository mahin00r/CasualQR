/**
 * @OnlyCurrentDoc
 *
 * CasualQR private event report. Bind to a new owner-only Google Sheet.
 * No public web app or Google API keys are required. See reporting/README.md.
 */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('CasualQR')
    .addItem('Refresh now', 'refreshCasualQR')
    .addItem('Refresh every 5 minutes', 'startCasualQR')
    .addItem('Refresh every minute', 'doorModeCasualQR')
    .addItem('Stop scheduled refreshes', 'stopCasualQR')
    .addToUi();
}

function startCasualQR() { scheduleCasualQR_(5); }
function doorModeCasualQR() { scheduleCasualQR_(1); }

function stopCasualQR() {
  ScriptApp.getProjectTriggers().forEach(function(trigger) {
    if (trigger.getHandlerFunction() === 'refreshCasualQR') ScriptApp.deleteTrigger(trigger);
  });
}

function scheduleCasualQR_(minutes) {
  refreshCasualQR();
  stopCasualQR();
  ScriptApp.newTrigger('refreshCasualQR').timeBased().everyMinutes(minutes).create();
}

function refreshCasualQR() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another refresh is in progress. Try again in a moment.');
  try {
    const book = SpreadsheetApp.getActiveSpreadsheet();
    if (!book) throw new Error('Run this script from a private Google Sheet.');
    const store = PropertiesService.getScriptProperties();
    const saved = store.getProperties();
    const report = fetchReport_(saved);
    const eventId = String(report.eventId || '');
    if (!eventId || (saved.CQ_EVENT && saved.CQ_EVENT !== eventId)) {
      throw new Error('Different or missing event ID. Use a fresh workbook for each event.');
    }
    // Validate, cross-check counts and construct every output before touching the workbook.
    const pages = reportPages_(report, dhakaTime_(new Date()));
    const tabs = managedTabs_(book, pages, saved, store);
    writePages_(tabs, pages);
    if (!saved.CQ_EVENT) store.setProperty('CQ_EVENT', eventId);
  } finally {
    lock.releaseLock();
  }
}

function fetchReport_(saved) {
  // Accept the full Report URL copied from the dashboard or a saved Worker origin.
  const base = (saved.CASUALQR_URL || '').trim().replace(/\/+$/, '').replace(/\/api\/report$/, '');
  const token = (saved.CASUALQR_TOKEN || '').trim();
  if (!/^https:\/\/[A-Za-z0-9-]+\.[A-Za-z0-9-]+\.workers\.dev$/.test(base) || !/^[a-f0-9]{48}$/.test(token)) {
    throw new Error('Check CASUALQR_URL and CASUALQR_TOKEN in Script Properties.');
  }
  // Never forward this token to a redirect or send it in a URL.
  const response = UrlFetchApp.fetch(base + '/api/report', {
    method: 'get',
    headers: {Authorization: 'Bearer ' + token, Accept: 'application/json'},
    followRedirects: false, muteHttpExceptions: true
  });
  const status = response.getResponseCode();
  if (status !== 200) throw new Error('CasualQR returned HTTP ' + status + '. Check your URL and token.');
  try {
    return JSON.parse(response.getContentText());
  } catch (_) {
    throw new Error('Expected a JSON event report. Check the Worker URL.');
  }
}

function dhakaTime_(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error('Invalid report time.');
  return Utilities.formatDate(date, 'Asia/Dhaka', 'yyyy-MM-dd HH:mm:ss');
}

// Plain text columns preserve phone zeros. Also neutralize spreadsheet formula prefixes.
function safeCell_(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  const s = String(v);
  return /^[\s\u0000-\u001f]*[=+@'\-]/.test(s) ? "'" + s : s;
}

function reportPages_(d, syncedAt) {
  function requireValid(ok) {
    if (!ok) throw new Error('Unexpected event data or totals. Check the server version and retry.');
  }
  // An event has one to three food questions with two to eight options each.
  const matrix = v => Array.isArray(v) && v.length >= 1 && v.length <= 3 &&
    v.every(g => Array.isArray(g) && g.length >= 2 && g.length <= 8);
  // The read-only endpoint returns the deployed app version. Compatible code updates
  // do not require changing a version number in each spreadsheet.
  const release = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
  requireValid(d && typeof d.version === 'string' && release.test(d.version) &&
    d.name && d.generatedAt && typeof d.open === 'boolean' &&
    typeof d.date === 'string' && typeof d.venue === 'string' && matrix(d.menu) &&
    d.menu.every(g => new Set(g).size === g.length && g.every(s => typeof s === 'string' && s)) &&
    d.totals && matrix(d.totals.items) && d.totals.items.length === d.menu.length &&
    d.totals.items.every((g, i) => g.length === d.menu[i].length) &&
    Array.isArray(d.rows) && d.rows.length <= 500);

  // Optional question names, such as Coffee 1. Without them the groups are Item 1 to 3.
  const names = ['Item 1', 'Item 2', 'Item 3'];
  if (d.labels !== undefined) {
    requireValid(Array.isArray(d.labels) && d.labels.length === d.menu.length &&
      d.labels.every(s => typeof s === 'string' && s && s.length <= 30) && new Set(d.labels).size === d.labels.length);
    d.labels.forEach((s, i) => { names[i] = s; });
  }
  // Optional staff changes to the quantity to order, one whole number per option.
  const change = d.menu.map(g => g.map(() => 0));
  if (d.adjust !== undefined) {
    requireValid(Array.isArray(d.adjust) && d.adjust.length === d.menu.length &&
      d.adjust.every((g, i) => Array.isArray(g) && g.length === d.menu[i].length &&
        g.every(n => Number.isInteger(n) && n >= -999 && n <= 999)));
    d.adjust.forEach((g, i) => g.forEach((n, j) => { change[i][j] = n; }));
  }
  const attendance = [['ID', 'Name', 'Registration phone', 'List', 'Attendance', 'Dhaka time',
    'Check-in phone', names[0], names[1], names[2], 'Review']];
  const orders = [['Group', 'Option', 'Confirmed', 'Held', 'Changed by staff', 'Final to order']];
  const details = [['Group', 'Option', 'Name', 'ID', 'List', 'Order status', 'Dhaka time']];
  const counts = d.menu.map(g => g.map(() => 0));
  const held = d.menu.map(g => g.map(() => 0));
  const seen = new Set();
  let participants = 0, present = 0, guests = 0, unlisted = 0, meals = 0, pending = 0;
  d.rows.forEach(function(r) {
    requireValid(Array.isArray(r) && r.length === 11 && r.every(v => typeof v === 'string') &&
      r[0] && !seen.has(r[0]) && r[1] && ['Participant', 'Guest', 'Unlisted'].includes(r[3]));
    seen.add(r[0]);
    const review = r[3] === 'Unlisted';
    const confirmed = !review && r[4] === 'Present';
    if (r[3] === 'Participant') participants++;
    if (confirmed && r[3] === 'Participant') present++;
    if (confirmed && r[3] === 'Guest') guests++;
    if (review) unlisted++;
    const entry = r.slice();
    if (!entry[4]) entry[4] = review ? 'Review' : 'Waiting';
    attendance.push(entry);
    // A choice can only sit in a column that belongs to one of this event's questions.
    for (let i = d.menu.length; i < 3; i++) requireValid(!r[7 + i]);
    if (!confirmed && !review) return;
    let ordered = false;
    for (let i = 0; i < d.menu.length; i++) {
      const choice = r[7 + i];
      if (!choice) continue;
      const index = d.menu[i].indexOf(choice);
      requireValid(index >= 0);
      (review ? held : counts)[i][index]++;
      details.push([names[i], choice, r[1], r[0], r[3], review ? 'Held' : 'Confirmed', r[5]]);
      ordered = true;
    }
    if (ordered && review) pending++;
    if (ordered && confirmed) meals++;
  });
  requireValid(d.totals.count === meals && d.totals.hold === pending);
  d.menu.forEach((group, i) => group.forEach((item, j) => {
    requireValid(d.totals.items[i][j] === counts[i][j]);
    // The quantity to order is the confirmed count plus the staff change, never below zero.
    requireValid(counts[i][j] + change[i][j] >= 0);
    orders.push([names[i], item, counts[i][j], held[i][j], change[i][j], counts[i][j] + change[i][j]]);
  }));
  const sorted = [details[0]].concat(details.slice(1).sort((a, b) =>
    a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]) || a[5].localeCompare(b[5]) || a[2].localeCompare(b[2])));
  const summary = [
    ['CasualQR', 'Event report'],
    ['Last successful refresh in Dhaka', syncedAt],
    ['Report generated in Dhaka', dhakaTime_(d.generatedAt)],
    ['Event', d.name], ['Event ID', String(d.eventId)], ['Date', d.date], ['Venue', d.venue],
    ['Check-in', d.open ? 'Open' : 'Closed'], ['App version', String(d.version)],
    ['Registered participants', participants], ['Participants present', present],
    ['Participants waiting', participants - present], ['Approved guests present', guests],
    ['Total present', present + guests], ['Unlisted for review', unlisted],
    ['People with confirmed food', meals], ['People with held food', pending]
  ];
  return [
    {title: 'Summary', rows: summary, widths: [165, 185]},
    {title: 'Attendance', rows: attendance, widths: [100, 210, 165, 125, 120, 172, 160, 170, 170, 170, 185], flag: '=$D2="Unlisted"'},
    {title: 'Orders', rows: orders, widths: [115, 245, 115, 100, 140, 130]},
    {title: 'Order details', rows: sorted, widths: [115, 220, 210, 100, 125, 115, 172], flag: '=$F2="Held"'}
  ];
}

function managedTabs_(book, pages, saved, store) {
  if (saved.CQ_TABS) {
    const ids = JSON.parse(saved.CQ_TABS);
    return pages.map(function(page, i) {
      const tab = book.getSheetByName(page.title);
      if (!tab || ids[i] !== tab.getSheetId()) throw new Error('A managed tab was removed or renamed. Restore it before refreshing.');
      return tab;
    });
  }
  const original = book.getSheets();
  if (original.length !== 1 || original[0].getLastRow() > 0) throw new Error('Start with a new blank spreadsheet.');
  const tabs = pages.map(function(page, i) {
    const tab = i === 0 ? original[0].setName(page.title) : book.insertSheet(page.title);
    const n = page.widths.length;
    const size = page.title === 'Order details' ? 1501 : 501;
    if (tab.getMaxRows() < size) tab.insertRowsAfter(tab.getMaxRows(), size - tab.getMaxRows());
    tab.setFrozenRows(1);
    if (page.title !== 'Summary') tab.setFrozenColumns(1);
    page.widths.forEach((width, j) => tab.setColumnWidth(j + 1, width));
    tab.getRange(1, 1, size, n).setNumberFormat('@').setWrap(true).setVerticalAlignment('middle');
    tab.getRange(1, 1, 1, n).setBackground('#193c39').setFontColor('#ffffff').setFontWeight('bold');
    tab.setRowHeight(1, 34);
    if (page.title === 'Summary') {
      tab.getRange('A2:A17').setBackground('#e7f3ee').setFontWeight('bold');
      tab.getRange('B10:B17').setNumberFormat('0');
    }
    // Up to three questions of eight options, four number columns.
    if (page.title === 'Orders') tab.getRange('C2:F25').setNumberFormat('0');
    if (page.flag) {
      const rule = SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(page.flag)
        .setBackground('#ffe4e6').setFontColor('#9a1b2b').setRanges([tab.getRange(2, 1, size - 1, n)]).build();
      tab.setConditionalFormatRules([rule]);
    }
    return tab;
  });
  store.setProperty('CQ_TABS', JSON.stringify(tabs.map(t => t.getSheetId())));
  return tabs;
}

function writePages_(tabs, pages) {
  // One rectangular write per tab, with blank padding to remove stale entries.
  // Snapshot the old data in memory. If a write fails, try to restore all touched ranges.
  const changes = pages.map(function(page, i) {
    const width = page.widths.length;
    const height = Math.max(tabs[i].getLastRow(), page.rows.length);
    const range = tabs[i].getRange(1, 1, height, width);
    const old = range.getValues();
    const next = page.rows.map(r => r.map(safeCell_));
    while (next.length < height) next.push(Array(width).fill(''));
    return {range, old, next};
  });
  const touched = [];
  try {
    for (const change of changes.reverse()) {
      touched.push(change);
      change.range.setValues(change.next);
    }
    SpreadsheetApp.flush();
  } catch (_) {
    for (const change of touched) {
      try { change.range.setValues(change.old.map(r => r.map(safeCell_))); } catch (_) {}
    }
    SpreadsheetApp.flush();
    throw new Error('Sheet write failed. Refresh again and verify totals before using this report.');
  }
}
