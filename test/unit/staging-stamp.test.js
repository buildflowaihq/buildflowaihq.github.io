// Sandbox first: the staging-stamp gate decides correctly and cannot be quietly removed.
const test = require('node:test'); const assert = require('node:assert'); const fs = require('node:fs'); const path = require('node:path');
const ROOT = path.resolve(__dirname, '../..');
test('gate: unstaged build refused, staged build passes, revert to an already-live build passes', async () => {
  const { decide } = await import('../../tools/staging-stamp.mjs');
  const staged = new Set(['aaa111']), main = new Set(['bbb222']);
  assert.strictEqual(decide({ tree: 'ccc333', stagedTrees: staged, mainTrees: main }).ok, false);   // skipped staging
  assert.match(decide({ tree: 'ccc333', stagedTrees: staged, mainTrees: main }).why, /never deployed to staging/);
  assert.strictEqual(decide({ tree: 'aaa111', stagedTrees: staged, mainTrees: main }).ok, true);    // staged + smoke
  const rev = decide({ tree: 'bbb222', stagedTrees: staged, mainTrees: main }); assert.ok(rev.ok && /emergency revert/.test(rev.why));   // revert
});
test('the required check workflow exists, runs on PRs to main, and the check is named staging-stamp', () => {
  const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/staging-stamp.yml'), 'utf8');
  assert.match(wf, /^name: staging-stamp/m); assert.match(wf, /pull_request:/); assert.match(wf, /\n  staging-stamp:\n/); assert.match(wf, /node tools\/staging-stamp\.mjs/);
});
test('CLAUDE.md states the rule', () => assert.match(fs.readFileSync(path.join(ROOT, 'CLAUDE.md'), 'utf8'), /SANDBOX FIRST/));
