/* Owner-only "Bugs" screen: the daily bug list (what staff asked Ask BF that went wrong, app errors, automation failures, bug ideas), open first, then fixed with proof.
   Shown only to the platform admin/operator role; the server refuses everyone else, so staff and company owners never see it. Reads kdb-notify /api/notify/ops/bugs with the normal sign-in token. */
(function () {
  var NOTIFY = 'https://kdb-notify.mekovacs22.workers.dev', q = new URLSearchParams(location.search);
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
  function open() {
    css(); var p = document.getElementById('bugsPanel'); if (p) p.remove();
    p = document.createElement('div'); p.id = 'bugsPanel'; p.innerHTML = '<div class="bc"><h2>Bugs</h2><div id="bugsBody">Loading…</div><p><button type="button" id="bugsClose">Close</button></p></div>'; document.body.appendChild(p);
    p.onclick = function (e) { if (e.target === p || e.target.id === 'bugsClose') p.remove(); };
    fetch(NOTIFY + '/api/notify/ops/bugs', { headers: { authorization: 'Bearer ' + tok() } }).then(function (r) { return r.json(); }).then(function (d) {
      var b = document.getElementById('bugsBody'); if (!b) return;
      if (!d || !d.ok) { b.textContent = 'Could not load the bug list.'; return; }
      var r = d.report; if (!r) { b.textContent = 'No bug list built yet.'; return; }
      b.innerHTML = '<small>List for ' + esc(r.date) + '. Staff asked Ask BF ' + esc(r.asked_n) + ' things; ' + esc(r.asked_flagged) + ' had a problem. ' + esc(r.automation_line) + '.</small>' +
        '<h3>Open (' + r.open.length + ')</h3>' + (r.open.map(function (x) { return row(x, 'op'); }).join('') || '<small>None.</small>') +
        '<h3>Fixed, with proof (' + r.fixed.length + ')</h3>' + (r.fixed.map(function (x) { return row(x, 'fx'); }).join('') || '<small>None.</small>');
    }).catch(function () { var b = document.getElementById('bugsBody'); if (b) b.textContent = 'Could not reach the server.'; });
  }
  function mount(n) {
    if (document.getElementById('bugsBtn')) return;
    if (!isOwnerRole()) { if (n < 30) setTimeout(function () { mount(n + 1); }, 700); return; }
    var top = document.querySelector('.top'); if (!top) return; css();
    var b = document.createElement('button'); b.id = 'bugsBtn'; b.type = 'button'; b.textContent = 'Bugs'; b.onclick = open;
    var anchor = document.getElementById('call') || null; top.insertBefore(b, anchor);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { mount(0); }); else mount(0);
})();
