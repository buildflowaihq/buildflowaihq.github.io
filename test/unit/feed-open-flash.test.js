// Team feed 12/18d (Run 3 finding): a feed row opens its item AND scrolls to it and flashes it with the app's "See it" outline (bf-seeflash).
// A To-do row finds the To-do by id even when it sits under "Done recently" and the person chip (e.g. "Reviewer") or the job picker would hide it.
// node --test test/unit/feed-open-flash.test.js   (zz data only, no network)
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..');
const feedSrc = fs.readFileSync(path.join(ROOT, 'teamfeed.js'), 'utf8'), app = fs.readFileSync(path.join(ROOT, 'app.html'), 'utf8');
const tick = () => new Promise((r) => setTimeout(r, 0));
const iso = (m) => new Date(Date.now() - m * 60000).toISOString();

(async () => {
  // 1. every row type hands its item to the page that opens it, then flashes it
  const rows = [
    { id: '1', type: 'todo.done', group: 'todo', actor: 'ZZ Feed field', action: 'completed a To-do', detail: 'ZZ feed retake todo 2330', job: 'zz-test-sched', job_name: 'ZZ Test Sched', at: iso(1), link: { pg: 'todo', job: 'zz-test-sched', item: 'T9594-8c25', needle: 'ZZ feed retake todo 2330' } },
    { id: '2', type: 'co.sent', group: 'co', actor: 'ZZ Feed owner', action: 'sent a Change Order to the client', detail: 'CO 0020 · ZZ window', job: 'zz-test-sched', job_name: 'ZZ Test Sched', at: iso(2), link: { pg: 'co', job: 'zz-test-sched', item: 'co-20', needle: 'ZZ window' } },
    { id: '3', type: 'po.issued', group: 'po', actor: 'ZZ Feed owner', action: 'issued a Purchase Order', detail: 'PO 0012 · ZZ lumber', job: 'zz-test-sched', job_name: 'ZZ Test Sched', at: iso(3), link: { pg: 'fpo', job: 'zz-test-sched', item: 'po-12', needle: 'ZZ lumber' } },
    { id: '4', type: 'sched.added', group: 'sched', actor: 'ZZ Feed coord', action: 'added a schedule item', detail: 'ZZ drywall · Dec 30', job: 'zz-test-sched', job_name: 'ZZ Test Sched', at: iso(4), link: { pg: 'sched', job: 'zz-test-sched', item: 'zz-test-sched:it9', needle: 'ZZ drywall' } },
    { id: '5', type: 'photo.added', group: 'files', actor: 'ZZ Feed coord', action: 'added 1 photo', detail: 'Site photos', job: 'zz-test-sched', job_name: 'ZZ Test Sched', at: iso(5), link: { pg: 'photos', job: 'zz-test-sched', item: 'p77', needle: 'zz-feed-retake-2330.jpg' } }];
  for (const phone of [false, true]) {
    const listeners = {}, log = [];
    const win = { dashJobs: () => [{ id: 'zz-test-sched', name: 'ZZ Test Sched' }], showTab: (t) => log.push(['tab', t]), dashSetJob: (j) => log.push(['job', j]), dashSeeItem: (pg, it) => log.push(['see', pg, it]),
      bfTodoReveal: (id, nd) => log.push(['reveal', id, nd]), bfSeeFlash: (nd) => log.push(['flash', nd]),
      ...(phone ? { bfPhoneShell: { enabled: () => true, see: (j, pg, it) => log.push(['ps', j, pg, it]) } } : {}) };
    const document = { addEventListener: (t, f) => { (listeners[t] = listeners[t] || []).push(f); }, getElementById: () => null, createElement: () => ({}), head: { appendChild() {} } };
    const ctx = { window: win, document, location: { search: '' }, Date, Math, JSON, String, Number, Object, Array, isNaN, console, setTimeout, fetch: () => Promise.resolve({ json: () => Promise.resolve({ ok: true, rows, people: [], groups: [], money: true }) }) };
    vm.createContext(ctx); vm.runInContext(feedSrc, ctx);
    win.BFTeamFeed.init({ base: 'https://chat.test', key: 'bf_zz' }); await tick();
    const h = win.BFTeamFeed.html('app', 'all', []);
    const open = (detail) => { const i = [...h.matchAll(/data-tf-open="(\d+)"[\s\S]*?<\/b>(?:<span class="tf-det">|<p>)([^<]*)/g)].find((m) => m[2].indexOf(detail) === 0)[1]; log.length = 0;
      listeners.click.forEach((f) => f({ target: { closest: (s) => (s === '[data-tf-open]' ? { getAttribute: () => i } : null) }, preventDefault() {} })); return log.slice(); };
    let L = open('ZZ feed retake todo 2330');
    assert.ok(L.some((x) => x[0] === 'reveal' && x[1] === 'T9594-8c25' && x[2] === 'ZZ feed retake todo 2330') && !L.some((x) => x[0] === 'flash'), (phone ? 'phone' : 'desktop') + ': a To-do row reveals that To-do by id (not a loose text flash): ' + JSON.stringify(L));
    L = open('CO 0020'); assert.ok(L.some((x) => x[0] === 'flash' && x[1] === 'ZZ window'), 'a CO row flashes the change order');
    L = open('PO 0012'); assert.ok(L.some((x) => x[0] === 'flash' && x[1] === 'ZZ lumber'), 'a PO row flashes the PO (unchanged)');
    L = open('ZZ drywall'); assert.ok(L.some((x) => (x[0] === 'see' && x[1] === 'sched' && x[2] === 'zz-test-sched:it9') || (x[0] === 'ps' && x[2] === 'sched' && x[3] === 'zz-test-sched:it9')), 'a schedule row opens that item');
    L = open('Site photos'); assert.ok(L.some((x) => x[0] === 'flash' && x[1] === 'zz-feed-retake-2330.jpg'), 'a photo row flashes the picture by its file name');
  }

  // 2. bfTodoReveal on the To-do page: run the app's own code with the To-do page's state
  const a = app.indexOf('  window.bfFlashEl = function (el) {'), b = app.indexOf("  window.bfTodoEveryone = function () { who = 'all';");
  assert.ok(a > 0 && b > a, 'the reveal code sits with the To-do page code');
  const code = app.slice(a, b);
  assert.ok(/el\.classList\.add\('bf-seeflash'\)/.test(code) && /\.bf-seeflash\{outline:3px solid #c8f542!important/.test(code), 'uses the existing "See it" outline (bf-seeflash), no new style');
  function run(state, id, needle) {
    const drawn = [], flashed = [], els = {};
    const ctx = { window: {}, todosState: 'ok', todos: state.todos, me: state.me, admin: state.admin, team: false, who: state.who, String, setTimeout: () => 0, clearInterval: () => { ctx.__stop = true; },
      setInterval: (f) => { for (let k = 0; k < 40 && !ctx.__stop; k++) f(); return 1; },
      document: { getElementById: () => ({}), createElement: () => ({}), head: { appendChild() {} }, querySelector: (s) => { const m = /data-tid="([^"]*)"/.exec(s); return m && els[m[1]] ? els[m[1]] : null; } } };
    ctx.drawTodos = () => { drawn.push(ctx.who); for (const k of Object.keys(els)) delete els[k];   // what drawTodos puts on screen for this chip (Done recently rows included, 12/18d data-tid)
      ctx.todos.filter((t) => ctx.who === 'all' || (ctx.who === 'mine' ? t.person === ctx.me : t.person === ctx.who)).forEach((t) => { els[t.id] = { id: t.id, classList: { add: (c) => flashed.push([t.id, c]), remove() {} }, scrollIntoView() {} }; }); };
    ctx.loadTodos = () => { ctx.reloads = (ctx.reloads || 0) + 1; };
    vm.createContext(ctx); vm.runInContext(code.replace('var revealId', 'revealId'), ctx); ctx.window.bfTodoReveal(id, needle);
    return { drawn, flashed, who: ctx.who, revealId: ctx.revealId, reloads: ctx.reloads || 0, seeFlash: ctx.window.bfSeeFlash };
  }
  const todos = [{ id: 'T1-aaaa', title: 'ZZ open thing', person: 'Reviewer', status: 'open' }, { id: 'T9594-8c25', title: 'ZZ feed retake todo B 2330', person: 'ZZ', status: 'done' }];
  let r = run({ todos, me: 'Reviewer', admin: true, who: 'mine' }, 'T9594-8c25', 'ZZ feed retake todo B 2330');
  assert.ok(r.who === 'ZZ' && r.flashed.some((f) => f[0] === 'T9594-8c25' && f[1] === 'bf-seeflash') && r.revealId === 'T9594-8c25', 'the "Reviewer" chip hid it: the ZZ chip is picked, the Done-recently row is flashed: ' + JSON.stringify(r));
  r = run({ todos, me: 'ZZ', admin: true, who: 'Reviewer' }, 'T9594-8c25', '');
  assert.ok(r.who === 'mine' && r.flashed.some((f) => f[0] === 'T9594-8c25'), 'your own To-do: your own chip');
  r = run({ todos, me: 'ZZ', admin: false, who: 'mine' }, '', 'retake todo b');
  assert.ok(r.flashed.some((f) => f[0] === 'T9594-8c25'), 'no id (older row): found by its title');
  r = run({ todos: [], me: 'ZZ', admin: false, who: 'mine' }, 'T5-beef', '');
  assert.ok(r.reloads === 1 && !r.flashed.length, 'not in the list yet: reloads the list once, flashes nothing wrong');
  // 3. the To-do page keeps it in view and every finished row carries its id
  assert.ok(/return !id \|\| id === jb \|\| \(revealId && t\.id === revealId\); \}\);/.test(app), 'the job picker never hides the To-do the feed opened');
  assert.ok(/var c = document\.createElement\('div'\); c\.className = 'item finished';\n      c\.setAttribute\('data-tid', t\.id \|\| ''\);/.test(app), 'Done recently / Snoozed rows carry data-tid');
  assert.ok(/c\.className = 'item' \+ \(\/\^\(done\|autodone\)\$\/\.test\(t\.status\) \? ' finished' : ''\);\n        c\.setAttribute\('data-tid', t\.id \|\| ''\);/.test(app), 'Assigned out rows carry data-tid');
  // 4. 12/19e desktop: a record in a table (the CO list) outlines ONLY its row, not the whole table. Runs the app's own bfSeeFlash with a tiny DOM.
  {
    const fa = app.indexOf('  window.bfSeeFlash = window.bfSeeFlash || function (needle) {'), fb = app.indexOf('  // Flash one known element');
    assert.ok(fa > 0 && fb > fa, 'bfSeeFlash found');
    const mk = (name, h, w, parent) => { const cls = new Set(); return { name, offsetHeight: h, offsetWidth: w, parentElement: parent, isConnected: true, classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), has: (c) => cls.has(c) }, getClientRects: () => [1], scrollIntoView() {}, closest: () => null }; };
    const runFlash = (inTable) => {
      const table = mk('table', 400, 900, null), tr = mk('tr', 36, 900, table), td = mk('td', 36, 200, tr), card = mk('card', 90, 340, null), span = mk('span', 18, 120, inTable ? td : card);
      span.closest = (sel) => (sel === 'tbody tr' ? (inTable ? tr : null) : sel === 'tr' ? (inTable ? tr : null) : null);
      const node = { nodeValue: 'ZZ-0021 ZZ Hall bath niche', parentElement: span };
      let flashed = null;
      const ctx = { window: {}, String, Date, NodeFilter: { SHOW_TEXT: 4 }, clearInterval: () => {}, setInterval: (f) => { for (let k = 0; k < 3; k++) f(); return 1; },
        document: { body: {}, getElementById: () => ({}), createElement: () => ({}), head: { appendChild() {} }, querySelector: () => flashed,
          createTreeWalker: () => { let done = false; return { currentNode: node, nextNode: () => (done ? false : (done = true)) }; } } };
      for (const el of [table, tr, td, card, span]) { const add = el.classList.add; el.classList.add = (c) => { add(c); flashed = el; }; }
      vm.createContext(ctx); vm.runInContext(app.slice(fa, fb), ctx); ctx.window.bfSeeFlash('zz hall bath niche');
      return flashed && flashed.name;
    };
    assert.strictEqual(runFlash(true), 'tr', 'desktop CO table: only the matching row is outlined (before 12/19e the whole table was)');
    assert.strictEqual(runFlash(false), 'card', 'phone card: the card is outlined, as before');
    assert.ok(/tr\.bf-seeflash>td\{box-shadow:inset 0 3px 0 #c8f542/.test(app), 'a table row gets the same lime outline drawn on its cells (WebKit does not draw an outline on a tr)');
  }
  console.log('ok feed open + flash');
})().catch((e) => { console.error(e); process.exit(1); });
