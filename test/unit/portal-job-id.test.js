// node --test test/unit/portal-job-id.test.js : the app asks the portal about a job by the portal's OWN id (the one finance saved), never by guessing from the name first.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs');
const src = fs.readFileSync(require('path').join(__dirname, '../../finance.js'), 'utf8');
test('cmJobId uses the saved portal_job before any name match', () => {
  const i = src.indexOf('function cmJobId()'), body = src.slice(i, i + 900);
  assert.ok(body.indexOf('portal_job') > 0 && body.indexOf('portal_job') < body.indexOf('nm(j.name)'), 'saved portal id must come first');
});
test('every call that names a job to the portal goes through cmJobId or the saved id', () => {
  const calls = [...src.matchAll(/cmCall\([^)]*job[^)]*\)/g)].map((m) => m[0]).filter((c) => !/api\/app\/jobs/.test(c));
  for (const c of calls) assert.ok(/st\.pj|cmJobId|pj/.test(c), 'portal call without the portal id: ' + c);
});
