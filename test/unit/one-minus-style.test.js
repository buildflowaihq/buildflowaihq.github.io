// node test/unit/one-minus-style.test.js : money below zero is written one way everywhere ("-$250.00"), never with the typographic minus (Michael/coordinator 12/18: two minus styles on one invoice page)
const fs = require('fs'), path = require('path'); let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
for (const f of ['app.html', 'finance.js', 'budgetcard.js', 'reports.js']) ok(!/'\u2212\$'/.test(fs.readFileSync(path.join(__dirname, '../../', f), 'utf8')), f + ' formats negative money as -$');
const fin = fs.readFileSync(path.join(__dirname, '../../finance.js'), 'utf8');
ok(!/applied \u2212'/.test(fin) && !/<b>\u2212' \+ money/.test(fin), 'finance.js credit and retainage lines use the same minus');
process.exit(bad ? 1 : 0);
