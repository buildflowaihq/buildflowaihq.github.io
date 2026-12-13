// Push deep link test: ?todo=<id> opens the To-do tab at that item, ?bell=1 opens the alert list. DRY RUN: all network mocked.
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
const page = await ctx.newPage(); await page.goto(`${base}/app.html?k=${KEY}&todo=T3-cccc`, { waitUntil: 'load' });
await page.waitForSelector('#todoList .item[data-tid="T3-cccc"]', { timeout: 15000 }); await page.waitForTimeout(1500);
check(await page.evaluate(() => !document.getElementById('todo').hidden), 'a push link with ?todo= opens the To-do tab');
check(await page.evaluate(() => getComputedStyle(document.querySelector('#todoList [data-tid="T3-cccc"]')).outlineStyle !== 'none'), 'the exact to-do is highlighted');
const p2 = await ctx.newPage(); await p2.goto(`${base}/app.html?k=${KEY}&bell=1`, { waitUntil: 'load' });
await p2.waitForSelector('#bellPanel .pw, #bellPanel .bi', { timeout: 15000 }); check(true, '?bell=1 opens the alert list');
const p3 = await ctx.newPage(); await p3.goto(`${base}/app.html?k=${KEY}`, { waitUntil: 'load' }); await p3.waitForTimeout(1500);
await p3.evaluate(() => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { deeplink: './?todo=T3-cccc&k=x' } })));
await p3.waitForSelector('#todoList .item[data-tid="T3-cccc"]', { timeout: 15000 }); await p3.waitForTimeout(1500);
check(await p3.evaluate(() => getComputedStyle(document.querySelector('#todoList [data-tid="T3-cccc"]')).outlineStyle !== 'none'), 'a tap on a running app (message from the service worker) opens the exact to-do in place');
await browser.close(); srv.close();
console.log(log.join('\n')); if (fails.length) { console.log(fails.join('\n')); console.log('DEEPLINK TEST FAILED'); process.exit(1); } console.log('DEEPLINK TEST PASSED');
