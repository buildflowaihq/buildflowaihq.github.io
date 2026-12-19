/* BuildFlowAI phone shell. The phone layout of the same app: job picker, Ask BF mic and menu on top; Home / Schedule / + / To-do / Ask BF on the bottom.
   Home, Schedule and Daily Logs are drawn here from the app's own data (window.dashPhoneData). Every other screen is the app's existing screen, opened from More or a Home tile.
   Ask BF and To-do are the app's own screens and stay one tap away. Menu names and order come from the app (window.dashNav), never from this file.
   OFF by default. Turned on per device with ?ps=1 (off with ?ps=0) or the Settings switch under More, or for everyone by phone-shell.json ({"enabled":true,"who":[]}).
   There is no desktop view on a phone (Michael 12/7): the phone always gets the phone version, like the BT app. */
(function () {
  'use strict';
  var msgRows = [], KEY = 'bf-ps', on = false, built = false, cfg = { enabled: false, who: [] }, sheet = '', more = '', pending = null, landed = false;
  var logFiles = [], logBusy = '', logErr = '', cdProp = null, cdDate = '', cdBusy = '', homeOn = 1, moreOpen = {}, mMonth = '', mDay = '', view = '', homeTab = 'sum', sMode = 'list', sRange = 'week', gStart = '', restored = false, mv = null, vis = 'int', shares = { int: true, sub: false, cli: false }, shareTouched = false, logTitle = '', lastHtml = '', logDraft = '';
  var $ = function (id) { return document.getElementById(id); };
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
  /* photos on a half-typed log survive a reload / the camera reloading the page (IndexedDB; Kyle's 12/17 lost-photo case) */
  var idbFiles = (function () {
    function db(cb) { try { var r = indexedDB.open('bf-logdraft', 1); r.onupgradeneeded = function () { r.result.createObjectStore('f'); }; r.onsuccess = function () { cb(r.result); }; r.onerror = function () { cb(null); }; } catch (x) { cb(null); } }
    return {
      save: function (arr) { db(function (d) { if (!d) return; try { var tx = d.transaction('f', 'readwrite'), os = tx.objectStore('f'); if (arr.length) os.put(arr.map(function (f) { return { name: f.name || 'photo.jpg', type: f.type || 'image/jpeg', blob: f }; }), 'files'); else os.delete('files'); } catch (x) { } }); try { if (arr.length) localStorage.setItem('bf-logfiles', '1'); else localStorage.removeItem('bf-logfiles'); } catch (x) { } },
      load: function (cb) { db(function (d) { if (!d) return cb([]); try { var g = d.transaction('f', 'readonly').objectStore('f').get('files'); g.onsuccess = function () { cb((g.result || []).map(function (o) { try { return new File([o.blob], o.name, { type: o.type }); } catch (x) { return o.blob; } })); }; g.onerror = function () { cb([]); }; } catch (x) { cb([]); } }); }
    };
  })();
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  /* A phone is never left on the old layout by a saved flag (Michael 12/7: no desktop view on a phone). ?ps=1 turns the phone view on for good; ?ps=0 and the Settings switch only turn it off for this visit (session), so a device cannot get stuck off. */
  var qs = location.search.match(/[?&]ps=([01])/);
  function sess(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { return null; } }
  if (qs) { if (qs[1] === '1') { store(KEY, '1'); sess(KEY, null); } else sess(KEY, '0'); }
  if (store(KEY) === '0') store(KEY, null);   /* an old saved off flag from earlier builds is dropped */

  function narrow() { if (window.innerWidth <= 720) return true; try { return ('ontouchstart' in window || navigator.maxTouchPoints > 0) && Math.min(screen.width, screen.height) <= 500; } catch (e) { return false; } }   /* a real phone is a phone even when its browser asks for the desktop site (same test as the app's realPhone) */
  function me() { var m = String(window.__bfMe || '').toLowerCase(); if (m) return m; try { var c = JSON.parse(localStorage.getItem('abf_me') || 'null'); return String((c && c.me) || '').toLowerCase(); } catch (e) { return ''; } }
  function wanted() {
    if (sess(KEY) === '0') return false; var o = store(KEY); if (o === '1') return true;
    if (!cfg.enabled) return false;
    if (!cfg.who || !cfg.who.length) return true;
    var m = me(); if (!m) return false;
    return cfg.who.some(function (w) { w = String(w).toLowerCase(); return w === m || w === 'sha256:' + sha256(m); });   /* a person can be listed by the SHA-256 of their sign-in, so this public file holds no email */
  }
  function sha256(str) {
    var K = [], P = [], i, j, c = 0, h = [], u = unescape(encodeURIComponent(str)), w = [], l = u.length * 8;
    function r(x, n) { return (x >>> n) | (x << (32 - n)); }
    for (i = 2; c < 64; i++) { for (j = 2; j * j <= i && i % j; j++); if (j * j > i) { h[c] = (Math.pow(i, .5) * 4294967296) | 0; K[c++] = (Math.pow(i, 1 / 3) * 4294967296) | 0; } }
    h = h.slice(0, 8); u += '\x80'; while (u.length % 64 - 56) u += '\x00';
    for (i = 0; i < u.length; i++) w[i >> 2] |= u.charCodeAt(i) << ((3 - i) % 4) * 8;
    w[w.length] = (l / 4294967296) | 0; w[w.length] = l | 0;
    for (j = 0; j < w.length;) {
      var a = w.slice(j, j += 16), o = h.slice(0), t;
      for (i = 0; i < 64; i++) {
        var w15 = a[i - 15], w2 = a[i - 2], a0 = o[0], e0 = o[4];
        var t1 = o[7] + (r(e0, 6) ^ r(e0, 11) ^ r(e0, 25)) + ((e0 & o[5]) ^ (~e0 & o[6])) + K[i] + (a[i] = i < 16 ? a[i] : (a[i - 16] + (r(w15, 7) ^ r(w15, 18) ^ (w15 >>> 3)) + a[i - 7] + (r(w2, 17) ^ r(w2, 19) ^ (w2 >>> 10))) | 0);
        t = (r(a0, 2) ^ r(a0, 13) ^ r(a0, 22)) + ((a0 & o[1]) ^ (a0 & o[2]) ^ (o[1] & o[2]));
        o = [(t1 + t) | 0].concat(o); o[4] = (o[4] + t1) | 0; o.length = 8;
      }
      for (i = 0; i < 8; i++) h[i] = (h[i] + o[i]) | 0;
    }
    var out = ''; for (i = 0; i < 8; i++) for (j = 3; j + 1; j--) { var b = (h[i] >> (j * 8)) & 255; out += (b < 16 ? '0' : '') + b.toString(16); }
    return out;
  }
  function recents() { try { return JSON.parse(localStorage.getItem('bf-recent-jobs') || '[]'); } catch (e) { return []; } }
  function pushRecent(id) { if (!id || id === 'all') return; try { var r = recents().filter(function (x) { return x !== id; }); r.unshift(id); localStorage.setItem('bf-recent-jobs', JSON.stringify(r.slice(0, 5))); } catch (e) { } }
  function jobs() { try { return (window.dashJobs && window.dashJobs()) || []; } catch (e) { return []; } }
  function curJob() { try { return window.dashJob ? window.dashJob() : 'all'; } catch (e) { return 'all'; } }
  function jobName() { var c = curJob(), j = jobs().filter(function (x) { return x.id === c; })[0]; return j ? j.name : 'All jobs'; }
  /* The Schedule uses the SAME full items the desktop Schedule shows (real start, length, links, colors, ids), loaded from the schedule service per job. The dashboard's own week list only has one row per day with no ids, so it cannot be edited or drawn as bars. */
  var SCHED_URL = 'https://kdb-schedule.mekovacs22.workers.dev', wcache = {}, wbusy = {};
  function wid(e) { return String(e.item || '').split(':')[0]; }
  function wload(w) {
    wload.seen = wload.seen || {};
    if (wcache[w] || wbusy[w]) return; wbusy[w] = 1;
    var k = ''; try { k = localStorage.getItem('abf_k') || ''; } catch (x) { }
    fetch(SCHED_URL + '/api/items?job=' + encodeURIComponent(w), { headers: { Authorization: 'Bearer ' + k } }).then(function (r) { return r.json(); })
      .then(function (j) { wcache[w] = { at: Date.now(), items: j.items || [], base: j.baseline || null }; }).catch(function () { wcache[w] = { at: Date.now(), items: null }; })
      .then(function () { wbusy[w] = 0; lastHtml = ''; paint(); if (window.bfSummaryRefresh && !wload.seen[w]) { wload.seen[w] = 1; setTimeout(function () { try { window.bfSummaryRefresh(); } catch (e) { } }, 50); } });
  }
  window.bfSchedRefresh = function () { wcache = {}; wbusy = {}; lastHtml = ''; paint(); };
  function fullSched(d) {
    var wj = {}; d.sched.forEach(function (e) { var w = wid(e); if (w && !wj[w]) wj[w] = e; });
    var ws = Object.keys(wj); if (!ws.length) return d;
    var ready = true; ws.forEach(function (w) { if (!wcache[w] || (Date.now() - wcache[w].at > 60000 && !wbusy[w] && (delete wcache[w], true))) { ready = false; wload(w); } else if (!wcache[w].items) ready = false; });
    if (!ready) return d;
    var out = d.sched.filter(function (e) { return !wid(e); }), g = {};
    ws.forEach(function (w) { (wcache[w].items || []).forEach(function (i) { g[i.id] = i; }); });
    ws.forEach(function (w) {
      var base = wj[w], jc = base.color || '';
      wcache[w].items.forEach(function (i) {
        if (i.status === 'deleted') return;   /* 12/18 Kyle: a removed item kept showing on the phone, so he removed it three more times */
        var rel = []; (i.links || []).forEach(function (l) { var q = g[l.from]; if (q) rel.push({ k: 'Starts after', title: q.titleClean || q.title }); });
        Object.keys(g).forEach(function (id) { ((g[id] && g[id].links) || []).forEach(function (l) { if (l.from === i.id && g[id].job === i.job) rel.push({ k: 'Then', title: g[id].titleClean || g[id].title }); }); });
        var c = String(i.color || i.displayColor || ''), sd = String(i.start || '').slice(0, 10), ed = String(i.end || sd).slice(0, 10), as = i.assignees || [];
        out.push({ date: sd, end: ed < sd ? sd : ed, job: w, jobName: base.jobName, title: i.titleClean || i.title, time: i.timeLabel || '', note: i.note || '', who: as.map(function (a) { return a && a.name ? a.name : a; }).join(', '), done: !!(i.progress >= 100 || i.status === 'complete' || i.status === 'done'), id: i.id, lf: (i.links || []).map(function (l) { return l.from; }), wd: i.workDays || 0, prog: i.progress || 0, as: as.slice(0, 8), rel: rel.slice(0, 12), color: /^#[0-9a-f]{3,8}$/i.test(c) ? c : jc, raw: i, base: ((wcache[w].base || {}).items || {})[i.id] || null, baseAt: (wcache[w].base || {}).at || '' });
      });
    });
    var r = {}; for (var kk in d) r[kk] = d[kk]; r.sched = out; r.full = true; return r;
  }
  window.bfFullSched = function () { try { var d = window.dashPhoneData && window.dashPhoneData(); return d ? fullSched(d) : null; } catch (e) { return null; } };
  function data() { try { var d = (window.dashPhoneData && window.dashPhoneData()) || null; return d ? fullSched(d) : d; } catch (e) { return null; } }
  function pages() { var o = {}; try { ((window.dashNav && window.dashNav()) || []).forEach(function (g) { g.pages.forEach(function (p) { o[p.id] = 1; }); }); } catch (e) { } return o; }
  function click(id) { var b = $(id); if (b) b.click(); }
  function tab(t) { view = ''; paint(); if (window.showTab) window.showTab(t); sync(); }
  function fillTodos() { var h = $('psTodoHost'); if (!h || !window.bfMyTodoItems || !window.bfTodoCardFor) return; try { window.bfMyTodoItems(curJob()).slice(0, 3).forEach(function (t) { var c = window.bfTodoCardFor(t); if (c) h.appendChild(c); }); } catch (e) { } }
  window.bfTodosChanged = function () { if (view === 'home') { lastHtml = ''; paint(); } };
  var listJump = false;   /* keep the List pinned on today until the person touches it (the full items arrive a moment after the first draw) */
  ['touchstart', 'wheel', 'mousedown'].forEach(function (ev) { document.addEventListener(ev, function () { listJump = false; }, { capture: true, passive: true }); });
  function setView(v) { if (v === 'sched') listJump = true; view = v; try { if (v === 'compose') localStorage.setItem('bf-logopen', String(Date.now())); else localStorage.removeItem('bf-logopen'); } catch (x) { } if (window.showTab) window.showTab('dash'); lastHtml = ''; closeAll(); paint(); sync(); }
  /* + sheet rows open the app's own manual forms (form first); Say it instead is the chip on each form */
  var FORMS = { co: { pg: 'co', sel: '[data-bf-new="co"]', say: 'sayj:Change order on| ' }, msg: { pg: 'msgs', sel: '[data-mnew]', say: 'sayj:Email| about' }, po: { pg: 'fpo', sel: '[data-bf-new="po"]', say: 'sayj:PO| on ' }, bill: { pg: 'fbills', sel: '[data-bf-bnew]', say: 'sayj:Record a bill| on ' } };
  var formBack = null, formWatch = 0;
  function rememberBack() { var kb = document.querySelector('#psBar button.on'); formBack = { view: view, page: window.dashPage ? window.dashPage() : '', key: kb ? kb.getAttribute('data-ps') : '' }; }
  function goBack() { var b = formBack; formBack = null; clearInterval(formWatch); if (!b) return; if (b.view) setView(b.view); else if (b.key === 'todo') tab('todo'); else if (b.key === 'ask') tab('chat'); else if (b.page && window.dashGoPage) { closeAll(); if (window.showTab) window.showTab('dash'); window.dashGoPage(b.page); sync(); } }
  function watchBack() { var seen = false, n = 0; clearInterval(formWatch); formWatch = setInterval(function () { n++; var open = !!document.querySelector('.bf-modal, #dash .dk-mc'); if (open) seen = true; else if (seen) goBack(); if (!seen && n > 150) { clearInterval(formWatch); formBack = null; } if (n > 1500) clearInterval(formWatch); }, 400); }
  function openForm(k) {
    rememberBack(); watchBack();
    var F = FORMS[k], go = function () {
      dashTo(F.pg); var n = 0, t = setInterval(function () { n++; var b = document.querySelector('#dash ' + F.sel); if (b) { clearInterval(t); b.click(); } else if (n > 40) { clearInterval(t); act(F.say); } }, 200);
    };
    if (curJob() === 'all') { pending = go; openSheet('job'); } else { closeAll(); go(); }
  }
  function closeForms() { var x = document.querySelector('.bf-modal [data-bf-close],.bf-modal [data-x]'); if (x) x.click(); var c = document.querySelector('.dk-mc [data-mcancel]'); if (c) c.click(); }
  /* give the forms the dash and finance draw themselves the same title row: Close top left, Say it instead top right */
  function decorateForms() {
    if (!document.body.classList.contains('ps-on')) return;
    var hs = document.querySelectorAll('.bf-modal .bf-head'), i, h, t, say;
    for (i = 0; i < hs.length; i++) {
      h = hs[i]; if (h.querySelector('.ps-bk')) continue; t = (h.textContent || '').trim();
      say = /^Bill/.test(t) ? 'Record a bill on ' : /^Change order/.test(t) ? 'Change order on ' : /^(Purchase order|PO)/.test(t) ? 'PO on ' : '';
      h.insertAdjacentHTML('afterbegin', '<button type="button" class="ps-bk" data-ps-act="formclose">&lsaquo; Close</button>');
      if (say) h.insertAdjacentHTML('beforeend', sayChip('saym:' + say + (curJob() === 'all' ? '' : jobName()) + ': '));
    }
    var ms = document.querySelectorAll('#dash .dk-mc'), f;
    for (i = 0; i < ms.length; i++) {
      f = ms[i]; if (f.querySelector('.ps-fh')) continue; var ji = window.bfJobInfo ? window.bfJobInfo() : null;
      f.insertAdjacentHTML('afterbegin', '<div class="ps-fh"><button type="button" class="ps-bk" data-ps-act="formclose">&lsaquo; Close</button><b>New message</b>' + sayChip('saym:Email ' + (ji && ji.first ? ji.first + ' ' : '') + 'about') + '</div>');
    }
  }
  try { new MutationObserver(function () { decorateForms(); }).observe(document.body, { childList: true, subtree: true }); } catch (e) { }
  function lastFin() { return store('bf-lastfin') || ''; }   /* the last Financial page opened on this phone */
  function lastFirst(pages) { var l = lastFin(), i; for (i = 0; i < pages.length; i++) if (pages[i].id === l && /^f/.test(l)) return [pages[i]].concat(pages.slice(0, i), pages.slice(i + 1)); return pages; }
  document.addEventListener('click', function (e) {
    if (!document.body.classList.contains('ps-on')) return; var c = e.target && e.target.closest && e.target.closest('.dk-curjob .dk-av,.dk-people .dk-av'); if (!c) return;
    var nm = c.getAttribute('title') || '', pr = window.bfPerson ? window.bfPerson(nm) : null; e.preventDefault(); e.stopPropagation();
    window.__psPerson = pr || { name: nm }; openSheet('person');
  }, true);
  /* every phone number and email on the phone screens is tappable: call, text, mail */
  var PH = /(\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b)|([^\s@,;<>()]+@[^\s@,;<>()]+\.[A-Za-z]{2,})/g;
  function linkify() {
    if (!document.body.classList.contains('ps-on')) return;
    var roots = document.querySelectorAll('#dash-main dd, #dash-main td, #dash-main .kv, #dash-main .dk-pa, #dash-main .dk-ct'), i, w, n, nodes;
    for (i = 0; i < roots.length; i++) {
      w = document.createTreeWalker(roots[i], NodeFilter.SHOW_TEXT, null); nodes = [];
      while ((n = w.nextNode())) { if (n.parentNode && n.parentNode.closest && !n.parentNode.closest('a,button,script,style,input,textarea,select') && PH.test(n.nodeValue)) nodes.push(n); PH.lastIndex = 0; }
      nodes.forEach(function (t) {
        var html = esc(t.nodeValue).replace(/(\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b)|([^\s@,;&<>()]+@[^\s@,;&<>()]+\.[A-Za-z]{2,})/g, function (m, ph, em) { return ph ? '<a class="ps-tel" href="tel:' + ph.replace(/[^\d]/g, '') + '">' + ph + '</a>' : '<a class="ps-tel" href="mailto:' + em + '">' + em + '</a>'; });
        if (html === esc(t.nodeValue)) return; var sp = document.createElement('span'); sp.innerHTML = html; t.parentNode.replaceChild(sp, t);
      });
    }
  }
  try { var lk = null; new MutationObserver(function () { if (lk) return; lk = setTimeout(function () { lk = null; linkify(); }, 150); }).observe(document.body, { childList: true, subtree: true }); } catch (e) { }
  function dashTo(pg) { closeAll(); view = ''; paint(); if (window.showTab) window.showTab('dash'); var n = 0, t = setInterval(function () { n++; if (window.dashGoPage) { clearInterval(t); window.dashGoPage(pg); sync(); } else if (n > 40) clearInterval(t); }, 150); }
  function say(text, send) { closeAll(); tab('chat'); if (window.chatDraft) window.chatDraft(text); if (send) setTimeout(function () { click('send'); }, 350); }

  // ---------- dates ----------
  var iso = function (d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
  var parse = function (s) { return new Date(s + 'T12:00'); };
  var fmt = function (s, o) { return parse(s).toLocaleDateString('en-US', o); };
  function workday(s, n) { var d = parse(s); while (n > 0) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) n--; } while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1); return iso(d); }
  function nextMonday(s) { var d = parse(s); do { d.setDate(d.getDate() + 1); } while (d.getDay() !== 1); return iso(d); }
  function weekEnd(s) { var d = parse(s), dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() + (6 - dow)); return iso(d); }

  var CSS = '' +
    'body.ps-on .tools{display:flex!important;align-items:center;gap:8px}body.ps-on .tools .spacer{display:none}body.ps-on .tools .ideabulb{margin-left:auto}body.ps-on .tool.bigmic{width:44px;height:44px;box-shadow:none}body.ps-on .tool.bigmic svg{width:22px;height:22px}body.ps-on .dk-fabw,body.ps-on .dash .dk-mnav,body.ps-on #call,body.ps-on .top>*:not(#bellBtn){display:none!important}body.ps-on.ps-ask #psMic,body.ps-on.ps-ask #psTop{display:none!important}body.ps-on .app>.top{pointer-events:none}body.ps-on .app>.top #bellBtn{pointer-events:auto}body.ps-on .app>.top{display:flex!important;position:absolute;right:12px;top:calc(12px + env(safe-area-inset-top,0px));z-index:35;padding:0;margin:0;background:none;border:0;min-height:0}body.ps-on .app{position:relative;padding-bottom:calc(84px + env(safe-area-inset-bottom,0px))!important;box-sizing:border-box}body.ps-on #psTop{padding-left:56px!important}body.ps-on:not(.ps-ask) .app>.top{left:10px!important;right:auto!important}body.ps-on.ps-ask .app>.top{right:10px!important;left:auto!important;width:auto!important;bottom:auto!important;transform:none!important}body.ps-on.ps-ask .app{padding-top:calc(52px + env(safe-area-inset-top,0px))}' +
    'body.ps-on.ps-view #dash,body.ps-on.ps-view #chat,body.ps-on.ps-view #todo{display:none!important}' +
    'body.ps-on.ps-view .app{padding-bottom:0!important}' +
    'body.ps-on .app{height:calc(var(--app-h,100dvh) - 66px - env(safe-area-inset-bottom,0px));padding-top:max(8px,env(safe-area-inset-top))}' +
    '#psTop,#psBar,#psPage{display:none}' +
    'body.ps-on #psTop{display:flex;align-items:center;gap:8px;padding:2px 0 10px;flex:none}' +
    '#psTop .ps-job{flex:1;min-width:0;display:flex;align-items:center;gap:8px;min-height:48px;padding:0 14px;border-radius:14px;border:1px solid var(--line,#33373D);background:var(--card,#1F2226);color:var(--ink,#F1EEE6);font:inherit;font-weight:600;font-size:16px;text-align:left;cursor:pointer}' +
    '#psTop .ps-jt{flex:1;min-width:0;display:flex;flex-direction:column;line-height:1.15}#psTop .ps-jt span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '#psTop .ps-jt small{font-size:11px;font-weight:500;letter-spacing:.04em;text-transform:uppercase;color:var(--muted,#A9A79F)}' +
    '#psTop .ps-job.all{border-style:dashed}#psTop .ps-job.one{border-color:var(--accent,#B4EE3A)}' +
    '#psTop .ps-logo{flex:none;width:44px;height:44px;padding:0;border:0;background:none;border-radius:12px;overflow:hidden;cursor:pointer}#psTop .ps-logo img{display:block;width:44px;height:44px}' +
    '#psTop .ps-sq{flex:none;width:48px;height:48px;border-radius:14px;display:flex;align-items:center;justify-content:center;cursor:pointer;border:1px solid var(--line,#33373D);background:var(--card,#1F2226);color:var(--ink,#F1EEE6)}' +
    '#psTop .ps-more{flex:none;width:56px;min-height:56px;padding:0;border:0;background:none;color:var(--ink,#F1EEE6);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font:inherit;font-size:12px;font-weight:600;cursor:pointer}#psTop .ps-more svg{width:32px;height:32px;stroke-width:2.4}' +
    '#psTop .ps-sq.mic{background:var(--accent,#B4EE3A);color:#15180F;border:0}#psTop .ps-sq svg{width:26px;height:26px}' +
    'body.ps-on #psPage{display:block;flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:2px 0 24px;color:#F1EEE6}' +
    'body.ps-on:not(.ps-view) #psPage{display:none}' +
    'body.ps-on #psBar,body.ps-ask.ps-phone #psBar{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));position:fixed;left:0;right:0;bottom:0;z-index:60;height:calc(66px + env(safe-area-inset-bottom,0px));padding:0 6px env(safe-area-inset-bottom,0px);background:#1A1C20;border-top:1px solid #2A2E33;align-items:center}' +
    '#psBar button{background:none;border:0;color:#A9A79F;min-height:56px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font:inherit;font-size:12px;font-weight:600;cursor:pointer;position:relative}' +
    '#psBar button.on{color:var(--accent,#B4EE3A);font-weight:800}#psBar button.on:not(.ps-plus)::before{content:"";position:absolute;top:0;left:22%;right:22%;height:3px;border-radius:0 0 3px 3px;background:var(--accent,#B4EE3A)}#psBar button.on:not(.ps-plus) svg{stroke-width:2.6}#psBar svg{width:24px;height:24px}' +
    '#psBar .ps-plus{margin-top:-26px;width:64px;height:64px;min-height:0;justify-self:center;border-radius:50%;background:var(--accent,#B4EE3A);color:#15180F;border:5px solid #16181B;box-shadow:0 6px 18px rgba(0,0,0,.5)}' +
    '#psBar .ps-plus svg{width:30px;height:30px}' +
    '#psBar .ps-badge{position:absolute;top:4px;left:calc(50% + 6px);min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#E8796E;color:#fff;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center}' +
    '.psp-fr{display:flex;justify-content:space-between;gap:14px;padding:9px 0;border-bottom:1px solid #2A2E33}.psp-fr:last-child{border-bottom:0}.psp-fr span{color:#A9A79F;font-size:13px;flex:none}.psp-fr b{font-size:15px;text-align:right;overflow-wrap:anywhere}.psp-back{background:none;border:0;color:#B4EE3A;font:inherit;font-size:16px;font-weight:600;min-height:44px;padding:0;cursor:pointer}.psp-save.alt{background:#1F2226;color:#F1EEE6;border:1px solid #33373D}' +
    '.psp-card{background:#1F2226;border:1px solid #2A2E33;border-radius:16px;padding:14px 16px;margin-bottom:12px}' +
    '.psp-h{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:2px 0 10px}.psp-h b{font-size:20px}' +
    '.psp-seg{display:flex;background:#1F2226;border:1px solid #33373D;border-radius:999px;padding:2px;margin-bottom:10px}' +
    '.psp-seg button{flex:1;border:0;background:none;color:#A9A79F;border-radius:999px;padding:6px 4px;font:inherit;font-size:13px;cursor:pointer;min-height:44px}' +
    '.psp-seg button.on{background:#F1EEE6;color:#16181B;font-weight:600}' +
    '.psp-btn{min-height:44px;padding:0 16px;border-radius:12px;background:#B4EE3A;color:#15180F;border:0;font:inherit;font-weight:700;font-size:14px;cursor:pointer}' +
    '.psp-nudge{display:block;width:100%;text-align:left;background:#1F2226;border:1px dashed #5E7A2A;border-radius:14px;padding:12px 14px;margin-bottom:12px;font:inherit;font-size:14px;color:#B4EE3A;min-height:48px;cursor:pointer}' +
    '.psp-qa{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-bottom:12px}' +
    '.psp-qa button{min-height:76px;background:#262A2F;border:1px solid #33373D;border-radius:16px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;color:#F1EEE6;font:inherit;font-weight:600;font-size:13px;cursor:pointer}' +
    '.psp-qa button.pri{background:#B4EE3A;color:#15180F;border:0}.psp-qa button.gold{color:#F2C86B}' +
    '.psp-qa svg,.psp-tiles svg{width:26px;height:26px}' +
    '.psp-tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}' +
    '.psp-tiles button{min-height:84px;background:#1F2226;border:1px solid #2A2E33;border-radius:16px;padding:10px 6px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;color:#F1EEE6;font:inherit;font-weight:700;font-size:14px;cursor:pointer}' +
    '.psp-tiles small{color:#A9A79F;font-size:12px;font-weight:400}' +
    '.psp-ev{display:flex;gap:10px;font-size:15px;margin-top:8px}.psp-ev .t{color:#B4EE3A;font-weight:600;width:64px;flex:none}' +
    '.psp-muted{color:#A9A79F;font-size:13px}' +
    '#psPh{display:none}body.ps-on #psPh.show{display:flex;align-items:center;gap:10px;padding:0 0 10px}' +
    '#psPh .ps-back{min-height:44px;padding:0 14px;border-radius:12px;border:1px solid #33373D;background:#1F2226;color:#F1EEE6;font:inherit;font-size:15px;font-weight:600;cursor:pointer}#psPh b{font-size:20px}' +
    'body.ps-on #dash .dk-as{display:none}' +
    'body.ps-on #dash .dk-top{display:none}' +
    'body.ps-on #dash .dk-mr{grid-template-columns:1fr!important;gap:2px;white-space:normal}body.ps-on #dash .dk-mr span{white-space:normal;font-size:13px;color:#9a978f}body.ps-on #dash .dk-mr span:nth-child(3){order:-1;font-size:16px;color:#F1EEE6}body.ps-on #dash .dk-mr span:nth-child(1)::before{content:"To: "}body.ps-on #dash .dk-mr span:nth-child(2)::before{content:"From: "}body.ps-on #dash .dk-mr span:nth-child(4){order:3}body.ps-on #dash .dk-mr span:nth-child(3)::before{content:"Subject: ";font-size:13px;font-weight:400;color:#9a978f}body.ps-on #dash .dk-mr span:nth-child(4)::before{content:"Date: "}' +
    'body.ps-on #dash .dk-fr{display:grid!important;grid-template-columns:1fr auto;gap:2px 10px;align-items:center;padding:6px 0}body.ps-on #dash .dk-fr>span:nth-child(2){grid-row:2;font-size:12px;color:#A9A79F}body.ps-on #dash .dk-fr>span:nth-child(3){grid-row:1;grid-column:2;font-size:13px;color:#A9A79F}' +
    'body.ps-on #dash table{display:block;width:100%;border:0}body.ps-on #dash table thead{display:none}body.ps-on #dash table tbody{display:block}body.ps-on #dash table tr{display:flex;flex-wrap:wrap;gap:2px 12px;padding:10px 0;border-bottom:1px solid #2A2E33}body.ps-on #dash table td{display:block;border:0;padding:0;font-size:13px;color:#A9A79F}body.ps-on #dash table td:first-child{flex:1 1 100%;font-size:15px;font-weight:600;color:#F1EEE6}' +
    'body.ps-on #dash .tw{overflow:visible}body.ps-on #dash table.bf-click tbody{display:flex;flex-direction:column;gap:10px}' +
    'body.ps-on #dash table.bf-click tr{display:flex;flex-direction:column;gap:6px;padding:14px;border:1px solid #2A2E33;border-radius:16px;background:#1F2226;cursor:pointer}' +
    'body.ps-on #dash table.bf-click td{display:flex;justify-content:space-between;gap:12px;font-size:14px;color:#F1EEE6}body.ps-on #dash table.bf-click td:empty{display:none}' +
    'body.ps-on #dash table.bf-click td[data-l]::before{content:attr(data-l);color:#A9A79F;font-size:12px;text-transform:uppercase;letter-spacing:.04em;flex:none;align-self:center}' +
    'body.ps-on #dash table.bf-click td:nth-child(1),body.ps-on #dash table.bf-click td:nth-child(2){font-size:16px;font-weight:700}' +
    'body.ps-on #dash table.bf-click tfoot{display:none}' +
    'body.ps-on #dash table.bf-click td:nth-child(1)::before,body.ps-on #dash table.bf-click td:nth-child(2)::before{display:none}body.ps-on #dash table.bf-click td:nth-child(1),body.ps-on #dash table.bf-click td:nth-child(2){justify-content:flex-start}' +
    'body.ps-on #dash .bf-btabs{display:flex;overflow-x:auto;gap:8px;flex-wrap:nowrap;-webkit-overflow-scrolling:touch;padding-bottom:6px}body.ps-on #dash .bf-btab{flex:none;white-space:nowrap}' +
    'body.ps-on #dash .ch .dk-src{display:none}' +
    'body.ps-on #dash .card{border-radius:16px;padding:14px}' +
    'body.ps-on #dash button,body.ps-on #dash .chip,body.ps-on #dash select,body.ps-on #dash input,body.ps-on #dash summary{min-height:44px}' +
    'body.ps-on #dash input,body.ps-on #dash select,body.ps-on #dash textarea{font-size:16px;max-width:100%}' +
    '#psPn .ps-f{margin:0 0 12px}#psPn .ps-f label{display:block;font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:#A9A79F;margin-bottom:6px}#psPn .ps-f input{width:100%;min-height:48px;border-radius:12px;border:1px solid #33373D;background:#15171A;color:#F1EEE6;font:inherit;font-size:16px;padding:0 12px}#psPn .ps-fv{min-height:48px;display:flex;align-items:center;font-size:16px;font-weight:600}' +
    '.psp-h2{font-weight:700;font-size:17px;margin:14px 2px 10px}.psp-lnk2{margin:-2px 0 6px}#psPage .item .t{font-size:15px;line-height:1.25;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}#psTodoHost .item{padding:10px 12px 8px;margin-bottom:8px}#psTodoHost .item .meta{font-size:12px;margin-top:2px}#psTodoHost .item .d{font-size:13px;line-height:1.3;margin-top:4px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}#psTodoHost .item .auto{display:none}#psTodoHost .item .q{font-size:13px;margin-top:6px;line-height:1.3}#psTodoHost .item .mi{width:16px;height:16px;line-height:16px;font-size:11px}#psTodoHost .item .acts{margin-top:8px;gap:6px;flex-wrap:nowrap}#psTodoHost .item .acts button{min-height:36px;padding:4px 12px;font-size:13px;border-radius:10px;white-space:nowrap}#psTodoHost .item .acts button:nth-child(n+3){display:none}#psPage .item .meta{font-size:12px}' +
    '.psp-msg{display:block;width:100%;text-align:left;background:none;border:0;border-top:1px solid rgba(255,255,255,.08);color:inherit;font:inherit;padding:10px 0;margin:0;min-height:44px;cursor:pointer;-webkit-tap-highlight-color:rgba(255,255,255,.08)}.psp-msg:first-of-type{border-top:0}.psp-m1{display:flex;align-items:center;gap:8px;justify-content:space-between}.psp-m1 b{font-size:15px;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.psp-ud{flex:none;width:8px;height:8px;border-radius:50%;background:#B4EB3E;margin-right:-2px}.psp-m2{display:block;font-size:14px;margin-top:2px}.psp-mn{display:inline-block;font-size:11px;padding:0 6px;border-radius:9px;background:rgba(255,255,255,.12)}.psp-st{display:inline-block;font-size:11px;font-weight:600;padding:1px 7px;border-radius:9px;white-space:nowrap;background:#3a3f45;color:#ddd}.psp-st-needs{background:#f5c04a;color:#3a2a00}.psp-st-ans{background:#2f4a3a;color:#bfe8cf}.psp-st-wait{background:#33405c;color:#cfdcff}' +
    '.psp-clamp{-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}' +
    '.psp-mh{display:flex;align-items:center;justify-content:space-between;margin:2px 0 8px}.psp-mh b{font-size:17px}.psp-mh button{width:44px;height:44px;border:0;border-radius:12px;background:#262A2F;color:#F1EEE6;font-size:24px;cursor:pointer}' +
    '.psp-h + .psp-seg{position:sticky;top:8px;z-index:3;box-shadow:0 0 0 8px #15171A}' +
    '.psp-wd{display:grid;grid-template-columns:repeat(7,1fr);margin-bottom:2px}.psp-wd i{font-style:normal;text-align:center;font-size:11px;color:#A9A79F}.psp-wk{border-top:1px solid #2A2E33;padding-bottom:6px;background:linear-gradient(to right,rgba(255,255,255,.05) 14.2857%,transparent 14.2857% 85.7143%,rgba(255,255,255,.05) 85.7143%)}.psp-wn{display:grid;grid-template-columns:repeat(7,1fr)}.psp-wn span{text-align:center;font-size:12px;color:#F1EEE6;padding:3px 0}.psp-wn span.out{color:#5E6166}.psp-wn span.td{background:#B4EE3A;color:#0E1012;font-weight:700;border-radius:11px;width:22px;margin:1px auto 0;padding:2px 0}' +
    '.psp-wl{display:grid;grid-template-columns:repeat(7,1fr);gap:0 2px;margin-top:2px}.psp-bar{display:block;min-height:22px;padding:0 4px;border:0;font-size:11px;line-height:22px;font-weight:600;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;min-width:0}.psp-bar.done{opacity:.55;text-decoration:line-through}' +
    '.psp-mg{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin-bottom:10px}.psp-mg i{font-style:normal;text-align:center;font-size:12px;color:#A9A79F;padding:2px 0}.psp-mg button{min-height:46px;border:1px solid #2A2E33;border-radius:10px;background:#1F2226;color:#F1EEE6;font:inherit;font-size:14px;display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;padding:0}.psp-mg button{position:relative;overflow:visible;justify-content:flex-start!important;padding-top:5px!important}.psp-mg button u{position:absolute;left:0;right:0;bottom:4px;height:18px;text-decoration:none;display:block}.psp-mg button u s{position:absolute;height:4px;background:#B4EE3A;text-decoration:none;display:block}.psp-mg button u i{position:absolute;right:3px;bottom:-1px;font-style:normal;font-size:9px;color:#A9A79F;line-height:8px}.psp-gh{display:grid;grid-template-columns:repeat(4,1fr);font-size:11px;color:#A9A79F;margin:0 0 6px;text-align:left}.psp-gr{display:block;width:100%;text-align:left;background:none;border:0;color:inherit;font:inherit;padding:6px 0;min-height:44px}.psp-gr b{font-size:14px;line-height:1.25;display:block;overflow-wrap:anywhere}.psp-gt{position:relative;height:12px;border-radius:6px;background:#23272C;margin-top:5px;background-image:linear-gradient(90deg,#33373D 1px,transparent 1px);background-size:25% 100%}.psp-gs{overflow-x:auto;margin:0;padding:0 0 8px;-webkit-overflow-scrolling:touch}.psp-gc{position:relative}.psp-gh2{position:absolute;left:0;top:0;right:0;border-bottom:1px solid #2A2E33}.psp-gh2 i{position:absolute;bottom:4px;font-style:normal;text-align:center;font-size:11px;color:#A9A79F}.psp-gw{position:absolute;top:4px;font-size:11px;color:#F1EEE6;white-space:nowrap}.psp-gb{position:absolute;height:20px;border:0;border-radius:4px;padding:0;cursor:pointer;min-width:10px}.psp-gl{position:absolute;height:20px;background:none;border:0;color:#F1EEE6;font:inherit;font-size:12px;white-space:nowrap;padding:0;cursor:pointer;line-height:20px}.psp-gc .psp-gtd{top:0;bottom:0}.psp-st{display:flex;align-items:center;gap:8px;padding:6px 0}.psp-st span{flex:1;font-size:15px}.psp-st button{min-width:84px;min-height:44px;border-radius:12px;border:1px solid #33373D;background:#262A2F;color:#F1EEE6;font:inherit;font-size:14px;cursor:pointer}.psp-x{background:none;border:0;color:#F1EEE6;font-size:28px;min-width:44px;min-height:44px;cursor:pointer}.psp-cmp{display:flex;align-items:center;gap:10px;background:none;border:0;color:#F1EEE6;font:inherit;font-size:16px;min-height:44px;padding:0;cursor:pointer}.psp-cmp i{width:26px;height:26px;border-radius:50%;border:2px solid #4A4F57;display:flex;align-items:center;justify-content:center;font-style:normal;color:#15180F}.psp-cmp i.on{background:#B4EE3A;border-color:#B4EE3A}.psp-gtd{position:absolute;top:-3px;bottom:-3px;width:2px;background:#2F6BFF;z-index:1;text-decoration:none}.psp-gt s{position:absolute;top:0;bottom:0;border-radius:6px;background:#B4EE3A;text-decoration:none;min-width:6px}.psp-mg button.td{border-color:#B4EE3A}.psp-mg button.on{background:#F1EEE6;color:#16181B}.psp-mg button.on u{color:#16181B}' +
    '.psp-sec{background:#1F2226;border:1px solid #2A2E33;border-radius:16px;padding:14px;margin-bottom:12px}.psp-sec>b{font-size:17px}.psp-lnk{display:block;width:100%;min-height:44px;margin-top:8px;border:0;background:none;color:#B4EE3A;font:inherit;font-weight:700;font-size:15px;text-align:left;padding:0;cursor:pointer}.psp-chips-row{display:flex;flex-wrap:wrap;gap:8px}.psp-chip{display:inline-block;margin-top:8px;padding:6px 12px;border-radius:999px;border:1px solid #33373D;font-size:13px}' +
    '.psp-ti{width:100%;min-height:48px;border-radius:12px;border:1px solid #33373D;background:#15171A;color:#F1EEE6;font:inherit;font-size:16px;padding:0 12px;margin-bottom:10px}' +
    '.psp-task{display:block;width:100%;text-align:left;background:none;border:0;border-top:1px solid #2A2E33;padding:10px 0;color:#F1EEE6;font:inherit;cursor:pointer;min-height:44px}.psp-task:first-of-type{margin-top:8px}.psp-task small{display:block;font-size:12px;color:#A9A79F}.psp-task b{font-size:16px;display:block;overflow-wrap:anywhere}' +
    '.psp-dh{font-size:17px;font-weight:700;margin:16px 2px 8px}' +
    '.psp-sc{display:flex;gap:10px;align-items:center;background:#1F2226;border:1px solid #2A2E33;border-radius:14px;padding:8px 10px 8px 14px;margin-bottom:8px}.psp-sc.done b{text-decoration:line-through;opacity:.6}' +
    '.psp-sc>.m{flex:1;min-width:0;display:block}.psp-sc>.m>*{display:block}.psp-sc small{display:block;font-size:12px;color:#A9A79F}.psp-sc b{font-size:15px;line-height:1.25;display:block;overflow-wrap:anywhere}' +
    '.psp-ck{flex:none;width:44px;height:44px;margin:0;border:0;background:none;color:#15180F;font-size:16px;line-height:1;padding:0;cursor:pointer;position:relative;isolation:isolate}.psp-ck::before{content:\"\";position:absolute;inset:8px;border-radius:50%;border:2px solid #4A4F57;z-index:-1}.psp-ck.on::before{background:#B4EE3A;border-color:#B4EE3A}' +
    '.psp-row{display:flex;gap:12px;align-items:center;background:#1F2226;border:1px solid #2A2E33;border-radius:16px;padding:12px 14px;margin-bottom:10px}' +
    '.psp-row .d{width:48px;flex:none;text-align:center}.psp-row .d small{display:block;font-size:12px;color:#A9A79F}.psp-row .d b{font-size:22px}' +
    '.psp-row .m{flex:1;min-width:0}.psp-row .m b{font-size:15px;overflow-wrap:anywhere}' +
    '.psp-mv{flex:none;min-height:44px;padding:0 10px;border-radius:12px;border:1px solid #33373D;background:#262A2F;color:#F1EEE6;font:inherit;font-size:13px;font-weight:600;cursor:pointer}' +
    '.psp-log{background:#1F2226;border:1px solid #2A2E33;border-radius:16px;padding:12px 14px;margin-bottom:10px}.psp-log b{font-size:15px}.psp-log p{margin:6px 0 0;font-size:14px;overflow-wrap:anywhere}' +
    '.psp-day{color:#A9A79F;font-size:12px;letter-spacing:.05em;text-transform:uppercase;margin:12px 2px 6px}' +
    '.psp-ta{width:100%;box-sizing:border-box;min-height:150px;background:#1F2226;border:1px solid #33373D;border-radius:16px;padding:14px;color:#F1EEE6;font:inherit;font-size:16px;line-height:1.4;resize:vertical;margin-bottom:12px}' +
    '.psp-chips{display:flex;gap:8px;margin:12px 0}.psp-chips button{flex:1;min-height:48px;border-radius:999px;border:1px solid #33373D;background:#1F2226;color:#A9A79F;font:inherit;font-size:14px;cursor:pointer}.psp-chips button.on{background:#F1EEE6;color:#16181B;font-weight:600}' +
    '.psp-pub{margin-left:auto;min-height:40px;padding:0 18px;border-radius:12px;border:0;background:#B4EE3A;color:#15180F;font:inherit;font-weight:700;font-size:15px;cursor:pointer}.psp-pub[disabled]{opacity:.55}.psp-daterow{cursor:default}' +
    '.psp-jobrow{display:flex;align-items:center;gap:10px;width:100%;min-height:44px;border-radius:12px;border:1px solid #33373D;background:#15171A;color:#F1EEE6;font:inherit;padding:0 12px;margin-bottom:8px;cursor:pointer;text-align:left}.psp-jobrow span{color:#A9A79F;font-size:13px}.psp-jobrow b{flex:1;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.psp-jobrow i{font-style:normal;color:#A9A79F}.psp-lt{min-height:104px;max-height:30vh;margin-bottom:8px;resize:none}.psp-cam2{display:grid;grid-template-columns:1fr 1fr 1.4fr;gap:6px;margin-bottom:8px}.psp-camb,.psp-chip{min-height:44px!important;border-radius:12px!important;font-size:14px!important;padding:0 6px}.psp-chip{background:#262A2F;border:1px solid #33373D;color:#F1EEE6;font:inherit;font-weight:600;cursor:pointer}.psp-chip.on{background:#B4EE3A;color:#15180F;border-color:#B4EE3A}.psp-sv{min-height:48px!important;border-radius:12px!important}.psp-cam2 svg{width:20px;height:20px}' +
    '.psp-mw{position:relative}.psp-mw .psp-ti,.psp-mw .psp-ta{padding-right:44px}.psp-mic{position:absolute;right:6px;top:6px;width:32px;height:32px;border-radius:50%;border:0;background:#B4EE3A;color:#15180F;display:flex;align-items:center;justify-content:center;cursor:pointer}.psp-mic.on{background:#F2C86B;box-shadow:0 0 0 4px rgba(242,200,107,.35)}.psp-mh{margin:2px 2px 6px}' +
    '#psRcptBox select{min-height:48px;border-radius:12px;border:1px solid #33373D;background:#15171A;color:#F1EEE6;font:inherit;font-size:16px;padding:0 12px;margin-top:8px}' +
    '.psp-camb{min-height:56px;background:#262A2F;border:1px solid #33373D;border-radius:16px;display:flex;align-items:center;justify-content:center;gap:8px;color:#F1EEE6;font:inherit;font-weight:600;font-size:15px;cursor:pointer}.psp-thumbs{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 10px}.psp-th{position:relative;width:64px;height:64px}.psp-th img{width:64px;height:64px;object-fit:cover;border-radius:10px}.psp-th button{position:absolute;top:-6px;right:-6px;width:24px;height:24px;border-radius:50%;border:0;background:#F1EEE6;color:#16181B;font-size:16px;line-height:1;cursor:pointer}.psp-save[disabled]{opacity:.55}' +
    '.psp-save{width:100%;min-height:56px;border-radius:16px;border:0;background:#F1EEE6;color:#16181B;font:inherit;font-weight:700;font-size:16px;cursor:pointer}' +
    'body.ps-on a.ps-tel,body.ps-on .dk a[href^="mailto:"],body.ps-on .dk a[href^="tel:"]{display:inline-block;padding:13px 0;margin:-13px 0}body.ps-on button.link,body.ps-on button.bf-chev,body.ps-on button.bf-btn,body.ps-on button.bf-btab{min-width:44px;min-height:44px}' +
    '.ps-say{flex:none;display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 12px;border-radius:20px;border:1px solid #33373D;background:#262A2F;color:#F1EEE6;font:inherit;font-size:13px;font-weight:600;cursor:pointer}.ps-say svg{width:18px;height:18px;stroke:#B4EE3A;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.ps-fh{display:flex;align-items:center;gap:8px;margin:0 0 10px}.ps-fh b{flex:1;font-size:17px;min-width:0}.ps-bk{flex:none;min-height:40px;padding:0 6px;background:none;border:0;color:#B4EE3A;font:inherit;font-size:15px;font-weight:600;cursor:pointer}body.ps-on .bf-head .bf-x{display:none}body.ps-on .bf-head{gap:8px}body.ps-on .dk-mc [data-mmic]{display:none}#psSheet a.ps-row{text-decoration:none}body.ps-on .ps-tel{color:#B4EE3A;text-decoration:underline;text-underline-offset:2px}body.ps-on .dk-curjob .dk-av,body.ps-on .dk-people .dk-av{cursor:pointer}body.ps-on .bf-modal .bf-row{display:block;gap:0}body.ps-on .bf-modal .bf-row>*{display:block;flex:none;width:100%;max-width:100%;min-width:0;margin:0 0 10px}body.ps-on .bf-modal .bf-row>[hidden]{display:none}body.ps-on .bf-modal .bf-row>label.bf-chk{display:flex;align-items:flex-start;gap:10px}body.ps-on .bf-modal .bf-row>label.bf-chk>span,body.ps-on .bf-modal .bf-row>label.bf-chk>*:not(input){min-width:0;overflow-wrap:anywhere}body.ps-on .bf-modal .bf-body{overflow-x:hidden}body.ps-on .bf-modal input,body.ps-on .bf-modal select,body.ps-on .bf-modal textarea{width:100%;max-width:100%;min-width:0;box-sizing:border-box}body.ps-on .bf-modal input[type=checkbox]{width:22px;flex:none}body.ps-on .bf-modal input[type=date]{display:block;-webkit-appearance:none;appearance:none;min-height:44px;margin:0;width:100%;min-width:0;max-width:100%;-webkit-min-logical-width:0;text-align:left}body.ps-on .bf-modal input[type=date]::-webkit-date-and-time-value{text-align:left;min-width:0;min-height:1.2em}body.ps-on .bf-modal input[type=date]::-webkit-datetime-edit{padding:0;display:block}body.ps-on .bf-modal .bf-foot [data-bf-act=close],body.ps-on .bf-modal .bf-foot .bf-btn.alt[data-x],body.ps-on .dk-mc [data-mcancel]{display:none}body.ps-on .bf-modal .bf-form,body.ps-on .bf-modal .bf-panel{max-width:100%;overflow-x:hidden}' +
    '.psp-talk{width:100%;min-height:64px;border-radius:16px;border:0;background:#B4EE3A;color:#15180F;font:inherit;font-weight:700;font-size:17px;display:flex;align-items:center;justify-content:center;gap:10px;margin-bottom:12px;cursor:pointer}.psp-talk svg{width:26px;height:26px}' +
    '#psSheet{position:fixed;inset:0;z-index:70;display:none}#psSheet.open{display:block}' +
    'body.ps-on.kb-open.ps-typing #psTop{display:none!important}body.ps-on.kb-open.ps-typing .app{padding-top:max(8px,env(safe-area-inset-top))!important}body.ps-on.kb-open.ps-typing #psPage{padding-bottom:12px}.psp-lt{min-height:140px}' +
    'body.ps-ask.ps-phone .top>.tabs{display:none!important}body.ps-ask.ps-phone .app{padding-bottom:calc(84px + env(safe-area-inset-bottom,0px))!important;box-sizing:border-box}body.ps-ask.ps-phone.kb-open #psBar{display:none!important}body.ps-ask.ps-phone.kb-open .app{padding-bottom:0!important}' +
    '#psToast{position:fixed;left:16px;right:16px;bottom:calc(92px + env(safe-area-inset-bottom,0px));z-index:90;background:#B4EE3A;color:#15180F;border-radius:14px;padding:14px 16px;font-size:16px;font-weight:700;text-align:center;box-shadow:0 6px 24px rgba(0,0,0,.5);opacity:0;pointer-events:none;transform:translateY(8px);transition:opacity .2s,transform .2s}#psToast.show{opacity:1;transform:none}' +
    'body.ps-on.ps-form .app>.top,body.ps-on.ps-form .app>.top *{display:none!important}' +
    'body.bf-zz #psPage .ps-fh{top:12px!important}#psPage .ps-fh{position:sticky;top:0;z-index:6;background:#16181B;padding:8px 0;margin:0 0 6px}' +
    'body.kb-open #psSheet{inset:auto;left:0;right:0;top:var(--vv-top,0px);height:var(--vv-h,100dvh)}' +   /* keyboard up: the sheet is exactly the visible part above it, so the box being typed in stays in view */
    '#psSheet .ps-bg{position:absolute;inset:0;background:rgba(0,0,0,.6)}' +
    '#psSheet .ps-pn{position:absolute;left:0;right:0;bottom:0;max-height:82vh;overflow-y:auto;background:#1F2226;color:#F1EEE6;border-radius:24px 24px 0 0;border-top:1px solid #33373D;padding:14px 16px calc(24px + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:8px}' +
    'body.ps-on .dash .dk-nav{display:none!important}' +
    'body.ps-on #dash td,body.ps-on #dash th,body.ps-on #dash .dk-tbl td{white-space:normal;overflow-wrap:anywhere;word-break:normal}body.ps-on #dash a{overflow-wrap:anywhere}' +
    'body.ps-on #dash .bf-quick .ps-qtog{grid-column:1/-1;min-height:44px;border-radius:12px;border:1px solid #B4EE3A;background:#B4EE3A;color:#15180F;font:inherit;font-weight:700;font-size:15px;cursor:pointer}body.ps-on #dash .bf-quick:not(.ps-open) .bf-btn{display:none}' +
    'body.ps-on #dash table.ps-cards,body.ps-on #dash table.ps-cards tbody{display:block;width:100%;border:0}body.ps-on #dash table.ps-cards thead,body.ps-on #dash table.ps-cards tfoot{display:none}' +
    'body.ps-on #dash table.ps-cards tr{display:flex;flex-direction:column;gap:5px;padding:12px 14px;margin-bottom:10px;border:1px solid #2A2E33;border-radius:16px;background:#1F2226}' +
    'body.ps-on #dash table.ps-cards tr.grp{background:#262A2F;border-color:#33373D}' +
    'body.ps-on #dash table.ps-cards td{display:flex;justify-content:space-between;gap:12px;padding:0;border:0;font-size:14px;color:#F1EEE6;text-align:right;white-space:normal}' +
    'body.ps-on #dash table.ps-cards td[data-l]::before{content:attr(data-l);color:#A9A79F;font-size:12px;text-transform:uppercase;letter-spacing:.04em;flex:none;align-self:center;text-align:left}' +
    'body.ps-on #dash table.ps-cards td:first-child{font-size:16px;font-weight:700;justify-content:flex-start;text-align:left}' +
    'body.ps-on #dash table.ps-cards td.ps-nil,body.ps-on #dash table.ps-cards td:empty{display:none}' +
    'body.ps-on #dash table.ps-cards tr:not(.ps-open) td.ps-extra{display:none}' +
    'body.ps-on #dash table.ps-cards td:first-child small{flex:none;white-space:nowrap;margin-left:8px}' +
    'body.ps-on #dash table.ps-cards tr[hidden]{display:none!important}body.ps-on #dash table.ps-cards tr[data-psg]:not(.ps-gshow){display:none}' +
    'body.ps-on #dash table.ps-cards tr.ps-gh{cursor:pointer;flex-direction:row;justify-content:space-between;align-items:center}body.ps-on #dash table.ps-cards tr.ps-gh td:first-child::after{content:"  \u25B8";color:#B5F03A}body.ps-on #dash table.ps-cards tr.ps-gh.ps-gopen td:first-child::after{content:"  \u25BE"}' +
    'body.ps-on #dash .ps-morebtn{align-self:flex-start;min-height:44px;padding:0 14px;border-radius:999px;border:1px solid #33373D;background:none;color:#B4EE3A;font:inherit;font-size:13px;font-weight:600;cursor:pointer}' +
    'body.ps-on .app{padding-bottom:0!important}body.ps-on #dash-main{padding:8px 4px 24px}body.ps-on #dash .card.dk-sch{padding:0;border:0;background:transparent;border-radius:0}body.ps-on #dash .dk-schf{display:block;width:100%;height:calc(var(--app-h,100dvh) - 150px);min-height:480px;border-radius:12px}' +
    /* Invoices and payments on the phone (same functions as desktop, laid out for a thumb) */
    'body.ps-on #dash .bf-istrip{display:grid;grid-template-columns:1fr;gap:8px;padding:12px 14px;border:1px solid #2A2E33;border-radius:16px;background:#1F2226}body.ps-on #dash .bf-istrip>i{display:none}body.ps-on #dash .bf-istrip>div{display:flex;justify-content:space-between;align-items:baseline;gap:10px}body.ps-on #dash .bf-istrip>div small{font-size:12px;text-transform:uppercase;letter-spacing:.04em}body.ps-on #dash .bf-istrip>div b{font-size:18px}' +
    'body.ps-on #dash table.bf-click tbody{gap:8px}body.ps-on #dash table.bf-click tr{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;padding:12px 14px}body.ps-on #dash table.bf-click td{display:block;min-width:0}body.ps-on #dash table.bf-click td:nth-child(1),body.ps-on #dash table.bf-click td:nth-child(2){grid-column:1/-1}body.ps-on #dash table.bf-click td[data-l]:not(:nth-child(1)):not(:nth-child(2))::before{display:block;margin-bottom:1px}body.ps-on #dash table.bf-click td.r{text-align:left}body.ps-on #dash table.bf-click td:nth-child(3){grid-column:1/-1}body.ps-on #dash table.bf-click td:nth-child(3)::before{display:none!important}' +
    'body.ps-on .bf-modal .bf-ready .bf-btn,body.ps-on .bf-modal .bf-ready button{display:block;width:100%;min-height:48px;margin-top:10px}body.ps-on .bf-modal .bf-panel>*:first-child h2,body.ps-on .bf-modal .bf-hd{flex-wrap:wrap}' +
    '#psSheet .ps-q .ps-t{text-align:center}#psSheet .ps-q{justify-content:center;color:#B4EE3A;font-size:17px;font-weight:600}' +
    '#psSheet .ps-sub{margin:-4px 0 8px 14px;display:flex;flex-direction:column;gap:6px}#psSheet .ps-subrow{min-height:48px;background:#1F2226}\n' +
    '#psSheet h3{margin:4px 0 2px;font-size:17px}#psSheet .ps-eh{position:sticky;top:-14px;z-index:2;background:#1F2226;display:flex;align-items:center;gap:8px;margin:-14px -16px 0;padding:8px 16px;border-bottom:1px solid #2A2E33}#psSheet .ps-eh h3{margin:0;flex:1;text-align:center;padding-right:60px}' +
    '#psSheet .ps-row{min-height:48px;flex:none;background:#262A2F;border:1px solid #33373D;border-radius:14px;color:#F1EEE6;display:flex;align-items:center;gap:14px;padding:0 16px;text-align:left;font:inherit;font-size:16px;font-weight:600;cursor:pointer}' +
    '#psSheet .ps-row small{display:block;font-weight:400;color:#A9A79F;font-size:12px;margin-top:1px}' +
    '#psSheet .ps-row .ps-t{flex:1;min-width:0}#psSheet .ps-row .ps-ch{color:#A9A79F;font-size:20px}' +
    '#psSheet .ps-row svg{width:24px;height:24px;flex:none;stroke:var(--accent,#B4EE3A)}' +
    '#psSheet .ps-note{color:#A9A79F;font-size:13px;margin:2px 2px 0}' +
    '#psSheet .ps-sw{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:56px;padding:0 16px;border:1px solid #33373D;border-radius:14px;background:#262A2F;font-size:16px;font-weight:600}' +
    '#psSheet .ps-sw input{width:28px;height:28px}' +
    '#psSheet .ps-date{width:100%;box-sizing:border-box;min-height:52px;border-radius:14px;border:1px solid #33373D;background:#262A2F;color:#F1EEE6;font:inherit;font-size:16px;padding:0 14px;color-scheme:dark}' +
    '#psSheet.keepbar{z-index:55}#psSheet.keepbar .ps-pn{padding-bottom:calc(96px + env(safe-area-inset-bottom,0px))}#psSheet.keepbar .ps-pn>button[data-ps=close]:last-child{bottom:calc(-1 * (80px + env(safe-area-inset-bottom,0px)))}' +
    '#psSheet .bt-card{background:#262A2F;border:1px solid #33373D;border-radius:14px;padding:12px 14px;margin:12px 0}#psSheet .bt-card h4{margin:0 0 10px;font-size:16px}#psSheet .bt-card h4+.ps-f,#psSheet .bt-card .ps-f+h4{margin-top:12px}' +
    '#psSheet .bt-tabs{display:flex;gap:0;border-bottom:1px solid #33373D;margin:10px 0}#psSheet .bt-tabs button{flex:1;min-height:44px;background:none;border:0;border-bottom:2px solid transparent;color:#A9A79F;font:inherit;font-size:14px;font-weight:600}#psSheet .bt-tabs button.on{color:#B4EE3A;border-bottom-color:#B4EE3A}' +
    '#psSheet .bt-stp{display:flex;gap:8px;align-items:center}#psSheet .bt-stp button,#psSheet .bt-btn,#psSheet .bt-i{min-height:44px;min-width:44px;border-radius:12px;border:1px solid #33373D;background:#1F2226;color:#F1EEE6;font:inherit;font-size:16px;font-weight:600;padding:0 14px}#psSheet .bt-stp input{flex:1;min-width:0}#psSheet .bt-stp span{color:#A9A79F}#psSheet .bt-fs{flex:1;color:#A9A79F}' +
    '#psSheet .bt-rng{accent-color:#B4EE3A;flex:1;min-height:44px}#psSheet .bt-dot{position:relative}#psSheet .bt-dot i{position:absolute;left:14px;top:50%;width:16px;height:16px;margin-top:-8px;border-radius:50%;pointer-events:none}' +
    '#psSheet .bt-lnk{background:none;border:0;color:#B4EE3A;font:inherit;font-size:16px;font-weight:600;min-height:44px;padding:0}#psSheet .bt-h2{display:flex;justify-content:space-between;align-items:center;margin:6px 0}' +
    '#psSheet .bt-bar{position:sticky;bottom:calc(-1 * (14px + env(safe-area-inset-bottom,0px)));z-index:5;display:flex;align-items:center;gap:10px;background:#1F2226;border-top:1px solid #33373D;padding:10px 0 calc(10px + env(safe-area-inset-bottom,0px));margin-top:12px}#psSheet .bt-mw{position:relative}' +
    '#psSheet .bt-sv{display:inline-flex}#psSheet .bt-go{min-height:44px;background:#B4EE3A;color:#15180F;border:0;border-radius:12px 0 0 12px;font:inherit;font-size:16px;font-weight:700;padding:0 20px}#psSheet .bt-go.bt-dd{border-radius:0 12px 12px 0;border-left:1px solid #15180F33;padding:0 12px}' +
    '#psSheet .bt-pop{position:absolute;bottom:52px;left:0;min-width:170px;background:#262A2F;border:1px solid #33373D;border-radius:12px;padding:4px;display:flex;flex-direction:column;z-index:6}#psSheet .bt-popr{left:auto;right:0}#psSheet .bt-pop button{min-height:44px;background:none;border:0;color:#F1EEE6;text-align:left;font:inherit;font-size:16px;padding:0 12px}#psSheet .bt-red{color:#FF6B5E!important}' +
    '#psSheet .bt-chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px}#psSheet .bt-chip{display:inline-flex;align-items:center;gap:4px;border:1px solid #33373D;border-radius:16px;background:#1F2226;padding:2px 4px 2px 12px;font-size:14px}#psSheet .bt-chip button{min-width:32px;min-height:32px;border:0;background:none;color:#A9A79F;font-size:18px}' +
    '#psSheet .bt-card .ps-sw.bf-chk input[type=checkbox]{appearance:none;-webkit-appearance:none;width:28px;height:28px;border:1px solid #5A5F66;border-radius:7px;background:#15171A;display:inline-grid;place-content:center}#psSheet .bt-card .ps-sw.bf-chk input[type=checkbox]:checked{background:#B4EE3A;border-color:#B4EE3A}#psSheet .bt-card .ps-sw.bf-chk input[type=checkbox]:checked::after{content:"";width:7px;height:14px;border:solid #15180F;border-width:0 3px 3px 0;transform:rotate(45deg) translate(-1px,-1px)}' +
    '#psSheet.full .ps-pn{top:0;max-height:none;border-radius:0;padding-top:calc(14px + env(safe-area-inset-top,0px))}' +
    'body.ps-on [data-bf-vdel]{min-width:44px;min-height:44px;font-size:22px;line-height:1}' +
    '#psSheet .ps-pn>button[data-ps=close]:last-child{position:sticky;bottom:calc(-1 * (24px + env(safe-area-inset-bottom,0px)));background:#1F2226;box-shadow:0 -8px 8px #1F2226;z-index:2}';
  var IC = {
    home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', dash: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', sched: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', logs: 'M6 3h9l4 4v14H6zM9 12h7M9 16h7', more: 'M4 7h16M4 12h16M4 17h16',
    ask: 'M4 5h16v11H9l-5 4zM9 9h6M9 12h4', mic: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4', plus: 'M12 5v14M5 12h14', cam: 'M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
    todo: 'M5 4h14v16H5zM9 12l2.5 2.5L16 9', bill: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', po: 'M7 3h8l4 4v14H7zM11 12h5M11 16h5', co: 'M7 3h8l4 4v14H7zM10 13h6M10 17h4M13 9v-5',
    file: 'M4 6h6l2 2h8v11H4z', img: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M9 9.5a.8.8 0 1 0 .01 0', doc: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6', msg: 'M4 5h16v11H9l-5 4z', dot: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', idea: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z', gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v3M12 18v3M3 12h3M18 12h3',
    desk: 'M3 5h18v12H3zM8 21h8M12 17v4', photos: 'M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4', sel: 'M5 4h14v16H5zM8 9h8M8 13h5'
  };
  var svg = function (k) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + IC[k] + '"/></svg>'; };

  function build() {
    if (built) return; built = true;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    var app = document.querySelector('.app'); if (!app) return;
    var top = document.createElement('div'); top.id = 'psTop';
    top.innerHTML = '<button type="button" class="ps-job all" id="psJob" aria-label="Pick a job"><span class="ps-jt"><small id="psJobLab">Job</small><span id="psJobName">All jobs</span></span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>' +
      '<button type="button" class="ps-more" id="psMenu" aria-label="More">' + svg('more') + '<span>More</span></button>';
    app.insertBefore(top, app.firstChild);
    var ph = document.createElement('div'); ph.id = 'psPh'; ph.innerHTML = '<button type="button" class="ps-back" data-ps-act="home" aria-label="Back to Home">\u2039 Home</button><b id="psPhT"></b>'; top.insertAdjacentElement('afterend', ph);
    var page = document.createElement('div'); page.id = 'psPage'; top.insertAdjacentElement('afterend', page);
    var bar = document.createElement('nav'); bar.id = 'psBar'; bar.setAttribute('aria-label', 'Main');
    bar.innerHTML = [['ask', 'Ask BF'], ['dash', 'Home'], ['+', ''], ['sched', 'Schedule'], ['todo', 'To-do']].map(function (x) {
      return x[0] === '+' ? '<button type="button" class="ps-plus" data-ps="add" aria-label="Quick add">' + svg('plus') + '</button>' : '<button type="button" data-ps="' + x[0] + '">' + svg(x[0] === 'dash' ? 'home' : x[0]) + x[1] + (x[0] === 'todo' ? '<span class="ps-badge" id="psTodoN" hidden></span>' : '') + '</button>';
    }).join('');
    document.body.appendChild(bar);
    var sh = document.createElement('div'); sh.id = 'psSheet'; sh.innerHTML = '<div class="ps-bg" data-ps="close"></div><div class="ps-pn" role="dialog" aria-modal="true" id="psPn"></div>'; document.body.appendChild(sh);
    document.addEventListener('click', onClick, true);
    document.addEventListener('input', function (e) { var t = e.target; if (!t) return; if (t.id === 'psLogText') logDraft = t.value; else if (t.id === 'psLogTitle') logTitle = t.value; else return; try { localStorage.setItem('bf-logdraft', JSON.stringify({ t: logTitle, d: logDraft })); } catch (x) { } });   /* walk away mid-log: what you typed is still there when you come back, even after the app restarts */
    try { var ld = JSON.parse(localStorage.getItem('bf-logdraft') || 'null'); if (ld) { logTitle = ld.t || ''; logDraft = ld.d || ''; } } catch (x) { }
    try { if (localStorage.getItem('bf-logfiles')) idbFiles.load(function (fl) { if (fl.length && !logFiles.length) { logFiles = fl.slice(0, 12); lastHtml = ''; if (view === 'compose') paint(); } }); } catch (x) { }
    /* keyboard rule (Michael 12/18): the focused field is always fully visible above the keyboard; the job header steps aside while typing */
    (function () { var vv = window.visualViewport, cur = null; function show() { var f = cur || document.activeElement; if (!f || !/^(INPUT|TEXTAREA)$/.test(f.tagName) || !f.closest('#psPage,#psSheet')) return; try { f.scrollIntoView({ block: 'center', behavior: 'auto' }); } catch (e) { f.scrollIntoView(); } }
      document.addEventListener('focusin', function (e) { var f = e.target; if (!f || !/^(INPUT|TEXTAREA)$/.test(f.tagName) || !f.closest('#psPage,#psSheet')) return; cur = f; document.body.classList.add('ps-typing'); setTimeout(show, 120); setTimeout(show, 420); });
      document.addEventListener('focusout', function () { cur = null; setTimeout(function () { var a = document.activeElement; if (!a || !/^(INPUT|TEXTAREA)$/.test(a.tagName)) document.body.classList.remove('ps-typing'); }, 80); });
      if (vv) { vv.addEventListener('resize', function () { if (cur) setTimeout(show, 60); }); } })();
    document.addEventListener('click', function (e) { var b = e.target && e.target.closest && e.target.closest('.psp-mic'); if (!b || b.onclick) return; var box = document.getElementById(b.getAttribute('data-for')), hint = b.parentNode.querySelector('.psp-mh'); if (!box || !window.bfDictate) return; b._d = window.bfDictate(b, box, hint); b.onclick(); });
    document.addEventListener('change', function (e) { var t = e.target; if (!t || (t.id !== 'psLogCam' && t.id !== 'psLogLib') || !t.files) return; if ($('psLogText')) logDraft = $('psLogText').value; if ($('psLogTitle')) logTitle = $('psLogTitle').value; for (var i = 0; i < t.files.length && logFiles.length < 12; i++) logFiles.push(t.files[i]); t.value = ''; idbFiles.save(logFiles); lastHtml = ''; paint(); });
    window.addEventListener('resize', apply);
    setInterval(sync, 1000);
  }
  function toast(msg) { try { var tz = document.getElementById('psToast'); if (!tz) { tz = document.createElement('div'); tz.id = 'psToast'; tz.setAttribute('role', 'status'); document.body.appendChild(tz); } tz.textContent = msg; tz.className = 'show'; clearTimeout(toast.t); toast.t = setTimeout(function () { tz.className = ''; }, 4500); } catch (e) { } }
  function closeAll() { sheet = ''; more = ''; pending = null; mv = null; ed = null; var s = $('psSheet'); if (s) { s.classList.remove('open'); s.classList.remove('full'); s.classList.remove('keepbar'); } }
  function ensureDash() { if (jobs().length || !window.showTab) return; var ask = document.body.classList.contains('ps-ask'); window.showTab('dash'); var n = 0, t = setInterval(function () { n++; if (jobs().length || n > 30) { clearInterval(t); if (ask && window.showTab) window.showTab('chat'); if (jobs().length) openSheet('job'); } }, 200); }   /* the job list only exists once the Dash has started, so start it quietly */
  function openSheet(kind, full) { if (kind === 'job') ensureDash(); sheet = kind; var s = $('psSheet'); render(); s.classList.toggle('full', !!full); s.classList.toggle('keepbar', kind === 'more'); s.classList.add('open'); }
  var sayChip = function (act) { return '<button type="button" class="ps-say" data-ps-act="' + esc(act) + '" aria-label="Say it instead">' + svg('mic') + '<span>Say it instead</span></button>'; };   /* the one shared "Say it instead" chip: top right of every form's title row, opens Ask BF on this item */
  var row = function (ic, t, sub, act) { return '<button type="button" class="ps-row" data-ps-act="' + esc(act) + '">' + svg(ic) + '<span class="ps-t">' + esc(t) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span></button>'; };
  var nav = function (t, sub, act) { return '<button type="button" class="ps-row" data-ps-act="' + esc(act) + '"><span class="ps-t">' + esc(t) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span><span class="ps-ch">›</span></button>'; };
  var bt = function (act, cls, ic, label) { return '<button type="button" class="' + cls + '" data-ps-act="' + esc(act) + '">' + svg(ic) + label + '</button>'; };

  // ---------- screens drawn here ----------
  function homeHtml(d) {
    var h = '<div class="psp-seg"><button type="button" class="' + (homeTab === 'sum' ? 'on' : '') + '" data-ps-act="htab:sum">Summary</button><button type="button" class="' + (homeTab === 'feed' ? 'on' : '') + '" data-ps-act="htab:feed">Activity Feed</button></div>';
    if (homeTab === 'feed') {
      if (window.BFTeamFeed && window.BFTeamFeed.ready()) return h + window.BFTeamFeed.html('phone', d.jobId && d.jobId !== 'all' ? d.jobId : 'all', d.feedRaw || []);   /* team activity feed on: more event types + Everyone / type / date pills; off = the list below, unchanged */
      if (!d.activity.length) return h + '<div class="psp-card psp-muted">No activity yet.</div>';
      var last = '';
      return h + d.activity.map(function (a) { var dd = a.date && a.date !== last ? '<div class="psp-day">' + esc(a.date) + '</div>' : ''; last = a.date || last; return dd + '<div class="psp-log"><span>' + (a.jobName && !d.jobName ? '<b>' + esc(a.jobName) + '</b> ' : '') + esc(a.text) + '</span></div>'; }).join('');
    }
    var pg = pages(), c = d.counts || {}, n = function (v) { return v == null ? '' : String(v); };
    var card = function (title, body, link, act) { return '<div class="psp-sec"><b>' + esc(title) + '</b>' + body + (link ? '<button type="button" class="psp-lnk" data-ps-act="' + esc(act) + '">' + esc(link) + '</button>' : '') + '</div>'; };
    var one = d.jobName ? d.jobName : '';
    if (d.jinfo) h += card('Current Job', '<div style="font-size:16px;font-weight:600;margin-top:6px">' + esc(one) + '</div>' + (d.jinfo.address ? '<div class="psp-muted" style="display:block">' + esc(d.jinfo.address) + '</div>' : '') + (d.jinfo.pm ? '<div class="psp-muted" style="display:block">Project manager: ' + esc(d.jinfo.pm) + '</div>' : '') + (d.jinfo.client ? '<div class="psp-chips-row">' + String(d.jinfo.client).split(/\s*(?:,| & | and )\s*/).filter(Boolean).map(function (c) { return '<span class="psp-chip">' + esc(c) + '</span>'; }).join('') + '</div>' : ''), 'Job details', 'pg:det');
    else h += card('Current Job', '<div class="psp-muted" style="margin-top:6px">Pick a single job to see its details.</div>', 'Pick a job', 'sheet:job');
    var nT = window.bfMyTodoItems ? window.bfMyTodoItems(curJob()).slice(0, 3).length : 0;
    var sec2 = function (title, body, link, act) { return '<div class="psp-h2">' + esc(title) + '</div>' + body + (link ? '<button type="button" class="psp-lnk psp-lnk2" data-ps-act="' + esc(act) + '">' + esc(link) + '</button>' : ''); };
    h += sec2('My To-dos', nT ? '<div id="psTodoHost"></div>' : '<div class="psp-muted" style="margin:0 2px 10px">No to-dos assigned to you. To-dos assigned to you will appear here.</div>', 'View To-dos', 'todo');
    var up = d.sched.filter(function (e) { return (e.end || e.date) >= d.today; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }).slice(0, 3);
    h += sec2('Upcoming Schedule', up.length ? up.map(function (e) { return '<div class="item"><div class="t">' + esc(e.title) + '</div><div class="meta">' + esc(fmt(e.date < d.today ? d.today : e.date, { month: 'short', day: 'numeric' }) + ' · ' + (e.who || 'Unassigned')) + '</div></div>'; }).join('') : '<div class="psp-muted" style="margin:0 2px 10px">Nothing coming up.</div>', 'View Schedule', 'view:sched');
    if (pg.docs) h += card('Documents', (d.files && d.files.length) ? d.files.map(function (f) { return '<div class="psp-ev"><span class="t">' + esc(f.date ? fmt(f.date, { month: 'short', day: 'numeric' }) : '') + '</span><span>' + esc(f.name) + '</span></div>'; }).join('') : '<div class="psp-muted" style="margin-top:6px">No documents yet.</div>', 'View Documents', 'pg:docs');
    h += card('Daily Logs', '<div class="psp-muted" style="display:block;margin-top:2px">What happened on site. Instructions go in To-dos.</div>' + (d.logs.length ? d.logs.slice(0, 2).map(function (l) { return '<div class="psp-ev"><span class="t">' + esc(/^\d{4}-\d\d-\d\d$/.test(String(l.date || '')) ? fmt(l.date, { month: 'short', day: 'numeric' }) : String(l.date || '').replace(/^\w+, /, '').replace(/, \d{4}$/, '')) + '</span><span>' + esc(l.title || l.text || '') + '</span></div>'; }).join('') : '<div class="psp-muted" style="margin-top:6px">No recent daily logs.</div>'), 'View Daily Logs', 'view:logs');
    if (pg.photos) h += card('Photos', '<div class="psp-muted" style="margin-top:6px">' + (c.photos ? esc(c.photos) + ' photos' : 'No recent photos.') + '</div>', 'View Photos', 'pg:photos');
    if (pg.msgs) { msgRows = d.msgs || []; h += card('Messages', msgRows.length ? msgRows.map(function (m, i) { return '<button type="button" class="psp-msg' + (m.isNew ? ' unr' : '') + '" data-ps-act="msg:' + i + '"><span class="psp-m1">' + (m.isNew ? '<i class="psp-ud" aria-label="New"></i>' : '') + '<b>' + esc(m.from) + '</b><span class="psp-muted">' + esc(m.date) + '</span></span>' + (m.title ? '<span class="psp-m2">' + esc(m.title) + (m.n > 1 ? ' <span class="psp-mn">' + m.n + '</span>' : '') + (m.tag ? ' <span class="psp-st psp-st-' + esc(m.tag) + '">' + esc(m.tagText) + '</span>' : '') + '</span>' : '') + '<span class="psp-muted psp-clamp">' + esc(m.text) + '</span></button>'; }).join('') : '<div class="psp-muted" style="margin-top:6px">No messages.</div>', 'View Messages', 'pg:msgs'); }
    return h;
  }
  function inkFor(c) { var m = /^#([0-9a-f]{6})$/i.exec(String(c || '')); if (!m) return '#0E1012'; var n = parseInt(m[1], 16), l = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)); return l > 150 ? '#0E1012' : '#fff'; }
  function monthHtml(d) {
    if (!mMonth) mMonth = d.today.slice(0, 7);
    var y = +mMonth.slice(0, 4), mo = +mMonth.slice(5, 7) - 1, first = new Date(y, mo, 1), dim = new Date(y, mo + 1, 0).getDate(), lead = first.getDay();   /* Sunday first, like the desktop calendar */
    var by = {};
    d.sched.forEach(function (e) { var a = parse(e.date), z = parse(e.end || e.date), n = 0; while (a <= z && n < 400) { var k = iso(a); (by[k] = by[k] || []).push(e); a.setDate(a.getDate() + 1); n++; } });
    var h = '<div class="psp-mh"><button type="button" data-ps-act="mnav:-1" aria-label="Previous month">&lsaquo;</button><b>' + esc(first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })) + '</b><button type="button" data-ps-act="mnav:1" aria-label="Next month">&rsaquo;</button></div>';
    h += '<div class="psp-wd">' + ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(function (x) { return '<i>' + x + '</i>'; }).join('') + '</div>';
    var list = [], idx = function (e) { var q = list.indexOf(e); if (q < 0) { list.push(e); q = list.length - 1; } return q; };
    var weeks = Math.ceil((lead + dim) / 7);
    for (var w = 0; w < weeks; w++) {
      var ws = new Date(y, mo, 1 - lead + w * 7), wk = []; for (var c0 = 0; c0 < 7; c0++) { var dd = new Date(ws.getTime()); dd.setDate(dd.getDate() + c0); wk.push(iso(dd)); }
      h += '<div class="psp-wk"><div class="psp-wn">' + wk.map(function (k) { return '<span class="' + (k === d.today ? 'td ' : '') + (k.slice(0, 7) === mMonth ? '' : 'out') + '">' + (+k.slice(8)) + '</span>'; }).join('') + '</div>';
      var seen = {}, its = []; wk.forEach(function (k) { (by[k] || []).forEach(function (e) { var key = e.id || e.title + e.date; if (!seen[key]) { seen[key] = 1; its.push(e); } }); });
      its.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : ((b.end || b.date) < (a.end || a.date) ? -1 : 1); });
      var lanes = [];
      its.forEach(function (e) {
        var z = e.end || e.date, s0 = 0, e0 = 6, q;
        if (e.date > wk[0]) { for (q = 0; q < 7; q++) if (wk[q] >= e.date) { s0 = q; break; } }
        if (z < wk[6]) { for (q = 0; q < 7; q++) if (wk[q] >= z) { e0 = q; break; } }
        var L = 0; while (lanes[L] && lanes[L].some(function (b) { return !(e0 < b.s || s0 > b.z); })) L++; (lanes[L] = lanes[L] || []).push({ e: e, s: s0, z: e0 });
      });
      lanes.forEach(function (ln) {
        h += '<div class="psp-wl">' + ln.map(function (b) { var e = b.e, col = e.color || '#B4EE3A', cl = e.date < wk[0], cr = (e.end || e.date) > wk[6]; return '<button type="button" class="psp-bar' + (e.done ? ' done' : '') + '" style="grid-column:' + (b.s + 1) + '/' + (b.z + 2) + ';background:' + esc(col) + ';color:' + inkFor(col) + ';border-radius:' + (cl ? '0' : '4px') + ' ' + (cr ? '0' : '4px') + ' ' + (cr ? '0' : '4px') + ' ' + (cl ? '0' : '4px') + '" data-ps-act="mitem:' + idx(e) + '">' + esc(e.title) + '</button>'; }).join('') + '</div>';
      });
      h += '</div>';
    }
    window.__psMonthItems = list;
    return h;
  }
  function ganttHtml(d) {
    if (!gStart) { var t0 = parse(d.today); t0.setDate(t0.getDate() - ((t0.getDay() + 6) % 7)); gStart = iso(t0); }
    var W = 30, RH = 34, HH = 46, DAYS = 56, s0 = parse(gStart), e0 = new Date(s0.getTime()); e0.setDate(e0.getDate() + DAYS - 1);
    var sI = iso(s0), eI = iso(e0), DAY = 864e5, TW = DAYS * W;
    var items = d.sched.filter(function (e) { return (e.end || e.date) >= sI && e.date <= eI; }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.end || a.date) < (b.end || b.date) ? -1 : 1; }).slice(0, 80);
    window.__psItems = items;
    var h = '<div class="psp-mh"><button type="button" data-ps-act="gnav:-28" aria-label="Earlier">&lsaquo;</button><b>' + esc(fmt(sI, { month: 'short', day: 'numeric' }) + ' - ' + fmt(eI, { month: 'short', day: 'numeric' })) + '</b><button type="button" data-ps-act="gnav:28" aria-label="Later">&rsaquo;</button></div>';
    if (!items.length) return h + '<div class="psp-card psp-muted">Nothing scheduled in these eight weeks.</div>';
    var hd = '', k, dd;
    for (k = 0; k < DAYS; k++) {
      dd = new Date(s0.getTime() + k * DAY);
      if (k % 7 === 0) hd += '<span class="psp-gw" style="left:' + (k * W) + 'px">' + (dd.getMonth() + 1) + '-' + dd.getDate() + '-' + dd.getFullYear() + '</span>';
      hd += '<i style="left:' + (k * W) + 'px;width:' + W + 'px">' + 'MTWTFSS'.charAt(k % 7) + '</i>';
    }
    var H = HH + items.length * RH, pos = {}, bars = '', arrows = '';
    items.forEach(function (e, i) {
      var a = Math.round((parse(e.date) - s0) / DAY), z = Math.round((parse(e.end || e.date) - s0) / DAY) + 1;
      var x1 = Math.max(a, 0) * W, x2 = Math.min(z, DAYS) * W, y = HH + i * RH, col = esc(e.color || '#B4EE3A');
      if (e.id) pos[e.id] = { x1: a * W, x2: z * W, y: y + RH / 2 };
      bars += '<button type="button" class="psp-gb" data-ps-act="item:' + i + '" style="left:' + x1 + 'px;top:' + (y + 7) + 'px;width:' + Math.max(x2 - x1, 10) + 'px;background:' + col + '" aria-label="' + esc(e.title) + '"></button>' +
        '<button type="button" class="psp-gl" data-ps-act="item:' + i + '" style="left:' + (Math.max(x2, 10) + 4) + 'px;top:' + (y + 7) + 'px">' + esc(e.title) + '</button>';
    });
    items.forEach(function (e) {
      (e.lf || []).forEach(function (pid) {
        var p = pos[pid], q = e.id && pos[e.id]; if (!p || !q || p === q) return;
        var xm = q.x1 > p.x2 + 10 ? p.x2 + 6 : q.x1 - 6, ym = q.y;
        arrows += '<path d="M' + p.x2 + ' ' + p.y + 'H' + xm + 'V' + ym + 'H' + (q.x1 - 1) + '" fill="none" stroke="#C8CCD2" stroke-width="1.3"/><path d="M' + q.x1 + ' ' + ym + 'l-5 -3.5v7z" fill="#C8CCD2"/>';
      });
    });
    var tp = (parse(d.today) - s0) / DAY, tl = (tp >= 0 && tp < DAYS) ? '<u class="psp-gtd" style="left:' + Math.round(tp * W + W / 2) + 'px"></u>' : '';
    return h + '<div class="psp-gs"><div class="psp-gc" style="width:' + TW + 'px;height:' + H + 'px;background-image:repeating-linear-gradient(to right,transparent 0,transparent ' + (5 * W) + 'px,rgba(120,150,255,.12) ' + (5 * W) + 'px,rgba(120,150,255,.12) ' + (7 * W) + 'px)"><div class="psp-gh2" style="height:' + HH + 'px">' + hd + '</div><svg width="' + TW + '" height="' + H + '" style="position:absolute;left:0;top:0;pointer-events:none">' + arrows + '</svg>' + tl + bars + '</div></div>';
  }
  function cardHtml(e, i, d, suffix) {
    var span = (e.end && e.end !== e.date) ? fmt(e.date, { month: 'short', day: 'numeric' }) + ' \u2013 ' + fmt(e.end, { month: 'short', day: 'numeric', year: 'numeric' }) : fmt(e.date, { month: 'short', day: 'numeric', year: 'numeric' }) + (e.time ? ' · ' + e.time : '');
    return '<div class="psp-sc' + (e.done ? ' done' : '') + '" data-ps-act="item:' + i + '" style="border-left:5px solid ' + esc(e.color || '#33373D') + '"><div class="m" data-ps-act="item:' + i + '"><small>' + esc(e.jobName || '') + '</small><b>' + esc(e.title) + '</b><div class="psp-muted" style="display:block">' + esc(span + (suffix || '')) + '</div><div class="psp-muted" style="display:block">' + esc(e.who ? e.who : 'Unassigned') + '</div></div>' +
      '<button type="button" class="psp-ck' + (e.done ? ' on' : '') + '" data-ps-act="done:' + i + '" aria-label="Mark done">' + (e.done ? '&#10003;' : '') + '</button></div>';
  }
  function schedHtml(d) {
    var h = '<div class="psp-h"><b>Schedule</b></div>' +
      '<div class="psp-seg">' + [['list', 'List'], ['month', 'Month'], ['agenda', 'Agenda'], ['gantt', 'Gantt']].map(function (x) { return '<button type="button" class="' + (sMode === x[0] ? 'on' : '') + '" data-ps-act="smode:' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<div class="psp-seg"><button type="button" class="' + (sRange === 'week' ? 'on' : '') + '" data-ps-act="srange:week">Next 7 days</button><button type="button" class="' + (sRange === '30' ? 'on' : '') + '" data-ps-act="srange:30">Next 30 days</button></div>';
    if (sMode === 'gantt') return h.replace(/<div class="psp-seg"><button type="button" class="(?:on)?" data-ps-act="srange:week">[\s\S]*$/, '') + ganttHtml(d);
    if (sMode === 'month') return h.replace(/<div class="psp-seg"><button type="button" class="(?:on)?" data-ps-act="srange:week">[\s\S]*$/, '') + monthHtml(d);
    if (sMode === 'list') {
      h = h.replace(/<div class="psp-seg"><button type="button" class="(?:on)?" data-ps-act="srange:week">[\s\S]*$/, '');
      var li = d.sched.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.end || a.date) < (b.end || b.date) ? -1 : 1; });
      if (!li.length) return h + '<div class="psp-card psp-muted">Nothing scheduled.</div>';
      var ti = -1; li.forEach(function (e, i) { if (ti < 0 && e.date >= d.today) ti = i; });
      window.__psItems = li; return h + li.map(function (e, i) { return (i === ti ? '<div id="psToday"></div>' : '') + cardHtml(e, i, d); }).join('');
    }
    var end = sRange === 'week' ? iso(new Date(parse(d.today).getTime() + 6 * 864e5)) : iso(new Date(parse(d.today).getTime() + 30 * 864e5));
    var items = d.sched.filter(function (e) { return (e.end || e.date) >= d.today && e.date <= end; });
    if (!items.length) return h + '<div class="psp-card psp-muted">Nothing scheduled in this range.</div>';
    window.__psItems = items;
    var byDay = {}, keys = [];
    items.forEach(function (e, i) {
      var wds = [], t = parse(e.date), z = parse(e.end || e.date);
      for (var c = new Date(t.getTime()); c <= z; c = new Date(c.getTime() + 864e5)) { var g = c.getDay(); if (g !== 0 && g !== 6) wds.push(iso(c)); }
      if (!wds.length) wds = [e.date];
      wds.forEach(function (k, j) { if (k < d.today || k > end) return; if (!byDay[k]) { byDay[k] = []; keys.push(k); } byDay[k].push({ e: e, i: i, k: j + 1, n: wds.length }); });
    });
    keys.sort();
    var out = '';
    keys.forEach(function (k) {
      out += '<div class="psp-dh">' + esc(fmt(k, { weekday: 'short', month: 'short', day: '2-digit', year: 'numeric' })) + '</div>';
      byDay[k].forEach(function (r) { out += cardHtml(r.e, r.i, d, ' (Day ' + r.k + ' of ' + r.n + ')'); });
    });
    return h + out;
  }
  function itemDetailHtml(d) {
    var e = mv; if (!e) return '<div class="psp-card psp-muted">Pick an item from the Schedule.</div>';
    var n = e.wd || Math.max(1, Math.round((parse(e.end || e.date) - parse(e.date)) / 864e5) + 1), rel = e.rel || [];
    var fld = function (l, v) { return '<div class="psp-fr"><span>' + l + '</span><b>' + esc(v) + '</b></div>'; };
    return '<div class="psp-h"><button type="button" class="psp-back" data-ps-act="view:sched">&lsaquo; Schedule</button></div>' +
      '<div class="psp-card"><b style="font-size:18px;line-height:1.25;display:block;overflow-wrap:anywhere">' + esc(e.title) + '</b>' + (e.jobName ? '<div class="psp-muted" style="display:block">' + esc(e.jobName) + '</div>' : '') + '</div>' +
      '<div class="psp-card">' + fld('Start', fmt(e.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })) + fld('End', fmt(e.end || e.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })) + fld('Work days', String(n)) + fld('Assigned to', e.who || 'Unassigned') + fld('Progress', (e.done ? 100 : (e.prog || 0)) + '%') + (e.time ? fld('Time', e.time) : '') + (e.note ? fld('Notes', e.note) : '') + '</div>' +
      '<div class="psp-card"><b>Related items</b>' + (rel.length ? rel.map(function (r) { return '<div class="psp-fr"><span>' + esc(r.k) + '</span><b>' + esc(r.title) + '</b></div>'; }).join('') : '<div class="psp-muted" style="display:block;margin-top:6px">None linked.</div>') + '</div>' +
      '<div class="psp-qa" style="grid-template-columns:1fr 1fr">' + '<button type="button" class="psp-save" data-ps-act="cdate">Change date</button>' + (e.done ? '' : '<button type="button" class="psp-save alt" data-ps-act="idone">Mark done</button>') + '</div>';
  }
  function logDate(x) { x = String(x || ''); return /^\d{4}-\d\d-\d\d$/.test(x) ? fmt(x, { weekday: 'short', month: 'short', day: 'numeric' }) : x.replace(/, \d{4}$/, ''); }
  function logsHtml(d) {
    var h = '<div class="psp-h"><b>Daily Logs</b></div>';
    if (!d.logs.length) return h + '<div class="psp-card psp-muted">No daily logs here yet. Tap +, or say it to Ask BF.</div>';
    return h + d.logs.map(function (l) { return '<div class="psp-log"><b>' + esc(logDate(l.date)) + (l.at && !isNaN(new Date(l.at)) ? ' ' + esc(new Date(l.at).toLocaleTimeString('en-US', { timeZone: window.bfTz || 'America/Los_Angeles', hour: 'numeric', minute: '2-digit' })) : '') + (l.title ? ' | ' + esc(l.title) : '') + '</b><div class="psp-muted">' + esc([l.jobName && !d.jobName ? l.jobName : '', l.author, l.visibility, (function (pc) { return pc ? pc + ' photo' + (pc === 1 ? '' : 's') : ''; })(Array.isArray(l.photos) ? l.photos.length : (parseInt(l.photos, 10) || 0))].filter(Boolean).join(' · ')) + '</div>' + (l.text ? '<p>' + esc(String(l.text).slice(0, 220)) + '</p>' : '') + '</div>'; }).join('');
  }
  /* a field with a mic on it: the same dictate() the Ask BF box uses (live words, or the server types out short recordings), so talking works on every field of the phone forms */
  /* Client can see starts ticked when the client's own setting says so (entry-types.<client>.json types.dailylog.client_default, KDB: on); once the person taps it, their choice stands until the log is published. */
  function logCli() { return shareTouched ? !!shares.cli : !!(shares.cli || (window.bfEntryFlag && window.bfEntryFlag('dailylog', 'client_default'))); }
  function micField(inner, id) { return '<div class="psp-mw">' + inner + '<button type="button" class="psp-mic" data-for="' + id + '" aria-label="Talk instead of typing">' + svg('mic') + '</button><div class="psp-muted psp-mh" hidden></div></div>'; }
  function composeHtml() {
    var j = curJob() === 'all' ? '' : jobName(), td = (window.bfLocalToday && window.bfLocalToday()) || '';
    return '<div class="ps-fh"><button type="button" class="ps-bk" data-ps-act="view:logs" aria-label="Close">&times; Close</button><b>Add Daily Log</b><button type="button" class="psp-pub" data-ps-act="savelog"' + (logBusy ? ' disabled' : '') + '>' + (logBusy ? 'Saving…' : 'Publish') + '</button></div>' +
      micField('<input class="psp-ti" id="psLogTitle" placeholder="Title (optional)" value="' + esc(logTitle) + '">', 'psLogTitle') +
      '<button type="button" class="psp-jobrow" data-ps-act="formjob"><span>Job *</span><b>' + esc(j || 'Choose a job') + '</b><i>&#9662;</i></button>' +
      '<div class="psp-jobrow psp-daterow"><span>Date *</span><b>' + esc(td ? fmt(td, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : 'Today') + '</b></div>' +
      micField('<textarea class="psp-ta psp-lt" id="psLogText" placeholder="Progress:&#10;Issues:&#10;Materials Delivered:">' + esc(logDraft) + '</textarea>', 'psLogText') +
      '<div class="psp-cam2"><label class="psp-camb">' + svg('cam') + 'Camera<input type="file" id="psLogCam" accept="image/*" capture="environment" hidden></label><label class="psp-camb">' + svg('img') + 'Library<input type="file" id="psLogLib" accept="image/*" multiple hidden></label>' +
      '</div><label class="bf-chk" style="margin:4px 0 10px"><input type="checkbox" data-ps-act="vis:cli"' + (logCli() ? ' checked' : '') + '> Client can see (shows on their portal)</label>' +
      (logFiles.length ? '<div class="psp-thumbs">' + logFiles.map(function (f, i) { return '<span class="psp-th"><img alt="" src="' + esc(f.__u || (f.__u = URL.createObjectURL(f))) + '"><button type="button" aria-label="Remove photo" data-ps-act="logrm:' + i + '">&times;</button></span>'; }).join('') + '</div>' : '') +
      (logErr ? '<div class="psp-muted" style="color:#F2A0A0;margin:2px 2px 6px">' + esc(logErr) + '</div>' : '') +
      (logCli() ? '<div class="psp-muted" style="margin:2px 2px 0">Publish shares this log, and its photos, with the client on their portal.</div>' : '');
  }
  function dashTabs() {
    var v = view === 'compose' ? 'logs' : view;
    return '';   /* Home and Schedule are on the bottom bar now; Daily Logs has its card, the + sheet and More */
    return '<div class="psp-seg psp-dt">' + [['home', 'Home'], ['sched', 'Schedule'], ['logs', 'Daily Logs']].map(function (x) { return '<button type="button" class="' + (v === x[0] ? 'on' : '') + '" data-ps-act="view:' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>';
  }
  var tdAsked = false;
  function jumpToday() { if (!listJump || view !== 'sched' || sMode !== 'list') return; var pg = $('psPage'), tt = $('psToday'); if (pg && tt) pg.scrollTop = Math.max(0, tt.getBoundingClientRect().top - pg.getBoundingClientRect().top + pg.scrollTop - ((pg.querySelector('.psp-h + .psp-seg') || { offsetHeight: 0 }).offsetHeight + 24)); }
  function paint() {
    document.body.classList.toggle('ps-view', !!view && on);
    var pg = $('psPage'); if (!pg || !on) return;
    if (!view) { lastHtml = ''; return; }
    var d = data(); if (!d) { if (lastHtml !== 'x') { pg.innerHTML = '<div class="psp-card psp-muted">Loading…</div>'; lastHtml = 'x'; } return; }
    if (view === 'home' && !tdAsked && window.bfLoadTodos) { tdAsked = true; try { var pr = window.bfLoadTodos(); if (pr && pr.then) pr.then(function () { lastHtml = ''; paint(); }); } catch (e) { } }   // My Tasks needs the to-do list; load it once instead of waiting for the To-do tab
    var html = view === 'home' ? homeHtml(d) : view === 'sched' ? schedHtml(d) : view === 'itemd' ? itemDetailHtml(d) : view === 'logs' ? logsHtml(d) : composeHtml();
    html = dashTabs() + html;
    var key = view + '|' + html;
    if (key === lastHtml) return;
    if (view === 'compose' && lastHtml.indexOf('compose|') === 0 && document.activeElement && document.activeElement.id === 'psLogText') return;   // never redraw under a person who is typing
    var st = pg.scrollTop; lastHtml = key; pg.innerHTML = html; pg.scrollTop = st; fillTodos();
    if (listJump && view === 'sched' && sMode === 'list') { jumpToday(); setTimeout(jumpToday, 250); setTimeout(jumpToday, 900); }
  }

  function isWk(c) { var g = c.getDay(); return g !== 0 && g !== 6; }
  function endOf(st, wd) { var c = parse(st), n = 1; wd = Math.max(1, wd | 0); while (n < wd) { c = new Date(c.getTime() + 864e5); if (isWk(c)) n++; } return iso(c); }
  function wdBetween(st, en) { var c = parse(st), z = parse(en), n = 1; if (z <= c) return 1; while (c < z) { c = new Date(c.getTime() + 864e5); if (isWk(c)) n++; } return n; }
  function addDay(st, k) { return iso(new Date(parse(st).getTime() + k * 864e5)); }
  var edS = '', edW = 1, edW0 = 1, edS0 = '';
  function rngTxt(st, wd) { var en = endOf(st, wd); return fmt(st, { weekday: 'short', month: 'short', day: 'numeric' }) + (en !== st ? ' - ' + fmt(en, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : ', ' + fmt(st, { year: 'numeric' })) + ' (' + wd + ' work day' + (wd === 1 ? '' : 's') + ')'; }
  function stepRow(label, key) { return '<div class="psp-st"><span>' + label + '</span><button type="button" data-ps-act="estep:' + key + ':-1">&minus;1 day</button><button type="button" data-ps-act="estep:' + key + ':1">+1 day</button></div>'; }
  // ---------- sheets ----------
  /* ---- Schedule Item screen: a copy of Buildertrend's Schedule Item (Michael 12/19): same fields, same order, same sections, bottom bar with info, "...", Save + menu ---- */
  var edHK = 'all', ed = null, edTab = 'd', edNote = 'all', edHist = null, edMenu = '', edAsk = false, edInfo = false, edMsg = '';
  var ED_PAL = [['Green', '#2f8f4e'], ['Gold', '#e0b030'], ['Cream', '#efe4c8'], ['Purple', '#8a5fbf'], ['Blue', '#3b78c4'], ['Teal', '#2aa5a0'], ['Red', '#c8453b'], ['Orange', '#e08a3c'], ['Pink', '#d672a8'], ['Brown', '#7a4a24'], ['Gray', '#8a8f94'], ['Tan', '#d9a070']];
  var ED_REM = ['None', '1 Hour Before', '2 Hours Before', '4 Hours Before', '8 Hours Before', '12 Hours Before', '1 Day Before', '2 Days Before', '3 Days Before', '7 Days Before', '14 Days Before', '21 Days Before', '30 Days Before'];   /* BT's list, read 12/19 */
  var edPeople = { assignees: [], vendors: [] };
  function edInit(m) {
    var r = m.raw || {}, hasT = /^\d\d:\d\d$/.test(String(r.time || ''));
    return { id: m.id, job: m.job, title: m.title, start: m.date, wd: m.wd || Math.max(1, Math.round((parse(m.end || m.date) - parse(m.date)) / 864e5) + 1), as: (m.as || []).map(function (a) { return a && a.name ? a.name : a; }), prog: m.done ? 100 : (m.prog || 0), color: /^#[0-9a-f]{6}$/i.test(String(r.color || '')) ? r.color : '', hourly: hasT, t1: hasT ? r.time : '09:00', t2: r.endTime || '', rem: r.reminder || '', links: (r.links || []).map(function (l) { return { from: l.from, lag: l.lag || 0 }; }), phase: r.phase || '', tags: (r.tags || []).join(', '), gantt: r.showOnGantt !== false, cv: !!r.clientVisible, vend: (r.vendors || []).slice(), nInt: r.notes || '', nSub: r.subNotes || '' };
  }
  function edRole() { var r = String(window.__bfRole || '').toLowerCase(); return r === 'field' ? 'field' : (r === 'bookkeeper' || r === 'sub') ? 'view' : ''; }   /* the schedule service lets field crew mark an item complete only, and bookkeeper/sub read only: the screen says so instead of failing on Save */
  function edLock() {
    var k = edRole(); if (!k) return; var pn = $('psPn'); if (!pn) return;
    [].forEach.call(pn.querySelectorAll('input,select,textarea'), function (x) { if (k === 'field' && (x.id === 'psEp' || x.id === 'psEpr')) return; x.disabled = true; });
    [].forEach.call(pn.querySelectorAll('[data-ps-act^="edrm:"],[data-ps-act="epadd"],[data-ps-act^="epd:"],[data-ps-act^="ewd:"],[data-ps-act="esavec"],[data-ps-act="esaven"],[data-ps-act="emenu:s"],[data-ps-act="emenu:m"]'), function (x) { x.style.display = 'none'; });
    if (k === 'view') [].forEach.call(pn.querySelectorAll('[data-ps-act="esave"],[data-ps-act="ecomp"]'), function (x) { x.style.display = 'none'; });
  }
  function edPayload() {
    if (edRole() === 'field') return { id: ed.id, progress: Math.max(0, Math.min(100, parseInt(ed.prog, 10) || 0)) };
    var f = ed, it = { id: f.id, title: (f.title || '').trim() || (mv && mv.title) || '', assignees: (f.as || []).slice(), workDays: Math.max(0, parseInt(f.wd, 10) || 0), progress: Math.max(0, Math.min(100, parseInt(f.prog, 10) || 0)), color: f.color || '', reminder: f.rem || '', phase: f.phase || '', tags: String(f.tags || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean), showOnGantt: !!f.gantt, clientVisible: !!f.cv, vendors: (f.vend || []).slice(), notes: f.nInt || '', subNotes: f.nSub || '', links: (f.links || []).filter(function (l) { return l.from; }) };
    if (f.hourly && f.t1) { it.time = f.t1; if (f.t2) it.endTime = f.t2; } else if (mv && mv.raw && mv.raw.time) it.time = '';
    return it;
  }
  function edSave(then) {   /* then: '' stay, 'close', 'new' */
    if (!mv || !mv.id || !ed) return; var it = mv, f = edPayload(), moved = ed.start && ed.start !== it.date;
    cdBusy = 'save'; edMenu = ''; render();
    window.bfSchedApi('/api/item', { job: it.job, item: f }).then(function (r) {
      if (r.error) { window.__psErr = r.error; cdBusy = 'err'; render(); return; }
      cdBusy = ''; if (window.bfSchedRefresh) setTimeout(window.bfSchedRefresh, 700);
      if (moved) { cdDate = ed.start; act('cdrev'); return; }   /* a changed start date still shows what shifts before anything moves */
      if (then === 'close') { closeAll(); lastHtml = ''; paint(); }
      else if (then === 'new') { closeAll(); lastHtml = ''; paint(); openSheet('newitem'); }
      else { edMsg = 'Saved'; render(); }
    });
  }
  function edAssignOpts() { var o = {}, add = function (n) { n = String(n || '').trim(); if (n) o[n] = 1; }; edPeople.assignees.forEach(add); try { (window.bfTeamNames ? window.bfTeamNames() : []).forEach(add); } catch (e) { } return Object.keys(o).sort(); }
  function edPick(k, list, opts) { var left = opts.filter(function (n) { return list.indexOf(n) < 0; }); return '<div class="bt-chips">' + list.map(function (n, i) { return '<span class="bt-chip">' + esc(n) + '<button type="button" data-ps-act="edrm:' + k + ':' + i + '" aria-label="Remove ' + esc(n) + '">&times;</button></span>'; }).join('') + '</div><select class="ps-date" data-pick="' + k + '"><option value="">Add&hellip;</option>' + left.map(function (n) { return '<option>' + esc(n) + '</option>'; }).join('') + '</select>'; }
  function itemForm() {
    var f = ed, it = mv, r = it.raw || {}, e1 = endOf(f.start || it.date, Math.max(1, parseInt(f.wd, 10) || 1)), h = '';
    var back = cdProp ? '<button type="button" class="psp-back" data-ps-act="cdback">&lsaquo; Back</button>' : '<button type="button" class="psp-back" data-ps="close">&lsaquo; Close</button>';
    h += '<div class="ps-eh">' + back + '<h3>Schedule Item</h3>' + (cdProp ? '' : sayChip('sayit')) + '</div><p class="ps-note bt-job">' + esc(it.jobName || jobName() || '') + '</p>';
    h += '<div class="bt-tabs"><button type="button" class="' + (edTab === 'd' ? 'on' : '') + '" data-ps-act="etab:d">Schedule Item Details</button><button type="button" class="' + (edTab === 'r' ? 'on' : '') + '" data-ps-act="etab:r">Related Items</button></div>';
    if (edTab === 'r') {
      var by = {}; (wcache[it.job] && wcache[it.job].items || []).forEach(function (x) { by[x.id] = x; });
      var fol = (wcache[it.job] && wcache[it.job].items || []).filter(function (x) { return x.status !== 'deleted' && (x.links || []).some(function (l) { return l.from === it.id; }); });
      h += '<div class="bt-card"><h4>Related Items</h4>' + ((it.rel || []).length ? (it.rel || []).map(function (x) { return '<div class="ps-note">' + esc(x.k) + ': <b>' + esc(x.title) + '</b></div>'; }).join('') : '<p class="ps-note">Nothing related yet.</p>') + '</div>';
      return h + edBar();
    }
    var pcol = f.color || '#7a4a24';
    h += '<div class="bt-card"><h4>Schedule Item Details</h4>' +
      (r.completed && f.prog >= 100 ? '<p class="ps-note">&#10003; Completed on ' + esc(fmt(String(r.completed.at || '').slice(0, 10), { month: 'short', day: 'numeric', year: 'numeric' })) + ' by ' + esc(String(r.completed.by || '').toUpperCase()) + '</p>' : '') + '<button type="button" class="psp-cmp" data-ps-act="ecomp"><i class="' + (f.prog >= 100 ? 'on' : '') + '">' + (f.prog >= 100 ? '&#10003;' : '') + '</i>Complete</button>' +
      '<div class="ps-f"><label for="psEt">Title *</label><input type="text" id="psEt" class="psp-ti" value="' + esc(f.title) + '"></div>' +
      '<div class="ps-f"><label for="psEc">Display Color</label><div class="bt-dot"><i style="background:' + esc(pcol) + '"></i><select id="psEc" class="ps-date" style="padding-left:40px"><option value="">Default</option>' + ED_PAL.map(function (c) { return '<option value="' + c[1] + '"' + (String(f.color).toLowerCase() === c[1] ? ' selected' : '') + '>' + c[0] + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="ps-f"><label>Assignees</label>' + edPick('as', f.as, edAssignOpts()) + '</div>' +
      '<div class="ps-f"><label for="psEs">Start Date *</label><input type="date" id="psEs" class="ps-date" value="' + esc(f.start) + '"></div>' +
      '<div class="ps-f"><label for="psEw">Work Days *</label><div class="bt-stp"><button type="button" data-ps-act="ewd:-1" aria-label="One less day">&minus;</button><input type="number" inputmode="numeric" min="0" id="psEw" class="psp-ti" value="' + esc(f.wd) + '"><span>day</span><button type="button" data-ps-act="ewd:1" aria-label="One more day">+</button></div></div>' +
      '<div class="ps-f"><label for="psEe">End Date *</label><input type="date" id="psEe" class="ps-date" value="' + esc(e1) + '"></div>' +
      '<label class="ps-sw bf-chk">Hourly<input type="checkbox" id="psEh"' + (f.hourly ? ' checked' : '') + '></label>' +
      (f.hourly ? '<div class="ps-f" style="margin-top:12px"><label for="psEt1">Start Time *</label><input type="time" id="psEt1" class="ps-date" value="' + esc(f.t1) + '"></div><div class="ps-f"><label for="psEt2">End Time</label><input type="time" id="psEt2" class="ps-date" value="' + esc(f.t2) + '"></div>' : '') +
      '<div class="ps-f" style="margin-top:12px"><label for="psEp">Progress</label><div class="bt-stp"><input type="range" min="0" max="100" id="psEpr" class="bt-rng" value="' + esc(f.prog) + '"><input type="number" inputmode="numeric" min="0" max="100" id="psEp" class="psp-ti" value="' + esc(f.prog) + '" style="width:80px;flex:none"><span>%</span></div></div>' +
      '<div class="ps-f"><label for="psErm">Reminder</label><select id="psErm" class="ps-date">' + (ED_REM.concat(f.rem && ED_REM.indexOf(f.rem) < 0 ? [f.rem] : [])).map(function (x) { var v = x === 'None' ? '' : x; return '<option value="' + esc(v) + '"' + (f.rem === v ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select></div></div>';
    var opts = (wcache[it.job] && wcache[it.job].items || []).filter(function (x) { return x.status !== 'deleted' && x.id !== it.id; });
    h += '<div class="bt-card"><h4>Predecessors</h4>' + (f.links.length ? f.links.map(function (l, n) { return '<div class="ps-f"><select class="ps-date" data-pf="' + n + '"><option value="">Choose item</option>' + opts.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === l.from ? ' selected' : '') + '>' + esc(x.titleClean || x.title) + '</option>'; }).join('') + '</select><div class="bt-stp" style="margin-top:8px"><span class="bt-fs">Finish-to-Start</span><input type="number" inputmode="numeric" class="psp-ti" data-pl="' + n + '" value="' + esc(l.lag) + '" style="width:80px;flex:none"><span>days</span><button type="button" data-ps-act="epd:' + n + '" aria-label="Remove predecessor">&#128465;</button></div></div>'; }).join('') : '<p class="ps-note">None.</p>') + '<button type="button" class="bt-lnk" data-ps-act="epadd">+ Add Predecessor</button></div>';
    h += '<div class="bt-card"><h4>Schedule Item Phase</h4><div class="ps-f"><label for="psEph">Phase</label><input type="text" id="psEph" class="psp-ti" placeholder="Unassigned" value="' + esc(f.phase) + '"></div><h4>Schedule Item Tags</h4><div class="ps-f"><label for="psEtg">Tags</label><input type="text" id="psEtg" class="psp-ti" placeholder="Separate tags with commas" value="' + esc(f.tags) + '"></div></div>';
    h += '<div class="bt-card"><h4>Schedule Viewing</h4><label class="ps-sw bf-chk">Show on Gantt<input type="checkbox" id="psEg"' + (f.gantt ? ' checked' : '') + '></label><label class="ps-sw bf-chk" style="margin-top:8px">Show Client (1 month ahead)<input type="checkbox" id="psEcv"' + (f.cv ? ' checked' : '') + '></label><div class="ps-f" style="margin-top:12px"><label>Subs/Vendors</label>' + edPick('vend', f.vend, edPeople.vendors) + '</div><p class="ps-note">All Assigned Subs/Vendors have been granted viewing access and will receive notifications on this schedule item.</p></div>';
    h += '<div class="bt-card"><div class="bt-tabs"><button type="button" class="' + (edNote === 'all' ? 'on' : '') + '" data-ps-act="enote:all">All Notes</button><button type="button" class="' + (edNote === 'int' ? 'on' : '') + '" data-ps-act="enote:int">Internal Notes</button><button type="button" class="' + (edNote === 'sub' ? 'on' : '') + '" data-ps-act="enote:sub">Sub Notes</button></div>' +
      (edNote === 'all' ? '<p class="ps-note"><b>Internal</b></p><p>' + (esc(f.nInt) || '<span class="ps-note">None</span>') + '</p><p class="ps-note"><b>Sub</b></p><p>' + (esc(f.nSub) || '<span class="ps-note">None</span>') + '</p>' : '<textarea id="psEnt" class="psp-ta" rows="4">' + esc(edNote === 'int' ? f.nInt : f.nSub) + '</textarea>') + '</div>';
    var b0 = it.base, dd1 = function (a, b) { return Math.round((parse(a) - parse(b)) / 864e5); };
    h += '<div class="bt-card"><h4>Baseline</h4>' + (b0 ? '<p class="ps-note">Set on ' + esc(String(it.baseAt || '').slice(0, 10)) + '</p><div class="psp-fr"><span>Baseline</span><b>' + esc(fmt(b0.start, { month: 'short', day: 'numeric', year: 'numeric' })) + ' &ndash; ' + esc(fmt(b0.end || b0.start, { month: 'short', day: 'numeric', year: 'numeric' })) + '</b></div><div class="psp-fr"><span>Current</span><b>' + esc(fmt(it.date, { month: 'short', day: 'numeric', year: 'numeric' })) + ' &ndash; ' + esc(fmt(it.end || it.date, { month: 'short', day: 'numeric', year: 'numeric' })) + '</b></div>' + (dd1(it.date, b0.start) ? '<p class="ps-note">' + (dd1(it.date, b0.start) > 0 ? '+' : '') + dd1(it.date, b0.start) + ' days from baseline</p>' : '') : '<p class="ps-note">No baseline set.</p>') + '</div>';
    var hs = edHist || [], hk = edHK;
    h += '<div class="bt-card"><h4>Shift History</h4><div class="bt-tabs"><button type="button" class="' + (hk === 'all' ? 'on' : '') + '" data-ps-act="ehk:all">All</button><button type="button" class="' + (hk === 'direct' ? 'on' : '') + '" data-ps-act="ehk:direct">Direct</button><button type="button" class="' + (hk === 'indirect' ? 'on' : '') + '" data-ps-act="ehk:indirect">Indirect</button></div>' +
      (edHist === null ? '<p class="ps-note">Loading&hellip;</p>' : (function () { var rows = hs.filter(function (x) { return hk === 'all' || x.kind === hk; }); return rows.length ? rows.map(function (x) { return '<div class="psp-fr"><span>' + esc(String(x.at || '').slice(0, 10)) + ' &middot; ' + (x.kind === 'direct' ? 'Direct' : 'Indirect') + '</span><b>' + esc(fmt(x.from, { month: 'short', day: 'numeric' })) + ' &rarr; ' + esc(fmt(x.to, { month: 'short', day: 'numeric' })) + '</b></div>'; }).join('') : '<p class="ps-note">There are no shifts on this Schedule</p>'; })()) + '</div>';
    /* Attachments and Create RFI are left out until they work (no dead buttons, Michael 12/19 review) */
    return h + edBar();
  }
  function edBar() {
    var h = '';
    if (cdBusy === 'err') h += '<p class="ps-note">' + esc(window.__psErr || 'Could not save.') + '</p>';
    if (cdProp) {
      var ch = cdProp.changes || [];
      h += '<div class="bt-card"><h4>Moving to ' + esc(fmt(cdDate, { weekday: 'short', month: 'short', day: 'numeric' })) + ' shifts ' + ch.length + ' item' + (ch.length === 1 ? '' : 's') + '</h4>' + ch.slice(0, 12).map(function (x) { return '<div class="ps-note">' + esc(x.title) + ': ' + esc(fmt(x.from, { month: 'short', day: 'numeric' })) + ' &rarr; ' + esc(fmt(x.to, { month: 'short', day: 'numeric' })) + '</div>'; }).join('') + (ch.length > 12 ? '<div class="ps-note">and ' + (ch.length - 12) + ' more</div>' : '') + ((cdProp.needsApproval || []).length ? '<p class="ps-note">A weekend date from the system needs owner approval.</p>' : '') + '</div>' + row('sched', cdBusy === 'apply' ? 'Saving…' : 'Apply move', 'Saves the new date and the shifted items', 'cdapply') + row('dot', 'Back to edit', 'Change the form or cancel the move', 'cdback');
      return h;
    }
    if (edAsk) h += '<div class="bt-card"><h4>Delete this item?</h4><p class="ps-note">&ldquo;' + esc(mv.title) + '&rdquo; will be removed from the schedule.</p><div class="bt-stp"><button type="button" class="bt-btn bt-red" data-ps-act="edel">Delete</button><button type="button" class="bt-btn" data-ps-act="edelno">Cancel</button></div></div>';
    if (edRole()) h += '<p class="ps-note">' + (edRole() === 'field' ? 'You can mark this item complete. The office changes everything else.' : 'You can look at this item. The office changes it.') + '</p>';
    if (edInfo) h += '<p class="ps-note">Schedule Item: fill in the details, then Save. Copy and Delete are under the three dots.</p>';
    if (edMsg) h += '<p class="ps-note" role="status">' + esc(edMsg) + '</p>';
    h += '<div class="bt-bar"><button type="button" class="bt-i" data-ps-act="einfo" aria-label="Info">&#9432;</button><span style="flex:1"></span><div class="bt-mw"><button type="button" class="bt-i" data-ps-act="emenu:m" aria-label="More actions">&hellip;</button>' + (edMenu === 'm' ? '<div class="bt-pop"><button type="button" data-ps-act="ecopy">Copy</button><button type="button" class="bt-red" data-ps-act="edelask">Delete</button></div>' : '') + '</div><div class="bt-mw"><span class="bt-sv"><button type="button" class="bt-go" data-ps-act="esave">' + (cdBusy === 'save' ? 'Saving&hellip;' : 'Save') + '</button><button type="button" class="bt-go bt-dd" data-ps-act="emenu:s" aria-label="Save options">&#9662;</button></span>' + (edMenu === 's' ? '<div class="bt-pop bt-popr"><button type="button" data-ps-act="esavec">Save and close</button><button type="button" data-ps-act="esaven">Save and new</button></div>' : '') + '</div></div>';
    return h;
  }
  function render() {
    var h = '', j = curJob() === 'all' ? '' : jobName();
    if (sheet === 'add') {
      /* same list and names as the desktop job header + the + button: + Daily Log, + To-do, Change order, Message <first>, View as client, Web meeting, Directions, Bill or receipt, Record a meeting */
      var pgs = pages(), ji = window.bfJobInfo ? window.bfJobInfo() : null;
      /* ONE fixed order for everyone (Michael 12/18); per-client override in phone-shell.json "plus". Items a person's rights don't allow are hidden, never greyed. */
      var rcptRole = !!(window.bfReceiptRole && window.bfReceiptRole()), ITEMS = {
        log: function () { return row('logs', 'Daily Log', 'What happened today on site', 'compose'); },
        receipt: function () { return row('bill', 'Bill or Receipt', 'Take a photo; BuildFlowAI reads it and files it', 'rcptcam'); },   /* the field's way in for everyone (Michael 12/19); the full Bill form stays on the desktop and the bill list */
        photos: function () { return row('cam', 'Photos or files', 'Filed to this job', 'pfsheet'); },
        todo: function () { return row('todo', 'To-do', 'Something someone needs to do', 'todonew'); },
        co: function () { return (pgs.co && !rcptRole) ? row('co', 'Change order', '', 'form:co') : ''; },
        po: function () { return (pgs.fpo && !rcptRole) ? row('po', 'PO', '', 'form:po') : ''; },
        msg: function () { return row('msg', 'Compose Message' + (ji && ji.first ? ' to ' + ji.first : ''), '', 'form:msg'); },
        meeting: function () { return row('mic', 'Record a meeting', '', 'rec'); }
      }, ORDER = (cfg.plus && cfg.plus.length) ? cfg.plus : ['log', 'receipt', 'photos', 'todo', 'co', 'po', 'msg', 'meeting'];
      h = '<h3>Quick add</h3>' + ORDER.map(function (k) { return ITEMS[k] ? ITEMS[k]() : ''; }).join('') +
        (ji && ji.lead ? row('msg', 'View as client', '', 'jobact:view') + row('cam', 'Web meeting', '', 'jobact:meet') : '') +
        (ji ? row('dot', 'Directions', '', 'jobact:dir') : '');
    } else if (sheet === 'rcpt') {
      h = '<div class="ps-eh"><button type="button" class="psp-back" data-ps="close">&lsaquo; Close</button><h3>Receipt</h3></div><div id="psRcptBox" class="psp-muted" style="display:block;font-size:15px;color:#F1EEE6;line-height:1.5">Reading the receipt…</div>';
    } else if (sheet === 'pf') {
      h = '<div class="ps-eh"><button type="button" class="psp-back" data-ps-act="addsheet">&lsaquo;</button><h3>Photos or files</h3></div>' + row('cam', 'Camera', '', 'pfcam') + row('img', 'Library', '', 'addphotos') + row('doc', 'Files', '', 'photosfiles');
    } else if (sheet === 'todo') {
      /* the desktop To-Do box (input + Add), full screen, with Say it instead under it */
      h = '<div class="ps-eh"><button type="button" class="psp-back" data-ps="close">&lsaquo; Close</button><h3>To-do</h3>' + sayChip('tdsay') + '</div>' + (curJob() === 'all' ? '' : '<p class="ps-note">For ' + esc(jobName()) + '</p>') + '<div class="ps-f"><label for="psTd">New to-do</label>' + micField('<input type="text" id="psTd" class="psp-ti" placeholder="Add a to-do, or tap the mic and say it" autocomplete="off">', 'psTd') + '</div>' + row('todo', 'Add', '', 'tdadd');
    } else if (sheet === 'note') {
      /* same words the desktop Site notes "+ Add" sends to Ask BF; the form comes first, Say it instead sits top right */
      h = '<div class="ps-eh"><button type="button" class="psp-back" data-ps="close">&lsaquo; Close</button><h3>Daily log</h3>' + sayChip('notesay') + '</div><p class="ps-note">' + esc(j || '') + '</p><div class="ps-f"><label for="psNt">Note</label><textarea id="psNt" class="psp-ta" rows="5" placeholder="What should the crew know?"></textarea></div>' + row('logs', 'Add note', 'Opens Ask BF with your words to confirm', 'noteadd');
    } else if (sheet === 'person') {
      var pp = window.__psPerson || {};
      h = '<h3>' + esc(pp.name || '') + '</h3>' + (pp.role ? '<p class="ps-note">' + esc(pp.role) + '</p>' : '') +
        (pp.phone ? '<a class="ps-row" href="tel:' + esc(String(pp.phone).replace(/[^\d+]/g, '')) + '">' + svg('msg') + '<span class="ps-t">Call<small>' + esc(pp.phone) + '</small></span></a><a class="ps-row" href="sms:' + esc(String(pp.phone).replace(/[^\d+]/g, '')) + '">' + svg('msg') + '<span class="ps-t">Text</span></a>' : '') +
        (pp.email ? '<a class="ps-row" href="mailto:' + esc(pp.email) + '">' + svg('msg') + '<span class="ps-t">Email<small>' + esc(pp.email) + '</small></span></a>' : '') +
        (!pp.phone && !pp.email ? '<p class="ps-note">No phone or email on file.</p>' : '');
    } else if (sheet === 'billpo') {
      h = '<h3>Bill or PO</h3>' + row('bill', 'Record a bill', 'Snap the receipt, we read it', 'sayj:Record a bill| on ') + row('po', 'Issue a PO', 'Example: "PO to the framer, $12,000"', 'sayj:PO| on ') + row('bill', 'See bills', '', 'pg:fbills');
    } else if (sheet === 'job') {
      var cj = curJob(), all = jobs(), rec = recents().map(function (id) { return all.filter(function (x) { return x.id === id; })[0]; }).filter(Boolean).slice(0, 3),
        jr = function (x) { return '<button type="button" class="ps-row" data-ps-act="job:' + esc(x.id) + '"><span class="ps-t">' + esc(x.name) + (x.presale ? '<small>Pre-sale</small>' : '') + '</span>' + (x.id === cj ? '<span class="ps-ch" aria-label="Selected">&#10003;</span>' : '') + '</button>'; };
      h = '<h3 style="text-align:center">' + (pending ? 'Which job is this for?' : 'Jobs') + '</h3>' +
        (rec.length ? '<div class="psp-muted" style="margin:4px 2px 6px">Recents</div>' + rec.map(jr).join('') : '') +
        '<div class="psp-muted" style="margin:10px 2px 6px">All</div>' + all.map(jr).join('') +
        (pending ? '' : '<button type="button" class="ps-row" data-ps-act="job:all"><span class="ps-t">All Listed<small>Every job together</small></span>' + (cj === 'all' ? '<span class="ps-ch" aria-label="Selected">&#10003;</span>' : '') + '</button>');
    } else if (sheet === 'item' && mv) {
      if (!ed || ed.id !== mv.id) { ed = edInit(mv); edTab = 'd'; edNote = 'all'; edHK = 'all'; edMenu = ''; edAsk = false; edInfo = false; edMsg = ''; edHist = null; (function (m) { window.bfSchedApi('/api/people', { job: m.job }).then(function (r) { if (r && r.assignees) { edPeople = r; render(); } }); window.bfSchedApi('/api/item-history', { job: m.job, id: m.id }).then(function (r) { if (mv && mv.id === m.id) { edHist = r.history || []; render(); } }).catch(function () { edHist = []; }); })(mv); }
      h = itemForm();
    } else if (sheet === 'itemmenu' && mv) {
      h = '<div class="ps-eh"><h3 style="padding:0;text-align:center">' + esc(mv.title) + '</h3><button type="button" class="psp-x" data-ps="close" aria-label="Close">&times;</button></div>' +
        row('sched', 'Edit date', '', 'edate') + row('todo', 'View details', '', 'edetails');
    } else if (sheet === 'edate' && mv) {
      h = '<div class="ps-eh"><button type="button" class="psp-back" data-ps="close">&lsaquo; Close</button><h3>Edit date</h3></div><p class="ps-note">' + esc(mv.title) + '</p>' +
        '<div class="psp-fr"><span>Current</span><b>' + esc(rngTxt(edS0, edW0)) + '</b></div><div class="psp-fr"><span>New</span><b>' + esc(rngTxt(edS, edW)) + '</b></div>' +
        stepRow('Move event', 'mv') + stepRow('Start date', 'st') + stepRow('End date', 'en') +
        (cdBusy === 'err' ? '<p class="ps-note">' + esc(window.__psErr || 'Could not save.') + '</p>' : '') +
        ((edS !== edS0 || edW !== edW0) ? row('sched', cdBusy === 'save' ? 'Saving…' : (edW === edW0 ? 'Review move' : 'Save'), edW === edW0 ? 'See what shifts before anything changes' : '', 'edsave') : '') +
        '<button type="button" class="ps-row" data-ps="close"><span class="ps-t">Cancel</span></button>';
    } else if (sheet === 'cdate' && mv) {
      h = '<h3>Change date</h3><p class="ps-note">' + esc(mv.title) + ' now starts ' + esc(fmt(mv.date, { weekday: 'short', month: 'short', day: 'numeric' })) + '.</p>';
      if (cdProp) {
        var ch = cdProp.changes || [];
        h += '<p class="ps-note"><b>Moving to ' + esc(fmt(cdDate, { weekday: 'short', month: 'short', day: 'numeric' })) + ' shifts ' + ch.length + ' item' + (ch.length === 1 ? '' : 's') + ':</b></p>' + ch.slice(0, 12).map(function (x) { return '<div class="ps-note">' + esc(x.title) + ': ' + esc(fmt(x.from, { month: 'short', day: 'numeric' })) + ' &rarr; ' + esc(fmt(x.to, { month: 'short', day: 'numeric' })) + '</div>'; }).join('') + (ch.length > 12 ? '<div class="ps-note">and ' + (ch.length - 12) + ' more</div>' : '') +
          ((cdProp.needsApproval || []).length ? '<p class="ps-note">A weekend date from the system needs owner approval.</p>' : '') + row('sched', cdBusy === 'apply' ? 'Saving…' : 'Apply move', '', 'cdapply') + row('sched', 'Pick another date', '', 'cdback');
      } else {
        h += '<input type="date" class="ps-date" id="psCdDate" value="' + esc(cdDate || mv.date) + '" aria-label="New start date">' + (cdBusy === 'err' ? '<p class="ps-note">' + esc(window.__psErr || 'Could not check that date.') + '</p>' : '') + row('sched', cdBusy === 'rev' ? 'Checking…' : 'Review move', 'See what shifts before anything changes', 'cdrev');
      }
    } else if (sheet === 'newitem') {
      var jl = jobs().filter(function (x) { return !x.presale; }), cj = curJob();
      h = '<h3>New schedule item</h3><div class="ps-f"><label for="psNt">Title</label><input type="text" id="psNt" class="ps-ti" placeholder="What is it?"></div>' +
        (cj === 'all' ? '<div class="ps-f"><label for="psNj">Job</label><select id="psNj" class="ps-date"><option value="">Pick a job</option>' + jl.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>'; }).join('') + '</select></div>' : '<p class="ps-note">' + esc(jobName()) + '</p>') +
        '<div class="ps-f"><label for="psNs">Start date</label><input type="date" id="psNs" class="ps-date" value="' + esc((data() || {}).today || '') + '"></div>' +
        '<div class="ps-f"><label for="psNw">Work days</label><input type="number" inputmode="numeric" min="1" id="psNw" class="ps-ti" value="1"></div>' +
        (cdBusy === 'err' ? '<p class="ps-note">' + esc(window.__psErr || 'Could not save.') + '</p>' : '') + row('sched', cdBusy === 'save' ? 'Saving…' : 'Save', '', 'nisave');
    } else if (sheet === 'move' && mv) {
      var base = mv.date;
      h = '<h3>Move ' + esc(mv.title) + '</h3><p class="ps-note">Now ' + esc(fmt(base, { weekday: 'short', month: 'short', day: 'numeric' })) + '. You will see exactly what shifts before anything changes.</p>' +
        row('sched', 'Push 1 work day', fmt(workday(base, 1), { weekday: 'short', month: 'short', day: 'numeric' }), 'mvto:' + workday(base, 1)) +
        row('sched', 'Next Monday', fmt(nextMonday(base), { weekday: 'short', month: 'short', day: 'numeric' }), 'mvto:' + nextMonday(base)) +
        '<input type="date" class="ps-date" id="psMvDate" value="' + esc(base) + '" aria-label="Pick a date">' + row('sched', 'Use this date', '', 'mvpick') +
        row('mic', 'Say it', '"Move framing to Thursday"', 'say:Move ');
    } else if (sheet === 'more') {
      if (!more) {
        var groups = (window.dashNav && window.dashNav()) || [];
        var gs = groups;
        h = '<h3 style="text-align:center">More</h3><div class="psp-muted" style="text-align:center;margin:-2px 0 10px">' + esc(jobName() || 'All jobs') + '</div>' +
          gs.map(function (g) { var op = !!moreOpen[g.name]; return '<button type="button" class="ps-row" data-ps-act="grp:' + esc(g.name) + '"><span class="ps-t">' + esc(g.name) + '</span><span class="ps-ch">' + (op ? '&#8964;' : '&rsaquo;') + '</span></button>' + (op ? '<div class="ps-sub">' + lastFirst(g.pages).map(function (p) { return '<button type="button" class="ps-row ps-subrow" data-ps-act="pg:' + esc(p.id) + '"><span class="ps-t">' + esc(p.label) + (p.id === lastFin() ? '<small>Last opened</small>' : '') + '</span></button>'; }).join('') + '</div>' : ''); }).join('') +
          row('todo', 'To-do list', '', 'todo') + row('ask', 'Ask BF', '', 'chat') + (/^(owner|admin|operator|coordinator)$/.test(String(window.__bfRole || '').toLowerCase()) ? row('msg', 'Client view', 'What the client sees on their phone', 'clientview') : '') + row('idea', 'Suggest an idea', '', 'idea') + (/^(admin|operator)$/.test(String(window.__bfRole || '').toLowerCase()) ? row('file', 'Desk', 'Owner Desk', 'desk') : '') + (/^(admin|operator)$/.test(String(window.__bfRole || '').toLowerCase()) ? row('dot', 'Bugs', 'Daily bug list', 'bfbugs:bugs') + row('dot', 'All Ask BF questions', 'Every staff question, by day', 'bfbugs:asks') : '') + row('gear', 'Settings', 'Phone view switch', 'settings');
      } else if (more === 'settings') {
        h = '<h3>Settings</h3><label class="ps-sw">Phone view (this device)<input type="checkbox" id="psSw"' + (sess(KEY) === '0' ? '' : ' checked') + '></label><p class="ps-note">Turn off to go back to the old phone layout on this device. Takes effect right away.</p>' +
          (function () { var pg2 = pages(), r = ''; if (!/^(admin|operator|owner)$/.test(String(window.__bfRole || '').toLowerCase())) return ''; if (pg2.ctint) r += row('dot', 'Staff rights', 'Internal Users: each person\'s access', 'pg:ctint'); if (pg2.finv) r += row('dot', 'Feature switches', 'Invoices: team-wide on/off switches', 'pg:finv'); return r ? '<div class="psp-muted" style="margin:10px 2px 6px">Owner settings</div>' + r : ''; })();
      } else {
        var g = ((window.dashNav && window.dashNav()) || []).filter(function (x) { return x.name === more; })[0];
        h = '<h3>' + esc(more) + '</h3>' + (g ? lastFirst(g.pages).map(function (p) { return nav(p.label, p.id === lastFin() ? 'Last opened' : '', 'pg:' + p.id); }).join('') : '') + '<button type="button" class="ps-row" data-ps-act="back"><span class="ps-t">‹ Back to More</span></button>';
      }
    }
    var pn0 = $('psPn'), sc0 = pn0.scrollTop;   /* the Schedule Item form re-draws on each toggle: keep the place and use its own bottom bar instead of Close */
    if (sheet === 'item') { pn0.innerHTML = h; edLock(); pn0.scrollTop = sc0; return; }
    $('psPn').innerHTML = h + '<button type="button" class="ps-row" data-ps="close" style="justify-content:center;font-weight:700">' + (sheet === 'rcpt' ? 'Done' : 'Close') + '</button>';   /* the receipt screen has ONE closing button in its body: Done */
  }

  function act(a) {
    var m;
    if (a === 'photo') { closeAll(); tab('chat'); click('plus'); }
    else if ((m = a.match(/^form:(co|msg|bill|po)$/))) { openForm(m[1]); }
    else if ((m = a.match(/^saym:(.*)$/))) { closeForms(); say(m[1]); }
    else if (a === 'formclose') { closeForms(); }
    else if (a === 'todonew') { openSheet('todo', true); }
    else if (a === 'notenew') { if (curJob() === 'all') { pending = function () { openSheet('note', true); }; openSheet('job'); } else openSheet('note', true); }
    else if (a === 'notesay') { say('Add a daily log to ' + jobName() + ': '); }
    else if (a === 'noteadd') { var ntv = ($('psNt') && $('psNt').value || '').trim(); if (ntv) say('Add a daily log to ' + jobName() + ': ' + ntv); }
    else if (a === 'tdadd') { var tdv = ($('psTd') && $('psTd').value || '').trim(); if (!tdv) { toast('Type or say the to-do first.'); if ($('psTd')) $('psTd').focus(); return; } var cj1 = curJob(), tdgo = function () { var cj3 = curJob(); if (!window.bfPhoneSave) return; window.bfPhoneSave('todo', { title: tdv }, { job: cj3 === 'all' ? '' : cj3, jobName: jobName() }).then(function (msg) { closeAll(); lastHtml = ''; paint(); toast(msg); }, function (err) { window.__psErr = (err && err.message) || 'That did not save.'; var ph = $('psTd'); if (ph) { ph.value = ''; ph.placeholder = window.__psErr; } }); }; tdgo(); }   /* saves at once through the same sender as the Ask BF To-do card; Say it instead is still the chip */
    else if (a === 'tdsay') { say('Add to my to-do: '); }
    else if (a === 'pfsheet') { openSheet('pf'); }
    else if (a === 'addsheet') { openSheet('add'); }
    else if (a === 'rcptcam') { closeAll(); var ri = document.createElement('input'); ri.type = 'file'; ri.accept = 'image/*'; ri.setAttribute('capture', 'environment'); ri.multiple = true; ri.style.display = 'none'; document.body.appendChild(ri); ri.addEventListener('change', function () { var fl = [].slice.call(ri.files || []); setTimeout(function () { ri.remove(); }, 0); if (!fl.length) return; openSheet('rcpt', true); setTimeout(function () { var bx = $('psRcptBox'); if (bx && window.bfPhoneReceipt) window.bfPhoneReceipt(fl, bx); }, 50); }); ri.click(); }
    else if (a === 'pfcam' || a === 'addphotos') { var pj = window.bfJobInfo ? window.bfJobInfo() : null; if ((!pj || !pj.id) && recents()[0] && window.dashSetJob) { window.dashSetJob(recents()[0]); pj = window.bfJobInfo ? window.bfJobInfo() : null; } closeAll(); var go2 = function () { var jj = window.bfJobInfo ? window.bfJobInfo() : null; if (!jj || !jj.id) return; var pi = document.createElement('input'); pi.type = 'file'; pi.accept = 'image/*'; if (a === 'pfcam') pi.setAttribute('capture', 'environment'); else pi.multiple = true; pi.style.display = 'none'; document.body.appendChild(pi); pi.addEventListener('change', function () { var fl = [].slice.call(pi.files || []); setTimeout(function () { pi.remove(); }, 0); if (!fl.length) return; toast('Filing ' + fl.length + ' photo' + (fl.length > 1 ? 's' : '') + '…'); window.bfPhonePhotos(jj.id, fl).then(function (m) { toast(m + ' ' + 'Team only.'); if (window.dashRefresh) window.dashRefresh(); }, function (e) { toast((e && e.message) || 'Photos did not save. Nothing was filed.'); }); }); pi.click(); }; if (!pj || !pj.id) { pending = go2; openSheet('job'); } else go2(); }   /* BT: Photos or files > Camera / Library: files to this job right here, no trip to Ask BF */
    else if (a === 'photosfiles') { var ji2 = window.bfJobInfo ? window.bfJobInfo() : null, fi = $('files'); closeAll(); if (fi) { window.__pjh = ji2 ? ji2.id : ''; fi.removeAttribute('accept'); fi.click(); } }   /* the desktop + menu's Photos or files, filed to this job */
    else if (a === 'billrcpt') { closeAll(); tab('chat'); setTimeout(function () { var pl = $('plus'), pm = $('plusMenu'); if (pl && pm && pm.hidden) pl.click(); }, 250); }
    else if ((m = a.match(/^jobact:(.+)$/))) { closeAll(); if (window.bfJobAct) window.bfJobAct(m[1]); }
    else if (a === 'rec') { closeAll(); var ra = document.querySelector('a[data-rec]'); if (ra) { ra.click(); var rj = $('recJob'), cj = curJob(); if (rj && cj && cj !== 'all') { for (var ri2 = 0; ri2 < rj.options.length; ri2++) if (rj.options[ri2].value === cj) rj.value = cj; } } else { tab('chat'); click('mic'); } }   /* the recorder is its own full-screen sheet over whatever screen you are on */
    else if (a === 'mic') { closeAll(); tab('chat'); click('mic'); }
    else if (a === 'home') { setView('home'); }
    else if (a === 'chat') { closeAll(); tab('chat'); }
    else if (a === 'todo') { closeAll(); tab('todo'); }
    else if (a === 'clientview') { var runCv = function () { closeAll(); if (window.bfJobAct) window.bfJobAct('view'); }; if (curJob() === 'all') { pending = runCv; openSheet('job'); } else runCv(); }   /* same read-only client preview as the desktop View as client button, for the picked job; the portal draws its own phone layout */
    else if ((m = a.match(/^bfbugs:(bugs|asks)$/))) { closeAll(); if (window.bfBugs) window.bfBugs.open(m[1]); }
    else if (a === 'desk') { var dl = $('tabOwner'); closeAll(); if (dl && dl.href) window.open(dl.href, '_blank', 'noopener'); }
    else if (a === 'idea') { closeAll(); tab('chat'); setTimeout(function () { click('ideaBtn'); click('ideaCard'); }, 200); }
    else if (a === 'settings') { more = 'settings'; render(); }
    else if (a === 'back') { more = ''; render(); }
    else if (a === 'compose') { closeAll(); if (curJob() === 'all' && recents()[0] && window.dashSetJob) window.dashSetJob(recents()[0]); setView('compose'); }   /* like BT: the job you were last on is already picked; tap the Job row to change it */
    else if (a === 'formjob') { if ($('psLogText')) logDraft = $('psLogText').value; pending = null; openSheet('job'); }
    else if (a === 'talklog') { var jj = curJob() === 'all' ? '' : ' to ' + jobName(); say('Add a daily log' + jj + ': '); }
    else if (a === 'savelog') {
      var t = ($('psLogText') && $('psLogText').value || logDraft).trim();
      if (!t) { var ta = $('psLogText'); if (ta) ta.focus(); return; }
      if ($('psLogTitle')) logTitle = $('psLogTitle').value;
      var tt = logTitle.trim(), body = (tt ? tt + ': ' : '') + t;
      var run = function () {
        var cj2 = curJob(), jn2 = jobName();
        if (!window.bfPhoneSave || logBusy) return;
        logBusy = '1'; logErr = ''; lastHtml = ''; paint();
        window.bfPhoneSave('dailylog', { notes: logFiles.length ? t : body, title: tt, share: logCli() ? 'client' : 'internal' }, { job: cj2, jobName: jn2 }, logFiles).then(function (msg) {
          logBusy = ''; shareTouched = false; shares.cli = false; logDraft = ''; logTitle = ''; logFiles = []; idbFiles.save([]); try { localStorage.removeItem('bf-logdraft'); } catch (x) { } closeAll(); view = 'logs'; lastHtml = ''; paint(); sync();
          try { if (window.dashRefresh) window.dashRefresh().then(function () { lastHtml = ''; paint(); }); } catch (e) { }
          toast(msg);
        }, function (err) { logBusy = ''; logErr = (err && err.message) || 'That did not save. Nothing was added.'; lastHtml = ''; paint(); });
      };
      if (curJob() === 'all') { pending = run; openSheet('job'); } else run();
    }
    else if ((m = a.match(/^logrm:(\d+)$/))) { logFiles.splice(+m[1], 1); idbFiles.save(logFiles); if ($('psLogText')) logDraft = $('psLogText').value; lastHtml = ''; paint(); }
    else if (a === 'sayit') { if (!mv) return; var t6 = mv.title, j6 = mv.jobName, ch6 = [], g6 = function (id) { var el = $(id); return el ? String(el.value || '').trim() : ''; }, n6 = mv.wd || Math.max(1, Math.round((parse(mv.end || mv.date) - parse(mv.date)) / 864e5) + 1);
      if (g6('psEt') && g6('psEt') !== mv.title) ch6.push('title to ' + g6('psEt')); if (g6('psEs') && g6('psEs') !== mv.date) ch6.push('start date to ' + g6('psEs')); if (g6('psEw') && +g6('psEw') !== n6) ch6.push('work days to ' + g6('psEw')); if ($('psEa') && g6('psEa') !== ((mv.as || []).join(', ') || mv.who || '')) ch6.push('assigned to ' + g6('psEa')); if (g6('psEp') !== '' && +g6('psEp') !== (mv.done ? 100 : (mv.prog || 0))) ch6.push('progress to ' + g6('psEp') + '%');
      say('Change ' + t6 + (j6 ? ' on ' + j6 : '') + ': ' + (ch6.length ? ch6.join(', ') : '')); }   /* carries what was typed in the form but not saved yet */
    else if (a === 'esave') edSave('');
    else if (a === 'esavec') edSave('close');
    else if (a === 'esaven') edSave('new');
    else if (a === 'emenu:m' || a === 'emenu:s') { var mk = a.slice(-1); edMenu = edMenu === mk ? '' : mk; render(); }
    else if (a === 'einfo') { edInfo = !edInfo; render(); }
    else if (a === 'etab:d' || a === 'etab:r') { edTab = a.slice(-1); render(); }
    else if (a.indexOf('enote:') === 0) { edNote = a.slice(6); render(); }
    else if (a.indexOf('ehk:') === 0) { edHK = a.slice(4); render(); }
    else if (a === 'ewd:1' || a === 'ewd:-1') { ed.wd = Math.max(0, (parseInt(ed.wd, 10) || 0) + (a === 'ewd:1' ? 1 : -1)); render(); }
    else if (a.indexOf('edrm:') === 0) { var pp = a.split(':'); ed[pp[1]].splice(+pp[2], 1); render(); }
    else if (a === 'epadd') { ed.links.push({ from: '', lag: 0 }); render(); }
    else if (a.indexOf('epd:') === 0) { ed.links.splice(+a.slice(4), 1); render(); }
    else if (a === 'ecopy') { if (!mv) return; var cm = mv; closeAll(); lastHtml = ''; mv = null; window.bfSchedApi('/api/item', { job: cm.job, item: { title: cm.title + ' (copy)', start: cm.date, workDays: cm.wd || 1, assignees: (cm.as || []).map(function (x) { return x && x.name ? x.name : x; }) } }).then(function () { if (window.bfSchedRefresh) window.bfSchedRefresh(); toast('Copied'); }); }
    else if (a === 'edelask') { edMenu = ''; edAsk = true; render(); }
    else if (a === 'edelno') { edAsk = false; render(); }
    else if (a === 'edel') { if (!mv || !mv.id || !edAsk) return; var it6 = mv; closeAll(); window.bfSchedApi('/api/delete', { job: it6.job, id: it6.id }).then(function () { lastHtml = ''; if (window.bfSchedRefresh) window.bfSchedRefresh(); setTimeout(function () { lastHtml = ''; paint(); }, 700); paint(); }); }   /* only after the "Delete this item?" question; never a bare button next to Save (Kyle removed an item 4 times, 12/18) */
    else if (a === 'idet') { var keep = mv; closeAll(); mv = keep; view = 'itemd'; lastHtml = ''; if (window.showTab) window.showTab('dash'); paint(); sync(); }
    else if (a === 'edate') { if (!mv) return; cdProp = null; cdBusy = ''; edS0 = edS = mv.date; edW0 = edW = mv.wd || wdBetween(mv.date, mv.end || mv.date); var kq = mv; closeAll(); mv = kq; openSheet('edate'); }
    else if (a === 'edetails') { var kd = mv; closeAll(); mv = kd; cdProp = null; cdBusy = ''; cdDate = ''; openSheet('item', true); }
    else if ((m = a.match(/^estep:(mv|st|en):(-?1)$/))) { var dl = +m[2]; if (m[1] === 'mv') edS = addDay(edS, dl); else if (m[1] === 'st') { var en0 = endOf(edS, edW), ns0 = addDay(edS, dl); edS = ns0; edW = wdBetween(ns0, en0); } else edW = Math.max(1, edW + dl); render(); }
    else if (a === 'edsave') { if (!mv || !mv.id) return; var it7 = mv; if (edW === edW0) { cdDate = edS; sheet = 'cdate'; cdProp = null; render(); act('cdrev'); return; } cdBusy = 'save'; render(); var fin = function () { return window.bfSchedApi('/api/item', { job: it7.job, item: { id: it7.id, workDays: edW } }); }; var chain = edS !== edS0 ? window.bfSchedApi('/api/move', { job: it7.job, id: it7.id, start: edS, apply: true }).then(function (r) { if (r.error) return r; return fin(); }) : fin(); chain.then(function (r) { if (r.error) { window.__psErr = r.error; cdBusy = 'err'; render(); return; } cdBusy = ''; closeAll(); lastHtml = ''; setTimeout(function () { lastHtml = ''; paint(); }, 700); paint(); }); }
    else if (a === 'ecomp') { if (!ed) return; ed.prog = ed.prog >= 100 ? 0 : 100; render(); }
    else if (a === 'cdate') { cdProp = null; cdBusy = ''; cdDate = mv ? mv.date : ''; var kp = mv; closeAll(); mv = kp; openSheet('cdate'); }
    else if (a === 'cdback') { cdProp = null; cdBusy = ''; render(); }
    else if (a === 'cdrev') { var dv2 = ($('psEs') && $('psEs').value) || ($('psCdDate') && $('psCdDate').value) || cdDate; if (!mv || !/^\d{4}-\d\d-\d\d$/.test(dv2 || '')) return; cdDate = dv2; cdBusy = 'rev'; render(); window.bfSchedApi('/api/move', { job: mv.job, id: mv.id, start: dv2 }).then(function (r) { if (r.error || !r.proposal) { window.__psErr = r.error || 'Could not check that date.'; cdBusy = 'err'; } else { cdProp = r.proposal; cdBusy = ''; } render(); }); }
    else if (a === 'cdapply') { if (!mv || !cdDate) return; cdBusy = 'apply'; render(); var it3 = mv; window.bfSchedApi('/api/move', { job: it3.job, id: it3.id, start: cdDate, apply: true }).then(function (r) { if (r.error) { window.__psErr = r.error; cdBusy = 'err'; cdProp = null; render(); return; } cdBusy = ''; cdProp = null; closeAll(); mv = null; if (view === 'itemd') view = 'sched'; lastHtml = ''; setTimeout(function () { lastHtml = ''; paint(); }, 700); paint(); }); }
    else if (a === 'idone') { if (!mv || !mv.id) { return; } var it4 = mv; closeAll(); window.bfSchedApi('/api/item', { job: it4.job, item: { id: it4.id, progress: 100 } }).then(function () { if (view === 'itemd') view = 'sched'; lastHtml = ''; setTimeout(function () { lastHtml = ''; paint(); }, 700); paint(); }); }
    else if (a === 'newitem') { cdBusy = ''; closeAll(); openSheet('newitem', true); }
    else if (a === 'nisave') { var nt = ($('psNt') && $('psNt').value || '').trim(), ns = $('psNs') && $('psNs').value, nw = parseInt($('psNw') && $('psNw').value, 10) || 1, nj = curJob() === 'all' ? ($('psNj') && $('psNj').value) : curJob(); if (!nt || !/^\d{4}-\d\d-\d\d$/.test(ns || '') || !nj) { window.__psErr = 'Add a title, a start date and pick the job.'; cdBusy = 'err'; render(); return; } cdBusy = 'save'; render(); window.bfSchedApi('/api/item', { job: nj, item: { title: nt, start: ns, workDays: nw } }).then(function (r) { if (r.error) { window.__psErr = r.error; cdBusy = 'err'; render(); return; } cdBusy = ''; closeAll(); lastHtml = ''; setTimeout(function () { lastHtml = ''; paint(); }, 700); paint(); }); }
    else if ((m = a.match(/^mitem:(\d+)$/))) { mv = (window.__psMonthItems || [])[+m[1]]; if (mv) { cdProp = null; cdBusy = ''; cdDate = ''; openSheet('item', true); } }
    else if ((m = a.match(/^item:(\d+)$/))) { mv = (window.__psItems || [])[+m[1]]; if (mv) { cdProp = null; cdBusy = ''; cdDate = ''; openSheet('item', true); } }
    else if (a === 'itemsave') { var it2 = mv, st = $('psIs') && $('psIs').value, wd = $('psIw') && $('psIw').value, pr = $('psIp') && $('psIp').value; closeAll(); if (it2) say('Change ' + it2.title + (it2.jobName ? ' on ' + it2.jobName : '') + ': start ' + st + ', ' + wd + ' work days' + (pr !== '' ? ', progress ' + pr + '%' : '')); }
    else if (a === 'mvpick') { var dv = $('psMvDate') && $('psMvDate').value; if (/^\d{4}-\d\d-\d\d$/.test(dv || '')) act('mvto:' + dv); }
    else if ((m = a.match(/^mvto:(.+)$/))) { var it = mv; closeAll(); if (it) say('Move ' + it.title + ' to ' + m[1] + (it.jobName ? ' on ' + it.jobName : '')); }
    else if ((m = a.match(/^move:(\d+)$/))) { mv = (window.__psItems || [])[+m[1]]; if (mv) openSheet('move'); }
    else if ((m = a.match(/^done:(\d+)$/))) { var it = (window.__psItems || [])[+m[1]]; if (it) { closeAll(); say("Mark " + it.title + " done" + (it.jobName ? " on " + it.jobName : "")); } }
    else if ((m = a.match(/^vis:(.+)$/))) { if (m[1] === 'cli') { shares.cli = !logCli(); shareTouched = true; } else shares[m[1]] = !shares[m[1]]; lastHtml = ''; if ($('psLogText')) logDraft = $('psLogText').value; if ($('psLogTitle')) logTitle = $('psLogTitle').value; paint(); }
    else if ((m = a.match(/^htab:(.+)$/))) { homeTab = m[1]; lastHtml = ''; paint(); }
    else if ((m = a.match(/^mnav:(-?\d)$/))) { var mm = new Date(+mMonth.slice(0, 4), +mMonth.slice(5, 7) - 1 + (+m[1]), 1); mMonth = mm.getFullYear() + '-' + (mm.getMonth() < 9 ? '0' : '') + (mm.getMonth() + 1); mDay = ''; lastHtml = ''; paint(); }
    else if ((m = a.match(/^mday:(.+)$/))) { mDay = m[1]; lastHtml = ''; paint(); }
    else if ((m = a.match(/^gnav:(-?\d+)$/))) { var gd = parse(gStart); gd.setDate(gd.getDate() + (+m[1])); gStart = iso(gd); lastHtml = ''; paint(); }
    else if ((m = a.match(/^smode:(.+)$/))) { sMode = m[1]; if (sMode === 'list') listJump = true; lastHtml = ''; paint(); }
    else if ((m = a.match(/^srange:(.+)$/))) { sRange = m[1]; lastHtml = ''; paint(); }
    else if ((m = a.match(/^view:(.+)$/))) { setView(m[1]); }
    else if ((m = a.match(/^sheet:(.+)$/))) { openSheet(m[1]); }
    else if ((m = a.match(/^say:([\s\S]*)$/))) say(m[1]);
    else if ((m = a.match(/^sayj:([^|]*)\|(.*)$/))) { var pre = m[1], mid = (m[2] || '').trim(), run2 = function () { say((pre + ' ' + mid + ' ' + jobName() + ': ').replace(/\s+/g, ' ')); }; if (curJob() === 'all') { pending = run2; openSheet('job'); } else { closeAll(); run2(); } }
    else if ((m = a.match(/^msg:(\d+)$/))) { var mr = msgRows[+m[1]]; if (mr && window.dashOpenMsg) window.dashOpenMsg(mr.job, mr.key); }
    else if ((m = a.match(/^pg:(.+)$/))) { if (/^f(est|po|bills|bud|inv|pay|bids)$/.test(m[1])) store('bf-lastfin', m[1]); dashTo(m[1]); }
    else if ((m = a.match(/^grp:(.+)$/))) { moreOpen[m[1]] = !moreOpen[m[1]]; render(); }
    else if ((m = a.match(/^job:(.+)$/))) { var run3 = pending; pending = null; pushRecent(m[1]); closeAll(); if (window.dashSetJob) window.dashSetJob(m[1] === 'all' ? '' : m[1]); lastHtml = ''; sync(); setTimeout(function () { lastHtml = ''; sync(); }, 400); if (run3) setTimeout(run3, 200); }
  }
  document.addEventListener('input', function (e) { var t = e.target; if (!t || !ed || sheet !== 'item') return; var id = t.id, m = { psEt: 'title', psEs: 'start', psEw: 'wd', psEe: 'end', psEp: 'prog', psEpr: 'prog', psEc: 'color', psErm: 'rem', psEt1: 't1', psEt2: 't2', psEph: 'phase', psEtg: 'tags' };
    if (id === 'psEh') { ed.hourly = t.checked; render(); return; } if (id === 'psEg') { ed.gantt = t.checked; return; } if (id === 'psEcv') { ed.cv = t.checked; return; } if (id === 'psEnt') { ed[edNote === 'int' ? 'nInt' : 'nSub'] = t.value; return; }
    if (t.dataset && t.dataset.pf != null) { ed.links[+t.dataset.pf].from = t.value; return; } if (t.dataset && t.dataset.pl != null) { ed.links[+t.dataset.pl].lag = parseInt(t.value, 10) || 0; return; }
    if (!m[id]) return; ed[m[id]] = t.value; edMsg = '';
    if (id === 'psEpr' && $('psEp')) $('psEp').value = t.value; if (id === 'psEp' && $('psEpr')) $('psEpr').value = t.value;
    if (id === 'psEe') { if (t.value) { ed.wd = wdBetween(ed.start || mv.date, t.value); if ($('psEw')) $('psEw').value = ed.wd; } return; }
    if ((id === 'psEs' || id === 'psEw') && $('psEe')) $('psEe').value = endOf(ed.start || mv.date, Math.max(1, parseInt(ed.wd, 10) || 1));
  });
  document.addEventListener('change', function (e) { var t = e.target; if (t && ed && sheet === 'item' && t.dataset && t.dataset.pick && t.value) { ed[t.dataset.pick].push(t.value); render(); return; } if (t && ed && sheet === 'item' && (t.id === 'psEc')) render(); if (t && ed && sheet === 'item' && (t.id === 'psEpr' || t.id === 'psEp')) { ed.prog = parseInt(t.value, 10) || 0; render(); } });
  document.addEventListener('input', function (e) { var t = e.target; if (!t || (t.id !== 'psIs' && t.id !== 'psIw')) return; var st = $('psIs').value, n = parseInt($('psIw').value, 10) || 1; if (/^\d{4}-\d\d-\d\d$/.test(st)) $('psIe').textContent = fmt(workday(st, Math.max(0, n - 1)), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }); });
  function onClick(e) {
    var t = e.target; if (!t.closest) return;
    setTimeout(sync, 250);
    var b = t.closest('[data-ps-act]'); if (b && t.closest('#psPage,#psSheet,.bf-modal,.dk-mc')) { e.preventDefault(); e.stopPropagation(); act(b.getAttribute('data-ps-act')); return; }
    if (t.id === 'psSw') { if (t.checked) { sess(KEY, null); store(KEY, '1'); } else sess(KEY, '0'); setTimeout(apply, 50); return; }
    if (t.closest('#psJob')) { e.preventDefault(); openSheet('job'); return; }
    if (t.closest('#psMic')) { e.preventDefault(); act('mic'); return; }
    if (t.closest('#psMenu')) { e.preventDefault(); more = ''; openSheet('more', true); return; }
    b = t.closest('[data-ps]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    var k = b.getAttribute('data-ps');
    if (k === 'close') closeAll();
    else if (k === 'add') { if (view === 'sched' || view === 'itemd') act('newitem'); else openSheet('add'); }   // like BT: on Schedule and Daily Logs the + goes straight to adding one
    else if (k === 'dash') { homeOn = 1; dashTo('summary'); }   /* our own desktop pages, made to fit the phone */
    else if (k === 'sched') { homeOn = 2; setView('sched'); }
    else if (k === 'more') { more = ''; openSheet('more', true); }
    else if (k === 'todo') { homeOn = 3; act('todo'); }
    else if (k === 'ask') { homeOn = 0; act('chat'); }
  }
  function formFlag() {  document.body.classList.toggle('ps-form', !!(view === 'compose' || (sheet && sheet !== 'job' && sheet !== 'add' && sheet !== 'pf') || document.querySelector('.bf-modal, #dash .dk-mc')));   
    /* a form is open: the bell and any other floating header icons step aside so they never sit over a field or its Close (iPhone run 12/19) */
  }
  setInterval(function () { if (on) formFlag(); }, 400);
  function sync() {
    if (!on) return;
    /* the last job is remembered by the app itself (dash code in app.html), same for desktop and phone */
    var n = $('psJobName'); if (n) n.textContent = jobName();
    var all = curJob() === 'all', lb = $('psJobLab'), jb = $('psJob');
    if (lb) lb.textContent = (view === 'sched' || view === 'itemd') ? 'Schedule' : (view === 'logs' || view === 'compose') ? 'Daily Logs' : 'Home'; if (jb) { jb.classList.toggle('all', all); jb.classList.toggle('one', !all); }
    var key = '';
    if (view) key = (view === 'sched' || view === 'itemd') ? 'sched' : 'dash';
    else if (!view) { if ($('todo') && !$('todo').hidden) key = 'todo'; else if ($('chat') && !$('chat').hidden) key = 'ask'; }
    if (!view && !key && $('dash') && !$('dash').hidden && $('dash').offsetParent !== null) key = (window.dashPage && window.dashPage() === 'sched') ? 'sched' : 'dash';
    document.body.classList.toggle('ps-ask', key === 'ask' && !view); document.body.classList.toggle('ps-phone', !!on);
    document.body.classList.toggle('ps-on', on && !(key === 'ask' && !view));   /* the Ask BF page is the plain original page; the phone layout starts when you open Dash */
    var bs = document.querySelectorAll('#psBar [data-ps]'); for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i].getAttribute('data-ps') === key && !sheet);
    var c = $('todoCount'), tn = $('psTodoN'); if (tn && c) { var v = c.hidden ? '' : c.textContent.trim(); tn.hidden = !v; tn.textContent = v; } var dn = $('dkTodoN'); if (dn) { var nn = c && !c.hidden ? c.textContent.trim() : ''; dn.hidden = !nn; var db = dn.querySelector('button'); if (db) db.textContent = nn ? nn + ' open on your To-do list. Open To-do \u2192' : ''; }
    formFlag();
    var ph = $('psPh'); if (ph) { var inner = !view && $('dash') && !$('dash').hidden && $('dash').offsetParent !== null, lab = ''; if (inner) { var pid = window.dashPage && window.dashPage(); ((window.dashNav && window.dashNav()) || []).forEach(function (g) { g.pages.forEach(function (p) { if (p.id === pid) lab = p.label; }); }); } ph.classList.toggle('show', !!(inner && lab && lab !== 'Summary')); var t = $('psPhT'); if (t) t.textContent = lab; }
    paint();
  }
  /* Every desktop table with a header row becomes a stack of cards on the phone: the first cell is the title, each other cell shows its column name,
     empty and "--" cells are dropped, the four most useful values show and the rest sit behind a "More" tap. */
  var cardBusy = false, cardT = 0, cardObs = null;
  function cardify() {
    var root = $('dash'); if (!root || !on || cardBusy) return; cardBusy = true;
    try {
      if (cardObs) cardObs.disconnect();
      var qs2 = root.querySelectorAll('.bf-quick:not([data-psq])');   /* the four big "+ New" buttons on every money page become one "+ New" tap */
      for (var q = 0; q < qs2.length; q++) { qs2[q].setAttribute('data-psq', '1'); var tg = document.createElement('button'); tg.type = 'button'; tg.className = 'ps-qtog'; tg.setAttribute('data-ps-qtog', '1'); tg.textContent = '+ New'; qs2[q].insertBefore(tg, qs2[q].firstChild); }
      var qbp = root.querySelectorAll('details.bf-qbp:not([data-psq])'); for (var qi = 0; qi < qbp.length; qi++) { qbp[qi].setAttribute('data-psq', '1'); qbp[qi].removeAttribute('open'); }   /* QuickBooks panel starts folded on the phone; Show/Hide still works */
      var tbs = root.querySelectorAll('table');
      for (var i = 0; i < tbs.length; i++) {
        var t = tbs[i], ths = t.querySelectorAll(':scope > thead > tr > th'); if (!ths.length || t.classList.contains('bf-click')) continue;   /* direct children only: a table nested in a row (estimate items under a cost code) must not add its headers to the outer table */
        var labs = []; for (var k = 0; k < ths.length; k++) labs.push((ths[k].textContent || '').trim());
        t.classList.add('ps-cards');
        var rows = t.querySelectorAll(':scope > tbody > tr'), estGrp = !t.querySelector('[data-bf-grp]') && t.querySelector(':scope > tbody > tr.grp') && rows.length > 6, gi = -1;
        for (var r = 0; r < rows.length; r++) {
          var tr = rows[r]; if (tr.getAttribute('data-psc') === '1') continue; tr.setAttribute('data-psc', '1');
          if (estGrp) { if (tr.classList.contains('grp') && tr.children.length <= 4 && rows[r + 1] && rows[r + 1].children.length >= 6) { gi++; tr.classList.add('ps-gh'); tr.setAttribute('data-psgh', gi); } else if (gi >= 0 && tr.children.length >= 6) tr.setAttribute('data-psg', gi); else gi = -1; }   /* estimate groups: tap a group to open its lines */
          var tds = tr.children, shown = 0, aligned = tds.length === labs.length, gotTotal = false;
          for (var c = 0; c < tds.length; c++) {
            var td = tds[c], txt = (td.textContent || '').trim(), nil = !txt || /^[-\u2013\u2014]{1,2}$/.test(txt);
            if (c > 0 && !td.hasAttribute('data-l')) { if (aligned && labs[c]) td.setAttribute('data-l', labs[c]); else if (!nil && !gotTotal) { td.setAttribute('data-l', 'Total'); gotTotal = true; } }
            if (c > 0 && nil && !td.querySelector('button,input,select,a')) td.classList.add('ps-nil');
            else if (c > 0) { if (/^(cost code|code)$/i.test(td.getAttribute('data-l') || '') && !td.querySelector('select,input')) { td.classList.add('ps-extra'); continue; }   /* read-only cost code folds behind More; the picker on an editable line (PO, bill, CO) is always shown */ shown++; if (shown > 4) td.classList.add('ps-extra'); }
          }
          if (tr.querySelector('td.ps-extra') && !tr.querySelector('.ps-morebtn')) { var b = document.createElement('button'); b.type = 'button'; b.className = 'ps-morebtn'; b.textContent = 'More'; b.setAttribute('data-ps-more', '1'); tr.appendChild(b); }
        }
      }
    } catch (e) { }
    cardBusy = false;
    if (cardObs && root) cardObs.observe(root, { childList: true, subtree: true });
  }
  function watchCards() {
    var root = $('dash'); if (!root || cardObs) return;
    cardObs = new MutationObserver(function () { clearTimeout(cardT); cardT = setTimeout(cardify, 120); });
    cardObs.observe(root, { childList: true, subtree: true }); cardify();
  }
  document.addEventListener('click', function (e) { var h = e.target && e.target.closest && e.target.closest('tr.ps-gh'); if (!h) return; var n = h.getAttribute('data-psgh'), tb = h.parentNode, open = !h.classList.contains('ps-gopen'); h.classList.toggle('ps-gopen', open); var ls = tb.querySelectorAll('tr[data-psg="' + n + '"]'); for (var i = 0; i < ls.length; i++) ls[i].classList.toggle('ps-gshow', open); }, true);
  document.addEventListener('click', function (e) { var g = e.target && e.target.closest && e.target.closest('[data-ps-qtog]'); if (!g) return; e.preventDefault(); e.stopPropagation(); var q = g.parentElement; q.classList.toggle('ps-open'); g.textContent = q.classList.contains('ps-open') ? 'Close' : '+ New'; }, true);
  document.addEventListener('click', function (e) { var b = e.target && e.target.closest && e.target.closest('[data-ps-more]'); if (!b) return; e.preventDefault(); e.stopPropagation(); var tr = b.closest('tr'); if (tr) { tr.classList.toggle('ps-open'); b.textContent = tr.classList.contains('ps-open') ? 'Less' : 'More'; } }, true);
  function apply() {
    var want = narrow() && wanted();
    if (want && !built) build();
    on = want && built; document.body.classList.toggle('ps-on', on);
    if (!on) { closeAll(); document.body.classList.remove('ps-view'); }
    else { sync(); watchCards(); if (!landed) { landed = true; if (!/[?&](go|todo|bell)=/.test(location.search)) setTimeout(function () { tab('dash'); try { var lo = +localStorage.getItem('bf-logopen') || 0; if (lo && Date.now() - lo < 30 * 60 * 1000 && (logDraft || logTitle || localStorage.getItem('bf-logfiles'))) setTimeout(function () { setView('compose'); }, 300); else localStorage.removeItem('bf-logopen'); } catch (x) { } }, 400); } }
  }
  document.addEventListener('click', function (e) { var b = e.target && e.target.closest && e.target.closest('[data-phoneview]'); if (!b) return; e.preventDefault(); e.stopPropagation(); sess(KEY, null); store(KEY, '1'); apply(); }, true);   /* the old layout's visible way back */
  function start() {
    fetch('phone-shell.json?v=' + Date.now()).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j) cfg = j; }).catch(function () { }).then(function () {
      apply(); var n = 0, t = setInterval(function () { apply(); if (++n > 240) clearInterval(t); }, 500);   // the person's name arrives a moment after load
    });
  }
  /* Every route into Schedule (More, View schedule, deep links) lands on the one phone Schedule, never the old desktop page. */
  document.addEventListener('click', function (e) { if (!on) return; var b = e.target && e.target.closest && e.target.closest('[data-pg="sched"]'); if (!b || b.closest('#psRoot')) return; e.preventDefault(); e.stopPropagation(); setView('sched'); }, true);
  (function wrapGo() { var n = 0, t = setInterval(function () { if (window.dashGoPage && !window.dashGoPage.__ps) { var o = window.dashGoPage; window.dashGoPage = function (pg) { if (on && /^f(est|po|bills|bud|inv|pay|bids)$/.test(pg)) store('bf-lastfin', pg); if (on && pg === 'sched') { setView('sched'); return; } return o.apply(this, arguments); }; window.dashGoPage.__ps = 1; clearInterval(t); } else if (++n > 80) clearInterval(t); }, 250); })();
  document.addEventListener('focusin', function (e) { var el = e.target; if (!on || !el || !/^(INPUT|TEXTAREA)$/.test(el.tagName) || !el.closest('#psSheet,#psPage')) return; [300, 650].forEach(function (ms) { setTimeout(function () { try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (x) { } }, ms); }); });
  window.bfPhoneShell = { apply: apply, enabled: function () { return on; }, see: function (job, page, id) { if (job && window.dashSetJob) window.dashSetJob(job); if (page === 'sched' && id) { setView('sched'); var n = 0, t = setInterval(function () { n++; var d = data(), it = d && (d.sched || []).filter(function (e) { return e.id === id; })[0]; if (it) { clearInterval(t); mv = it; cdProp = null; cdBusy = ''; cdDate = ''; openSheet('item', true); } else if (n > 30) clearInterval(t); }, 200); return; } if (page === 'sched' || page === 'logs') setView(page); else if (page === 'todo') act('todo'); else dashTo(page); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

/* Phone Ask BF screen, pro chat look (Michael 12/19): menu + bell on top, "How can I help?", three quick starts, one rounded box with a + (Camera, Photos, Files) on the left and a small mic that turns into Send once there is something to send. Only restyles and moves the existing controls (#plus, #mic, #send, #plusMenu, #oldchats, #newchat, #ideaBtn); every handler stays the original. Desktop and the other phone screens are untouched. */
(function () {
  var D = document, B = null, built = false, orig = { h1: '', ph: '' };
  function $(i) { return D.getElementById(i); }
  var CSS = '' +
    'body.ps-ask.ps-phone .tools{display:none!important}' +
    'body.ps-ask.ps-phone .app>.top{display:flex!important;align-items:center;gap:4px;padding:2px 0 6px;min-height:48px}' +
    'body.ps-ask.ps-phone .app>.top>*:not(#abfMenuBtn):not(#abfTitle):not(#bellBtn){display:none!important}' +
    '#abfMenuBtn,#abfTitle{display:none}body.ps-ask.ps-phone #abfMenuBtn{display:flex}body.ps-ask.ps-phone #abfTitle{display:block}' +
    '#abfMenuBtn{width:44px;height:44px;color:var(--ink)}#abfMenuBtn svg{width:24px;height:24px}' +
    '#abfTitle{flex:1;text-align:center;font-size:17px;font-weight:600;color:var(--muted)}' +
    'body.ps-ask.ps-phone #bellBtn{min-width:44px;width:44px;padding:0;justify-content:center;border-color:transparent;background:none;color:var(--ink)}body.ps-ask.ps-phone #bellBtn.money{background:none;border-color:transparent;color:var(--ink)}body.ps-ask.ps-phone #bellBtn svg{width:24px;height:24px}body.ps-ask.ps-phone #bellBtn .bd{top:2px;right:0}' +
    'body.ps-ask.ps-phone #wnBtn{display:none!important}' +
    'body.ps-ask.ps-phone .hello h1{font-size:26px;text-align:center}body.ps-ask.ps-phone .hello img{width:min(200px,54vw);margin-bottom:16px}' +
    '.abf-chips{display:none;flex-direction:column;gap:8px;margin:22px 0 0}body.ps-ask.ps-phone .abf-chips{display:flex}' +
    '.abf-chip{text-align:left;font:inherit;font-size:16px;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:16px;padding:12px 14px;min-height:48px;cursor:pointer}.abf-chip small{display:block;font-size:13px;color:var(--muted)}' +
    'body.ps-ask.ps-phone .composer{border-radius:26px;padding:5px}body.ps-ask.ps-phone .composer .row{align-items:center;gap:2px}' +
    'body.ps-ask.ps-phone .chat:not(.talking) .composer textarea{min-height:46px}body.ps-ask.ps-phone .composer textarea{padding:11px 4px}' +
    'body.ps-ask.ps-phone .composer #plus,body.ps-ask.ps-phone .composer #mic{flex:none;width:42px;height:42px;background:transparent;color:var(--muted);box-shadow:none}body.ps-ask.ps-phone .composer #mic svg{width:22px;height:22px}body.ps-ask.ps-phone .composer #plus svg{width:24px;height:24px}' +
    'body.ps-ask.ps-phone .composer #mic.on{background:var(--accent);color:var(--bg)}' +
    'body.ps-ask.ps-phone .composer.abf-t:not(.abf-rec) #mic{display:none}body.ps-ask.ps-phone .composer:not(.abf-t) #send{display:none}' +
    'body.ps-ask.ps-phone #oldchats,body.ps-ask.ps-phone #camBtn,body.ps-ask.ps-phone #addBtn{display:none}body.ps-ask.ps-phone #camBtn{display:flex}' +
    'body.ps-ask.ps-phone .abf-ph{display:flex}' +
    'body.ps-ask.ps-phone .flist{display:flex;flex-wrap:wrap;gap:8px;margin:2px 0 6px 4px}body.ps-ask.ps-phone .flist li{position:relative;display:flex;align-items:center;gap:6px;padding:0;border:0;max-width:100%}' +
    'body.ps-ask.ps-phone .flist li.hasimg span{display:none}body.ps-ask.ps-phone .flist .fthumb{display:block;width:64px;height:64px;object-fit:cover;border-radius:14px;border:1px solid var(--line);background:var(--card2)}' +
    'body.ps-ask.ps-phone .flist li:not(.hasimg){background:var(--card2);border:1px solid var(--line);border-radius:14px;padding:0 34px 0 12px;min-height:44px}body.ps-ask.ps-phone .flist li:not(.hasimg) span{max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:15px}' +
    'body.ps-ask.ps-phone .flist button{position:absolute;top:-6px;right:-6px;width:24px;height:24px;min-height:0;padding:0;border-radius:50%;background:var(--ink);color:var(--bg);font-size:0;text-decoration:none;display:flex;align-items:center;justify-content:center}body.ps-ask.ps-phone .flist button:after{content:"\\00d7";font-size:18px;line-height:1}body.ps-ask.ps-phone .flist li:not(.hasimg) button{top:50%;right:6px;transform:translateY(-50%);background:var(--line);color:var(--ink)}' +
    'body.ps-phone #a2hs{display:flex;flex-direction:row;align-items:center;gap:8px;flex-wrap:wrap;padding:6px 8px 6px 12px;margin:0 0 6px;border-radius:14px}body.ps-phone #a2hs[hidden]{display:none}body.ps-phone #a2hs b{flex:1;font-size:14px;font-weight:600}body.ps-phone #a2hs>span{display:none;flex-basis:100%;font-size:14px}body.ps-phone #a2hs.open>span{display:block}body.ps-phone #a2hs .acts{margin:0}body.ps-phone #a2hs .acts button{min-height:36px;padding:0 12px;font-size:14px}' +
    'body.ps-ask.ps-phone .newchat{display:none!important}' +
    'body.ps-ask.ps-phone #plusMenu{position:fixed;z-index:80;flex-direction:column;flex-wrap:nowrap;gap:0;width:230px;padding:6px;background:var(--card2);border:1px solid var(--line);border-radius:20px;box-shadow:0 12px 34px rgba(0,0,0,.55)}' +
    'body.ps-ask.ps-phone #plusMenu[hidden]{display:none}' +
    'body.ps-ask.ps-phone #plusMenu button{flex:none;justify-content:flex-start;gap:12px;min-height:52px;padding:0 12px;border:0;background:none;border-radius:12px;font-size:17px;color:var(--ink)}' +
    '#abfMenu{position:fixed;z-index:80;left:12px;width:240px;padding:6px;background:var(--card2);border:1px solid var(--line);border-radius:20px;box-shadow:0 12px 34px rgba(0,0,0,.55)}#abfMenu[hidden]{display:none}' +
    '#abfMenu button{display:flex;align-items:center;gap:12px;width:100%;min-height:52px;padding:0 12px;border:0;background:none;border-radius:12px;font:inherit;font-size:17px;color:var(--ink);cursor:pointer;text-align:left}';
  function phone() { return B.classList.contains('ps-ask') && B.classList.contains('ps-phone'); }
  function svgOf(id) { var e = $(id), s = e && e.querySelector('svg'); return s ? s.outerHTML : ''; }
  function chat() { var c = $('chat'); return c && !c.hidden; }
  function build() {
    if (built) return true;
    var top = D.querySelector('.app>.top'), hello = D.querySelector('#chat .hello'), pm = $('plusMenu');
    if (!top || !hello || !pm || !$('plus') || !$('mic') || !$('send')) return false;
    built = true;
    var st = D.createElement('style'); st.id = 'abf-pro-css'; st.textContent = CSS; D.head.appendChild(st);
    var mb = D.createElement('button'); mb.type = 'button'; mb.id = 'abfMenuBtn'; mb.className = 'tool'; mb.setAttribute('aria-label', 'Menu');
    mb.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 8h16M4 16h10"/></svg>';
    var tt = D.createElement('span'); tt.id = 'abfTitle'; tt.textContent = 'BuildFlowAI';
    top.insertBefore(tt, top.firstChild); top.insertBefore(mb, top.firstChild);
    var menu = D.createElement('div'); menu.id = 'abfMenu'; menu.hidden = true; D.body.appendChild(menu);
    mb.addEventListener('click', function (e) {
      e.stopPropagation(); if (!menu.hidden) { menu.hidden = true; return; }
      var rows = [['oldchats', 'Earlier chats', svgOf('oldchats')]];
      if (D.getElementById('chat').classList.contains('talking')) rows.push(['newchat', 'Clear chat', '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>']);
      if ($('ideaBtn') && !$('ideaBtn').hidden) rows.push(['ideaBtn', 'Suggest an idea', svgOf('ideaBtn')]);
      menu.innerHTML = rows.map(function (r) { return '<button type="button" data-t="' + r[0] + '">' + r[2] + r[1] + '</button>'; }).join('');
      menu.style.top = (mb.getBoundingClientRect().bottom + 6) + 'px'; menu.hidden = false;
    });
    menu.addEventListener('click', function (e) { var b = e.target.closest('[data-t]'); if (!b) return; menu.hidden = true; var t = $(b.getAttribute('data-t')); if (t) t.click(); });
    var a2 = $('a2hs'); if (a2) { var ab = a2.querySelector('b'); if (ab) { ab.style.cursor = 'pointer'; ab.addEventListener('click', function () { if (B.classList.contains('ps-phone')) a2.classList.toggle('open'); }); } }   // phone: the home-screen nudge is a slim bar; tap its title for the steps
    // quick starts (inside .hello, so they vanish once a chat has started)
    var ch = D.createElement('div'); ch.className = 'abf-chips';
    ch.innerHTML = '<button type="button" class="abf-chip" data-q="log">Add today\u2019s daily log<small>Say it or type it</small></button><button type="button" class="abf-chip" data-q="due">What\u2019s due this week?</button><button type="button" class="abf-chip" data-q="rcpt">Snap a bill or receipt<small>Take a photo or pick one</small></button>';
    hello.appendChild(ch);
    ch.addEventListener('click', function (e) {
      var b = e.target.closest('[data-q]'); if (!b) return; var q = b.getAttribute('data-q');
      if (q === 'log' && window.chatDraft) window.chatDraft('Add today\u2019s daily log: ');
      else if (q === 'due' && window.chatDraft) { window.chatDraft('What\u2019s due this week?'); setTimeout(function () { $('send').click(); }, 80); }
      else if (q === 'rcpt') { var p = $('plus'); if (p) p.click(); }
    });
    // sheet position + outside tap
    function placeSheet() { if (pm.hidden || !phone()) return; var r = $('composer').getBoundingClientRect(); pm.style.left = r.left + 'px'; pm.style.bottom = (innerHeight - r.top + 8) + 'px'; pm.style.top = 'auto'; }
    new MutationObserver(placeSheet).observe(pm, { attributes: true, attributeFilter: ['hidden'] });
    D.addEventListener('click', function (e) {
      if (!menu.hidden && !e.target.closest('#abfMenu')) menu.hidden = true;
      if (phone() && !pm.hidden && !e.target.closest('#plusMenu,#plus')) pm.hidden = true;
    });
    // send shows once there is text or a picked file; the mic stays while it is listening
    var box = $('what'), cmp = $('composer');
    function t() { var has = !!(box.value && box.value.trim()) || ($('flist') && $('flist').children.length > 0); cmp.classList.toggle('abf-t', has); cmp.classList.toggle('abf-rec', $('mic').classList.contains('on')); }
    ['input', 'change', 'focus'].forEach(function (ev) { box.addEventListener(ev, t); });
    try { new MutationObserver(t).observe($('flist'), { childList: true }); new MutationObserver(t).observe($('mic'), { attributes: true, attributeFilter: ['class'] }); } catch (e) { }
    setInterval(t, 400); t();
    orig.h1 = (hello.querySelector('h1') || {}).textContent || ''; orig.ph = box.getAttribute('placeholder') || '';
    return true;
  }
  function sync() {
    if (!B) return; if (!build()) return;
    var on = phone(), row = D.querySelector('#composer .row'), tools = D.querySelector('.tools'), plus = $('plus'), mic = $('mic'), send = $('send');
    var inRow = plus.parentNode === row;
    if (on && !inRow) { row.insertBefore(plus, row.firstChild); row.insertBefore(mic, send); }
    else if (!on && inRow && tools) { tools.insertBefore(plus, tools.firstChild); tools.insertBefore(mic, tools.children[2] || null); }
    var h1 = D.querySelector('#chat .hello h1'); if (h1) h1.textContent = on ? 'How can I help?' : orig.h1;
    $('what').setAttribute('placeholder', on ? 'Ask BuildFlowAI\u2026' : orig.ph);
    var cb = $('camBtn'); if (cb && cb.lastChild && cb.lastChild.nodeType === 3) { if (!orig.cam) orig.cam = cb.lastChild.textContent; cb.lastChild.textContent = on ? 'Camera' : orig.cam; }
    var m = $('abfMenu'); if (m && !on) m.hidden = true;
  }
  function start() { B = D.body; new MutationObserver(sync).observe(B, { attributes: true, attributeFilter: ['class'] }); sync(); var n = 0, t = setInterval(function () { if (built || ++n > 40) clearInterval(t); sync(); }, 250); }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', start); else start();
})();
