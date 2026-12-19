// Team activity feed (12/18). node --test test/unit/teamfeed.test.js
// 1. Off until the server says on: every existing place draws exactly what it drew before (same tabs, same card, same rows).
// 2. On: rows show who + what + detail + a link; all-jobs rows carry the job name, per-job rows do not; amounts only when the server sent one.
// 3. The older row types (Daily log added, Site note added, Message sent, schedule log lines, Buildertrend-synced) still render.
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..');
const src = fs.readFileSync(path.join(ROOT, 'teamfeed.js'), 'utf8');
function boot(answer) {
  const listeners = {}, calls = [];
  const document = { addEventListener: (t, f) => { (listeners[t] = listeners[t] || []).push(f); }, getElementById: () => null, createElement: () => ({}), head: { appendChild() {} } };
  const win = { dashJobs: () => [{ id: 'zz-a', name: 'ZZ Job A' }, { id: 'zz-b', name: 'ZZ Job B' }] };
  const ctx = { window: win, document, location: { search: '' }, Date, Math, JSON, String, Number, Object, Array, isNaN, console, setTimeout,
    fetch: (u, o) => { calls.push({ u, o }); return Promise.resolve({ json: () => Promise.resolve(answer) }); } };
  vm.createContext(ctx); vm.runInContext(src, ctx);
  return { F: win.BFTeamFeed, calls, listeners, win };
}
const tick = () => new Promise((r) => setTimeout(r, 0));
const now = Date.now(), iso = (minAgo) => new Date(now - minAgo * 60000).toISOString();
const legacy = [
  { date: 'Dec 18', iso: iso(5).slice(0, 10), job: 'zz-a', text: 'Daily log added: Framing check (Pat Owner)', kind: 'log', actor: 'Pat Owner', at: iso(5) },
  { date: 'Dec 18', iso: iso(6).slice(0, 10), job: 'zz-a', text: 'Site note added: Check the beam (Framing)' },
  { date: 'Dec 18', iso: iso(7).slice(0, 10), job: 'zz-b', text: 'Message sent: Hello (Mary Kovacs)' },
  { date: 'Dec 18', iso: iso(8), job: 'zz-b', text: 'Schedule item moved: Rough plumbing to 2026-12-28 (Sam)', live: true },
  { date: 'Dec 18', iso: iso(9).slice(0, 10), job: 'zz-a', text: 'Bill: Lumber (Tony Field)' }];
const rows = [
  { id: '1', type: 'co.draft', group: 'co', actor: 'Kyle Test', action: 'added a Change Order draft', detail: 'CO 0004 · Kitchen window', job: 'zz-a', job_name: 'ZZ Job A', at: iso(1), link: { pg: 'co', job: 'zz-a', item: 'c1', needle: 'Kitchen window' }, amount: 16912.5 },
  { id: '2', type: 'sched.moved', group: 'sched', actor: 'Sam', action: 'moved a schedule item', detail: 'Rough plumbing · Dec 21 → Dec 28', job: 'zz-b', job_name: 'ZZ Job B', at: iso(8.5), link: { pg: 'sched', job: 'zz-b', item: 'it1' } },
  { id: '3', type: 'po.issued', group: 'po', actor: 'Kyle Test', action: 'issued a Purchase Order', detail: 'PO 0012 · Framing lumber', job: 'zz-a', job_name: 'ZZ Job A', at: iso(30), link: { pg: 'fpo', job: 'zz-a', item: 'p1' } }];

