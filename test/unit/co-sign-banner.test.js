// A change order sent for e-signature must never show "the email service is not connected": the signing service does the emailing
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../../finance.js'), 'utf8');
const i = src.indexOf("a === 'confirm-send') return actCall"); assert.ok(i > 0, 'confirm-send handler found');
const h = src.slice(i, i + 1400);
assert.match(h, /res\.signing \? 'Sent for e-signature\. The signing service emails /);
assert.match(h, /: 'Link ready\. The email service is not connected yet/);   // the plain-link wording stays for sends that really have no mail
console.log('ok co sign banner');
