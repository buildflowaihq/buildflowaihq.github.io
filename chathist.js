/* Ask BF chat history: practice (test) exchanges never sit in a person's normal history (Michael 12/18).
   An "exchange" = one person message plus the answers after it. An exchange is practice when it names a zz job / zz person, a QA check line, or carries a card for a zz- job.
   Normal mode keeps only real exchanges and moves practice ones to a separate archive (kept, never deleted). Practice mode (?zz=1) uses its own store and never syncs.
   Browser: window.bfChatHist. Node (tests): require('./chathist.js'). */
(function (root) {
  var RX = /(^|[^a-z0-9])zz([^a-z0-9]|$)|\bQA[ -]?check\b|\bQAF\d+|\btest sched\b/i;
  function msgIsTest(m) {
    if (!m) return false;
    if (RX.test(String(m.text || ''))) return true;
    var c = m.card; if (c && typeof c === 'object') { if (/^zz-/i.test(String(c.job || ''))) return true; if (/^zz\b/i.test(String(c.jobName || ''))) return true; }
    return false;
  }
  function groups(arr) { var out = [], cur = []; (arr || []).forEach(function (m) { if (m && m.role === 'user' && cur.length) { out.push(cur); cur = []; } cur.push(m); }); if (cur.length) out.push(cur); return out; }
  function split(arr) { var real = [], test = []; groups(arr).forEach(function (g) { (g.some(msgIsTest) ? test : real).push.apply(g.some(msgIsTest) ? test : real, g); }); return { real: real, test: test }; }
  // People pickers and To-do lists (12/19): a practice person or item never shows outside practice mode (?zz=1), whatever the server sent.
  var PRX = /(^|[^a-z0-9])zz([^a-z0-9]|$)|@sandbox\.invalid|@invalid\.test|mike\+zz|^zz-/i;
  function isTestPerson(x) { if (x && typeof x === 'object') return PRX.test(String(x.full || x.name || '') + ' ' + String(x.email || '')); return PRX.test(String(x || '')); }
  function isTestTodo(t) { return !!t && (/^zz[- ]/i.test(String(t.job || '')) || isTestPerson(t.person) || isTestPerson(t.by) || RX.test(String(t.title || '') + ' ' + String(t.detail || ''))); }
  var api = { isTestMsg: msgIsTest, split: split, RX: RX, isTestPerson: isTestPerson, isTestTodo: isTestTodo };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.bfChatHist = api;
})(typeof window !== 'undefined' ? window : this);
