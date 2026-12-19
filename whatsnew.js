/* "What's new" panel for the team app: a megaphone next to the bell with a dot while there is something unread.
   Reads whatsnew.kdb.json (per-client list, major features only), filters by login role, remembers what this device has seen. Staff only; clients never load this file. */
(function () {
  var CHAT = 'https://buildflowai-chat.mekovacs22.workers.dev', S = { items: [], open: false, ids: null, ready: false }, KEY = 'bf_wn_seen';   // seen list: per person on the server (follows them to every device); this device's copy is the fallback
  function tok() { var k = new URLSearchParams(location.search).get('k'); try { return k || localStorage.getItem('abf_k') || ''; } catch (e) { return k || ''; } }
  function seenCall(method, body) { return fetch(CHAT + '/api/auth/whatsnew-seen', { method: method, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: body ? JSON.stringify(body) : undefined }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // Phone flow: open the form where the phone shell opens it for the + sheet: the job's own page, then that page's New button (in place, never on the Ask tab).
  function phoneForm(k) {
    if (!document.body.classList.contains('ps-on') || !(window.bfPhoneShell && window.bfPhoneShell.enabled && window.bfPhoneShell.enabled()) || !window.dashGoPage) return false;
    var m = { po: ['fpo', 'po'], changeorder: ['co', 'co'], invoice: ['finv', 'inv'] }[k]; if (!m) return false;
    window.dashGoPage(m[0]);
    var n = 0, asked = false, t = setInterval(function () {
      n++; var b = document.querySelector('#dash [data-bf-new="' + m[1] + '"]');
      if (b) { clearInterval(t); b.click(); return; }
      if (n === 6 && !asked) { asked = true; var pill = document.querySelector('#psTop .ps-job'); if (pill) pill.click(); }   // all jobs: ask which job first, like the + sheet does; the form opens once one is picked
      if (n > 300 || (window.dashPage && window.dashPage() !== m[0])) clearInterval(t);
    }, 300);
    return true;
  }
  function role() { return String(window.__bfRole || '').toLowerCase(); }
  function local() { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } }
  function seen() { return S.ids || local(); }   // the person's server list once it answered; this device's copy only until then
  function mark() { var ids = S.items.map(function (i) { return i.id; }); S.ids = ids.slice(); try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch (e) {} seenCall('POST', { ids: ids }); }
  function unread() { var s = seen(); return S.items.filter(function (i) { return s.indexOf(i.id) < 0; }); }
  function when(d) { try { var t = new Date(d + 'T12:00:00'), n = new Date(); if (t.toDateString() === n.toDateString()) return 'Today'; return t.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }); } catch (e) { return d || ''; } }
  function css() {
    if (document.getElementById('wn-css')) return;
    var s = document.createElement('style'); s.id = 'wn-css';
    s.textContent = '#wnBtn{position:relative;flex:none;display:inline-flex;align-items:center;font:inherit;min-height:44px;min-width:44px;justify-content:center;border-radius:999px;border:1px solid var(--line2,rgba(255,255,255,.3));background:none;color:inherit;cursor:pointer}' +
      '#wnBtn .bd{position:absolute;top:6px;right:6px;width:10px;height:10px;border-radius:50%;background:#d04a3a}' +
      '#wnPanel{position:fixed;inset:0;z-index:99997;background:rgba(0,0,0,.55);display:flex;justify-content:center;align-items:flex-start;padding:calc(56px + env(safe-area-inset-top,0px)) max(12px,env(safe-area-inset-right,0px)) 12px max(12px,env(safe-area-inset-left,0px))}' +
      '#wnPanel .bc{width:100%;max-width:420px;max-height:100%;overflow:auto;background:var(--bg,#0e1511);color:var(--ink,#f2ebdd);border:1px solid var(--line,rgba(255,255,255,.2));border-radius:14px;padding:14px;font:15px/1.4 system-ui,sans-serif}' +
      '#wnPanel .bh{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px}#wnPanel h2{font-size:17px;margin:0}#wnPanel .bh small{opacity:.7;margin-left:6px}' +
      '#wnPanel .wi{border-top:1px solid var(--line,rgba(255,255,255,.15));padding:10px 0}#wnPanel .wi.un{border-left:3px solid var(--accent,#c9a96b);padding-left:8px}' +
      '#wnPanel .wm{display:flex;justify-content:space-between;gap:8px;font-size:12.5px;opacity:.75}#wnPanel .tg{display:inline-block;border:1px solid var(--line2,rgba(255,255,255,.3));border-radius:999px;padding:0 8px;margin-right:4px}' +
      '#wnPanel .wt{font-weight:600;margin:4px 0 2px}#wnPanel p{margin:0 0 6px}' +
      '#wnPanel button{font:inherit;font-size:14px;min-height:40px;border-radius:10px;border:1px solid var(--line2,rgba(255,255,255,.3));background:none;color:inherit;padding:6px 12px;cursor:pointer}' +
      '@media (max-width:420px){.top{gap:5px!important}.top .tabs button{padding:8px 8px!important}.top .call{padding-left:8px!important;padding-right:8px!important}#bellBtn,#wnBtn{min-width:42px!important;width:42px;padding-left:0!important;padding-right:0!important;justify-content:center}}' +
      'body.ps-on .app>.top>#wnBtn{display:inline-flex!important}body.ps-on .app>.top #wnBtn{pointer-events:auto;width:40px;min-width:40px!important;min-height:40px}body.ps-on:not(.ps-ask) #psTop{padding-left:100px!important}' +
      'body.ps-on.ps-form .app>.top>#wnBtn,body.ps-form #bellBtn,body.ps-form #wnBtn,html.bf-lock body.ps-on #bellBtn,html.bf-lock body.ps-on #wnBtn,body.ps-on:has(#dash .dk-mc) #bellBtn,body.ps-on:has(#dash .dk-mc) #wnBtn,body.ps-on:has(#psSheet.open) #bellBtn,body.ps-on:has(#psSheet.open) #wnBtn{visibility:hidden!important;pointer-events:none!important}' +   // phone: while a form or sheet is open the bell and megaphone step away, so they never sit over a field or a Close button when the page scrolls   // phone home layout: the job header keeps only the bell in the top row; the megaphone sits next to it and the job pill steps right
      '#wnPanel .wg{white-space:nowrap;width:auto;height:auto;flex:none;background:var(--accent,#c9a96b);color:var(--bg,#0e1511);border-color:transparent;font-weight:600}';
    document.head.appendChild(s);
  }
  function badge() { var b = document.getElementById('wnBtn'); if (!b) return; var d = b.querySelector('.bd'), n = S.ready ? unread().length : 0; if (n && !d) { d = document.createElement('span'); d.className = 'bd'; b.appendChild(d); } if (!n && d) d.remove(); b.setAttribute('aria-label', "What's new" + (n ? ' (' + n + ' new)' : '')); }
  function draw() {
    var el = document.getElementById('wnPanel');
    if (!S.open) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'wnPanel'; document.body.appendChild(el); el.addEventListener('click', onClick); }
    var s = seen(), n = unread().length;
    var h = '<div class="bc" role="dialog" aria-label="What\'s new"><div class="bh"><h2>What\'s new' + (n ? '<small>' + n + ' new</small>' : '') + '</h2><button type="button" data-x="close">Close</button></div>';
    if (!S.items.length) h += '<p style="opacity:.7">Nothing new yet. Big new features show up here.</p>';
    S.items.forEach(function (i, ix) {
      h += '<div class="wi' + (s.indexOf(i.id) < 0 ? ' un' : '') + '"><div class="wm"><span>' + (i.tags || []).map(function (t) { return '<span class="tg">' + esc(t) + '</span>'; }).join('') + '</span><span>' + esc(when(i.date)) + '</span></div><div class="wt">' + esc(i.title) + '</div><p>' + esc(i.text) + '</p>' +
        (i.go && i.go.label ? '<button type="button" class="wg" data-x="go" data-i="' + ix + '">' + esc(i.go.label) + '</button>' : '') + '</div>';
    });
    el.innerHTML = h + '</div>';
  }
  function close() { mark(); S.open = false; draw(); badge(); }
  function onClick(e) {
    var b = e.target.closest && e.target.closest('[data-x]'), x = b && b.getAttribute('data-x');
    if (!x) { if (e.target.id === 'wnPanel') close(); return; }
    if (x === 'close') return close();
    if (x === 'go') {
      var g = (S.items[+b.getAttribute('data-i')] || {}).go || {}; close();
      try { if (g.form && phoneForm(g.form)) { /* phone flow: opened in place through the + sheet */ } else if (g.form && window.bfOpenForm) { var ji = window.bfJobInfo && window.bfJobInfo(); window.bfOpenForm(g.form, ji ? ji.id : '', ji ? ji.name : ''); } else if (g.tab && document.getElementById(g.tab)) document.getElementById(g.tab).click(); } catch (_) {}   // opens the blank form in place, the same as the + menu; Ask BF only opens from its own tab
    }
  }
  function open() { S.open = true; draw(); }
  function mount() {
    if (document.getElementById('wnBtn')) return true;
    var top = document.querySelector('.top'); if (!top) return false;
    css();
    var b = document.createElement('button'); b.type = 'button'; b.id = 'wnBtn'; b.setAttribute('aria-label', "What's new");
    b.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>';
    var bell = document.getElementById('bellBtn'), call = document.getElementById('call');
    top.insertBefore(b, bell ? bell.nextSibling : (call || null));
    b.addEventListener('click', open);
    return true;
  }
  function load() {
    fetch('whatsnew.kdb.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
      var r = role();
      S.items = ((j && j.entries) || []).filter(function (i) { return !i.roles || (r && i.roles.indexOf(r) >= 0); });   // role unknown = hide role-limited entries (never show money items by mistake)
      badge(); if (S.open) draw();
    }).catch(function () {}).then(function () { return seenCall('GET'); }).then(function (d) { if (d && d.ids) S.ids = d.ids; S.ready = true; badge(); if (S.open) draw(); });   // no dot until the person's own list has answered, so it never flashes on a second device
  }
  window.__bfWhatsNew = { open: open };
  var tries = 0, iv = setInterval(function () { if (mount() || ++tries > 40) { clearInterval(iv); var w = 0, rv = setInterval(function () { if (role() || ++w > 30) { clearInterval(rv); load(); } }, 400); badge(); } }, 500);   // wait for the sign-in check to say which role this is
})();
