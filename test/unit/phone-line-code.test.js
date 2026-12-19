// On the phone an editable line (PO, bill, CO) always shows its cost code picker; only a read-only cost code folds behind More
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../../phoneshell.js'), 'utf8');
assert.ok(/\(cost code\|code\)\$\/i\.test\(td\.getAttribute\('data-l'\) \|\| ''\) && !td\.querySelector\('select,input'\)/.test(src), 'cost code with a picker is never folded away');
console.log('ok phone line code');
