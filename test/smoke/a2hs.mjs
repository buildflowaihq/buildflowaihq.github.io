// Home Screen nudge: shows once on iPhone Safari (not standalone), hides after "Got it", never in the Home Screen app, never on desktop. Manifest has scope + start_url.
import { createRequire } from 'module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
import fs from 'fs';
import { kdbCfg } from './kdb-cfg.mjs';
const html = fs.readFileSync('app.html', 'utf8'), b = await chromium.launch(); let bad = 0;
const U = 'https://app.example-client.test';
const mf = JSON.parse(fs.readFileSync('manifest.webmanifest', 'utf8'));
const mok = mf.display === 'standalone' && mf.start_url === '/app.html' && mf.scope === '/'; console.log(mok ? 'ok' : 'FAIL', 'manifest standalone + scope + start_url'); if (!mok) bad++;
async function run(name, { ios = true, standalone = false, skip = false, want, shot }) {
  const ctx = await kdbCfg(await b.newContext(ios ? { ...devices['iPhone 14'], deviceScaleFactor: 2 } : { viewport: { width: 1200, height: 800 } })); const pg = await ctx.newPage();
  await ctx.route(/.*/, (r) => { const u = r.request().url(), h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
    if (u.startsWith(U + '/app.html')) return r.fulfill({ contentType: 'text/html', body: html });
    return r.fulfill({ status: 404, body: '', headers: h }); });
  await pg.addInitScript(([s, sk]) => { try { localStorage.setItem('abf_k', 'bf_' + 'a'.repeat(32)); if (sk) localStorage.setItem('abf_a2hs_skip', '1'); if (s) Object.defineProperty(navigator, 'standalone', { value: true }); } catch (e) { } }, [standalone, skip]);
  await pg.goto(U + '/app.html'); await pg.waitForTimeout(800);
  const vis = await pg.evaluate(() => { const c = document.getElementById('a2hs'); return !!c && !c.hidden; });
  console.log(vis === want ? 'ok' : 'FAIL', name); if (vis !== want) bad++;
  if (shot && vis) { await pg.screenshot({ path: shot }); await pg.click('#a2hsSkip'); await pg.reload(); await pg.waitForTimeout(600);
    const v2 = await pg.evaluate(() => !document.getElementById('a2hs').hidden); console.log(!v2 ? 'ok' : 'FAIL', 'hidden after Got it, stays hidden on reload'); if (v2) bad++; }
  await ctx.close();
}
await run('iPhone Safari: nudge shows', { want: true, shot: process.env.SHOT });
await run('Home Screen app: no nudge', { standalone: true, want: false });
await run('already dismissed: no nudge', { skip: true, want: false });
await run('desktop: no nudge', { ios: false, want: false });
await b.close(); if (bad) { console.log(bad, 'failed'); process.exit(1); } console.log('a2hs tests passed');
