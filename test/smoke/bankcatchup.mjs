// Bank catch-up screen: drop a bank CSV in Ask -> one review list in gold -> Record. DRY RUN: all network mocked. 375px.
// Run: node bankcatchup.mjs   (needs playwright + chromium; CHROME_PATH optional)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import { kdbCfg } from './kdb-cfg.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), KEY = 'smoketestkey0123456789abcdef';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/json' };
const srv = http.createServer((q, s) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(fs.readFileSync(p)); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
const fails = [], log = []; const check = (ok, what) => { (ok ? log : fails).push((ok ? 'ok   ' : 'FAIL ') + what); };
const targets = [{ t: 'po:j1:p1', type: 'po', job: 'j1', job_name: 'Alameda', id: 'p1', number: 'Al-0004', vendor: 'Lopez Framing', title: 'Framing', remaining: 18000 }, { t: 'po:j1:p2', type: 'po', job: 'j1', job_name: 'Alameda', id: 'p2', number: 'Al-0005', vendor: 'Herrera Plumbing', title: 'Rough', remaining: 10000 }];
const rows = [
  { key: 'a'.repeat(24), date: '2026-12-01', amount: 12000, memo: 'CHECK 1042 LOPEZ FRAMING', method: 'Check', ref: '1042', raw: 'x', status: 'confident', pick: 'po:j1:p1', suggestions: [] },
  { key: 'b'.repeat(24), date: '2026-12-02', amount: 1900, memo: 'ZELLE TO HERRERA', method: 'Zelle', ref: '', raw: 'y', status: 'unclear', pick: null, suggestions: [{ t: 'po:j1:p2', note: 'Fits what is left' }], flags: [] },
  { key: 'c'.repeat(24), date: '2026-12-03', amount: 777.77, memo: 'UNKNOWN CO', method: 'ACH', ref: '', raw: 'z', status: 'nomatch', pick: null, suggestions: [], flags: [] },
  { key: 'd'.repeat(24), date: '2026-12-04', amount: 6400, memo: 'CHASE CREDIT CRD AUTOPAY', method: 'ACH', raw: 'w', status: 'payoff', note: 'Credit card payoff. Not matched.' },
  { key: 'f'.repeat(24), date: '2026-03-02', amount: 100, memo: 'Home Depot | Lumber', vendor: 'Home Depot', method: 'Card', raw: 'h1', status: 'expense', pick: 'x:j1', flags: [], suggestions: [] },
  { key: '1'.repeat(24), date: '2026-03-09', amount: 25.5, memo: 'Home Depot | Screws', vendor: 'Home Depot', method: 'Card', raw: 'h2', status: 'expense', pick: 'x:j1', flags: [], suggestions: [] },
  { key: 'e'.repeat(24), date: '2026-11-30', amount: 8000, memo: 'ZELLE ALL AMERICAN DEMOLITION', method: 'Zelle', raw: 'v', status: 'already', note: 'Already recorded on PO Al-0001 (Zelle) on 2026-11-30.' }];
const preview = { ok: true, source: 'csv', mode: 'bank', header: 'Date,Description,Amount', rows, targets, jobs: [{ id: 'j1', name: 'Alameda' }], warnings: [], summary: { payments: 7, expense: 2, expense_total: 125.5, confident: 1, unclear: 1, nomatch: 1, already: 1, payoff: 1, deposits_ignored: 0, from: '2026-11-30', to: '2026-12-04' } };
let applied = null, undone = null;
const browser = await chromium.launch({ args: ['--no-sandbox'], executablePath: process.env.CHROME_PATH || undefined });
const ctx = await kdbCfg(await browser.newContext({ viewport: { width: 375, height: 800 } }));
await ctx.addInitScript(({ key }) => { try { localStorage.setItem('abf_k', key); localStorage.setItem('bf-ps', '0'); } catch (e) {} }, { key: KEY });
const json = (route, o) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
await ctx.route('**/*', async (route) => {
  const req = route.request(), u = new URL(req.url()); if (u.origin === base && u.pathname.endsWith('/phone-shell.json')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"enabled":false,"who":[]}' }); if (u.origin === base) return route.continue();
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  if (u.pathname.endsWith('/api/bank/preview')) return json(route, preview);
  if (u.pathname.endsWith('/api/bank/undo')) { undone = JSON.parse(req.postData()); return json(route, { ok: true, undone: 4, summary: 'Undid 4 of 4 records.', results: [{ ok: true, msg: 'Took $12,000 off PO Al-0004.' }] }); }
  if (u.pathname.endsWith('/api/bank/apply')) { applied = JSON.parse(req.postData()); return json(route, { ok: true, batch: 'bkabc', recorded: applied.items.length, summary: `Recorded ${applied.items.length} of ${applied.items.length}. No money moved from here.`, results: applied.items.map((i) => ({ key: i.key, ok: true, msg: 'Recorded.' })) }); }
  if (u.hostname === 'script.google.com') { if (req.method() === 'GET') { const a = u.searchParams.get('action'); return json(route, a === 'todos' ? { ok: true, me: 'Kyle', items: [] } : { ok: true, name: 'Kyle' }); } return json(route, { ok: true }); }
  return json(route, { ok: false });
});
const page = await ctx.newPage(); await page.goto(`${base}/app.html?k=${KEY}#ask`, { waitUntil: 'load' }); await page.waitForTimeout(1200);
await page.setInputFiles('#files', { name: 'chase.csv', mimeType: 'text/csv', buffer: Buffer.from('Date,Description,Amount\n12/01/2026,CHECK 1042 LOPEZ FRAMING,-12000\n') });
await page.fill('#box, textarea', 'catch up on the bank').catch(() => {});
await page.evaluate(() => document.getElementById('f').requestSubmit());
await page.waitForSelector('.bankc', { timeout: 8000 });
check(await page.locator('.bankc .br input[type=checkbox]:checked').count() === 4, 'the confident row, the vendor block and its two expenses are pre-checked');
check((await page.locator('.bankc').innerText()).includes('Home Depot \u00b7 2 charges'), 'no-PO expenses are grouped by vendor');
check(await page.locator('.bankc .go').innerText().then((t) => /Record 3 payments \(\$12,125.5\)/.test(t)), 'button says what it will record');
check((await page.locator('.bankc').innerText()).includes('Credit card payoffs') && (await page.locator('.bankc').innerText()).includes('Already recorded'), 'payoff and already-recorded rows are shown, not selectable');
check(await page.evaluate(() => getComputedStyle(document.querySelector('.bankc')).borderTopColor) === 'rgb(255, 194, 26)', 'gold money border');
check(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'no sideways scroll at 375px');
// pick a suggestion for the unclear row, then record
await page.locator('.bankc .br').nth(1).locator('select').selectOption('po:j1:p2');
check(await page.locator('.bankc .go').innerText().then((t) => /Record 4 payments/.test(t)), 'picking a PO checks the row');
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-bank.png', fullPage: true });
await page.locator('.bankc .go').click(); await page.waitForFunction(() => /Recorded 4 of 4/.test(document.querySelector('.bankc')?.innerText || ''), null, { timeout: 5000 });
check(applied && applied.items.length === 4 && applied.items[0].target.id === 'p1' && applied.items[1].target.id === 'p2' && applied.items.some((i) => i.target.type === 'expense' && i.target.job === 'j1' && i.target.vendor === 'Home Depot') && applied.items[0].method === 'Check', 'two items sent with the right POs');
await page.locator('.bankc .lnk', { hasText: 'Undo this whole catch-up' }).click(); await page.locator('.bankc .lnk', { hasText: 'Tap again' }).click();
await page.waitForFunction(() => /Undone/.test(document.querySelector('.bankc')?.innerText || ''), null, { timeout: 5000 });
check(undone && undone.batch === 'bkabc', 'undo sends the batch and the screen says Undone');
await browser.close(); srv.close();
console.log(log.concat(fails).join('\n')); process.exit(fails.length ? 1 : 0);
