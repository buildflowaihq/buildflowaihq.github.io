// Budget health + subs card on a job's Dash home. DRY RUN: all network mocked, zz data only. 375px phone.
// Run: MOCK=/tmp/mock SHOTS=/tmp/shots NODE_PATH=... node budgetcard.mjs   (MOCK holds zz-dup.json, zz-health.json, unit-gate-kyle.json made by engine test/health.mjs with DUMP=)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import { kdbCfg } from './kdb-cfg.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), KEY = 'smoketestkey0123456789abcdef', MOCK = process.env.MOCK || '/tmp/mock', SHOTS = process.env.SHOTS || '';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/json' };
const srv = http.createServer((q, s) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(fs.readFileSync(p)); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
const fails = [], log = []; const check = (ok, what) => (ok ? log : fails).push((ok ? 'ok   ' : 'FAIL ') + what);
const rd = (f) => JSON.parse(fs.readFileSync(path.join(MOCK, f), 'utf8'));
const browser = await chromium.launch({ args: ['--no-sandbox'], executablePath: process.env.CHROME_PATH || undefined });
async function open(jobId, mockFile, shot) {
  const ctx = await kdbCfg(await browser.newContext({ viewport: { width: 375, height: 2600 }, hasTouch: true, isMobile: true }));
  await ctx.addInitScript(({ key }) => { try { localStorage.setItem('abf_k', key); localStorage.setItem('bf-ps', '0'); } catch (e) {} }, { key: KEY });
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const DASH = { jobs: [{ id: jobId, name: 'ZZ test job (not real)', client: 'Test', stage: 'Building', build: true }] }; const saved = [];
  await ctx.route('**/*', async (route) => {
    const req = route.request(), u = new URL(req.url()); if (u.origin === base && u.pathname.endsWith('/phone-shell.json')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"enabled":false,"who":[]}' }); if (u.origin === base) return route.continue();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const j = (o) => route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(o) });
    if (u.pathname === '/api/dash') return j(DASH);
    if (u.hostname.startsWith('kdb-finance') && u.pathname === '/api/job') return j(rd(mockFile));
    if (u.hostname.startsWith('kdb-finance') && u.pathname === '/api/vendors') return j({ ok: true, vendors: [] });
    if (u.hostname.startsWith('kdb-finance') && u.pathname === '/api/vendor/save') { saved.push(JSON.parse(req.postData())); return j({ ok: true }); }
    return j({ ok: false });
  });
  const page = await ctx.newPage(); await page.goto(`${base}/app.html?k=${KEY}&go=dash&job=${jobId}`, { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  for (let i = 0; i < 3; i++) { try { await page.evaluate(() => { const b = document.getElementById('tabDash'); if (b) b.click(); }); break; } catch (e) { await page.waitForTimeout(1000); } }
  await page.waitForSelector('#dash-budget .bbbtn', { timeout: 15000 }).catch(() => {}); if (!(await page.$('#dash-budget [data-bbc-soon]'))) { await page.click('#dash-budget .bbbtn').catch(() => {}); await page.waitForSelector('#bbc-modal .bbc', { timeout: 5000 }).catch(() => {}); }
  return { page, ctx, saved };
}
async function shot(page, name) { await page.addStyleTag({ content: '.dash-top,.dk-top,nav,header,.fab,#dk-fab{position:static!important}' }).catch(() => {}); await (await page.$('#bbc-modal .bbm')).screenshot({ path: path.join(SHOTS, name) }); }
// A: admin preview, job over budget
let r = await open('zz-health', 'zz-health.json');
let txt = await r.page.evaluate(() => (document.querySelector('#bbc-modal') || {}).innerText || '');
check(/Over budget/.test(txt) && /Why/.test(txt) && /200 - Framing/.test(txt), 'over-budget pill, Why list and the framing code show');
check(/Subs: paid vs owed/.test(txt) && /Lopez Framing/.test(txt) && /Owed/.test(txt), 'subs paid vs owed with Lopez Framing owed');
check(/Preview for you only/.test(txt), 'admin preview note shown');
const ov = await r.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); check(ov <= 1, 'no sideways scroll at 375px (' + ov + 'px over)');
await r.page.click('#bbc-modal [data-bbc-t]'); const open1 = await r.page.evaluate(() => !!document.querySelector('#bbc-modal li.open')); check(open1, 'tapping a row opens its details');
if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await shot(r.page, 'over-budget-phone.png'); }
await r.ctx.close();
// B: the double-count shape, sub / supplier split and the flip button
r = await open('zz-dup', 'zz-dup.json');
txt = await r.page.evaluate(() => (document.querySelector('#bbc-modal') || {}).innerText || '');
check(/All American Demolition/.test(txt) && /counted once/.test(txt === '' ? '' : (await r.page.evaluate(() => document.querySelector('#bbc-modal').innerHTML.replace(/<[^>]+>/g, ' ')))), 'Alameda shape: $8,000 counted once note');
check(/Suppliers and receipts/.test(txt), 'suppliers are kept apart from subs');
await r.page.evaluate(() => { const b = document.querySelector('[data-bbc-flip]'); b.parentNode.parentNode.classList.add('open'); });
await r.page.click('[data-bbc-flip]').catch(() => {}); await r.page.waitForTimeout(600);
check(r.saved.length === 1 && (r.saved[0].kind === 'sub' || r.saved[0].kind === 'supplier'), 'Move to Suppliers/Subs saves the vendor kind');
if (SHOTS) { await r.page.evaluate(() => { document.querySelectorAll('#bbc-modal li.r').forEach((l, i) => i < 3 && l.classList.add('open')); }); await shot(r.page, 'subs-phone.png'); }
await r.ctx.close();
// C: Kyle (not admin): a button that only says Coming soon (tooltip + tap bubble), no pop-up, no numbers
r = await open('unit-gate', 'unit-gate-kyle.json');
check((await r.page.locator('#dash-budget [data-bbc-soon]').count()) === 1 && (await r.page.locator('#dash-budget [data-bbc-soon]').getAttribute('title')) === 'Coming soon', 'Kyle sees the Job Health button with a Coming soon tooltip');
await r.page.click('#dash-budget [data-bbc-soon]'); await r.page.waitForTimeout(300);
check((await r.page.locator('#bbc-soon').innerText()) === 'Coming soon' && (await r.page.locator('#bbc-modal').count()) === 0, 'tap shows a small Coming soon bubble and no pop-up');
check(!/\$\d/.test(await r.page.evaluate(() => document.querySelector('#dash-budget').innerText + (document.getElementById('bbc-soon') || {}).innerText)), 'no dollar amounts for Kyle');
if (SHOTS) await r.page.screenshot({ path: path.join(SHOTS, 'kyle-coming-soon.png'), clip: { x: 0, y: 0, width: 375, height: 700 } }).catch(() => {});
await r.ctx.close();
await browser.close(); srv.close();
console.log(log.concat(fails).join('\n')); if (fails.length) { console.log('BUDGET CARD TEST FAILED'); process.exit(1); } console.log('BUDGET CARD TEST PASSED');
