// Resend invoice card: subject and message are editable, the invoice details are fixed, and the client preview shows the edit
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const root = {}; new Function('window', 'document', fs.readFileSync(path.join(__dirname, '../../entry-confirm.js'), 'utf8').replace(/\}\)\(typeof window[^;]*;\s*$/, '})(window);'))(root, undefined);
const T = root.BFConfirm.types.invoicesend, c = { jobName: 'One St', to: ['a@b.co'], subject: 'Invoice X-1 from Co', message: 'Hello Pat,\n\nHere is your invoice for Roof.', details: 'Invoice ID: X-1\nAmount due: $100.00', number: 'X-1' };
const f = T.fields(c), by = (k) => f.find((x) => x.k === k);
assert.ok(!by('subject').ro && !by('message').ro, 'subject and message can be changed'); assert.ok(by('details').ro && by('to').ro, 'details and recipients are fixed');
// the client tab shows the real email body the portal drew (white, in a box), not our own cream card, and never the raw link text
assert.strictEqual(T.clientRaw(c, {}), '', 'no html yet: nothing is drawn in its place');
const raw = T.clientRaw(Object.assign({}, c, { html: '<div bgcolor="#fff">Hello Pat, <a href="https://x">View in client portal</a></div>' }), {});
assert.match(raw, /<iframe sandbox=""/); assert.match(raw, /srcdoc="/); assert.match(raw, /View in client portal/); assert.doesNotMatch(raw, /Invoice ID: X-1/);
assert.match(T.clientRaw(Object.assign({}, c, { html: '<p>x</p>' }), { message: 'Changed words' }), /You changed the words/);
const BT = root.BFConfirm.types;
assert.strictEqual(BT.cosend.clientRaw({ to: ['a@b.co'], subject: 'S' }), '', 'change order: no server picture, nothing drawn');
assert.match(BT.cosend.clientRaw({ to: ['a@b.co'], subject: 'Change order X for your approval', html: '<div>real</div>' }), /<iframe sandbox=""[^>]*srcdoc="[^"]*real/);
assert.match(BT.email.clientRaw({}, { to: 'a@b.co', subject: 'Hi', body: 'Line <b>one</b>' }), /Line &lt;b&gt;one/);
assert.match(BT.staffinvite.clientRaw({ email: 'a@b.co', subject: 'Invite', body: 'Open it' }), /Open it/);
['changeorder', 'estimate', 'invoice', 'creditmemo'].forEach(function (k) { assert.ok(!BT[k].clientTab && !BT[k].client, k + ' has no hand-drawn client tab'); });
// a DRAFT invoice sent from Ask BF: the card says it has not gone out yet, and its Send is the same one tap as the screen's Approve and send (approve_send) when it waits for an approver, a plain send otherwise
assert.match(T.effects(Object.assign({}, c, { status: 'draft', awaiting: true })).join(' '), /has not been sent yet\. Sending it approves it and clears it for everyone/);
assert.match(T.effects(Object.assign({}, c, { status: 'draft' })).join(' '), /has not been sent yet\. Sending it makes it final/);
assert.doesNotMatch(T.effects(Object.assign({}, c, { status: 'sent' })).join(' '), /not been sent yet/);
const app = fs.readFileSync(path.join(__dirname, '../../app.html'), 'utf8');
assert.match(app, /action: c\.awaiting \? 'approve_send' : 'send'/, 'the card sends a waiting draft by approve_send');
console.log('ok invoice send card');
