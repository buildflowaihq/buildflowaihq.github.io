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
for (const [name, w, h, mobile] of SIZES) {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile });
  await ctx.addInitScript(k => { localStorage.setItem('abf_k', k); localStorage.setItem('bf-ps', '0'); }, KEY);
  const posts = [];
  await ctx.route(/workers\.dev|script\.google\.com|accounts\.google\.com/, r => {
    const u = new URL(r.request().url()); if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const j = (o) => r.fulfill({ json: o, headers: cors });
    if (/auth\/me/.test(u.pathname)) return j({ role: 'owner', name: 'Kyle' });
    if (u.pathname === '/api/config') return j({ ok: true, user: { perms: {} }, can_approve: true, settings: { company: 'KDB', cost_types: [], payment_terms: [], default_markup_pct: 21.95, payment_proof: { required: false, enforce: false } } });
    if (u.pathname === '/api/job') return j({ ok: true, job: { id: 'zz-test', name: 'zz test', client: { name: 'Pat' }, base: { imported: true }, draws: [] }, cos: [], pos: [], invoices: [inv], rfis: [], rollup: { budget: [], pending: { pos: 0, bills: 0, cos: 0, invoices_draft: 0, rfis: 0 }, billing: { deposits_held: 0 }, price: { revised: 100000, base: 100000, co_approved: 0 }, cost: { projected: 50000, original: 50000 }, projected_profit: 50000 } });
    if (u.pathname === '/api/inv/act') { const d = JSON.parse(r.request().postData() || '{}'); if (d.action === 'preview_send') return j({ ok: true, preview: true, number: 'X-1', to: ['pat@x.com'], subject: 'Invoice X-1 from KDB', message: MSG, details: DET, body: MSG + '\n\n' + DET }); posts.push(d); return j({ ok: true, mail: { delivered: true, redirected_to: ['pat@x.com'] }, invoice: inv }); }
    return j({ ok: true, vendors: [], payments: [] });
  });
  // A. the Resend screen
  const pg = await ctx.newPage(); pg.setDefaultTimeout(5000); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(`http://localhost:${port}/finance-test.html`); await pg.waitForTimeout(400);
  await pg.evaluate(() => window.BFFinance.mount(document.getElementById('host'), { api: 'https://kdb-finance.mekovacs22.workers.dev', key: 'k', job: { id: 'zz-test', name: 'zz test', client: 'Pat' } })); await pg.waitForTimeout(1000);
  const tab = pg.locator('text=/^Invoices/').first(); if (await tab.count()) await tab.click().catch(() => {}); await pg.waitForTimeout(400);
  await pg.evaluate(() => { const e = document.querySelector('[data-bf-open="inv:i1"]'); if (e) e.click(); }); await pg.waitForSelector('.bf-modal [data-bf-act="send"]').catch(async () => { console.log('NO SEND BTN', (await pg.innerText('body')).slice(0, 400), await pg.$$eval('[data-bf-act]', es => es.map(e => e.getAttribute('data-bf-act')).join(','))); throw new Error('no send'); }); await pg.click('.bf-modal [data-bf-act="send"]');
  await pg.waitForSelector('[data-bf-msg]'); await pg.waitForTimeout(300);
  const box = await pg.$eval('[data-bf-msg]', e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, w: r.width, vw: window.innerWidth }; });
  check(box.l >= 0 && box.r <= box.vw + 1 && box.w > 150, `${name}: Resend message box fits the screen (${Math.round(box.w)}px of ${box.vw})`);
  check(await pg.inputValue('[data-bf-msg]') === MSG && await pg.inputValue('[data-bf-subj]') === 'Invoice X-1 from KDB', `${name}: Resend starts from the real email`);
  check(/Amount due: \$100\.00/.test(await pg.innerText('.bf-review')) && await pg.locator('.bf-review [data-bf-msg]').count() === 1, `${name}: invoice details shown, fixed`);
  await pg.screenshot({ path: `/tmp/resend-${name}.png` });
  await pg.fill('[data-bf-msg]', 'Hello Pat,\n\nSorry about the earlier date mix-up. This is the right copy.'); await pg.fill('[data-bf-subj]', 'Corrected invoice X-1');
  await pg.click('[data-bf-act="confirm-send"]'); const t0 = Date.now(); while (!posts.length && Date.now() - t0 < 5000) await pg.waitForTimeout(100);
  const p = posts[0] || {}; check(p.action === 'send' && p.subject === 'Corrected invoice X-1' && /date mix-up/.test(p.message || '') && p.amount === undefined && p.due_date === undefined, `${name}: Resend sends the edited subject and words and nothing else about the invoice`);
  // untouched = nothing extra is sent
  posts.length = 0; await pg.evaluate(() => { const e = document.querySelector('[data-bf-open="inv:i1"]'); if (e) e.click(); }); await pg.waitForSelector('[data-bf-act="send"]'); await pg.click('[data-bf-act="send"]'); await pg.waitForSelector('[data-bf-msg]'); await pg.waitForTimeout(300);
  await pg.click('[data-bf-act="confirm-send"]'); const t1 = Date.now(); while (!posts.length && Date.now() - t1 < 5000) await pg.waitForTimeout(100);
  check(posts[0] && posts[0].message === undefined && posts[0].subject === undefined, `${name}: Resend with no change sends no override`);
  check(!errs.length, `${name}: Resend page had no script errors ${errs.join('; ')}`);
  // B. the Ask BF card
  const ap = await ctx.newPage(); ap.setDefaultTimeout(5000); const aerr = []; ap.on('pageerror', e => aerr.push(e.message));
  await ap.goto(`http://localhost:${port}/app.html`, { waitUntil: 'domcontentloaded', timeout: 15000 }); await ap.waitForTimeout(2500);
  await ap.evaluate((c) => { const host = document.createElement('div'); host.className = 'bfc-test'; host.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;z-index:99999;overflow:auto;background:#000;padding:0 12px'; document.body.appendChild(host); window.BFConfirm.mount(host, c, {}); }, { type: 'invoicesend', html: '<div>Hello Pat, Amount due: $100.00</div>', job: 'zz-test', jobName: 'zz test', id: 'i1', number: 'X-1', title: 'Roof', to: ['pat@x.com'], subject: 'Invoice X-1 from KDB', message: MSG, details: DET, body: MSG + '\n\n' + DET, balance: 100, total: 100, status: 'sent' });
  await ap.waitForSelector('.bfc-test textarea[data-k="message"]'); await ap.waitForTimeout(300);
  const ab = await ap.$eval('.bfc-test textarea[data-k="message"]', e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, vw: window.innerWidth, ro: e.readOnly }; });
  check(!ab.ro && ab.l >= 0 && ab.r <= ab.vw + 1, `${name}: Ask BF card message box is editable and fits`);
  check(await ap.locator('.bfc-test textarea[data-k="details"]').count() === 0 && /Amount due: \$100\.00/.test(await ap.innerText('.bfc-test')), `${name}: Ask BF card invoice details are shown and not editable`);
  await ap.screenshot({ path: `/tmp/askcard-${name}.png` });
  await ap.fill('.bfc-test textarea[data-k="message"]', 'Hello Pat,\n\nSorry about the mix-up.'); await ap.fill('.bfc-test [data-k="subject"]', 'Corrected invoice X-1');
  const tabbtn = ap.locator('.bfc-test >> button[data-t="client"]').first(); if (await tabbtn.count()) { await tabbtn.click().catch(() => {}); await ap.waitForTimeout(200); const fr = await ap.$eval('.bfc-test iframe', (e) => e.getAttribute('srcdoc')).catch(() => ''); check(/Amount due: \$100\.00/.test(fr) && /You changed the words/.test(await ap.innerText('.bfc-test')) && /Corrected invoice X-1/.test(await ap.innerText('.bfc-test')), `${name}: Ask BF Client preview shows the real email and says the words were changed`); }
  check(!aerr.length, `${name}: Ask BF page had no script errors ${aerr.join('; ')}`);
  await b.close();
}
srv.close(); console.log(log.join('\n')); if (fails.length) { console.error(fails.join('\n')); console.error('FAIL'); process.exit(1); } console.log('OK');
