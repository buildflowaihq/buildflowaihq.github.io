// node test/unit/bell-test-alerts.test.js : alerts from zz- test jobs stay out of the bell list and badge (12/10 QA: all 42 of Michael's alerts were test data and hid real ones).
const fs = require('fs'), path = require('path'); let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const src = fs.readFileSync(path.join(__dirname, '../../bell.js'), 'utf8');
const m = /function isTest\(it\) \{[^}]*\}/.exec(src);
const isTest = new Function(m[0] + '; return isTest;')();
ok(isTest({ job: 'zz-test-sched' }) && isTest({ job: 'zz-test-glen' }), 'zz jobs are test');
ok(!isTest({ job: 'glenrose' }) && !isTest({ job: '' }) && !isTest({}), 'real jobs and job-less alerts are kept');
ok(/S\.hiddenTest/.test(src) && /showtest/.test(src), 'hidden count and Show switch exist');
process.exit(bad ? 1 : 0);
