// Financial reports page (company Financial).  DRY RUN: all network mocked, zz data only. 375px phone.
// Run: MOCK=/tmp/mock SHOTS=/tmp/shots NODE_PATH=... node budgetcard.mjs   (MOCK holds company-admin.json, company-kyle.json made by engine test/health.mjs with DUMP=)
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
async function open(file, shot) {
  const ctx = await kdbCfg(await browser.newContext({ viewport: { width: 375, height: 2600 }, hasTouch: true, isMobile: true, acceptDownloads: true }));
  await ctx.addInitScript(({ key }) => { try { localStorage.setItem('abf_k', key); localStorage.setItem('bf-ps', '0'); window.BFReportsTest = true; } catch (e) {} }, { key: KEY });
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const DASH = { jobs: [{ id: 'zz-health', name: 'ZZ health test', client: 'Test', stage: 'Building', build: true }] };
  await ctx.route('**/*', async (route) => {
    const req = route.request(), u = new URL(req.url()); if (u.origin === base && u.pathname.endsWith('/phone-shell.json')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"enabled":false,"who":[]}' }); if (u.origin === base) return route.continue();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const j = (o) => route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(o) });
    if (u.pathname === '/api/dash') return j(DASH);
    if (u.hostname.startsWith('kdb-finance') && u.pathname === '/api/company') return j(rd(file));
    return j({ ok: false });
  });
  const page = await ctx.newPage(); await page.goto(`${base}/app.html?k=${KEY}&go=dash&job=all&dc=money`, { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  for (let i = 0; i < 3; i++) { try { await page.evaluate(() => { const b = document.getElementById('tabDash'); if (b) b.click(); }); break; } catch (e) { await page.waitForTimeout(1000); } }
  await page.waitForSelector('#dash-reports .brp', { timeout: 15000 }).catch(() => {});
  return { page, ctx };
}
let r = await open('company-admin.json');
let txt = await r.page.evaluate(() => (document.querySelector('#dash-reports') || {}).innerText || '');
check(/Budgeted vs\. projected/i.test(txt) && /Profitability/i.test(txt) && /Work in progress/i.test(txt) && /Change order profit/i.test(txt) && /Invoicing/i.test(txt), 'five report tabs show');
check(/ZZ health test/.test(txt) && /Totals/.test(txt) && /Revised budget/.test(txt), 'Budgeted vs projected lists the job rows, totals and columns');
const ov = await r.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); check(ov <= 1, 'no sideways scroll at 375px (' + ov + 'px over)');
if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await (await r.page.$('#dash-reports')).screenshot({ path: path.join(SHOTS, 'reports-bvp-phone.png') }); }
await r.page.click('[data-brp-tab="wip"]'); txt = await r.page.evaluate(() => document.querySelector('#dash-reports').innerText);
check(/over \(\+\) \/ under/i.test(txt) && /% billed/i.test(txt), 'Work in progress tab shows over/under billed');
await r.page.click('[data-brp-tab="prof"]'); txt = await r.page.evaluate(() => document.querySelector('#dash-reports').innerText); check(/Projected profit/i.test(txt) && /Plan margin/i.test(txt), 'Profitability tab');
if (SHOTS) await (await r.page.$('#dash-reports')).screenshot({ path: path.join(SHOTS, 'reports-profit-phone.png') });
const [dl] = await Promise.all([r.page.waitForEvent('download', { timeout: 8000 }).catch(() => null), r.page.click('[data-brp-exp]')]);
const csv = dl ? fs.readFileSync(await dl.path(), 'utf8') : ''; check(/^"Job","Revised price"/.test(csv) && /Totals/.test(csv), 'Export CSV downloads the open report with totals');
await r.ctx.close();
r = await open('company-kyle.json');
txt = await r.page.evaluate(() => (document.querySelector('#dash-reports') || {}).innerText || '');
check(!(await r.page.$('#dash-reports .tabs')) && !/\$\d/.test(txt), 'Kyle sees no report tables and no dollar amounts');
await r.ctx.close();
await browser.close(); srv.close();
console.log(log.concat(fails).join('\n')); if (fails.length) { console.log('REPORTS TEST FAILED'); process.exit(1); } console.log('REPORTS TEST PASSED');
