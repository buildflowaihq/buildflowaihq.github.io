// node test/unit/team-review-1218.test.js : fixes from the 12/18 review of the team's real actions.
// 1. A deleted schedule item never shows on the phone Schedule, and a phone Remove reloads the list at once.
// 2. A photo whose words say receipt / invoice / bill goes to the receipt (draft bill) path for every role, not the site-photo filer.
// 3. An earlier message that never got an answer is not sent as context with the next ask.
// 4. A To-do says who it is for and who it is from where the person first sees it (phone Home card shows the meta and the first detail lines; a copy shows "for <owner>").
const fs = require('fs'), path = require('path'); let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const app = fs.readFileSync(path.join(__dirname, '../../app.html'), 'utf8'), ps = fs.readFileSync(path.join(__dirname, '../../phoneshell.js'), 'utf8');
ok(/wcache\[w\]\.items\.forEach\(function \(i\) \{\s*if \(i\.status === 'deleted'\) return;/.test(ps), 'phone Schedule skips deleted items');
ok(/path === '\/api\/item' \|\| path === '\/api\/delete'\)\) \{ try \{ loadLive\(\); \}/.test(app), 'a Remove reloads the schedule');
const m = /var BILL_PHOTO_RX = (\/.*?\/i);/.exec(app); ok(!!m, 'bill-words rule exists');
if (m) { const rx = eval(m[1]); ['Glenrose invoice for deluxe toilet rental', 'receipt for lumber', 'Home Depot bill'].forEach((t) => ok(rx.test(t), 'bill words: ' + t)); ['framing progress', 'Billy on site', 'kitchen photos'].forEach((t) => ok(!rx.test(t), 'not bill words: ' + t)); }
ok(/\(receiptRole\(\) \|\| BILL_PHOTO_RX\.test\(what\)\) \? receiptFlow\(/.test(app), 'bill words route photos to the receipt flow for every role');
const f = /var msgs = hist(\.filter\(function \(x, i, a\) \{[^}]*\}\))\.filter\(function \(x\) \{ return x\.text; \}\)\.slice\(-24\)/.exec(app); ok(!!f, 'unanswered earlier messages are dropped from context');
if (f) { const drop = eval('(function(a){return a' + f[1] + ';})'); const h = [{ role: 'user', text: 'mark survey done' }, { role: 'assistant', text: 'done' }, { role: 'user', text: 'Glenrose invoice for toilet rental' }, { role: 'user', text: 'Do this to-do for Mary' }];
  ok(drop([{ role: 'user', text: 'draft a CO' }, { role: 'assistant', text: '', card: {} }, { role: 'user', text: 'make it $500' }]).length === 3, 'a message answered by a card only is kept');
  const r = drop(h); ok(r.length === 3 && !r.some((x) => /toilet/.test(x.text)) && r[2].text === 'Do this to-do for Mary', 'the unanswered photo note is left out, the new ask stays last'); }
ok(!/#psTodoHost \.item \.d,#psTodoHost \.item \.auto\{display:none\}/.test(ps) && /#psTodoHost \.item \.d\{[^}]*-webkit-line-clamp:2/.test(ps), 'phone Home To-do card shows the first lines of the detail (who it is for / from)');
const cm = /function copyOf\(t\) \{ (var m = .*?); return m \? m\[1\] : ''; \}/.exec(app); ok(!!cm, 'copy rule exists');
if (cm) { const copyOf = eval('(function(t){' + cm[1] + '; return m ? m[1] : \'\';})'); ok(copyOf({ source: "Copy of Joe's To-do" }) === 'Joe', 'copy by source'); ok(copyOf({ source: 'Assigned by Lee', detail: "Copy for Rae: this is Joe's job, from Lee." }) === 'Joe', 'copy by detail'); ok(copyOf({ source: 'Ask BuildFlow', detail: 'x' }) === '', 'not a copy'); }
ok(/copyOf\(t\) \? 'for ' \+ copyOf\(t\) : '', assignedBy\(t\) \? 'from ' \+ assignedBy\(t\)/.test(app), 'To-do meta line shows "for <owner>" then "from <sender>"');
// 5. Staff never see a platform person in a To-do source tag (the card's "from X" is read from the source).
ok(/\['title', 'detail', 'note', 'auto', 'source'\]\.forEach\(function \(f\) \{ if \(t\[f\]\) t\[f\] = String\(t\[f\]\)\.replace/.test(app), 'staff view masks the platform name in the To-do source too');
// 6. Coordinator review 12/18: a Do it answer is never a printable "Prepared by BuildFlowAI" sheet (only Help me is), the receipt/photo job picker is styled, a tap while a card waits says why.
ok((app.match(/msg\.onTodo && msg\.prep && !msg\.dcard && msg\.role !== 'user'/g) || []).length === 2, 'prep sheet and Print button only for a Help me answer with no question card');
ok(/pendingOn = t\.id; pendingTitle = t\.title; pendingIsPrep = true; show\('chat'\);\n    var k = prepKind\(t\);/.test(app), 'only Help me marks the answer as a prep sheet');
ok(/ai\.prep = pendingIsPrep;/.test(app) && /if \(ai\.onTodo && ai\.prep && \(ai\.text \|\| ''\)\.length > 150\) prepSave/.test(app), 'the prep flag is carried and only preps are kept as sheets');
ok(/\.bf-pick\{[^}]*background:var\(--card\);color:var\(--ink\);border:1\.5px solid var\(--line\)/.test(app), 'receipt and photo job pickers use the app styling, not a plain white select');
ok(/if \(busy && what\) \{ var bh = \$\('hint'\);[^}]*Answer the question above first/.test(app), 'a tap while a card waits says why in one line and keeps the words');
// 7. Next round (coordinator 12/18): a To-do shows the job's NAME everywhere it prints a job (stored ids like "3501-glenrose-ave" read as the job name; unknown text stays as typed).
const jn = /  function todoJobName\(v\) \{([\s\S]*?)\n/.exec(app); ok(!!jn, 'job-name helper exists');
if (jn) { const mk = (jobs) => { global.window = { dashJobs: () => jobs }; return eval('(function(v){' + jn[1].replace(/\}\s*$/, '') + '})'); };
  const f2 = mk([{ id: '3501-glenrose-ave', name: '3501 Glenrose Ave' }, { id: 'loma', name: '320 W Loma Alta' }]);
  ok(f2('3501-glenrose-ave') === '3501 Glenrose Ave', 'job id shows the job name'); ok(f2('loma') === '320 W Loma Alta', 'short job id shows the name');
  ok(f2('320-w-loma-alta') === '320 W Loma Alta', 'slug of the name shows the name'); ok(f2('Some other place') === 'Some other place', 'unknown text stays as typed'); ok(f2('') === '', 'no job, nothing');
  ok(mk([])('3501-glenrose-ave') === '3501 Glenrose Ave', 'a job this person cannot see reads as words, never a raw id'); ok(mk([])('320-w-loma-alta-rd') === '320 W Loma Alta Rd', 'id words keep numbers, capitalise the rest'); }
ok(!/var meta = \[t\.job,/.test(app) && /var meta = \[todoJobName\(t\.job\),/.test(app), 'To-do card meta uses the job name');
ok(/esc\(\[todoJobName\(t\.job\), st\]/.test(app), 'Assigned out rows use the job name');
ok(!/\(t\.job \? ' \(' \+ t\.job \+ '\)' : ''\)/.test(app), 'Do it / Help me text uses the job name, not the id');
ok(/\{ id: '', name: todoJobName\(t\.job\) \}/.test(app), 'phone My Tasks falls back to the job name');
ok(/if \(\/\^Michael\( Kovacs\)\?\$\/\.test\(String\(t\.person \|\| ''\)\)\) t\.person = 'BuildFlowAI';/.test(app), 'staff never see the platform owner as a To-do person or filter chip');
ok(/var platformMe = TEAM\.some\(/.test(app) && /if \(!platformMe\) todos\.forEach/.test(app) && !/if \(!admin\) todos\.forEach\(function \(t\) \{ \['title'/.test(app), 'owners marked admin by the To-do service are masked too (only the platform person sees the name)');
process.exit(bad ? 1 : 0);

