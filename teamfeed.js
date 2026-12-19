/* BuildFlowAI team activity feed (staff only). Fills the EXISTING feed places with more event types: the phone Home "Activity Feed" tab,
   the desktop "Recent activity from your team" card, and a full view (See all activity) with filters. Nothing is moved or replaced:
   until the server answers with the feed switched on for this company, every place draws exactly what it drew before.
   Rows come from the chat worker's GET /api/feed. RIGHTS ARE THE SERVER'S: it only sends rows for jobs this person may open, and never sends an
   amount to someone whose "See money" switch is off. This file only shows what it was given. No client names or data here. */
(function () {
  'use strict';
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var money = function (n) { var v = Math.round(Number(n) * 100) / 100; return (v < 0 ? '−$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var CHIP = { co: 'CO', po: 'PO', bill: 'Bill', inv: 'Invoice', sched: 'Schedule', todo: 'To-do', files: 'Photos & files', log: 'Daily log', other: 'Update' };
  var DAYS = [[7, 'Last 7 days'], [30, 'Last 30 days'], [90, 'Last 90 days']];
  /* Phone pills (390 wide): three equal pills in one row (the phone Home's own 3-column grid, like .psp-tiles), so each label is short enough to show whole
     (12/18b: "Last 30 da" was cut off). The desktop side panel keeps the long words. */
  var DAYS_PHONE = [[7, '7 days'], [30, '30 days'], [90, '90 days']];
  var GROUP_PHONE = { co: 'COs', po: 'POs', bill: 'Bills', inv: 'Invoices', sched: 'Schedule', todo: 'To-dos', files: 'Files', log: 'Daily logs' };
  /* A person's name on the phone pill: whole when short, else "Kyle S.", else the first word cut (the value stays the full name, so the filter is exact). */
  function shortName(n) { n = String(n || ''); if (n.length <= 9) return n; var w = n.split(/\s+/).filter(Boolean), f = w[0] || n; if (w.length > 1 && (f + ' ' + w[w.length - 1][0] + '.').length <= 9) return f + ' ' + w[w.length - 1][0] + '.'; return f.length <= 9 ? f : f.slice(0, 8) + '…'; }
  var T = { cov: { logs: [], schedule: [] }, base: '', key: '', rows: [], people: [], groups: [], money: false, ok: false, off: false, at: 0, busy: false, days: 30, person: '', types: {}, job: '', cur: [], onChange: null, err: '', tz: '', platform: '' };
  /* Who did it (Michael 12/18): the system and the platform's own people show as the company's platform name, which the server answers (GET /api/feed "platform",
     from the client setting platform_name). Never the word "System" and never a name written into this file; the avatar initials come from the same name. */
  function shownWho(a) { var t = String(a == null ? '' : a).trim(); return (!t || /^system$/i.test(t)) && T.platform ? T.platform : t; }

  function zz() { return /[?&]zz=1\b/.test(location.search); }
  function load(force, job) {
    job = job && job !== 'all' ? job : '';
    if (!T.base || !T.key || T.busy) return;
    if (job !== (T.loadedJob || '')) force = true;   /* 12/19: a picked job is asked for by itself (the server's job filter) so one busy job can never crowd another job's rows out of the newest-300 */
    if (!force && Date.now() - T.at < 60000) return;
    T.busy = true; T.at = Date.now(); T.loadedJob = job;
    var from = new Date(Date.now() - T.days * 864e5).toISOString().slice(0, 10);
    fetch(T.base + '/api/feed?limit=300&from=' + from + (job ? '&job=' + encodeURIComponent(job) : '') + (zz() ? '&zz=1' : ''), { headers: { Authorization: 'Bearer ' + T.key }, cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        T.busy = false;
        if (!d || d.ok !== true) { T.err = (d && d.error) || 'unavailable'; return; }
        T.off = !!d.off; T.ok = !d.off; T.err = ''; T.platform = typeof d.platform === 'string' ? d.platform.trim() : '';
        T.rows = (d.rows || []).map(function (r) { r.actor = shownWho(r.actor); return r; });
        T.people = (d.people || []).map(shownWho).filter(function (p, i, a) { return p && a.indexOf(p) === i; }); T.cov = d.covered || { logs: [], schedule: [] }; T.groups = d.groups || []; T.money = !!d.money; T.tz = okZone(d.tz) ? d.tz : '';
        if (T.onChange) { try { T.onChange(); } catch (e) { } }
      }).catch(function (e) { T.busy = false; T.err = String(e); });
  }

  /* Older rows the app already had (daily log / note / message added, schedule log lines, Buildertrend-synced): kept, shown with the new ones.
     12/19 (Michael 12/18, Site Note dropped everywhere): new notes arrive as daily-log rows. An older note row keeps its exact note text, labelled "Note" (sentence and chip). */
  function initials(n) { var w = String(n || '').split(/\s+/).filter(Boolean); return w.length ? (w[0][0] + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase() : ''; }
  function legacyRow(a) {
    var note = a.kind === 'note' || /^Site note added/.test(String(a.text || ''));
    var t = String(a.text || '').replace(/^Site note added:/, 'Note added:').replace(/\(System\)\s*$/, function (x) { return T.platform ? '(' + T.platform + ')' : x; }), m = t.match(/\(([A-Z][A-Za-z.'-]+(?: [A-Z][A-Za-z.'-]+)*)\)\s*$/);
    var g = a.kind === 'log' || note || /^Daily log added/.test(t) ? 'log' : /^Schedule/.test(t) ? 'sched' : 'other';
    var pg = note ? 'notes' : a.kind === 'msg' || /^Message sent/.test(t) ? 'msgs' : g === 'log' ? 'logs' : g === 'sched' ? 'sched' : '';
    var at = a.at || (a.iso && a.iso.length > 10 ? a.iso : a.iso ? a.iso + 'T12:00:00' : '');
    var r = { legacy: true, group: g, chip: note ? 'Note' : '', actor: shownWho(a.actor || (m ? m[1] : '')), text: t, job: a.job || '', at: at, date: a.date || '', link: pg ? { pg: pg, job: a.job || '', needle: '' } : null };
    /* 12/19e: a daily log reads like every other row: bold actor first, "Sam ZZ added a daily log: Title" (chip Daily log). The title is the row's own title field
       (rows since 12/19e), else the stored text without "Daily log added:" and the "(Person)" suffix. The actor is the row's actor field, else that suffix. No actor known: the old text, unchanged. */
    var dl = !note && /^Daily log added\b/.test(t) ? t : '';
    if (dl) {
      var who = String(a.actor || '').trim(), sx = who ? ' (' + who + ')' : '';
      var p = /^Daily log added(?::\s*)?([\s\S]*?)\s*(\(([A-Z][^()]{0,79})\))?\s*$/.exec(dl) || [];
      if (!who && p[3]) who = p[3];
      var title = a.title != null && String(a.title).trim() ? String(a.title).trim() : String(sx && dl.slice(-sx.length) === sx ? dl.slice(0, -sx.length).replace(/^Daily log added:?\s*/, '') : p[1] || '').trim();
      if (who) { r.actor = shownWho(who); r.action = 'added a daily log' + (title ? ': ' + title : ''); }
    }
    return r;
  }
  /* Every row opens the item it names. A change order, PO, bill or invoice row needs BOTH rights: the server's (money:true = the finance pages let this login in, the same
     test the finance worker's route gate uses: login role field or "See money" off is refused) and the page in this person's app menu (navGroups, via dashNav). 12/18b */
  var GATED = /^(co|fpo|fbills|finv)$/;
  function canOpen(pg) {
    if (!pg || !GATED.test(pg)) return true;
    if (!T.money) return false;
    if (typeof window.dashNav !== 'function') return true;
    try { return window.dashNav().some(function (g) { return g.pages.some(function (p) { return p.id === pg; }); }); } catch (e) { return true; }
  }
  function groupOpen(g) { var pg = { co: 'co', po: 'fpo', bill: 'fbills', inv: 'finv' }[g]; return !pg || canOpen(pg); }
  function merged(job, legacy) {
    var rows = T.rows.filter(function (r) { return (job === 'all' || r.job === job) && canOpen(r.link && r.link.pg); });
    var sched = rows.filter(function (r) { return r.group === 'sched'; });
    var old = (legacy || []).filter(function (a) { return a && a.text && (job === 'all' || a.job === job); }).map(legacyRow).filter(function (o) {
      if (o.job && ((o.group === 'log' && !o.chip && T.cov.logs.indexOf(o.job) >= 0) || (o.group === 'sched' && T.cov.schedule.indexOf(o.job) >= 0))) return false;   /* 12/19: the server built this job's daily-log / schedule rows from the records themselves: the older line would show the same event twice */
      if (o.group !== 'sched') return true;   /* a schedule log line the feed already has as a typed row (same job, within 3 minutes) is shown once */
      var t = Date.parse(o.at); return !sched.some(function (r) { return r.job === o.job && Math.abs(Date.parse(r.at) - t) < 180000; });
    });
    var all = rows.concat(old);
    var since = Date.now() - T.days * 864e5;
    all = all.filter(function (r) {
      if (T.person && r.actor !== T.person) return false;
      var on = Object.keys(T.types).filter(function (k) { return T.types[k]; });
      if (on.length && on.indexOf(r.group) < 0) return false;
      var t = Date.parse(r.at); return isNaN(t) || t >= since;
    });
    all.sort(function (a, b) { var x = Date.parse(a.at) || 0, y = Date.parse(b.at) || 0; return y - x; });
    return all;
  }
  /* Times in the VIEWER's zone (12/18b): the zone the server picks for this person (their own setting, else the company's, else Pacific; GET /api/feed answers it as tz),
     else the zone the dashboard runs in (window.dashTz), else this device's. Every row, old and new, and the day headers use the same zone. */
  function okZone(z) { try { if (!z) return false; new Intl.DateTimeFormat('en-US', { timeZone: String(z) }); return true; } catch (e) { return false; } }
  function zone() { if (T.tz) return T.tz; try { var z = window.dashTz && window.dashTz(); if (okZone(z)) return z; } catch (e) { } return undefined; }
  function dayOf(r) { var t = Date.parse(r.at); return isNaN(t) ? (r.date || '') : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: zone() }).toUpperCase(); }
  function timeOf(r) { var t = Date.parse(r.at); return isNaN(t) || r.legacy && !/T\d\d:\d\d/.test(r.at) || /T12:00:00$/.test(r.at) ? '' : new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: zone() }); }
  function amountPart(r) { if (r.amount != null) return ' · ' + money(r.amount); if (!T.money && !r.legacy && r.group === 'co') return ' · <i>amount hidden</i>'; return ''; }
  function sentence(r) { if (r.legacy && !r.action) return esc(r.text); var a = String(r.action || ''); return esc(a.charAt(0).toUpperCase() + a.slice(1)); }   /* 12/19 (Michael): like BT the headline says what happened; WHO did it goes in the small grey line with the job and the time */

  function controls(mode, job, jobs) {
    var sel = function (f, opts, cur, label) { return '<label class="jd-f tf-f"><span>' + esc(label) + '</span><select data-tf-f="' + f + '" aria-label="' + esc(label) + '"' + (mode === 'phone' ? ' class="ps-date"' : '') + '>' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(cur) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label>'; };
    var ppl = [['', 'Everyone']].concat(T.people.map(function (p) { return [p, p]; }));
    var grp = T.groups.filter(function (g) { return g && groupOpen(g[0]); });
    if (mode === 'page') {
      var on = function (k) { return !!T.types[k]; }, none = !Object.keys(T.types).some(on);
      return '<aside class="card tf-side"><div class="ch"><h2>Filter</h2></div>' +
        sel('job', [['all', 'All jobs (' + jobs.length + ')']].concat(jobs.map(function (j) { return [j.id, j.name]; })), job, 'Job (pick one for the per-job feed)') +
        sel('person', ppl, T.person, 'Performed by') + sel('days', DAYS, T.days, 'Date range') +
        '<div class="tf-types"><span class="tf-lab">Type</span><label class="bf-chk"><input type="checkbox" data-tf-t=""' + (none ? ' checked' : '') + '> All</label>' +
        grp.map(function (g) { return '<label class="bf-chk"><input type="checkbox" data-tf-t="' + esc(g[0]) + '"' + (on(g[0]) ? ' checked' : '') + '> ' + esc(g[1]) + '</label>'; }).join('') + '</div>' +
        '<p class="dk-src">Showing what your access allows. Types follow the company’s settings.</p></aside>';
    }
    var cur = Object.keys(T.types).filter(function (k) { return T.types[k]; });
    var short = mode === 'phone' || mode === 'phoneapp', pplS = short ? ppl.map(function (x) { return x[0] ? [x[0], shortName(x[1])] : x; }) : ppl, grpS = grp.map(function (g) { return short && GROUP_PHONE[g[0]] ? [g[0], GROUP_PHONE[g[0]]] : g; });
    return '<div class="tf-pills">' + sel('person', pplS, T.person, 'Performed by') + sel('type1', [['', 'All types']].concat(grpS), cur.length === 1 ? cur[0] : '', 'Type') + sel('days', short ? DAYS_PHONE : DAYS, T.days, 'Date range') + '</div>';
  }
  /* A small picture under a daily-log / photo row (the old system shows one beside "added an attachment to a Daily Log"). The server sends plain photo ids only; each picture is
     loaded with the person's own sign-in through the app's existing lazy picture loader (img[data-tsrc], GET /api/photo/view?size=thumb, which checks the person may open the job). */
  function thumbsHtml(r) {
    if (!r.thumbs || !r.thumbs.length || !T.base || !r.job) return '';
    return '<span class="tf-th">' + r.thumbs.slice(0, 4).filter(function (x) { return x && /^[\w-]{1,80}$/.test(String(x.id || '')); }).map(function (x) { return '<span class="tf-ph"><img alt="' + esc(x.name || 'Photo') + '" data-tsrc="' + esc(T.base + '/api/photo/view?job=' + encodeURIComponent(r.job) + '&id=' + encodeURIComponent(x.id) + '&size=thumb') + '"></span>'; }).join('') + '</span>';
  }
  function rowsHtml(mode, job, list, max) {
    T.cur = list.slice(0, max || 200);
    if (!T.cur.length) return mode === 'phone' ? '<div class="psp-card psp-muted">No activity for these filters.</div>' : '<section class="card dk-bt"><p class="dk-bt-e">No activity for these filters.</p></section>';
    var h = '', last = '';
    T.cur.forEach(function (r, i) {
      var d = dayOf(r), jn = job === 'all' ? (r.job_name || (window.dashJobs ? ((window.dashJobs() || []).filter(function (j) { return j.id === r.job; })[0] || {}).name : '') || '') : '';
      if (d !== last) { h += mode === 'phone' ? '<div class="psp-day">' + esc(d) + '</div>' : '<div class="dk-bt-d">' + esc(d) + '</div>'; last = d; }
      var top = '<small>' + [jn, (r.legacy && !r.action) ? '' : r.actor, timeOf(r)].filter(Boolean).map(esc).join(' · ') + '</small>';
      var det = (r.detail ? esc(r.detail) : '') + amountPart(r);
      var chip = '<span class="' + (mode === 'phone' ? 'psp-chip' : 'dk-tag a') + ' tf-chip tf-' + esc(r.group) + '">' + esc(r.chip || CHIP[r.group] || 'Update') + '</span>';
      var open = r.link && r.link.pg ? ' role="button" tabindex="0" data-tf-open="' + i + '"' : '';
      var th = thumbsHtml(r);
      var av = '<i class="dk-av">' + esc(initials(r.actor) || '·') + '</i>';
      if (mode === 'phone') h += '<div class="psp-log tf-row"' + open + '><div class="tf-l">' + av + '<div>' + top + '<b>' + sentence(r) + '</b>' + (det ? '<p>' + det + '</p>' : '') + th + chip + '</div></div></div>';
      else h += '<div class="dk-bt-a tf-row"' + open + '>' + av + '<div>' + top + '<b>' + sentence(r) + '</b>' + (det ? '<span class="tf-det">' + det + '</span>' : '') + th + chip + '</div></div>';
    });
    return h;
  }

  var CSS = '.tf-pills{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:0 0 10px}.tf-pills .tf-f{min-width:0}.tf-pills select{width:100%;text-overflow:ellipsis}.tf-f>span{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}.tf-side .tf-f>span{position:static;width:auto;height:auto;clip:auto}' +
    '.tf-pills select.ps-date{min-height:44px;border-radius:999px;font-size:14px;padding:0 10px}.tf-side .tf-f{margin:0 0 12px}.tf-types{display:flex;flex-direction:column;gap:8px;margin:4px 0 12px}.tf-lab{font-size:12px;color:var(--faint,#A9A79F);text-transform:uppercase;letter-spacing:.05em}' +
    '.tf-row[data-tf-open]{cursor:pointer}.tf-th{display:flex;gap:6px;margin:8px 0 2px}.tf-ph{display:block;width:72px;height:56px;border-radius:8px;overflow:hidden;background:#3a3d42}.tf-ph img{display:block;width:100%;height:100%;object-fit:cover}.tf-row .tf-l{display:flex;gap:10px;align-items:flex-start}.psp-log.tf-row .dk-av{display:grid;place-items:center;flex:none;width:36px;height:36px;border-radius:50%;background:#262A2F;border:1px solid #33373D;color:#F1EEE6;font-style:normal;font-size:13px;font-weight:700}' +
    '.tf-row small{display:block;font-size:12px;color:var(--muted,#A9A79F)}.tf-row b{display:block;font-weight:600}.tf-row .tf-det{display:block;font-size:13px;color:var(--muted,#A9A79F);margin-top:2px}.tf-row .tf-chip{display:inline-block;margin-top:6px}' +
    '.dash .dk-d .tf-page .dk-av{display:grid;place-items:center;flex:none;width:36px;height:36px;border-radius:50%;background:var(--card2);border:1px solid var(--line);font-style:normal;font-size:13px;font-weight:700}';
  function css() { if (document.getElementById('tf-css')) return; var s = document.createElement('style'); s.id = 'tf-css'; s.textContent = CSS; document.head.appendChild(s); }

  function html(mode, job, legacy, opts) {
    css(); job = job || 'all'; load(false, job);
    var list = merged(job, legacy), jobs = (window.dashJobs ? window.dashJobs() : []) || [];
    if (mode === 'phone' || mode === 'phoneapp') return controls(mode === 'phone' ? 'phone' : 'phoneapp', job, jobs) + rowsHtml(mode === 'phone' ? 'phone' : 'app', job, list);
    if (mode === 'card') return '<section class="card tf-card"><div class="ch"><h2>' + esc((opts && opts.title) || 'Recent activity from your team') + '</h2><button type="button" class="dk-chip" data-tf-all="' + esc(job) + '">See all activity</button></div>' + rowsHtml('app', job, list, 8) + '</section>';
    /* page: the full desktop view, filters in a side panel */
    return '<div class="tf-page"><div class="dk-top"><div><h1>Activity feed</h1><p>Everything your team did. Showing what your access allows.</p></div><div class="dk-acts"><button type="button" class="dk-chip" data-tf-back="1">Back</button></div></div>' +
      '<div class="cols"><div>' + rowsHtml('app', job, list) + '</div><div>' + controls('page', job, jobs) + '</div></div></div>';
  }

  function openRow(r) {
    if (!r || !r.link || !r.link.pg) return;
    var L = r.link, job = L.job || r.job, pg = L.pg, item = pg === 'sched' ? (L.item || '') : '';
    if (window.BFTeamFeed.closePage) window.BFTeamFeed.closePage();
    /* 12/18d: the row scrolls to and flashes its item. A To-do: bfTodoReveal finds it by id (or title), picks the right person chip and keeps it in view under Done recently.
       A schedule item opens its own edit form (item id); a CO, PO, bill, invoice, photo or document flashes by its words (needle: number, title or file name) with the same "See it" outline. */
    var flash = function () { if (pg === 'todo' && window.bfTodoReveal) { window.bfTodoReveal(L.item || '', L.needle || ''); return; } if (L.needle && window.bfSeeFlash) window.bfSeeFlash(L.needle); };
    if (window.bfPhoneShell && window.bfPhoneShell.enabled()) { try { window.bfPhoneShell.see(job, pg, item); } catch (e) { } flash(); return; }
    try { if (job && window.dashSetJob) window.dashSetJob(job); if (pg === 'todo') { if (window.showTab) window.showTab('todo'); } else { if (window.showTab) window.showTab('dash'); if (window.dashSeeItem) window.dashSeeItem(pg, item); } flash(); } catch (e) { }
  }
  function changed() { if (T.onChange) { try { T.onChange(); } catch (e) { } } }
  document.addEventListener('click', function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var b = t.closest('[data-tf-open]'); if (b) { e.preventDefault(); openRow(T.cur[+b.getAttribute('data-tf-open')]); return; }
    b = t.closest('[data-tf-all]'); if (b) { e.preventDefault(); T.page = b.getAttribute('data-tf-all') || 'all'; changed(); try { window.scrollTo(0, 0); } catch (x) { } return; }
    b = t.closest('[data-tf-back]'); if (b) { e.preventDefault(); T.page = ''; changed(); return; }
  });
  document.addEventListener('keydown', function (e) { if (e.key !== 'Enter' && e.key !== ' ') return; var b = e.target && e.target.closest && e.target.closest('[data-tf-open]'); if (b) { e.preventDefault(); openRow(T.cur[+b.getAttribute('data-tf-open')]); } });
  document.addEventListener('change', function (e) {
    var t = e.target; if (!t || !t.getAttribute) return;
    var f = t.getAttribute('data-tf-f');
    if (f === 'person') T.person = t.value;
    else if (f === 'type1') { T.types = {}; if (t.value) T.types[t.value] = true; }
    else if (f === 'days') { T.days = +t.value || 30; load(true, T.loadedJob); }
    else if (f === 'job') { if (window.dashSetJob) window.dashSetJob(t.value); T.page = t.value || 'all'; }
    else if (t.hasAttribute('data-tf-t')) { var k = t.getAttribute('data-tf-t'); if (!k) T.types = {}; else T.types[k] = t.checked; }
    else return;
    changed();
  });

  window.BFTeamFeed = {
    init: function (o) { o = o || {}; T.base = o.base || T.base; T.key = o.key || T.key; if (o.onChange) T.onChange = o.onChange; if (T.key !== T.lastKey) { T.lastKey = T.key; T.ok = false; T.rows = []; T.page = ''; T.loadedJob = ''; } load(true, T.loadedJob); },
    ready: function () { return T.ok && !T.off; },   /* false = the server did not (yet) say the feed is on: callers draw what they drew before */
    html: html,
    page: function () { return T.ok && !T.off ? T.page || '' : ''; },
    closePage: function () { T.page = ''; },
    refresh: function () { load(true, T.loadedJob); },
    _state: T, _merged: merged, _legacyRow: legacyRow
  };
})();
