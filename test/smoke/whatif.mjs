// What-if costs on the Job Costing screen: a box per cost code, a second profit strip, saving posts to whatif/save and never touches real totals. All network mocked.
// Run: node test/smoke/whatif.mjs   (from the repo root; needs playwright + chromium)
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import http from 'http'; import fs from 'fs'; import path from 'path';
import { kdbCfg } from './kdb-cfg.mjs';
const root = process.cwd();
const srv = http.createServer((q, r) => { let p = new URL(q.url, 'http://x').pathname; if (p === '/') p = '/finance-test.html'; const f = path.join(root, p); if (p === '/finance-test.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<!doctype html><link rel="stylesheet" href="finance.css"><div id="host"></div><script src="finance.js"></script>'); } if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'text/plain' }); r.end(fs.readFileSync(f)); }).listen(0);
await new Promise((r) => srv.on('listening', r)); const port = srv.address().port;
const b = await chromium.launch(); const ctx = await kdbCfg(await b.newContext()); const pg = await ctx.newPage();
const fails = [], errs = []; const check = (ok, w) => { if (!ok) fails.push(w); }; pg.on('pageerror', (e) => errs.push(e.message));
const line = (code, cat, orig, proj, w) => ({ code, category: cat, original: orig, co: 0, revised: orig, pending: 0, committed: proj, actual: 0, projected: proj, to_complete: proj, whatif: w == null ? null : w, projected_whatif: w == null ? proj : Math.max(w, 0) });
let wi = null, posted = [];
const roll = () => { const f = line('200 - Framing', 'Framing', 30000, 30000, wi), d = line('100 - Demo', 'Demolition', 20000, 20000, null); const b = [d, f], pc = b.reduce((a, x) => a + x.projected_whatif, 0);
  return { budget: b, pending: { pos: 0, bills: 0, cos: 0, invoices_draft: 0, rfis: 0 }, billing: { deposits_held: 0 }, price: { revised: 100000, base: 100000, co_approved: 0 }, cost: { projected: 50000, original: 50000 }, projected_profit: 50000, whatif: { count: wi == null ? 0 : 1, projected_cost: pc, projected_profit: 100000 - pc } }; };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
