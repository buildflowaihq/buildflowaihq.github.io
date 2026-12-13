const assert = require('assert'), { status } = require('../../msgstatus.js');
const o = { clientNames: ['Jaime Rodriguez'], clientEmails: ['jaime@x.co'], now: Date.parse('2026-12-12T00:00:00Z') };
const M = (from, date, extra) => Object.assign({ from, date, title: 'T' }, extra);
// client wrote last, nobody answered: needs reply, and new until this person opens it
let r = status([M('Kyle Kovacs', '2026-12-10 09:00'), M('Jaime Rodriguez', '2026-12-11 08:38')], o);
assert.equal(r.tag, 'needs'); assert.equal(r.isNew, true);
assert.equal(status([M('Jaime Rodriguez', '2026-12-11 08:38')], Object.assign({ readAt: '2026-12-11T20:00:00Z' }, o)).isNew, false, 'opened later: not new');
assert.equal(status([M('Jaime Rodriguez', '2026-12-11 08:38')], Object.assign({ readAt: '2026-12-11T20:00:00Z' }, o)).tag, 'needs', 'read is not answered');
// team answered
r = status([M('Jaime Rodriguez', '2026-12-11 08:38'), M('Mary Kovacs', '2026-12-11 16:33')], o);
assert.equal(r.tag, 'answered'); assert.equal(r.by, 'Mary'); assert.equal(r.at, '2026-12-11 16:33');
// team wrote first, client silent
assert.equal(status([M('Kyle Kovacs', '2026-12-11 09:00')], o).tag, 'waiting');
// old history is never needs reply
assert.equal(status([M('Jaime Rodriguez', '2026-10-01 08:38')], o).tag, '');
// by address, and a portal message
assert.equal(status([M('J <jaime@x.co>', '2026-12-11 08:00')], o).tag, 'needs');
assert.equal(status([M('Someone', '2026-12-11 08:00', { portal: 1, dir: 'in', at: '2026-12-11T20:00:00Z' })], o).tag, 'needs');
// a third party (not the client, not the team) never makes "needs reply"
assert.equal(status([M('Cierra Denning', '2026-12-11 08:00')], Object.assign({ isTeam: (m) => /kovacs/i.test(m.from) }, o)).tag, '');
console.log('ok message status');
