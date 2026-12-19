// node --test test/unit/chathist-practice.test.js : practice (zz / QA) Ask BF exchanges never stay in a person's normal history (Michael 12/18).
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const H = require('../../chathist.js'), app = fs.readFileSync(path.join(__dirname, '../../app.html'), 'utf8');
const u = (t) => ({ role: 'user', text: t }), a = (t, card) => ({ role: 'assistant', text: t, card });
test('practice exchanges are split out, real ones stay, order kept', () => {
  const arr = [u('Add a site note on zz test schedule: QA check note QAF1216'), a('Added', { job: 'zz-test-sched', jobName: 'ZZ Test Sched (mail filer test copy)' }), u('Log 22 yards poured at Glenrose'), a('Saved'), u('hi'), a('ZZ Test Sched is a practice job')];
  const s = H.split(arr);
  assert.deepStrictEqual(s.real.map((m) => m.text), ['Log 22 yards poured at Glenrose', 'Saved']);
  assert.strictEqual(s.test.length, 4);
});
test('a card for a zz- job alone marks the exchange as practice', () => {
  assert.strictEqual(H.split([u('add a note'), a('Fill this in', { job: 'zz-abc' })]).real.length, 0);
});
test('real words are not caught (pizza, jazz, a real job named Glenrose)', () => {
  assert.strictEqual(H.split([u('order pizza for the crew at 3501 Glenrose'), a('ok')]).test.length, 0);
});
test('app wires it: storage is split in normal mode, practice has its own store, never syncs', () => {
  assert.match(app, /src="chathist\.js/);
  assert.match(app, /HKEY = 'abf_chat_' \+ .*\(ZZ \? '_zz' : ''\)/);
  assert.match(app, /var save = function \(\) \{ store\(HKEY, JSON\.stringify\(realOnly\(hist\)/);
  assert.match(app, /if \(!key \|\| ZZ\) return Promise\.resolve\(\)/);       // push
  assert.match(app, /if \(!key \|\| ZZ \|\| pulling \|\| busy\)/);            // pull
  assert.match(app, /hist = realOnly\(d\.conv\.hist\)/);
});
test('no raw store(HKEY, ... hist) write that skips the filter', () => {
  const raw = app.split('\n').filter((l) => /store\(HKEY, JSON\.stringify\(hist\.slice/.test(l) && !/realOnly\(hist\)/.test(l) && !/hist = realOnly\(/.test(l));
  assert.deepStrictEqual(raw, []);
});
test('practice view sends ?zz=1 to the team, assign and Bell calls (engine hides test data otherwise, 12/19)', () => {
  const bell = fs.readFileSync(path.join(__dirname, '../../bell.js'), 'utf8');
  assert.match(bell, /notify\/inbox\?limit=50' \+ \(\/\[\?&\]zz=1/);
  for (const r of ["'/api/dash/todo-team'", "'/api/auth/users'"]) assert.ok(app.split(r).slice(1).every((x) => /^ \+ \(\/\[\?&\]zz=1/.test(x)), r + ' calls must pass zz=1 in practice mode');
});
test('people pickers and To-do lists drop practice names outside practice mode (staging 12/19: ZZ office, zz Tony, Sam ZZ, zz.credit.reviewer@sandbox.invalid)', () => {
  for (const n of ['ZZ office', 'ZZ office2', 'zz Tony', 'Sam ZZ', 'ZZ', 'zz', 'zz.credit.reviewer@sandbox.invalid', 'ZZ Test coord']) assert.ok(H.isTestPerson(n), n);
  for (const n of ['Kyle', 'Mary', 'Sam', 'Julio', 'Tony Leon', 'Reviewer', 'Pizza Place']) assert.ok(!H.isTestPerson(n), n);
  assert.ok(H.isTestPerson({ name: 'Someone', email: 'mike+zzpm@kdbla.com' }));
  assert.ok(H.isTestTodo({ job: 'zz-test-sched', person: 'Kyle', title: 'x' }) && H.isTestTodo({ job: '3501 Glenrose Ave.', person: 'ZZ Test owner', title: 'x' }) && H.isTestTodo({ job: '', person: 'Michael', title: 'QA check to-do QAA1211' }));
  assert.ok(!H.isTestTodo({ job: '3501 Glenrose Ave.', person: 'Kyle', title: 'Confirm all windows are air sealed before the blower door test' }));
  assert.match(app, /todos = \(ZZ \|\| !window\.bfChatHist\) \? d\.items : d\.items\.filter/);          // To-do list + the Everyone/person chips built from it
  assert.match(app, /isTestPerson\(n\)/);                                                          // request form "Send to"
  assert.match(app, /isTestPerson\(x\)\) return;   \/\/ practice people only in practice mode/);     // lead team list
  assert.match(app, /isTestPerson\(m\) : \/\^ZZ/);                                                  // assign buttons
});
