// A change order sent for e-signature: the banner comes from the portal's send record (sent / held / not found), never assumed.
// The firm's own mailbox emails the signer (the signing service only issues the link), and test data is held from non-team addresses.
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../../finance.js'), 'utf8');
const i = src.indexOf("a === 'confirm-send') return actCall"); assert.ok(i > 0, 'confirm-send handler found');
const h = src.slice(i, i + 1800);
assert.match(h, /res\.signing \? \(signMailCheck\(res\)/);
assert.match(h, /: 'Link ready\. The email service is not connected yet/);   // the plain-link wording stays for sends that really have no mail
const f = src.slice(src.indexOf('function signMailCheck'), src.indexOf('function afterAct'));
assert.match(f, /portal-mail-log/); assert.match(f, /Signing email sent to /);
assert.match(f, /Nothing was emailed to /); assert.match(f, /has not shown up in the send record yet/);
assert.doesNotMatch(f, /The signing service emails/);
console.log('ok co sign banner');
assert.match(src, /Still loading: checking whether the signing email went out/);   // the waiting state says it is still loading
assert.match(src, /function save\(\) \{\s*if \(S\.saving\) return Promise\.resolve\(null\);/);   // one save at a time (no duplicate records from a second tap)
