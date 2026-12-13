// The post-deploy size check catches empty / short / missing files and stays wired up.
const test = require('node:test'); const assert = require('node:assert'); const fs = require('node:fs'); const path = require('node:path');
test('compare flags empty, short and missing files, passes exact sizes', async () => {
  const { compare, shipped } = await import('../../tools/live-files-check.mjs');
  assert.deepStrictEqual(compare({ 'a.js': 10, 'b.css': 5 }, { 'a.js': 10, 'b.css': 5 }), []);
  const bad = compare({ 'finance.js': 166953, 'x.json': 3, 'y.js': 7 }, { 'finance.js': 0, 'x.json': 2, 'y.js': null });
  assert.strictEqual(bad.length, 3); assert.match(bad[0], /EMPTY/);
  assert.ok(shipped('finance.js') && !shipped('test/unit/a.js') && !shipped('tools/x.mjs') && !shipped('README.md'));
});
test('workflow runs after every Pages publish and fails the run', () => {
  const wf = fs.readFileSync(path.join(__dirname, '../../.github/workflows/live-files-check.yml'), 'utf8');
  assert.match(wf, /pages build and deployment/); assert.match(wf, /live-files-check\.mjs/); assert.match(wf, /exit 1/);
});
