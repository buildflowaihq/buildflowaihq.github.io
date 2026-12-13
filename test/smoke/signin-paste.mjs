// Pasting a sign-in link (or its code) into the email box signs in without opening the link (test agents cannot open links).
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import http from 'http'; import fs from 'fs'; import path from 'path';
const root = process.cwd();
const srv = http.createServer((q, r) => { let p = new URL(q.url, 'http://x').pathname; if (p === '/') p = '/app.html'; const f = path.join(root, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.json') ? 'application/json' : 'text/html' }); r.end(fs.readFileSync(f)); }).listen(0);
const port = srv.address().port;
const code = 'ab12'.repeat(12); let fail = 0;
for (const val of ['https://app.kdbla.com/app.html?login=' + code, code.toUpperCase()]) {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true }); const pg = await ctx.newPage(); let sent = '', requested = false;
  await ctx.route(/workers\.dev|script\.google\.com|accounts\.google\.com/, r => {
    const u = r.request().url(); const h = { 'access-control-allow-origin': '*' };
    if (/auth\/link\/verify/.test(u)) { sent = r.request().postData(); return r.fulfill({ json: { token: 'bf_testtoken' }, headers: h }); }
    if (/auth\/link\/request/.test(u)) { requested = true; return r.fulfill({ json: { ok: true }, headers: h }); }
    if (/auth\/config/.test(u)) return r.fulfill({ json: { email_link: true }, headers: h });
    if (/auth\/me/.test(u)) return r.fulfill({ json: { role: 'owner', perms: {} }, headers: h });
    return r.fulfill({ status: 200, json: {}, headers: h });
  });
  await pg.goto(`http://localhost:${port}/app.html?signin=1`); await pg.waitForSelector('#si-e'); await pg.fill('#si-e', val); await pg.click('#si-b'); await pg.waitForTimeout(1500);
  const k = await pg.evaluate(() => localStorage.getItem('abf_k')); const ok = k === 'bf_testtoken' && sent.includes(code) && !requested;
  console.log(val.slice(0, 30), { k, requested, ok }); if (!ok) fail++; await b.close();
}
srv.close(); if (fail) { console.error('FAIL'); process.exit(1); } console.log('OK');
