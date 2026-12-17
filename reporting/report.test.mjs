import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { VERSION } from '../src/version.js';

const ctx = {
  Utilities: { formatDate: d => d.toISOString() },
  SpreadsheetApp: { flush() {} }
};
runInNewContext(readFileSync(new URL('Code.gs', import.meta.url), 'utf8'), ctx);
const menu = [['Roll', 'Wrap', 'Toast', 'Soup'], ['Tea', 'Coffee', 'Water', 'Juice'], ['Cake', 'Pear', 'Mango', 'Apple']];
const report = {
  eventId: 'DEMO', name: 'Rehearsal', venue: 'Dhaka', date: '2026-12-17', open: true, version: VERSION,
  generatedAt: '2026-12-17T12:00:00Z', menu,
  rows: [
    ['1', 'Example A', '01700000001', 'Participant', 'Present', '18:00', '01700000001', 'Roll', 'Coffee', '', ''],
    ['2', 'Example B', '', 'Guest', 'Present', '18:01', '01700000002', 'Roll', '', '', ''],
    ['3', 'Example C', '', 'Unlisted', 'Review', '18:02', '01700000003', 'Wrap', 'Coffee', '', 'Name not found'],
    ['4', 'Example D', '', 'Participant', '', '', '', '', '', '', '']
  ],
  totals: { count: 2, hold: 1, items: [[2,0,0,0], [0,1,0,0], [0,0,0,0]] }
};

test('Confirmed and held counts agree with named choices and skip empty choices', () => {
  const [summary, roster, orders, details] = ctx.reportPages_(report, '18:05');
  assert.equal(summary.rows[14][1], 1);
  assert.equal(roster.rows[4][4], 'Waiting');
  assert.equal(orders.rows.length, 13);
  assert.equal(orders.rows[1][2], 2);
  assert.equal(orders.rows[2][3], 1);
  assert.equal(details.rows.length, 6);
  assert.equal(details.rows.filter(r => r[2] === 'Example C' && r[5] === 'Held').length, 2);
});

test('Bad totals, malformed reports and unsafe formula prefixes', () => {
  const d = structuredClone(report);
  d.totals.items[0][0]++;
  assert.throws(() => ctx.reportPages_(d, '18:05'));
  assert.throws(() => ctx.reportPages_({...report, rows: [['bad']]}, '18:05'));
  assert.equal(ctx.safeCell_('=5+6'), "'=5+6");
  assert.equal(ctx.safeCell_('01700000001'), '01700000001');
});

test('One or two food questions of two to eight options are counted, other shapes are refused', () => {
  const one = {
    ...report, menu: [['Biryani', 'Tehari', 'Khichuri']],
    rows: [
      ['1', 'Example A', '', 'Guest', 'Present', '18:00', '01700000001', 'Tehari', '', '', ''],
      ['2', 'Example B', '', 'Guest', 'Present', '18:01', '01700000002', '', '', '', ''],
      ['3', 'Example C', '', 'Unlisted', 'Review', '18:02', '01700000003', 'Biryani', '', '', 'Name not found']
    ],
    totals: { count: 1, hold: 1, items: [[0, 1, 0]] }
  };
  const [summary, roster, orders, details] = ctx.reportPages_(one, '18:05');
  assert.equal(JSON.stringify(orders.rows), JSON.stringify([['Group', 'Option', 'Confirmed', 'Held', 'Changed by staff', 'Final to order'],
    ['Item 1', 'Biryani', 0, 1, 0, 0], ['Item 1', 'Tehari', 1, 0, 0, 1], ['Item 1', 'Khichuri', 0, 0, 0, 0]]));
  // Question names and staff changes from the app: the sheet shows the same final quantity as Orders.
  const named = {...structuredClone(one), labels: ['Main dish'], adjust: [[2, -1, 0]]};
  const [, people, final, lines] = ctx.reportPages_(named, '18:05');
  assert.equal(JSON.stringify(final.rows.slice(1)), JSON.stringify([['Main dish', 'Biryani', 0, 1, 2, 2], ['Main dish', 'Tehari', 1, 0, -1, 0], ['Main dish', 'Khichuri', 0, 0, 0, 0]]));
  assert.equal(JSON.stringify(people.rows[0].slice(7)), JSON.stringify(['Main dish', 'Item 2', 'Item 3', 'Review']));
  assert.ok(lines.rows.slice(1).every(r => r[0] === 'Main dish'));
  // An older app version sends neither field. Malformed names or changes stop the refresh.
  for (const bad of [{labels: ['A', 'B']}, {labels: ['']}, {labels: [5]}, {labels: 'Main dish'}, {labels: ['x'.repeat(31)]},
    {adjust: [[0, 0]]}, {adjust: [[0, 0, 0], [0]]}, {adjust: [[0.5, 0, 0]]}, {adjust: [['1', 0, 0]]}, {adjust: [[1000, 0, 0]]},
    {adjust: [[0, -2, 0]]}, {adjust: 'none'}]) {
    assert.throws(() => ctx.reportPages_({...structuredClone(one), ...bad}, '18:05'), /Unexpected event/);
  }
  assert.equal(details.rows.length, 3);
  assert.equal(roster.rows[1].length, 11);
  assert.equal(summary.rows.find(r => r[0] === 'Total present')[1], 2);
  const two = structuredClone(one);
  two.menu.push(['Tea', 'Water']); two.totals.items.push([0, 1]); two.rows[0][8] = 'Water';
  assert.equal(ctx.reportPages_(two, '18:05')[2].rows.length, 6);
  // A saved choice in a column this event does not use, or totals of another shape, stop the refresh.
  const stray = structuredClone(one); stray.rows[1][8] = 'Water';
  const short = structuredClone(one); short.totals.items = [[0, 1]];
  const extra = structuredClone(one); extra.totals.items.push([0, 0]);
  const wide = structuredClone(one); wide.menu = [Array.from({length: 9}, (_, i) => 'Option ' + i)]; wide.totals.items = [Array(9).fill(0)];
  const thin = structuredClone(one); thin.menu = [['Only']]; thin.totals.items = [[0]];
  const none = structuredClone(one); none.menu = []; none.totals.items = [];
  const email = structuredClone(one); email.rows[0].push('private@example.com');
  for (const bad of [stray, short, extra, wide, thin, none, email]) assert.throws(() => ctx.reportPages_(bad, '18:05'), /Unexpected event/);
});

