// The change order draft card in Ask BF has separate labeled Item / Your cost / Client price boxes, and Save draft sends them as lines.
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import http from 'http'; import fs from 'fs'; import path from 'path';
const root = process.cwd();
const srv = http.createServer((q, r) => { let p = new URL(q.url, 'http://x').pathname; if (p === '/') p = '/app.html'; const f = path.join(root, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : f.endsWith('.json') ? 'application/json' : 'text/html' }); r.end(fs.readFileSync(f)); }).listen(0);
const port = srv.address().port, KEY = 'bf_0123456789abcdef0123456789abcdef';
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
const card = { type: 'changeorder', job: 'glenrose', jobName: '3501 Glenrose Ave.', title: 'Pot filler rough plumbing', description: 'Add rough plumbing for a pot filler', lines: [{ desc: 'Rough plumbing for pot filler', price: 0, cost: 800 }], days_impact: 0 };
await ctx.addInitScript(([k, c]) => { localStorage.setItem('abf_k', k); localStorage.setItem('bf-ps', '0'); localStorage.setItem('abf_chat_' + k.slice(0, 6), JSON.stringify([{ role: 'user', text: 'make a change order' }, { role: 'assistant', text: 'Here is the draft.', card: c }])); }, [KEY, card]);
const pg = await ctx.newPage(); let saved = null; const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
await ctx.route(/workers\.dev|script\.google\.com|accounts\.google\.com/, r => {
  const q = r.request(), u = q.url();
  if (/api\/co\/save/.test(u)) { saved = JSON.parse(q.postData() || '{}'); return r.fulfill({ json: { ok: true, co: { number: 'Glen-0007' } }, headers: cors }); }
  if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
  if (/auth\/me/.test(u)) return r.fulfill({ json: { role: 'owner', name: 'Kyle' }, headers: cors });
  return r.fulfill({ status: 200, json: {}, headers: cors });
});
pg.on('request', q => { if (/workers.dev|google/.test(q.url())) console.log('REQ', q.method(), q.url().slice(-50)); }); pg.on('pageerror', e => console.log('PAGEERR', e.message));
await pg.goto(`http://localhost:${port}/app.html`); await pg.waitForTimeout(2500); await pg.evaluate(() => { const b = document.querySelector('#psBar [data-ps="ask"]'); if (b) b.click(); }); await pg.waitForTimeout(500);
const heads = await pg.$$eval('.bfc-clh span', els => els.map(e => e.textContent));
const hasCost = heads.includes('Your cost $') && heads.includes('Client price $') && heads.includes('Item');
const inputs = await pg.$$('.bfc-clr [data-c="c"]');
console.log({ hasCost, costBoxes: inputs.length, cost: inputs[0] ? await inputs[0].inputValue() : null });
if (inputs[0]) await inputs[0].fill('950');
await pg.screenshot({ path: '/tmp/cocard.png' });
await pg.click('[data-go]'); await pg.waitForTimeout(1500); await pg.screenshot({ path: '/tmp/cocard2.png' }); console.log('ERR:', await pg.$$eval('.bfc-bad', e => e.map(x => x.textContent)));
console.log(JSON.stringify(saved && saved.lines));
await b.close(); srv.close();
const ok = hasCost && saved && saved.lines && saved.lines[0].unit_cost === 950 && !saved.lines[0].price_override;
if (!ok) { console.error('FAIL'); process.exit(1); }
console.log('OK');
