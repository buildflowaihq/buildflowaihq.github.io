// PLAIN DATES guard (Michael 12/14, BT shows plain dates; coordinator: format at the render site, never rewrite the page after it is drawn).
// No person may read 2026-12-17. Every place the app prints a date field goes through the app's own formatter: fmtDT (app.html), fdate (finance.js),
// plainDay (phoneshell.js). This test is a TEST-ONLY scanner: it fails when a date-like field is printed with a bare esc(x.date) etc.
// A field that is really a label, not a date, may carry /*raw-date-ok*/ right before the esc( call.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const FILES = ['app.html', 'finance.js', 'phoneshell.js', 'phonebills.js', 'phonemoney.js', 'reports.js', 'bell.js', 'workweek.js', 'msgstatus.js', 'budgetcard.js', 'auth.js', 'bugs.js', 'askmd.js', 'entry-confirm.js'];
const RX = /(\/\*raw-date-ok\*\/\s*)?\besc\(\s*((?:[A-Za-z_$][\w$]*(?:\[[^\]]*\])?\.)+(?:date|when|\w+_date|\w+_at))\s*\)/g;
test('no bare date field is printed without the date formatter', () => {
  const bad = [];
  for (const f of FILES) {
    const p = path.join(ROOT, f); if (!fs.existsSync(p)) continue;
    const t = fs.readFileSync(p, 'utf8'); let m;
    while ((m = RX.exec(t))) { if (m[1]) continue; const line = t.slice(0, m.index).split('\n').length; bad.push(f + ':' + line + '  esc(' + m[2] + ')'); }
  }
  assert.deepStrictEqual(bad, [], 'print these through fmtDT / fdate / plainDay:\n' + bad.join('\n'));
});
test('the formatter turns ISO into plain words and leaves other text alone', () => {
  const t = fs.readFileSync(path.join(ROOT, 'app.html'), 'utf8');
  const src = t.slice(t.indexOf('function fmtDT(v)'), t.indexOf('// Old-system daily log layout'));
  const fmtDT = new Function(src + '; return fmtDT;')();
  assert.strictEqual(fmtDT('2026-12-17'), 'Dec 17, 2026');
  assert.strictEqual(fmtDT('2026-12-17 15:30'), 'Dec 17, 2026, 3:30 PM');
  assert.strictEqual(fmtDT('3 days late'), '3 days late');
  assert.strictEqual(fmtDT('2026-12-17 (3 days late)'), 'Dec 17, 2026 (3 days late)');
  assert.strictEqual(fmtDT('2026-12-17T15:30:00Z'), 'Dec 17, 2026, 3:30 PM');
});
test('there is no page-wide date rewriter (format at each render site instead)', () => {
  const t = fs.readFileSync(path.join(ROOT, 'app.html'), 'utf8');
  assert.ok(!/bfPlainDateText|PLAIN DATES/.test(t));
});
test('date headings are formatted', () => {
  const t = fs.readFileSync(path.join(ROOT, 'app.html'), 'utf8');
  assert.ok(/dk-ad">' \+ esc\(fmtDT\(d\)\)/.test(t) && /dk-bt-d">' \+ esc\(fmtDT\(dt\)\)/.test(t));
});
