// node test/unit/co-negative-card.test.js : the Ask BF change order card for a NEGATIVE change order lists the job's signed change orders, matches by number or unique title words, negates the amount and sends the link (Michael 12/17).
const fs = require('fs'), path = require('path'); let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const src = fs.readFileSync(path.join(__dirname, '../../app.html'), 'utf8');
ok(/c\.type === 'changeorder' && c\.corrects && c\.job && !c\._lk/.test(src), 'the card looks up the job\'s signed change orders');
ok(/hit = c\.signedCos\.filter\(function \(x\) \{ return nn\(x\.number\) === nn\(q\); \}\)\[0\]/.test(src) && /if \(m\.length === 1\) hit = m\[0\]/.test(src), 'matched by number, or by title words only when exactly one fits');
ok(/k: 'reverses', l: 'Signed change order this takes out'/.test(src), 'a pick list names the change order');
ok(/if \(c\.corrects\) \{ if \(!v\.reverses\) return Promise\.reject/.test(src) && /-Math\.abs\(l\.price_override\)/.test(src), 'the send refuses without a choice and makes the price negative');
ok(/reverses: c\.corrects \? v\.reverses : undefined/.test(src), 'the save sends the link to the signed change order');
ok(/c\.reversesId = hit\.id; if \(msg\.edits\) msg\.edits\.reverses = hit\.id;/.test(src), 'the preselected signed change order also fills the values the card already captured');
ok(/c\.corrects \? \[\{ k: 'reverses', l: 'Signed change order this takes out'[\s\S]{0,400}select:/.test(require('fs').readFileSync(require('path').join(__dirname, '../../entry-confirm.js'), 'utf8')), 'the card the person actually sees (BFConfirm) has the signed change order pick list');
ok(/if \(c\.corrects\) \{ var amt = [\s\S]{0,500}takes ' \+ money\(amt\) \+ ' off the contract/.test(fs.readFileSync(path.join(__dirname, '../../entry-confirm.js'), 'utf8')), 'the save box on a deduction says it takes the amount off the contract and names the linked change order (no markup talk)');
ok(/f\.deduct \? 'Type the amount to take out in Client price/.test(fs.readFileSync(path.join(__dirname, '../../entry-confirm.js'), 'utf8')), 'a deduction card does not show the markup hint');
ok(/Saved as draft ' \+ \(r\.co\.number \|\| 'change order'\) \+ ': takes '/.test(src) && /\.replace\(\/\\\.\$\/, ''\) \+ \(\(photos/.test(src), 'the saved line names what was saved (takes $X off, linked to the CO) and never doubles the period');
process.exit(bad ? 1 : 0);
