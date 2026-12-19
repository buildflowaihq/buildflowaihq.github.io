/* Owner-only "Bugs" and "All Ask BF questions" screens: the daily bug list (what staff asked Ask BF that went wrong, app errors, automation failures, bug ideas), open first, then fixed with proof.
   Shown only to the platform admin/operator role; the server refuses everyone else, so staff and company owners never see it. Reads kdb-notify /api/notify/ops/bugs with the normal sign-in token. */
(function () {
  var NOTIFY = 'https://kdb-notify.mekovacs22.workers.dev', q = new URLSearchParams(location.search);
  function plainDay(v) { var m = String(v || '').match(/^(\d{4})-(\d\d)-(\d\d)$/); return m ? new Date(+m[1], m[2] - 1, +m[3]).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : String(v || ''); }
  function st(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function tok() { return q.get('k') || st('abf_k') || ''; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function isOwnerRole() { return /^(admin|operator)$/.test(String(window.__bfRole || '').toLowerCase()); }
  function css() {
    if (document.getElementById('bugs-css')) return; var s = document.createElement('style'); s.id = 'bugs-css';
    s.textContent = '#bugsBtn{flex:none;font:inherit;font-size:14.5px;min-height:44px;min-width:44px;border-radius:999px;border:1px solid var(--accent,#c9a96b);background:none;color:inherit;padding:0 14px;cursor:pointer}' +
      '#bugsPanel{position:fixed;inset:0;z-index:99997;background:rgba(0,0,0,.55);display:flex;justify-content:center;align-items:flex-start;padding:calc(56px + env(safe-area-inset-top,0px)) 12px 12px;overflow:auto}' +
      '#bugsPanel .bc{width:100%;max-width:640px;background:var(--bg,#0e1511);color:var(--ink,#f2ebdd);border:1px solid var(--line,rgba(255,255,255,.2));border-radius:14px;padding:14px;font:15px/1.4 system-ui,-apple-system,sans-serif}' +
      '#bugsPanel h2{font-size:17px;margin:0 0 6px}#bugsPanel h3{font-size:15px;margin:14px 0 4px}#bugsPanel .r{border-top:1px solid var(--line,rgba(255,255,255,.15));padding:8px 0}#bugsPanel small{opacity:.7;display:block}' +
      '#bugsPanel .op{border-left:3px solid #d04a3a;padding-left:8px}#bugsPanel .fx{border-left:3px solid #6fbf7a;padding-left:8px}#bugsPanel button{font:inherit;min-height:40px;border-radius:10px;border:1px solid var(--line2,rgba(255,255,255,.3));background:none;color:inherit;padding:6px 12px;cursor:pointer}';
    document.head.appendChild(s);
  }
  function row(r, cls) { return '<div class="r ' + cls + '"><b>' + esc(r.title) + '</b><small>' + esc(r.id) + ' · ' + esc(r.source) + (cls === 'op' ? ' · owner: ' + esc(r.owner) + ' · first seen ' + esc(r.first_seen) : ' · fixed ' + esc(r.fixed_on || '')) + '</small>' + (r.proof ? '<small>Proof: ' + esc(r.proof) + '</small>' : '') + '</div>'; }
  function fmtTime(iso) { try { return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } }
  function dayVal(d) { var m = d.getMonth() + 1, dd = d.getDate(); return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (dd < 10 ? '0' : '') + dd; }
  function tabs(view) { return '<p><button type="button" data-v="bugs"' + (view === 'bugs' ? ' style="font-weight:700;border-color:var(--accent,#c9a96b)"' : '') + '>Bugs</button> <button type="button" data-v="asks"' + (view === 'asks' ? ' style="font-weight:700;border-color:var(--accent,#c9a96b)"' : '') + '>All Ask BF questions</button></p>'; }
  function loadBugs() {
    fetch(NOTIFY + '/api/notify/ops/bugs', { headers: { authorization: 'Bearer ' + tok() } }).then(function (r) { return r.json(); }).then(function (d) {
      var b = document.getElementById('bugsBody'); if (!b) return;
      if (!d || !d.ok) { b.textContent = 'Could not load the bug list.'; return; }
      var r = d.report; if (!r) { b.textContent = 'No bug list built yet.'; return; }
      b.innerHTML = '<small>List for ' + esc(plainDay(r.date)) + '. Staff asked Ask BF ' + esc(r.asked_n) + ' things; ' + esc(r.asked_flagged) + ' had a problem. ' + esc(r.automation_line) + '.</small>' +
        '<h3>Open (' + r.open.length + ')</h3>' + (r.open.map(function (x) { return row(x, 'op'); }).join('') || '<small>None.</small>') +
        '<h3>Fixed, with proof (' + r.fixed.length + ')</h3>' + (r.fixed.map(function (x) { return row(x, 'fx'); }).join('') || '<small>None.</small>');
    }).catch(function () { var b = document.getElementById('bugsBody'); if (b) b.textContent = 'Could not reach the server.'; });
  }
  function loadAsks(day) {
    var b = document.getElementById('bugsBody'); if (!b) return;
    var p = day.split('-'), from = new Date(+p[0], +p[1] - 1, +p[2]), to = new Date(+p[0], +p[1] - 1, +p[2] + 1);   // the person's own local day
    b.innerHTML = '<p><input type="date" id="asksDay" value="' + esc(day) + '" style="font:inherit;min-height:40px;border-radius:10px;border:1px solid var(--line2,rgba(255,255,255,.3));background:none;color:inherit;padding:4px 8px"></p><div id="asksList">Loading…</div>';
    document.getElementById('asksDay').onchange = function () { if (this.value) loadAsks(this.value); };
    fetch(NOTIFY + '/api/notify/ops/asks?from=' + encodeURIComponent(from.toISOString()) + '&to=' + encodeURIComponent(to.toISOString()), { headers: { authorization: 'Bearer ' + tok() } }).then(function (r) { return r.json(); }).then(function (d) {
      var l = document.getElementById('asksList'); if (!l) return;
      if (!d || !d.ok) { l.textContent = (d && d.error) || 'Could not load the questions.'; return; }
      var bad = d.items.filter(function (x) { return x.flags && x.flags.length; }).length;
      l.innerHTML = '<small>' + d.count + ' questions from staff' + (bad ? '; ' + bad + ' had a problem (marked red)' : '') + '. Newest first.</small>' + (d.items.map(function (x) {
        return '<div class="r ' + (x.flags && x.flags.length ? 'op' : '') + '"><b>' + esc(fmtTime(x.at)) + ' · ' + esc(x.user) + '</b>' + (x.flags && x.flags.length ? ' <small style="display:inline">(' + esc(x.flags.join(', ')) + ')</small>' : '') + '<div>' + esc(x.q) + '</div><small>' + esc(x.a) + '</small></div>';
      }).join('') || '<small>No questions that day.</small>');
    }).catch(function () { var l = document.getElementById('asksList'); if (l) l.textContent = 'Could not reach the server.'; });
  }
  function open(view) {
    css(); view = view === 'asks' ? 'asks' : 'bugs'; var p = document.getElementById('bugsPanel'); if (p) p.remove();
    p = document.createElement('div'); p.id = 'bugsPanel'; p.innerHTML = '<div class="bc"><h2>' + (view === 'asks' ? 'All Ask BF questions' : 'Bugs') + '</h2>' + tabs(view) + '<div id="bugsBody">Loading…</div><p><button type="button" id="bugsClose">Close</button></p></div>'; document.body.appendChild(p);
    p.onclick = function (e) { var v = e.target.getAttribute && e.target.getAttribute('data-v'); if (v) { open(v); return; } if (e.target === p || e.target.id === 'bugsClose') p.remove(); };
    if (view === 'asks') loadAsks(dayVal(new Date())); else loadBugs();
  }
  window.bfBugs = { open: open };
  function mount(n) {
    if (document.getElementById('bugsBtn')) return;
    if (!isOwnerRole()) { if (n < 30) setTimeout(function () { mount(n + 1); }, 700); return; }
    if (window.innerWidth < 720) return;   /* phone: the buttons live in More */
    var top = document.querySelector('.top'); if (!top) return; css();
    var b = document.createElement('button'); b.id = 'bugsBtn'; b.type = 'button'; b.textContent = 'Bugs'; b.onclick = function () { open('bugs'); };
    var anchor = document.getElementById('call') || null; top.insertBefore(b, anchor);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { mount(0); }); else mount(0);
})();
