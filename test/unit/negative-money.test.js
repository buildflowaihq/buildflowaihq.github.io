// A reversing change order or a credit is a NEGATIVE amount. Every money formatter in the app must print "-$450.00" (or the minus sign form), never "$-450.00".
// Rule: a formatter that builds '$' + <number>.toLocaleString(...) must handle the sign on the same line (n < 0 ...) and format the absolute value.
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '../..'); const files = fs.readdirSync(root).filter((f) => /\.(js|html)$/.test(f) && f !== 'sw.js');
const bad = [];
for (const f of files) fs.readFileSync(path.join(root, f), 'utf8').split('\n').forEach((l, i) => {
  if (/['"]\$['"]\s*\+\s*(?:Math\.\w+\([^()]*(?:\([^()]*\)[^()]*)*\)|\(?[\w.]+(?:\([^()]*\))?\)?)\.toLocaleString\(/.test(l) && !/<\s*0/.test(l)) bad.push(f + ':' + (i + 1) + ' ' + l.trim().slice(0, 110));
});
// known positive-only spots (amounts that cannot be negative); the list may only shrink
const allowed = bad.filter((b) => /^(app\.html|entry-confirm\.js):/.test(b) && /(hintPrice|payment|Payment|deposit|price is)/i.test(b));
const fresh = bad.filter((b) => !allowed.includes(b));
assert.deepStrictEqual(fresh, [], 'money formatters that do not handle a negative amount:\n' + fresh.join('\n'));
console.log('negative money checks passed (' + files.length + ' files, ' + allowed.length + ' positive-only spots)');
// review 12/18: the change order send/resend card prints a negative price as -$200.00
{ const src = fs.readFileSync(path.join(root, 'entry-confirm.js'), 'utf8'); assert(/Number\(c\.price\) < 0 \? '-\$' : '\$'/.test(src), 'cosend card price is negative-safe'); console.log('cosend card negative price ok'); }
