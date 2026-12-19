// The portal invite card previews each person's own email (own name, own address), white like the real email, not one combined email.
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import http from 'http'; import fs from 'fs'; import path from 'path';
const root = process.cwd();
const srv = http.createServer((q, r) => { let p = new URL(q.url, 'http://x').pathname; if (p === '/') p = '/app.html'; const f = path.join(root, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : f.endsWith('.json') ? 'application/json' : 'text/html' }); r.end(fs.readFileSync(f)); }).listen(0);
const port = srv.address().port, KEY = 'bf_0123456789abcdef0123456789abcdef';
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
const mail = (nm, to) => ({ name: nm, to, subject: 'Your Maple St project page from Sample Co', text: 'Hello ' + nm + ',', html: '<div style="background-color:#FFFFFF;font-family:Arial;font-size:14px"><p>Hello ' + nm + ',</p></div>' });
const card = { type: 'portalinvite', job: 'sample-a', jobName: 'Maple St', owners: [{ name: 'Lee One', email: 'one@x.test' }, { name: 'Lee Two', email: 'two@x.test' }], emails: [mail('Lee One', 'one@x.test'), mail('Lee Two', 'two@x.test')], live: false, link: 'https://p.test/', subject: 'Your Maple St project page from Sample Co', body: 'Hello Lee,\n\nOpen it here: https://p.test/' };
await ctx.addInitScript(([k, c]) => { localStorage.setItem('abf_k', k); localStorage.setItem('bf-ps', '0'); localStorage.setItem('abf_chat_' + k.slice(0, 6), JSON.stringify([{ role: 'user', text: 'send the portal invite' }, { role: 'assistant', text: 'Here is the invite.', card: c }])); }, [KEY, card]);
const pg = await ctx.newPage(); const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
await ctx.route(/workers\.dev|script\.google\.com|accounts\.google\.com/, r => { const q = r.request(), u = q.url(); if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors }); if (/auth\/me/.test(u)) return r.fulfill({ json: { role: 'owner', name: 'Kyle' }, headers: cors }); return r.fulfill({ status: 200, json: {}, headers: cors }); });
await pg.goto(`http://localhost:${port}/app.html`); await pg.waitForTimeout(2500); await pg.evaluate(() => { const b = document.querySelector('#psBar [data-ps="ask"]'); if (b) b.click(); }); await pg.waitForTimeout(500);
await pg.click('.bfc-tabs [data-t="client"]'); await pg.waitForTimeout(500);
const frames = await pg.$$eval('.bfc-body iframe', fs => fs.map(f => f.getAttribute('srcdoc')));
const tos = await pg.$$eval('.bfc-body p.m', ps => ps.map(p => p.textContent));
console.log({ frames: frames.length, tos });
await b.close(); srv.close();
const ok = frames.length === 2 && /Hello Lee One/.test(frames[0]) && /Hello Lee Two/.test(frames[1]) && /one@x\.test/.test(tos[0]) && /two@x\.test/.test(tos[1]) && !/two@x\.test/.test(tos[0]);
if (!ok) { console.error('FAIL'); process.exit(1); }
console.log('OK');
