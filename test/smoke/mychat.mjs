// Ask BF chats follow the person: a conversation saved on the server (by another device) shows up here, new messages are saved back, and New chat starts a new saved conversation. Dry run: the server is faked.
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { kdbCfg } from './kdb-cfg.mjs';
const file = process.argv[2] || 'app.html', root = process.cwd();
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\//, '') || 'app.html'); fs.readFile(f, (e, d) => { if (e) { s.statusCode = 404; s.end(); } else s.end(d); }); }).listen(0);
const base = 'http://localhost:' + srv.address().port, fails = []; const check = (ok, m) => { if (!ok) fails.push('FAIL ' + m); else console.log('ok  ', m); };
const KEY = 'bf_abcdefghijklmnopqrstuvwxyz123456';
const server = { cur: 'phone01', convs: { phone01: { id: 'phone01', at: '2026-12-05T20:00:00Z', updated: '2026-12-05T20:05:00Z', title: 'Started on my phone', hist: [{ role: 'user', text: 'Started on my phone' }, { role: 'assistant', text: 'Got it, this came from the phone.' }] } } }, posts = [], news = [];
const b = await chromium.launch({ args: ['--no-sandbox'] }); const p = await (await kdbCfg(await b.newContext({ viewport: { width: 1100, height: 800 } }))).newPage();
await p.addInitScript((k) => { localStorage.setItem('abf_k', k); localStorage.setItem('bf-ps', '0'); }, KEY);
await p.route('**/*', async (r) => { const u = new URL(r.request().url()), h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, j = (o) => r.fulfill({ status: 200, contentType: 'application/json', headers: h, body: JSON.stringify(o) });
  if (r.request().url().startsWith(base)) return r.continue(); if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
  if (u.pathname === '/api/mychat/new') { const id = 'new' + news.length; news.push(id); server.convs[id] = { id, at: 'x', updated: new Date().toISOString(), title: 'New chat', hist: [] }; server.cur = id; return j({ id, cur: id, convs: Object.values(server.convs).map(c => ({ id: c.id, title: c.title, updated: c.updated, n: c.hist.length })) }); }
  if (u.pathname === '/api/mychat' && r.request().method() === 'POST') { const b = JSON.parse(r.request().postData() || '{}'); posts.push(b); const id = b.id || 'dev1', now = new Date().toISOString(); server.convs[id] = { id, at: now, updated: now, title: (b.hist[0] || {}).text || 'x', hist: b.hist }; server.cur = id; return j({ ok: true, id, updated: now, convs: [] }); }
  if (u.pathname === '/api/mychat') { const id = u.searchParams.get('id') || server.cur, c = server.convs[id]; return j({ cur: server.cur, convs: Object.values(server.convs).map(c => ({ id: c.id, title: c.title, updated: c.updated, n: c.hist.length })), conv: c || null }); }
  if (u.pathname === '/api/chat') return r.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', headers: h, body: 'Hello! How can I help?\nSOURCES: general' });
  if (u.hostname.endsWith('workers.dev') || u.hostname === 'script.google.com') return j({}); return r.abort(); });
try {
  await p.goto(base + '/' + file); await p.waitForTimeout(1800);
  check(/this came from the phone/.test(await p.locator('#msgs').innerText()), 'a chat started on another device appears here');
  await p.fill('#what', 'And now a question from the desktop'); await p.click('#send'); await p.waitForFunction(() => /How can I help/.test(document.getElementById('msgs').innerText), null, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(2500);
  const last = posts[posts.length - 1];
  check(last && last.id === 'phone01' && last.hist.some(m => /question from the desktop/.test(m.text)) && last.hist.some(m => /came from the phone/.test(m.text)), 'new messages are saved back to the same conversation');
  await p.click('#newchat'); await p.waitForTimeout(800);
  check(news.length === 1 && (await p.locator('#msgs').innerText()).trim() === '', 'New chat starts a new saved conversation and clears the screen');
  await p.reload(); await p.waitForTimeout(1800);
  check((await p.locator('#msgs').innerText()).trim() === '', 'after reload the new (empty) conversation is the current one');
  await p.evaluate(() => { document.getElementById('chat').classList.add('talking'); }); await p.click('#plus'); await p.click('#oldchats'); await p.waitForTimeout(600);
  check(/Started on my phone/.test(await p.locator('.ideamod').innerText()), 'Earlier chats lists the saved conversation');
  await p.click('.ocrow'); await p.waitForTimeout(1000);
  check(/this came from the phone/.test(await p.locator('#msgs').innerText()), 'tapping an earlier chat reopens it');
} catch (e) { fails.push('FAIL crashed: ' + e.message); }
await b.close(); srv.close(); console.log(fails.length ? fails.join('\n') + '\nMYCHAT TEST FAILED' : 'MYCHAT TEST PASSED'); process.exit(fails.length ? 1 : 0);
