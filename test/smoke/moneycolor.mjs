// Money color test: bills, change orders and invoices are gold with a $ icon (alerts, Waiting-for-your-OK, bell, to-dos), nothing else is. 375px. DRY RUN: all network mocked.
// Run: node moneycolor.mjs   (needs playwright + chromium; CHROME_PATH optional; SHOT=/path.png saves screenshots)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import { kdbCfg } from './kdb-cfg.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), KEY = 'smoketestkey0123456789abcdef';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/json', '.m4a': 'audio/mp4' };
const srv = http.createServer((q, s) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(fs.readFileSync(p)); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
const fails = [], log = []; const check = (ok, what) => { (ok ? log : fails).push((ok ? 'ok   ' : 'FAIL ') + what); };
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
check(ratio('#FFC21A', '#16181B') >= 7, 'gold on the dark app background has contrast >= 7:1 (' + ratio('#FFC21A', '#16181B').toFixed(1) + ')');
check(ratio('#1A1300', '#FFC21A') >= 7, 'dark text on a gold fill has contrast >= 7:1 (' + ratio('#1A1300', '#FFC21A').toFixed(1) + ')');
check(ratio('#FFC21A', '#FFFFFF') < 3 && ratio('#1A1300', '#FFC21A') >= 4.5, 'on a light page the gold is only ever a fill behind dark text');
const now = new Date().toISOString();
const items = [{ id: 'T1-aaaa', person: 'Kyle', title: 'Pay the Herrera bill $1,900', detail: '', job: '3501 Glenrose', source: 'Ask', status: 'open', created: now },
  { id: 'T2-bbbb', person: 'Kyle', title: 'Approve change order Glen-0007', detail: '', job: '', source: 'Ask', status: 'open', created: now },
  { id: 'T4-dddd', person: 'Kyle', title: "Approve Herrera's Plumbing $2,700.00 bill, 320 W Loma Alta", detail: 'Drafted from an email from f.herrerasplumbing@gmail.com. Open the bell, then Approve, Edit or Not ours. Nothing is paid or sent.', job: '320 W Loma Alta', source: 'Schedule', status: 'open', created: now },
  { id: 'T3-cccc', person: 'Kyle', title: 'Grade the Alameda lot', detail: 'Before the pour.', job: '700 Alameda St', source: 'Ask', status: 'open', created: now }];
const browser = await chromium.launch({ args: ['--no-sandbox'], executablePath: process.env.CHROME_PATH || undefined });
const ctx = await kdbCfg(await browser.newContext({ viewport: { width: 375, height: Number(process.env.VH) || 800 } }));
await ctx.addInitScript(({ key }) => { try { localStorage.setItem('abf_k', key); localStorage.setItem('bf-ps', '0'); } catch (e) {} }, { key: KEY });
const json = (route, o) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
await ctx.route('**/*', async (route) => {
  const req = route.request(), u = new URL(req.url()); if (u.origin === base && u.pathname.endsWith('/phone-shell.json')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"enabled":false,"who":[]}' }); if (u.origin === base) return route.continue();
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  if (u.pathname.includes('/api/notify/inbox')) return json(route, { items: [{ id: 'n1', ts: Date.now(), type: 'invoice.paid', cat: 'invoice', title: 'Payment recorded on invoice Glen-1058', job_name: 'Glenrose', read: false }, { id: 'n2', ts: Date.now() - 5, type: 'schedule.moved', cat: 'schedule', title: 'Framing moved', read: false }], unread: 2 });
  if (u.pathname.includes('intake/pending')) return json(route, { ok: true, can_approve: true, items: [{ kind: 'bill', job: 'glen', job_name: 'Glenrose', id: 'b1', number: 'BILL-0009', vendor: "Herrera's Plumbing", amount: 1900, flags: ['unknown_sender'], has_pdf: true }] });
  if (u.hostname === 'script.google.com') { if (req.method() === 'GET') { const a = u.searchParams.get('action'); return json(route, a === 'todos' ? { ok: true, me: 'Kyle', admin: false, team: true, items } : a === 'reqstatus' ? { ok: true, s: {} } : { ok: true, name: 'Kyle' }); } return json(route, { ok: true }); }
  return json(route, { ok: false });
});
const page = await ctx.newPage(); await page.goto(`${base}/app.html?k=${KEY}#todo`, { waitUntil: 'load' });
await page.waitForSelector('#todoList .item', { timeout: 8000 }); await page.waitForTimeout(800);
check((await page.locator('#todoList .item.money').count()) === 3, 'the three money to-dos are gold');
check((await page.locator('#todoList .item.money .mi').count()) === 3 && (await page.locator('#todoList .item:not(.money) .mi').count()) === 0, 'only money to-dos carry the $ icon');
check(await page.evaluate(() => getComputedStyle(document.querySelector('#todoList .item.money')).borderLeftColor) === 'rgb(255, 194, 26)', 'money to-do bar is gold');
check(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'no sideways scroll at 375px (to-do)');
check((await page.locator('#todoList .item', { hasText: 'Approve Herrera' }).locator('button', { hasText: 'Review and approve' }).count()) === 1 && (await page.locator('#todoList button', { hasText: 'Review and approve' }).count()) === 1, 'only the emailed-draft to-do has Review and approve');
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-todo.png' });
await page.locator('#todoList button', { hasText: 'Review and approve' }).click(); await page.waitForSelector('#bellPanel .pw', { timeout: 5000 }); check(true, 'Review and approve opens the approve card'); await page.evaluate(() => window.__bfBell && document.querySelector('#bellPanel') && document.querySelector('#bellPanel [data-x=close]').click());
await page.waitForSelector('#bellBtn', { timeout: 8000 }); await page.waitForTimeout(1500);
check(await page.evaluate(() => document.getElementById('bellBtn').classList.contains('money')), 'bell is highlighted when money is waiting');
check(await page.evaluate(() => getComputedStyle(document.getElementById('bellBtn')).borderColor) === 'rgb(255, 194, 26)', 'bell highlight is gold');
await page.click('#bellBtn'); await page.waitForSelector('.pw');
check((await page.locator('#bellPanel .bi.money').count()) === 1 && (await page.locator('#bellPanel .bi:not(.money)').count()) === 1, 'money alert is gold, schedule alert is not');
check(await page.evaluate(() => getComputedStyle(document.querySelector('#bellPanel .pw')).borderTopColor) === 'rgb(255, 194, 26)', 'Waiting for your OK box is gold');
check(await page.evaluate(() => getComputedStyle(document.querySelector('#bellPanel .gn')).color) === 'rgb(26, 19, 0)', 'Approve button text is dark on gold');
check(!(await page.evaluate(() => { const c = document.querySelector('#bellPanel .bc'); return c.scrollWidth > c.clientWidth + 1; })), 'no sideways scroll at 375px (panel)');
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-bell.png' });
await browser.close(); srv.close();
console.log(log.join('\n')); if (fails.length) { console.log(fails.join('\n')); console.log('MONEY COLOR TEST FAILED'); process.exit(1); } console.log('MONEY COLOR TEST PASSED');
