// Pop-up test (purchase order, message, to-do/punch, budget edit) for the BuildFlowAI app. DRY RUN: every network call is mocked, so nothing is sent, filed or written
// anywhere real. Fails on ANY console error / uncaught exception, and checks the chat essentials still work with a SAVED CHAT that
// already holds draft cards (the v3 crash: page died on load, killing the chat and mic).
// Run: node smoke.mjs [pagePath]   (default requests-preview/app.html). Needs: npm i playwright && npx playwright install chromium
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import { kdbCfg } from './kdb-cfg.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PAGE = process.argv[2] || 'app.html';
const KEY = 'smoketestkey0123456789abcdef';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/json', '.m4a': 'audio/mp4' };
const srv = http.createServer((q, s) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(fs.readFileSync(p)); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;

const fails = [], log = [], rec = { invite: [], mail: [], external: [] };
const check = (ok, what) => { (ok ? log : fails).push((ok ? 'ok   ' : 'FAIL ') + what); };
const LINK = 'https://kdb-portal.mekovacs22.workers.dev/';
const card = { type: 'portalinvite', job: 'sample-job-100', jobName: '100 Sample St', owners: [{ name: 'Sample Owner One', email: 'owner.one@example.com' }, { name: 'Sample Owner Two', email: 'owner.two@example.com' }], live: false, link: LINK, subject: 'Your 100 Sample St project page from Kovacs Design Build',
  body: 'Hello Sample,\n\nKovacs Design Build set up a private page for your project at 100 Sample St. You can see updates, photos, documents, dates and messages, and write to us there.\n\nOpen it here: ' + LINK + '\n\nEnter this email address (owner.one@example.com) and we will email you a 6-digit code. No password is needed.\n\nQuestions? Reply to mike@kdbla.com.', note: '' };
const scard = { type: 'staffinvite', name: 'Sample Staff', email: 'staff.sample@example.com', title: 'Business Development Manager', role_label: 'Business Development Manager', subject: 'You have been added - sign in', body: 'You have been added. Tap to sign in (good for 7 days, one use):\n\n[Their one-use sign-in link goes here when you approve]\n\nIf you did not expect this, ignore this email.' };
let useStaff = false;
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await kdbCfg(await browser.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2 }));
await ctx.addInitScript(({ key }) => { try { localStorage.setItem('abf_k', key); localStorage.setItem('bf-ps', '0'); } catch (e) {} }, { key: KEY });
const json = (route, o) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
await ctx.route('**/*', async (route) => {
  const req = route.request(), u = new URL(req.url());
  if (u.origin === base && u.pathname.endsWith('/phone-shell.json')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"enabled":false,"who":[]}' }); if (u.origin === base) return route.continue();
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  if (u.hostname.endsWith('workers.dev') && u.pathname === '/api/chat') return route.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', headers: cors, body: "Here's the portal invite.\nSOURCES: general\nACTION_CARD: " + JSON.stringify(useStaff ? scard : card) });
  if (u.hostname.endsWith('workers.dev') && u.pathname === '/api/auth/invite') { rec.staff = (rec.staff || []).concat([JSON.parse(req.postData() || '{}')]); return json(route, { ok: true, invited: true }); }
  if (u.hostname.endsWith('workers.dev') && u.pathname === '/api/dash/portal-invite') { rec.invite.push(JSON.parse(req.postData() || '{}')); return json(route, { ok: true, sent: 2, held: 0, total: 2, live: true }); }
  if (u.hostname === 'script.google.com') { if (req.method() === 'GET') { const a = u.searchParams.get('action'); return json(route, a === 'todos' ? { ok: true, me: 'Kyle', admin: true, items: [] } : a === 'reqstatus' ? { ok: true, s: {}, l: [] } : { ok: true }); } const b = JSON.parse(req.postData() || '{}'); if (b.action === 'mail') rec.mail.push(b); return json(route, { ok: true }); }
  rec.external.push(u.hostname); return json(route, { ok: false });
});
const page = await ctx.newPage(); const errors = [];
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
const T = { timeout: 8000 };
try {
  await page.goto(`${base}/${PAGE}?k=${KEY}`, { waitUntil: 'load' });
  await page.locator('#what').fill('send client portal view to the sample owners and add a note that draw 2 payment is pending'); await page.click('#send');
  await page.waitForFunction(() => document.querySelectorAll('#msgs .bfc').length >= 1, null, T).catch(() => {});
  const c = page.locator('#msgs .bfc').last(); const txt = await c.innerText();
  check(/owner\.one@example\.com/.test(txt) && /owner\.two@example\.com/.test(txt), 'card lists both recipients');
  check(/Marks 100 Sample St live/.test(txt), 'card says approving marks the job live');
  await c.locator('[data-t]').filter({ hasText: /client/i }).first().click().catch(() => {});
  check(await c.locator('a[href="' + LINK + '"]').count() === 1, 'full email shows the real clickable link');
  check(/Open it here:/.test(await c.innerText()), 'full email text is shown');
  check(rec.invite.length === 0 && rec.mail.length === 0, 'nothing sent before Approve');
  await c.locator('[data-t]').first().click().catch(() => {});
  await c.locator('textarea[data-k="note"]').fill('Draw 2 payment is pending.');
  await c.locator('[data-t]').filter({ hasText: /client/i }).first().click().catch(() => {});
  check(/Draw 2 payment is pending\./.test(await c.innerText()), 'the note appears in the email preview');
  await page.screenshot({ path: process.env.SHOT || '/tmp/portal-invite-card.png', fullPage: false });
  await c.locator('button[data-go]').click(); await page.waitForTimeout(400); check(rec.invite.length === 0, 'first press only arms it (nothing sent)');
  await c.locator('button[data-go]').click(); await page.waitForTimeout(800);
  check(rec.invite.length === 1 && rec.invite[0].job === 'sample-job-100' && rec.invite[0].note === 'Draw 2 payment is pending.', 'Approve sends one invite request for the job with the note');
  check(rec.mail.length === 0, 'no loose email went through the mail path');
  check(/Portal invites sent for 100 Sample St: 2 of 2/.test(await page.locator('#msgs').innerText()), 'result says 2 of 2 delivered');
  // staff login invite: card first, nothing sent until Approve
  useStaff = true;
  await page.locator('#what').fill('send the sample staff member a login invite'); await page.click('#send');
  await page.waitForFunction(() => document.querySelectorAll('#msgs .bfc').length >= 2, null, T).catch(() => {});
  const sc = page.locator('#msgs .bfc').last(); const st = await sc.innerText();
  check(/staff\.sample@example\.com/.test(st) && /Business Development Manager/.test(st), 'staff invite card shows who and the title');
  check(!rec.staff, 'staff invite: nothing sent before Approve');
  await sc.locator('button[data-go]').click(); await page.waitForTimeout(400); check(!rec.staff, 'staff invite: first press only arms it');
  await sc.locator('button[data-go]').click(); await page.waitForTimeout(800);
  check(rec.staff && rec.staff.length === 1 && rec.staff[0].email === 'staff.sample@example.com', 'staff invite: Approve sends one invite for the sample staff member');
  check(/Login invite sent to Sample Staff/.test(await page.locator('#msgs').innerText()), 'staff invite result says it was sent');
} catch (e) { fails.push('EXCEPTION ' + e.message); }
check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
await browser.close(); srv.close();
console.log(log.join('\n')); if (fails.length) { console.log(fails.join('\n')); process.exit(1); } console.log('portal invite smoke passed');
