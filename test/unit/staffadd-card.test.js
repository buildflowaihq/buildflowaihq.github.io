// Ask BF "add a person" card: read-only review (role, jobs, rights), no client tab, and Approve posts the card's payload to the Team form's own save route.
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const root = {}; new Function('window', 'document', fs.readFileSync(path.join(__dirname, '../../entry-confirm.js'), 'utf8').replace(/\}\)\(typeof window[^;]*;\s*$/, '})(window);'))(root, undefined);
const T = root.BFConfirm.types.staffadd, c = { name: 'Tony Test', email: 'tony@x.co', title: 'Field', role: 'field', role_label: 'Field', jobs_text: '700 Alameda', rights_on: ['Schedule'], rights_off: ['Approve money'], changed: ['Approve money'], sees_off: ['Invoices'], invite: true, payload: { email: 'tony@x.co' } };
const f = T.fields(c), by = (k) => f.find((x) => x.k === k);
assert.ok(f.every((x) => x.ro), 'every line is read-only: changes go back to Ask BF, not typed into the card');
assert.match(by('person').v, /Tony Test <tony@x\.co>/); assert.strictEqual(by('jobs').v, '700 Alameda'); assert.match(by('off').v, /Approve money/); assert.match(by('sees').v, /Invoices/);
assert.ok(!T.clientTab && !T.client && !T.clientRaw, 'nothing exists yet: no client tab');
assert.match(T.effects(c).join(' '), /Emails them a one-use sign-in link/);
assert.match(T.effects(Object.assign({}, c, { invite: false })).join(' '), /No email goes out/);
assert.match(T.effects(Object.assign({}, c, { exists: true, was_off: true })).join(' '), /turned off/);
assert.strictEqual(T.valid({}, c), ''); assert.ok(T.valid({}, {}));
const app = fs.readFileSync(path.join(__dirname, '../../app.html'), 'utf8');
assert.match(app, /ACT\.staffadd = \{[\s\S]*?CHAT \+ '\/api\/auth\/users', \{ method: 'POST'/, 'Approve saves through the Team form route');
console.log('ok staffadd card');
