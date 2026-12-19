// Assign-a-to-do test for the BuildFlowAI app. DRY RUN: every network call is mocked (no real list, no real people, nothing sent).
// Checks: owner sees Assign on open to-dos and picks a name from the company's own team list; Assigned out shows what was handed over;
// the teammate sees "from Kyle" and Send back (with a note) but no Assign; a person who may not assign sees neither; Do it names the to-do id for Ask BF.
// Run: node assign.mjs   (needs playwright + chromium; CHROME_PATH optional)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const KEY = 'smoketestkey0123456789abcdef';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/json', '.m4a': 'audio/mp4' };
const srv = http.createServer((q, s) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(fs.readFileSync(p)); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
const fails = [], log = []; const check = (ok, what) => { (ok ? log : fails).push((ok ? 'ok   ' : 'FAIL ') + what); };
const now = new Date().toISOString();
const scenarios = {
  kyle: { me: 'Kyle', may: true, team: [{ name: 'Mary', full: 'Mary Kovacs' }, { name: 'Sam', full: 'Sam Swisher' }, { name: 'Tony', full: 'Tony Leon' }], items: [
    { id: 'T1-aaaa', person: 'Kyle', title: 'Grade the Alameda lot', detail: 'Before the pour.', job: '700 Alameda St', source: 'Ask', status: 'open', created: now },
    { id: 'T5-eeee', person: 'Kyle', title: 'Did the inspector call?', detail: '', job: '', source: 'Ask', status: 'ask', note: 'Did this get done?', created: now },
    { id: 'T6-ffff', person: 'Kyle', title: 'Pick the tile vendor', detail: 'DECISION {"opts":[{"l":"Vendor A","r":"cheaper","rec":true,"why":"in stock"},{"l":"Vendor B"}]}', job: '', source: 'Ask', status: 'open', created: now },
    { id: 'T7-gggg', person: 'Kyle', title: 'Send https://example.com/a/very/long/unbroken/link/that/never/ends/and/keeps/going/and/going/forever/and/ever/12345678901234567890', detail: 'Supercalifragilisticexpialidocious_Supercalifragilisticexpialidocious_Supercalifragilisticexpialidocious_end', job: '700 Alameda St Altadena California 91001 Very Long Job Name', source: 'Ask', status: 'open', created: now },
    { id: 'T2-bbbb', person: 'Sam', title: 'Order the rebar', detail: '', job: '700 Alameda St', source: 'Assigned by Kyle', status: 'open', created: now },
    { id: 'T3-cccc', person: 'Tony', title: 'Check the forms', detail: '', job: '', source: 'Assigned by Kyle', status: 'autodone', note: 'Sent back to Kyle: need the survey', created: now, updated: now },
    { id: 'T4-dddd', person: 'Mary', title: 'Pick tile', detail: '', job: '', source: 'Assigned by Kyle', status: 'done', by: 'Mary', created: now, updated: now }] },
  tony: { me: 'Tony', may: false, team: [], items: [{ id: 'T2-bbbb', person: 'Tony', title: 'Order the rebar', detail: '', job: '', source: 'Assigned by Kyle', status: 'open', created: now }, { id: 'T9-9999', person: 'Tony', title: 'Sweep the site', detail: '', job: '', source: 'Ask', status: 'open', created: now }] },
};
const run = async (who) => {
  const sc = scenarios[who], rec = { assign: [], ret: [], done: [], todoPost: [] };
  const browser = await chromium.launch({ args: ['--no-sandbox'], executablePath: process.env.CHROME_PATH || undefined });
  const ctx = await browser.newContext({ viewport: { width: 375, height: 800 } });
  await ctx.addInitScript(({ key }) => { try { localStorage.setItem('abf_k', key); localStorage.setItem('bf-ps', '0'); } catch (e) {} }, { key: KEY });
  const json = (route, o) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
  await ctx.route('**/*', async (route) => {
    const req = route.request(), u = new URL(req.url()); if (u.origin === base && u.pathname.endsWith('/phone-shell.json')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"enabled":false,"who":[]}' }); if (u.origin === base) return route.continue();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (u.hostname.endsWith('workers.dev') && u.pathname === '/api/dash/todo-team') return json(route, { ok: true, may_assign: sc.may, team: sc.team });
    if (u.hostname.endsWith('workers.dev') && u.pathname === '/api/dash/todo-assign') { const b = JSON.parse(req.postData() || '{}'); rec.assign.push(b); return json(route, { ok: true, assigned_to: b.assignee.split(' ')[0] }); }
    if (u.hostname.endsWith('workers.dev') && u.pathname === '/api/dash/todo-return') { rec.ret.push(JSON.parse(req.postData() || '{}')); return json(route, { ok: true, sent_back_to: 'Kyle' }); }
    if (u.hostname.endsWith('workers.dev') && u.pathname === '/api/dash/todo-done') { rec.done.push(JSON.parse(req.postData() || '{}')); return json(route, { ok: true }); }
    if (u.hostname === 'script.google.com') {
      if (req.method() === 'GET') { const a = u.searchParams.get('action'); return json(route, a === 'todos' ? { ok: true, me: sc.me, admin: false, team: sc.me === 'Kyle', items: sc.items } : a === 'reqstatus' ? { ok: true, s: {} } : { ok: true, name: sc.me }); }
      rec.todoPost.push(JSON.parse(req.postData() || '{}')); return json(route, { ok: true });
    }
    return json(route, { ok: false });
  });
  const page = await ctx.newPage(); const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) errors.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(`${base}/app.html?k=${KEY}#todo`, { waitUntil: 'load' });
  await page.waitForSelector('#todoList .item', { timeout: 8000 });
  await page.waitForTimeout(800);
  return { page, rec, errors, browser };
};
try {
  // ---- Kyle (owner)
  let { page, rec, errors, browser } = await run('kyle');
  const card = (t) => page.locator('#todoList .item', { hasText: t }).first();
  const more = async (c) => { const m = c.locator('.acts button.more'); if (await m.count() && (await m.getAttribute('aria-expanded')) !== 'true') { await m.click(); await page.waitForTimeout(250); } };
  await more(card('Grade the Alameda lot'));
  check(await card('Grade the Alameda lot').locator('.acts button', { hasText: /^Assign$/ }).count() === 1, 'owner sees Assign on an open to-do');
  check(await card('Order the rebar').count() === 1 && /Waiting on Sam/.test(await page.locator('#todoList').innerText()), 'Assigned out shows the open item as "Waiting on Sam"');
  const txt = await page.locator('#todoList').innerText();
  check(/Assigned out/i.test(txt) && /Sent back to Kyle: need the survey/.test(txt) && /Done by Mary/.test(txt), 'Assigned out shows sent back (with note) and done by Mary');
  check(await page.locator('#todoList .item', { hasText: 'Order the rebar' }).locator('.acts').count() === 0, 'an assigned-out row has no action buttons for the assigner');
  check(await card('Did the inspector call').locator('.acts button', { hasText: /^Assign$/ }).count() === 1, 'owner can assign a "did this get done?" item');
  check(await card('Pick the tile vendor').locator('.acts button', { hasText: /^Assign$/ }).count() === 1, 'owner can assign a decision item');
  await card('Grade the Alameda lot').locator('.acts button', { hasText: /^Assign$/ }).click();
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true });
  { const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, over: [...document.querySelectorAll('#todoList .item *')].filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).length, small: [...document.querySelectorAll('#todoList .acts button, #todoList .snz button')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 40).length }));
    check(m.sw <= m.cw && m.over === 0, 'phone 375px: no sideways scroll or overflow (' + m.sw + '/' + m.cw + ', ' + m.over + ' overflowing)'); check(m.small === 0, 'phone: every button at least 40px tall');
    const sx = await page.evaluate(() => { const e = document.getElementById('todo'); e.scrollLeft = 50; const r = { sw: e.scrollWidth, cw: e.clientWidth, moved: e.scrollLeft }; e.scrollLeft = 0; return r; });
    check(sx.sw <= sx.cw && sx.moved === 0, 'phone: the to-do list itself cannot move sideways, even with long links and words (' + sx.sw + '/' + sx.cw + ')'); }
  const names = await card('Grade the Alameda lot').locator('.snz button').allInnerTexts();
  check(names.join(',') === 'Mary,Sam,Tony', 'picker lists the team from the company settings: ' + names.join(','));
  await card('Grade the Alameda lot').locator('.snz button', { hasText: 'Sam' }).click(); await page.waitForTimeout(600);
  check(rec.assign.length === 1 && rec.assign[0].id === 'T1-aaaa' && rec.assign[0].assignee === 'Sam Swisher', 'tapping Sam sends one assign request with the full name');
  await page.evaluate(() => { window.__t = 1; });
  await card('Grade the Alameda lot').locator('.acts button', { hasText: /^Do it$/ }).click(); await page.waitForTimeout(500);
  const said = await page.locator('#what').inputValue().catch(() => ''); const msgs = await page.locator('#msgs').innerText().catch(() => '');
  check(/To-do id T1-aaaa/.test(said + msgs), 'Do it puts the to-do id in the Ask BF message');
  check(errors.length === 0, 'no console errors (owner): ' + errors.join(' | ')); await browser.close();
  // ---- Tony (field)
  ({ page, rec, errors, browser } = await run('tony'));
  const tc = (t) => page.locator('#todoList .item', { hasText: t }).first();
  check(await tc('Order the rebar').locator('.acts button', { hasText: /^Assign$/ }).count() === 0, 'field staff has no Assign button');
  check(/from Kyle/.test(await tc('Order the rebar').innerText()), 'assigned item is tagged "from Kyle"');
  await more(tc('Sweep the site'));
  check(await tc('Sweep the site').locator('.acts button', { hasText: /Send back/ }).count() === 0, 'a to-do that was not assigned has no Send back');
  await more(tc('Order the rebar'));
  await tc('Order the rebar').locator('.acts button', { hasText: /Send back/ }).click();
  { const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })); check(m.sw <= m.cw, 'phone 375px: send-back row fits (' + m.sw + '/' + m.cw + ')'); }
  await tc('Order the rebar').locator('input').fill('Need the survey first'); await tc('Order the rebar').locator('.snz button', { hasText: 'Send back' }).click(); await page.waitForTimeout(600);
  check(rec.ret.length === 1 && rec.ret[0].id === 'T2-bbbb' && rec.ret[0].note === 'Need the survey first', 'Send back posts the id and the note');
  await tc('Order the rebar').locator('.acts button', { hasText: /^Done$/ }).click(); await page.waitForTimeout(600);
  check(rec.done.length === 1 && rec.done[0].id === 'T2-bbbb', 'marking an assigned item done tells the assigner (one alert call)');
  check(errors.length === 0, 'no console errors (field): ' + errors.join(' | ')); await browser.close();
} catch (e) { fails.push('FAIL exception: ' + e.message); }
srv.close(); console.log(log.concat(fails).join('\n')); console.log(fails.length ? fails.length + ' FAILED' : 'all assign checks passed'); process.exit(fails.length ? 1 : 0);
