// Quiet refresh test (idea wuto): a daily log filed after the page loaded shows up on Daily Logs without a reload. DRY RUN: all network mocked.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PAGE = process.argv[2] || 'app.html'; const KEY = 'smoketestkey0123456789abcdef';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer((q, s) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(fs.readFileSync(p)); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
const fails = [], log = []; const check = (ok, what) => (ok ? log : fails).push((ok ? 'ok   ' : 'FAIL ') + what);
let DASH = { jobs: [{ id: 'glenrose', name: '3501 Glenrose Ave.', client: 'Jaime', stage: 'Building', build: true }, { id: 'palm1026', name: '1026 E Palm', client: 'X', stage: 'Pre-sale', presale: true }] };
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
async function run(failsBeforeOk) {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  await ctx.addInitScript(({ key }) => { try { localStorage.setItem('abf_k', key); localStorage.setItem('bf-ps', '0'); } catch (e) {} }, { key: KEY });
  let calls = 0; const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await ctx.route('**/*', async (route) => {
    const req = route.request(), u = new URL(req.url()); if (u.origin === base && u.pathname.endsWith('/phone-shell.json')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"enabled":false,"who":[]}' }); if (u.origin === base) return route.continue();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (u.hostname.endsWith('workers.dev') && u.pathname === '/api/dash') { calls++; return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(DASH) }); }
    return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ ok: false }) });
  });
  const page = await ctx.newPage(); await page.goto(`${base}/${PAGE}?k=${KEY}&dc=logs&job=glenrose`, { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  for (let i = 0; i < 3; i++) { try { await page.evaluate(() => { const b = document.getElementById('tabDash'); if (b) b.click(); }); break; } catch (e) { await page.waitForTimeout(1000); } }
  return { page, ctx, calls: () => calls };
}
const mk = (n) => ({ jobs: DASH.jobs, history: { glenrose: { logs: Array.from({ length: n }, (_, i) => ({ id: 'l' + i, date: '2026-12-18', t: '2026-12-18T2' + i + ':00:00Z', title: 'Site photos ' + i, text: 'Julio note number ' + i, by: 'Julio', vis: 'Internal' })) } }, activity: [] });
DASH = mk(1);
const r = await run(0);
await r.page.waitForTimeout(2500);
const count = () => r.page.evaluate(() => document.querySelectorAll('#dk-c-logs .dk-dl li').length);
await r.page.waitForTimeout(500);
// someone else files a second log after load; app comes back to front
DASH = mk(2);
await r.page.evaluate(() => { try { window.dashQuietRefresh && window.dashQuietRefresh(true); } catch (e) {} });
check(await r.page.evaluate(() => typeof window.dashQuietRefresh === 'function'), 'quiet refresh exists');
await r.page.waitForTimeout(1500);
const n = await count();
check(n === 2, 'new log arrives without reload (logs=' + n + ')');
// typing in a box: no redraw
DASH = mk(3);
await r.page.evaluate(() => { const i = document.createElement('input'); i.id = 'zzbox'; document.body.appendChild(i); i.focus(); window.dashQuietRefresh(true); });
await r.page.waitForTimeout(1200);
const n2 = await count();
check(n2 === 2, 'no redraw while a box is focused (logs=' + n2 + ')');
await r.page.evaluate(() => { document.getElementById('zzbox').blur(); window.dashQuietRefresh(true); });
await r.page.waitForTimeout(1200);
const n3 = await count();
check(n3 === 3, 'refresh lands once the box is left (logs=' + n3 + ')');
await r.ctx.close(); await browser.close(); srv.close();
console.log(log.concat(fails).join('\n')); if (fails.length) { console.log('DASH QUIET TEST FAILED'); process.exit(1); } console.log('DASH QUIET TEST PASSED');
