/* Notification bell for the team app: shows what the notifications worker holds for the signed-in person (money and urgent items only: bills and change orders waiting for OK, draws, payments, client signatures, security).
   Client messages and comments can be answered right here. Talks to kdb-notify (/api/notify/inbox, /read) and the client portal (/api/app/reply, /api/app/comment) with the same sign-in token as the rest of the app. */
(function () {
  var NOTIFY = 'https://kdb-notify.mekovacs22.workers.dev', PORTAL = 'https://kdb-portal.mekovacs22.workers.dev';
  var FIN = 'https://kdb-finance.mekovacs22.workers.dev', q = new URLSearchParams(location.search), S = { items: [], unread: 0, open: false, msg: {}, pend: [], pmsg: {}, focus: q.get('bell') === '1' ? (q.get('job') || '') + ':' + (q.get('thread') || '') : '' };   // ?bell=1&job=..&thread=.. (a phone alert or email link) opens this panel on that exact comment or message
  var MONEY_CATS = { bill: 1, change_order: 1, invoice: 1 };   // money alerts get their own color so they stand out from messages and schedule
  function dupOfPending(it) { return /\.intake$/.test(it.type || '') && S.pend.some(function (p) { return p.id === it.ref; }); }   // the card above already says it
  function isTest(it) { return /^zz-/.test(String(it.job || '')); }   // test-job alerts (role checks, portal tests) are kept out of the bell so real alerts are not buried; "Show" brings them back
  function isMoney(it) { return !!(MONEY_CATS[it.cat] || /^(bill|co|invoice)\./.test(it.type || '')); }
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
    s.textContent = '#bellBtn{position:relative;flex:none;display:inline-flex;align-items:center;gap:6px;font:inherit;font-size:14.5px;min-height:44px;min-width:44px;border-radius:999px;border:1px solid var(--accent,#c9a96b);background:rgba(201,169,107,.12);color:var(--accent,#c9a96b);cursor:pointer;padding:6px 12px;font-weight:600}@media (max-width:520px){#bellBtn .lb{display:none}#bellBtn{padding:6px 9px}}' +
      '#bellBtn .bd{position:absolute;top:-5px;right:-5px;background:#d04a3a;color:#fff;border-radius:10px;font-size:11px;min-width:18px;height:18px;line-height:18px;text-align:center;padding:0 4px}' +
      '#bellPanel{position:fixed;inset:0;z-index:99998;background:rgba(0,0,0,.55);display:flex;justify-content:center;align-items:flex-start;padding:calc(56px + env(safe-area-inset-top,0px)) max(12px,env(safe-area-inset-right,0px)) max(12px,env(safe-area-inset-bottom,0px)) max(12px,env(safe-area-inset-left,0px));overflow:auto}' +
      '#bellPanel .bc{width:100%;max-width:520px;background:var(--bg,#0e1511);color:var(--ink,#f2ebdd);border:1px solid var(--line,rgba(255,255,255,.2));border-radius:14px;padding:14px;font:15px/1.4 system-ui,-apple-system,sans-serif}' +
      '#bellPanel .bh{position:sticky;top:0;z-index:2;background:var(--bg,#0e1511);padding:4px 0;display:flex;flex-wrap:nowrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:2px}#bellPanel h2{font-size:17px;margin:0;flex:1;min-width:0}#bellPanel .bx{flex:none;width:44px;height:44px;min-height:44px;margin:0;padding:0;border-radius:50%;font-size:28px;line-height:1;display:inline-flex;align-items:center;justify-content:center}#bellPanel .bm{margin-bottom:6px}#bellPanel button{white-space:nowrap}' +
      '#bellPanel .bi{border-top:1px solid var(--line,rgba(255,255,255,.15));padding:10px 0}#bellPanel .bi.un{border-left:3px solid var(--accent,#c9a96b);padding-left:8px}' +
      '#bellPanel .bi.focus{outline:2px solid var(--accent,#c9a96b);outline-offset:2px}#bellPanel .bi.money{border-left:3px solid #FFC21A;padding-left:8px;background:rgba(255,194,26,.09)}#bellPanel .bi.money b:before,#bellPanel .pc b.mt:before{content:"$";display:inline-block;width:18px;height:18px;line-height:18px;text-align:center;border-radius:50%;background:#FFC21A;color:#1A1300;font-size:12px;font-weight:700;margin-right:6px}' +
      '#bellPanel .pw{border:1px solid #FFC21A;background:rgba(255,194,26,.12);border-radius:12px;padding:10px;margin-bottom:10px}#bellPanel .pw h3{margin:0 0 4px;font-size:15px;color:#FFD35C}#bellPanel .pc{border-top:1px solid rgba(255,194,26,.4);padding:8px 0}#bellPanel .fl{color:#FF9F7A;font-size:13px}#bellPanel .gn{background:#FFC21A;color:#1A1300;border-color:transparent;font-weight:600}' +
      '#bellBtn.money{border-color:#FFC21A;background:rgba(255,194,26,.18);color:#FFD35C}#bellBtn.money .bd{background:#FFC21A;color:#1A1300}' +
      '#bellPanel small{opacity:.7}#bellPanel .tx{white-space:pre-wrap;margin:4px 0}' +
      '#bellPanel textarea{width:100%;box-sizing:border-box;background:transparent;border:1px solid var(--line2,rgba(255,255,255,.3));border-radius:10px;color:inherit;padding:8px;font:inherit;margin-top:6px}' +
      '#bellPanel button{font:inherit;font-size:14px;min-height:40px;border-radius:10px;border:1px solid var(--line2,rgba(255,255,255,.3));background:none;color:inherit;padding:6px 12px;cursor:pointer;margin:6px 6px 0 0}' +
      '#bellPanel .go{background:var(--accent,#c9a96b);color:var(--bg,#0e1511);border-color:transparent;font-weight:600}#bellPanel .ok{color:#9fd8a8}#bellPanel .bad{color:#f0a0a0}';
    document.head.appendChild(s);
  }
  function badge() { var b = document.getElementById('bellBtn'); if (!b) return; var d = b.querySelector('.bd'); var pn = S.pend.length, tot = S.items.filter(function (i) { return !i.read && !dupOfPending(i); }).length + pn; b.classList.toggle('money', pn > 0 || S.items.some(function (i) { return !i.read && isMoney(i); })); if (tot > 0) { if (!d) { d = document.createElement('span'); d.className = 'bd'; b.appendChild(d); } d.textContent = tot > 99 ? '99+' : tot; } else if (d) d.remove(); }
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
  var FLAGS = { unknown_sender: 'sender is not on your vendor list', sender_mismatch: 'sender address differs from the vendor on file', low_confidence: 'the PDF was hard to read', large_amount: 'large amount' };
  function money(n) { n = Number(n) || 0; return (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
  function finCall(path, method, body) { return fetch(FIN + '/api/' + path, { method: method || 'GET', headers: { authorization: 'Bearer ' + tok(), 'content-type': 'text/plain;charset=utf-8' }, body: body ? JSON.stringify(body) : undefined }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { d._status = r.status; return d; }); }).catch(function () { return { _status: 0, error: 'Could not reach finance.' }; }); }
  function loadPending() { return finCall('intake/pending').then(function (d) { if (d._status === 200 && d.can_approve) { S.pend = d.items || []; return finCall('codes/pending').then(function (c) { if (c._status === 200) (c.items || []).forEach(function (r) { S.pend.push({ kind: 'code', id: r.id + ':' + r.line, rid: r.id, rkind: r.kind, line: r.line, job: r.job, job_name: r.job_name, vendor: r.vendor, amount: r.amount, number: r.number, title: r.title, given: r.given, options: r.options || [] }); }); }); } S.pend = []; }).then(function () { badge(); if (S.open) draw(); }); }
  var REPLY = { 'message.client': 'Reply to the client', 'comment.client': 'Reply with a comment' };
  function draw() {
    var el = document.getElementById('bellPanel');
    if (!S.open) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'bellPanel'; document.body.appendChild(el); el.addEventListener('click', onClick); if (!S.pushed) { S.pushed = true; try { history.pushState({ bellOpen: 1 }, ''); } catch (e) { S.pushed = false; } } }
    var h = '<div class="bc"><div class="bh"><h2>Notifications' + (S.unread ? ' (' + S.unread + ' new)' : '') + '</h2><button type="button" class="bx" data-x="close" aria-label="Close notifications">&times;</button></div><div class="bm"><button type="button" data-x="all">Mark all read</button></div>';
    if (S.pend.length) {
      h += '<div class="pw"><h3>Waiting for your OK (' + S.pend.length + ')</h3>';
      S.pend.forEach(function (p, i) {
        var m = S.pmsg[p.id] || {};
        if (p.kind === 'code') {   // one-tap question: which budget line? Nothing typed, nothing blamed; the answer teaches the vendor.
          h += '<div class="pc"><b class="mt">' + esc((p.rkind === 'po' ? 'PO' : 'Bill') + ' from ' + (p.vendor || 'a vendor') + ': ' + money(p.amount) + '. Which budget line?') + '</b><br><small>' + esc(p.job_name || '') + (p.number ? ' · ' + esc(p.number) : '') + '</small>' + (p.title ? '<div class="tx">' + esc(p.title) + '</div>' : '');
          (p.options || []).forEach(function (o, oi) { h += '<button type="button" class="gn" data-x="cq" data-i="' + i + '" data-o="' + oi + '">' + esc(o.name || o.code) + '</button>'; });
          if (m.text) h += '<div class="' + (m.bad ? 'bad' : 'ok') + '">' + esc(m.text) + '</div>';
          h += '</div>'; return;
        }
        var kind = p.kind === 'co' ? 'Change order' : 'Bill';
        h += '<div class="pc"><b class="mt">' + esc(kind + ' from ' + (p.vendor || 'an email') + ': ' + money(p.amount)) + '</b><br><small>' + esc(p.job_name || '') + (p.number ? ' · ' + esc(p.number) : '') + (p.from ? ' · from ' + esc(p.from) : '') + (p.has_pdf ? ' · PDF attached' : '') + '</small>';
        if (p.flags && p.flags.length) h += '<div class="fl">Check first: ' + esc(p.flags.map(function (f) { return FLAGS[f] || f; }).join('; ')) + '</div>';
        if (p.po_guess) h += '<div class="tx"><small>Looks like PO ' + esc(String(p.po_guess).replace(/^.*?(\d+)\s*$/, '$1')) + '. Confirm when you edit.</small></div>';
        h += (p.hold ? '<div class="tx"><small>An owner approves this one: ' + esc(p.hold) + '.</small></div>' : '<button type="button" class="gn" data-x="pok" data-i="' + i + '">' + ((m.confirm || (p.flags && p.flags.length)) ? 'Approve anyway' : (p.kind === 'co' ? 'Accept draft' : 'Approve')) + '</button>') + '<button type="button" data-x="pedit" data-i="' + i + '">Edit</button><button type="button" data-x="pno" data-i="' + i + '">Not ours</button>';
        if (m.text) h += '<div class="' + (m.bad ? 'bad' : 'ok') + '">' + esc(m.text) + '</div>';
        h += '</div>';
      });
      h += '</div>';
    }
    if (S.hiddenTest) h += '<p><small>' + S.hiddenTest + ' test alert' + (S.hiddenTest === 1 ? '' : 's') + ' hidden. <button type="button" data-x="showtest">Show</button></small></p>';
    if (!S.items.length && !S.pend.length) h += '<p style="opacity:.7">' + (S.err ? esc(S.err) : 'Nothing urgent. Money waiting for your OK, payments, change order signatures and security alerts show up here.' + (S.who && S.who.name ? ' Signed in as ' + S.who.name + (S.who.role ? ' (' + S.who.role + ')' : '') + '.' : '')) + '</p>';
    S.items.slice(0, 40).forEach(function (it, i) {
      if (dupOfPending(it)) return;
      var can = REPLY[it.type] && it.job, m = S.msg[it.id] || {};
      var isFocus = S.focus && it.ref === 'pt:' + S.focus;
      h += '<div class="bi' + (isFocus ? ' focus' : '') + (isMoney(it) ? ' money' : '') + (it.read ? '' : ' un') + '"><b>' + esc(it.title) + '</b><br><small>' + esc(it.job_name || '') + (it.job_name ? ' · ' : '') + esc(ago(it)) + '</small>' + (it.text ? '<div class="tx">' + esc(it.text) + '</div>' : '');
      if (can) h += '<textarea data-t="' + i + '" rows="2" maxlength="2000" placeholder="' + esc(REPLY[it.type]) + '"></textarea><button type="button" class="go" data-x="reply" data-i="' + i + '">Send</button>';
      if (it.link || it.job) h += '<button type="button" class="go" data-x="open" data-i="' + i + '">' + (isMoney(it) ? 'Review' : 'Open') + '</button>';   // every Bell item takes you to the thing: its own link, or the job it is about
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
  /* The way out (Michael 12/19): an X top right, a tap outside, Escape, and the phone's back or swipe all close it. */
  function closeBell() { S.open = false; draw(); if (S.pushed) { S.pushed = false; try { if (history.state && history.state.bellOpen) history.back(); } catch (e) { } } }
  window.addEventListener('popstate', function () { if (S.open) { S.pushed = false; S.open = false; draw(); } });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && S.open) closeBell(); });
  function onClick(e) {
    var b = e.target.closest ? e.target.closest('[data-x]') : null;
    if (!b) { if (e.target.id === 'bellPanel') closeBell(); return; }
    var x = b.getAttribute('data-x'), it = S.items[Number(b.getAttribute('data-i'))];
    if (x === 'close') return closeBell();
    if (x === 'showtest') { S.showTest = true; return refresh(); }
    if (x === 'cq') {
      var cp = S.pend[Number(b.getAttribute('data-i'))], op = cp && (cp.options || [])[Number(b.getAttribute('data-o'))]; if (!cp || !op) return;
      b.disabled = true;
      finCall('codes/answer', 'POST', { job: cp.job, kind: cp.rkind, id: cp.rid, line: cp.line, code: op.code }).then(function (d) {
        if (d._status === 200 && d.ok) { S.pend = S.pend.filter(function (z) { return z.id !== cp.id; }); delete S.pmsg[cp.id]; badge(); return draw(); }
        S.pmsg[cp.id] = { text: d.error || 'Could not save.', bad: true }; draw();
      });
      return;
    }
    if (x === 'pok' || x === 'pno' || x === 'pedit') {
      var p = S.pend[Number(b.getAttribute('data-i'))]; if (!p) return;
      if (x === 'pedit') { S.open = false; draw(); location.href = 'app.html?go=dash&job=' + encodeURIComponent(p.job) + (tok() ? '&k=' + encodeURIComponent(tok()) : ''); return; }
      var m = S.pmsg[p.id] = S.pmsg[p.id] || {}; b.disabled = true;
      finCall('intake/review', 'POST', { kind: p.kind, job: p.job, id: p.id, action: x === 'pok' ? 'approve' : 'dismiss', confirm_flags: x === 'pok' && (m.confirm || (p.flags && p.flags.length)) ? true : undefined }).then(function (d) {
        if (d._status === 200 && d.ok) { S.pend = S.pend.filter(function (z) { return z.id !== p.id; }); delete S.pmsg[p.id]; badge(); return draw(); }
        if (/warnings/.test(d.error || '')) { m.confirm = true; m.text = 'This one has warnings. Read them above, then tap Approve anyway.'; m.bad = true; }
        else { m.text = d.error || 'Could not save.'; m.bad = true; }
        draw();
      });
      return;
    }
    if (x === 'all') return markRead([], true);
    if (x === 'read' && it) return markRead([it.id]);
    if (x === 'open' && it) { markRead([it.id]); S.open = false; draw(); location.href = it.link || ('app.html?go=dash&job=' + encodeURIComponent(it.job) + (tok() ? '&k=' + encodeURIComponent(tok()) : '')); return; }
    if (x === 'reply' && it) {
      var ta = document.querySelector('#bellPanel textarea[data-t="' + b.getAttribute('data-i') + '"]'), text = ta ? ta.value.trim() : '';
      if (!text) { S.msg[it.id] = { text: 'Type a reply first.', bad: true }; return draw(); }
      b.disabled = true;
      var th = /^pt:[^:]+:(.+)$/.exec(it.ref || ''), on = th ? (th[1] === 'general' || th[1] === 'messages' ? undefined : th[1]) : (it.ref || undefined);   // client items carry ref pt:<job>:<thread>; older ones carried the item id
      var p = it.type === 'message.client' ? call(PORTAL, '/api/app/reply', 'POST', { job: it.job, text: text }) : call(PORTAL, '/api/app/comment', 'POST', { job: it.job, text: text, on: on });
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
    return call(NOTIFY, '/api/notify/inbox?limit=50' + (/[?&]zz=1\b/.test(location.search) ? '&zz=1' : '')).then(function (d) {
      if (d._status === 200) { var all = (d.items || []).sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); }); S.items = S.showTest ? all : all.filter(function (i) { return !isTest(i); }); S.hiddenTest = all.length - S.items.length; S.unread = S.items.filter(function (i) { return !i.read; }).length; S.who = d.who || S.who; S.err = ''; }
      else { S.err = d._status === 401 ? 'Sign in with your own login to get notifications.' : ''; }
      badge(); if (S.focus && !S.focusDone && S.items.length) { S.focusDone = true; S.open = true; }   // opened from a phone alert: show the panel now
      if (S.open) { draw(); var f = document.querySelector('#bellPanel .bi.focus'); if (f && f.scrollIntoView) f.scrollIntoView({ block: 'center' }); }
    }).then(loadPending);
  }
  var tries = 0, iv = setInterval(function () { if (mount() || ++tries > 40) { clearInterval(iv); refresh(); setInterval(function () { if (!document.hidden) refresh(); }, 60000); } }, 500);
  window.__bfBell = { refresh: refresh, open: function () { S.open = true; draw(); refresh(); } };
})();
