// node test/unit/todo-close.test.js : "Do this to-do" closes its To-do only on a pressed Send of a card that really sent something; never from reply wording.
const fs = require('fs'), path = require('path'); let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const src = fs.readFileSync(path.join(__dirname, '../../app.html'), 'utf8');
const a = src.indexOf('var CLOSE_ON_SEND'), b = src.indexOf('window.__bfCloseTodoOnSend');
ok(a > 0 && b > a, 'close rule found in app.html');
const calls = []; const act = (id, op) => calls.push([id, op]);
const closeTodoOnSend = new Function('act', src.slice(a, b) + '; return closeTodoOnSend;')(act);
for (const t of ['email', 'message', 'meeting', 'invite', 'portalinvite', 'po']) { calls.length = 0; ok(closeTodoOnSend({ todo: 'T1-aaaa', card: { type: t } }) === true && calls.length === 1 && calls[0][1] === 'done', t + ' card sent closes the To-do'); }
for (const t of ['dailylog', 'todo', 'schedadd', 'schedmove', 'bill', 'payment', 'invoice', 'budget', 'proof', 'estimate', 'file']) { calls.length = 0; ok(closeTodoOnSend({ todo: 'T1-aaaa', card: { type: t } }) === false && calls.length === 0, t + ' card sent leaves the To-do open'); }
calls.length = 0; ok(closeTodoOnSend({ card: { type: 'email' } }) === false && closeTodoOnSend({ todo: 'T1-aaaa', text: 'I completed this. Task completed.' }) === false && calls.length === 0, 'reply wording alone never closes; no To-do tied = nothing');
// no other place in the page closes a To-do from chat text
const bodyActs = src.split('\n').filter(l => !/function closeTodoOnSend/.test(l) && /act\((msg\.todo|ai\.todo)[^)]*'done'/.test(l)); ok(bodyActs.length === 0, 'no direct act(msg.todo,"done") left outside closeTodoOnSend');
process.exit(bad ? 1 : 0);
