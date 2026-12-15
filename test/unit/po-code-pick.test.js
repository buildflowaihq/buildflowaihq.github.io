// Guard (12/15): a PO line picks its cost code from the job's budget lines, shown with the trade heading; no free text on PO lines.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', '..', 'finance.js'), 'utf8');
test('PO lines use a budget-line picker with the trade heading', () => {
  assert.match(src, /function codeLabel\(b\) \{ return \(b\.category \? b\.category \+ ' \/ ' : ''\) \+ b\.code;/);
  assert.match(src, /kind === 'po' \? codeSel\(l\.cost_code, i, ro\)/);
  assert.match(src, /Choose a budget line/);
});