test('Summary shows the Worker version and rejects missing or malformed release labels', () => {
  for (const version of [VERSION, '1.0.1', '1.1.0-beta.1']) {
    const [summary] = ctx.reportPages_({...report, version}, '18:05');
    assert.equal(summary.rows.find(r => r[0] === 'App version')[1], version);
  }
  for (const version of [undefined, '', 1, true, 'latest', '1.0', '1.0.0/abc']) {
    assert.throws(() => ctx.reportPages_({...report, version}, '18:05'), /Unexpected event/);
  }
});

test('Copied Report URL and older origin both resolve to the same authenticated GET', () => {
  const origin = 'https://casualqr.example.workers.dev';
  const endpoint = origin + '/api/report';
  const token = 'ab'.repeat(24);
  ctx.UrlFetchApp = { fetch(url, options) {
    assert.equal(url, endpoint);
    assert.equal(options.method, 'get');
    assert.equal(options.followRedirects, false);
    assert.equal(options.headers.Authorization, 'Bearer ' + token);
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify(report) };
  }};
  for (const url of [origin, origin + '/', endpoint, endpoint + '/', '  ' + endpoint + '  ']) {
    assert.equal(ctx.fetchReport_({CASUALQR_URL: url, CASUALQR_TOKEN: token}).eventId, report.eventId);
  }
});

test('Unexpected report destinations and malformed tokens are rejected before sending', () => {
  const props = {CASUALQR_URL: 'https://casualqr.example.workers.dev/api/report', CASUALQR_TOKEN: 'ab'.repeat(24)};
  ctx.UrlFetchApp = {fetch() { assert.fail('Invalid configuration reached network'); }};
  for (const url of ['https://example.com', 'http://localhost:8787/api/report', props.CASUALQR_URL + '?test=1',
    props.CASUALQR_URL + '/api/report', 'https://casualqr.example.workers.dev/?event=example']) {
    assert.throws(() => ctx.fetchReport_({...props, CASUALQR_URL: url}), /Script Properties/);
  }
  for (const token of ['bad', '', 'Bearer ' + props.CASUALQR_TOKEN, 'q'.repeat(48)]) {
    assert.throws(() => ctx.fetchReport_({...props, CASUALQR_TOKEN: token}), /Script Properties/);
  }
});

test('A failed write restores the previous report when the spreadsheet remains reachable', () => {
  let fail = true;
  const makeTab = id => {
    const state = { values: [['old']] };
    return { getLastRow: () => 1, getRange: () => ({
      getValues: () => state.values,
      setValues: v => {
        if (id === 0 && fail) { fail = false; throw Error('write failed'); }
        state.values = v;
      }
    }), state };
  };
  const tabs = [makeTab(0), makeTab(1)];
  const pages = tabs.map(() => ({ rows: [['new']], widths: [100] }));
  assert.throws(() => ctx.writePages_(tabs, pages));
  assert(tabs.every(tab => tab.state.values[0][0] === 'old'));
});
