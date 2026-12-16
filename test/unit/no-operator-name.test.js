// Guard (12/14): no staff-facing string in the app names the operator ("tell Michael", "goes to Michael"); the office runs without him.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const CODE_USES = /TEAM = \[|=== 'michael'|indexOf\(d\.name\)|replace\(\/\\bMichael/;   // logic that matches the operator's own login, not a message
test('no staff-facing string names the operator', () => {
  const bad = [];
  ['finance.js', 'entry-confirm.js', 'auth.js', 'app.html', 'phoneshell.js'].forEach((f) => {
    fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n').forEach((l, i) => {
      const code = l.split(/\s\/\/\s/)[0];
      if (/^\s*(\/\/|\*|\/\*)/.test(code) || CODE_USES.test(code)) return;
      const noBlock = code.replace(/\/\*.*?\*\//g, '');
      if (/["'`][^"'`]*\bMichael\b[^"'`]*["'`]/.test(noBlock)) bad.push(f + ':' + (i + 1));
    });
  });
  assert.deepEqual(bad, []);
});
