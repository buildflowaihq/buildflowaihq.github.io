// Address move: the old shared address forwards to the company's own app address (reported by the chat service), carrying a signed-in person along with a one-use code, and an unused sign-in link untouched. Any failure leaves the old page working.
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'fs';
import { kdbCfg } from './kdb-cfg.mjs';
const html = fs.readFileSync('app.html', 'utf8'), b = await chromium.launch(); let bad = 0;
const OLD = 'https://buildflowaihq.github.io', NEW = 'https://app.example-client.test';
async function run(name, { cfg, handoff, token, path = '/app.html', expectUrl }) {
  const ctx = await kdbCfg(await b.newContext()); const pg = await ctx.newPage(); let handoffCalled = false;
  await ctx.route(/.*/, (r) => {
    const u = r.request().url(), h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
    if (u.startsWith(OLD + '/app.html')) return r.fulfill({ contentType: 'text/html', body: html });
    if (u.startsWith(NEW)) return r.fulfill({ contentType: 'text/html', body: '<html><body>new address</body></html>' });
    if (/auth\/config/.test(u)) return cfg === 'fail' ? r.abort() : r.fulfill({ json: cfg, headers: h });
    if (/auth\/handoff/.test(u)) { handoffCalled = true; return handoff === 'fail' ? r.fulfill({ status: 401, json: { error: 'x' }, headers: h }) : r.fulfill({ json: { code: 'CODE123' }, headers: h }); }
    if (u.startsWith(OLD)) return r.fulfill({ contentType: 'text/html', body: '<html></html>' });
    return r.fulfill({ status: 404, body: '', headers: h });
  });
  await pg.addInitScript((t) => { try { if (t && location.hostname === 'buildflowaihq.github.io') localStorage.setItem('abf_k', t); } catch (e) { } }, token || '');
  await pg.goto(OLD + path).catch(() => { }); await pg.waitForTimeout(1500);
  const url = pg.url(), ok = expectUrl ? url === expectUrl || url.startsWith(expectUrl) : url.startsWith(OLD);
  console.log(ok ? 'ok' : 'FAIL', name, '->', url.slice(0, 90)); if (!ok) bad++;
  await ctx.close(); return handoffCalled;
}
const tok = 'bf_' + 'a'.repeat(32);
await run('signed in: forwards with a one-use code', { cfg: { app_url: NEW + '/app.html' }, token: tok, expectUrl: NEW + '/app.html?login=CODE123' });
await run('keeps the rest of the link (job, screen)', { cfg: { app_url: NEW + '/app.html' }, token: tok, path: '/app.html?go=dash&job=abc', expectUrl: NEW + '/app.html?go=dash&job=abc&login=CODE123' });
await run('signed out: forwards plainly', { cfg: { app_url: NEW + '/app.html' }, expectUrl: NEW + '/app.html' });
await run('unused sign-in link goes along untouched', { cfg: { app_url: NEW + '/app.html' }, token: tok, path: '/app.html?login=OLDCODE', expectUrl: NEW + '/app.html?login=OLDCODE' });
await run('handoff refused: still forwards, person signs in once', { cfg: { app_url: NEW + '/app.html' }, token: tok, handoff: 'fail', expectUrl: NEW + '/app.html' });
await run('no new address set: page stays', { cfg: { app_url: '' }, token: tok });
await run('chat service down: page stays', { cfg: 'fail', token: tok });
await b.close(); if (bad) { console.log(bad, 'failed'); process.exit(1); } console.log('address move tests passed');
