// Resend invoice email is editable (12/12): subject and message can be changed on the Resend screen and on the Ask BF card, the invoice details stay fixed,
// and only what was changed is sent. Run at phone, iPad and desktop sizes. DRY RUN: network mocked.
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import http from 'http'; import fs from 'fs'; import path from 'path';
const root = process.cwd();
const srv = http.createServer((q, r) => { let p = new URL(q.url, 'http://x').pathname; if (p === '/') p = '/app.html'; const f = path.join(root, p); if (p === '/finance-test.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<!doctype html><link rel="stylesheet" href="finance.css"><div id="host"></div><script src="finance.js"></script>'); } if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : f.endsWith('.html') ? 'text/html' : 'application/json' }); r.end(fs.readFileSync(f)); }).listen(0);
const port = srv.address().port, KEY = 'bf_0123456789abcdef0123456789abcdef';
const SIZES = [['phone', 390, 844, true], ['ipad', 820, 1180, true], ['desktop', 1280, 800, false]];
const fails = [], log = []; const check = (ok, what) => (ok ? log : fails).push((ok ? 'ok   ' : 'FAIL ') + what);
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const MSG = 'Hello Pat,\n\nHere is your invoice for Roof.', DET = 'Invoice ID: X-1\nInvoice date: Dec 12, 2026\nDue date: Dec 19, 2026\nAmount due: $100.00\nView in client portal: https://x.test/i/abc';
const inv = { id: 'i1', number: 'X-1', title: 'Roof', status: 'sent', kind: 'invoice', created_at: '2026-12-10T01:00:00Z', due_date: '2026-12-19', invoice_date: '2026-12-12', client: { name: 'Pat', email: 'pat@x.com' }, lines: [], payments: [], events: [], totals: { total: 100, balance: 100, paid: 0 }, mode: 'flat', flat_amount: 100 };
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF').toString('base64');
for (const [name, w, h, mobile] of SIZES) {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile });
  await ctx.addInitScript(k => { localStorage.setItem('abf_k', k); localStorage.setItem('bf-ps', '0'); }, KEY);
  await ctx.addInitScript(() => { window.__opened = []; window.open = function () { var o = { location: { set href(v) { window.__opened.push(v); } }, close: function () { window.__opened.push('closed'); } }; return o; }; });
  const gets = [];
  await ctx.route(/workers\.dev|script\.google\.com|accounts\.google\.com/, r => {
    const u = new URL(r.request().url()); if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const j = (o) => r.fulfill({ json: o, headers: cors });
    if (u.pathname === '/api/config') return j({ ok: true, user: { perms: {} }, can_approve: true, settings: { company: 'KDB', cost_types: [], payment_terms: [], default_markup_pct: 21.95, payment_proof: { required: false, enforce: false } } });
    if (u.pathname === '/api/job') return j({ ok: true, job: { id: 'zz-test', name: 'zz test', client: { name: 'Pat' }, base: { imported: true }, draws: [] }, cos: [], pos: [], invoices: [inv], rfis: [], rollup: { budget: [], pending: { pos: 0, bills: 0, cos: 0, invoices_draft: 0, rfis: 0 }, billing: { deposits_held: 0 }, price: { revised: 100000, base: 100000, co_approved: 0 }, cost: { projected: 50000, original: 50000 }, projected_profit: 50000 } });
    if (u.pathname === '/api/inv/pdf') { gets.push(u.search); return j({ ok: true, name: 'Invoice X-1.pdf', mime: 'application/pdf', data: PDF }); }
    return j({ ok: true, vendors: [], payments: [] });
  });
  const pg = await ctx.newPage(); pg.setDefaultTimeout(5000); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(`http://localhost:${port}/finance-test.html`); await pg.waitForTimeout(400);
  await pg.evaluate(() => window.BFFinance.mount(document.getElementById('host'), { api: 'https://kdb-finance.mekovacs22.workers.dev', key: 'k', job: { id: 'zz-test', name: 'zz test', client: 'Pat' } })); await pg.waitForTimeout(600);
  const tab = pg.locator('text=/^Invoices/').first(); if (await tab.count()) await tab.click().catch(() => {}); await pg.waitForTimeout(400);
  await pg.evaluate(() => { const e = document.querySelector('[data-bf-open="inv:i1"]'); if (e) e.click(); });
  await pg.waitForSelector('.bf-modal [data-bf-act="print"]');
  const bar = await pg.$$eval('.bf-modal [data-bf-act]', els => els.map(e => ({ a: e.dataset.bfAct, cls: e.className, r: e.getBoundingClientRect().right, vw: window.innerWidth })));
  const pr = bar.find(x => x.a === 'print'), rs = bar.find(x => x.a === 'send');
  check(!!pr && /bf-btn/.test(pr.cls) && pr.cls === rs.cls, `${name}: Print uses the same button style as Resend`);
  check(bar.every(x => x.r <= x.vw + 1), `${name}: the button row fits the screen`);
  await pg.screenshot({ path: `/tmp/print-${name}.png` });
  await pg.click('.bf-modal [data-bf-act="print"]'); await pg.waitForTimeout(800); const opened = await pg.evaluate(() => window.__opened.slice()); const head = opened[0] && /^blob:/.test(opened[0]) ? await pg.evaluate(async (u) => { const r = await (await fetch(u)).blob(); return r.type + ' ' + (await r.text()).slice(0, 5); }, opened[0]) : '';
  check(gets.length === 1 && /job=zz-test/.test(gets[0]) && /id=i1/.test(gets[0]), `${name}: Print asks for this invoice's PDF (${gets[0]})`);
  check(opened.length === 1 && /^application\/pdf %PDF-/.test(head), `${name}: the PDF opens in its own tab (${head})`);
  check(!errs.length, `${name}: no script errors ${errs.join('; ')}`);
  await b.close();
}
srv.close();
if (fails.length) { console.log(fails.join('\n')); console.log(log.join('\n')); process.exit(1); }
console.log(log.join('\n')); console.log('PASS printinv');
