// A PO draft warns about lines with no budget line (and the warning follows the pickers); a send card's box title names the same button it shows
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const fin = fs.readFileSync(path.join(__dirname, '../../finance.js'), 'utf8'), ec = fs.readFileSync(path.join(__dirname, '../../entry-confirm.js'), 'utf8');
assert.ok(/function noCodeText\(r\)/.test(fin) && /data-nocode/.test(fin), 'PO modal has the no budget line warning');
assert.ok(/\[data-nocode\]/.test(fin) && /nc\.hidden = !nt/.test(fin), 'the warning updates when a line picks a code');
assert.ok(/T\.confirmFor \? '' : T\.effectsHead/.test(ec), 'a card whose button changes (Resend) never keeps a fixed "When you press Send" title');
console.log('ok po nocode + heading');
assert.ok(/data-redraft/.test(fin) && /goes back to Draft and needs approval again/.test(fin) && /The vendor is not emailed again until you send it/.test(fin), 'an approved PO says before saving that it goes back to Draft, bills stay, vendor not re-emailed');
assert.ok(/data-bf-act="bill_pay"/.test(fin) && /Pick how it was paid first/.test(fin), 'a Not-paid-yet PO bill has Mark paid with how it was paid');
const appsrc = fs.readFileSync(path.join(__dirname, '../../app.html'), 'utf8');
assert.ok(/c\.type === 'po' && c\.canApprovePo == null/.test(appsrc) && /c\.canApprovePo === false \? \[\]/.test(ec), 'the Ask BF PO card hides the approve choice from people without the PO approve switch');
console.log('ok po approve choice');
assert.ok(/\.bf-bpm\{/.test(fs.readFileSync(path.join(__dirname, '../../finance.css'), 'utf8')), 'the Mark paid picker uses the app select styling, not the plain browser one');
assert.ok(/\(k === 'co' \|\| k === 'inv' \|\| k === 'po'\)/.test(fin) && /a purchase order/.test(fin), 'the PO screen has the same "Ask BF" button the credit memo, change order and invoice screens have, and it starts "Create a purchase order ..."');
console.log('ok po ask bf button');
assert.ok(/Mark as a Variance PO/.test(fin) && /data-f="variance\.code"/.test(fin) && /:variance_code/.test(fin) && /\['Variance', function \(r\)/.test(fin), 'the PO form has the BT Variance PO tick, a code for the PO and a code per line, and the PO list has a Variance column');
console.log('ok po variance');
assert.ok(/Variance POs:<\/b> client pays ' \+ money\(r\.variance\.client\) \+ ' \/ you pay '/.test(fin), 'the budget sentence says client pays / you pay');
console.log('ok variance budget sentence');
