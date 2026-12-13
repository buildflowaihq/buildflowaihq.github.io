// Message status (from this computer and from the job files), Forward with the message files carried along, staff chips. All network mocked; nothing leaves the page.
// Run: node test/smoke/msgattach.mjs   (from the repo root; needs playwright + chromium).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import { kdbCfg } from './kdb-cfg.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/json' };
const srv = http.createServer((q, s) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(fs.readFileSync(p)); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
const fails = [], log = [], rec = { mail: [], msgsave: [], external: [], read: [] }; const check = (ok, w) => (ok ? log : fails).push((ok ? 'ok   ' : 'FAIL ') + w);
const KEY = 'bf_smoketestkey0123456789abcdef';
const jobs = [{ id: 'sample-a', name: '100 Sample St', client: 'Sample Owner One', city: 'Town', color: '#8DB8F2', stage: 'Building', build: true, team: ['kyle'], addr: '100 Sample St', zip: '90000', contacts: [['Client', 'Sample Owner One', 'owner.one@example.com', '']] }];
const history = { 'sample-a': { messages: [{ title: 'Door styles', from: 'Sample Owner One <owner.one@example.com>', to: 'sam@example.com', date: '2026-12-10 09:00', body: 'Here are the doors.', audience: 'client', mail: 1, mid: '<d1@m>', dir: 'in', files: [{ name: 'doors.txt', id: 'drv-mail-abc123' }] }], files: [{ name: 'Permit card.pdf', folder: '100 Sample St / Permits', date: '2026-11-01', url: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/view' }, { name: 'Contract.pdf', folder: '100 Sample St / Contract', date: '2026-11-02', url: 'https://drive.google.com/file/d/1ZyXwVuTsRqPoNmLkJiHgFe/view' }] } };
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
    if (u.pathname === '/api/auth/me') return json(route, { ok: true, user: { name: 'Sam', email: 'sam@example.com', role: 'owner', login_role: 'owner' }, role: 'owner', login_role: 'owner', name: 'Sam' });
    if (u.pathname === '/api/photo/view') return route.fulfill({ status: 200, contentType: 'text/plain', headers: cors, body: 'door list' });
    if (u.pathname === '/api/dash/msg-read') { if (req.method() === 'POST') { rec.read.push(JSON.parse(req.postData() || '{}')); return json(route, { ok: true }); } return json(route, { ok: true, read: {} }); }
    if (u.pathname === '/api/dash/message') { rec.msgsave.push(JSON.parse(req.postData() || '{}')); return json(route, { ok: true }); }
    if (u.pathname === '/api/dash') return json(route, { jobs, me: { id: 'sam', name: 'Sam' }, history, people: { sam: 'sam@example.com', kyle: 'kyle@example.com', mary: 'mary@example.com' }, todos: [], activity: [] });
    return json(route, { ok: true });
  }
  if (u.hostname === 'script.google.com') { const b = JSON.parse(req.postData() || '{}'); if (b.action === 'mail') { rec.mail.push(b.mail); return json(route, { ok: true, attached: (b.mail.attachments || []).length + (b.mail.uploads || []).length }); } return json(route, { ok: true, items: [], me: 'Sam', admin: true }); }
  rec.external.push(u.hostname); return json(route, { ok: false });
});
const page = await ctx.newPage(); const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(base + '/app.html'); await page.waitForTimeout(1500);
await page.evaluate(() => { window.__bfRole = 'owner'; });
const dashBtn = page.getByText(/^Dash(board)?$/).first(); await dashBtn.click({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(1500);
await page.evaluate(() => { const v = document.querySelector('[data-view="sample-a"]'); if (v) v.click(); }); await page.waitForTimeout(500);
await page.evaluate(() => { const v = document.querySelector('[data-pg="msgs"]'); if (v) v.click(); }); await page.waitForTimeout(800);
await page.waitForTimeout(1200);
const txt = await page.locator('#dk-c-messages').innerText();
check(await page.locator('.dk-needs').count() === 1, 'Needs reply filter is there');
check(/Needs reply|Answered|Waiting on client/.test(txt), 'rows show a status: ' + txt.replace(/\s+/g, ' ').slice(0, 200));
check(rec.read.length >= 1 && rec.read[0].job === 'sample-a', 'opening the conversation marks it read on the server for this person');
check(errors.length === 0, 'no page errors: ' + errors.join('; '));
console.log(log.join('\n')); if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
await browser.close(); srv.close();
