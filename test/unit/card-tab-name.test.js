// A card that points the person to “What they see” must have a tab with exactly that name (the tab used to be called "Client preview")
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../../entry-confirm.js'), 'utf8');
if (/see \u201cWhat they see\u201d/.test(src)) assert.ok(/'What they see'\)\s*\+\s*'<\/button>/.test(src) || /: 'What they see'\)/.test(src), 'the tab is named What they see');
assert.ok(!/: 'Client preview'\)/.test(src), 'no tab is still named Client preview');
console.log('ok card tab name');
