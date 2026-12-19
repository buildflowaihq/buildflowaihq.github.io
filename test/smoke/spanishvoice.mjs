// Spanish spoken into the Ask mic: the box gets the English, the person sees their own words, and the Ask request carries lang + original. Dry run: recorder, level meter and server are faked.
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const file = process.argv[2] || 'app.html', root = process.cwd();
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\//, '') || 'app.html'); fs.readFile(f, (e, d) => { if (e) { s.statusCode = 404; s.end(); } else s.end(d); }); }).listen(0);
const base = 'http://localhost:' + srv.address().port, fails = []; const check = (ok, m) => { if (!ok) fails.push('FAIL ' + m); else console.log('ok  ', m); };
const b = await chromium.launch({ args: ['--no-sandbox'] }); const p = await (await b.newContext({ viewport: { width: 390, height: 800 } })).newPage();
await p.addInitScript(() => { window.__loud = false; window.__stopped = 0; window.SpeechRecognition = window.webkitSpeechRecognition = undefined; localStorage.setItem('abf_k', 'bf_abcdefghijklmnopqrstuvwxyz123456');
  navigator.mediaDevices.getUserMedia = async () => ({ getTracks: () => [{ stop() { window.__stopped++; } }] });
  window.AudioContext = class { constructor() { this.state = 'running'; } resume() { } close() { } createMediaStreamSource() { return { connect() { } }; } createAnalyser() { return { fftSize: 512, getByteTimeDomainData(a) { a.fill(window.__loud ? 200 : 128); } }; } };
  window.MediaRecorder = class { static isTypeSupported(t) { return t === 'audio/mp4'; } constructor() { this.state = 'inactive'; this.mimeType = 'audio/mp4'; } start() { this.state = 'recording'; } stop() { this.state = 'inactive'; this.ondataavailable && this.ondataavailable({ data: new Blob([new Uint8Array(4000)], { type: 'audio/mp4' }), size: 4000 }); setTimeout(() => this.onstop && this.onstop(), 0); } }; });
let n = 0; let chatBody = null;
await p.route('**/*', async (r) => { const u = r.request().url(), h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  if (u.startsWith(base)) return r.continue(); if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
  if (u.includes('/api/transcribe')) return r.fulfill({ status: 200, contentType: 'application/json', headers: h, body: JSON.stringify({ text: 'Move the framing to Tuesday.', lang: 'es', original: 'Mueve la estructura al martes.' }) });
  if (u.includes('/api/chat') && r.request().method() === 'POST') { chatBody = JSON.parse(r.request().postData() || '{}'); return r.fulfill({ status: 200, contentType: 'text/plain', headers: h, body: 'Listo.\nSOURCES: general' }); }
  if (u.includes('workers.dev') || u.includes('script.google')) return r.fulfill({ status: 200, contentType: 'application/json', headers: h, body: '{}' }); return r.abort(); });
try {
  await p.goto(base + '/' + file); await p.waitForTimeout(1200); await p.evaluate(() => { const b = document.querySelector('#psBar [data-ps="ask"]'); if (b) b.click(); }); await p.waitForTimeout(500); await p.click('#mic'); await p.waitForTimeout(200);
  await p.evaluate(() => { window.__loud = true; }); await p.waitForTimeout(1500); await p.evaluate(() => { window.__loud = false; }); await p.waitForTimeout(1500);
  check((await p.inputValue('#what')) === 'Move the framing to Tuesday.', 'the box gets the English');
  check(/Mueve la estructura al martes/.test(await p.textContent('#hint')), 'the person sees their own Spanish words');
  await p.click('#mic'); await p.waitForTimeout(500);
  await p.click('#send'); await p.waitForTimeout(1500);
  check(chatBody && chatBody.lang === 'es' && /^Mueve la estructura al martes\./.test(chatBody.original) && /Move the framing/.test(chatBody.messages[chatBody.messages.length - 1].text), 'Ask gets the English text plus lang and the original');
} catch (e) { fails.push('FAIL crashed: ' + e.message); }
await b.close(); srv.close(); console.log(fails.length ? fails.join('\n') + '\nSPANISH VOICE TEST FAILED' : 'SPANISH VOICE TEST PASSED'); process.exit(fails.length ? 1 : 0);
