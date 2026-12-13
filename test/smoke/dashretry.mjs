// Job-list load test: /api/dash that fails is retried by the app; if it still fails the app says so and Retry works. DRY RUN: all network mocked.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import { kdbCfg } from './kdb-cfg.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PAGE = process.argv[2] || 'app.html'; const KEY = 'smoketestkey0123456789abcdef';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer((q, s) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(fs.readFileSync(p)); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
const fails = [], log = []; const check = (ok, what) => (ok ? log : fails).push((ok ? 'ok   ' : 'FAIL ') + what);
const DASH = { jobs: [{ id: 'glenrose', name: '3501 Glenrose Ave.', client: 'Jaime', stage: 'Building', build: true }, { id: 'palm1026', name: '1026 E Palm', client: 'X', stage: 'Pre-sale', presale: true }] };
const browser = await chromium.launch({ args: ['--no-sandbox'] });
async function run(failsBeforeOk) {
  const ctx = await kdbCfg(await browser.newContext({ viewport: { width: 1200, height: 900 } }));
  await ctx.addInitScript(({ key }) => { try { localStorage.setItem('abf_k', key); localStorage.setItem('bf-ps', '0'); } catch (e) {} }, { key: KEY });
  let calls = 0; const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await ctx.route('**/*', async (route) => {
    const req = route.request(), u = new URL(req.url()); if (u.origin === base && u.pathname.endsWith('/phone-shell.json')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"enabled":false,"who":[]}' }); if (u.origin === base) return route.continue();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (u.hostname.endsWith('workers.dev') && u.pathname === '/api/dash') { calls++; return calls <= failsBeforeOk ? route.fulfill({ status: 503, headers: cors, body: '{}' }) : route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(DASH) }); }
    return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ ok: false }) });
  });
  const page = await ctx.newPage(); await page.goto(`${base}/${PAGE}?k=${KEY}`, { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  for (let i = 0; i < 3; i++) { try { await page.evaluate(() => { const b = document.getElementById('tabDash'); if (b) b.click(); }); break; } catch (e) { await page.waitForTimeout(1000); } }
  return { page, ctx, calls: () => calls };
}
// A: fails twice, third try works: no banner, Open group lists the active job
let r = await run(2); await r.page.waitForSelector('#dk-dash-pick, #dash-pick', { timeout: 15000 }).catch(() => {});
let txt = await r.page.evaluate(() => (document.getElementById('dash-pick') || {}).innerText || '');
check(/3501 Glenrose/.test(txt) && !(await r.page.$('#dk-dasherr')), 'two failures are retried silently and the active job is listed'); check(r.calls() === 3, 'dash was requested 3 times (' + r.calls() + ')'); await r.ctx.close();
// B: fails 3 times: banner, then Retry loads the jobs
r = await run(3); await r.page.waitForSelector('#dk-dasherr', { timeout: 15000 }).catch(() => {});
check(!!(await r.page.$('#dk-dasherr')), 'three failures show the "couldn\'t load your jobs" banner');
await r.page.click('#dk-dasherr button'); await r.page.waitForFunction(() => !document.getElementById('dk-dasherr'), null, { timeout: 15000 }).catch(() => {});
txt = await r.page.evaluate(() => (document.getElementById('dash-pick') || {}).innerText || '');
check(!(await r.page.$('#dk-dasherr')) && /3501 Glenrose/.test(txt), 'Retry removes the banner and lists the active job'); await r.ctx.close();
await browser.close(); srv.close();
console.log(log.concat(fails).join('\n')); if (fails.length) { console.log('DASH RETRY TEST FAILED'); process.exit(1); } console.log('DASH RETRY TEST PASSED');
