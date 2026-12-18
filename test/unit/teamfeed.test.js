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
  assert.ok(h.includes('Kyle Test</span> added a Change Order draft') && h.includes('CO 0004 · Kitchen window · $16,912.50') && h.includes('data-tf-open'), 'who, what, detail, amount, link');
  assert.ok(h.includes('ZZ Job A') && h.includes('ZZ Job B'), 'all jobs: rows say the job');
  assert.ok(/data-tf-f="person"[\s\S]*Everyone/.test(h) && /data-tf-f="type1"[\s\S]*All types/.test(h) && /data-tf-f="days"/.test(h), 'phone pills: Everyone, All types, date range');
  assert.ok(h.includes('class="ps-date"'), 'phone pills use the phone shell\'s own select style');
  const one = b.F.html('phone', 'zz-a', legacy);
  assert.ok(!one.includes('ZZ Job A') && !one.includes('Rough plumbing'), 'one job: no job name on rows, other jobs left out');
  // 3. older rows still render
  for (const t of ['Daily log added: Framing check (Pat Owner)', 'Site note added: Check the beam (Framing)', 'Message sent: Hello (Mary Kovacs)', 'Bill: Lumber (Tony Field)']) assert.ok(h.includes(t), 'older row still renders: ' + t);
  assert.equal((h.match(/Rough plumbing/g) || []).length, 1, 'a schedule move is shown once (typed row wins over the older log line)');
  const page = b.F.html('page', 'all', legacy);
  assert.ok(/<label class="bf-chk"><input type="checkbox" data-tf-t="co"> Change orders<\/label>/.test(page) && page.includes('Performed by') && page.includes('All jobs (2)'), 'desktop side panel: job, performed by, type checkboxes in the app\'s bf-chk style');
  const card = b.F.html('card', 'all', legacy);
  assert.ok(card.includes('Recent activity from your team') && card.includes('data-tf-all="all"') && card.includes('See all activity'), 'desktop card: same title, plus See all activity');
  // filters (client side, among what the server allowed)
  b.listeners.change[0]({ target: { value: 'Sam', getAttribute: (k) => (k === 'data-tf-f' ? 'person' : null), hasAttribute: () => false } });
  h = b.F.html('phone', 'all', legacy); assert.ok(h.includes('moved a schedule item') && !h.includes('Change Order draft'), 'Performed by filter');
  b.listeners.change[0]({ target: { value: '', getAttribute: (k) => (k === 'data-tf-f' ? 'person' : null), hasAttribute: () => false } });
  b.listeners.change[0]({ target: { value: 'po', getAttribute: (k) => (k === 'data-tf-f' ? 'type1' : null), hasAttribute: () => false } });
  h = b.F.html('phone', 'all', legacy); assert.ok(h.includes('issued a Purchase Order') && !h.includes('Change Order draft') && !h.includes('Daily log added'), 'Type filter');

  // money off: the server sent no amount; the row says so for CO/PO, never shows a figure
  const noMoney = rows.map((r) => { const x = Object.assign({}, r); delete x.amount; return x; });
  b = boot({ ok: true, rows: noMoney, people: [], groups: [['co', 'Change orders']], money: false }); b.F.init({ base: 'https://chat.test', key: 'bf_pm' }); await tick();
  h = b.F.html('phone', 'all', []);
  assert.ok(!/\$\d/.test(h) && h.includes('amount hidden'), 'See money off: no figure anywhere, "amount hidden" on change order rows');
  // every row opens the item it names: a field/PM app has no Change orders or PO page (app.html navGroups), so those rows and type pills are not shown
  b = boot({ ok: true, rows: noMoney, people: [], groups: [['co', 'Change orders'], ['po', 'Purchase orders'], ['sched', 'Schedule']], money: false });
  b.F.init({ base: 'https://chat.test', key: 'bf_field' }); await tick();
  b.F.html('phone', 'all', []);
  const fieldNav = [{ name: 'Jobs', pages: [{ id: 'summary' }] }, { name: 'Project Management', pages: [{ id: 'sched' }, { id: 'logs' }] }];
  b.win.dashNav = () => fieldNav;
  h = b.F.html('phone', 'all', []);
  assert.ok(h.includes('moved a schedule item') && !h.includes('Change Order draft') && !h.includes('Purchase Order') && !/value="co"|value="po"/.test(h), 'a row the person cannot open (no Change orders / PO page for their role) is not shown, nor its type pill');
  b.win.dashNav = () => fieldNav.concat([{ name: 'Financial', pages: [{ id: 'co' }, { id: 'fpo' }] }]);
  h = b.F.html('phone', 'all', []);
  assert.ok(h.includes('Change Order draft') && h.includes('issued a Purchase Order'), 'with those pages in the person\'s app, the rows show and open');
  console.log('ok team feed');
})().catch((e) => { console.error(e); process.exit(1); });
