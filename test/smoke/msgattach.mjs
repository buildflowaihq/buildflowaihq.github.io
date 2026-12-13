// Messages: attach files (from this computer and from the job files), Forward with the message files carried along, staff chips. All network mocked; nothing leaves the page.
// Run: node test/smoke/msgattach.mjs   (from the repo root; needs playwright + chromium).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import { kdbCfg } from './kdb-cfg.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/json' };
const srv = http.createServer((q, s) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(fs.readFileSync(p)); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
const fails = [], log = [], rec = { mail: [], msgsave: [], external: [] }; const check = (ok, w) => (ok ? log : fails).push((ok ? 'ok   ' : 'FAIL ') + w);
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
check(await page.locator('[data-mfwd]').count() === 1, 'each message has a Forward button');
// Forward: opens a Fwd: draft, the message files are carried along, a staff chip fills To
await page.evaluate(() => document.querySelector('[data-mfwd]').click()); await page.waitForTimeout(1200);
check(/^Fwd: Door styles/.test(await page.inputValue('[data-mcf="subject"]')), 'Forward subject starts with Fwd:');
check(/Forwarded message/.test(await page.inputValue('[data-mcf="body"]')) && /Here are the doors/.test(await page.inputValue('[data-mcf="body"]')), 'Forward quotes the original');
check(await page.locator('.dk-mc .dk-chip.on', { hasText: 'doors.txt' }).count() === 1, 'the message file doors.txt is carried onto the Forward');
check(await page.locator('[data-mto]').count() === 2, 'staff chips for Kyle and Mary (not yourself)');
await page.evaluate(() => document.querySelector('[data-mto*="kyle@"]').click()); await page.waitForTimeout(300);
await page.evaluate(() => document.querySelector('[data-mto*="mary@"]').click()); await page.waitForTimeout(300);
check(/kyle@example.com, mary@example.com/.test(await page.inputValue('[data-mcf="to"]')), 'To has Kyle and Mary');
// pick a job file
await page.evaluate(() => document.querySelector('[data-mpick]').click()); await page.waitForTimeout(300);
await page.fill('[data-mps]', 'permit'); await page.waitForTimeout(300);
check(await page.locator('[data-mpf]').count() === 1, 'job file search narrows to Permit card.pdf');
await page.evaluate(() => document.querySelector('[data-mpf]').click()); await page.waitForTimeout(300);
// upload from computer
await page.setInputFiles('[data-mfiles]', { name: 'site photo.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') }); await page.waitForTimeout(500);
check(await page.locator('.dk-mc .dk-chip.on', { hasText: 'site photo.txt' }).count() === 1, 'uploaded file shows in the attached list');
await page.evaluate(() => document.querySelector('[data-msend]').click()); await page.waitForTimeout(900);
const m = rec.mail[0];
check(m && m.to.join() === 'kyle@example.com,mary@example.com', 'mail goes to Kyle and Mary: ' + (m && m.to));
check(m && (m.uploads || []).length === 2 && m.uploads.some((u) => u.name === 'doors.txt' && Buffer.from(u.data, 'base64').toString() === 'door list') && m.uploads.some((u) => u.name === 'site photo.txt' && Buffer.from(u.data, 'base64').toString() === 'hello'), 'carried and uploaded files travel as base64 uploads');
check(m && (m.attachments || []).length === 1 && /1AbCdEfGhIjKlMnOpQrStUv/.test(m.attachments[0].url), 'the picked job file travels as a Drive attachment');
check(rec.msgsave.length >= 1 && /Attached: doors.txt, site photo.txt, Permit card.pdf/.test(rec.msgsave[0].body), 'the job thread notes the attached file names: ' + JSON.stringify(rec.msgsave[0] && rec.msgsave[0].body.slice(-60)));
// Reply all: To = the sender, Cc = everyone else on the message; Cc travels with the send; the camera button is there
await page.evaluate(() => document.querySelector('[data-mreplyall]').click()); await page.waitForTimeout(800);
check((await page.inputValue('[data-mcf="to"]')).includes('@'), 'Reply all fills To');
check(await page.locator('[data-mcf="cc"]').count() === 1 && await page.locator('[data-mcam]').count() === 1, 'Cc field and Take photo button are there');
await page.fill('[data-mcf="cc"]', 'kyle@example.com'); await page.fill('[data-mcf="body"]', 'ok'); await page.evaluate(() => document.querySelector('[data-msend]').click()); await page.waitForTimeout(1200);
check(rec.mail.length >= 2 && JSON.stringify(rec.mail[rec.mail.length - 1].cc) === '["kyle@example.com"]', 'Cc is sent: ' + JSON.stringify(rec.mail[rec.mail.length - 1] && rec.mail[rec.mail.length - 1].cc));
const ext = rec.external.filter((h) => !/fonts\.googleapis|fonts\.gstatic|open-meteo/.test(h)); check(ext.length === 0, 'nothing went to any outside host: ' + ext.join(','));
check(errors.length === 0, 'no page errors ' + errors.join('|'));
console.log(log.join('\n')); if (fails.length) { console.log(fails.join('\n')); process.exitCode = 1; }
await browser.close(); srv.close();
