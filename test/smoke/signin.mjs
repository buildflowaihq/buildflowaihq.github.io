// Signing in from app.html?signin=1 must land in the app and stay signed in (it used to loop back to the sign-in screen).
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import http from 'http'; import fs from 'fs'; import path from 'path';
import { kdbCfg } from './kdb-cfg.mjs';
const root = process.cwd();
const srv = http.createServer((q, r) => { let p = new URL(q.url, 'http://x').pathname; if (p === '/') p = '/app.html'; const f = path.join(root, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.json') ? 'application/json' : 'text/html' }); r.end(fs.readFileSync(f)); }).listen(0);
const port = srv.address().port;
const b = await chromium.launch(); const ctx = await kdbCfg(await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true }));
const pg = await ctx.newPage();
await ctx.route(/workers\.dev|script\.google\.com|accounts\.google\.com/, r => {
  const u = r.request().url();
  if (/auth\/link\/verify/.test(u)) return r.fulfill({ json: { token: 'bf_testtoken' }, headers: { 'access-control-allow-origin': '*' } });
  if (/auth\/me/.test(u)) return r.fulfill({ json: { role: 'owner', perms: {} }, headers: { 'access-control-allow-origin': '*' } });
  return r.fulfill({ status: 200, json: {}, headers: { 'access-control-allow-origin': '*' } });
});
await pg.goto(`http://localhost:${port}/app.html?signin=1&login=abc`);
await pg.waitForTimeout(2500);
const k = await pg.evaluate(() => localStorage.getItem('abf_k'));
const url = pg.url(); const si = await pg.$('#si');
console.log({ k, url, signInScreenShowing: !!si });
await b.close(); srv.close();
if (k !== 'bf_testtoken' || si || /signin=1/.test(url)) { console.error('FAIL: sign-in did not stick'); process.exit(1); }
console.log('OK');
