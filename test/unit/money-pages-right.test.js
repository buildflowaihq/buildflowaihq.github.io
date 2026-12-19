// node --test test/unit/money-pages-right.test.js
// 12/19d (coordinator decision): the money and change-order pages follow the person's "See money" right (see_financials, sent by /api/auth/me), NOT the role name.
// The app's seeMoney() must give the same answer as the server's ONE rule (engine shared/chat-worker/src/nomoney.js seesMoney = finance worker noMoneyLogin inverted):
// the platform admin always may; a field login, or any login whose see_financials switch is off, may not. Subs never see money (finance refuses a sub on every job).
// For EVERY role x switch ON/OFF this checks: the menu (desktop and the phone More menu, both from dashNav), the page guard (curPage), the Home/job money
// cards and Change order chips (noMoney), and the team feed's CO/PO/bill/invoice rows. It also fails when a role NAME is used to hide a money page.
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..');
const app = fs.readFileSync(path.join(ROOT, 'app.html'), 'utf8');
const feedSrc = fs.readFileSync(path.join(ROOT, 'teamfeed.js'), 'utf8');
const ps = fs.readFileSync(path.join(ROOT, 'phoneshell.js'), 'utf8');

const MONEY = ['co', 'fin', 'fbids', 'fest', 'fpo', 'fbills', 'fbud', 'finv', 'fpay'];
const line = (start) => { const i = app.indexOf(start); assert.ok(i > 0, 'found in app.html: ' + start); return app.slice(i, app.indexOf('\n', i)); };
const between = (a, b) => { const i = app.indexOf(a), j = app.indexOf(b, i); assert.ok(i > 0 && j > i, 'found in app.html: ' + a); return app.slice(i, j); };
// The real functions, run as written (no copies): role helpers, seeMoney, noMoney, the page lists, pageOk, navGroups, curPage.
const code = [line('  var PG = {'), line('  var NS = {'), between('  function roleOf()', '  // Web meeting button'), between('  function navGroups()', '  window.dashPage ='), between('  function curPage()', '  // ---- Layout')].join('\n');

// Roles as the engine's DEFAULT_ROLES sets them (login.js): see_financials is false by default for pm, field and sub, unset (= may) for the others.
// /api/auth/me answers role = the login role (an admin login says "admin"; the server treats it as the operator).
const ROLES = { admin: undefined, owner: undefined, coordinator: undefined, office: undefined, bookkeeper: undefined, pm: false, field: false, sub: false };
// The server's rule, written out once here so the table below can be checked against it (and against the app's seeMoney()).
const serverSees = (role, sw) => role === 'admin' || role === 'operator' || !(role === 'field' || sw === false);

function boot(role, perms) {
  const win = { __bfRole: role, __bfPerms: perms };
  const ctx = { window: win, DATA: { me: role === 'sub' ? { trade: 'Framing' } : {} }, S: { view: 'zz-a', page: 'summary' }, BOOT: null, Date };
  vm.createContext(ctx); vm.runInContext(code + '\nwindow.seeMoney = seeMoney; window.noMoney = noMoney; window.pageOk = pageOk; window.curPage = curPage;', ctx);
  return { win, S: ctx.S };
}
function feedFor(money, nav) {
  const win = { dashNav: nav, dashJobs: () => [{ id: 'zz-a', name: 'ZZ Job A' }] };
  const ctx = { window: win, document: { addEventListener() {}, getElementById: () => null, createElement: () => ({}), head: { appendChild() {} } }, location: { search: '' }, Date, Math, JSON, String, Number, Object, Array, isNaN, console, setTimeout, fetch: () => new Promise(() => {}) };
  vm.createContext(ctx); vm.runInContext(feedSrc, ctx);
  const F = win.BFTeamFeed; F._state.money = money; F._state.days = 30;
  const at = new Date().toISOString();
  F._state.rows = [['co', 'co'], ['po', 'fpo'], ['bill', 'fbills'], ['inv', 'finv'], ['sched', 'sched'], ['todo', 'todos']].map(([g, pg], i) => ({ id: String(i), group: g, actor: 'ZZ Tester', action: 'did', detail: 'zz', job: 'zz-a', at, link: { pg, job: 'zz-a' } }));
  return F._merged('all', []).map((r) => r.group).sort();
}

