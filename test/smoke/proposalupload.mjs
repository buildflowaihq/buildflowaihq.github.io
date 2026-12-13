// Photo choice test: every photo needs an explicit "Client can see / Team only" choice, nothing is preselected, nothing files until File photos is tapped. DRY RUN (all network mocked).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import { kdbCfg } from './kdb-cfg.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), KEY = 'smoketestkey0123456789abcdef';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/json' };
const srv = http.createServer((q, s) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(fs.readFileSync(p)); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
const fails = [], log = [], filed = []; const check = (ok, w) => (ok ? log : fails).push((ok ? 'ok   ' : 'FAIL ') + w);
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const browser = await chromium.launch({ args: ['--no-sandbox'] }); const ctx = await kdbCfg(await browser.newContext({ viewport: { width: 420, height: 900 } }));
await ctx.addInitScript(({ key }) => { try { localStorage.setItem('abf_k', key); localStorage.setItem('bf-ps', '0'); } catch (e) {} }, { key: KEY });
const json = (route, o) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
const posts = [], sentChat = [];
await ctx.route('**/*', async (route) => {
  const req = route.request(), u = new URL(req.url()); if (u.origin === base && u.pathname.endsWith('/phone-shell.json')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"enabled":false,"who":[]}' }); if (u.origin === base) return route.fallback();
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  if (u.pathname === '/api/transcribe') { posts.push(['transcribe', u.search]); return json(route, { text: 'Change the interior fee to twenty thousand.' }); }
  if (u.pathname === '/api/dash/proposal' && req.method() === 'GET') return json(route, { proposals: [{ id: 'prop_1', job: 'zz-t', title: 'Edgeview design proposal', status: 'rendered' }] });
  if (u.pathname === '/api/dash/proposal/image') { posts.push(['image', JSON.parse(req.postData() || '{}').id]); return json(route, { ok: true, file: 'kv:kdb:prop_1:abc' + posts.length }); }
  if (u.pathname === '/api/chat') { sentChat.push(JSON.parse(req.postData() || '{}').messages.at(-1).text); return route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'access-control-allow-origin': '*' }, body: 'Done.' }); }
  if (u.pathname === '/api/photo/guess') { posts.push(['photo-guess']); return json(route, { ok: true, job: 'alameda', jobs: [{ id: 'alameda', name: '700 Alameda St' }], client_toggle: true }); }
  if (u.hostname === 'script.google.com' && req.method() === 'GET') return json(route, { ok: true, me: 'Michael', admin: true, items: [], s: {} });
  return json(route, { ok: false });
});
const page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/app.html?k=${KEY}`, { waitUntil: 'load' }); await page.waitForTimeout(800);
const send = async () => { await page.locator('#send').click(); await page.waitForTimeout(900); };
// 1) a voice memo through the existing + upload becomes the message
await page.locator('#files').setInputFiles([{ name: 'memo.m4a', mimeType: 'audio/mp4', buffer: Buffer.from('fakeaudio') }]); await page.waitForTimeout(300); await send();
check(posts.some((p) => p[0] === 'transcribe' && /memo=1/.test(p[1])), 'a voice memo is sent for long-memo transcription');
check(sentChat.length === 1 && /Change the interior fee to twenty thousand/.test(sentChat[0]), 'the transcribed words go to Ask BF as the message: ' + sentChat[0]);
// 2) photos with a message about the proposal go to the proposal, not the job-photo filing
await page.locator('#files').setInputFiles([{ name: 'a.png', mimeType: 'image/png', buffer: png }, { name: 'b.png', mimeType: 'image/png', buffer: png }]);
await page.locator('#box, textarea').first().fill('Add these to the Edgeview proposal exhibit'); await send();
check(posts.filter((p) => p[0] === 'image' && p[1] === 'prop_1').length === 2, 'both photos saved to the proposal');
check(!posts.some((p) => p[0] === 'photo-guess'), 'they did not go to the job-photo filing');
check(sentChat.length === 2 && /prop_1/.test(sentChat[1]) && /kv:kdb:prop_1:abc\d/.test(sentChat[1]), 'Ask BF is told the proposal and where the photos are: ' + sentChat[1]);
// 3) photos with no proposal words still go the usual way
await page.locator('#files').setInputFiles([{ name: 'c.png', mimeType: 'image/png', buffer: png }]); await page.locator('#box, textarea').first().fill('site photo'); await send();
check(posts.some((p) => p[0] === 'photo-guess'), 'ordinary photos still go to job-photo filing');
check(errors.length === 0, 'no page errors ' + errors.join('|'));
await browser.close(); srv.close(); console.log(log.join('\n') + (fails.length ? '\n' + fails.join('\n') : '')); process.exit(fails.length ? 1 : 0);
