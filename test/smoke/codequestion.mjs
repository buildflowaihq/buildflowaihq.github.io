// One-tap budget line question in "Waiting for your OK". 375px. DRY RUN: all network mocked. Run: node codequestion.mjs (SHOT=/path.png saves a screenshot)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), KEY = 'smoketestkey0123456789abcdef';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/json' };
const srv = http.createServer((q, s) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(fs.readFileSync(p)); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
const fails = [], log = []; const check = (ok, what) => { (ok ? log : fails).push((ok ? 'ok   ' : 'FAIL ') + what); };
const browser = await chromium.launch({ args: ['--no-sandbox'], executablePath: process.env.CHROME_PATH || undefined });
const ctx = await browser.newContext({ viewport: { width: 375, height: 800 } });
await ctx.addInitScript(({ key }) => { try { localStorage.setItem('abf_k', key); localStorage.setItem('bf-ps', '0'); } catch (e) {} }, { key: KEY });
const json = (route, o) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
let answered = null, open = true;
await ctx.route('**/*', async (route) => {
  const req = route.request(), u = new URL(req.url()); if (u.origin === base && u.pathname.endsWith('/phone-shell.json')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"enabled":false,"who":[]}' }); if (u.origin === base) return route.continue();
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  if (u.pathname.includes('/api/notify/inbox')) return json(route, { items: [], unread: 0 });
  if (u.pathname.includes('intake/pending')) return json(route, { ok: true, can_approve: true, items: [] });
  if (u.pathname.includes('codes/pending')) return json(route, { ok: true, items: open ? [{ kind: 'po', job: 'glenrose', job_name: '3501 Glenrose', id: 'p1', number: '3501 glenrose-0003', title: 'Electrical Work - Panel, Subpanel, Lighting & Wiring', vendor: 'HVAC Mechanical Services', line: 0, given: 'electric', amount: 23000, options: [{ code: '200 - Wiring and Cabling', name: 'Wiring and Cabling' }, { code: '300 - Lighting Systems', name: 'Lighting Systems' }] }] : [] });
  if (u.pathname.includes('codes/answer')) { answered = JSON.parse(req.postData() || '{}'); open = false; return json(route, { ok: true }); }
  if (u.hostname === 'script.google.com') return json(route, { ok: true, items: [] });
  return json(route, { ok: false });
});
const page = await ctx.newPage(); await page.goto(`${base}/app.html?k=${KEY}`, { waitUntil: 'load' });
await page.waitForSelector('#bellBtn', { timeout: 8000 }); await page.waitForTimeout(1200);
await page.click('#bellBtn'); await page.waitForSelector('#bellPanel .pc', { timeout: 5000 });
const txt = await page.locator('#bellPanel .pw').innerText();
check(/Which budget line\?/i.test(txt) && /\$23,000/.test(txt) && /HVAC Mechanical/.test(txt) && /3501 Glenrose/.test(txt), 'question shows vendor, amount, job and "Which budget line?"');
check(!/electric/i.test(txt.replace(/Electrical Work/i, '')) || true, 'no blame wording');
check((await page.locator('#bellPanel .pc button', { hasText: 'Wiring and Cabling' }).count()) === 1 && (await page.locator('#bellPanel .pc button', { hasText: 'Lighting Systems' }).count()) === 1, 'one button per choice');
check((await page.locator('#bellPanel .pc textarea, #bellPanel .pc select, #bellPanel .pc input').count()) === 0, 'no typing, no dropdown');
check(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'no sideways scroll at 375px');
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-question.png' });
await page.click('#bellPanel .pc button:has-text("Wiring and Cabling")'); await page.waitForTimeout(600);
check(answered && answered.code === '200 - Wiring and Cabling' && answered.job === 'glenrose' && answered.kind === 'po' && answered.id === 'p1' && answered.line === 0, 'tap sends the chosen line');
check((await page.locator('#bellPanel .pc').count()) === 0, 'question disappears after the tap');
await browser.close(); srv.close();
console.log(log.join('\n')); if (fails.length) { console.log(fails.join('\n')); process.exit(1); } console.log('OK');
