// node --test test/unit/plan-ask-card.test.js : a new-plan To-do: file names are links that open the plan, buttons are Show to client / Keep hidden, Do it stays for every other To-do.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs');
const src = fs.readFileSync(require('path').join(__dirname, '../../app.html'), 'utf8');
test('markers become links that open the plan through the staff plan-file route', () => { assert.match(src, /function planLinks\(h\)/); assert.match(src, /class="plink"/); assert.match(src, /\/api\/file\/plan-file\?job=/); });
test('plan ask has Show to client and Keep hidden; other to-dos keep Do it and Done', () => {
  assert.match(src, /if \(isPlanAsk\(t\)\) \{ btn\('Show to client'[\s\S]*btn\('Keep hidden'/);
  assert.match(src, /btn\('Do it', function \(ev\) \{ ev\.target\.disabled = true; doIt\(t\); \}, true\);\s*btn\('Done'/);
});
test('keep hidden sends the exact text the server expects', () => { assert.match(src, /'Keep these hidden \[plan-ask ' \+ t\.id \+ '\]'/); });
test('the link markers are rendered from escaped text only', () => { assert.match(src, /function todoDetailHtml\(x\) \{ return planLinks\(esc\(scrubKeys\(x\)\)\)/); assert.match(src, /todoDetailHtml\(t\.detail\)/); });
test('a double tap on Show to client sends once', () => { assert.match(src, /window\._paLast && window\._paLast\.id === t\.id && Date\.now\(\) - window\._paLast\.at < 8000\) return/); });
