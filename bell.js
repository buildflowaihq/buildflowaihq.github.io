/* Notification bell for the team app: shows what the notifications worker holds for the signed-in person (client messages, comments, photos, documents, change order decisions, plus the finance and schedule alerts).
   Client messages and comments can be answered right here. Talks to kdb-notify (/api/notify/inbox, /read) and the client portal (/api/app/reply, /api/app/comment) with the same sign-in token as the rest of the app. */
(function () {
  var NOTIFY = 'https://kdb-notify.mekovacs22.workers.dev', PORTAL = 'https://kdb-portal.mekovacs22.workers.dev';
  var q = new URLSearchParams(location.search), S = { items: [], unread: 0, open: false, msg: {} };
  function st(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function tok() { return q.get('k') || st('abf_k') || ''; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function call(base, path, method, body) {
    return fetch(base + path, { method: method || 'GET', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { d._status = r.status; return d; }); }).catch(function () { return { _status: 0, error: 'Could not reach the server.' }; });
  }
  function when(ts) { try { return new Date(ts).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } }
  function ago(it) { var t = it.ts || it.at; return t ? when(t) : ''; }
  function css() {
    if (document.getElementById('bell-css')) return;
    var s = document.createElement('style'); s.id = 'bell-css';
    s.textContent = '#bellBtn{position:relative;flex:none;display:inline-flex;align-items:center;gap:6px;font:inherit;font-size:14.5px;min-height:40px;min-width:40px;border-radius:999px;border:1px solid var(--accent,#c9a96b);background:rgba(201,169,107,.12);color:var(--accent,#c9a96b);cursor:pointer;padding:6px 12px;font-weight:600}@media (max-width:520px){#bellBtn .lb{display:none}#bellBtn{padding:6px 9px}}' +
      '#bellBtn .bd{position:absolute;top:-5px;right:-5px;background:#d04a3a;color:#fff;border-radius:10px;font-size:11px;min-width:18px;height:18px;line-height:18px;text-align:center;padding:0 4px}' +
      '#bellPanel{position:fixed;inset:0;z-index:99998;background:rgba(0,0,0,.55);display:flex;justify-content:center;align-items:flex-start;padding:56px 12px 12px;overflow:auto}' +
      '#bellPanel .bc{width:100%;max-width:520px;background:var(--bg,#0e1511);color:var(--ink,#f2ebdd);border:1px solid var(--line,rgba(255,255,255,.2));border-radius:14px;padding:14px;font:15px/1.4 system-ui,-apple-system,sans-serif}' +
      '#bellPanel .bh{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px}#bellPanel h2{font-size:17px;margin:0}' +
      '#bellPanel .bi{border-top:1px solid var(--line,rgba(255,255,255,.15));padding:10px 0}#bellPanel .bi.un{border-left:3px solid var(--accent,#c9a96b);padding-left:8px}' +
      '#bellPanel small{opacity:.7}#bellPanel .tx{white-space:pre-wrap;margin:4px 0}' +
      '#bellPanel textarea{width:100%;box-sizing:border-box;background:transparent;border:1px solid var(--line2,rgba(255,255,255,.3));border-radius:10px;color:inherit;padding:8px;font:inherit;margin-top:6px}' +
      '#bellPanel button{font:inherit;font-size:14px;min-height:40px;border-radius:10px;border:1px solid var(--line2,rgba(255,255,255,.3));background:none;color:inherit;padding:6px 12px;cursor:pointer;margin:6px 6px 0 0}' +
      '#bellPanel .go{background:var(--accent,#c9a96b);color:var(--bg,#0e1511);border-color:transparent;font-weight:600}#bellPanel .ok{color:#9fd8a8}#bellPanel .bad{color:#f0a0a0}';
    document.head.appendChild(s);
  }
  function badge() { var b = document.getElementById('bellBtn'); if (!b) return; var d = b.querySelector('.bd'); if (S.unread > 0) { if (!d) { d = document.createElement('span'); d.className = 'bd'; b.appendChild(d); } d.textContent = S.unread > 99 ? '99+' : S.unread; } else if (d) d.remove(); }
  function mount() {
    if (document.getElementById('bellBtn')) return true;
    var top = document.querySelector('.top'); if (!top) return false;
    css();
    var b = document.createElement('button'); b.type = 'button'; b.id = 'bellBtn'; b.setAttribute('aria-label', 'Notifications');
    b.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg><span class="lb">Alerts</span>';
    var call2 = document.getElementById('call'); top.insertBefore(b, call2 || null);
    b.addEventListener('click', function () { S.open = true; draw(); refresh(); });
    return true;
  }
  var REPLY = { 'message.client': 'Reply to the client', 'comment.client': 'Reply with a comment' };
  function draw() {
    var el = document.getElementById('bellPanel');
    if (!S.open) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'bellPanel'; document.body.appendChild(el); el.addEventListener('click', onClick); }
    var h = '<div class="bc"><div class="bh"><h2>Notifications' + (S.unread ? ' (' + S.unread + ' new)' : '') + '</h2><span><button type="button" data-x="all">Mark all read</button><button type="button" data-x="close">Close</button></span></div>';
    if (!S.items.length) h += '<p style="opacity:.7">' + (S.err ? esc(S.err) : 'Nothing yet. Client messages, comments, photos, documents and change order decisions show up here.') + '</p>';
    S.items.slice(0, 40).forEach(function (it, i) {
      var can = REPLY[it.type] && it.job, m = S.msg[it.id] || {};
      h += '<div class="bi' + (it.read ? '' : ' un') + '"><b>' + esc(it.title) + '</b><br><small>' + esc(it.job_name || '') + (it.job_name ? ' · ' : '') + esc(ago(it)) + '</small>' + (it.text ? '<div class="tx">' + esc(it.text) + '</div>' : '');
      if (can) h += '<textarea data-t="' + i + '" rows="2" maxlength="2000" placeholder="' + esc(REPLY[it.type]) + '"></textarea><button type="button" class="go" data-x="reply" data-i="' + i + '">Send</button>';
      if (it.link) h += '<button type="button" data-x="open" data-i="' + i + '">Open</button>';
      if (!it.read) h += '<button type="button" data-x="read" data-i="' + i + '">Mark read</button>';
      if (m.text) h += '<div class="' + (m.bad ? 'bad' : 'ok') + '">' + esc(m.text) + '</div>';
      h += '</div>';
    });
    var keep = {}; el.querySelectorAll('textarea[data-t]').forEach(function (t) { keep[t.getAttribute('data-t')] = t.value; });
    el.innerHTML = h + '</div>';
    el.querySelectorAll('textarea[data-t]').forEach(function (t) { var k = t.getAttribute('data-t'); if (keep[k]) t.value = keep[k]; });
  }
  function markRead(ids, all) {
    S.items.forEach(function (it) { if (all || ids.indexOf(it.id) >= 0) it.read = true; });
    S.unread = S.items.filter(function (i) { return !i.read; }).length; badge(); draw();
    return call(NOTIFY, '/api/notify/read', 'POST', all ? { all: true } : { ids: ids });
  }
  function onClick(e) {
    var b = e.target.closest ? e.target.closest('[data-x]') : null;
    if (!b) { if (e.target.id === 'bellPanel') { S.open = false; draw(); } return; }
    var x = b.getAttribute('data-x'), it = S.items[Number(b.getAttribute('data-i'))];
    if (x === 'close') { S.open = false; return draw(); }
    if (x === 'all') return markRead([], true);
    if (x === 'read' && it) return markRead([it.id]);
    if (x === 'open' && it) { markRead([it.id]); S.open = false; draw(); location.href = it.link; return; }
    if (x === 'reply' && it) {
      var ta = document.querySelector('#bellPanel textarea[data-t="' + b.getAttribute('data-i') + '"]'), text = ta ? ta.value.trim() : '';
      if (!text) { S.msg[it.id] = { text: 'Type a reply first.', bad: true }; return draw(); }
      b.disabled = true;
      var p = it.type === 'message.client' ? call(PORTAL, '/api/app/reply', 'POST', { job: it.job, text: text }) : call(PORTAL, '/api/app/comment', 'POST', { job: it.job, text: text, on: it.ref || undefined });
      p.then(function (d) {
        var bad = d._status !== 200 || !!d.error;
        S.msg[it.id] = { text: bad ? (d.error || 'Could not send.') : 'Sent. The client sees it in their portal.', bad: bad };
        if (!bad) { if (ta) ta.value = ''; return markRead([it.id]); }
        draw();
      });
    }
  }
  function refresh() {
    if (!tok()) return Promise.resolve();
    return call(NOTIFY, '/api/notify/inbox?limit=50').then(function (d) {
      if (d._status === 200) { S.items = (d.items || []).sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); }); S.unread = d.unread || 0; S.err = ''; }
      else { S.err = d._status === 401 ? 'Sign in with your own login to get notifications.' : ''; }
      badge(); if (S.open) draw();
    });
  }
  var tries = 0, iv = setInterval(function () { if (mount() || ++tries > 40) { clearInterval(iv); refresh(); setInterval(function () { if (!document.hidden) refresh(); }, 60000); } }, 500);
  window.__bfBell = { refresh: refresh };
})();
