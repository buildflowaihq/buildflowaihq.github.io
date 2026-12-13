// Resend invoice card: subject and message are editable, the invoice details are fixed, and the client preview shows the edit
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const root = {}; new Function('window', 'document', fs.readFileSync(path.join(__dirname, '../../entry-confirm.js'), 'utf8').replace(/\}\)\(typeof window[^;]*;\s*$/, '})(window);'))(root, undefined);
const T = root.BFConfirm.types.invoicesend, c = { jobName: 'One St', to: ['a@b.co'], subject: 'Invoice X-1 from Co', message: 'Hello Pat,\n\nHere is your invoice for Roof.', details: 'Invoice ID: X-1\nAmount due: $100.00', number: 'X-1' };
const f = T.fields(c), by = (k) => f.find((x) => x.k === k);
assert.ok(!by('subject').ro && !by('message').ro, 'subject and message can be changed'); assert.ok(by('details').ro && by('to').ro, 'details and recipients are fixed');
const h = T.client(c, { subject: 'Corrected invoice', message: 'Hello Pat,\n\nSorry about the date.' });
assert.match(h, /Corrected invoice/); assert.match(h, /Sorry about the date/); assert.match(h, /Amount due: \$100\.00/); assert.doesNotMatch(h, /Here is your invoice for Roof/);
console.log('ok invoice send card');
