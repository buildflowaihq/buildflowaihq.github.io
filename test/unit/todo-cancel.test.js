// node --test test/unit/todo-cancel.test.js : every kind of open To-do card (plain, decision, "did this get done?", working, new-plan ask) ends with ONE Cancel button; Cancel keeps the row (status cancelled), never deletes.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs');
const src = fs.readFileSync(require('path').join(__dirname, '../../app.html'), 'utf8');
const a = src.indexOf('function card(t) {'), b = src.indexOf('window.bfTodoCardFor');
const card = src.slice(a, b);
test('one universal Cancel after every card kind, added only when the kind has none', () => {
  assert.match(card, /var hasCancel = false;/);
  assert.match(card, /if \(label === 'Cancel'\) hasCancel = true;/);
  assert.match(card, /if \(!hasCancel && \(t\.person === me \|\| admin\)\) btn\('Cancel', function \(\) \{ act\(t\.id, 'cancel'\); \}\);\s*\/\/[^\n]*\n\s*c\.appendChild\(a\);/);
});
test('Cancel is never offered twice and never labelled Delete', () => {
  assert.ok(!/btn\('Delete'/.test(card));
  const explicit = (card.match(/btn\('Cancel'/g) || []).length; assert.ok(explicit <= 3, 'explicit Cancel buttons: ' + explicit);
});
test('cancel is kept on record: status cancelled, listed under Done recently with Undo', () => {
  assert.match(src, /cancel: 'cancelled'/); assert.match(src, /\/done\|cancelled\/\.test\(t\.status\)/); assert.match(src, /'Cancelled'/);
});
test('the phone Home reuses this same card, so it gets the same Cancel', () => { assert.match(src, /window\.bfTodoCardFor = function \(t\) \{ var keep = out; out = document\.createElement\('div'\); try \{ card\(t\)/); });
test('every card shows when the to-do was created ("Created Dec 13", "Created today"), not just an age', () => {
  const i = src.indexOf('function createdLine(t)'), j = src.indexOf('\n', i);
  const createdLine = new Function(src.slice(i, j) + '; return createdLine;')();
  const d = new Date(); assert.equal(createdLine({ created: d.toISOString() }), 'Created today');
  const old = new Date(d.getFullYear(), 0, 5, 12); if (old.toDateString() !== d.toDateString()) assert.equal(createdLine({ created: old.toISOString() }), 'Created Jan 5');
  assert.equal(createdLine({ created: '2020-03-04T12:00:00Z' }), 'Created Mar 4, 2020'); assert.equal(createdLine({}), ''); assert.equal(createdLine({ created: 'junk' }), '');
  assert.match(src, /\[todoJobName\(t\.job\), \(admin \|\| team\) \? t\.person : '', copyOf\(t\) \? 'for ' \+ copyOf\(t\) : '', assignedBy\(t\) \? 'from ' \+ assignedBy\(t\) : '', sentBackBy\(t\) \? 'sent back by ' \+ sentBackBy\(t\) : '', createdLine\(t\)\]/);
});
test('a money to-do keeps the gold look in every state: the "did this get done?" green must not override it', () => {
  assert.match(src, /\.item\.money \{ border-left:4px solid #FFC21A;/);
  assert.match(src, /\.item\.ask\.money \{ border-color:rgba\(255,194,26,\.5\); border-left-color:#FFC21A; \} \.item\.ask\.money \.q \{ color:#FFD35C; \}/);
  assert.ok(src.indexOf('.item.ask.money') > src.indexOf('.item.ask { border-color'), 'money-ask rule comes after the green ask rule');
  assert.match(src, /' money' : ''\)/);   // card() adds .money for every kind, so every kind gets the same style
});
