// node test/unit/todo-nomoney.test.js : a login that cannot see money (field crew, PM with the see-money switch off) never sees a dollar amount in a To-do title.
const fs = require('fs'), path = require('path'); let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const src = fs.readFileSync(path.join(__dirname, '../../app.html'), 'utf8');
const i = src.indexOf('function drawTodos()');
ok(i > 0, 'drawTodos found');
const body = src.slice(i, i + 3000);
ok(/if \(receiptRole\(\)\) todos\.forEach/.test(body) && /amount hidden/.test(body), 'drawTodos scrubs dollar amounts for a no-money login');
process.exit(bad ? 1 : 0);
