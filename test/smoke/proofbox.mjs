// Re-opening the same job's Change Orders must fetch the latest list (a draft saved from Ask BF used to be missing until a full reload).
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import http from 'http'; import fs from 'fs'; import path from 'path';
import { kdbCfg } from './kdb-cfg.mjs';
const root = process.cwd();
const srv = http.createServer((q, r) => { let p = new URL(q.url, 'http://x').pathname; if (p === '/') p = '/finance-test.html'; const f = path.join(root, p); if (p === '/finance-test.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<!doctype html><link rel="stylesheet" href="finance.css"><div id="host"></div><script src="finance.js"></script>'); } if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'application/json' }); r.end(fs.readFileSync(f)); }).listen(0);
const port = srv.address().port;
const b = await chromium.launch(); const ctx = await kdbCfg(await b.newContext()); const pg = await ctx.newPage();
const errs = []; pg.on('pageerror', e => errs.push(e.message));
// Proof box: "Funds cleared" and "Record payment" carry the bank-feed proof; with payment_proof.enforce on, the fields are required. DRY RUN: network mocked.
const inv = (id, pend) => ({ id, number: 'Glen-1059', title: 'CO invoice', status: 'sent', kind: 'invoice', created_at: '2026-12-10T01:00:00Z', due_date: '2026-12-20', client: { name: 'Jaime', email: 'j@x.com' }, lines: [], payments: [], comments: [], attachments: [], events: [], totals: { total: 750, paid: 0, balance: 750 }, ...(pend ? { pending_payment: { amount: 750, note: 'Paid in the old system', date: '2026-12-05' } } : {}) });
let invs = [inv('i1', true), inv('i2', false)], enforce = true; const posts = [];
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
await ctx.route(/workers\.dev/, r => {
  const u = new URL(r.request().url()); if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
  const j = (o) => r.fulfill({ json: o, headers: cors });
  if (u.pathname === '/api/config') return j({ ok: true, user: { perms: {} }, can_approve: true, settings: { company: 'KDB', cost_types: [], payment_terms: [], default_markup_pct: 21.95, payment_proof: { required: true, enforce } } });
  if (u.pathname === '/api/job') return j({ ok: true, job: { id: 'zz-test', name: 'zz test', client: { name: 'Jaime' }, base: { imported: true }, draws: [] }, cos: [], pos: [], invoices: invs.slice(), rfis: [], rollup: { budget: [], pending: { pos: 0, bills: 0, cos: 0, invoices_draft: 0, rfis: 0 }, billing: { deposits_held: 0 }, price: { revised: 100000, base: 100000, co_approved: 0 }, cost: { projected: 50000, original: 50000 }, projected_profit: 50000 } });
  if (u.pathname === '/api/inv/act') { const d = JSON.parse(r.request().postData() || '{}'); posts.push(d); return j({ ok: true, invoice: inv(d.id, false) }); }
  return j({ ok: true, vendors: [], payments: [] });
});
await pg.goto(`http://localhost:${port}/`); await pg.waitForTimeout(500);
await pg.evaluate(() => window.BFFinance.mount(document.getElementById('host'), { api: 'https://kdb-finance.mekovacs22.workers.dev', key: 'k', job: { id: 'zz-test', name: 'zz test', client: 'Jaime' } })); await pg.waitForTimeout(1200);
const open = async (id) => { await pg.evaluate((id) => { const e = document.querySelector('[data-bf-open="inv:' + id + '"]'); if (e) e.click(); }, id); await pg.waitForSelector('form[data-bf-clear], form[data-bf-pay=payment]', { timeout: 10000 }).catch(() => {}); await pg.waitForTimeout(300); };
const tab = pg.locator('text=/^Invoices/').first(); if (await tab.count()) await tab.click().catch(() => {}); await pg.waitForTimeout(500);
const until = async (f, ms = 10000) => { const t = Date.now(); while (!f() && Date.now() - t < ms) await pg.waitForTimeout(100); };
const res = {};
await open('i1');
res.clearBox = await pg.locator('form[data-bf-clear] input[name=pdesc]').count();
res.clearRequired = await pg.locator('form[data-bf-clear] input[name=pdesc][required]').count();
pg.once('dialog', d => d.accept());
await pg.fill('form[data-bf-clear] input[name=pdesc]', 'BofA wire 12/5 Glenrose'); await pg.click('form[data-bf-clear] button[type=submit]'); await until(() => posts.some(p => p.action === 'confirm_payment'));
const c = posts.find(p => p.action === 'confirm_payment'); res.clearProof = c && c.proof && c.proof.description === 'BofA wire 12/5 Glenrose' && c.proof.amount === '750' && /^\d{4}-/.test(c.proof.date);
await open('i2');
res.payBox = await pg.locator('form[data-bf-pay=payment] input[name=pamount]').count();
res.payBlank = await pg.inputValue('form[data-bf-pay=payment] input[name=amount]') === '';   // 12/12: the row starts blank so Return cannot record the balance by accident
let asked = ''; pg.once('dialog', d => { asked = d.message(); d.accept(); });
await pg.fill('form[data-bf-pay=payment] input[name=amount]', '750'); await pg.fill('form[data-bf-pay=payment] input[name=pamount]', '750');
await pg.fill('form[data-bf-pay=payment] input[name=pdesc]', 'BofA deposit check 1042'); await pg.click('form[data-bf-pay=payment] button[type=submit]'); await until(() => posts.some(p => p.action === 'payment'));
const p = posts.find(x => x.action === 'payment'); res.payProof = p && p.proof && p.proof.description === 'BofA deposit check 1042';
res.asked = /as paid/.test(asked); console.log(res, errs);
await b.close(); srv.close();
if (res.clearBox !== 1 || res.clearRequired !== 1 || !res.clearProof || res.payBox !== 1 || !res.payBlank || !res.asked || !res.payProof || errs.length) { console.error('FAIL'); process.exit(1); }
console.log('OK');
