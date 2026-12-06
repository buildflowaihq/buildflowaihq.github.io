// Re-opening the same job's Change Orders must fetch the latest list (a draft saved from Ask BF used to be missing until a full reload).
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import http from 'http'; import fs from 'fs'; import path from 'path';
import { kdbCfg } from './kdb-cfg.mjs';
const root = process.cwd();
const srv = http.createServer((q, r) => { let p = new URL(q.url, 'http://x').pathname; if (p === '/') p = '/finance-test.html'; const f = path.join(root, p); if (p === '/finance-test.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<!doctype html><link rel="stylesheet" href="finance.css"><div id="host"></div><script src="finance.js"></script>'); } if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'application/json' }); r.end(fs.readFileSync(f)); }).listen(0);
const port = srv.address().port;
const b = await chromium.launch(); const ctx = await kdbCfg(await b.newContext()); const pg = await ctx.newPage();
const errs = []; pg.on('pageerror', e => errs.push(e.message));
const co = (n, t) => ({ id: 'id' + n, number: 'Glen-000' + n, title: t, status: 'draft', created_at: '2026-12-04T01:52:00Z', totals: { builder: 800, price: 800 }, lines: [], comments: [], attachments: [] });
let cos = [co(7, 'Old one')]; let jobCalls = 0;
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
await ctx.route(/workers\.dev/, r => {
  const u = new URL(r.request().url()); if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
  const j = (o) => r.fulfill({ json: o, headers: cors });
  if (u.pathname === '/api/config') return j({ ok: true, user: { perms: {} }, can_approve: true, settings: { company: 'KDB', cost_types: [], payment_terms: [], default_markup_pct: 21.95 } });
  if (u.pathname === '/api/job') { jobCalls++; return j({ ok: true, job: { id: 'glenrose', name: '3501 Glenrose Ave.', client: { name: 'Jaime' }, base: { imported: true }, draws: [] }, cos: cos.slice(), pos: [], invoices: [], rfis: [], rollup: { budget: [], pending: { pos: 0, bills: 0, cos: 0, invoices_draft: 0, rfis: 0 }, billing: { deposits_held: 0 }, price: {} } }); }
  return j({ ok: true, vendors: [], payments: [] });
});
await pg.goto(`http://localhost:${port}/`); await pg.waitForTimeout(500);
const mount = () => pg.evaluate(() => window.BFFinance.mount(document.getElementById('host'), { api: 'https://kdb-finance.mekovacs22.workers.dev', key: 'k', job: { id: 'glenrose', name: '3501 Glenrose Ave.', client: 'Jaime' }, tab: 'co' }));
await mount(); await pg.waitForTimeout(1200);
const t1 = await pg.innerText('#host');
cos = [co(8, 'Pot filler rough plumbing'), co(7, 'Old one')];   // a new draft is saved elsewhere (Ask BF)
await mount(); await pg.waitForTimeout(1500);
const t2 = await pg.innerText('#host');
console.log({ first: t1.includes('Glen-0007'), hadNew: t1.includes('Glen-0008'), afterReopen: t2.includes('Glen-0008'), jobCalls, errs });
await b.close(); srv.close();
if (!t1.includes('Glen-0007') || t1.includes('Glen-0008') || !t2.includes('Glen-0008')) { console.error('FAIL'); process.exit(1); }
console.log('OK');
