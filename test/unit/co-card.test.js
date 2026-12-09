// Change order card: shows the price with markup next to a lone amount, and says what happens after Save (no stale "switched off" line)
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const root = {}; new Function('window', 'document', fs.readFileSync(path.join(__dirname, '../../entry-confirm.js'), 'utf8').replace(/\}\)\(typeof window[^;]*;\s*$/, '})(window);'))(root, undefined);
const T = root.BFConfirm.types.changeorder, cfg = { markupPct: 21.95, holdClientSends: true };
const card = { jobName: '3501 Glenrose Ave.', job: 'g' };
let e = T.effects(card, { lines: 'Pot filler | 800', days: '0' }, cfg).join(' ');
assert.match(e, /client price \$800/); assert.match(e, /No markup is added to a price you type/); assert.match(e, /\$975\.60/);
assert.match(e, /Send to client for approval/); assert.doesNotMatch(e, /switched off/);
e = T.effects(card, { lines: 'Pot filler | | 650', days: '0' }, cfg).join(' ');
assert.doesNotMatch(e, /No markup is added/); assert.match(e, /your cost \$650/);
console.log('ok change order card');
