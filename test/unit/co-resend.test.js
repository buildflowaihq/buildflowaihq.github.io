// Resend for signature: a sent, unsigned e-sign change order offers a tap that emails the SAME link again (never a second document); drafts and signed ones do not; Ask BF's card does the same
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../../finance.js'), 'utf8'), app = fs.readFileSync(path.join(__dirname, '../../app.html'), 'utf8');
assert.match(src, /r\.status === 'pending' && r\.signing && r\.signing\.via === 'e-signature'\) h \+= b\('resend', 'Resend for signature'/, 'only a sent e-signature change order offers Resend for signature');
assert.doesNotMatch(src, /r\.status === 'draft'\) h \+= [^\n]*b\('resend'/, 'no resend on a draft');
assert.doesNotMatch(src, /r\.status === 'approved'\) h \+= [^\n]*b\('resend'/, 'no resend on a signed change order');
assert.match(src, /a === 'resend'\) return actCall\(k, 'resend'\)/, 'the button calls the finance resend action');
assert.match(app, /if \(c\.resend\) return finPost\('co\/act', \{ job: c\.job, id: c\.id, action: 'resend' \}\)/, 'the Ask BF card resends instead of sending a second time');
const ec = fs.readFileSync(path.join(__dirname, '../../entry-confirm.js'), 'utf8');
assert.match(ec, /confirmFor: function \(c\) \{ return c\.resend \? 'Resend for signature'/, 'the Ask BF resend card button says Resend for signature');
assert.match(ec, /titleFor: function \(c\) \{ return c\.resend \? 'Resend change order'/, 'the card is titled Resend change order');
assert.match(ec, /if \(c\.resend\) return \['The same signing link for /, 'the resend box does not say a change order can only be sent once');
console.log('co-resend ok');
