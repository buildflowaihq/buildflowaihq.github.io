// Photo choice test (Michael 12/19 "Have the share pre-checked", same as the + Daily log form): every photo starts on "Client can see", one tap makes it "Team only",
// words like "team only" start them all on Team only, and nothing files until File photos is tapped. Receipts are held by the server (not tested here). DRY RUN (all network mocked).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), KEY = 'smoketestkey0123456789abcdef';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/json' };
const srv = http.createServer((q, s) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(fs.readFileSync(p)); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
const fails = [], log = [], filed = []; const check = (ok, w) => (ok ? log : fails).push((ok ? 'ok   ' : 'FAIL ') + w);
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const browser = await chromium.launch({ args: ['--no-sandbox'] }); const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
await ctx.addInitScript(({ key }) => { try { localStorage.setItem('abf_k', key); localStorage.setItem('bf-ps', '0'); } catch (e) {} }, { key: KEY });
const json = (route, o) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
await ctx.route('**/*', async (route) => {
  const req = route.request(), u = new URL(req.url()); if (u.origin === base && u.pathname.endsWith('/phone-shell.json')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"enabled":false,"who":[]}' }); if (u.origin === base) return route.continue();
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  if (u.pathname === '/api/photo/guess') return json(route, { ok: true, job: 'alameda', jobs: [{ id: 'alameda', name: '700 Alameda St' }], client_toggle: true });
  if (u.pathname === '/api/photo/file') { filed.push(JSON.parse(req.postData() || '{}')); const p = filed.at(-1).photos; return json(route, { ok: true, filed: p.length, shared: p.filter((x) => x.client).length }); }
  if (u.hostname === 'script.google.com' && req.method() === 'GET') return json(route, { ok: true, me: 'Michael', admin: true, items: [], s: {} });
  return json(route, { ok: false });
});
const page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/app.html?k=${KEY}`, { waitUntil: 'load' }); await page.waitForTimeout(800);
await page.locator('#files').setInputFiles([{ name: 'a.png', mimeType: 'image/png', buffer: png }, { name: 'b.png', mimeType: 'image/png', buffer: png }]);
await page.waitForTimeout(500); await page.locator('#send').click(); const go = page.getByRole('button', { name: 'File photos' }); await go.waitFor({ timeout: 8000 });
check(!(await go.isDisabled()), 'File photos is ready at once: every photo starts on Client can see');
await page.waitForTimeout(9500); check(filed.length === 0, 'nothing files by itself after 9 seconds');
await page.getByRole('button', { name: 'Team only' }).nth(1).click();
await go.click(); await page.waitForTimeout(600);
check(filed.length === 1 && filed[0].photos[0].client === true && filed[0].photos[1].client === false, 'filed with the exact choices (first pre-checked for the client, second switched to team only)');
// the person says team only: everything starts on Team only
await page.locator('#files').setInputFiles([{ name: 'c.png', mimeType: 'image/png', buffer: png }]);
await page.locator('#what').fill('team only, bolts need cutting');
await page.waitForTimeout(300); await page.locator('#send').click(); const go2 = page.getByRole('button', { name: 'File photos' }).last(); await go2.waitFor({ timeout: 8000 });
await go2.click(); await page.waitForTimeout(600);
check(filed.length === 2 && filed[1].photos[0].client === false && filed[1].caption_client === false, 'words "team only" start the photo and the note on Team only: ' + JSON.stringify(filed[1] && { p: filed[1].photos.map((x) => x.client), n: filed[1].caption_client, c: filed[1].caption }));
check(errors.length === 0, 'no page errors ' + errors.join('|'));
await browser.close(); srv.close(); console.log(log.join('\n') + (fails.length ? '\n' + fails.join('\n') : '')); process.exit(fails.length ? 1 : 0);
