// "New chat" must be on screen (labeled, not just an icon) at phone width once a chat has started, and must clear the chat. Dry run: network mocked.
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const file = process.argv[2] || 'app.html', root = process.cwd();
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\//, '') || 'app.html'); fs.readFile(f, (e, d) => { if (e) { s.statusCode = 404; s.end(); } else s.end(d); }); }).listen(0);
const base = 'http://localhost:' + srv.address().port, fails = []; const check = (ok, m) => { if (!ok) fails.push('FAIL ' + m); else console.log('ok  ', m); };
const KEY = 'bf_abcdefghijklmnopqrstuvwxyz123456';
const b = await chromium.launch({ args: ['--no-sandbox'] });
for (const w of [320, 390, 430]) {
  const p = await (await b.newContext({ viewport: { width: w, height: 800 }, hasTouch: true, isMobile: true })).newPage();
  await p.addInitScript((k) => { localStorage.setItem('abf_k', k); localStorage.setItem('bf-ps', '0'); localStorage.setItem('abf_chat_' + k.slice(0, 6), JSON.stringify([{ role: 'user', text: 'hi' }, { role: 'assistant', text: 'hello' }])); }, KEY);
  await p.route('**/*', async (r) => { const u = r.request().url(), h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (u.startsWith(base)) return r.continue(); if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
    if (u.includes('workers.dev') || u.includes('script.google')) return r.fulfill({ status: 200, contentType: 'application/json', headers: h, body: '{}' }); return r.abort(); });
  try {
    await p.goto(base + '/' + file); await p.waitForTimeout(1500); await p.evaluate(() => { const b = document.querySelector('#psBar [data-ps="ask"]'); if (b) b.click(); }); await p.waitForTimeout(500);
    // Phone Ask BF screen (12/19 redesign): Clear chat lives in the top-left menu; elsewhere it stays the small link under the box. Either way it must be reachable and must clear.
    const phoneAsk = await p.evaluate(() => document.body.classList.contains('ps-ask') && document.body.classList.contains('ps-phone'));
    if (phoneAsk) {
      await p.click('#abfMenuBtn'); await p.waitForTimeout(200);
      const m = await p.evaluate(() => { const e = document.querySelector('#abfMenu [data-t="newchat"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { shown: r.width > 40 && r.left >= 0 && r.right <= innerWidth, text: e.textContent.trim() }; });
      check(m && m.shown && m.text === 'Clear chat', `Clear chat is in the phone menu at ${w}px wide once a chat has started`);
      await p.click('#abfMenu [data-t="newchat"]'); await p.waitForTimeout(300);
    } else {
      const v = await p.evaluate(() => { const e = document.getElementById('newchat'), r = e.getBoundingClientRect(), cs = getComputedStyle(e); return { shown: cs.display !== 'none' && r.width > 40 && r.left >= 0 && r.right <= innerWidth, text: e.textContent.trim() }; });
      check(v.shown && v.text === 'Clear chat', `Clear chat is visible at ${w}px wide once a chat has started`);
      await p.click('#newchat'); await p.waitForTimeout(300);
    }
    check(!(await p.evaluate(() => document.getElementById('chat').classList.contains('talking'))), `Clear chat clears the conversation at ${w}px`);
  } catch (e) { fails.push('FAIL crashed: ' + e.message); }
}
await b.close(); srv.close(); console.log(fails.length ? fails.join('\n') + '\nNEW CHAT TEST FAILED' : 'NEW CHAT TEST PASSED'); process.exit(fails.length ? 1 : 0);
