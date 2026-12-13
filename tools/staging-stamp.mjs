// SANDBOX FIRST for the live app (GitHub Pages = live the moment main changes). Required status check "staging-stamp" on every PR to main.
// A PR passes only if its exact file tree was first deployed to staging (stg-kdb-app) and smoke-tested: engine tools/staging/stage_app.py then lists the tree in https://stg-kdb-app.../__stamps.json
// (served by the staging site itself, so no GitHub write access is needed to record a pass).
// EMERGENCY REVERT: a tree identical to an earlier main tree (within the last 60 first-parent commits) already ran live, so a revert to it passes with no new staging run.
//   node tools/staging-stamp.mjs        (run in a checkout of the commit being checked; needs tags + enough history; exit 1 = refused)
import { execSync } from 'node:child_process';
export function decide({ tree, stagedTrees, mainTrees }) {
  if (stagedTrees.has(tree)) return { ok: true, why: `build ${tree.slice(0, 12)} was deployed to staging and passed smoke (listed in the staging stamps)` };
  if (mainTrees.has(tree)) return { ok: true, why: `emergency revert: ${tree.slice(0, 12)} is identical to a build that already ran live on main` };
  return { ok: false, why: `REFUSED: this exact build (${tree.slice(0, 12)}) was never deployed to staging with a passing smoke. Run from engine: python3 tools/staging/stage_app.py <this checkout>, then re-run this check. (Sandbox first.) To restore an already-live build, make the PR tree identical to an earlier main commit.` };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const sh = (c) => execSync(c, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  if (sh('git status --porcelain')) { console.log('REFUSED: working tree is not clean'); process.exit(1); }
  const tree = sh('git rev-parse HEAD^{tree}');
  const url = process.env.STAMPS_URL || 'https://stg-kdb-app.mekovacs22.workers.dev/__stamps.json';
  let stagedTrees = new Set(); for (let i = 0; i < 3 && !stagedTrees.size; i++) { try { const j = await (await fetch(url + '?t=' + Date.now())).json(); stagedTrees = new Set(j.filter((x) => x.smoke === 'pass').map((x) => x.tree)); } catch { await new Promise((r) => setTimeout(r, 3000)); } }
  let mainTrees = new Set(); try { mainTrees = new Set(sh('git log origin/main --first-parent -n 60 --format=%T').split('\n').filter(Boolean)); } catch {}
  const r = decide({ tree, stagedTrees, mainTrees }); console.log((r.ok ? 'PASS ' : '') + r.why); process.exit(r.ok ? 0 : 1);
}