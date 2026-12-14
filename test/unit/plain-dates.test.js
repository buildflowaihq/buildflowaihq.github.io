// Plain dates guard: the app never shows a raw YYYY-MM-DD to a person (BT shows plain dates). bfPlainDateText runs on every screen through one observer.
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const app = fs.readFileSync(path.join(__dirname, '../../app.html'), 'utf8');
const m = app.match(/<script>\n\/\* PLAIN DATES[\s\S]*?<\/script>/); assert(m, 'plain-dates block missing from app.html');
const src = m[0].replace(/^<script>/, '').replace(/<\/script>$/, '');
const win = {}; vm.runInNewContext(src, { window: win, document: { body: null, addEventListener() {} }, NodeFilter: {}, MutationObserver: function () {}, setTimeout });
const f = win.bfPlainDateText;
const eq = (a, b) => assert.equal(f(a), b);
eq('2026-12-17', 'Dec 17, 2026');
eq('Schedule item moved: Roof to 2026-12-17', 'Schedule item moved: Roof to Dec 17, 2026');
eq('due 2026-01-05.', 'due Jan 5, 2026.');
eq('2026-12-07 15:30', 'Dec 7, 2026, 3:30 PM');
eq('2026-12-07T09:05:00Z', 'Dec 7, 2026, 9:05 AM');
eq('Dec 17, 2026', 'Dec 17, 2026');
eq('scan-2026-12-17.pdf', 'scan-2026-12-17.pdf');
eq('/files/2026-12-17/x', '/files/2026-12-17/x');
eq('2026-13-40', '2026-13-40');
eq('between 2026-12-01 and 2026-12-05', 'between Dec 1, 2026 and Dec 5, 2026');
assert.equal(f(null), '');
// the observer must be installed on every screen, and the walker must skip form controls and file names
assert(/new MutationObserver/.test(src) && /SKIP = \/\^\(SCRIPT\|STYLE\|TEXTAREA\|INPUT/.test(src) && /data-raw-date/.test(src), 'observer or skip list missing');
console.log('plain-dates tests passed');
