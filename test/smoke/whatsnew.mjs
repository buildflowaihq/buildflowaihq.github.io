// What's new: megaphone sits next to the bell, shows an unread dot, opens the list, clears after closing; role filter hides money entries from a PM.
// SHOTS=/dir saves screenshots (used for review).
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import http from 'http'; import fs from 'fs'; import path from 'path';
const root = process.cwd(), SHOTS = process.env.SHOTS;
const srv = http.createServer((q, r) => { let p = new URL(q.url, 'http://x').pathname; if (p === '/') p = '/app.html'; const f = path.join(root, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); }).listen(0);
await new Promise(r => srv.on('listening', r)); const port = srv.address().port;
const b = await chromium.launch(); let bad = 0;
async function run(role, vp, label) {
  const ctx = await b.newContext({ viewport: vp, isMobile: vp.width < 600 }); const pg = await ctx.newPage();
  await ctx.route(/workers\.dev|script\.google\.com|accounts\.google\.com/, r => r.fulfill({ status: 200, json: /auth\/me/.test(r.request().url()) ? { role, perms: {} } : {}, headers: { 'access-control-allow-origin': '*' } }));
  await pg.addInitScript(() => { try { localStorage.setItem('abf_k', 'bf_testtoken'); } catch (e) {} });
  console.log('run', role, label); await pg.goto(`http://localhost:${port}/app.html`); await pg.waitForSelector('#wnBtn', { state: 'attached', timeout: 15000 });
  await pg.evaluate(r => { window.__bfRole = r; }, role); await pg.reload(); await pg.waitForSelector('#wnBtn', { state: 'attached' }); await pg.evaluate(r => { window.__bfRole = r; }, role);
  await pg.waitForTimeout(1500);
  if (label === 'phone') {   // 12/19: What's new is desktop only; on the phone the megaphone is hidden (the bell stays)
    const vis = await pg.evaluate(() => { const w = document.getElementById('wnBtn'); return !!(w && w.offsetWidth); });
    console.log({ role, label, megaphoneVisibleOnPhone: vis }); if (vis) { console.error('FAIL megaphone must be hidden on the phone'); bad++; } await ctx.close(); return;
  }
  const dot = await pg.$('#wnBtn .bd'); const next = await pg.evaluate(() => { const w = document.getElementById('wnBtn'), bl = document.getElementById('bellBtn'); return !bl || w.previousElementSibling === bl; });
  const none = false; await pg.click('#wnBtn'); await pg.waitForSelector('#wnPanel .wi');
  const n = (await pg.$$('#wnPanel .wi')).length; if (SHOTS) await pg.screenshot({ path: `${SHOTS}/whatsnew-${label}-${role}.png` });
  await pg.click('#wnPanel [data-x=close]'); const dot2 = await pg.$('#wnBtn .bd');
  console.log({ role, label, dotBefore: !!dot, entries: n, dotAfterClose: !!dot2, nextToBell: next });
  const want = /^(pm|field)$/.test(role) ? 1 : 4;   // money entries are for owners/office only; the To-do entry is for everyone
  if (!dot || dot2 || !next || n !== want) { console.error('FAIL', role, label); bad++; }
  await ctx.close();
}
await run('owner', { width: 1280, height: 800 }, 'desktop'); await run('owner', { width: 390, height: 844 }, 'phone'); await run('office', { width: 1280, height: 800 }, 'desktop'); await run('pm', { width: 1280, height: 800 }, 'desktop');
// the three Start buttons open the blank form in place (never Ask BF text)
{ const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); const pg = await ctx.newPage();
  await ctx.route(/workers\.dev|script\.google\.com|accounts\.google\.com/, r => r.fulfill({ status: 200, json: /auth\/me/.test(r.request().url()) ? { role: 'owner', perms: {} } : {}, headers: { 'access-control-allow-origin': '*' } }));
  await pg.addInitScript(() => { try { localStorage.setItem('abf_k', 'bf_testtoken'); } catch (e) {} });
  for (const [i, want] of [[0, 'Save PO'], [1, 'Save draft'], [2, 'Create draft invoice']]) {
    await pg.goto(`http://localhost:${port}/app.html`); await pg.waitForSelector('#wnBtn', { state: 'attached' }); await pg.evaluate(() => { window.__bfRole = 'owner'; }); await pg.waitForTimeout(2500);
    await pg.click('#wnBtn'); await pg.waitForSelector(`#wnPanel .wg[data-i="${i}"]`); await pg.click(`#wnPanel .wg[data-i="${i}"]`); await pg.waitForTimeout(1200);
    const r = await pg.evaluate(() => ({ t: document.body.innerText, box: (document.querySelector('#f textarea') || {}).value || '' }));
    const ok = r.t.includes(want) && !r.box; console.log({ start: want, ok }); if (!ok) { console.error('FAIL start button', want); bad++; } }
  await ctx.close(); }
// the phone top bar must hold every control (tabs incl. the To-do badge, bell, view switch; What's new is desktop only since 12/19) at 375 and 390 wide, nothing clipped
for (const w of [375, 390]) {
  const ctx = await b.newContext({ viewport: { width: w, height: 800 }, isMobile: true }); const pg = await ctx.newPage();
  await ctx.route(/workers\.dev|script\.google\.com|accounts\.google\.com/, r => r.fulfill({ status: 200, json: /auth\/me/.test(r.request().url()) ? { role: 'owner', perms: {} } : {}, headers: { 'access-control-allow-origin': '*' } }));
  await pg.addInitScript(() => { try { localStorage.setItem('abf_k', 'bf_testtoken'); } catch (e) {} });
  await pg.goto(`http://localhost:${port}/app.html`); await pg.waitForSelector('#wnBtn', { state: 'attached' }); await pg.evaluate(() => { const c = document.getElementById('todoCount'); if (c) { c.hidden = false; c.textContent = '12'; } }); await pg.waitForTimeout(800);
  const r = await pg.evaluate(() => { const rc = e => e.getBoundingClientRect(), tabs = document.querySelector('.tabs'), t = rc(tabs), kids = [...document.querySelectorAll('.top > *')].filter(e => e.offsetWidth); const last = [...tabs.children].filter(e => e.offsetWidth).pop();
    return { tabsClip: last ? rc(last).right - t.right : 0, over: document.documentElement.scrollWidth - innerWidth, ids: kids.map(e => e.id || e.className), offscreen: kids.filter(e => rc(e).right > innerWidth || rc(e).left < 0).length, overlap: kids.some((e, i) => i && rc(kids[i - 1]).right > rc(e).left + 0.5) }; });
  console.log({ w, ...r }); if (r.tabsClip > 0.5 || r.over > 0 || r.offscreen || r.overlap || !r.ids.includes('bellBtn') || r.ids.includes('wnBtn')) { console.error('FAIL top bar at', w); bad++; }
  await ctx.close();
}
await b.close(); srv.close(); if (bad) process.exit(1); console.log('OK');
