// Phone Schedule Item screen = copy of Buildertrend's (Michael 12/19). DRY RUN: every network call mocked.
// Checks: BT sections in BT order; Complete is local until Save; Hourly shows times; work-day stepper moves the end date; Save posts every field;
// Delete is only behind "..." and asks first (never a bare Remove next to Save); Save menu has Save and close / Save and new; Save stays reachable.
// Run: node schedule-item-bt.mjs   (needs playwright + chromium; CHROME_PATH optional)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const KEY = 'smoketestkey0123456789abcdef';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/json' };
const srv = http.createServer((q, s) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(fs.readFileSync(p)); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
const fails = [], log = []; const check = (ok, what) => { (ok ? log : fails).push((ok ? 'ok   ' : 'FAIL ') + what); };
const ROLE = process.env.ROLE || '';
const items = [
  { id: 'zz-s:1', job: 'zz-s', title: 'Pour footings', start: '2026-08-18', end: '2026-08-19', workDays: 2, progress: 0, links: [], color: '#7a4a24', assignees: [], vendors: ['Paragon Spray Foam'], tags: ['Inspection'], showOnGantt: true, clientVisible: true, notes: 'Bring rebar', subNotes: '', reminder: '1 Day Before', completed: null },
  { id: 'zz-s:2', job: 'zz-s', title: 'Waterproof inspection', start: '2026-08-20', end: '2026-08-20', workDays: 1, progress: 0, links: [{ from: 'zz-s:1', lag: 0 }], color: '#7a4a24', assignees: [], time: '09:00', endTime: '10:00' },
];
const posts = [];
const browser = await chromium.launch({ args: ['--no-sandbox'], executablePath: process.env.CHROME_PATH || undefined });
const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true });
await ctx.addInitScript(({ key }) => { try { localStorage.setItem('abf_k', key); } catch (e) {} }, { key: KEY });
const json = (route, o) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
await ctx.route('**/*', async (route) => {
  const req = route.request(), u = new URL(req.url()); if (u.origin === base) return route.fallback();
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  if (u.hostname.endsWith('workers.dev') && u.pathname === '/api/items') return json(route, { items, baseline: { at: '2026-06-23T00:00:00Z', items: { 'zz-s:1': { start: '2026-08-17', end: '2026-08-18' } } }, log: [] });
  if (u.hostname.endsWith('workers.dev') && u.pathname === '/api/people') return json(route, { assignees: ['Kyle', 'Sam'], vendors: ['Paragon Spray Foam', 'Quidera Framing'] });
  if (u.hostname.endsWith('workers.dev') && u.pathname === '/api/item-history') return json(route, { history: [{ at: '2026-08-01T00:00:00Z', by: 'Kyle', kind: 'direct', from: '2026-08-17', to: '2026-08-18' }] });
  if (u.hostname.endsWith('workers.dev') && ['/api/item', '/api/delete', '/api/move'].includes(u.pathname)) { posts.push({ p: u.pathname, b: JSON.parse(req.postData() || '{}') }); return json(route, { ok: true, proposal: { changes: [] } }); }
  return json(route, { ok: false });
});
const page = await ctx.newPage(); const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(`${base}/app.html?k=${KEY}`, { waitUntil: 'load' }); await page.waitForTimeout(1500);
await page.evaluate(() => {
  const sched = [{ date: '2026-08-18', end: '2026-08-19', job: 'zz-s', jobName: 'ZZ Schedule Job', title: 'Pour footings', item: 'zz-s:1', who: '' }, { date: '2026-08-20', end: '2026-08-20', job: 'zz-s', jobName: 'ZZ Schedule Job', title: 'Waterproof inspection', item: 'zz-s:2', who: '' }];
  window.dashPhoneData = () => ({ sched, logs: [], todos: [], jobs: [], today: '2026-08-18' }); window.dashJobs = () => [{ id: 'zz-s', name: 'ZZ Schedule Job' }]; window.dashJob = () => 'zz-s';
});
await page.evaluate((r) => { window.__bfRole = r; }, ROLE);
await page.evaluate(() => window.bfPhoneShell && window.bfPhoneShell.apply && window.bfPhoneShell.apply());
await page.evaluate(() => window.bfPhoneShell.see('zz-s', 'sched', 'zz-s:1')); await page.waitForSelector('#psPn #psEt', { timeout: 10000 });
const SH = process.env.SHOTS; const shot = async (n) => { if (SH) { fs.mkdirSync(SH, { recursive: true }); await page.screenshot({ path: path.join(SH, n + '.png') }); } };
const text = async () => page.$eval('#psPn', (n) => n.innerText);
await shot('1-top'); if (SH) { for (let k = 1; k <= 20; k++) { const more = await page.evaluate(() => { const p = document.getElementById('psPn'); const before = p.scrollTop; p.scrollTop = before + 480; return p.scrollTop > before; }); if (!more) break; await page.waitForTimeout(150); await shot('1-scroll' + String(k).padStart(2, '0')); } await page.evaluate(() => { document.getElementById('psPn').scrollTop = 0; }); }
let t = await text(); const order = ['Schedule Item Details', 'Complete', 'Title', 'Display Color', 'Assignees', 'Start Date', 'Work Days', 'End Date', 'Hourly', 'Progress', 'Reminder', 'Predecessors', 'Schedule Item Phase', 'Schedule Item Tags', 'Schedule Viewing', 'Show on Gantt', 'Show Client (1 month ahead)', 'Subs/Vendors', 'All Notes', 'Baseline', 'Shift History'];
let last = -1, inOrder = true; for (const k of order) { const i = t.toLowerCase().indexOf(k.toLowerCase(), last + 1); if (i < 0) { inOrder = false; check(false, 'section present: ' + k); } else last = i; }
check(inOrder, 'every BT field and section is there in BT order');
check(!/\bRemove\b/.test(t) && !/Preview move to start date/.test(t), 'no bare Remove / Preview button on the screen');
check(/Paragon Spray Foam/.test(await text()) && (await page.$eval('#psEtg', (n) => n.value)) === 'Inspection', 'vendors (chips) and tags show');
check(!/Browse Buildertrend|Create RFI|Attachments/.test(await text()), 'no dead Attachments / RFI buttons');
check(await page.$eval('#psEh', (n) => getComputedStyle(n).appearance === 'none'), 'Hourly uses our checkbox style, not the plain browser box');
check(await page.$$eval('#psErm option', (o) => o.map((x) => x.textContent).join('|')) === 'None|1 Hour Before|2 Hours Before|4 Hours Before|8 Hours Before|12 Hours Before|1 Day Before|2 Days Before|3 Days Before|7 Days Before|14 Days Before|21 Days Before|30 Days Before', 'Reminder list is exactly BT\'s');
await page.selectOption('[data-pick=as]', 'Kyle'); check(/Kyle/.test(await page.$eval('#psPn .bt-chips', (n) => n.innerText)), 'Assignee picked from the people list becomes a chip');
const bar = await page.$('.bt-bar'); const box = bar && await bar.boundingBox(); check(!!box && box.y + box.height <= 780 + 1 && box.y > 400, 'bottom bar (info, ..., Save) is on screen without scrolling');
await page.click('[data-ps-act="ecomp"]'); check(posts.length === 0, 'Complete circle only changes the form until Save');
await page.click('[data-ps-act="ewd:1"]'); check((await page.$eval('#psEw', (n) => n.value)) === '3', 'work-day plus makes it 3');
check((await page.$eval('#psEe', (n) => n.value)) === '2026-08-20' && (await page.$eval('#psEe', (n) => n.type)) === 'date', 'End date is a date field and follows work days');
await page.fill('#psEe', '2026-08-24'); await page.waitForTimeout(100);
check((await page.$eval('#psEw', (n) => n.value)) === '5', 'Editing End date sets work days (Aug 18 to Aug 24 = 5)');
await page.click('#psEh'); await page.waitForSelector('#psEt1'); check(true, 'Hourly shows start and end time');
await page.fill('#psEt', 'Pour footings v2'); await page.waitForTimeout(100);
await page.click('[data-ps-act="esave"]'); await page.waitForTimeout(600);
const sv = posts.find((x) => x.p === '/api/item'); check(!!sv && sv.b.item.title === 'Pour footings v2' && sv.b.item.workDays === 5 && sv.b.item.progress === 100 && sv.b.item.time === '09:00' && sv.b.item.showOnGantt === true && sv.b.item.tags[0] === 'Inspection' && sv.b.item.vendors[0] === 'Paragon Spray Foam' && sv.b.item.notes === 'Bring rebar', 'Save posts every field');
check(/Saved/.test(await text()), 'Save keeps the screen open and says Saved');
await page.click('[data-ps-act="emenu:s"]'); await shot('3-save-menu'); t = await text(); check(/Save and close/.test(t) && /Save and new/.test(t), 'Save menu: Save and close / Save and new');
await page.click('[data-ps-act="emenu:s"]');
await page.click('[data-ps-act="emenu:m"]'); await shot('2-dots-menu'); t = await text(); check(/Copy/.test(t) && /Delete/.test(t), '... menu has Copy and Delete');
await page.click('[data-ps-act="edelask"]'); await shot('4-delete-ask'); check(!posts.some((x) => x.p === '/api/delete'), 'Delete asks first, nothing deleted yet');
await page.click('[data-ps-act="edelno"]'); check(!posts.some((x) => x.p === '/api/delete'), 'Cancel keeps the item');
await page.click('[data-ps-act="emenu:m"]'); await page.click('[data-ps-act="edelask"]'); await page.click('.bt-card [data-ps-act="edel"]'); await page.waitForTimeout(300);
check(posts.some((x) => x.p === '/api/delete' && x.b.id === 'zz-s:1'), 'Delete happens only after the question is answered Delete');
check(!errors.length, 'no page errors ' + errors.join(' | '));
await browser.close(); srv.close();
console.log(log.join('\n')); if (fails.length) { console.log(fails.join('\n')); process.exit(1); } console.log('schedule-item-bt ok');
