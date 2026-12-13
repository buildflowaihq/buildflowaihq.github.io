// Google sign-in must work on every browser type: pop-up where it works, Google's full-page sign-in on iPhone Chrome / in-app browsers (only once the server says its address is registered), and the email link is always there.
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import http from 'http'; import fs from 'fs'; import path from 'path';
import { kdbCfg } from './kdb-cfg.mjs';
const root = process.cwd();
const srv = http.createServer((q, r) => { let p = new URL(q.url, 'http://x').pathname; if (p === '/') p = '/app.html'; const f = path.join(root, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.json') ? 'application/json' : 'text/html' }); r.end(fs.readFileSync(f)); }).listen(0);
await new Promise(r => srv.on('listening', r)); const port = srv.address().port;
const UA = { safari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1', chromeIos: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.6478.153 Mobile/15E148 Safari/604.1', android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36', desktop: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36', inapp: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0' };
const b = await chromium.launch(); let bad = 0;
async function run(name, ua, cfg, query = '') {
  const ctx = await kdbCfg(await b.newContext({ userAgent: ua, viewport: { width: 390, height: 844 } })); const pg = await ctx.newPage();
  await ctx.route(/workers\.dev|script\.google\.com|accounts\.google\.com/, r => {
    const u = r.request().url(), h = { 'access-control-allow-origin': '*' };
    if (/gsi\/client/.test(u)) return r.fulfill({ contentType: 'text/javascript', body: "window.google={accounts:{id:{initialize:function(o){window.__init=o},renderButton:function(el){el.setAttribute('data-rendered','1')}}}};" });
    if (/auth\/config/.test(u)) return r.fulfill({ json: cfg, headers: h });
    return r.fulfill({ status: 401, json: {}, headers: h });
  });
  await pg.goto(`http://localhost:${port}/app.html?signin=1${query}`); await pg.waitForTimeout(1500);
  const o = await pg.evaluate(() => ({ init: window.__init && { ux: window.__init.ux_mode || 'popup', login_uri: window.__init.login_uri || '', nonce: (window.__init.nonce || '').length, cb: typeof window.__init.callback }, rn: (localStorage.getItem('abf_rn') || '').length, email: !!document.getElementById('si-b') && !document.getElementById('si-b').hidden, trouble: /full-page|pop-up instead/.test(document.getElementById('si') ? document.getElementById('si').innerText : '') }));
  await ctx.close(); return o;
}
const check = (n, c, o) => { if (c) console.log('ok  ', n); else { bad++; console.error('FAIL', n, JSON.stringify(o)); } };
const base = { google_client_id: 'cid.apps.googleusercontent.com', email_link: true }, withR = { ...base, google_redirect_uri: 'https://chat.test/api/auth/google-redirect' };
let o = await run('safari, redirect not registered', UA.safari, base); check('Safari iPhone: pop-up, email link shown', o.init && o.init.ux === 'popup' && o.init.cb === 'function' && o.email && !o.trouble, o);
o = await run('chrome ios, redirect not registered', UA.chromeIos, base); check('Chrome iPhone before the Google address is registered: still pop-up (nothing breaks), email link shown', o.init && o.init.ux === 'popup' && o.email, o);
o = await run('chrome ios', UA.chromeIos, withR); check('Chrome iPhone: full-page Google sign-in with nonce, no callback, email link shown', o.init && o.init.ux === 'redirect' && o.init.login_uri === withR.google_redirect_uri && o.init.nonce >= 16 && o.rn === o.init.nonce && o.email && o.trouble, o);
o = await run('in-app', UA.inapp, withR); check('In-app browser: full-page', o.init && o.init.ux === 'redirect', o);
o = await run('safari', UA.safari, withR); check('Safari iPhone: full-page Google sign-in by default (12/9: the pop-up left a white Google page), with a way back to the pop-up', o.init && o.init.ux === 'redirect' && o.init.login_uri === withR.google_redirect_uri && o.init.nonce >= 16 && o.trouble, o);
o = await run('android', UA.android, withR); check('Android Chrome: pop-up', o.init && o.init.ux === 'popup', o);
o = await run('desktop', UA.desktop, withR); check('Desktop: pop-up', o.init && o.init.ux === 'popup', o);
o = await run('desktop forced', UA.desktop, withR, '&gmode=redirect'); check('Anyone can switch to full-page', o.init && o.init.ux === 'redirect', o);
{ // coming back from Google: the one-use code is sent together with this browser's nonce
  const ctx = await kdbCfg(await b.newContext({ userAgent: UA.chromeIos })); const pg = await ctx.newPage(); let sent = null;
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('abf_rn', 'nonce1234567890abcdef'); } });
  await ctx.route(/workers\.dev|script\.google\.com|accounts\.google\.com/, r => { const u = r.request().url(), h = { 'access-control-allow-origin': '*' }; if (/link\/verify/.test(u)) { sent = JSON.parse(r.request().postData() || '{}'); return r.fulfill({ json: { token: 'bf_t' }, headers: h }); } return r.fulfill({ json: { role: 'owner', perms: {} }, headers: h }); });
  await pg.goto(`http://localhost:${port}/app.html?login=code123&gmode=redirect`); await pg.waitForTimeout(1500);
  const k = await pg.evaluate(() => [localStorage.getItem('abf_k'), localStorage.getItem('abf_rn')]);
  check('Back from Google: code + nonce sent, signed in, nonce cleared, URL cleaned', sent && sent.code === 'code123' && sent.nonce === 'nonce1234567890abcdef' && k[0] === 'bf_t' && !k[1] && !/gmode|login=/.test(pg.url()), { sent, k, url: pg.url() }); await ctx.close();
}
await b.close(); srv.close(); if (bad) process.exit(1); console.log('OK');