await ctx.route(/workers\.dev/, (r) => {
  const u = new URL(r.request().url()); if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
  const j = (o) => r.fulfill({ json: o, headers: cors });
  if (u.pathname === '/api/config') return j({ ok: true, user: { perms: {} }, can_approve: false, can_whatif: true, switches: { whatif: true, money_gate: true, budget_report: 'admin', can_edit: true }, settings: { company: 'KDB', cost_types: [], payment_terms: [], default_markup_pct: 21.95 } });
  if (u.pathname === '/api/removed/list') return j({ ok: true, removed: [{ key: 'removed:rec:zz:bill:1', kind: 'bill', number: 'BILL-1', title: 'Old bill', removed_by: 'Kyle' }] });
  if (u.pathname === '/api/removed/restore') { posted.push({ restore: JSON.parse(r.request().postData() || '{}') }); return j({ ok: true }); }
  if (u.pathname === '/api/cfg/switches') { posted.push({ sw: JSON.parse(r.request().postData() || '{}') }); return j({ ok: true, changes: ['what-if cost off'], switches: {} }); }
  if (u.pathname === '/api/whatif/save') { const b = JSON.parse(r.request().postData() || '{}'); posted.push(b); wi = b.amount == null ? null : b.amount; return j({ ok: true }); }
  if (u.pathname === '/api/job') return j({ ok: true, job: { id: 'zz', name: 'ZZ', client: { name: 'Test' }, base: { imported: true }, draws: [], estimate: { lines: [{ group: 'Framing', title: 'Wall framing', code: '200 - Framing', desc: 'Studs', qty: 2, unit: 'ea', cost_type: 'Allowance', unit_cost: 10000, cost: 20000 }, { group: 'Framing', title: 'Headers', code: '200 - Framing', desc: '', qty: 1, unit: 'ls', cost_type: '', unit_cost: 10000, cost: 10000 }] } }, cos: [], pos: [], invoices: [], rfis: [], rollup: roll() });
  return j({ ok: true, vendors: [], payments: [] });
});
await pg.goto(`http://localhost:${port}/`); await pg.waitForTimeout(400);
await pg.evaluate(() => window.BFFinance.mount(document.getElementById('host'), { api: 'https://kdb-finance.mekovacs22.workers.dev', key: 'k', job: { id: 'zz', name: 'ZZ', client: 'Test' }, tab: 'jcb' })); await pg.waitForTimeout(1200);
await pg.getByRole('button', { name: /Job costing budget/ }).first().click().catch(() => {}); await pg.waitForTimeout(800);
check((await pg.locator('input[data-bf-wi="200 - Framing"]').first().count()) >= 1 && (await pg.locator('input[data-bf-wi="100 - Demo"]').count()) >= 1, 'one what-if box per cost code');
check((await pg.locator('.bf-wistrip').count()) === 0, 'no what-if strip until one is set');
await pg.locator('input[data-bf-wi="200 - Framing"]').first().fill('40000'); await pg.locator('input[data-bf-wi="200 - Framing"]').first().blur(); await pg.waitForTimeout(1500);
check(posted.length === 1 && posted[0].code === '200 - Framing' && posted[0].amount === 40000 && posted[0].job === 'zz', 'typing a what-if posts it to whatif/save');
check((await pg.locator('.bf-wistrip').count()) >= 1 && /What-if projected profit/.test(await pg.locator('.bf-wistrip').first().innerText()) && /\$40,000|\$60,000/.test(await pg.locator('.bf-wistrip').first().innerText()), 'a second "What-if projected profit" strip appears');
check((await pg.locator('button[data-bf-est="200 - Framing"]').count()) === 1 && (await pg.locator('button[data-bf-est="100 - Demo"]').count()) === 0, 'only cost codes with estimate items get an arrow');
await pg.locator('button[data-bf-est="200 - Framing"]').click(); await pg.waitForTimeout(200);
check(/Wall framing/.test(await pg.locator('.bf-esttbl').first().innerText()) && /Allowance/.test(await pg.locator('.bf-esttbl').first().innerText()) && /\$30,000/.test(await pg.locator('.bf-esttbl').first().innerText()), 'arrow opens the original estimate items with allowance and total');
const real = await pg.locator('.bf-istrip').first().innerText(); check(/Projected profit/.test(real) && /\$50,000/.test(real), 'the real Projected profit strip is unchanged');
await pg.locator('input[data-bf-wi="200 - Framing"]').first().fill(''); await pg.locator('input[data-bf-wi="200 - Framing"]').first().blur(); await pg.waitForTimeout(1200);
check(posted.length === 2 && posted[1].amount === null && (await pg.locator('.bf-wistrip').count()) === 0, 'clearing the box removes the what-if');
check(errs.length === 0, 'no page errors ' + errs.join('|'));
await pg.evaluate(() => window.BFFinance.mount(document.getElementById('host'), { api: 'https://kdb-finance.mekovacs22.workers.dev', key: 'k', job: { id: 'zz', name: 'ZZ', client: 'Test' }, tab: 'inv' })); await pg.waitForTimeout(800);
await pg.getByText('Feature switches').first().click().catch(() => {}); await pg.waitForTimeout(300);
check((await pg.locator('input[data-bf-sw="whatif"]').count()) === 1 && (await pg.locator('input[data-bf-sw="money_gate"]').count()) === 1, 'owner sees the feature switches');
posted.length = 0; await pg.locator('input[data-bf-sw="whatif"]').click(); await pg.waitForTimeout(600);
check(posted.some((x) => x.sw && x.sw.whatif === false), 'flipping the what-if switch posts cfg/switches');
await pg.evaluate(() => { const d = document.querySelector('.bf-sw'); if (d) d.open = true; }); await pg.locator('button[data-bf-rm="list"]').click(); await pg.waitForTimeout(500);
check(/Old bill/.test(await pg.locator('[data-bf-rmbox]').innerText()), 'removed items list shows the record');
posted.length = 0; await pg.getByRole('button', { name: 'Restore', exact: true }).first().click(); await pg.waitForTimeout(500);
check(posted.some((x) => x.restore && x.restore.key === 'removed:rec:zz:bill:1'), 'Restore posts removed/restore');
await b.close(); srv.close();
if (fails.length) { console.error('FAIL\n' + fails.join('\n')); process.exit(1); } console.log('WHATIF UI TEST PASSED');
