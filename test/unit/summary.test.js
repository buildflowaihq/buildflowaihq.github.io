// Home Summary (12/19). node --test test/unit/summary.test.js
// Guards: a log always has a title; one caption-free photo log per person per day; "updates shared with clients" counts only client logs this month;
// the money columns follow the server's rights (locked = nothing drawn, no invoice right = no Invoices line); no client names in the file.
const { test } = require('node:test'); const assert = require('assert'), fs = require('fs'), path = require('path');
const S = require('../../summary.js');
const src = fs.readFileSync(path.join(__dirname, '..', '..', 'summary.js'), 'utf8');
const tick = () => new Promise((r) => setTimeout(r, 5));
const ans = {};
global.fetch = (u) => { const j = decodeURIComponent(/job=([^&]+)/.exec(u)[1]); return Promise.resolve({ json: () => Promise.resolve(ans[j]) }); };
test('titles: own, else first sentence, else Daily log', () => {
  assert.equal(S.logTitle({ title: 'Framing' }), 'Framing');
  assert.equal(S.logTitle({ title: '', text: 'Progress: First Blower Door Test Passed! Crew left at 4.' }), 'Progress: First Blower Door Test Passed');
  assert.equal(S.logTitle({}), 'Daily log');
});
test('seven same-day uploads by one person are one row; another day / person / captioned log stay separate', () => {
  const up = (a, d, n) => ({ title: 'Site photos', text: 'Photos added (' + n + ' photos)', author: a, date: d, at: d + 'T20:00:00Z', photos: new Array(n).fill({}), visibility: 'Internal' });
  const rows = S.groupLogs([up('J', '2026-12-18', 1), up('J', '2026-12-18', 2), up('J', '2026-12-18', 1), up('T', '2026-12-18', 1), up('J', '2026-12-17', 1), { title: 'Site photos', text: 'Footings poured (2 photos)', author: 'J', date: '2026-12-18', photos: [{}, {}] }, { title: '', text: 'Kyle log text here. More.', author: 'K', date: '2026-12-18' }]);
  assert.equal(rows.length, 5); assert.equal(rows[0].photoN, 4); assert.equal(rows[4].title, 'Kyle log text here');
});
test('updates shared with clients: client-visible, this month only', () => {
  const L = [{ visibility: 'Client, Internal', at: '2026-12-02T10:00:00Z' }, { visibility: 'Internal', at: '2026-12-03T10:00:00Z' }, { visibility: 'Client, Internal', at: '2026-11-30T10:00:00Z' }];
  assert.equal(S.clientUpdates(L, '2026-12-19'), 1);
});
test('rights: locked draws no money columns; no invoice right draws no Invoices line', async () => {
  S.init({ fin: 'https://f.test', key: 'k', today: () => '2026-12-19' });
  ans.a = { ok: true, invoices: { n: 2, items: [] }, bills: { n: 3, items: [] }, due_today: [] };
  ans.b = { ok: true, invoices: null, bills: { n: 1, items: [] }, due_today: [] };
  ans.c = { ok: true, locked: true };
  S.load(['a', 'b', 'c']); await tick();
  const h = (ids) => S.dueHtml(ids, { over: 0, today: 0, open: 0 }, {});
  let x = h(['a']); assert.ok(/Past due for you/.test(x) && />2</.test(x) && /Bills/.test(x) && />3</.test(x));
  x = h(['b']); assert.ok(!/Invoices/.test(x) && /Bills/.test(x));
  x = h(['c']); assert.ok(!/Past due for/.test(x) && !/Invoices|Bills/.test(x) && !/Due today|nothing due today/.test(x), 'locked: no money at all, and no false nothing-due line');
});
test('no client names in the file', () => { assert.ok(!/kovacs|kdb|glenrose|loma|alameda|julio|kyle/i.test(src.replace(/Kyle log/g, ''))); });
