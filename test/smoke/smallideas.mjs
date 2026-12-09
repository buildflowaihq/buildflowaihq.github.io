// Small ideas 12/9: Tasks rows open a task sheet, "Tasks" heading, Site notes title opens details + separate Mark done + Undo, Daily Log full record, Edit draft on the Ask BF email card. All network mocked, sample data only.
// Run: node test/smoke/smallideas.mjs (repo root; needs playwright + chromium). SHOT=/tmp/dir saves screenshots.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/json' };
const srv = http.createServer((q, s) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(fs.readFileSync(p)); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
const fails = [], log = []; const check = (ok, w) => (ok ? log : fails).push((ok ? 'ok   ' : 'FAIL ') + w);
const KEY = 'bf_smoketestkey0123456789abcdef', SHOT = process.env.SHOT || '';
const jobs = [{ id: 'sample-a', name: '100 Sample St', client: 'Sample Owner One', city: 'Town', color: '#8DB8F2', stage: 'Building', build: true, team: ['kyle'], addr: '100 Sample St, Town', zip: '90000', contacts: [['Client', 'Sample Owner One']] }];
const today = new Date().toISOString().slice(0, 10);
const dash = { jobs, me: { id: 'kyle', name: 'Kyle' }, today, people: { kyle: 'kyle@example.com' }, todos: [], activity: [], schedule: [], reminders: [], money: [], leads: [], wx: { time: [], code: [], hi: [], rain: [] },
  actions: [{ job: 'sample-a', text: 'Fix draft schedule start to the 14th', who: 'Kyle', due: 'up', when: 'Before the 14th' }, { job: 'sample-a', text: 'Review the build schedule and approve it', who: 'Kyle', due: 'up', when: 'Before the 14th' }],
  history: { 'sample-a': { logs: [{ date: '2026-12-07', title: 'Site photos', author: 'Kyle', visibility: 'Client, Internal', text: 'Note soils test for Monday (1 photo)', photos: [], source: 'Photo upload', link: '' }, { date: '2026-12-04', title: 'Site photos', author: 'Kyle', visibility: 'Internal', text: 'Power pole installed (1 photo)', photos: [], source: 'Photo upload', link: '' }],
    notes: { site: [{ id: 'n1', text: 'Confirm soils test Monday', detail: 'Call the lab first.', trade: '', audience: 'internal', date: '2026-12-07', done: false }, { id: 'n2', text: 'Order pad rebar', detail: '', trade: '', audience: 'internal', date: '2026-12-05', done: true, doneBy: 'Kyle', doneAt: '2026-12-06 09:00' }] } } } };
const mail = { to: 'owner@example.com', to_name: 'Sample Owner', subject: 'Door follow-up', body: 'Hi,\n\nFollowing up on the doors.\n\nThanks' };
const browser = await chromium.launch({ args: ['--no-sandbox'], ...(fs.existsSync('/usr/bin/google-chrome') && !process.env.PW_BUNDLED ? { executablePath: '/usr/bin/google-chrome' } : {}) });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 }, deviceScaleFactor: 1 });
await ctx.addInitScript(({ key, mail }) => { try { localStorage.setItem('abf_k', key); localStorage.setItem('bf-ps', '0'); localStorage.setItem('dk-layout', 'desktop'); localStorage.setItem('abf_chat_' + key.slice(0, 6), JSON.stringify([{ role: 'user', text: 'Draft the door follow-up email' }, { role: 'ai', text: 'Here is a draft.', mail }])); } catch (e) {} }, { key: KEY, mail });
const json = (route, o, status) => route.fulfill({ status: status || 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
const posts = [];
await ctx.route('**/*', async (route) => {
  const req = route.request(), u = new URL(req.url());
  if (u.origin === base) return route.continue();
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  if (u.hostname.endsWith('workers.dev')) {
    if (u.pathname === '/api/auth/me') return json(route, { ok: true, user: { name: 'Kyle', email: 'kyle@example.com', role: 'owner', login_role: 'owner' }, role: 'owner', login_role: 'owner', name: 'Kyle' });
    if (u.pathname === '/api/dash') return json(route, dash);
    if (u.pathname === '/api/dash/note') { posts.push(JSON.parse(req.postData() || '{}')); return json(route, { ok: true }); }
    return json(route, { ok: true });
  }
  if (u.hostname === 'script.google.com') return json(route, { ok: true, items: [], me: 'Kyle', admin: true });
  return json(route, { ok: false });
});
const page = await ctx.newPage(); const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(base + '/app.html'); await page.waitForTimeout(1500);
// 1. Edit draft on the email card (Ask BF chat is the first tab)
check(await page.locator('.mail .acts button', { hasText: 'Edit draft' }).count() === 1, 'email card has an Edit draft button next to Send and Copy');
if (SHOT) await page.locator('.mail').first().screenshot({ path: SHOT + '/edit-draft-1-card.png' });
await page.locator('.mail .acts button', { hasText: 'Edit draft' }).click();
check(await page.locator('.mail .mailedit input').count() === 1 && await page.locator('.mail .mailedit textarea').count() === 1, 'Edit draft shows subject and message boxes');
await page.locator('.mail .mailedit input').fill('Glenrose doors: quick follow-up'); await page.locator('.mail .mailedit textarea').fill('Hi,\n\nCould you confirm the door delivery date?\n\nThanks');
if (SHOT) await page.locator('.mail').first().screenshot({ path: SHOT + '/edit-draft-2-editing.png' });
await page.locator('.mail .mailedit button', { hasText: 'Review draft' }).click();
const href = decodeURIComponent(await page.locator('.mail .acts a.pri').getAttribute('href'));
check(/subject=Glenrose doors: quick follow-up/.test(href) && /confirm the door delivery date/.test(href), 'after Review draft, Send from my email carries the edited subject and body');
check((await page.locator('.mail .sub').innerText()).includes('quick follow-up'), 'the card shows the edited subject for a final review');
if (SHOT) await page.locator('.mail').first().screenshot({ path: SHOT + '/edit-draft-3-review.png' });
// 2. Dashboard
await page.evaluate(() => { window.__bfRole = 'owner'; });
await page.getByText(/^Dash(board)?$/).first().click({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(1500);
await page.evaluate(() => { const v = document.querySelector('[data-view="sample-a"]'); if (v) v.click(); }); await page.waitForTimeout(700);
check(await page.locator('section.card h2', { hasText: /^Tasks$/ }).count() >= 1 && await page.locator('section.card h2', { hasText: /^Actions$/ }).count() === 0, 'Summary heading says Tasks, not Actions');
if (SHOT) await page.screenshot({ path: SHOT + '/summary-tasks.png' });
await page.locator('[data-tab="up"]').first().click().catch(() => {}); await page.waitForTimeout(300);
check(await page.locator('li.dk-act').count() === 2, 'both upcoming task rows are tappable');
await page.locator('li.dk-act').first().click(); await page.waitForTimeout(400);
check(await page.locator('#dash-dlg .dk-task').count() === 1 && /fix draft schedule start/i.test(await page.locator("#dash-dlg").innerText()) && /Kyle/.test(await page.locator('#dash-dlg .dk-task').innerText()), 'tapping a task opens its sheet with job, assignee, due date and status');
if (SHOT) await page.screenshot({ path: SHOT + '/task-sheet.png' });
await page.locator('#dash-dlg [data-dlgx]').first().click(); await page.waitForTimeout(200);
// Site notes
const sn = page.locator('#dk-c-site').first();
check(await sn.count() === 1, 'site notes card is on the summary');
await sn.locator('.dk-snt').first().click(); await page.waitForTimeout(300);
check(await sn.locator('.dk-snd').count() === 1 && /Call the lab first/.test(await sn.innerText()), 'clicking a note title opens its details');
check(!posts.length, 'clicking the title did not mark the note done');
check(await sn.locator('.dk-sdn', { hasText: 'Mark done' }).count() === 1, 'a separate labeled Mark done button exists');
await sn.locator('.dk-sdn', { hasText: 'Mark done' }).click(); await page.waitForTimeout(300);
check(posts.length === 1 && posts[0].done === true, 'Mark done saves done');
check(await page.locator('#dash-toast .toast-undo').count() === 1, 'an Undo appears after marking done');
if (SHOT) await page.screenshot({ path: SHOT + '/site-notes-undo.png' });
await page.locator('#dash-toast .toast-undo').click(); await page.waitForTimeout(300);
check(posts.length === 2 && posts[1].done === false, 'Undo puts the note back as open');
check(await sn.locator('.dk-sdn', { hasText: 'Mark done' }).count() === 1, 'the note is open again after Undo');
await sn.locator('[data-sdone]').click().catch(() => {}); await page.waitForTimeout(300);
check(await sn.locator('.dk-sn.dn .dk-sdn', { hasText: 'Reopen' }).count() === 1, 'done notes are listed under Show done and can be reopened');
// Daily logs
await page.evaluate(() => { const v = document.querySelector('[data-pg="logs"]'); if (v) v.click(); }); await page.waitForTimeout(500);
check(await page.locator('.dk-lgd').count() === 2, 'each daily log row has Open full record');
await page.locator('.dk-lgd summary').first().click(); await page.waitForTimeout(200);
const lt = await page.locator('.dk-lgd').first().innerText();
check(/Who can see it/.test(lt) && /Client, Internal/.test(lt) && /Kyle/.test(lt) && /soils test/.test(lt) && /not linked/.test(lt), 'the open record shows date, author, visibility, source, the full note and the photo status: ' + lt.replace(/\n/g, ' | ').slice(0, 200));
if (SHOT) await page.screenshot({ path: SHOT + '/daily-log-open.png' });
check(errors.length === 0, 'no page errors ' + errors.join('|'));
console.log(log.join('\n')); if (fails.length) { console.log(fails.join('\n')); process.exitCode = 1; } else console.log('smallideas tests passed');
await browser.close(); srv.close();
