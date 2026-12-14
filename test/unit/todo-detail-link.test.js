// A To-do's words may carry a web address (change order, portal reply, invite, plan and unknown-sender To-dos add one): the list shows a short "Open" link, never the raw address.
const assert = require('assert'), fs = require('fs'), path = require('path');
const app = fs.readFileSync(path.join(__dirname, '../../app.html'), 'utf8');
const grab = (name) => { const m = app.match(new RegExp('  function ' + name + '\\(.*\\n?')); assert.ok(m, name + ' found'); return m[0].split('   /*')[0].split('   //')[0]; };
const code = ['esc', 'scrubKeys', 'todoDetailHtml'].map(grab).join('\n');
const todoDetailHtml = new Function(code + '; return todoDetailHtml;')();
const out = todoDetailHtml('Test Client wrote: "Hi". Open it. https://app.example/app.html?go=dash&job=x&thread=messages');
assert.ok(/<a href="https:\/\/app\.example\/app\.html\?go=dash&amp;job=x&amp;thread=messages" target="_blank" rel="noopener">Open<\/a>$/.test(out), out);
assert.ok(!/>https:/.test(out), 'raw address is not shown as text');
assert.equal(todoDetailHtml('See <b>x</b> (https://a.example/p).'), 'See &lt;b&gt;x&lt;/b&gt; (<a href="https://a.example/p" target="_blank" rel="noopener">Open</a>).');
assert.equal(todoDetailHtml('No link here'), 'No link here');
console.log('todo detail link tests passed');
