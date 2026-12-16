// Guard (12/15): a PO line picks its cost code from the job's budget lines, shown with the trade heading; no free text on PO lines.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', '..', 'finance.js'), 'utf8');
test('PO lines use a budget-line picker with the trade heading', () => {
  assert.match(src, /function codeLabel\(b\) \{ return \(b\.category \? b\.category \+ ' \/ ' : ''\) \+ b\.code/);
  assert.match(src, /codeSel\(l\.cost_code, i, ro, kind !== 'po', !!l\._newcode\)/);   // PO: budget lines only; CO/invoice: budget lines or an explicit new line
  assert.match(src, /codeSelB\(b\.cost_code, 'data-b="cost_code"'/);   // bills too
  assert.doesNotMatch(src, /list="bf-codes"/);   // no free-text cost code box with suggestions any more
  assert.match(src, /Choose a budget line/);
});
test('Ask BF bill and PO cards pick the cost code from the job budget lines', () => {
  const ec = fs.readFileSync(path.join(__dirname, '..', '..', 'entry-confirm.js'), 'utf8');
  assert.match(ec, /var codeFld = function \(k, c\)/);
  assert.equal((ec.match(/codeFld\('costcode', c\)/g) || []).length, 2);
  assert.doesNotMatch(ec, /\{ k: 'costcode', l: 'Cost code', v: c\.costcode \|\| '', half: 1 \}/);
});
