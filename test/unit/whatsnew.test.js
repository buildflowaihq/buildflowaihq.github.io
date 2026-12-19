// What's new list: major features only, plain words for the team, valid shape; panel code never touches client pages.
const assert = require('assert'), fs = require('fs'), path = require('path');
const j = JSON.parse(fs.readFileSync(path.join(__dirname, '../../whatsnew.kdb.json'), 'utf8'));
const ids = new Set();
for (const e of j.entries) {
  assert.ok(e.id && e.title && e.text && /^\d{4}-\d{2}-\d{2}$/.test(e.date), 'entry has id, title, text, date: ' + e.id);
  assert.ok(!ids.has(e.id), 'unique id ' + e.id); ids.add(e.id);
  const t = [e.title, e.text, (e.go || {}).label, ...(e.tags || [])].join(' ');
  assert.ok(!/\b(test|testing|qa|error|bug|fix|fixed|buildflowai|pr \d+|sandbox|staging|zz-)\b/i.test(t), 'plain team wording, no internal words: ' + e.id);
}
// built for every client: no people's names in entry text (names come from per-client settings). Any capitalised word that is not the start of a sentence must be a product word.
const OK = new Set(['Ask', 'BF', 'To-do', 'Open', 'Try', 'Money', 'Dash']);
for (const e of j.entries) for (const sent of String(e.text + '. ' + e.title).split(/(?<=[.!?])\s+/)) for (const w of sent.split(/\s+/).slice(1)) { const c = w.replace(/[^A-Za-z-]/g, ''); assert.ok(!/^[A-Z][a-z]/.test(c) || OK.has(c), 'no person or company names in entry text: ' + e.id + ' ' + c); }
for (const e of j.entries) { const g = e.go || {}; assert.ok(!g.say, 'buttons never send people to Ask BF: ' + e.id); assert.ok(!g.form || /^(po|changeorder|invoice|bill|payment|creditmemo|dailylog|todo)$/.test(g.form), 'known form: ' + e.id); }
const dates = j.entries.map(e => e.date); assert.deepStrictEqual(dates, [...dates].sort().reverse(), 'newest first');
const src = fs.readFileSync(path.join(__dirname, '../../whatsnew.js'), 'utf8');
assert.ok(/getElementById\('bellBtn'\)/.test(src) && /bf-chk|button/.test(src), 'sits next to the bell');
assert.ok(/role unknown = hide/.test(src), 'role unknown fails closed');
assert.ok(!/portal/i.test(src), 'staff app only');
assert.ok(/body\.ps-form #wnBtn/.test(src), 'hidden under the phone flow ps-form class too');
assert.ok(/html\.bf-lock body\.ps-on #bellBtn[^']*#wnBtn[^']*visibility:hidden/.test(src) && /#dash \.dk-mc/.test(src) && /#psSheet\.open/.test(src), 'phone: bell and megaphone step away while a form or sheet is open (real iPhone 12/19)');
assert.ok(/function phoneForm/.test(src) && /dashGoPage\(m\[0\]\)/.test(src) && /data-bf-new/.test(src), 'phone: Start buttons open the form in place through the job page, never the Ask tab');
new Function(src);   // must parse
const app = fs.readFileSync(path.join(__dirname, '../../app.html'), 'utf8');
assert.ok(/whatsnew\.js/.test(app), 'app loads it');
console.log('whatsnew tests passed');
