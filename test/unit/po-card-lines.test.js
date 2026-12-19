// Ask BF PO card with several amounts: each line has its own budget line, the total is right, and a missing budget line is explained
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const root = {}; new Function('window', 'document', fs.readFileSync(path.join(__dirname, '../../entry-confirm.js'), 'utf8').replace(/\}\)\(typeof window[^;]*;\s*$/, '})(window);'))(root, undefined);
const T = root.BFConfirm.types.po, codes = [['200 - Wiring and Cabling', '26 Electrical / 200 - Wiring and Cabling'], ['300 - Lighting Systems', '26 Electrical / 300 - Lighting Systems']];
const c = { jobName: 'Loma', vendor: 'Brightline Electric', title: 'Panel upgrade', amount: 6350, codes, lines: [{ desc: 'Service panel', amount: 4100, costcode: '' }, { desc: 'Subpanel', amount: 2250, costcode: '' }] };
const f = T.fields(c), by = (k) => f.find((x) => x.k === k);
assert.ok(by('lc0') && by('lc1') && by('lc0').select.length === 3 && /Service panel/.test(by('lc0').l) && /Subpanel/.test(by('lc1').l), 'one budget-line picker per line');
assert.ok(!by('costcode') && !by('amount'), 'no single cost / single code when there are lines');
assert.ok(/\$6,350/.test(T.effects(c, { vendor: 'B', lc0: '', lc1: '' }).join(' ')) && /two? lines|2 lines/.test(T.effects(c, { vendor: 'B', lc0: '', lc1: '' }).join(' ')), 'total and the missing-code note');
assert.ok(!/No budget line chosen/.test(T.effects(c, { vendor: 'B', lc0: codes[0][0], lc1: codes[1][0] }).join(' ')), 'no note once every line has one');
assert.strictEqual(T.valid({ vendor: 'B', title: 'T' }, c), '', 'a card with lines is valid without a typed amount');
const one = { jobName: 'Loma', vendor: 'B', title: 'T', amount: 1000, codes }; assert.ok(T.fields(one).find((x) => x.k === 'costcode') && /No budget line chosen for one line/.test(T.effects(one, { vendor: 'B', amount: 1000, costcode: '' }).join(' ')), 'single-amount card keeps its one picker and note');
console.log('ok po card lines');
