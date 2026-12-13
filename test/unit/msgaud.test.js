// msgAudList / msgConvCount (app.html): a reply whose recipient was lost in sync joins the client conversation; counts are conversations.
const assert = require('assert'), fs = require('fs');
const L = fs.readFileSync(require('path').join(__dirname, '../../app.html'), 'utf8').split('\n');
const grab = (start) => { const i = L.findIndex((l) => l.startsWith(start)); let j = i; while (!/^  }\s*$/.test(L[j]) && !(j === i && /}\s*$/.test(L[j]) && start.includes('msgKey'))) j++; return L.slice(i, j + 1).join('\n'); };
const src = ['  var TEAMRX', '  function msgKey', '  function msgAud(', '  function msgAudList', '  function msgConvCount'].map((s) => (s.startsWith('  var') ? L.find((l) => l.startsWith(s)) : grab(s))).join('\n');
// The page reads the team pattern from client settings (app.team_rx); give it KDB's, from the same file the page tests use.
const teamRx = fs.readFileSync(require('path').join(__dirname, '../smoke/kdb-cfg.mjs'), 'utf8').match(/"team_rx":"((?:[^"\\]|\\.)*)"/)[1];
const f = new Function('S', src + '; return { msgAudList, msgConvCount };')({ client: { team_rx: teamRx } });
const j = { contacts: [['Client', 'Jaime Rodriguez', 'glenrosedna@gmail.com']] };
const msgs = [
  { title: '[Casa] Electrical Panel', from: 'Jaime Rodriguez', to: '', date: '2026-12-06 18:36' },
  { title: 'RE: [Casa] Electrical Panel', from: 'Kyle Kovacs', to: '', date: '2026-12-07 05:24' },
  { title: 'Door styles', from: 'Kyle Kovacs', to: 'Mary Kovacs', date: '2026-12-05 10:00' },
  { title: 'Door styles', from: 'Mary Kovacs', to: 'Kyle Kovacs', date: '2026-12-05 11:00' },
  { title: 'Bare team note', from: 'Kyle Kovacs', to: '', date: '2026-12-04 10:00' },
];
const r = f.msgAudList(msgs, j);
assert.equal(r[1]._a, 'client', 'Kyle reply with lost To in a client conversation is Client');
assert.equal(r[2]._a, 'internal'); assert.equal(r[4]._a, 'internal', 'a team-only note with no To stays Internal');
assert.equal(f.msgConvCount(msgs), 3, 'five messages are three conversations');
assert.equal(f.msgConvCount(r.filter((m) => m._a === 'internal')), 2);
console.log('msgaud tests passed');