(async () => {
  // 1. off: not ready, so the app keeps its old drawing
  let b = boot({ ok: true, off: true, rows: [] }); b.F.init({ base: 'https://chat.test', key: 'bf_x' }); await tick();
  assert.equal(b.F.ready(), false, 'feed switched off on the server = not ready');
  assert.ok(b.calls[0].u.startsWith('https://chat.test/api/feed?') && b.calls[0].o.headers.Authorization === 'Bearer bf_x', 'asks the server with the person\'s own key');
  b = boot({ ok: false, error: 'down' }); b.F.init({ base: 'https://chat.test', key: 'bf_x' }); await tick(); assert.equal(b.F.ready(), false, 'server error = not ready (old drawing)');
  const app = fs.readFileSync(path.join(ROOT, 'app.html'), 'utf8'), ps = fs.readFileSync(path.join(ROOT, 'phoneshell.js'), 'utf8');
  assert.ok(/\[\['sum', 'Summary'\], \['feed', 'Activity Feed'\]\]/.test(app) && /data-ps-act="htab:sum">Summary<\/button><button type="button" class="' \+ \(homeTab === 'feed' \? 'on' : ''\) \+ '" data-ps-act="htab:feed">Activity Feed/.test(ps), 'the Summary | Activity Feed tabs are unchanged (app and phone shell)');
  assert.ok(/return activityGrouped\(oldList\)/.test(app) && /\(act\.length \? activityGrouped\(act\) : ''\)/.test(app), 'feed off: the desktop card falls back to the old activity card');
  assert.ok(/if \(!d\.activity\.length\) return h \+ '<div class="psp-card psp-muted">No activity yet\.<\/div>'/.test(ps) && /esc\(a\.text\) \+ '<\/span><\/div>'/.test(ps), 'feed off: the phone shell feed list is the old one, untouched');
  assert.ok(/'Recent activity from your team'/.test(app) && /Recent activity from your team/.test(src), 'same card title in the same place');

  // 2. on
  b = boot({ ok: true, rows, people: ['Kyle Test', 'Sam'], groups: [['co', 'Change orders'], ['po', 'Purchase orders'], ['sched', 'Schedule']], money: true });
  b.F.init({ base: 'https://chat.test', key: 'bf_x' }); await tick();
  assert.equal(b.F.ready(), true);
  let h = b.F.html('phone', 'all', legacy);
  assert.ok(h.includes('<b>Added a Change Order draft</b>') && h.includes('Kyle Test') && h.includes('CO 0004 · Kitchen window · $16,912.50') && h.includes('data-tf-open'), 'who, what, detail, amount, link');
  assert.ok(h.includes('ZZ Job A') && h.includes('ZZ Job B'), 'all jobs: rows say the job');
  assert.ok(/data-tf-f="person"[\s\S]*Everyone/.test(h) && /data-tf-f="type1"[\s\S]*All types/.test(h) && /data-tf-f="days"/.test(h), 'phone pills: Everyone, All types, date range');
  assert.ok(h.includes('class="ps-date"'), 'phone pills use the phone shell\'s own select style');
  const one = b.F.html('phone', 'zz-a', legacy);
  assert.ok(!one.includes('ZZ Job A') && !one.includes('Rough plumbing'), 'one job: no job name on rows, other jobs left out');
  // 3. older rows still render
  // 12/19e: a daily log reads like every other row: bold actor first, "<actor> added a daily log: <title>", chip Daily log (the stored text stays as it was)
  assert.ok(h.includes('<b>Added a daily log: Framing check</b>') && h.includes('Pat Owner') && !h.includes('Daily log added: Framing check'), 'daily log row: headline is what happened, the person is in the small line');
  for (const t of ['Note added: Check the beam (Framing)', 'Message sent: Hello (Mary Kovacs)', 'Bill: Lumber (Tony Field)']) assert.ok(h.includes(t), 'older row still renders: ' + t);
  // 12/19 Site Note dropped everywhere: an older site-note row keeps its exact note text, labelled "Note" (sentence and chip), filed under Daily logs, opens the old notes
  for (const mode of ['phone', 'page', 'card']) { const x = b.F.html(mode, 'all', legacy); assert.ok(!/site note/i.test(x), mode + ': the words "Site note" are shown nowhere'); }
  const nIdx = h.indexOf('Note added: Check the beam (Framing)'), nRow = h.slice(nIdx, h.indexOf('</div></div></div>', nIdx));
  assert.ok(/tf-chip tf-log">Note</.test(nRow), 'older note row: chip says Note (not Daily log, not Site note)');
  const kindNote = b.F.html('phone', 'zz-c', [{ date: 'Dec 10', iso: '2026-12-10', job: 'zz-c', text: 'Site note added: Order more tile', kind: 'note', actor: 'Pat Owner', at: '2026-12-10T17:00:00Z' }]);
  assert.ok(kindNote.includes('Note added: Order more tile') && /tf-chip tf-log">Note</.test(kindNote) && !/site note/i.test(kindNote), 'a kind:note row: exact note text, labelled Note');
  assert.equal(legacy[1].text, 'Site note added: Check the beam (Framing)', 'the stored row itself is never changed (history stays)');
  assert.equal((h.match(/Rough plumbing/g) || []).length, 1, 'a schedule move is shown once (typed row wins over the older log line)');
  const page = b.F.html('page', 'all', legacy);
  assert.ok(/<label class="bf-chk"><input type="checkbox" data-tf-t="co"> Change orders<\/label>/.test(page) && page.includes('Performed by') && page.includes('All jobs (2)'), 'desktop side panel: job, performed by, type checkboxes in the app\'s bf-chk style');
  const card = b.F.html('card', 'all', legacy);
  assert.ok(card.includes('Recent activity from your team') && card.includes('data-tf-all="all"') && card.includes('See all activity'), 'desktop card: same title, plus See all activity');
  // filters (client side, among what the server allowed)
  b.listeners.change[0]({ target: { value: 'Sam', getAttribute: (k) => (k === 'data-tf-f' ? 'person' : null), hasAttribute: () => false } });
  h = b.F.html('phone', 'all', legacy); assert.ok(h.includes('Moved a schedule item') && !h.includes('Change Order draft'), 'Performed by filter');
  b.listeners.change[0]({ target: { value: '', getAttribute: (k) => (k === 'data-tf-f' ? 'person' : null), hasAttribute: () => false } });
  b.listeners.change[0]({ target: { value: 'po', getAttribute: (k) => (k === 'data-tf-f' ? 'type1' : null), hasAttribute: () => false } });
  h = b.F.html('phone', 'all', legacy); assert.ok(h.includes('Issued a Purchase Order') && !h.includes('Change Order draft') && !h.includes('Daily log added'), 'Type filter');

  // money off: the server sent no amount; the row says so for CO/PO, never shows a figure
  const noMoney = rows.map((r) => { const x = Object.assign({}, r); delete x.amount; return x; });
  b = boot({ ok: true, rows: noMoney, people: [], groups: [['co', 'Change orders']], money: false }); b.F.init({ base: 'https://chat.test', key: 'bf_pm' }); await tick();
  h = b.F.html('phone', 'all', []);
  assert.ok(!/\$\d/.test(h) && !h.includes('Change Order draft') && h.includes('Moved a schedule item'), 'See money off: no figure anywhere and no change order rows (12/18b: the finance pages refuse this login, so its rights have no CO page)');
  // every row opens the item it names: a field/PM app has no Change orders or PO page (app.html navGroups), so those rows and type pills are not shown
  b = boot({ ok: true, rows: noMoney, people: [], groups: [['co', 'Change orders'], ['po', 'Purchase orders'], ['sched', 'Schedule']], money: true });
  b.F.init({ base: 'https://chat.test', key: 'bf_field' }); await tick();
  b.F.html('phone', 'all', []);
  const fieldNav = [{ name: 'Jobs', pages: [{ id: 'summary' }] }, { name: 'Project Management', pages: [{ id: 'sched' }, { id: 'logs' }] }];
  b.win.dashNav = () => fieldNav;
  h = b.F.html('phone', 'all', []);
  assert.ok(h.includes('Moved a schedule item') && !h.includes('Change Order draft') && !h.includes('Purchase Order') && !/value="co"|value="po"/.test(h), 'a row the person cannot open (no Change orders / PO page for their role) is not shown, nor its type pill');
  b.win.dashNav = () => fieldNav.concat([{ name: 'Financial', pages: [{ id: 'co' }, { id: 'fpo' }] }]);
  h = b.F.html('phone', 'all', []);
  assert.ok(h.includes('Change Order draft') && h.includes('Issued a Purchase Order'), 'with those pages in the person\'s app, the rows show and open');
  // 12/18b RIGHTS, not role names: a change order row needs the server's finance rights (money:true, the finance route gate's own test on see_financials / field)
  // AND the CO page in this person's menu. A PM with See money off: the server says money:false -> no CO row even if a menu had the page.
  b = boot({ ok: true, rows: noMoney, people: [], groups: [['co', 'Change orders'], ['sched', 'Schedule']], money: false }); b.F.init({ base: 'https://chat.test', key: 'bf_pm' }); await tick();
  b.win.dashNav = () => fieldNav.concat([{ name: 'Financial', pages: [{ id: 'co' }, { id: 'fpo' }] }]);
  h = b.F.html('phone', 'all', []); assert.ok(!h.includes('Change Order draft') && !/value="co"/.test(h), 'rights say no finance pages (money:false): no change order row or pill, whatever the menu');
  b = boot({ ok: true, rows: noMoney, people: [], groups: [['co', 'Change orders'], ['sched', 'Schedule']], money: true }); b.F.init({ base: 'https://chat.test', key: 'bf_pm2' }); await tick();
  b.win.dashNav = () => fieldNav;
  h = b.F.html('phone', 'all', []); assert.ok(!h.includes('Change Order draft'), 'rights allow it but this app has no Change orders page: still not shown (a row must open its item)');

  // 12/18b PHONE PILLS FIT AT 390: short labels on the phone, long words on the desktop panel; pills wrap instead of cutting a word
  b = boot({ ok: true, rows, people: ['Kyle Testerson', 'Sam'], groups: [['co', 'Change orders'], ['po', 'Purchase orders'], ['inv', 'Invoices & payments'], ['files', 'Photos & files'], ['sched', 'Schedule']], money: true });
  b.F.init({ base: 'https://chat.test', key: 'bf_x' }); await tick();
  h = b.F.html('phone', 'all', legacy);
  const opts = (f) => { const m = new RegExp('data-tf-f="' + f + '"[^>]*>([\\s\\S]*?)</select>').exec(h); return m ? [...m[1].matchAll(/>([^<]*)<\/option>/g)].map((x) => x[1]) : []; };
  assert.deepStrictEqual(opts('days'), ['7 days', '30 days', '90 days'], 'phone date pill: short labels (no "Last 30 da")');
  assert.deepStrictEqual(opts('type1'), ['All types', 'COs', 'POs', 'Invoices', 'Files', 'Schedule'], 'phone type pill: short labels');
  assert.ok(opts('days').concat(opts('type1'), ['Everyone']).every((t) => t.length <= 9), 'every default phone pill label is 9 characters or less');
  const pg2 = b.F.html('page', 'all', legacy); assert.ok(pg2.includes('Last 30 days') && pg2.includes('Invoices &amp; payments'), 'desktop side panel keeps the long words');
  assert.ok(/\.tf-pills\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/.test(src), 'three equal pills in one row (the phone Home grid pattern)');
  assert.deepStrictEqual(opts('person'), ['Everyone', 'Kyle T.', 'Sam'], 'phone person pill: short names (the value stays the full name)');
  assert.ok(/<option value="Kyle Testerson">Kyle T\.<\/option>/.test(h), 'the filter value is the full name');

  // 12/18b TIMES IN THE VIEWER'S ZONE (the test machine may run in UTC): the server's tz wins, then the dashboard's, never the device's when one is known
  const at = '2026-12-18T21:10:00.000Z';
  b = boot({ ok: true, rows: [{ id: 't', type: 'todo.created', group: 'todo', actor: 'Kyle Test', action: 'added a To-do', detail: 'Order hinges', job: 'zz-a', job_name: 'ZZ Job A', at, link: { pg: 'todo', job: 'zz-a' } }], people: [], groups: [['todo', 'To-dos']], money: true, tz: 'America/Los_Angeles' });
  b.F.init({ base: 'https://chat.test', key: 'bf_tz' }); await tick();
  h = b.F.html('phone', 'all', []);
  assert.ok(h.includes('1:10 PM') && h.includes('DEC 18') && !h.includes('9:10 PM'), 'server zone America/Los_Angeles: 21:10 UTC shows 1:10 PM, Dec 18 (not the UTC 9:10 PM): ' + h.slice(0, 300));
  b = boot({ ok: true, rows: [{ id: 't', type: 'todo.created', group: 'todo', actor: 'K', action: 'added a To-do', detail: 'x', job: 'zz-a', at: '2026-12-19T03:30:00.000Z', link: { pg: 'todo', job: 'zz-a' } }], people: [], groups: [], money: true, tz: 'America/New_York' });
  b.F.init({ base: 'https://chat.test', key: 'bf_tz2' }); await tick();
  h = b.F.html('phone', 'all', []); assert.ok(h.includes('10:30 PM') && h.includes('DEC 18'), 'America/New_York: 03:30 UTC on Dec 19 is 10:30 PM on Dec 18 (day header follows the zone too)');
  b = boot({ ok: true, rows: [{ id: 't', type: 'todo.created', group: 'todo', actor: 'K', action: 'added a To-do', detail: 'x', job: 'zz-a', at, link: { pg: 'todo', job: 'zz-a' } }], people: [], groups: [], money: true });
  b.win.dashTz = () => 'America/Chicago'; b.F.init({ base: 'https://chat.test', key: 'bf_tz3' }); await tick();
  h = b.F.html('phone', 'all', []); assert.ok(h.includes('3:10 PM'), 'no zone from the server: the dashboard zone (window.dashTz)');
  assert.ok(/window\.dashTz = function \(\) \{ return S\.tz \|\| ''; \}/.test(app), 'app.html exposes the dashboard zone');
  // a daily log saved from the app (new-style row: kind log, actor, exact time) shows in the feed with its time in the viewer zone, in the Daily logs group
  b = boot({ ok: true, rows: [], people: [], groups: [['log', 'Daily logs']], money: false, tz: 'America/Los_Angeles' }); b.F.init({ base: 'https://chat.test', key: 'bf_log' }); await tick();
  h = b.F.html('phone', 'all', [{ date: 'Dec 18', iso: '2026-12-18', job: 'zz-a', text: 'Daily log added: ZZ footing inspection (ZZ Field)', kind: 'log', actor: 'ZZ Field', at }]);
  assert.ok(h.includes('<b>Added a daily log: ZZ footing inspection</b>') && h.includes('ZZ Field') && h.includes('1:10 PM') && h.includes('tf-log') && h.includes('>ZF<'), 'new-style daily log row: text, time in the viewer zone, Daily log chip, initials');
  // 12/19e legacy daily-log rows keep working: no actor field (actor read from the stored "(Person)" suffix), a title field (rows since 12/19e), a title with its own brackets, and no actor at all (old text kept)
  {
    const L = b.F._legacyRow;
    const r1 = L({ text: 'Daily log added: Daily log (ZZ Feed coord)', job: 'zz-a', iso: '2026-12-18' });
    assert.ok(r1.actor === 'ZZ Feed coord' && r1.action === 'added a daily log: Daily log' && r1.group === 'log', 'no actor field: actor from the "(Person)" suffix: ' + JSON.stringify(r1));
    const r2 = L({ text: 'Daily log added: Pour (east side) (Pat Owner)', kind: 'log', actor: 'Pat Owner', title: 'Pour (east side)' });
    assert.ok(r2.action === 'added a daily log: Pour (east side)', 'title field wins, its own brackets kept: ' + r2.action);
    const r3 = L({ text: 'Daily log added: Pour (east side) (Pat Owner)', kind: 'log', actor: 'Pat Owner' });
    assert.ok(r3.action === 'added a daily log: Pour (east side)', 'no title field: only the actor suffix is taken off: ' + r3.action);
    const r4 = L({ text: 'Daily log added: Pour (east side)', kind: 'log' });
    assert.ok(!r4.action && r4.text === 'Daily log added: Pour (east side)', 'no actor known (lower-case bracket is not a person): the old text is kept');
    const h4 = b.F.html('phone', 'all', [{ text: 'Daily log added: Pour (east side)', kind: 'log', job: 'zz-a', at }]);
    assert.ok(h4.includes('Daily log added: Pour (east side)') && h4.includes('tf-log">Daily log<'), 'no-actor row still renders, chip Daily log');
  }
  // 12/18c (Michael 12/18): the system and the platform's own people show as the company's PLATFORM NAME (server "platform", client setting platform_name),
  // never the word "System" and never a name written into this file. The avatar initials come from that name.
  b = boot({ ok: true, rows: [
    { id: 's1', type: 'todo.created', group: 'todo', actor: 'ZZ Platform Co', action: 'added a To-do', detail: 'Draw 2 ready to bill', job: 'zz-a', at, link: { pg: 'todo', job: 'zz-a' } },
    { id: 's2', type: 'todo.done', group: 'todo', actor: 'System', action: 'completed a To-do', detail: 'Old-server row', job: 'zz-a', at, link: { pg: 'todo', job: 'zz-a' } },
    { id: 's3', type: 'todo.done', group: 'todo', actor: '', action: 'completed a To-do', detail: 'Blank actor', job: 'zz-a', at, link: { pg: 'todo', job: 'zz-a' } }],
    people: ['ZZ Platform Co', 'System'], groups: [['todo', 'To-dos']], money: false, tz: 'America/Los_Angeles', platform: 'ZZ Platform Co' });
  b.F.init({ base: 'https://chat.test', key: 'bf_plat' }); await tick();
  h = b.F.html('phone', 'all', [{ date: 'Dec 18', iso: '2026-12-18', job: 'zz-a', text: 'Schedule synced (System)', kind: 'sched', at }]);
  assert.ok(!/>System</.test(h) && !/\bSystem\b/.test(h.replace(/<[^>]*>/g, ' ')), 'no row shows the word System: ' + h.replace(/<[^>]*>/g, ' ').slice(0, 400));
  assert.strictEqual((h.match(/<small>[^<]*ZZ Platform Co[^<]*<\/small>/g) || []).length, 3, 'system, old "System" and blank actors all show the platform name');
  assert.ok(h.includes('Schedule synced (ZZ Platform Co)') && (h.match(/>ZP<\/i>|>ZC<\/i>/g) || []).length >= 4, 'older rows too; avatar initials come from the platform name');
  assert.ok(!/<option[^>]*>System</.test(h) && /<option value="ZZ Platform Co">/.test(h), 'Performed by lists the platform name, never System');
  // 12/19: where the server built a job's daily-log / schedule rows from the records themselves (answer.covered), the older line of the same kind is not shown a second time
  b = boot({ ok: true, rows: [{ id: 'l1', type: 'log.added', group: 'log', actor: 'Pat Owner', action: 'added a daily log', detail: 'Framing check', job: 'zz-a', job_name: 'ZZ Job A', at: iso(5), link: { pg: 'logs', job: 'zz-a' } }], people: ['Pat Owner'], groups: [['log', 'Daily logs']], money: false, covered: { logs: ['zz-a'], schedule: ['zz-b'] } });
  b.F.init({ base: 'https://chat.test', key: 'bf_x' }); await tick();
  h = b.F.html('phone', 'all', legacy);
  assert.strictEqual((h.match(/Framing check/g) || []).length, 1, 'covered job: the daily log shows once (the record row), not again from the older line');
  assert.ok(!h.includes('Rough plumbing to 2026-12-28 (Sam)') && h.includes('Message sent: Hello (Mary Kovacs)') && h.includes('Note added: Check the beam (Framing)'), 'covered schedule line dropped; messages and older notes stay');
  // 12/19: photo rows show small pictures, loaded through the app's own picture loader with the person's sign-in (no URL from the server)
  b = boot({ ok: true, rows: [{ id: 'p1', type: 'log.files', group: 'log', actor: 'Pat Owner', action: 'added 2 photos to a daily log', detail: 'Framing check', job: 'zz-a', job_name: 'ZZ Job A', at: iso(5), link: { pg: 'logs', job: 'zz-a' }, thumbs: [{ id: 'ph1', name: 'a.jpg' }, { id: '../bad', name: 'x' }] }], people: ['Pat Owner'], groups: [['log', 'Daily logs']], money: false });
  b.F.init({ base: 'https://chat.test', key: 'bf_x' }); await tick();
  for (const mode of ['phone', 'page']) { h = b.F.html(mode, 'all', []); assert.ok(h.includes('data-tsrc="https://chat.test/api/photo/view?job=zz-a&amp;id=ph1&amp;size=thumb"') && !h.includes('bad'), mode + ': a picture per photo id, an odd id is dropped'); }
  // 12/19: a picked job is asked for by itself, so one busy job can never push another job's rows out of the newest-300 of an all-jobs fetch
  { const b = boot({ ok: true, rows: [], people: [], groups: [], money: false }); b.F.init({ base: 'https://chat.test', key: 'k' }); await tick(); const n0 = b.calls.length;
    b.F.html('phone', 'zz-a', []); await tick(); const last = b.calls[b.calls.length - 1];
    assert.ok(b.calls.length > n0 && /[?&]job=zz-a(&|$)/.test(last.u), 'picking a job fetches /api/feed with job=<that job>');
    b.F.html('phone', 'all', []); await tick(); assert.ok(!/job=/.test(b.calls[b.calls.length - 1].u), 'all jobs fetches without a job filter'); }
  // static: no hard-coded actor word or platform name in the app's feed file
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.ok(!/['"`]System['"`]/.test(code) && !/['"`]\(System\)['"`]/.test(code) && !/BuildFlowAI/.test(code), 'teamfeed.js has no literal "System" label and no hard-coded platform name');
  console.log('ok team feed');
})().catch((e) => { console.error(e); process.exit(1); });
