// Send PO card: asks for the vendor email when none is on file and refuses to send without it; the preview is the exact plain text
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const root = {}; new Function('window', 'document', fs.readFileSync(path.join(__dirname, '../../entry-confirm.js'), 'utf8').replace(/\}\)\(typeof window[^;]*;\s*$/, '})(window);'))(root, undefined);
const T = root.BFConfirm.types.posend, c = { jobName: 'Loma', number: '0001', title: 'Stairs', vendor: 'Jorge Cruz', to: [], needs_email: true, subject: 'Purchase order 0001 from KDB', body: 'Hello', total: 10500, paid: 0 };
const f = T.fields(c), by = (k) => f.find((x) => x.k === k);
assert.ok(by('vendor_email') && !by('vendor_email').ro && /Jorge Cruz/.test(by('vendor_email').l), 'asks for the vendor email');
assert.ok(/Type the vendor email/.test(T.valid({ vendor_email: '' }, c)) && T.valid({ vendor_email: 'a@b.co' }, c) === '', 'no email, no send');
const c2 = Object.assign({}, c, { needs_email: false, to: ['j@x.com'] }); assert.ok(T.fields(c2).find((x) => x.k === 'to').ro, 'email on file is shown, not asked'); assert.strictEqual(T.valid({}, c2), '');
assert.ok(/Hello/.test(T.clientRaw(c2, {})), 'the preview shows the exact text');
// the card shows the REAL email (the frame from the server's html), never a hand-typed text copy next to it; the button reads like the form
const c3 = Object.assign({}, c2, { html: '<p>Hello</p>', approved: true, already_sent: '2026-12-18' }), f3 = T.fields(c3);
assert.ok(f3.find((x) => x.k === 'emailframe' && /<iframe/.test(x.rawhtml)) && !f3.find((x) => x.k === 'body'), 'real email frame, no plain text copy');
assert.strictEqual(T.confirmFor(c3), 'Resend'); assert.strictEqual(T.confirmFor(Object.assign({}, c3, { already_sent: '' })), 'Send to vendor'); assert.strictEqual(T.confirmFor(Object.assign({}, c3, { approved: false, already_sent: '' })), 'Approve and send to vendor');
assert.ok(!/What they see/.test(T.effects(c3, {}).join(' ')), 'no pointer to a tab that is not on the card');
console.log('ok po send card');
