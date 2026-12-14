// Tap/display parity with BT (QA 12/13 findings): no bare ISO dates on Summary, Estimate sections collapse (desktop), Internal Users/Client Contacts rows are tappable.
const assert = require('assert'), fs = require('fs'), path = require('path');
const app = fs.readFileSync(path.join(__dirname, '../../app.html'), 'utf8'), fin = fs.readFileSync(path.join(__dirname, '../../finance.js'), 'utf8');
const fn = (name) => app.split('\n').find((l) => l.trim().startsWith('function ' + name + '('));
let fmtDT, isoWords;
{ const lines = app.split('\n'), i = lines.findIndex((l) => l.trim().startsWith('function fmtDT(')); let j = i, depth = 0, src = ''; do { src += lines[j] + '\n'; depth += (lines[j].match(/\{/g) || []).length - (lines[j].match(/\}/g) || []).length; j++; } while (depth > 0);
  fmtDT = eval('(' + src.trim().replace(/^function fmtDT/, 'function') + ')');
  isoWords = eval('(' + fn('isoWords').trim().replace(/^function isoWords/, 'function').replace(/\/\*.*$/, '') + ')'.replace('fmtDT', 'fmtDT')); }
assert.equal(isoWords('Schedule item moved: Roof to 2026-12-17'), 'Schedule item moved: Roof to Dec 17, 2026');
assert.equal(isoWords('no date here'), 'no date here');
assert.equal(isoWords(null), '');
assert(!/r\('Date', String\(l\.date \|\| ''\)\)/.test(app), 'daily log full record must not print the raw date');
assert(/esc\(isoWords\(a\.text\)\)/.test(app), 'activity text must pass through isoWords');
assert(/data-bf-eg=/.test(fin) && /data-bf-egc=/.test(fin) && /\[data-bf-eg\]/.test(fin), 'estimate sections must collapse');
assert(/dk-rowtap/.test(app) && (app.match(/table class="dk-tbl dk-rowtap"/g) || []).length === 2, 'Internal Users and Client Contacts tables must be row-tappable');
console.log('tap-parity tests passed');
