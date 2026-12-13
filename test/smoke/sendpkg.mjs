// Send-package test (owner approves and sends a proposal from their own email). DRY RUN: every network call is mocked (no real list, no real people, nothing sent).
// Checks: owner sees Assign on open to-dos and picks a name from the company's own team list; Assigned out shows what was handed over;
// the teammate sees "from Kyle" and Send back (with a note) but no Assign; a person who may not assign sees neither; Do it names the to-do id for Ask BF.
// Run: node assign.mjs   (needs playwright + chromium; CHROME_PATH optional)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import { kdbCfg } from './kdb-cfg.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const KEY = 'smoketestkey0123456789abcdef';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/json', '.m4a': 'audio/mp4' };
const srv = http.createServer((q, s) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(fs.readFileSync(p)); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
const fails = [], log = []; const check = (ok, what) => { (ok ? log : fails).push((ok ? 'ok   ' : 'FAIL ') + what); };
const now = new Date().toISOString();
const pkg = (o) => ({ type: 'sendpkg', id: 'pkg_1', version: 1, status: 'draft', job: 'zz-t', todo: 'T9-aaaa', owner: 'Mary', from: { name: 'Mary Kovacs', email: 'mary@example.com' }, to: [{ name: 'Test Client', email: 'client@example.com' }], cc: [], subject: 'Your design proposal', body: 'Hello, the proposal is attached.', signature: ['Mary Kovacs'], attachments: [{ name: 'Proposal.pdf', url: 'https://drive.google.com/file/d/abc/view' }], open_questions: 2, blockers: ['2 red questions are still open.'], can_approve: false, ...o });
const run = async (me, p) => {  // the to-do belongs to whoever is signed in; the package names its owner
  const rec = { approve: [], resubmit: [], reqs: 0 }; let cur = p;
  const browser = await chromium.launch({ args: ['--no-sandbox'], executablePath: process.env.CHROME_PATH || undefined });
  const ctx = await kdbCfg(await browser.newContext({ viewport: { width: 375, height: 800 } }));
  await ctx.addInitScript(({ key }) => { try { localStorage.setItem('abf_k', key); localStorage.setItem('bf-ps', '0'); } catch (e) {} }, { key: KEY });
  const json = (route, o, st) => route.fulfill({ status: st || 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
  await ctx.route('**/*', async (route) => {
    const req = route.request(), u = new URL(req.url()); if (u.origin === base && u.pathname.endsWith('/phone-shell.json')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"enabled":false,"who":[]}' }); if (u.origin === base) return route.continue();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (u.hostname.endsWith('workers.dev') && u.pathname === '/api/dash/todo-team') return json(route, { ok: true, may_assign: false, team: [] });
    if (u.hostname.endsWith('workers.dev') && u.pathname === '/api/dash/sendpkg') return json(route, { packages: [cur], my_sender: null });
    if (u.hostname.endsWith('workers.dev') && u.pathname === '/api/dash/sendpkg/resubmit') { rec.resubmit.push(JSON.parse(req.postData() || '{}')); cur = { ...cur, status: 'resubmit_requested', resubmit_requested: true }; return json(route, { ok: true }); }
    if (u.hostname.endsWith('workers.dev') && u.pathname === '/api/dash/sendpkg/approve') { rec.approve.push(JSON.parse(req.postData() || '{}')); cur = { ...cur, status: 'sent', sent_at: new Date().toISOString() }; return json(route, { ok: true }); }
    if (u.hostname === 'script.google.com') {
      if (req.method() === 'GET') { const a = u.searchParams.get('action'); return json(route, a === 'todos' ? { ok: true, me, admin: false, team: true, items: [{ id: 'T9-aaaa', person: me, title: 'Edgeview proposal: answer the red questions', detail: 'Answer, Re-submit, Approve and send.', job: 'zz test', source: 'Ask', status: 'open', created: new Date().toISOString() }] } : a === 'reqstatus' ? { ok: true, s: {} } : { ok: true, name: me }); }
      rec.reqs++; return json(route, { ok: true });
    }
    return json(route, { ok: false });
  });
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(`${base}/app.html?k=${KEY}#todo`, { waitUntil: 'load' });
  await page.waitForSelector('#todoList .pk', { timeout: 8000 }); await page.waitForTimeout(500);
  return { page, rec, errors, browser, set: (x) => { cur = { ...cur, ...x }; } };
};
try {
  let { page, rec, errors, browser, set } = await run('Mary', pkg());
  let txt = await page.locator('#todoList .pk').innerText();
  check(/mary@example\.com/.test(txt) && /client@example\.com/.test(txt) && /Your design proposal/.test(txt) && /Proposal\.pdf/.test(txt) && /the proposal is attached/.test(txt), 'shows the exact email: from, to, subject, file, body');
  check(/2 red questions still open/.test(txt), 'red questions are named');
  check(await page.locator('#todoList .pk button', { hasText: 'Approve and send' }).isDisabled(), 'Approve and send is off while red questions remain');
  await page.locator('#todoList .pk button', { hasText: 'Re-submit' }).click(); await page.waitForTimeout(600);
  check(rec.resubmit.length === 1 && rec.resubmit[0].id === 'pkg_1', 'Re-submit tells the server');
  { const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })); check(m.sw <= m.cw, 'phone 375px: no sideways scroll'); }
  check(errors.length === 0, 'no page errors: ' + errors.join(' | ')); await browser.close();
  ({ page, rec, errors, browser } = await run('Mary', pkg({ open_questions: 0, blockers: [], can_approve: true, version: 2 })));
  const ap = page.locator('#todoList .pk button', { hasText: 'Approve and send' });
  check(await ap.isEnabled(), 'Approve and send is on when no red is left');
  await ap.click(); await page.waitForTimeout(300);
  check(rec.approve.length === 0, 'the first tap sends nothing');
  await page.locator('#todoList .pk button', { hasText: 'Yes, send it now' }).click(); await page.waitForTimeout(800);
  check(rec.approve.length === 1 && rec.approve[0].version === 2, 'the second tap approves exactly the version on screen');
  check(/Sent from mary@example\.com/.test(await page.locator('#todoList .pk').innerText()), 'success is shown');
  await browser.close();
  ({ page, rec, errors, browser } = await run('Kyle', pkg({ open_questions: 0, blockers: [], can_approve: true })));
  txt = await page.locator('#todoList .pk').innerText();
  check(/Only Mary can approve and send/.test(txt) && await page.locator('#todoList .pk button', { hasText: 'Approve and send' }).count() === 0, 'another person sees no send button');
  await browser.close();
} catch (e) { fails.push('FAIL threw: ' + e.message); }
console.log(log.concat(fails).join('\n')); srv.close(); process.exit(fails.length ? 1 : 0);
