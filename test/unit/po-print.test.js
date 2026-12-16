// A purchase order has a Print button (staff copy of the vendor's PDF), on every PO that is saved and not void.
const fs = require('fs'), assert = require('assert');
const src = fs.readFileSync(__dirname + '/../../finance.js', 'utf8');
assert(/b\('print', 'Print', 'alt'\);\s*\/\/ staff copy of the same PDF the vendor/.test(src), 'PO editor has a Print button');
assert(/k === 'po' \? 'po\/pdf' : 'inv\/pdf'/.test(src), 'Print calls po/pdf for a purchase order and inv/pdf for an invoice');
console.log('po print tests passed');
// After a send the PO shows who sent it, when and where, and the main button becomes a secondary Resend (BT parity).
assert(/Sent to ' \+ esc\(r\.sent_to/.test(src) && /' by ' \+ esc\(r\.sent_by\)/.test(src), 'a sent PO shows "Sent to <email> on <date> by <person>"');
assert(/r\.sent_at \? b\('send', 'Resend', 'alt'\) : b\('send', 'Send to vendor'\)/.test(src), 'a sent PO offers a secondary Resend instead of the main Send button');
assert(/Yes, resend it/.test(src) && /Sending again emails the vendor a second time/.test(src), 'resend has its own confirm wording and warning');
console.log('po sent-state tests passed');
