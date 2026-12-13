// POST-DEPLOY CHECK (12/13): after every GitHub Pages publish, every shipped file must be served with exactly the size git has.
// 12/13 18:06 UTC a publish served 13 files EMPTY (HTTP 200, 0 bytes) for ~2h45m and nothing noticed; a same-commit re-run fixed it.
//   node tools/live-files-check.mjs [--wait=420]   (run in a checkout of the commit that was published; exit 1 = a file is empty or the wrong size)
// Files not shipped to staff (test/, tools/, .github/, *.md) are skipped. Retries until --wait seconds, because a fresh publish takes a few minutes to reach every edge.
import { execSync } from 'node:child_process';
export const shipped = (f) => !/^(test|tools|\.github)\//.test(f) && !/\.md$/.test(f);
export function compare(expected, live) {   // expected: {file: bytes}, live: {file: bytes|null}
  const bad = [];
  for (const [f, n] of Object.entries(expected)) { const l = live[f]; if (l == null) bad.push(`${f}: not served (git ${n} bytes)`); else if (l === 0 && n > 0) bad.push(`${f}: EMPTY (0 bytes, git ${n})`); else if (l !== n) bad.push(`${f}: ${l} bytes served, git ${n}`); }
  return bad;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const base = process.env.LIVE_BASE || 'https://buildflowaihq.github.io/', wait = Number((process.argv.find((a) => a.startsWith('--wait=')) || '--wait=0').split('=')[1]);
  const files = execSync('git ls-files', { encoding: 'utf8' }).split('\n').filter((f) => f && shipped(f));
  const expected = Object.fromEntries(files.map((f) => [f, Number(execSync(`git cat-file -s HEAD:"${f}"`, { encoding: 'utf8' }))]));
  const t0 = Date.now(); let bad = [];
  for (;;) {
    const live = {}; let i = 0;
    await Promise.all(Array.from({ length: 12 }, async () => { while (i < files.length) { const f = files[i++]; try { const r = await fetch(base + encodeURI(f) + '?c=' + Math.random().toString(36).slice(2)); live[f] = r.status === 200 ? (await r.arrayBuffer()).byteLength : null; } catch { live[f] = null; } } }));
    bad = compare(expected, live);
    if (!bad.length || (Date.now() - t0) / 1000 >= wait) break;
    console.log(`${bad.length} file(s) not right yet, retrying`); await new Promise((r) => setTimeout(r, 30000));
  }
  if (bad.length) { console.log(`LIVE FILES WRONG (${bad.length} of ${files.length}):\n` + bad.join('\n')); process.exit(1); }
  console.log(`ok: all ${files.length} shipped files are served at the size git has`);
}