const table = [];
for (const role of Object.keys(ROLES)) for (const sw of ['ON', 'OFF']) {
  const perms = { see_financials: sw === 'ON' ? true : false };
  const { win, S } = boot(role, perms);
  const want = role === 'sub' ? false : serverSees(role, perms.see_financials);
  const sees = win.seeMoney(), no = win.noMoney();
  const menu = win.dashNav().flatMap((g) => g.pages.map((p) => p.id));
  const moneyMenu = menu.filter((p) => MONEY.includes(p));
  S.page = 'co'; const coOpens = win.curPage() === 'co';
  const feed = feedFor(want, win.dashNav);
  table.push({ role, sw, sees, moneyMenu: moneyMenu.join(',') || '-', coOpens, feed: feed.join(',') });
  assert.equal(sees, role === 'sub' ? serverSees(role, perms.see_financials) : want, `${role} ${sw}: the app's seeMoney() equals the server rule`);
  assert.equal(!no, want, `${role} ${sw}: money cards, Change order chips and contract price ${want ? 'shown' : 'hidden'}`);
  // The money pages that are in the menu at all (the NS list hides fbids and fpay for everyone).
  const expectMoney = want ? MONEY.filter((p) => !/^(fbids|fpay)$/.test(p)) : [];
  assert.deepEqual(moneyMenu.sort(), expectMoney.sort(), `${role} ${sw}: menu money pages (desktop menu and phone More menu)`);
  assert.equal(coOpens, want, `${role} ${sw}: the Change Orders page ${want ? 'opens' : 'falls back to Summary'}`);
  assert.deepEqual(feed, (want ? ['bill', 'co', 'inv', 'po', 'sched', 'todo'] : ['sched', 'todo']), `${role} ${sw}: feed CO/PO/bill/invoice rows ${want ? 'shown and open' : 'hidden'}`);
  // Every OTHER role rule is unchanged: pm never has the contact pages; field never has RFIs or contact pages; subs keep their list.
  if (role === 'pm') assert.ok(!/ctven|ctint|ctcl/.test(menu.join()), 'pm: contact pages still hidden by role (not money)');
  if (role === 'field') assert.ok(!/ctven|ctint|ctcl/.test(menu.join()) && menu.includes('logs'), 'field: contact pages still hidden by role, job pages kept');
  if (role === 'sub') assert.ok(!menu.includes('sched') && !menu.includes('sel'), 'sub: its own list unchanged');
  if (/^(owner|admin|coordinator)$/.test(role)) assert.ok(menu.includes('ctint') && menu.includes('sched'), role + ': non-money pages unchanged');
}
// The headline cases from the decision, spelled out.
const row = (r, s) => table.find((x) => x.role === r && x.sw === s);
assert.equal(row('pm', 'ON').moneyMenu, 'fin,co,fest,fpo,fbills,fbud,finv', 'PM with See money ON sees the CO and money pages');
assert.equal(row('pm', 'OFF').moneyMenu, '-', 'PM with See money OFF sees none');
assert.equal(row('owner', 'ON').moneyMenu, row('pm', 'ON').moneyMenu, 'owner ON unchanged (same pages as today)');
assert.equal(row('coordinator', 'ON').moneyMenu, row('pm', 'ON').moneyMenu, 'coordinator ON unchanged');
assert.equal(row('field', 'ON').moneyMenu, '-', 'field with the switch ON is still refused (the finance gate refuses the field role)');
assert.equal(row('admin', 'OFF').moneyMenu, row('pm', 'ON').moneyMenu, 'the platform admin always may (as the server)');
// Default rights (no switch saved): the role defaults decide, same as the server.
for (const role of Object.keys(ROLES)) { const { win } = boot(role, ROLES[role] === undefined ? {} : { see_financials: ROLES[role] }); assert.equal(win.seeMoney(), role === 'sub' ? false : serverSees(role, ROLES[role]), role + ' default rights'); }

// Static: no role NAME hides a money page. The role lists hold only non-money pages; money pages go through seeMoney() only.
const lists = line('  var FIELD_NO =');
for (const p of MONEY) assert.ok(!new RegExp('[(|]' + p + '[|)]').test(lists), 'FIELD_NO / PM_NO must not name the money page ' + p);
assert.ok(/function noMoney\(\) \{ return isSub\(\) \|\| !seeMoney\(\); \}/.test(app), 'noMoney() is the See money right (plus subs), never isPm()/isField()');
assert.ok(!/isPm\(\)\s*(\|\||&&|\?)/.test(app.replace(line('  function pageOk('), '')), 'no other isPm() gate in app.html');
assert.ok(!/(isField\(\)|isPm\(\))[^;\n]{0,80}(dash-budget|dash-reports|\['money')/.test(app), 'budget, reports and job money chip do not use a role name');
assert.ok(/function receiptRole\(\) \{ var r = [^\n]+r !== 'sub' && \(window\.bfSeeMoney \? !window\.bfSeeMoney\(\)/.test(app) && /window\.bfSeeMoney = seeMoney;/.test(app), 'receipt-only mode (phone + menu Change order/PO rows) is the same right');
assert.ok(!/__bfRole[^;\n]{0,120}(\bco\b|fpo|fbills|finv|'pg:fin)/.test(ps), 'phoneshell.js does not gate a money page by role name (it reads dashNav)');

console.log('role        switch  seeMoney  money pages in menu                 CO page  feed rows');
for (const r of table) console.log(r.role.padEnd(12) + r.sw.padEnd(8) + String(r.sees).padEnd(10) + r.moneyMenu.padEnd(36) + String(r.coOpens).padEnd(9) + r.feed);
console.log('ok money pages follow the See money right: ' + table.length + ' role x switch cases');
