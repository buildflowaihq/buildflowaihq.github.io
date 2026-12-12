// THE APP GUARD: one command before any merge. node test/guard.mjs   (needs: npm i --no-save playwright@1.49.1 && npx playwright install chromium)
//  1. no keys/tokens in this PUBLIC repo   2. every unit test   3. every smoke test.
// Smoke tests listed in .github/workflows/preview-smoke.yml are REQUIRED. Smoke tests that exist but are not in that list are ADVISORY: they run and are
// reported, and the day one passes cleanly it should be added to preview-smoke.yml so it blocks. Nothing is skipped silently.
// Also: the engine repo's guard checks that every /api address this app calls is answered by an engine route.
import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
let fail = 0; const row = (s, n, d = '') => { console.log(`${s.padEnd(5)} ${n}${d ? ' - ' + d : ''}`); if (s === 'FAIL') fail++; };
const run = (cmd, args) => spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', timeout: 240000 });
const tail = (r) => String(r.stderr + r.stdout).trim().split('\n').slice(-4).join(' | ').slice(0, 300);
// 1. secrets (public repo)
const pats = [/sk-[A-Za-z0-9]{20,}/, /AIza[0-9A-Za-z_-]{35}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /xox[bp]-[0-9A-Za-z-]{10,}/, /ghp_[A-Za-z0-9]{30,}/, /github_pat_[A-Za-z0-9_]{30,}/];
const files = spawnSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).stdout.split('\n').filter((f) => f && !/\.(png|jpe?g|pdf|woff2?|ico|m4a|webp|svg)$/.test(f));
const hits = files.filter((f) => { try { const t = fs.readFileSync(path.join(ROOT, f), 'utf8'); return pats.some((p) => p.test(t)); } catch { return false; } });
row(hits.length ? 'FAIL' : 'PASS', 'no keys or tokens in this public repo', hits.join(', ') || `${files.length} files scanned`);
// 2. unit tests
const units = fs.readdirSync(path.join(ROOT, 'test/unit')).filter((f) => /\.test\.js$/.test(f)).sort();
for (const u of units) { const r = run('node', ['--test', 'test/unit/' + u]); row(r.status === 0 ? 'PASS' : 'FAIL', 'unit ' + u, r.status === 0 ? '' : tail(r)); }
// 3. smoke tests
const wf = fs.existsSync(path.join(ROOT, '.github/workflows/preview-smoke.yml')) ? fs.readFileSync(path.join(ROOT, '.github/workflows/preview-smoke.yml'), 'utf8') : '';
const required = new Map([...wf.matchAll(/node (test\/smoke\/[A-Za-z0-9_.-]+\.mjs)(?: (\S+))?/g)].map((m) => [m[1], m[2] ? [m[2]] : []]));
const all = fs.readdirSync(path.join(ROOT, 'test/smoke')).filter((f) => f.endsWith('.mjs')).map((f) => 'test/smoke/' + f).sort();
let req = 0, advisoryFail = [];
for (const s of all) {
  const isReq = required.has(s); const r = run('node', [s, ...(required.get(s) || ['app.html'])]);
  if (isReq) { req++; row(r.status === 0 ? 'PASS' : 'FAIL', 'smoke (required) ' + s, r.status === 0 ? '' : tail(r)); }
  else { row(r.status === 0 ? 'PASS' : 'WARN', 'smoke (advisory, not yet in preview-smoke.yml) ' + s, r.status === 0 ? 'passes: add it to preview-smoke.yml' : tail(r)); if (r.status) advisoryFail.push(s); }
}
console.log(`\nAPP GUARD ${fail ? 'FAILED' : 'PASSED'}: ${units.length} unit files, ${req} required smoke, ${all.length - req} advisory smoke (${advisoryFail.length} advisory failing), ${fail} failures`);
process.exit(fail ? 1 : 0);
