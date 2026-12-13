// Edit job details: client name, email and phone rows (one client record on the job), portal homeowners shown, save posts clients, no invite. All network mocked.
// Run: node test/smoke/jobclients.mjs   (from the repo root; needs playwright + chromium). SHOT=1 saves a desktop screenshot.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import { kdbCfg } from './kdb-cfg.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/json' };
const srv = http.createServer((q, s) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(fs.readFileSync(p)); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
const fails = [], log = [], rec = { save: [], invite: [], external: [], chat: [] }; const check = (ok, w) => (ok ? log : fails).push((ok ? 'ok   ' : 'FAIL ') + w);
const KEY = 'bf_smoketestkey0123456789abcdef';
const jobs = [{ id: 'sample-a', name: '100 Sample St', client: 'Sample Owner One (to confirm)', city: 'Town', color: '#8DB8F2', stage: 'Building', build: true, team: ['kyle'], addr: '100 Sample St', zip: '90000', contacts: [['Client', 'Sample Owner One (to confirm)'], ['Project lead', 'Kyle']], waiting: [], next: '', said: null, money: [], jd: {} },
  { id: 'sample-b', name: '200 Sample Ave', client: 'Pat Two & Lee Two', city: 'Town', color: '#D9A7C7', stage: 'Building', build: true, team: ['kyle'], addr: '200 Sample Ave', zip: '90000', contacts: [['Clients', 'Pat Two & Lee Two'], ['Project lead', 'Kyle']], waiting: [], next: '', said: null, money: [], jd: {} }];
const owners = { 'sample-b': [{ name: 'Pat Two', email: 'pat.two@example.com' }, { name: 'Lee Two', email: 'lee.two@example.com' }, { name: 'Lee Two', email: 'lee.second@example.com' }] };
const people = { 'sample-b': [{ name: 'Pat Two', emails: ['pat.two@example.com'], active_since: '2026-12-03T18:00:00Z' }, { name: 'Lee Two', emails: ['lee.two@example.com', 'lee.second@example.com'] }] };
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await kdbCfg(await browser.newContext({ viewport: { width: 1280, height: 1000 }, deviceScaleFactor: 1 }));
await ctx.addInitScript(({ key }) => { try { localStorage.setItem('abf_k', key); localStorage.setItem('bf-ps', '0'); localStorage.setItem('dk-layout', 'desktop'); } catch (e) {} }, { key: KEY });
const json = (route, o, status) => route.fulfill({ status: status || 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
await ctx.route('**/*', async (route) => {
  const req = route.request(), u = new URL(req.url());
  if (u.origin === base) return route.continue();
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  if (u.hostname.endsWith('workers.dev')) {
    if (u.pathname === '/api/auth/me') return json(route, { ok: true, user: { name: 'Kyle', email: 'kyle@example.com', role: 'owner', login_role: 'owner' }, role: 'owner', login_role: 'owner', name: 'Kyle' });
    if (u.pathname === '/api/dash/jobdetails' && req.method() === 'GET') { const j = u.searchParams.get('job'); return json(route, { ok: true, portal: !!owners[j], live: false, owners: owners[j] || [], people: people[j] || [] }); }
    if (u.pathname === '/api/dash/jobdetails') { const b = JSON.parse(req.postData() || '{}'); rec.save.push(b); const j = jobs.find((x) => x.id === b.job); if (b.fields.clients) { j.client = b.fields.clients.map((c) => c.name).join(' & '); j.contacts = b.fields.clients.map((c) => ['Client', c.name, c.email, c.phone]).concat(j.contacts.filter((c) => !/^clients?$/i.test(c[0]))); } return json(route, { ok: true, job: j, changed: ['clients'], portal: 'updated' }); }
    if (u.pathname === '/api/chat') { try { rec.chat.push(JSON.stringify(JSON.parse(req.postData() || '{}'))); } catch (e) { rec.chat.push(String(req.postData())); } }
    if (/invite/.test(u.pathname)) rec.invite.push(u.pathname);
    if (u.pathname === '/api/dash') return json(route, { jobs, me: { id: 'kyle', name: 'Kyle' }, history: {}, people: { kyle: 'kyle@example.com' }, todos: [], activity: [] });
    return json(route, { ok: true });
  }
  if (u.hostname === 'script.google.com') return json(route, { ok: true, items: [], me: 'Kyle', admin: true });
  rec.external.push(u.hostname); return json(route, { ok: false });
});
const page = await ctx.newPage(); const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(base + '/app.html'); await page.waitForTimeout(1500);
await page.evaluate(() => { window.__bfRole = 'owner'; }); 
const dashBtn = page.getByText(/^Dash(board)?$/).first(); await dashBtn.click({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(1500);
const go = async (job) => { await page.evaluate((j) => { const v = document.querySelector('[data-view="' + j + '"]'); if (v) v.click(); }, job); await page.waitForTimeout(500); await page.evaluate(() => { const v = document.querySelector('[data-pg="det"]'); if (v) v.click(); }); await page.waitForTimeout(600); };
const openEdit = async () => { await page.evaluate(() => { const v = document.querySelector('[data-jdedit]'); if (v) v.click(); }); await page.waitForTimeout(900); };
const vals = () => page.evaluate(() => Array.from(document.querySelectorAll('[id^="jd-cn"],[id^="jd-ce"],[id^="jd-cp"]')).map((e) => e.id + ' ' + e.value).join(' ; '));
// A: names only, no portal homeowners -> "(to confirm)" gone, one blank row to add another
await go('sample-a'); check(await page.locator('[data-jdedit]').count() === 1, 'owner sees the Edit button on Job information'); await openEdit();
check(!(await page.locator('#jd-client').count()), 'the single "Clients" text box is gone');
let v = await vals(); check(/jd-cn0 Sample Owner One/.test(v) && !/to confirm/.test(v) && /jd-cn1\s+;/.test(v), 'A: client name has no "(to confirm)" and a blank row waits for another client: ' + v);
check((await page.locator('[data-clstatus="0"] button[disabled]').count()) === 1, 'C: a client with no email has the invite button greyed out');
if (process.env.SHOT) await page.screenshot({ path: '/tmp/jc-a.png', fullPage: false });
await page.fill('#jd-ce0', 'owner.one@example.com'); await page.fill('#jd-cp0', '555-010-0101'); await page.fill('#jd-cn1', 'Sample Owner Three'); await page.fill('#jd-ce1', 'owner.three@example.com');
await page.evaluate(() => document.querySelector('[data-jdsave]').click()); await page.waitForTimeout(700);
const sv = rec.save[0]; check(sv && sv.job === 'sample-a' && JSON.stringify(sv.fields.clients) === JSON.stringify([{ name: 'Sample Owner One', email: 'owner.one@example.com', phone: '555-010-0101' }, { name: 'Sample Owner Three', email: 'owner.three@example.com', phone: '' }]) && !('client' in sv.fields), 'A: Save posts the clients list (name, email, phone) and not the old single client text: ' + JSON.stringify(sv && sv.fields));
// B: portal homeowners fill in the names-only row
await go('sample-b'); await openEdit(); v = await vals();
check(/jd-cn0 Pat Two ; jd-ce0 pat.two@example.com/.test(v) && /jd-cn1 Lee Two ; jd-ce1 lee.two@example.com/.test(v), 'B: homeowners already on the portal show with their emails: ' + v);
if (process.env.SHOT) await page.screenshot({ path: '/tmp/jc-b.png', fullPage: false });
await page.evaluate(() => document.querySelector('[data-jdcancel]').click()); await page.waitForTimeout(300);
check(rec.save.length === 1, 'Cancel saves nothing');
// C: like BT, each client PERSON shows a portal status once (two addresses = one person); the invite button is only on people who are not active yet, greyed without an email; it opens the invite card for that person (nothing is sent by the button itself)
await go('sample-b'); await openEdit();
const st0 = await page.locator('[data-clstatus="0"]').innerText(), st1 = await page.locator('[data-clstatus="1"]').innerText();
check(/Active since/.test(st0) && !(await page.locator('[data-clstatus="0"] button').count()), 'C: an active client shows "Active since" and no invite button: ' + st0.replace(/\s+/g, ' '));
check(/Not invited yet/.test(st1) && /lee.second@example.com/.test(st1) && (await page.locator('[data-clstatus="1"] button:not([disabled])').count()) === 1, 'C: a client not active yet shows "Not invited yet", both addresses, one enabled Send invite button: ' + st1.replace(/\s+/g, ' '));
check((await page.locator('[data-clstatus]').count()) === 2, 'C: three rows but two people: the second address of Lee has no second status or button');
await page.evaluate(() => document.querySelector('[data-askbf]').click()); await page.waitForTimeout(900);
check(rec.chat.some((t) => /send the portal invite for job sample-b to Lee Two/.test(t)), 'C: the button asks Ask BF to invite that person only: ' + rec.chat.join(' || ').slice(0, 160));
check(rec.invite.length === 0, 'no invite call was made');
const ext = rec.external.filter((h) => !/fonts\.googleapis|fonts\.gstatic|open-meteo/.test(h)); check(ext.length === 0, 'nothing went to any outside host (page fonts and weather aside): ' + ext.join(','));
check(errors.length === 0, 'no page errors ' + errors.join('|'));
console.log(log.join('\n')); if (fails.length) { console.log(fails.join('\n')); process.exitCode = 1; }
await browser.close(); srv.close();
