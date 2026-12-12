// version.json must carry the same build as app.html (open copies reload when they differ; an empty file stops every reload).
const assert = require('assert'), fs = require('fs'), path = require('path');
const app = fs.readFileSync(path.join(__dirname, '../../app.html'), 'utf8');
const v = JSON.parse(fs.readFileSync(path.join(__dirname, '../../version.json'), 'utf8'));
const b = (app.match(/var BUILD="(\d+)"/) || [])[1];
assert.ok(b, 'BUILD found in app.html');
assert.equal(v.build, b, 'version.json build equals app.html BUILD');
console.log('version tests passed');
