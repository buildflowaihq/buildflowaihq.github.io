// Signed change orders are locked in the editor; a correction is a reversing change order that the save call really links; Ask BF sits after Save like the credit memo's
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../../finance.js'), 'utf8');
assert.match(src, /if \(r\.status === 'approved'\) h \+= b\('reverse'/, 'a signed change order offers Reverse, never Void or Edit');
assert.doesNotMatch(src, /r\.status === 'approved'\) h \+= b\('void'/, 'no Void on a signed change order');
assert.match(src, /if \(ed\.kind === 'co' && ed\.isNew && r\.reverses_id\) b\.reverses = r\.reverses_id/, 'the save sends the link to the original (without it the reversal is just a new change order)');
assert.match(src, /a === 'reverse'[\s\S]{0,400}reverses_id = o\.id/, 'Reverse opens a new change order that remembers the original');
assert.match(src, /h0 = h0\.replace\('<\/button>', '<\/button><button class="bf-btn alt" type="button" data-bf-act="askbf">Ask BF<\/button>'\)/, 'Ask BF button right after Save on drafts');
assert.match(src, /data-bf-askcm/, 'the credit memo Ask BF button it copies still exists');
assert.match(src, /signed, so it is locked/, 'the locked note is shown');
assert.match(src, /setTimeout\(function \(\) \{ ac\.abort\(\); \}, 12000\)/, 'the client comments panel never hangs on Loading');
console.log('co lock and reverse checks passed');
