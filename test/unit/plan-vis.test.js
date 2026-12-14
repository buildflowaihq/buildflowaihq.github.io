// node --test test/unit/plan-vis.test.js : the staff Plans "Shown to the client" tag follows the portal rule (approved and shared; else shared drafts; else newest shared superseded), and the tap is offered only where it can work.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs');
const src = fs.readFileSync(require('path').join(__dirname, '../../app.html'), 'utf8');
const m = src.match(/function setSees\(list\) \{[\s\S]*?\n  \}\n/); assert.ok(m, 'setSees found');
const setSees = new Function(m[0] + '; return setSees;')();
const P = (id, st, sh, added) => ({ id, plan_status: st, shared: sh, added: added || '2026-12-01' });
test('approved and shared wins', () => assert.deepEqual(setSees([P('a', 'approved', true), P('d', 'draft', true)]).map((p) => p.id), ['a']));
test('approved but NOT shared is not seen; shared drafts show instead', () => assert.deepEqual(setSees([P('a', 'approved', false), P('d', 'draft', true)]).map((p) => p.id), ['d']));
test('no drafts: newest shared superseded, never blank', () => assert.deepEqual(setSees([P('s1', 'superseded', true, '2026-12-01'), P('s2', 'superseded', true, '2026-12-09'), P('h', 'draft', false)]).map((p) => p.id), ['s2']));
test('nothing shared: empty', () => assert.deepEqual(setSees([P('d', 'draft', false)]), []));
test('hiding is a plan-share call, never an approve or delete', () => {
  assert.ok(/\/api\/file\/plan-share/.test(src) && /data-planvis/.test(src));
  assert.ok(!/plan-share[^;]*status:/.test(src), 'toggle sends shared only');
});
