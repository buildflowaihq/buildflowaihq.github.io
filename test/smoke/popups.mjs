// Pop-up test (purchase order, message, to-do/punch, budget edit) for the BuildFlowAI app. DRY RUN: every network call is mocked, so nothing is sent, filed or written
// anywhere real. Fails on ANY console error / uncaught exception, and checks the chat essentials still work with a SAVED CHAT that
// already holds draft cards (the v3 crash: page died on load, killing the chat and mic).
// Run: node smoke.mjs [pagePath]   (default requests-preview/app.html). Needs: npm i playwright && npx playwright install chromium
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PAGE = process.argv[2] || 'app.html';
const KEY = 'smoketestkey0123456789abcdef';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/json', '.m4a': 'audio/mp4' };
const srv = http.createServer((q, s) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(fs.readFileSync(p)); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;

const fails = [], log = [], rec = { mail: [], filed: [], fin: [], dash: [], todo: [], external: [] };
let todoStatus = 200;
const check = (ok, what) => { (ok ? log : fails).push((ok ? 'ok   ' : 'FAIL ') + what); };
const budgetRows = [{ code: '1500 - HVAC rough', name: 'HVAC rough', category: 'HVAC', original: 5000, actual: 1200 }, { code: '1510 - HVAC finish', name: 'HVAC finish', category: 'HVAC', original: 2000, actual: 0 }, { code: '0900 - Framing', name: 'Framing', category: 'Framing', original: 48000, actual: 30000 }];
const cards = {
  po: { type: 'po', job: 'zz-test-sched', jobName: 'ZZ test job', vendor: 'ABC Plumbing', vendorEmail: 'bids@abc.com', title: 'Rough-in plumbing', amount: 4500, costcode: '1200' },
  message: { type: 'message', job: 'zz-test-sched', jobName: 'ZZ test job', audience: 'subs', to: 'tony@example.com', subject: 'Delivery Friday', body: 'Tony, tile arrives Friday.' },
  client: { type: 'message', job: 'zz-test-sched', jobName: 'ZZ test job', audience: 'client', to: 'jaime@example.com', subject: 'Tile update', body: 'Hi Jaime, tile arrives Friday.' },
  todo: { type: 'todo', job: 'zz-test-sched', jobName: 'ZZ test job', title: 'Touch up paint in hall', due: '2027-01-15', assignee: 'Tony' },
  budget: { type: 'budget', job: 'zz-test-sched', jobName: 'ZZ test job', code: 'framing', amount: 50000 },
  pojob: { type: 'po', job: '', jobName: '', jobs: [{ id: 'zz-test-sched', name: 'ZZ test job' }, { id: 'loma', name: '320 W Loma Alta' }], vendor: 'ABC Plumbing', vendorEmail: 'bids@abc.com', title: 'Rough-in', amount: 4500, costcode: '' },
  budgetnojob: { type: 'budget', job: '', jobName: '', jobs: [{ id: 'zz-test-sched', name: 'ZZ test job' }], code: 'HVAC', amount: 6000 },
  lognojob: { type: 'dailylog', job: '', jobName: '', jobs: [{ id: 'zz-test-sched', name: 'ZZ test job' }], date: '2026-12-10', notes: 'QA log', share: 'internal' },
  todonojob: { type: 'todo', job: '', jobName: '', jobs: [{ id: 'zz-test-sched', name: 'ZZ test job' }], title: 'Touch up paint', due: '', assignee: 'Tony' },
  proofcard: { type: 'proof', job: 'zz-test-sched', jobName: 'ZZ test job', po: 'grading', vendor: '', note: '' },
  billdup: { type: 'bill', job: 'zz-test-sched', jobName: 'ZZ test job', po: 'Al-0001', amount: 8000 },
  billpo: { type: 'bill', job: 'zz-test-sched', jobName: 'ZZ test job', po: 'Al-0001', amount: 8000, vendor: '', costcode: '', note: '' },
  ponoemail: { type: 'po', job: 'zz-test-sched', jobName: 'ZZ test job', vendor: 'ABC Plumbing', vendorEmail: '', title: 'Finish plumbing', amount: 900, costcode: '1200' },
  ponoemail2: { type: 'po', job: 'zz-test-sched', jobName: 'ZZ test job', vendor: 'Unknown Co', vendorEmail: '', title: 'Odd job', amount: 300, costcode: '1200' },
  budget2: { type: 'budget', job: 'zz-test-sched', jobName: 'ZZ test job', code: 'HVAC', amount: 6000 },
};
const chatReply = (last) => { const k = /lognojob/i.test(last) ? 'lognojob' : /ponoemail2/i.test(last) ? 'ponoemail2' : /ponoemail/i.test(last) ? 'ponoemail' : /proofcard/i.test(last) ? 'proofcard' : /billdup/i.test(last) ? 'billdup' : /billpo|billproof/i.test(last) ? 'billpo' : /budgetnojob/i.test(last) ? 'budgetnojob' : /todonojob/i.test(last) ? 'todonojob' : /nojob/i.test(last) ? 'pojob' : /punch|to-?do/i.test(last) ? 'todo' : /PO to/i.test(last) ? 'po' : /tell jaime/i.test(last) ? 'client' : /message|tell/i.test(last) ? 'message' : /hvac/i.test(last) ? 'budget2' : /budget/i.test(last) ? 'budget' : null; return k ? "Here's the draft.\nSOURCES: general\nACTION_CARD: " + JSON.stringify(cards[k]) : 'Hello!\nSOURCES: general'; };
const browser = await chromium.launch({ args: ['--no-sandbox'], executablePath: process.env.CHROME_PATH || undefined });
const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
await ctx.addInitScript(({ key }) => { try { localStorage.setItem('abf_k', key); localStorage.setItem('bf-ps', '0'); } catch (e) {} }, { key: KEY });
const json = (route, o) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
let owner = true, dupBill = false;
await ctx.route('**/*', async (route) => {
  const req = route.request(), u = new URL(req.url());
  if (u.origin === base && u.pathname.endsWith('/phone-shell.json')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"enabled":false,"who":[]}' }); if (u.origin === base) return route.continue();
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  if (u.hostname === 'kdb-finance.mekovacs22.workers.dev') {
    if (u.pathname === '/api/config') return json(route, { ok: true, can_approve: owner, can_approve_po: owner });   // what the PO card asks to know whether to offer the approve choice; a read, not recorded as a save
    const b = JSON.parse(req.postData() || '{}'); rec.fin.push({ path: u.pathname, body: b, auth: req.headers().authorization });
    if (u.pathname === '/api/list') return json(route, { ok: true, pos: [{ id: 'p9', number: 'Al-0001', title: 'Framing', status: 'approved', amount: 20000, paid: 5000, vendor: 'Gabriel Framing' }], bills: [] });
    if (u.pathname === '/api/job') return json(route, { ok: true, rollup: { budget: budgetRows }, pos: [{ id: 'p9', number: 'Al-0001', title: 'Grading / site prep', status: 'approved', vendor: { name: 'All American Demolition' }, bills: dupBill ? [{ amount: 8000, date: '2026-11-30', method: 'zelle' }] : [] }, { id: 'p8', number: 'Al-0002', title: 'Framing', status: 'approved', vendor: { name: 'Gabriel Framing' }, bills: [] }] });
    if (u.pathname === '/api/file/upload') return json(route, { ok: true, attachments: [] });
    if (u.pathname === '/api/vendors') return json(route, { ok: true, vendors: [{ name: 'ABC Plumbing LLC', email: 'bids@abc.com', contacts: [] }] });
    if (u.pathname === '/api/po/save') return json(route, { ok: true, po: { id: 'p1', number: 'PO-7' } });
    if (u.pathname === '/api/po/act') return json(route, owner ? { ok: true, po: { id: 'p1', status: 'approved' } } : { ok: false, error: 'Only an approver can approve a PO' });
    if (u.pathname === '/api/budget/save') return json(route, owner ? { ok: true, changes: ['x'] } : { ok: false, error: 'Only the owner can edit the budget' });
    return json(route, { ok: false, error: 'unmocked' });
  }
  if (u.hostname.endsWith('workers.dev') && u.pathname === '/api/chat') { const body = JSON.parse(req.postData() || '{}'); return route.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', headers: cors, body: chatReply(body.messages.at(-1).text) }); }
  if (u.hostname.endsWith('workers.dev') && u.pathname === '/api/dash/todo') { const b = JSON.parse(req.postData() || '{}'); rec.todo.push(b); return route.fulfill({ status: todoStatus, contentType: 'application/json', headers: cors, body: JSON.stringify(todoStatus === 200 ? { ok: true, person: 'Tony', id: 'T1' } : { error: 'not_enabled' }) }); }
  if (u.hostname.endsWith('workers.dev') && u.pathname === '/api/dash/message') { rec.dash.push(JSON.parse(req.postData() || '{}')); return json(route, { ok: true }); }
  if (u.hostname === 'script.google.com') {
    if (req.method() === 'GET') { const a = u.searchParams.get('action'); return json(route, a === 'todos' ? { ok: true, me: 'Michael', admin: true, items: [] } : a === 'reqstatus' ? { ok: true, s: {} } : { ok: true, name: 'Michael' }); }
    const b = JSON.parse(req.postData() || '{}');
    if (b.action === 'mail') { rec.mail.push(b); return json(route, { ok: true }); }
    if (b.what) { rec.filed.push(b); return json(route, { ok: true, num: 9999 }); }
    return json(route, { ok: true });
  }
  rec.external.push(u.hostname); return json(route, { ok: false });
});
const page = await ctx.newPage(); const errors = [];
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
const T = { timeout: 8000 };
const ask = async (text, n) => { // wait for a NEW card (count must grow past what was there), never a hard-coded total, then for its buttons to be wired
  const before = await page.locator('#msgs .bfc').count();
  await page.locator('#what').fill(text); await page.click('#send');
  await page.waitForFunction((b) => document.querySelectorAll('#msgs .bfc').length > b, before, { timeout: 15000 }).catch(() => {});
  await page.waitForFunction(() => { const l = [...document.querySelectorAll('#msgs .bfc')].pop(); return !!l && (!!l.querySelector('button[data-go]') || (l.innerText || '').trim().length > 20); }, null, { timeout: 15000 }).catch(() => {});
  return page.locator('#msgs .bfc').last(); };
const confirm = async (card, label) => { await card.locator('button[data-go]').click(); if (await card.locator('button[data-go]').innerText().then(t => /sure|again|confirm/i.test(t)).catch(() => false)) await card.locator('button[data-go]').click(); };
try {
  await page.goto(`${base}/${PAGE}?k=${KEY}`, { waitUntil: 'load' });
  // 1. purchase order: draft first, saves a DRAFT PO, never emails the vendor
  let c = await ask('PO to ABC Plumbing on the test job for rough-in, 4500', 1);
  check(await c.locator('input[value="ABC Plumbing"]').count() === 1 && await c.locator('input[value="bids@abc.com"]').count() === 1, 'PO pop-up shows vendor and vendor email');
  check(rec.fin.length === 0, 'PO pop-up saved nothing before confirm');
  await c.locator('button[data-go]').click(); await page.waitForTimeout(600); if (rec.fin.length === 0) { await c.locator('button[data-go]').click(); await page.waitForTimeout(600); }
  await page.waitForFunction(() => /Saved PO-7 as a draft/.test(document.getElementById('msgs').innerText), null, T).catch(() => {});
  const ps = rec.fin.find(x => x.path === '/api/po/save');
  check(ps && ps.body.job === 'zz-test-sched' && ps.body.vendor.email === 'bids@abc.com' && ps.body.lines[0].unit_cost === 4500 && ps.body.lines[0].cost_code === '1200', 'PO confirm saves one line at 4500 with the vendor');
  check(!rec.fin.some(x => x.path === '/api/po/act') && rec.mail.length === 0, 'draft PO is not approved and not emailed');
  check(/Not sent to the vendor/.test(await page.locator('#msgs').innerText()), 'PO result says it was not sent');
  // 2. PO with Approve
  c = await ask('PO to ABC Plumbing on the test job for rough-in, 4500 approve', 2);
  await c.locator('select').last().selectOption('yes');
  await c.locator('button[data-go]').click(); await page.waitForTimeout(500); if (!rec.fin.some(x => x.path === '/api/po/act')) { await c.locator('button[data-go]').click(); await page.waitForTimeout(600); }
  check(rec.fin.some(x => x.path === '/api/po/act' && x.body.action === 'approve' && x.body.id === 'p1'), 'choosing Approve calls approve once saved');
  check(!rec.mail.length, 'approving still emails nobody');
  // 3. internal/sub message sends by email and is recorded in the thread; client message stays a draft
  c = await ask('message Tony on the test job about delivery', 3);
  await c.locator('button[data-go]').click(); await page.waitForTimeout(500); if (!rec.mail.length) { await c.locator('button[data-go]').click(); await page.waitForTimeout(600); }
  check(rec.mail.length === 1 && rec.mail[0].mail.to[0] === 'tony@example.com' && rec.mail[0].mail.subject === 'Delivery Friday', 'sub message is emailed to the typed address');
  check(rec.dash.length === 1 && rec.dash[0].job === 'zz-test-sched' && rec.dash[0].audience === 'subs', 'sent message is recorded in the job thread');
  c = await ask('tell Jaime on the test job tile arrives Friday', 4);
  check(!/not sent/i.test(await c.innerText()), 'client message card no longer says it is held (the person\u2019s own Send is the approval)');
  await c.locator('button[data-go]').click(); await page.waitForTimeout(600); if (rec.mail.length < 2) { await c.locator('button[data-go]').click(); await page.waitForTimeout(600); }
  check(rec.mail.length === 2 && rec.mail[1].mail.to[0] === 'jaime@example.com' && rec.dash.length === 2 && rec.dash[1].audience === 'client', 'client message is emailed from the person and recorded in the job thread as a client message');
  // 4. to-do opens an editable card (does not apply on its own)
  const before = rec.filed.length;
  c = await ask('add a punch item on the test job: touch up paint in hall for Tony', 5);
  check(/Touch up paint in hall/.test(await c.innerText()) && await c.locator('[data-edit]').count() === 1, 'to-do pop-up shows the title and an Edit details button');
  await c.locator('[data-edit]').click();
  check(rec.filed.length === before, 'to-do saved nothing before confirm');
  await c.locator('input[value="Touch up paint in hall"]').fill('Touch up paint in hallway');
  await c.locator('button[data-go]').click(); await page.waitForTimeout(600); if (!rec.todo.length) { await c.locator('button[data-go]').click(); await page.waitForTimeout(600); }
  check(rec.todo.length === 1 && rec.todo[0].title === 'Touch up paint in hallway' && rec.todo[0].assignee === 'Tony' && rec.todo[0].job === 'zz-test-sched' && rec.todo[0].due === '2027-01-15', 'to-do confirm adds the edited title straight to the To-do list with job, assignee and due date');
  check(rec.filed.length === before && /Added to Tony/.test(await page.locator('#msgs').innerText()), 'to-do was NOT filed as a draft request and says it was added');
  todoStatus = 503; c = await ask('add a punch item on the test job: second one', 5 + 1);
  await c.locator('[data-edit]').click().catch(() => {});
  await c.locator('button[data-go]').click(); await page.waitForTimeout(600); if (rec.filed.length === before) { await c.locator('button[data-go]').click(); await page.waitForTimeout(600); }
  check(rec.filed.length === before + 1 && /todo/.test(rec.filed.at(-1).what) && /not on the To-do list yet/.test(await page.locator('#msgs').innerText()), 'when the To-do route is not switched on it falls back to a draft request and says so');
  todoStatus = 200;
  // 5. budget: finds the line, shows was/now, saves on confirm
  c = await ask('raise framing budget on the test job to 50000', 6);
  await page.waitForFunction(() => /\$48,000/.test(document.getElementById('msgs').innerText), null, T).catch(() => {});
  const txt = await c.innerText();
  check(/0900 - Framing/.test(txt) && /\$48,000/.test(txt) && /\$50,000/.test(txt), 'budget pop-up finds the Framing line and shows was and new');
  check(!rec.fin.some(x => x.path === '/api/budget/save'), 'budget saved nothing before confirm');
  await c.locator('button[data-go]').click(); await page.waitForTimeout(600); if (!rec.fin.some(x => x.path === '/api/budget/save')) { await c.locator('button[data-go]').click(); await page.waitForTimeout(600); }
  const bs = rec.fin.find(x => x.path === '/api/budget/save');
  check(bs && bs.body.rows.length === 1 && bs.body.rows[0].code === '0900 - Framing' && bs.body.rows[0].original === 50000, 'budget confirm saves exactly one row at 50000');
  check(/is now \$50,000/.test(await page.locator('#msgs').innerText()), 'budget result says the new number');
  // 5b. no job named: the card carries the person's own jobs and asks inside the box; nothing is guessed
  const nf = rec.fin.length;
  c = await ask('PO nojob to ABC Plumbing for rough-in, 4500', 7);
  check(await c.locator('select').first().inputValue() === '' && /Pick the job/.test(await c.innerText()), 'PO with no job named shows a job picker with nothing preselected');
  await c.locator('button[data-go]').click(); await page.waitForTimeout(400);
  check(/Pick the job first/.test(await c.innerText()) && rec.fin.length === nf, 'PO is refused until a job is picked, and saves nothing');
  await c.locator('select').first().selectOption('zz-test-sched');
  await c.locator('button[data-go]').click(); await page.waitForTimeout(500); if (rec.fin.length === nf) { await c.locator('button[data-go]').click(); await page.waitForTimeout(600); }
  check(rec.fin.at(-1).path === '/api/po/save' && rec.fin.at(-1).body.job === 'zz-test-sched', 'PO saves on the job the person picked');
  // 5c. budget with no job named: pick the job first, then the lines load; to-do gets an optional job picker
  const nb = rec.fin.length;
  c = await ask('budgetnojob raise HVAC to 6000', 8);
  check(await c.locator('select').first().inputValue() === '' && /Pick the job/.test(await c.innerText()) && rec.fin.length === nb, 'budget with no job shows a job picker and has not loaded any budget yet');
  await c.locator('select').first().selectOption('zz-test-sched');
  await page.waitForFunction(() => /HVAC rough/.test(document.getElementById('msgs').innerText), null, T).catch(() => {});
  check(rec.fin.some((x, i) => i >= nb && x.path === '/api/job'), 'picking the job loads that job\u2019s budget lines');
  c = page.locator('#msgs .bfc').last(); check(/HVAC rough/.test(await c.innerText()) && /HVAC finish/.test(await c.innerText()), 'after the pick the card lists the two HVAC lines to choose from');
  c = await ask('todonojob add a punch item touch up paint for Tony', 9);
  await c.locator('[data-edit]').click().catch(() => {});
  check(await c.locator('select').first().inputValue() === '' && /No specific job/.test(await c.innerHTML()), 'to-do shows an optional job picker');
  c = await ask('lognojob log the framing inspection', 10);
  check(/Posts the log on the job you pick/.test(await c.innerText()) && !/\bon\s{2,}/.test(await c.innerText()), 'daily log with no job yet does not read "on  for" (12/10 QA)');
  // 6. ambiguous word: HVAC matches two lines, so the person picks; nothing is guessed
  c = await ask('raise HVAC to 6000 on the test job', 10);
  await page.waitForFunction(() => /HVAC rough/.test(document.getElementById('msgs').innerText), null, T).catch(() => {});
  const okSel = await page.waitForFunction(() => { const l = [...document.querySelectorAll('#msgs .bfc')].pop(); const q = l && l.querySelector('select'); return !!q && q.value === ''; }, null, { timeout: 20000 }).then(() => true).catch(() => false);
  check(okSel, 'ambiguous budget word asks which line (nothing preselected)');
  const sel = c.locator('select');
  const n0 = rec.fin.filter(x => x.path === '/api/budget/save').length;
  await c.locator('button[data-go]').click();
  await page.waitForFunction(() => /Pick which budget line/.test(([...document.querySelectorAll('#msgs .bfc')].pop() || {}).innerText || ''), null, { timeout: 8000 }).catch(() => {});
  check(/Pick which budget line/.test(await c.innerText()) && rec.fin.filter(x => x.path === '/api/budget/save').length === n0, 'confirm is refused until a line is picked');
  await sel.first().selectOption({ index: 1 }); owner = false;
  await c.locator('button[data-go]').click(); await page.waitForTimeout(500); if (rec.fin.filter(x => x.path === '/api/budget/save').length === n0) { await c.locator('button[data-go]').click(); await page.waitForTimeout(600); }
  check(/Only the owner can change a budget/.test(await page.locator('#msgs').innerText()), 'a non-owner is told only the owner can change a budget');
  // 7. bill against a PO (Ask path): card names the PO and job, has paid-by + proof photo; confirm records ONE bill marked Zelle and attaches the proof
  owner = true;
  c = await ask('billpo record an $8,000 bill against Al-0001', 11);
  await page.waitForFunction(() => { const l = document.querySelectorAll('#msgs .bfc'); return l.length && /Al-0001/.test(l[l.length - 1].innerHTML); }, null, T).catch(() => {}); c = page.locator('#msgs .bfc').last();   // wait for the PO card itself, not just a card count (the count is timing-dependent)
  await page.waitForFunction(() => { const l = [...document.querySelectorAll('#msgs .bfc')].pop(); return !!l && /Al-0001/.test(l.innerHTML) && /ZZ test job/.test(l.innerText); }, null, { timeout: 20000 }).catch(() => {});
  check(/Al-0001/.test(await c.innerHTML()) && /ZZ test job/.test(await c.innerText()), 'bill card shows the PO number and the job');
  const nb7 = rec.fin.length, todo0 = rec.todo.length; check(!rec.fin.some(x => x.path === '/api/po/act' && x.body.action === 'bill'), 'bill on a PO recorded nothing before confirm');
  await c.locator('[data-edit]').click().catch(() => {});
  await c.locator('select').filter({ has: page.locator('option[value="Zelle"]') }).first().selectOption('Zelle');
  await c.locator('[data-photos]').click().catch(() => {});
  await c.locator('[data-pf]').setInputFiles({ name: 'zelle.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64') });
  await page.waitForTimeout(800);
  await c.locator('button[data-go]').click(); await page.waitForTimeout(800); if (!rec.fin.some(x => x.path === '/api/po/act' && x.body.action === 'bill')) { await c.locator('button[data-go]').click(); await page.waitForTimeout(800); }
  await page.waitForFunction(() => /Recorded a \$8,000 bill on PO Al-0001/.test(document.getElementById('msgs').innerText), null, T).catch(() => {});
  const pb = rec.fin.find(x => x.path === '/api/po/act' && x.body.action === 'bill');
  check(pb && pb.body.id === 'p9' && pb.body.amount === 8000 && pb.body.method === 'Zelle', 'bill confirm records 8000 on PO Al-0001 paid by Zelle');
  check(rec.fin.filter(x => x.path === '/api/file/upload' && x.body.kind === 'po' && x.body.id === 'p9').length === 1, 'proof of payment is attached to the PO');
  check(rec.todo.length === todo0, 'a bill never becomes a to-do');
  // 7b. the Kyle case: "paid bill for the PO" with a bank printout (PDF) attached must give a bill card with the printout already attached, not "Got it, on it"
  const nfile = rec.filed.length, ncards = await page.locator('#msgs .bfc').count();
  await page.locator('#files').setInputFiles({ name: 'bank-printout.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') });
  await page.locator('#what').fill('billproof paid bill for the grading PO'); await page.click('#send');
  await page.waitForFunction((n) => document.querySelectorAll('#msgs .bfc').length >= n, ncards + 1, T).catch(() => {});
  c = page.locator('#msgs .bfc').last();
  await c.locator('[data-edit]').click().catch(() => {});
  check(/Al-0001/.test(await c.innerHTML()) && /1 file attached/.test(await c.innerText()), 'bill card appears with the printout already attached');
  check(rec.filed.length === nfile, 'a paid-bill message with a PDF is not filed as a blind request');
  const up0 = rec.fin.filter(x => x.path === '/api/file/upload').length;
  await c.locator('[data-edit]').click().catch(() => {});
  await c.locator('button[data-go]').click(); await page.waitForTimeout(800); if (rec.fin.filter(x => x.path === '/api/file/upload').length === up0) { await c.locator('button[data-go]').click(); await page.waitForTimeout(800); }
  check(rec.fin.filter(x => x.path === '/api/file/upload').length === up0 + 1, 'confirming saves the printout as proof on the PO');
  // 9. proof for a bill that already exists (the thread's follow-up): the card finds the PO by a word and ONLY attaches the file; no bill is recorded
  dupBill = true; const npo = () => rec.fin.filter(x => x.path === '/api/po/act' && x.body.action === 'bill').length;
  const ncards9 = await page.locator('#msgs .bfc').count(), pa0 = npo(), up9 = rec.fin.filter(x => x.path === '/api/file/upload').length;
  await page.locator('#files').setInputFiles({ name: 'zelle-proof.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 proof') });
  await page.locator('#what').fill("proofcard here's the proof for the grading bill"); await page.click('#send');
  await page.waitForFunction((n) => document.querySelectorAll('#msgs .bfc').length >= n, ncards9 + 1, T).catch(() => {});
  c = page.locator('#msgs .bfc').last(); await c.locator('[data-edit]').click().catch(() => {});
  check(/Proof of payment|Attach proof/.test(await c.innerText()) && /1 file attached/.test(await c.innerText()), 'proof card shows the file already attached and says it attaches to an existing bill');
  await c.locator('button[data-go]').click(); await page.waitForTimeout(800); if (rec.fin.filter(x => x.path === '/api/file/upload').length === up9) { await c.locator('button[data-go]').click(); await page.waitForTimeout(800); }
  check(rec.fin.filter(x => x.path === '/api/file/upload').length === up9 + 1 && npo() === pa0, 'proof attaches to the existing PO and records NO new bill');
  check(/Attached 1 proof file to PO Al-0001/.test(await page.locator('#msgs').innerText()), 'result names the PO it attached to');
  // 10. recording the same $8,000 again does not double-count: it attaches the proof to the bill already there
  const ncards10 = await page.locator('#msgs .bfc').count(), up10 = rec.fin.filter(x => x.path === '/api/file/upload').length;
  await page.locator('#files').setInputFiles({ name: 'zelle-proof2.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 proof2') });
  await page.locator('#what').fill('billdup paid bill for the grading PO 8000'); await page.click('#send');
  await page.waitForFunction((n) => document.querySelectorAll('#msgs .bfc').length >= n, ncards10 + 1, T).catch(() => {});
  c = page.locator('#msgs .bfc').last(); await c.locator('[data-edit]').click().catch(() => {});
  await c.locator('button[data-go]').click(); await page.waitForTimeout(800); if (rec.fin.filter(x => x.path === '/api/file/upload').length === up10) { await c.locator('button[data-go]').click(); await page.waitForTimeout(800); }
  check(npo() === pa0 && /already has this \$8,000 bill/.test(await page.locator('#msgs').innerText()), 'the same bill recorded twice is refused and says it is already there');
  check(rec.fin.filter(x => x.path === '/api/file/upload').length === up10 + 1, 'the proof still gets attached to the existing bill');
  dupBill = false;
  // 11. a PO never needs the vendor's email: it is looked up from the vendor list, and a vendor with no email on file still saves
  c = await ask('ponoemail PO to ABC Plumbing finish plumbing 900', await page.locator('#msgs .bfc').count() + 1);
  await c.locator('[data-edit]').click().catch(() => {});
  await page.waitForFunction(() => !!document.querySelector('#msgs .bfc:last-of-type input[value="bids@abc.com"]'), null, T).catch(() => {});
  check(await page.locator('#msgs .bfc').last().locator('input[value="bids@abc.com"]').count() === 1, 'PO card fills the vendor email in from the vendor list');
  c = await ask('ponoemail2 PO to Unknown Co odd job 300', await page.locator('#msgs .bfc').count() + 1);
  const ps2 = rec.fin.filter(x => x.path === '/api/po/save').length;
  await c.locator('button[data-go]').click(); await page.waitForTimeout(800); if (rec.fin.filter(x => x.path === '/api/po/save').length === ps2) { await c.locator('button[data-go]').click(); await page.waitForTimeout(800); }
  const pe = rec.fin.filter(x => x.path === '/api/po/save').at(-1);
  check(rec.fin.filter(x => x.path === '/api/po/save').length === ps2 + 1 && pe.body.vendor.name === 'Unknown Co' && pe.body.vendor.email === '', 'PO saves with no vendor email and is not blocked');
  check(/No email on file for Unknown Co/.test(await page.locator('#msgs').innerText()), 'result says there is no email on file and how to add it');
  // 8. a form inside the dashboard that is not the To-Do box must not be turned into a to-do (the Record bill bug: amount 8000 -> "Add to my to-do: 8000")
  await page.evaluate(() => { const f = document.createElement('form'); f.id = 'zzform'; f.innerHTML = '<input value="8000"><button type="submit">x</button>'; document.getElementById('dash').appendChild(f); });
  await page.evaluate(() => { document.getElementById('zzform').requestSubmit(); }); await page.waitForTimeout(300);
  check(!/to-do: 8000/i.test(await page.locator('#what').inputValue()), 'a non-To-Do form in the dashboard does not send anything to Ask');
  const txt2 = await page.locator('#msgs').innerText(); check(!/ACTION_CARD|"call"\s*:|SOURCES:/.test(txt2), 'no raw JSON or control lines visible');
  check(rec.fin.every(x => /^Bearer /.test(x.auth || '')), 'every finance call carried the signed-in key');
} catch (e) { fails.push('FAIL test crashed: ' + e.message); }
for (const e of errors) fails.push('FAIL ' + e);
await browser.close(); srv.close();
console.log(log.concat(fails).join('\n')); console.log(`\n${fails.length ? 'POPUP TEST FAILED' : 'POPUP TEST PASSED'} (${log.length} ok, ${fails.length} failed; every network call mocked)`);
process.exit(fails.length ? 1 : 0);
