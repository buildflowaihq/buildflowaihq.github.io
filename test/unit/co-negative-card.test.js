// node test/unit/co-negative-card.test.js : the Ask BF change order card for a NEGATIVE change order lists the job's signed change orders, matches by number or unique title words, negates the amount and sends the link (Michael 12/17).
const fs = require('fs'), path = require('path'); let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const src = fs.readFileSync(path.join(__dirname, '../../app.html'), 'utf8');
ok(/c\.type === 'changeorder' && c\.corrects && c\.job && !c\._lk/.test(src), 'the card looks up the job\'s signed change orders');
ok(/hit = c\.signedCos\.filter\(function \(x\) \{ return nn\(x\.number\) === nn\(q\); \}\)\[0\]/.test(src) && /if \(m\.length === 1\) hit = m\[0\]/.test(src), 'matched by number, or by title words only when exactly one fits');
ok(/k: 'reverses', l: 'Signed change order this takes out'/.test(src), 'a pick list names the change order');
ok(/if \(c\.corrects\) \{ if \(!v\.reverses\) return Promise\.reject/.test(src) && /-Math\.abs\(l\.price_override\)/.test(src), 'the send refuses without a choice and makes the price negative');
ok(/reverses: c\.corrects \? v\.reverses : undefined/.test(src), 'the save sends the link to the signed change order');
process.exit(bad ? 1 : 0);

assert.match(require('fs').readFileSync(require('path').join(__dirname,'../../app.html'),'utf8'), /c\.reversesId = hit\.id; if \(msg\.edits\) msg\.edits\.reverses = hit\.id;/, 'the preselected signed change order also goes into the values the card already captured (otherwise Save says Choose the signed change order)');
console.log('co-negative-card preselect ok');
