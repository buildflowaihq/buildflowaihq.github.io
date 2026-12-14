// Ask BF receipts for a field login: + > photo > (receipt?) > job named or asked, best guess first > one tap files a draft bill. DRY RUN (all network mocked).
// Also guards: a full-rights login (owner) still gets the normal site-photo flow, and nothing on screen shows an amount.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), KEY = 'smoketestkey0123456789abcdef';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/json' };
const srv = http.createServer((q, s) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(s); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
const fails = [], log = []; const check = (ok, w) => (ok ? log : fails).push((ok ? 'ok   ' : 'FAIL ') + w);
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const JOBS = [{ id: 'glen', name: '3501 Glenrose Ave' }, { id: 'loma', name: '320 W Loma Alta' }, { id: 'alam', name: '700 Alameda St' }];
const browser = await chromium.launch({ args: ['--no-sandbox'] });

async function run(role, scenario) {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } }), seen = { read: 0, upload: [], file: 0, guess: 0, screens: [] };
  await ctx.addInitScript(({ key }) => { try { localStorage.setItem('abf_k', key); localStorage.setItem('bf-ps', '0'); } catch (e) {} }, { key: KEY });
  const json = (route, o) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
  await ctx.route('**/*', async (route) => {
    const req = route.request(), u = new URL(req.url()); if (u.origin === base && u.pathname.endsWith('/phone-shell.json')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"enabled":false,"who":[]}' });
    if (u.origin === base) return route.continue();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (u.pathname === '/api/auth/me') return json(route, { ok: true, user: { name: 'Tony', email: 'tony@example.com', role, login_role: role }, role, login_role: role, name: 'Tony' });
    if (u.pathname === '/api/photo/guess') { seen.guess++; return json(route, { ok: true, job: '', via: '', candidates: [], jobs: scenario.jobs || JOBS, client_toggle: true, hints: scenario.hints || { named: '', schedule: [], gps: [] } }); }
    if (u.pathname === '/api/photo/file') { seen.file++; return json(route, { ok: true, filed: 1, shared: 0 }); }
    if (u.pathname === '/api/receipt/read') { seen.read++; return json(route, { ok: true, pending_id: 'p' + seen.read, vendor: 'Home Depot', read: true, looks_like_receipt: scenario.notReceipt ? false : true, suggestions: scenario.suggestions || [], jobs: scenario.jobs || JOBS }); }
    if (u.pathname === '/api/receipt/discard') { (seen.discard = seen.discard || []).push(JSON.parse(req.postData() || '{}').pending_id); return json(route, { ok: true }); }
    if (u.pathname === '/api/receipt/bills') { seen.bills = (seen.bills || 0) + 1; return json(route, { ok: true, bills: scenario.bills || [] }); }
    if (u.pathname === '/api/receipt/upload') { seen.upload.push(JSON.parse(req.postData() || '{}')); if (scenario.expired) return json(route, { ok: false, error: 'That receipt photo expired. Take it again.' }); return json(route, { ok: true, saved: true, already: !!(scenario.dupSecond && seen.upload.length === 2), note: 'Receipt saved. The office will check it.' }); }
    if (u.hostname === 'script.google.com' && req.method() === 'GET') return json(route, { ok: true, me: 'Tony', admin: false, items: [], s: {} });
    return json(route, { ok: false });
  });
  const page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}/app.html?k=${KEY}`, { waitUntil: 'load' }); await page.waitForTimeout(1500);
  return { ctx, page, seen, errors };
}
const bubbleText = (page) => page.locator('#msgs').innerText();
async function send(page, text) { await page.locator('#files').setInputFiles([{ name: 'r.png', mimeType: 'image/png', buffer: png }]); await page.waitForTimeout(300); if (text) await page.locator('#q, textarea').first().fill(text).catch(() => {}); await page.locator('#send').click(); }

// 1. field, no words: photo is read right away; best guess (receipt address) first; one tap files; no amounts
{
  const { ctx, page, seen, errors } = await run('field', { suggestions: [{ id: 'glen', name: '3501 Glenrose Ave', why: 'the receipt shows this job' }, { id: 'alam', name: '700 Alameda St', why: 'this store was billed here recently' }] });
  await send(page);
  await page.getByRole('button', { name: /3501 Glenrose Ave/ }).first().waitFor({ timeout: 8000 }); check(await page.getByRole('button', { name: 'Site photo' }).count() === 0, 'no receipt-or-site question first: the photo is read straight away so nothing is lost');
  check(seen.read === 1 && seen.file === 0 && seen.upload.length === 0, 'read once, kept on the server, nothing filed yet');
  const first = page.getByRole('button', { name: /3501 Glenrose Ave \(the receipt shows this job\)/ }); await first.waitFor({ timeout: 8000 });
  const txt = await bubbleText(page); check(/Which job is this Home Depot receipt for\? Best guess first/.test(txt), 'asks which job, best guess first: ' + txt.slice(-120));
  check(seen.upload.length === 0, 'nothing is filed until a job is tapped');
  check(!/\$\s?\d|amount|total|324/i.test(txt), 'no amounts on screen');
  await first.click(); await page.waitForFunction(() => /Saved the receipt on 3501 Glenrose Ave/.test(document.getElementById('msgs').innerText), null, { timeout: 8000 }).catch(() => {});
  check(seen.upload.length === 1 && seen.upload[0].job === 'glen' && seen.upload[0].pending_id === 'p1', 'one tap files the receipt on that job from the kept photo: ' + JSON.stringify(seen.upload));
  check(/Saved the receipt on 3501 Glenrose Ave\. The office will check it\./.test(await bubbleText(page)), 'plain confirmation');
  check(seen.file === 0, 'a receipt is never filed as a site photo');
  check(errors.length === 0, 'no page errors ' + errors.join('|')); await ctx.close();
}
// 2. words say receipt and name the job: no receipt/site question, the named job is the single offer; another job still reachable
{
  const { ctx, page, seen, errors } = await run('field', { hints: { named: 'loma', schedule: ['glen'], gps: ['alam'] }, suggestions: [{ id: 'glen', name: '3501 Glenrose Ave', why: 'x' }] });
  await send(page, 'receipt for Loma Alta');
  const named = page.getByRole('button', { name: /320 W Loma Alta \(you named it\)/ }); await named.waitFor({ timeout: 8000 });
  check(/File this Home Depot receipt on 320 W Loma Alta\?/.test(await bubbleText(page)), 'named job is offered first');
  check(await page.locator('#msgs select').count() >= 1, 'another job is still one pick away');
  check(await page.getByRole('button', { name: 'Site photo' }).count() === 0, 'no receipt/site question when the words say receipt');
  await named.click(); await page.waitForTimeout(800); check(seen.upload.length === 1 && seen.upload[0].job === 'loma', 'filed on the job named in the words');
  check(errors.length === 0, 'no page errors ' + errors.join('|')); await ctx.close();
}
// 3. the read says it is not a receipt: asked once; "Save as site photo" drops the kept photo and runs the site photo flow (no receipt draft); "It is a receipt" goes on to the job
{
  const { ctx, page, seen, errors } = await run('field', { notReceipt: true });
  await send(page); await page.getByRole('button', { name: 'Save as site photo' }).waitFor({ timeout: 8000 });
  check(/This does not look like a receipt\. Save it as a site photo\?/.test(await bubbleText(page)), 'plain question for a photo that is not a receipt');
  check(seen.upload.length === 0, 'nothing is filed while the question is open');
  await page.getByRole('button', { name: 'Save as site photo' }).click();
  await page.getByRole('button', { name: 'Client can see' }).first().waitFor({ timeout: 8000 }).catch(() => {});
  check(seen.upload.length === 0 && (seen.discard || []).join() === 'p1', 'site photo: the kept receipt photo is dropped, no receipt draft');
  check(errors.length === 0, 'no page errors ' + errors.join('|')); await ctx.close();
}
{
  const { ctx, page, seen, errors } = await run('field', { notReceipt: true });
  await send(page); await page.getByRole('button', { name: 'It is a receipt' }).click();
  await page.waitForFunction(() => /Which job is this Home Depot receipt for/.test(document.getElementById('msgs').innerText), null, { timeout: 8000 });
  check(seen.discard === undefined, 'saying it is a receipt keeps the photo and goes on to the job');
  check(errors.length === 0, 'no page errors ' + errors.join('|')); await ctx.close();
}
// 3b. two photos in a row, then the same photo again: each is its own receipt; a repeat is told it was already saved
{
  const { ctx, page, seen, errors } = await run('field', { dupSecond: true, suggestions: [{ id: 'glen', name: '3501 Glenrose Ave', why: 'the receipt shows this job' }] });
  await send(page); await page.getByRole('button', { name: /3501 Glenrose Ave/ }).first().click();
  await page.waitForFunction(() => /Saved the receipt on/.test(document.getElementById('msgs').innerText), null, { timeout: 8000 });
  await send(page); await page.waitForFunction(() => document.querySelectorAll('#msgs button').length > 0 && /Which job|File this/.test(document.getElementById('msgs').innerText.split('Saved the receipt')[1] || ''), null, { timeout: 8000 }).catch(() => {});
  await page.getByRole('button', { name: /3501 Glenrose Ave/ }).last().click();
  await page.waitForFunction(() => /already saved/.test(document.getElementById('msgs').innerText), null, { timeout: 8000 }).catch(() => {});
  check(seen.read === 2 && seen.upload.length === 2 && seen.upload[0].pending_id === 'p1' && seen.upload[1].pending_id === 'p2', 'two photos in a row are two separate receipts');
  check(/That receipt was already saved\. The office will check it\./.test(await bubbleText(page)), 'a repeat photo is told it was already saved');
  check(errors.length === 0, 'no page errors ' + errors.join('|')); await ctx.close();
}
// 3c. two photos on a job with open bills: each photo is asked on its own; the bill taken for photo 1 is not offered again for photo 2
{
  const bills = [{ id: 'b1', vendor: 'Home Depot', title: 'Studs', bill_date: '2026-12-10', number: 'BILL-0001' }, { id: 'b2', vendor: 'Lowes', title: 'Paint', bill_date: '2026-12-09', number: 'BILL-0002' }];
  const { ctx, page, seen, errors } = await run('field', { bills, suggestions: [{ id: 'glen', name: '3501 Glenrose Ave', why: 'x' }] });
  await page.locator('#files').setInputFiles([{ name: 'a.png', mimeType: 'image/png', buffer: png }, { name: 'b.png', mimeType: 'image/png', buffer: Buffer.concat([png, Buffer.from('x')]) }]); await page.waitForTimeout(300); await page.locator('#f').evaluate((f) => f.requestSubmit());
  await page.getByRole('button', { name: /3501 Glenrose Ave/ }).first().click();
  await page.getByRole('button', { name: /Add to Home Depot/ }).waitFor({ timeout: 8000 }); check(/Photo 1 of 2/.test(await bubbleText(page)), 'photo 1 of 2 is asked on its own');
  await page.getByRole('button', { name: /Add to Home Depot/ }).click();
  await page.getByRole('button', { name: 'New bill' }).waitFor({ timeout: 8000 }); const t = await bubbleText(page);
  check(/Photo 2 of 2/.test(t) && (await page.getByRole('button', { name: /Add to Home Depot/ }).count()) === 0 && (await page.getByRole('button', { name: /Add to Lowes/ }).count()) === 1, 'photo 2 is asked on its own and the bill already taken is not offered again');
  await page.getByRole('button', { name: 'New bill' }).click(); await page.waitForFunction(() => /Saved 2 receipts/.test(document.getElementById('msgs').innerText), null, { timeout: 8000 }).catch(() => {});
  check(seen.upload.length === 2 && seen.upload[0].bill_id === 'b1' && !seen.upload[1].bill_id, 'photo 1 attached to the bill, photo 2 a new bill: ' + JSON.stringify(seen.upload));
  check(/1 added to existing bills, 1 as new bills/.test(await bubbleText(page)), 'plain summary');
  check(errors.length === 0, 'no page errors ' + errors.join('|')); await ctx.close();
}
// 4. owner: unchanged (site photo flow straight away, no question)
{
  const { ctx, page, seen, errors } = await run('owner', {});
  await send(page); await page.waitForTimeout(2500);
  check(await page.getByRole('button', { name: 'Receipt', exact: true }).count() === 0 && seen.read === 0, 'owner is not asked and no receipt is read');
  check(errors.length === 0, 'no page errors ' + errors.join('|')); await ctx.close();
}
// 5. the kept photo expired: say so plainly and stop offering job buttons that cannot work
{
  const { ctx, page, seen, errors } = await run('field', { expired: true, suggestions: [{ id: 'glen', name: '3501 Glenrose Ave', why: 'x' }] });
  await send(page, 'receipt'); const b = page.getByRole('button', { name: /3501 Glenrose Ave/ }); await b.waitFor({ timeout: 8000 }); await b.click();
  await page.waitForFunction(() => /expired before it was saved/.test(document.getElementById('msgs').innerText), null, { timeout: 8000 }).catch(() => {});
  check(/Take the photo again/.test(await bubbleText(page)) && await page.getByRole('button', { name: /3501 Glenrose Ave/ }).count() === 0, 'expired photo: plain message, no dead buttons');
  check(errors.length === 0, 'no page errors ' + errors.join('|')); await ctx.close();
}
// 6. an open bill from the same vendor exists: offer it (BT: crew attaches to the office's bill); one tap attaches, no new bill; "New bill" still possible
{
  const { ctx, page, seen, errors } = await run('field', { suggestions: [{ id: 'glen', name: '3501 Glenrose Ave', why: 'x' }], bills: [{ id: 'b1', number: 'BILL-0001', vendor: 'Home Depot', title: 'Insulation', bill_date: '2026-12-09', match: true }, { id: 'b2', number: 'BILL-0002', vendor: 'Home Depot', title: 'Insulation', bill_date: '2026-12-09', match: true }, { id: 'b3', number: 'BILL-0003', vendor: 'Home Depot', title: 'Studs', bill_date: '2026-12-10', match: true }] });
  await send(page, 'receipt'); const b = page.getByRole('button', { name: /3501 Glenrose Ave/ }); await b.waitFor({ timeout: 8000 }); await b.click();
  const a = page.getByRole('button', { name: /Add to Home Depot.*Insulation/ }); await a.waitFor({ timeout: 8000 });
  check(await page.getByRole('button', { name: 'New bill' }).count() === 1 && !/\$|amount/i.test(await bubbleText(page)), 'existing bill offered with a New bill choice, no amounts');
  const labels = await page.locator('#msgs button').allInnerTexts(), uniq = new Set(labels);
  check(labels.length === uniq.size && labels.filter((l) => /^Add to/.test(l)).length === 2 && labels.some((l) => /BILL-0001/.test(l)), 'no two choices read the same (identical bills collapse to one): ' + labels.join(' | '));
  await a.click(); await page.waitForFunction(() => /Added the receipt to the bill/.test(document.getElementById('msgs').innerText), null, { timeout: 8000 }).catch(() => {});
  check(seen.upload.length === 1 && seen.upload[0].bill_id === 'b1', 'attached to the chosen bill');
  check(errors.length === 0, 'no page errors ' + errors.join('|')); await ctx.close();
}
// 7. two jobs with the same name: the choices still read differently
{
  const { ctx, page, errors } = await run('field', { jobs: [{ id: 'glen', name: '3501 Glenrose Ave' }, { id: 'glen2', name: '3501 Glenrose Ave' }], suggestions: [{ id: 'glen', name: '3501 Glenrose Ave', why: 'x' }, { id: 'glen2', name: '3501 Glenrose Ave', why: 'y' }] });
  await send(page, 'receipt'); await page.getByRole('button', { name: /3501 Glenrose Ave/ }).first().waitFor({ timeout: 8000 });
  const labels = await page.locator('#msgs button').allInnerTexts();
  check(labels.length >= 2 && labels.length === new Set(labels).size, 'same-named jobs are told apart: ' + labels.join(' | '));
  check(errors.length === 0, 'no page errors ' + errors.join('|')); await ctx.close();
}
// 8. camera tap: the file input is clicked inside the tap (no delay before it); if no photo comes back the person is told the other way
{
  const { ctx, page, errors } = await run('field', {});
  await page.evaluate(() => { window.__camClicks = 0; const c = document.getElementById('cam'); c.addEventListener('click', (e) => { window.__camClicks++; e.preventDefault(); }); });
  await page.locator('#plus').click(); await page.locator('#camBtn').click();
  check(await page.evaluate(() => window.__camClicks) === 1, 'Take photo opens the camera input in the same tap');
  await page.waitForFunction(() => /camera did not open/.test(document.getElementById('hint').textContent), null, { timeout: 6000 }).catch(() => {});
  check(/Photos or files/.test(await page.locator('#hint').innerText()), 'no photo back: the person is told to use Photos or files');
  check(errors.length === 0, 'no page errors ' + errors.join('|')); await ctx.close();
}
// 9. camera files are all called image.jpg: each gets its own readable name; real names are kept
{
  const { ctx, page, errors } = await run('field', {});
  const names = await page.evaluate(() => [new File(['a'], 'image.jpg', { type: 'image/jpeg' }), new File(['b'], 'image.jpg', { type: 'image/jpeg' }), new File(['c'], 'Kitchen wall.jpg', { type: 'image/jpeg' })].map((f) => window.bfNiceName(f)));
  check(new Set(names).size === 3 && /^Photo \d{4}-\d{2}-\d{2} \d{6}-\d+\.jpg$/.test(names[0]) && names[2] === 'Kitchen wall.jpg', 'camera photos get unique readable names, real names kept: ' + names.join(' | '));
  check(errors.length === 0, 'no page errors ' + errors.join('|')); await ctx.close();
}
// 10. iPhone browser, field login: Add to Home Screen card (already in the app) shows, dismissible, not shown again; iOS Chrome gets the keyboard padding class
{
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 800 }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0 Mobile/15E148 Safari/604.1' });
  await ctx2.addInitScript(({ key }) => { try { localStorage.setItem('abf_k', key); localStorage.setItem('bf-ps', '0'); } catch (e) {} }, { key: KEY });
  await ctx2.route('**/*', async (route) => { const u = new URL(route.request().url()); if (u.origin === base) return route.continue(); const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }; if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors }); if (u.pathname === '/api/auth/me') return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ ok: true, user: { name: 'Tony', role: 'field', login_role: 'field' }, role: 'field', login_role: 'field', name: 'Tony' }) }); return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ ok: false }) }); });
  const pg = await ctx2.newPage(); await pg.goto(`${base}/app.html?k=${KEY}`, { waitUntil: 'load' }); await pg.waitForTimeout(3500);
  check(await pg.locator('#a2hs').isVisible() && /Add to Home Screen/.test(await pg.locator('#a2hs').innerText()), 'iPhone browser (Chrome) sees the existing Add to Home Screen card with steps');
  check(await pg.evaluate(() => document.body.classList.contains('crios')), 'iOS Chrome is detected for the keyboard padding');
  await pg.locator('#a2hsSkip').click(); await pg.reload({ waitUntil: 'load' }); await pg.waitForTimeout(3000);
  check(!(await pg.locator('#a2hs').isVisible()), 'card dismissed stays dismissed'); await ctx2.close();
}
await browser.close(); srv.close(); console.log(log.join('\n') + (fails.length ? '\n' + fails.join('\n') : '')); process.exit(fails.length ? 1 : 0);
