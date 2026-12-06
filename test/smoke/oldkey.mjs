// A device still holding a switched-off old ?k= key: the job list is refused (401) -> the app must say so and show the sign-in screen, not an endless "couldn't load your jobs".
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import http from 'http'; import fs from 'fs'; import path from 'path';
import { kdbCfg } from './kdb-cfg.mjs';
const root = process.cwd();
const srv = http.createServer((q, r) => { let p = new URL(q.url, 'http://x').pathname; if (p === '/') p = '/app.html'; const f = path.join(root, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.json') ? 'application/json' : 'text/html' }); r.end(fs.readFileSync(f)); }).listen(0);
const port = srv.address().port;
const b = await chromium.launch(); const ctx = await kdbCfg(await b.newContext({ viewport: { width: 1200, height: 800 } }));
await ctx.addInitScript(() => { if (!localStorage.getItem('abf_k') && !sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('abf_k', 'oldstaffkey1234567890abcdef'); } });
const pg = await ctx.newPage();
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
await ctx.route(/workers\.dev|script\.google\.com|accounts\.google\.com/, r => {
  const u = r.request().url();
  if (/api\/dash$|api\/dash\?/.test(u)) return r.fulfill({ status: 401, json: { error: 'This link is not active.' }, headers: cors });
  if (/auth\/me/.test(u)) return r.fulfill({ json: { role: 'owner', name: 'Kyle' }, headers: cors });
  return r.fulfill({ status: 200, json: {}, headers: cors });
});
await pg.goto(`http://localhost:${port}/app.html?go=dash`); await pg.waitForTimeout(1500);
await pg.evaluate(() => window.showTab && window.showTab('dash')); await pg.waitForTimeout(4000);
const si = await pg.$('#si'); const txt = si ? await si.innerText() : '';
const k = await pg.evaluate(() => localStorage.getItem('abf_k'));
console.log({ k, signIn: !!si, txt: txt.slice(0, 120) });
await b.close(); srv.close();
if (!si || k) { console.error('FAIL'); process.exit(1); } console.log('OK');
