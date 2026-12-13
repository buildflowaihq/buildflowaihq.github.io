// A "Client preview" must be the REAL email/page drawn by the same template the send uses (clientRaw), never a hand-drawn copy (Michael 12/13).
// Types below still draw their own approximation: the list may only SHRINK. A new type with a client() preview must have clientRaw().
const assert = require('assert'), fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../../entry-confirm.js'), 'utf8');
const LEGACY = ['changeorder', 'cosend', 'staffinvite', 'email', 'estimate', 'message', 'invoice', 'creditmemo'];
const types = {}; let cur = null;
for (const line of src.split('\n')) { const m = line.match(/^    ([a-z_]+): \{\s*$/); if (m) cur = m[1]; if (cur && /^\s+client: function/.test(line)) (types[cur] = types[cur] || {}).client = true; if (cur && /^\s+clientRaw: function/.test(line)) (types[cur] = types[cur] || {}).raw = true; }
const bad = Object.keys(types).filter((t) => types[t].client && !types[t].raw && !LEGACY.includes(t));
assert.deepEqual(bad, [], 'client preview drawn by hand for: ' + bad.join(', ') + ' (render the real email via clientRaw)');
const stale = LEGACY.filter((t) => types[t] && types[t].raw); assert.deepEqual(stale, [], 'now real: remove from LEGACY list: ' + stale.join(', '));
console.log('client preview tests passed');
