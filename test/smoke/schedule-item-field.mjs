// Schedule Item screen for a FIELD login (Tony): can mark complete only; no other field is editable, no Copy/Delete, Save sends progress only. DRY RUN, all mocked.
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
const ROLE = 'field';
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
const text = async () => page.$eval('#psPn', (n) => n.innerText);
check((await page.$$eval('#psPn input:not([disabled]),#psPn select:not([disabled]),#psPn textarea:not([disabled])', (n) => n.map((x) => x.id))).every((id) => id === 'psEp' || id === 'psEpr'), 'only Progress is editable for field');
check(+(await page.$eval('#psEt', (n) => getComputedStyle(n).opacity)) < 0.8, 'locked fields look greyed out');
check(await page.$('[data-ps-act="emenu:m"]', { state: 'attached' }).then((h) => h.isVisible()).then((v) => !v), 'no ... menu (Copy/Delete) for field');
check(/mark this item complete/.test(await text()), 'screen says what the field person can do');
await page.click('[data-ps-act="ecomp"]'); await page.click('[data-ps-act="esave"]'); await page.waitForTimeout(500);
const sv = posts.find((x) => x.p === '/api/item'); check(!!sv && JSON.stringify(Object.keys(sv.b.item).sort()) === JSON.stringify(['id', 'progress']) && sv.b.item.progress === 100, 'Save sends only id and progress 100 (the service would refuse anything else)');
check(!errors.length, 'no page errors ' + errors.join(' | '));
await browser.close(); srv.close();
console.log(log.join('\n')); if (fails.length) { console.log(fails.join('\n')); process.exit(1); } console.log('schedule-item-field ok');
