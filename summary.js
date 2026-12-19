/* BuildFlowAI Home Summary pieces, copied from the old system's Summary (12/19): Past due for you (Invoices), Past due for your team (Bills), Due today, Action items,
   "N updates shared with clients this month", Daily Logs (one row per log, with icons), and a Photos grid. Shown on the phone Home > Summary and the desktop job page.
   RIGHTS ARE THE SERVER'S: the finance worker answers locked (no numbers at all) for a login without See money, and null for the invoice list when the login has no invoice
   right; this file only draws what it was given and never shows a count it was not sent. No client, person or job names here. */
(function () {
  'use strict';
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var S = { fin: '', key: '', today: function () { return ''; }, onChange: null, by: {}, busy: {} };

  /* A log always has a title: its own, else the first sentence of its words (logs copied from the old system arrive with none). */
  function logTitle(l) {
    var t = String((l && l.title) || '').trim(); if (t) return t;
    var x = String((l && l.text) || '').replace(/\s+/g, ' ').trim(); if (!x) return 'Daily log';
    var m = /^(.{8,90}?[.!?])(\s|$)/.exec(x); return (m ? m[1].replace(/[.!?]+$/, '') : x.slice(0, 80)).trim();
  }
  function stamp(l) { var t = Date.parse(String((l && l.at) || '')); if (!isNaN(t)) return t; t = Date.parse(String((l && l.date) || '').replace(/^\w+, /, '')); return isNaN(t) ? 0 : t; }
  function dayKey(l) { var t = stamp(l); return t ? new Date(t).toISOString().slice(0, 10) : String((l && l.date) || ''); }
  var photoCount = function (l) { return Array.isArray(l && l.photos) ? l.photos.length : 0; };
  /* Caption-free picture uploads by one person on one day are ONE row (the old system: one log per day), however many uploads made them. Older data has one log per upload. */
  function plain(l) { return String((l && l.title) || '') === 'Site photos' && /^Photos added/.test(String((l && l.text) || '')) && String((l && l.visibility) || '') !== 'Client, Internal'; }
  function groupLogs(list) {
    var out = [], idx = {};
    (list || []).forEach(function (l) {
      if (!l) return;
      if (plain(l)) { var k = [l.job || '', dayKey(l), l.author || ''].join('|'); if (idx[k] != null) { var g = out[idx[k]]; g.photoN = (g.photoN || 0) + photoCount(l); g.merged = (g.merged || 1) + 1; return; } idx[k] = out.length; }
      var c = {}; for (var p in l) c[p] = l[p]; c.title = logTitle(l); c.photoN = photoCount(l); out.push(c);
    });
    return out;
  }
  /* "N updates shared with clients this month": logs marked for the client, in the month of today. */
  function clientUpdates(list, today) {
    var m = String(today || '').slice(0, 7), n = 0;
    (list || []).forEach(function (l) { if (l && /^client/i.test(String(l.visibility || '')) && (dayKey(l) || '').slice(0, 7) === m) n++; });
    return n;
  }
  function wxIcon(temps) { return /\d/.test(String(temps || '')) ? '☀' : ''; }

  /* ---- past due / due today numbers (finance worker, per job, the person's own rights) ---- */
  function load(jobIds) {
    if (!S.fin || !S.key) return; var t = Date.now();
    (jobIds || []).forEach(function (id) {
      var c = S.by[id]; if (!id || S.busy[id] || (c && t - c.at < 60000)) return; S.busy[id] = 1;
      fetch(S.fin + '/api/summary/due?job=' + encodeURIComponent(id) + '&today=' + encodeURIComponent(S.today()), { headers: { Authorization: 'Bearer ' + S.key }, cache: 'no-store' })
        .then(function (r) { return r.json(); }).then(function (d) { S.busy[id] = 0; S.by[id] = { at: Date.now(), d: d && d.ok ? d : null }; if (S.onChange) S.onChange(); })
        .catch(function () { S.busy[id] = 0; S.by[id] = { at: Date.now(), d: null }; });
    });
  }
  /* Totals over the jobs shown. locked = the person may not see money (draw nothing, not zeros). loaded = every job answered. */
  function totals(jobIds) {
    var r = { loaded: true, locked: false, inv: 0, bills: 0, seeInv: true, today: [], invItems: [], billItems: [] };
    (jobIds || []).forEach(function (id) {
      var c = S.by[id]; if (!c) { r.loaded = false; return; } var d = c.d; if (!d) { r.loaded = false; return; }
      if (d.locked) { r.locked = true; return; }
      if (d.invoices) { r.inv += d.invoices.n; r.invItems = r.invItems.concat(d.invoices.items || []); } else r.seeInv = false;
      if (d.bills) { r.bills += d.bills.n; r.billItems = r.billItems.concat(d.bills.items || []); }
      r.today = r.today.concat(d.due_today || []);
    });
    return r;
  }
  var cnt = function (n) { return '<span class="sm-n' + (n ? ' red' : '') + '">' + n + '</span>'; };
  /* The three BT columns as one card (phone: stacked). todoDue = this person's own To-dos { over, today, open }. */
  function dueHtml(jobIds, todoDue, links) {
    var t = totals(jobIds), td = todoDue || { over: 0, today: 0, open: 0 }, L = links || {};
    var row = function (label, n, act) { return '<button type="button" class="sm-row" ' + (act ? 'data-ps-act="' + esc(act) + '" ' : '') + '><span>' + esc(label) + '</span>' + cnt(n) + '</button>'; };
    var forYou = '', team = '', todayH = '', actions = '';
    if (t.loaded && !t.locked && t.seeInv) forYou += row('Invoices', t.inv, L.inv);
    if (t.loaded && !t.locked) team += row('Bills', t.bills, L.bills);
    var tn = t.locked ? 0 : t.today.length;
    todayH = tn ? ('' + (t.today.filter(function (x) { return x.kind === 'inv'; }).length ? row('Invoices', t.today.filter(function (x) { return x.kind === 'inv'; }).length, L.inv) : '') + (t.today.filter(function (x) { return x.kind === 'bill'; }).length ? row('Bills', t.today.filter(function (x) { return x.kind === 'bill'; }).length, L.bills) : '')) : '<div class="sm-ok">👍<span>You have nothing due today.</span></div>';
    actions = '<div class="sm-ok sm-ok2"><span>Nothing requires your attention.</span></div>';   /* the old system's list here is unapproved shifts; this company has none */
    var sec = function (h, b) { return b ? '<div class="sm-col"><h3>' + h + '</h3>' + b + '</div>' : ''; };
    return '<div class="psp-sec sm-due">' + sec('Past due for you', forYou) + sec('Past due for your team', team) + sec('Due today', (t.loaded && !t.locked) ? todayH : '') + sec('Action items for you', actions) + '</div>';
  }
  function updatesHtml(n, links) {
    var L = links || {};
    return '<div class="psp-sec sm-upd"><div class="sm-big">' + n + '</div><div class="sm-cap">Updates shared with clients this month</div><div class="sm-btns"><button type="button" class="sm-b" data-ps-act="' + esc(L.logs || 'view:logs') + '">Client Updates</button><button type="button" class="sm-b" data-ps-act="' + esc(L.logs || 'view:logs') + '">Daily Logs</button></div></div>';
  }
  var CSS = '.sm-hd{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.sm-hd b{font-size:20px}.sm-chip{font-size:12px;font-weight:600;padding:3px 9px;border-radius:999px;border:1px solid #B4EE3A;color:#B4EE3A;white-space:nowrap}.sm-addr{color:#B4EE3A;font-size:14px;margin:6px 0 10px}.sm-ppl{display:flex;gap:28px}.sm-ppl h3{font-size:14px;margin:6px 0}.sm-av{display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:20px;background:#2A2E33;font-style:normal;font-size:14px;margin-right:6px}.sm-ah{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}.sm-day{border-top:1px solid #2A2E33;padding:10px 2px}.sm-day.now .sm-dn b{background:#B4EE3A;color:#0E1012}.sm-dn{display:flex;gap:10px;align-items:center}.sm-dn b{width:34px;height:34px;border-radius:17px;display:inline-flex;align-items:center;justify-content:center}.sm-dn span{display:block}.sm-dn small{display:block;color:#9AA0A6}.sm-ev{margin:6px 0 0 44px;font-size:15px}.sm-ev small{display:block;color:#9AA0A6}.sm-wk{color:#9AA0A6}.sm-col{padding:2px 0 8px}.sm-col h3{font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#9AA0A6;margin:6px 2px 6px;font-weight:700}.sm-row{display:flex;justify-content:space-between;align-items:center;width:100%;min-height:44px;background:none;border:0;border-bottom:1px solid #2A2E33;color:#B4EE3A;font:inherit;font-size:16px;padding:0 2px;text-align:left}.sm-n{min-width:26px;text-align:center;border-radius:13px;background:#2A2E33;color:#F1EEE6;font-size:14px;padding:2px 8px}.sm-n.red{background:#5B1F24;color:#FFB4B4}.sm-ok{display:flex;gap:10px;align-items:center;color:#9AA0A6;font-size:15px;padding:8px 2px}.sm-big{font-size:34px;font-weight:700;text-align:center}.sm-cap{text-align:center;color:#9AA0A6;font-size:14px;margin:2px 0 10px}.sm-btns{display:flex;justify-content:center;gap:8px}.sm-b{min-height:44px;border-radius:10px;border:1px solid #33373D;background:#15171A;color:#F1EEE6;font:inherit;padding:0 16px}.sm-log{display:block;width:100%;text-align:left;background:none;border:0;border-top:1px solid #2A2E33;color:inherit;font:inherit;padding:10px 2px}.sm-log b{display:block;font-size:15px}.sm-log small{display:block;color:#9AA0A6;font-size:13px;margin-top:2px}.sm-ic{margin-left:8px;color:#9AA0A6}.sm-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:8px}.sm-grid .dk-ph{display:block;aspect-ratio:1;border-radius:8px;overflow:hidden;background:#15171A}.sm-grid img{width:100%;height:100%;object-fit:cover}';
  try { if (typeof document !== 'undefined' && !document.getElementById('sm-css')) { var st = document.createElement('style'); st.id = 'sm-css'; st.textContent = CSS; document.head.appendChild(st); } } catch (e) { }
  var api = { init: function (o) { S.fin = o.fin || ''; S.key = o.key || ''; if (o.today) S.today = o.today; S.onChange = o.onChange || null; }, load: load, totals: totals, dueHtml: dueHtml, updatesHtml: updatesHtml, logTitle: logTitle, groupLogs: groupLogs, clientUpdates: clientUpdates, wxIcon: wxIcon, _S: S };
  if (typeof window !== 'undefined') window.BFSummary = api; if (typeof module !== 'undefined') module.exports = api;
})();
