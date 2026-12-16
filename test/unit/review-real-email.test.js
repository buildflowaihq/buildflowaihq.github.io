// The Financial screen's "Review before it goes out" must show the REAL email the server draws (PO, change order, invoice), never a hand-made copy.
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '../../finance.js'), 'utf8');
const sendFn = src.slice(src.indexOf('function startSend(kind)'), src.indexOf('// ---------- batch 2'));
for (const k of ['po', 'co', 'inv']) {
  const route = k + '/act';
  assert.ok(new RegExp("kind === '" + k + "'\\) call\\('POST', '" + route + "', \\{[^}]*action: 'preview_send'").test(sendFn), 'startSend asks the server for the ' + k + ' email (preview_send)');
}
assert.ok((sendFn.match(/S\.review\.html = p\.html/g) || []).length >= 3, 'each kind keeps the server html');
const box = src.slice(src.indexOf('function reviewBox()'), src.indexOf('function reviewBox()') + 3000);
assert.ok(/reviewFrame\(v\)/.test(box), 'the review box draws the real email frame');
assert.ok(/function reviewFrame[\s\S]{0,700}srcdoc=/.test(src), 'the frame is a sandboxed srcdoc of the server html');
console.log('review real email tests passed');
