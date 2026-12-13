// msgKey (app.html): old-system subjects that are wrapped and cut short land in the same conversation as the full subject.
const assert = require('assert'), fs = require('fs');
const line = fs.readFileSync(require('path').join(__dirname, '../../app.html'), 'utf8').split('\n').find((l) => l.startsWith('  function msgKey'));
const msgKey = eval('(' + line.trim().replace(/^function msgKey/, 'function') + ')');
const k = (title) => msgKey({ title });
const full = 'RE: [Casa Pasiva Verde] Exterior Shading & Reflective Light Shelves (aka Eyebrows)';
assert.equal(k('Re: New message "' + full + '" on job "3501 Glenrose Ave. "'), k(full), 'wrapped, closed');
assert.equal(k('Re: New message "RE: [Casa Pasiva Verde] Exterior Shading & Reflective Light She'), k(full), 'wrapped and cut mid-word');
assert.equal(k('Re: New message "RE: [Casa Pasiva Verde] Exterior Stucco" on job "3501 Glenrose'), k('RE: [Casa Pasiva Verde] Exterior Stucco'), 'cut inside the job name');
assert.equal(k(': [Casa Pasiva Verde] ROCKWOOL: Marketing - Social Media" on job "3501 Glenrose A'), k('RE: [Casa Pasiva Verde] ROCKWOOL: Marketing - Social Media'), 'leading colon');
assert.notEqual(k('Window moulding and band moulding: Loma Alta'), k('Contractor Affidavit'), 'different subjects stay apart');
console.log('msgkey tests passed');
