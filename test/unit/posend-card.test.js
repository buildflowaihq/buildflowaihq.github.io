// Send PO card: asks for the vendor email when none is on file and refuses to send without it; the preview is the exact plain text
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const root = {}; new Function('window', 'document', fs.readFileSync(path.join(__dirname, '../../entry-confirm.js'), 'utf8').replace(/\}\)\(typeof window[^;]*;\s*$/, '})(window);'))(root, undefined);
const T = root.BFConfirm.types.posend, c = { jobName: 'Loma', number: '0001', title: 'Stairs', vendor: 'Jorge Cruz', to: [], needs_email: true, subject: 'Purchase order 0001 from KDB', body: 'Hello', total: 10500, paid: 0 };
const f = T.fields(c), by = (k) => f.find((x) => x.k === k);
assert.ok(by('vendor_email') && !by('vendor_email').ro && /Jorge Cruz/.test(by('vendor_email').l), 'asks for the vendor email');
assert.ok(/Type the vendor email/.test(T.valid({ vendor_email: '' }, c)) && T.valid({ vendor_email: 'a@b.co' }, c) === '', 'no email, no send');
const c2 = Object.assign({}, c, { needs_email: false, to: ['j@x.com'] }); assert.ok(T.fields(c2).find((x) => x.k === 'to').ro, 'email on file is shown, not asked'); assert.strictEqual(T.valid({}, c2), '');
assert.ok(/Hello/.test(T.clientRaw(c2, {})), 'the preview shows the exact text');
console.log('ok po send card');
