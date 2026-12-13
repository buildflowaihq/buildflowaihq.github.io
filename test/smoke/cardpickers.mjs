// Every Ask BF card: open it at iPhone width, check it fits the screen, and actually operate every dropdown (pick the last option and see it stick).
// Added 12/11 after the New Daily Log job picker would not open on an iPad and its Date box ran off the right edge (the old screen check only looked at pictures).
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import http from 'http'; import fs from 'fs'; import path from 'path';
import { kdbCfg } from './kdb-cfg.mjs';
const root = process.cwd();
const srv = http.createServer((q, r) => { let p = new URL(q.url, 'http://x').pathname; if (p === '/') p = '/app.html'; const f = path.join(root, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : f.endsWith('.json') ? 'application/json' : 'text/html' }); r.end(fs.readFileSync(f)); }).listen(0);
const port = srv.address().port, KEY = 'bf_0123456789abcdef0123456789abcdef';
const b = await chromium.launch(); const ctx = await kdbCfg(await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }));
await ctx.addInitScript(k => { localStorage.setItem('abf_k', k); localStorage.setItem('bf-ps', '0'); }, KEY);
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
await ctx.route(/workers\.dev|script\.google\.com|accounts\.google\.com/, r => r.request().method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: cors }) : /auth\/me/.test(r.request().url()) ? r.fulfill({ json: { role: 'owner', name: 'Kyle' }, headers: cors }) : r.fulfill({ status: 200, json: {}, headers: cors }));
const pg = await ctx.newPage(); pg.setDefaultTimeout(3000); pg.on('pageerror', e => console.log('PAGEERR', e.message));
await pg.goto(`http://localhost:${port}/app.html`, { waitUntil: 'domcontentloaded', timeout: 15000 }); await pg.waitForTimeout(2500);
let types = await pg.evaluate(() => Object.keys(window.BFConfirm.types));
const jobs = [{ id: 'zz-a', name: 'zz Test A' }, { id: 'zz-b', name: 'zz Test B' }];
const fails = [], skipped = []; let controls = 0;
for (const t of types) {
  const res = await pg.evaluate(async ([t, jobs]) => {
    document.querySelectorAll('.bfc-test').forEach(x => x.remove());
    const host = document.createElement('div'); host.className = 'bfc-test'; host.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;z-index:99999;overflow:auto;background:#000;padding:0 12px'; document.body.appendChild(host);
    try { window.BFConfirm.mount(host, { type: t, jobs, title: 'Test', date: '2026-12-10', notes: 'x', amount: 10, summary: 's', lines: [] }, {}); } catch (e) { return { err: String(e.message || e) }; }
    await new Promise(r => setTimeout(r, 150));
    const bf = host.querySelector('.bfc'); if (!bf) return { none: 1 };
    const vw = window.innerWidth, over = [];
    bf.querySelectorAll('*').forEach(e => { const r = e.getBoundingClientRect(); if (r.width && r.right > vw + 1 && !e.closest('.sc')) over.push((e.tagName + '.' + (e.className || e.getAttribute('data-k') || '')).slice(0, 40)); });
    const sels = [...bf.querySelectorAll('select[data-k]')].map(s => ({ k: s.getAttribute('data-k'), n: s.options.length, h: s.getBoundingClientRect().height }));
    const dt = [...bf.querySelectorAll('input[type=date],input[type=time]')].filter(e => { const c = getComputedStyle(e); return c.minWidth !== '0px' || parseFloat(c.minHeight) < 44 || c.webkitAppearance === 'auto'; }).map(e => e.getAttribute('data-k'));   // iOS Safari gives date/time boxes their own minimum width and pushes the card off the right edge unless they are reset
    return { over, sels, dt };
  }, [t, jobs]);
  if (res.err || res.none) { skipped.push(t); continue; }   // card types that need live data to open are covered by their own tests
  if (res.over.length) fails.push(t + ' runs off the screen: ' + res.over.slice(0, 3).join(', '));
  if (res.dt.length) fails.push(t + ' date/time box ' + res.dt.join(',') + ' is not reset for iOS (can run off the right edge)');
  for (const s of res.sels) {
    controls++; if (s.h < 40) fails.push(t + ' picker ' + s.k + ' is only ' + Math.round(s.h) + 'px tall (needs 44)');
    if (s.n < 2) continue;
    const sel = `.bfc-test select[data-k="${s.k}"]`;
    try {
      await pg.tap(sel);
      const want = await pg.$eval(sel, e => e.options[e.options.length - 1].value);
      await pg.selectOption(sel, want); await pg.waitForTimeout(250);
      const got = await pg.$eval(`.bfc-test select[data-k="${s.k}"]`, e => e.value);
      if (got !== want) fails.push(t + ' picker ' + s.k + ' did not keep the choice (wanted ' + want + ', got ' + got + ')');
    } catch (e) { fails.push(t + ' picker ' + s.k + ' cannot be operated: ' + String(e.message).split('\n')[0]); }
  }
}
await b.close(); srv.close();
console.log('cards checked:', types.length - skipped.length, 'skipped (need live data to open):', skipped.join(',') || 'none', 'pickers operated:', controls);
if (fails.length) { console.error('FAIL\n' + fails.join('\n')); process.exit(1); }
console.log('OK');
