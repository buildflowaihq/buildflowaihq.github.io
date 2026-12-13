// Error reporting test: failed calls, JS errors and network failures are posted to the client's support log, tagged, with no keys. DRY RUN: all network mocked.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import { kdbCfg } from './kdb-cfg.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PAGE = process.argv[2] || 'app.html'; const KEY = 'bf_0123456789abcdef0123456789abcdef';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer((q, s) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(fs.readFileSync(p)); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
const fails = [], log = []; const check = (ok, what) => (ok ? log : fails).push((ok ? 'ok   ' : 'FAIL ') + what);
const browser = await chromium.launch({ args: ['--no-sandbox'] }); const ctx = await kdbCfg(await browser.newContext({ viewport: { width: 1200, height: 900 } }));
await ctx.addInitScript(({ key }) => { try { localStorage.setItem('abf_k', key); localStorage.setItem('bf-ps', '0'); } catch (e) {} }, { key: KEY });
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }; const logged = [];
await ctx.route('**/*', async (route) => {
  const req = route.request(), u = new URL(req.url()); if (u.origin === base && u.pathname.endsWith('/phone-shell.json')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"enabled":false,"who":[]}' }); if (u.origin === base) return route.continue();
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  if (u.pathname === '/api/clientlog') { for (const ev of (JSON.parse(req.postData() || '{}').events || [])) logged.push({ auth: req.headers().authorization, body: ev }); return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: '{"ok":true}' }); }
  if (u.hostname === 'kdb-schedule.mekovacs22.workers.dev' && u.pathname === '/api/item2') return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: '{"ok":true}' });
  if (u.hostname === 'kdb-schedule.mekovacs22.workers.dev') return route.fulfill({ status: 403, headers: cors, contentType: 'application/json', body: '{"error":"owner only"}' });
  if (u.hostname === 'kdb-finance.mekovacs22.workers.dev') return route.abort('failed');
  return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ ok: false }) });
});
const page = await ctx.newPage(); await page.goto(`${base}/${PAGE}?k=${KEY}`, { waitUntil: 'load' });
await page.waitForTimeout(2500);
await page.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<button id="zz-save">Save item</button>'); document.getElementById('zz-save').click(); });
await page.evaluate(async () => { await fetch('https://kdb-schedule.mekovacs22.workers.dev/api/item?k=bf_0123456789abcdef0123456789abcdef&job=x', { method: 'POST', headers: { Authorization: 'Bearer bf_0123456789abcdef0123456789abcdef' }, body: JSON.stringify({ secret: 'typed text' }) }); try { await fetch('https://kdb-finance.mekovacs22.workers.dev/api/list?job=x'); } catch (e) {} setTimeout(() => { throw new Error('boom from test'); }, 0); });
await page.evaluate(async () => { document.getElementById('zz-save').click(); await fetch('https://kdb-schedule.mekovacs22.workers.dev/api/item2?k=bf_0123456789abcdef0123456789abcdef', { method: 'POST', body: JSON.stringify({ title: 'private typed text' }) }); await fetch('https://buildflowai-chat.mekovacs22.workers.dev/api/chat', { method: 'POST', body: JSON.stringify({ messages: [{ role: 'user', text: 'move Exterior Insulation to Dec 16' }] }) }); });
await page.waitForTimeout(7000);
const h = logged.find((x) => x.body.kind === 'http-403'), n = logged.find((x) => x.body.kind === 'network' && x.body.path === 'kdb-finance/api/list'), j = logged.find((x) => x.body.kind === 'js-error');
check(!!h && h.body.status === 403 && /owner only/.test(h.body.msg) && h.body.path === 'kdb-schedule/api/item', 'a failed save is reported with status, path and the server message');
check(!!h && h.body.action === 'Save item', 'the last button tapped is attached');
check(!!n && n.body.path === 'kdb-finance/api/list', 'a network failure is reported');
check(!!j && /boom from test/.test(j.body.msg), 'a screen error is reported');
check(logged.some((x) => x.body.kind === 'screen' && x.body.screen), 'the screen being used is logged');
check(logged.some((x) => x.body.kind === 'save' && x.body.status === 200 && x.body.path === 'kdb-schedule/api/item2' && x.body.action === 'Save item'), 'a successful save is logged with the button');
check(logged.some((x) => x.body.kind === 'ask' && x.body.msg === 'move Exterior Insulation to Dec 16' && x.body.status === 200), 'an Ask BF request is logged with its text and result');
check(logged.every((x) => /^Bearer bf_/.test(x.auth)) && !JSON.stringify(logged.map((x) => x.body)).match(/bf_0123|private typed text|secret|job=x|typed text/), 'no key, other typed text or query string is in any report');
await browser.close(); srv.close();
console.log(log.concat(fails).join('\n')); if (fails.length) { console.log('ERROR LOG TEST FAILED'); process.exit(1); } console.log('ERROR LOG TEST PASSED');
