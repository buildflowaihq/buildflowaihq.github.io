// Cancel-on-every-to-do test for the BuildFlowAI app (an owner asked for a delete 12/14). DRY RUN: every network call is mocked.
// Checks, on phone and desktop as a non-admin owner: each kind of own open to-do (plain, did-this-get-done, working, decision, new-plan ask) has exactly one Cancel; the Everyone view has no Cancel on a teammate's to-do;
// Assigned out lets the person who handed a to-do over cancel it; tapping Cancel sends op cancel for that id only and the row moves to Done recently with Undo. Not covered: the admin path (server checks it).
// Run: node todocancel.mjs   (needs playwright + chromium; CHROME_PATH optional; SHOT=prefix saves screenshots)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const KEY = 'smoketestkey0123456789abcdef';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/json', '.m4a': 'audio/mp4' };
const srv = http.createServer((q, s) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(fs.readFileSync(p)); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
const fails = [], log = []; const check = (ok, what) => { (ok ? log : fails).push((ok ? 'ok   ' : 'FAIL ') + what); };
const now = new Date().toISOString();
const items = [
  { id: 'T1-aaaa', person: 'Mary', title: 'Plain open to-do', detail: '', job: '', source: 'Ask', status: 'open', created: now },
  { id: 'T2-bbbb', person: 'Mary', title: 'Did this get done card', detail: '', job: '', source: 'Ask', status: 'ask', note: 'Did this get done?', created: now },
  { id: 'T3-cccc', person: 'Mary', title: 'Working card', detail: '', job: '', source: 'Ask', status: 'working', note: 'BuildFlowAI is on it.', created: now },
  { id: 'T4-dddd', person: 'Mary', title: 'Decision card', detail: 'DECISION {"opts":[{"l":"Vendor A","r":"cheaper","rec":true,"why":"in stock"},{"l":"Vendor B"}]}', job: '', source: 'Ask', status: 'open', created: now },
  { id: 'T6-ffff', person: 'Kyle', title: 'Kyle did this get done card', detail: '', job: '', source: 'Ask', status: 'ask', note: 'Did this get done?', created: now },
  { id: 'T8-hhh1', person: 'Mary', title: 'Money ask: approve the $4,200 invoice', detail: '', job: '', source: 'Ask', status: 'ask', note: 'Did this get done?', created: now },
  { id: 'T8-hhh2', person: 'Mary', title: 'Money working: pay the $900 bill', detail: '', job: '', source: 'Ask', status: 'working', note: 'BuildFlowAI is on it.', created: now },
  { id: 'T8-hhh3', person: 'Mary', title: 'Money plain: send invoice Glen-0007', detail: '', job: '', source: 'Ask', status: 'open', created: now },
  { id: 'T8-hhh4', person: 'Mary', title: 'Money decision: approve the $5,000 change order', detail: 'DECISION {"opts":[{"l":"Approve","rec":true,"why":"in budget"},{"l":"Hold"}]}', job: '', source: 'Ask', status: 'open', created: now },
  { id: 'T7-gggg', person: 'Kyle', title: 'Handed to Kyle by Mary', detail: '', job: '', source: 'Assigned by Mary', status: 'open', created: now },
  { id: 'T5-eeee', person: 'Mary', title: 'Show new plans to the client?', detail: 'New plan [[plan:zz-job|p1|A1.pdf]]', job: '', source: 'BuildFlowAI', status: 'open', created: now }];
const run = async (vp) => {
  const rec = { post: [] }, browser = await chromium.launch({ args: ['--no-sandbox'], executablePath: process.env.CHROME_PATH || undefined });
  const ctx = await browser.newContext({ viewport: vp });
  await ctx.addInitScript(({ key }) => { try { localStorage.setItem('abf_k', key); localStorage.setItem('bf-ps', '0'); } catch (e) {} }, { key: KEY });
  const json = (route, o) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
  await ctx.route('**/*', async (route) => {
    const req = route.request(), u = new URL(req.url()); if (u.origin === base && u.pathname.endsWith('/phone-shell.json')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"enabled":false,"who":[]}' }); if (u.origin === base) return route.continue();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (u.hostname.endsWith('workers.dev') && u.pathname === '/api/dash/todo-team') return json(route, { ok: true, may_assign: false, team: [] });
    if (u.hostname === 'script.google.com') {
      if (req.method() === 'GET') { const a = u.searchParams.get('action'); return json(route, a === 'todos' ? { ok: true, me: 'Mary', admin: false, team: true, items } : a === 'reqstatus' ? { ok: true, s: {} } : { ok: true, name: 'Mary' }); }
      const b = JSON.parse(req.postData() || '{}'); rec.post.push(b); if (b.action === 'todo' && b.op === 'cancel') { const t = items.find((x) => x.id === b.id); if (t) { t.status = 'cancelled'; t.updated = new Date().toISOString(); } } return json(route, { ok: true });
    }
    return json(route, { ok: false });
  });
  const page = await ctx.newPage(); const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) errors.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(`${base}/app.html?k=${KEY}&zz=1#todo`, { waitUntil: 'load' });
  await page.waitForSelector('#todoList .item', { timeout: 8000 }); await page.waitForTimeout(800);
  return { page, rec, errors, browser };
};
try {
  for (const [name, vp] of [['phone', { width: 375, height: 800 }], ['desktop', { width: 1280, height: 900 }]]) {
    const ST = { 'T2-bbbb': 'ask', 'T3-cccc': 'working', 'T6-ffff': 'ask', 'T8-hhh1': 'ask', 'T8-hhh2': 'working' }; items.forEach((t) => { t.status = ST[t.id] || 'open'; });
    const { page, rec, errors, browser } = await run(vp);
    const more = async (c) => { const m = c.locator('.acts button.more'); if (await m.count() && (await m.getAttribute('aria-expanded')) !== 'true') { await m.click(); await page.waitForTimeout(250); } };
    for (const t of items.filter((x) => x.person === 'Mary')) { const c = page.locator('#todoList .item', { hasText: t.title }).first(); await more(c); check(await c.locator('.acts button', { hasText: /^Cancel$/ }).count() === 1, name + ': exactly one Cancel on "' + t.title + '"'); }
    await page.locator('#filters button', { hasText: /^Everyone$/ }).click(); await page.waitForTimeout(300);
    check(await page.locator('#todoList .item', { hasText: 'Kyle did this get done card' }).first().locator('.acts button', { hasText: /^Cancel$/ }).count() === 0, name + ': Everyone view: no Cancel on a teammate\'s to-do (it is their list)');
    await page.locator('#filters button', { hasText: /^Mary$/ }).click(); await page.waitForTimeout(300);
    if (process.env.SHOT) for (const [k, t] of [['plan', 'Show new plans to the client?'], ['decision', 'Decision card']]) await page.locator('#todoList .item', { hasText: t }).first().screenshot({ path: `${process.env.SHOT}-${name}-card-${k}.png` });
    for (const t of items.filter((x) => /^Money /.test(x.title))) { const c = page.locator('#todoList .item', { hasText: t.title }).first(); await more(c); const st = await c.evaluate((e) => { const q = e.querySelector('.q'), cs = getComputedStyle(e); return { left: cs.borderLeftColor, top: cs.borderTopColor, q: q ? getComputedStyle(q).color : '', mi: !!e.querySelector('.mi') }; }); check(st.mi && st.left === 'rgb(255, 194, 26)' && !/^rgba?\(180, 238, 58/.test(st.top) && (!st.q || st.q === 'rgb(255, 211, 92)' || st.q.startsWith('rgb(2')), name + ': money card "' + t.title + '" is gold with the $ icon (' + JSON.stringify(st) + ')'); if (process.env.SHOT) await c.screenshot({ path: `${process.env.SHOT}-${name}-money-${t.id}.png` }); }
    check(await page.locator('#todoList .item', { hasText: 'Handed to Kyle by Mary' }).first().locator('button', { hasText: /^Cancel$/ }).count() === 1, name + ': Assigned out lets the person who handed it over cancel it');
    await page.locator('#todoList .item', { hasText: 'Did this get done card' }).first().locator('.acts button', { hasText: /^Cancel$/ }).click(); await page.waitForTimeout(600);
    check(rec.post.some((b) => b.action === 'todo' && b.op === 'cancel' && b.id === 'T2-bbbb'), name + ': Cancel sends op cancel for that to-do only');
    check(/Created today/.test(await page.locator('#todoList .item', { hasText: 'Plain open to-do' }).first().innerText()) && !/open today/.test(await page.locator('#todoList').innerText()), name + ': cards show "Created today" (creation date) instead of an age');
    const txt = await page.locator('#todoList').innerText();
    check(/Cancelled/.test(txt) && /Undo/.test(txt), name + ': cancelled to-do moves to Done recently with Undo (kept, not deleted)');
    check(await page.locator('#todoList .item', { hasText: 'Plain open to-do' }).count() === 1, name + ': the other to-dos are untouched');
    check(errors.length === 0, name + ': no console errors ' + errors.join(' | ')); await browser.close();
  }
} catch (e) { fails.push('FAIL exception: ' + e.message); }
srv.close(); console.log(log.join('\n')); if (fails.length) { console.log(fails.join('\n')); process.exit(1); } console.log('todocancel ok');
