// node test/unit/phone-log-forms.test.js : phone Daily Log / To-do forms and "no Site note" rule (Michael 12/18)
const fs = require('fs'); let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const ps = fs.readFileSync(__dirname + '/../../phoneshell.js', 'utf8'), app = fs.readFileSync(__dirname + '/../../app.html', 'utf8');
const add = ps.slice(ps.indexOf("if (sheet === 'add')"), ps.indexOf("if (sheet === 'add')") + 2500).replace(/\/\*[\s\S]*?\*\//g, '');
const order = ['Daily Log', 'Bill or Receipt', 'Photos or files', 'To-do', 'Change order'].map(t => add.indexOf("'" + t));
ok(order.every((x, i) => x > 0 && (i === 0 || x > order[i - 1])), '+ sheet is BT Quick add order');
ok(!/'Site note'|Site Note|site note/i.test(add), '+ sheet has no Site note row');
ok(/id="psLogCam"[^>]*capture="environment"/.test(ps) || /id="psLogCam" accept="image\/\*" capture="environment"/.test(ps), 'camera input stays on the log form');
ok((ps.match(/micField\(/g) || []).length >= 4, 'mic on log title, notes and to-do fields');
ok(/bfPhoneSave\('dailylog'/.test(ps) && /bfPhoneSave\('todo'/.test(ps), 'Publish and Add save directly (no Ask BF card)');
ok(/label class="bf-chk"[^>]*><input type="checkbox" data-ps-act="vis:cli"/.test(ps), 'Client can see is a bf-chk toggle');
// no way to ADD a site note from any screen
ok(!/data-say="Add a site note/i.test(app) && !/say\('Site note'/.test(app), 'desktop has no add-site-note button or + menu chip');
ok(!/say\('Add a site note/i.test(ps), 'phone has no add-site-note hand-off');
ok(!/'Site notes?'|>Site notes?</i.test(app.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/ACT\.sitenote[\s\S]{0,900}/, '')), 'no visible "Site note" heading (old ones are "Earlier notes")');
ok(/tab\('dash'\)/.test(ps.slice(ps.indexOf('if (!landed)'), ps.indexOf('if (!landed)') + 200)), 'phone opens on Home, not Ask BF');
ok(/body\.ps-ask\.ps-phone \.top>\.tabs\{display:none/.test(ps) && /body\.ps-ask\.ps-phone #psBar/.test(ps), 'Ask BF home has the bottom bar and no top pill tabs');
ok(/body\.ps-on\.kb-open\.ps-typing #psTop\{display:none/.test(ps) && /scrollIntoView/.test(ps), 'keyboard: header steps aside and focused field scrolls into view');
ok(/co: function \(\) \{ return \(pgs\.co && !rcptRole\)/.test(ps) && /po: function \(\) \{ return \(pgs\.fpo && !rcptRole\)/.test(ps), '+ hides Change order and PO for no-money logins');
ok(/cfg\.plus/.test(ps) && JSON.parse(fs.readFileSync(__dirname + '/../../phone-shell.json', 'utf8')).plus.length === 8, '+ order lives in phone-shell.json (per client)');
ok(/\.bf-modal textarea[\s\S]{0,200}\.dk-mc textarea/.test(app) && /bfDictate\(b, f, h\)/.test(app), 'pop-up forms (message, CO, PO, bill) get the same in-field mic');
ok(/bf-logdraft/.test(ps), 'a half-typed log survives leaving the form and restarting the app');
ok(/Newest across every job/.test(app) && /Date\.parse\(String\(b\.at/.test(app), 'All jobs Home lists the newest daily logs across jobs, by saved time, with the job name');
ok(/title: String\(v\.title/.test(app) && /title: tt/.test(ps), 'photo log sends the typed title');
ok(/id = 'psToast'/.test(ps) && !/dash-toast/.test(ps), 'phone saves show one clear toast (To-do, photos, log)');
ok(/ps-form/.test(ps) && /\.app>\.top \*\{display:none/.test(ps), 'header icons hidden while a form is open');
ok(/timeZone: S\.tz/.test(app) && /bfTz/.test(ps), 'log date and time use the company time zone');
ok(/#psPage \.ps-fh\{position:sticky;top:0/.test(ps), 'form header (Close / title / Publish) stays pinned while typing');

// iPhone repeat 12/19: a receipt photo is never filed as a site photo/log from the phone receipt path; a reload mid-log reopens the draft.
{ const i = app.indexOf('window.bfPhoneReceipt = function'), blk = app.slice(i, app.indexOf('window.bfPhoneSave', i));
  ok(i > 0 && !/bfPhoneSave\(/.test(blk) && !/Site photos/.test(blk), 'phone receipt path never saves a daily log');
  ok(!/notes:\s*'Site photos'/.test(app), 'no code files a "Site photos" log');
  ok(/bf-logopen/.test(ps) && /setView\('compose'\)/.test(ps), 'log form reopens after a reload'); }

// Michael 12/19: same names on desktop and phone; no Site Note card or Note chip anywhere.
{ const ec = fs.readFileSync(__dirname + '/../../entry-confirm.js', 'utf8');
  ok(!/Site Note|Add site note/.test(ec), 'no Site Note card in the Ask BF confirm cards');
  ok(/confirm: 'Publish'/.test(ec) && /l: 'Client can see'/.test(ec) && !/Post log|Who sees it/.test(ec), 'desktop Daily Log card says Publish + Client can see, like the phone');
  ok(!/say\('Daily log'/.test(app) && />\+ Daily Log</.test(app) && !/>\+ Log</.test(app), 'desktop chips say Daily Log, not Log or Note');
  ok(!/\/api\/dash\/notes/.test(app), 'the app no longer posts a site note'); }

// 12/19 desktop = phone fields: same heading, Title, photos, date format, Notes prompt.
{ const ec = fs.readFileSync(__dirname + '/../../entry-confirm.js', 'utf8'), i = ec.indexOf('    dailylog: {'), blk = ec.slice(i, ec.indexOf('effects:', i));
  ok(/title: 'Add Daily Log'/.test(blk) && /photos: 1/.test(blk) && /Title \(optional\)/.test(blk) && /fmt: 1/.test(blk) && /Progress:\\nIssues:\\nMaterials Delivered:/.test(blk) && /check: \['client', 'internal'\]/.test(blk), 'desktop Daily Log card carries the same heading and fields as the phone form'); }

// 12/19 coordinator: photos on a half-typed log survive a reload (IndexedDB), and are cleared after Publish.
ok(/indexedDB\.open\('bf-logdraft'/.test(ps) && /idbFiles\.save\(logFiles\)/.test(ps) && /idbFiles\.save\(\[\]\)/.test(ps) && /idbFiles\.load\(/.test(ps), 'log photos are kept in the walk-away draft and cleared on Publish');

// 12/19 round 5: links in a To-do title/note are tappable; the app's own link becomes Open; a photo-only desktop log is allowed.
ok(/function linkify\(/.test(app) && /linkify\(esc\(scrubKeys\(t\.title\)\)\)/.test(app), 'To-do titles make web addresses tappable');
ok(/pictures alone are a log/.test(app), 'desktop Daily Log card accepts photos with no notes, like the phone');

// 12/19 feed thread: one Publish with photos = ONE log (the photo route writes the log). Never a log call plus a photo call.
{ const i = app.indexOf('ACT.dailylog = {'), blk = app.slice(i, app.indexOf('sendLog: function', i)), h = app.slice(app.indexOf('window.bfFilePhotoLog = function'), i);
  ok(/bfFilePhotoLog\(c, v, photos\)/.test(blk) && !/sendLog\(v, c\)\.then/.test(blk), 'desktop Daily Log with photos goes through the single photo/file call');
  ok(/\/api\/photo\/file/.test(h) && !/\/api\/dash\/log/.test(h), 'the photo helper makes one call and never a separate log call');
  const pb = app.slice(app.indexOf('window.bfPhoneSave = function'), app.indexOf('window.bfPhoneSave = function') + 700);
  ok(/if \(!files\.length\) return ACT\.dailylog\.send\(v, c\);/.test(pb) && /bfFilePhotoLog\(c, v, data\)/.test(pb), 'phone Publish with photos is the same single call'); }

// 12/19 coordinator: the Client can see tick is the approval; the log is shared and its photos follow it, desktop and phone, one call.
ok(/caption_client: cli/.test(app) && /client: cli/.test(app) && !/Photos are team only for now/.test(app), 'client-visible log with photos: tick shares the log and its photos (one photo/file call)');
ok(!/bfOpenForm\('dailylog', cj2/.test(ps), 'phone Publish with Client can see no longer detours through Ask BF');

// Dead taps (nightly QA 12/18): the whole "ready" row opens its record, buttons keep their own action.
(function () {
  var fs = require('fs'), path = require('path');
  var fin = fs.readFileSync(path.join(__dirname, '../../finance.js'), 'utf8');
  var css = fs.readFileSync(path.join(__dirname, '../../finance.css'), 'utf8');
  if (!/data-bf-rowopen="co:/.test(fin) || !/data-bf-rowopen="inv:/.test(fin)) throw new Error('bf-ready-row must open its record');
  if (!/\[data-bf-rowopen\]\{cursor:pointer/.test(css)) throw new Error('ready row needs pointer cursor');
})();

// Dead taps 12/19: Home action rows open the task, the whole Schedule card opens the item, Team checkboxes are 44px.
ok(/class="dk-bt-r" role="button" tabindex="0" data-actopen=/.test(app), 'Home action rows open the task');
ok(/psp-sc[^']*' \+ \(e\.done \? ' done' : ''\) \+ '" data-ps-act="item:'/.test(ps), 'whole Schedule card is tappable');
ok(/\.tm \.ck\{[^}]*min-height:44px/.test(fs.readFileSync(__dirname + '/../../auth.js', 'utf8')), 'Team checkbox rows are 44px tall');

// 12/19 Michael: Client can see starts ticked, per client (KDB on), phone and desktop; the person's own un-tick stands.
ok(/function logCli\(\)/.test(ps) && /bfEntryFlag\('dailylog', 'client_default'\)/.test(ps) && !/\(shares\.cli \? ' checked'/.test(ps), 'phone Client can see default comes from the client setting');
ok(/client_default && card\.type === 'dailylog'/.test(fs.readFileSync(__dirname + '/../../entry-confirm.js', 'utf8')), 'desktop Daily Log card honors the same setting');
ok(JSON.parse(fs.readFileSync(__dirname + '/../../entry-types.kdb.json', 'utf8')).types.dailylog.client_default === true, 'KDB has Client can see on by default');
ok(/window\.bfEntryFlag = /.test(app), 'app exposes the per-client switch to the phone shell');
// 12/19 Michael: the Notifications panel has an obvious way out: X top right, tap outside, Escape, back/swipe; buttons never wrap.
{ const bl = fs.readFileSync(__dirname + '/../../bell.js', 'utf8');
  ok(/class="bx" data-x="close"/.test(bl) && /&times;/.test(bl), 'Notifications has an X at the top right');
  ok(/popstate/.test(bl) && /Escape/.test(bl) && /id === 'bellPanel'\) closeBell\(\)/.test(bl), 'Notifications closes on back, Escape and a tap outside');
  ok(/#bellPanel \.bh\{[^}]*flex-wrap:nowrap/.test(bl) && /#bellPanel button\{white-space:nowrap\}/.test(bl), 'Notifications header buttons stay on one line'); }
// 12/19 Michael: no Record a meeting button on the Ask BF screen (+ has it); the + row still works through the hidden anchor.
ok(/<a class="recA" href="#record" data-rec hidden/.test(app) && /\.recA\[hidden\] \{ display:none !important/.test(app), 'Ask BF screen has no Record a meeting button');
ok(/a\[data-rec\]/.test(ps) && /rec: function|'rec'\)/.test(ps), 'the + sheet Record a meeting row still opens the recorder');
// 12/19 Michael: every album row says who sees it.
ok(/data-sh-album=/.test(app) && /Client sees ' \+ shown|'Client sees '/.test(app) && /bill\|receipt\|invoice/.test(app) && /'Team only'/.test(app), 'album rows say Client sees N or Team only (bills and receipts always Team only)');
// 12/19 Michael: + Receipt is photo first for everyone (no office Bill form on the phone +); Library and Files have their own icons.
ok(/row\('bill', 'Bill or Receipt', [^)]*'rcptcam'\)/.test(ps) && !/form:bill'\) *;? *\}/.test(ps.slice(ps.indexOf('receipt: function'), ps.indexOf('receipt: function') + 300)), 'phone + Bill or Receipt opens the camera for every login');
ok(/row\('img', 'Library'/.test(ps) && /row\('doc', 'Files'/.test(ps), 'Library and Files have their own icons');
ok(/toast\('Type or say the to-do first\.'\)/.test(ps), 'Add on an empty to-do says why instead of doing nothing');
// 12/19 coordinator: the receipt flow names the job the way the app's job list does (finance names differ: ZZ Test Sched vs ZZ Practice Job); one closing button on the saved screen.
{ const i = app.indexOf('window.bfAppJobName = function'), src = app.slice(i, app.indexOf('\n};', i) + 3);
  const mk = (jobs) => { const window = { dashJobs: () => jobs }; eval(src); return window.bfAppJobName; };   // eslint-disable-line no-eval
  const f = mk([{ id: 'zz-test-sched', name: 'ZZ Practice Job' }, { id: 'glenrose', name: '3501 Glenrose Ave.' }, { id: 'loma', name: '320 W Loma Alta Rd' }, { id: 'alameda-700', name: '700 Alameda' }]);
  ok(f('zz-test-sched', 'ZZ Test Sched') === 'ZZ Practice Job', 'same id: the app name');
  ok(f('3501-glenrose-ave', '3501 Glenrose Ave') === '3501 Glenrose Ave.', 'same words and a longer finance id: the app name');
  ok(f('320-w-loma-alta-rd', 'Loma') === '320 W Loma Alta Rd', 'app id inside the finance id: the app name');
  ok(f('something-else', 'Elsewhere') === 'Elsewhere', 'no match: the finance name stands'); }
ok(/byId\[j\.id\] = j; \}\)/.test(app) && /j\.name = window\.bfAppJobName\(j\.id, j\.name\)/.test(app), 'receipt flow uses the app job names');
ok(/sheet === 'rcpt' \? 'Done' : 'Close'/.test(ps) && !/class="psp-lnk" data-ps="close">Done/.test(ps), 'saved receipt screen has one closing button in its body (Done)');
process.exit(bad ? 1 : 0);
