// node test/unit/todo-group-done.test.js : any Done on a To-do (Done or "Yes, done") tells the server so shared To-dos close for everyone, then the list reloads at once; other people's closed copies read "Done by <name>".
const fs = require('fs'), path = require('path'); let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const src = fs.readFileSync(path.join(__dirname, '../../app.html'), 'utf8');
ok(/\(op === 'done' \|\| op === 'yes'\) && key\) \{ try \{ return asgPost\('todo-done', \{ id: id \}\)\.then\(function \(\) \{ return loadTodos\(\); \}/.test(src), 'Done and Yes-done both call todo-done, then reload the list');
ok(/\(Assigned to\|Sent back to\|Done by\) /.test(src), 'a copy closed by a teammate shows "Done by <name>"');
process.exit(bad ? 1 : 0);
