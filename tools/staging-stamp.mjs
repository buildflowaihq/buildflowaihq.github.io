// SANDBOX FIRST for the live app (GitHub Pages = live the moment main changes). Required status check "staging-stamp" on every PR to main.
// A PR passes only if its exact file tree was first deployed to staging (stg-kdb-app) and smoke-tested, which writes the tag  staged/<tree hash>  (engine: tools/staging/stage_app.py).
// EMERGENCY REVERT: a tree identical to an earlier main tree (within the last 60 first-parent commits) already ran live, so a revert to it passes with no new staging run.
//   node tools/staging-stamp.mjs        (run in a checkout of the commit being checked; needs tags + enough history; exit 1 = refused)
import { execSync } from 'node:child_process';
export function decide({ tree, stagedTrees, mainTrees }) {
  if (stagedTrees.has(tree)) return { ok: true, why: `build ${tree.slice(0, 12)} was deployed to staging and passed smoke (tag staged/${tree.slice(0, 12)}…)` };
  if (mainTrees.has(tree)) return { ok: true, why: `emergency revert: ${tree.slice(0, 12)} is identical to a build that already ran live on main` };
  return { ok: false, why: `REFUSED: this exact build (${tree.slice(0, 12)}) was never deployed to staging with a passing smoke. Run from engine: python3 tools/staging/stage_app.py <this checkout>, then re-run this check. (Sandbox first.) To restore an already-live build, make the PR tree identical to an earlier main commit.` };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const sh = (c) => execSync(c, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  if (sh('git status --porcelain')) { console.log('REFUSED: working tree is not clean'); process.exit(1); }
  const tree = sh('git rev-parse HEAD^{tree}');
  const stagedTrees = new Set(sh("git tag -l 'staged/*'").split('\n').filter(Boolean).map((t) => t.slice(7)));
  let mainTrees = new Set(); try { mainTrees = new Set(sh('git log origin/main --first-parent -n 60 --format=%T').split('\n').filter(Boolean)); } catch {}
  const r = decide({ tree, stagedTrees, mainTrees }); console.log((r.ok ? 'PASS ' : '') + r.why); process.exit(r.ok ? 0 : 1);
}
