// A "Client preview" / "Email preview" tab must show the REAL email (the server's own picture of it, made by the same template the send uses) or the exact plain text that goes out.
// Never a hand-drawn copy (Michael 12/13). There is no list of old exceptions: a hand-drawn `client:` preview fails the test, and so does a client tab with no clientRaw.
const assert = require('assert'), fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../../entry-confirm.js'), 'utf8');
const types = {}; let cur = null;
for (const line of src.split('\n')) {
  const m = line.match(/^    ([a-z_]+): \{\s*$/); if (m) { cur = m[1]; types[cur] = {}; }
  if (!cur) continue;
  if (/^\s+client: function/.test(line)) types[cur].drawn = true;
  if (/^\s+clientRaw: function/.test(line)) types[cur].raw = true;
  if (/clientTab: true/.test(line)) types[cur].tab = true;
}
const drawn = Object.keys(types).filter((t) => types[t].drawn);
assert.deepEqual(drawn, [], 'hand-drawn client preview (client: function) for: ' + drawn.join(', ') + '. Use clientRaw with the server\'s real email, or remove the tab.');
const noRaw = Object.keys(types).filter((t) => types[t].tab && !types[t].raw);
assert.deepEqual(noRaw, [], 'client tab with nothing real to show for: ' + noRaw.join(', '));
assert.ok(!/T\.client\(/.test(src), 'the preview must never call a hand-drawn client() builder');
console.log('client preview tests passed');
