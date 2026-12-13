/* Real logins for the app (preview only until Michael OKs): sign-in screen, Sign out, and the Team screen.
   Talks to the chat worker's /api/auth/*. The session token is stored where the old ?k= key is stored (localStorage abf_k),
   so the rest of the app keeps working unchanged. Old ?k= links keep working. No invites are sent unless "Send sign-in email" is ticked. */
(function () {
  var CHAT = 'https://buildflowai-chat.mekovacs22.workers.dev';
  var PORTAL = 'https://kdb-portal.mekovacs22.workers.dev';   // the client portal worker (per-client setting once there is a second client)
  var q = new URLSearchParams(location.search);
  function st(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function tok() { return q.get('k') || st('abf_k') || ''; }
  // Why was the person asked to sign in again? Remembered here (never the key itself), and reported once after the next sign-in so support can see it in the usage log.
  function why(reason, server) { try { var seen = +st('abf_seen') || 0; st('abf_signin_why', JSON.stringify({ reason: reason, server: server || '', at: Date.now(), idle_h: seen ? Math.round((Date.now() - seen) / 360000) / 10 : null, standalone: !!(window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true, build: (document.documentElement.innerHTML.match(/BUILD = '(\d+)'/) || [])[1] || '', cookie_copy: /(?:^|; )abf_k=/.test(document.cookie), idb_wait: !!window.__bfNeedIdb, ua: /iPhone|iPad/.test(navigator.userAgent) ? 'ios' : /Android/.test(navigator.userAgent) ? 'android' : 'desktop' })); } catch (e) { } }
  (function () { try { var w = st('abf_signin_why'); if (w && tok()) { document.addEventListener('DOMContentLoaded', function () { setTimeout(function () { try { if (window.__bfReport) { window.__bfReport('signin-asked', w, '', 0); st('abf_signin_why', null); } } catch (e) { } }, 4000); }); } st('abf_seen', String(Date.now())); } catch (e) { } })();
  function api(path, method, body) {
    return fetch(CHAT + '/api/auth/' + path, { method: method || 'GET', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { d._status = r.status; return d; }); });
  }
  // A saved sign-in is only dropped when the server refuses it three times in a row (now, +1.5 s, +4 s). One failed or odd answer (a busy moment, a cold server) must never sign someone out.
  function meChecked() {
    var tries = 0;
    function go() { return api('me').then(function (d) { if (d._status === 401 && tries < 2) { var wait = tries ? 4000 : 1500; tries++; return new Promise(function (ok) { setTimeout(ok, wait); }).then(go); } return d; }); }
    return go();
  }
  function papi(path, method, body) {
    return fetch(PORTAL + '/api/app/' + path, { method: method || 'GET', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { d._status = r.status; return d; }); }).catch(function () { return { _status: 0, error: 'Could not reach the client portal.' }; });
  }
  function fmtAt(s) { try { return new Date(s).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } }
  function threadHtml() {
    var t = T.thread; if (!t) return T.visJob ? '<p class="note">Loading the conversation…</p>' : '';
    if (t.error) return '<p class="note">' + esc(t.error) + '</p>';
    var msgs = (t.messages || []).slice(-30);
    var h = '<h2 style="margin-top:14px">Client messages' + (t.owners && t.owners.length ? ' · ' + esc(t.owners.join(', ')) : '') + '</h2><div class="jb" style="max-height:320px;overflow:auto">' +
      (msgs.length ? msgs.map(function (m) { return '<div class="pc" style="display:block;' + (m.from === 'owner' ? '' : 'opacity:.85') + '"><small>' + esc(m.name || m.from) + ' · ' + esc(fmtAt(m.at)) + '</small><div style="white-space:pre-wrap">' + esc(m.text) + '</div></div>'; }).join('') : '<p class="note">No messages yet.</p>') + '</div>' +
      '<label>Reply to the client<textarea id="tm-rt" rows="3" maxlength="4000" style="width:100%;box-sizing:border-box;background:transparent;border:1px solid var(--line2,rgba(255,255,255,.3));border-radius:10px;color:inherit;padding:8px;font:inherit"></textarea></label>' +
      '<div class="bar" style="margin-top:8px"><button type="button" class="go" data-x="reply">Send reply</button></div><div class="msg' + (T.replyBad ? ' bad' : ' ok') + '">' + esc(T.replyMsg || '') + '</div>';
    var cs = (t.comments || []).slice(0, 20);
    if (cs.length) h += '<h2 style="margin-top:14px">Client comments</h2><div class="jb">' + cs.map(function (c) { return '<div class="pc" style="display:block"><small>' + esc(c.from) + (c.on ? ' · on ' + esc(c.on) : '') + ' · ' + esc(fmtAt(c.at)) + '</small><div style="white-space:pre-wrap">' + esc(c.body) + '</div></div>'; }).join('') + '</div>';
    var ad = t.client_added || [];
    if (ad.length) h += '<p class="note">Added by the client: ' + ad.map(function (a) { return esc(a.title || a.type); }).join(', ') + '</p>';
    return h;
  }
  function normName(x) { return String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  // "View as client": a read-only portal view of one job (2 hours, nothing is sent, never signs in as the client). Works from the job page and the Team screen.
  // iPhone/iPad: a blank window opened first and pointed at the link later ends up white (home-screen app and Safari both); the link is opened from a fresh tap instead
  function isIOS() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function openCard(url, title) {
    var old = document.getElementById('tm-open'); if (old) old.remove();
    var o = document.createElement('div'); o.id = 'tm-open';
    o.style.cssText = 'position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55);padding:20px';
    o.innerHTML = '<div style="background:#faf6ec;color:#1d1d1b;border-radius:16px;padding:22px;max-width:340px;width:100%;text-align:center;font:16px/1.4 system-ui,-apple-system,sans-serif"><div style="font-weight:600;margin-bottom:6px">' + esc(title || 'Ready') + '</div><div style="font-size:14px;color:#5f6358;margin-bottom:16px">Tap Open to view it.</div><a href="' + esc(url) + '" target="_blank" rel="noopener" style="display:block;background:#00280f;color:#f2ebdd;border-radius:10px;padding:13px;text-decoration:none;font-weight:600">Open</a><button type="button" style="margin-top:10px;background:none;border:0;color:#5f6358;font:inherit;padding:8px">Close</button></div>';
    o.querySelector('a').addEventListener('click', function () { setTimeout(function () { o.remove(); }, 300); });
    o.querySelector('button').addEventListener('click', function () { o.remove(); });
    document.body.appendChild(o);
  }
  window.bfIsIOS = isIOS; window.bfOpenCard = openCard;
  function viewClient(appName, jobId) {
    var w = isIOS() ? null : window.open('', '_blank');
    var fail = function (m) { if (w) { try { w.close(); } catch (e) { } } var el = document.getElementById('tm-pv'); if (el) { el.textContent = m; el.className = 'msg err'; } else { var t = document.getElementById('dash-toast'); if (t) { t.textContent = m; t.hidden = false; setTimeout(function () { t.hidden = true; }, 3500); } else alert(m); } };   // no blank tab left behind when the view can't open
    var find = function (list) { return (list || []).filter(function (j) { return normName(j.name) === normName(appName); })[0] || null; };
    var go = function (pj) { if (!pj) return fail('This job has no client portal yet.'); return papi('preview', 'POST', { job: pj.id, name: '' }).then(function (d) { if (d.url) { if (w) w.location = d.url; else openCard(d.url, 'Client view ready'); var el = document.getElementById('tm-pv'); if (el) { el.textContent = 'Opened a read-only view of what the client sees.'; el.className = 'msg ok'; } } else fail(d.error); }); };
    if (T.portalJobs) return go(find(T.portalJobs));
    return papi('jobs').then(function (d) { if (d._status !== 200) return fail(d.error || 'Could not reach the client portal.'); T.portalJobs = d.jobs || []; return go(find(T.portalJobs)); });
  }
  document.addEventListener('click', function (e) { var b = e.target.closest ? e.target.closest('[data-bfview]') : null; if (b) { e.preventDefault(); viewClient(b.getAttribute('data-bfview')); } });
  function portalJobFor(appJobId) {   // the app and the client portal name jobs differently; match them by address
    var mine = jobsList().filter(function (j) { return j.id === appJobId; })[0]; if (!mine) return Promise.resolve(null);
    var find = function (list) { return (list || []).filter(function (j) { return normName(j.name) === normName(mine.name); })[0] || null; };
    if (T.portalJobs) return Promise.resolve(find(T.portalJobs));
    return papi('jobs').then(function (d) { if (d._status !== 200) { T.portalErr = d.error || 'Could not reach the client portal.'; return null; } T.portalErr = ''; T.portalJobs = d.jobs || []; return find(T.portalJobs); });
  }
  function loadThread() {
    if (!T.visJob) { T.thread = null; return; }
    var job = T.visJob; T.thread = null; T.portalJob = null;
    return portalJobFor(job).then(function (pj) {
      if (T.visJob !== job) return;
      if (!pj) { T.thread = { error: T.portalErr || 'This job has no client portal yet.' }; return draw(); }
      T.portalJob = pj.id;
      return papi('thread/' + encodeURIComponent(pj.id)).then(function (d) { if (T.visJob !== job) return; T.thread = d._status === 200 ? d : { error: d.error || 'Could not load the conversation.' }; draw(); });
    });
  }
  function injectCss() {
    if (document.getElementById('tm-css')) return;
    var s = document.createElement('style'); s.id = 'tm-css';
    s.textContent = '#si{position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;background:var(--bg,#0e1511);color:var(--ink,#f2ebdd);font:16px/1.4 system-ui,-apple-system,sans-serif;padding:16px}' +
      '#si .c{width:100%;max-width:380px;border:1px solid var(--line,rgba(255,255,255,.18));border-radius:16px;padding:24px;background:var(--card,rgba(255,255,255,.04))}' +
      '#si h1{font-size:22px;margin:0 0 4px}#si p{margin:6px 0 14px;opacity:.8;font-size:14px}#si input{width:100%;box-sizing:border-box;background:transparent;border:1px solid var(--line2,rgba(255,255,255,.3));border-radius:10px;padding:12px;color:inherit;font:inherit;font-size:16px;margin:6px 0}' +
      '#si button,.tm button{font:inherit;font-size:15px;min-height:44px;border-radius:10px;border:1px solid var(--line2,rgba(255,255,255,.3));background:none;color:inherit;padding:8px 14px;cursor:pointer}' +
      '#si .go,.tm .go{background:var(--accent,#c9a96b);color:var(--bg,#0e1511);border-color:transparent;font-weight:600}#si .go{width:100%}' +
      '#si .or{text-align:center;opacity:.6;font-size:13px;margin:12px 0}#si .msg{min-height:20px;font-size:14px;margin-top:10px}#si .msg.bad{color:#f0a0a0}' +
      '.tm{margin:0 0 12px}.tm .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between;margin:0 0 10px}.tm h2{font-size:16px;margin:0}' +
      '.tm .who{font-size:13px;opacity:.75}.tm .me{display:flex;gap:10px;align-items:center;flex-wrap:wrap}' +
      '.tm .pl{display:grid;gap:8px;grid-template-columns:1fr}.tm .offs{margin:10px 0 0}.tm .offs summary{cursor:pointer;font-size:13px;opacity:.75;padding:6px 0}.tm .offs .pl{margin-top:6px}.tm button.pc b{color:var(--ink,#f2ebdd);font-weight:600}.tm button.pc small{color:var(--ink,#f2ebdd)}.tm button.go{white-space:nowrap;border-radius:10px;width:auto;height:auto}.tm label select{max-width:340px}'+
      '.tm .pl{display:grid;gap:8px}.tm .pc{display:grid;grid-template-columns:1fr auto;gap:2px 10px;align-items:center;text-align:left;width:100%;border:1px solid var(--line,rgba(255,255,255,.14));border-radius:12px;padding:10px 12px;background:none;color:inherit;min-height:56px}' +
      '.tm .pc small{opacity:.7;font-size:12.5px;grid-column:1/2}.tm .pc .tag{grid-row:1/3;grid-column:2;font-size:12px;border:1px solid var(--line2,rgba(255,255,255,.3));border-radius:999px;padding:3px 10px;white-space:nowrap}' +
      '.tm .off{opacity:.55}.tm form{display:grid;gap:10px;border:1px solid var(--line2,rgba(255,255,255,.3));border-radius:14px;padding:14px;margin:0 0 12px}' +
      '.tm label{display:grid;gap:4px;font-size:13px;opacity:.9}.tm input[type=text],.tm input[type=email],.tm select{width:100%;box-sizing:border-box;background:transparent;border:1px solid var(--line2,rgba(255,255,255,.3));border-radius:10px;padding:10px;color:inherit;font:inherit;font-size:16px}' +
      '.tm select option{color:#000}.tm .ck{display:flex;align-items:center;gap:10px;min-height:36px;font-size:14px;opacity:1}.tm .ck input{width:20px;height:20px;flex:none}' +
      '.tm fieldset{border:1px solid var(--line,rgba(255,255,255,.14));border-radius:10px;padding:8px 12px;margin:0}.tm legend{font-size:12px;opacity:.75;padding:0 6px}.tm .note{font-size:12.5px;opacity:.7}' +
      '.tm .jb{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:0 12px}.tm .bar{display:flex;gap:8px;flex-wrap:wrap}.tm .msg{font-size:13.5px;min-height:18px}.tm .msg.bad{color:#f0a0a0}.tm .msg.ok{color:#9fd8a8}' +
      '.tm hr{border:0;border-top:1px solid var(--line,rgba(255,255,255,.14));margin:14px 0}';
    document.head.appendChild(s);
  }

  // ---------------- sign-in ----------------
  function overlay(inner) {
    injectCss();
    var o = document.getElementById('si');
    if (!o) { o = document.createElement('div'); o.id = 'si'; document.body.appendChild(o); }
    o.innerHTML = '<div class="c">' + inner + '</div>'; return o;
  }
  function setMsg(t, bad) { var m = document.querySelector('#si .msg'); if (m) { m.textContent = t || ''; m.className = 'msg' + (bad ? ' bad' : ''); } }
  function done(token) { st('abf_k', token); var u = new URL(location.href); u.searchParams.delete('login'); u.searchParams.delete('k'); u.searchParams.delete('signin'); u.searchParams.delete('gmode'); u.searchParams.delete('gerr'); location.replace(u.pathname + (u.search || '') + u.hash); }

  function loadGsi(cid, cb) {
    if (window.google && google.accounts && google.accounts.id) return cb();
    var s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = cb; s.onerror = function () { }; document.head.appendChild(s);
  }
    // Where Google's pop-up sign-in does not work (Chrome and other browsers on iPhone, in-app browsers such as a link opened from another app), use Google's full-page sign-in instead. Only offered once the server says its address is registered with Google.
  function needsFullPage() { var ua = navigator.userAgent || ''; return /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) || /FBAN|FBAV|Instagram|Line\/|MicroMessenger|; wv\)/.test(ua); }
  function gMode() { return q.get('gmode') || (needsFullPage() ? 'redirect' : 'popup'); }
  function randNonce() { try { var a = new Uint8Array(18); crypto.getRandomValues(a); return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); } catch (e) { return String(Date.now()) + Math.random().toString(16).slice(2) + Math.random().toString(16).slice(2); } }
  function showSignIn(note) {
    if (!note && q.get('gerr')) note = q.get('gerr') === 'notset' ? 'This Google account is not set up yet. Ask the company owner to add you.' : 'Google sign-in did not check out. Try again, or use the email link below.';
    try { var sn = sessionStorage.getItem('abf_note'); if (sn) { sessionStorage.removeItem('abf_note'); note = note || sn; } } catch (e) { }
    overlay('<h1>Sign in</h1><p>' + esc(note || 'Use the Google account or email the company added for you.') + '</p><div id="si-g" style="min-height:44px;display:flex;justify-content:center"></div><div class="or" id="si-or" hidden>or get a sign-in link by email</div>' +
      '<input id="si-e" type="email" inputmode="email" autocomplete="email" placeholder="you@company.com"><button class="go" id="si-b" type="button">Email me a link</button><div class="msg" role="status"></div>');
    var email = document.getElementById('si-e');
    document.getElementById('si-b').onclick = function () {
      var v = (email.value || '').trim();
      var pc = v.match(/[?&]login=([0-9a-f]{48})\b/i) || v.match(/^([0-9a-f]{48})$/i);   // a pasted sign-in link or its code: sign in with it (for browsers that cannot open a link, e.g. a test agent)
      if (pc) { setMsg('Signing you in…'); fetch(CHAT + '/api/auth/link/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: pc[1].toLowerCase(), nonce: st('abf_rn') || '' }) }).then(function (r) { return r.json(); }).then(function (d) { if (d.token) done(d.token); else setMsg(d.error || 'That code has expired or was already used. Ask for a new link.', true); }).catch(function () { setMsg('Could not reach the server. Try again.', true); }); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { setMsg('Type your email address first.', true); return; }
      setMsg('Sending…'); fetch(CHAT + '/api/auth/link/request', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: v, return_to: location.origin + location.pathname }) })
        .then(function (r) { return r.json(); }).then(function () { setMsg('If that email is set up for email links, one is on its way (it works once, for 15 minutes). If you sign in with Google, use the Google button instead.'); }).catch(function () { setMsg('Could not reach the server. Try again.', true); });
    };
    fetch(CHAT + '/api/auth/config').then(function (r) { return r.json(); }).then(function (c) {
      if (!c.email_link) { document.getElementById('si-b').hidden = true; email.hidden = true; }
      if (!c.google_client_id) return;
      loadGsi(c.google_client_id, function () {
        try {
          var full = c.google_redirect_uri && gMode() === 'redirect';
          var init = { client_id: c.google_client_id, callback: function (resp) {
            setMsg('Checking…');
            fetch(CHAT + '/api/auth/google', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ credential: resp.credential }) })
              .then(function (r) { return r.json(); }).then(function (d) { if (d.token) done(d.token); else setMsg(d.error || 'Sign-in did not work.', true); }).catch(function () { setMsg('Could not reach the server.', true); });
          } };
          if (full) { var rn = randNonce(); st('abf_rn', rn); init.ux_mode = 'redirect'; init.login_uri = c.google_redirect_uri; init.nonce = rn; delete init.callback; }
          google.accounts.id.initialize(init);
          if (c.google_redirect_uri) { var alt = document.createElement('p'); alt.className = 'note'; alt.style.cssText = 'text-align:center;font-size:13px;margin:8px 0 0'; var al = document.createElement('a'); al.href = '#'; al.textContent = full ? 'Google pop-up instead' : 'Google not working? Try the full-page way'; al.onclick = function (ev) { ev.preventDefault(); var u = new URL(location.href); u.searchParams.set('gmode', full ? 'popup' : 'redirect'); u.searchParams.delete('gerr'); location.href = u.pathname + u.search + u.hash; }; alt.appendChild(al); var g = document.getElementById('si-g'); g.parentNode.insertBefore(alt, g.nextSibling); }
          google.accounts.id.renderButton(document.getElementById('si-g'), { theme: 'filled_black', size: 'large', text: 'signin_with', width: 280 });
          if (c.email_link) document.getElementById('si-or').hidden = false;
        } catch (e) { }
      });
    }).catch(function () { });
  }
  window.bfSignOut = function () {
    api('logout', 'POST').catch(function () { }).then(function () { st('abf_k', null); var u = new URL(location.href); u.searchParams.delete('k'); location.replace(u.pathname + (u.search || '')); });
  };

  if (q.get('signin') === '1' && !q.get('k')) { st('abf_k', null); try { var su = new URL(location.href); su.searchParams.delete('signin'); history.replaceState(null, '', su.pathname + (su.search || '') + su.hash); } catch (e) { } }   // "app.html?signin=1": forget the saved link on this device and show the sign-in screen
  var code = q.get('login');
  if (code) {
    document.addEventListener('DOMContentLoaded', function () {
      overlay('<h1>Signing you in…</h1><div class="msg" role="status"></div>');
      fetch(CHAT + '/api/auth/link/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: code, nonce: st('abf_rn') || '' }) })
        .then(function (r) { return r.json(); }).then(function (d) { st('abf_rn', null); if (d.token) done(d.token); else { var u = new URL(location.href); u.searchParams.delete('login'); history.replaceState(null, '', u.pathname + u.search); showSignIn(d.error || 'That link has expired or was already used.'); } })
        .catch(function () { showSignIn('Could not reach the server. Try again.'); });
    });
  } else if (!tok()) {
    why('no-token');
    document.addEventListener('DOMContentLoaded', function () { showSignIn(); });
  } else {   // any saved key (real login or an old ?k= link): check it still works; a refused key goes back to sign-in. Only a 401 signs out, a network error does not.
    document.addEventListener('DOMContentLoaded', function () {
      meChecked().then(function (d) { if (d._status === 401 && st('abf_k_orig')) { st('abf_k', st('abf_k_orig')); st('abf_k_orig', null); st('abf_viewas', null); location.reload(); return { _status: 0 }; } if (d && d.read_only) viewBanner(d); else if (d._status === 200 && st('abf_k_orig')) { st('abf_k_orig', null); st('abf_viewas', null); } return d; }).then(function (d) { if (d._status === 401) { why('me-401', d.reason); st('abf_k', null); showSignIn('This link is no longer active. Sign in to continue.'); } else if (d && d.role) { window.__bfRole = d.role; window.__bfPerms = d.perms || {}; try { if (window.dashRole) window.dashRole(); } catch (e) { } } }).catch(function () { });
    });
  }

  // "View as employee": an owner sees the app exactly as that person does, read-only, for one hour. Exit puts the owner's own sign-in back.
  function viewBanner(d) {
    if (document.getElementById('bf-viewas')) return;
    var b = document.createElement('div'); b.id = 'bf-viewas'; b.setAttribute('style', 'position:fixed;left:0;right:0;bottom:0;z-index:99999;background:#b8860b;color:#111;padding:10px 14px;font:600 14px system-ui;display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap');
    b.innerHTML = '<span>Viewing as ' + esc(d.name || d.email) + ' · read-only. Nothing can be changed or sent.</span><button type="button" id="bf-viewas-x" style="padding:6px 12px;border-radius:8px;border:0;font:inherit">Exit and go back to my own view</button>';
    document.body.appendChild(b);
    document.getElementById('bf-viewas-x').addEventListener('click', function () { var o = st('abf_k_orig'); if (o) { st('abf_k', o); } st('abf_k_orig', null); st('abf_viewas', null); location.reload(); });
  }
  function startViewAs(email) {
    saying('Opening their view…'); draw();
    api('view-as', 'POST', { email: email }).then(function (d) {
      if (d._status !== 200 || !d.token) { saying(d.error || 'Could not open their view.', true); return draw(); }
      st('abf_k_orig', tok()); st('abf_viewas', email); st('abf_k', d.token); location.href = location.origin + location.pathname + (/[?&]zz=1\b/.test(location.search) ? '?zz=1' : '');   /* practice view stays practice view */
    });
  }

  // The dashboard's "View as <name>" picker uses this: open that person's real read-only session (every page re-scoped), not just a re-labelled Summary.
  // Calls done(false) when it cannot (not a team manager, no unique match) so the dashboard falls back to its own light view.
  window.bfViewAsName = function (name, done) {
    var q = String(name || '').trim().toLowerCase(); if (!q) return done(false);
    api('users').then(function (u) {
      var ppl = (u && u._status === 200 && u.people) || [];
      var hit = ppl.filter(function (p) { return !p.disabled && String(p.name || '').trim().toLowerCase().split(/\s+/)[0] === q.split(/\s+/)[0]; });
      if (hit.length !== 1 || !hit[0].email) return done(false);
      startViewAs(hit[0].email);
    }).catch(function () { done(false); });
  };

  // ---------------- Team screen (Contacts > Internal Users) ----------------
  var PERM = { manage_logins: 'Manage the team', approve_money: 'Approve money', approve_draws: 'Approve draw invoices to send', create_invoices: 'Create invoices', edit_bills_pos: 'Edit bills and POs', edit_budget: 'Edit the budget', edit_schedule: 'Edit the schedule', schedule_meetings: 'Set up web meetings', view_invoices: 'See invoices', remove_records: 'Remove bills, POs and invoices (kept on file, an owner can restore)', publish_to_client: 'Send or approve things for the client', send_portal_invites: 'Send client portal invites (give a client access to their portal)', admin_cards: 'BuildFlowAI platform admin cards (not company money)' };
  var T = { el: null, data: null, editing: null, msg: '', msgBad: false, me: null, vis: null, visJob: '' };

  function jobsList() { try { return (window.dashJobs ? window.dashJobs() : []).filter(function (j) { return !/^zz-/.test(j.id); }); } catch (e) { return []; } }
  function saying(t, bad) { T.msg = t || ''; T.msgBad = !!bad; }

  function load() {
    return Promise.all([api('users'), api('me')]).then(function (r) { var u = r[0]; T.me = r[1]; var lim = ['coordinator', 'office', 'pm'].indexOf(T.me && T.me.role) >= 0; if (u._status !== 200 && lim) { T.data = { people: [], assignable: [], features: {}, limited: true }; T.err = ''; return; } if (u._status !== 200) { T.data = null; T.err = u.error || 'Not allowed.'; return; } T.data = u; T.err = ''; });
  }
  function roleLabel(role) { var a = (T.data && T.data.assignable || []).filter(function (x) { return x.role === role; })[0]; return a ? a.label : role; }
  function jobsText(p) { if (p.jobs === 'all') return 'All jobs'; var n = (p.jobs || []).length; return n ? n + (n === 1 ? ' job' : ' jobs') : 'No jobs yet'; }

  function listHtml() {
    var ppl = (T.data.people || []).slice().sort(function (a, b) { return (a.disabled ? 1 : 0) - (b.disabled ? 1 : 0) || String(a.name || a.email).localeCompare(String(b.name || b.email)); });
    var card = function (p, i) {
      return '<button type="button" class="pc' + (p.disabled ? ' off' : '') + '" data-ed="' + i + '"><b>' + esc(p.name || p.email) + '</b><span class="tag">' + esc(p.disabled ? 'Turned off' : (p.role_label || roleLabel(p.role))) + '</span><small>' + esc(p.email) + ' · ' + esc(jobsText(p)) + (p.trade ? ' · ' + esc(p.trade) : '') + '</small></button>';
    };
    var on = '', off = '', nOff = 0;
    ppl.forEach(function (p, i) { if (p.disabled) { off += card(p, i); nOff++; } else on += card(p, i); });
    return '<div class="pl">' + (on || '<p class="note">No one has a login yet. Add the first person.</p>') + '</div>' +
      (nOff ? '<details class="offs"><summary>Turned off (' + nOff + ')</summary><div class="pl">' + off + '</div></details>' : '');
  }

  function formHtml(p) {
    var isNew = !p.email, as = T.data.assignable || [], r = p.role || (as[0] && as[0].role) || 'field';
    var cur = as.filter(function (x) { return x.role === r; })[0] || {};
    var selfEdit = T.me && T.me.email && p.email && String(T.me.email).toLowerCase() === String(p.email).toLowerCase();
    var roleSel = '<select name="role"' + (selfEdit ? ' disabled' : '') + '>' + as.map(function (x) { return '<option value="' + esc(x.role) + '"' + (x.role === r ? ' selected' : '') + '>' + esc(x.label) + '</option>'; }).join('') + (as.some(function (x) { return x.role === r; }) ? '' : '<option value="' + esc(r) + '" selected>' + esc(p.role_label || r) + '</option>') + '</select>';
    var allJobs = p.jobs === 'all' || (isNew && (cur.all_jobs || !cur.sub));
    var js = jobsList(), picked = Array.isArray(p.jobs_dash) ? p.jobs_dash : (Array.isArray(p.jobs) ? p.jobs : []);   // jobs_dash: the same jobs under the dashboard's names, so a person saved under the portal's name still shows ticked
    var eff = p.effective_perms || cur.defaults || {};
    var perms = Object.keys(PERM).filter(function (k) { return k in eff || !isNew; }).map(function (k) { return '<label class="ck"><input type="checkbox" name="perm_' + k + '"' + (eff[k] ? ' checked' : '') + '><span>' + esc(PERM[k]) + '</span></label>'; }).join('');
    var audience = (cur.sub || r === 'sub') ? 'sub' : 'internal', fe = T.data.features || {};
    var feats = Object.keys(fe).filter(function (k) { return (fe[k].audiences || []).indexOf(audience) >= 0; }).map(function (k) {
      var on = p.features && k in p.features ? p.features[k] : fe[k].default !== false;
      return '<label class="ck"><input type="checkbox" name="feat_' + k + '"' + (on ? ' checked' : '') + '><span>' + esc(fe[k].label || k) + '</span></label>';
    }).join('');
    return '<form id="tm-f" data-new="' + (isNew ? 1 : 0) + '"><h2>' + (isNew ? 'Add a person' : esc(p.name || p.email)) + '</h2>' +
      '<label>Name<input type="text" name="name" value="' + esc(p.name || '') + '" autocomplete="off"></label>' +
      '<label>Email<input type="email" name="email" value="' + esc(p.email || '') + '"' + (isNew ? '' : ' readonly') + ' autocomplete="off" inputmode="email"></label>' +
      '<label>Title (shown in the app and in email signatures)<input type="text" name="title" value="' + esc(p.title || '') + '" placeholder="Business Development Manager" autocomplete="off"></label>' +
      '<label>Phone (for the signature)<input type="tel" name="phone" value="' + esc(p.phone || '') + '" placeholder="310.721.4437" autocomplete="off"></label>' +
      '<label>Role' + roleSel + '</label><div class="note" id="tm-rn">' + esc(cur.note || '') + (selfEdit ? ' You cannot change your own role, so nobody gets locked out. Another owner or Michael can change it.' : '') + '</div>' +
      '<label id="tm-tr"' + (r === 'sub' || cur.sub ? '' : ' hidden') + '>Trade<input type="text" name="trade" value="' + esc(p.trade || '') + '" placeholder="Framing, roofing…"></label>' +
      '<label id="tm-vi"' + (r === 'sub' || cur.sub ? '' : ' hidden') + '>Schedule ID (links them to their schedule items)<input type="text" name="vendor_id" value="' + esc(p.vendor_id || '') + '" placeholder="e.g. ace-framing" autocomplete="off"></label>' +
      '<label id="tm-vn"' + (r === 'sub' || cur.sub ? '' : ' hidden') + '>Name on the schedule (if different)<input type="text" name="vendor_names" value="' + esc((p.vendor_names || []).join(', ')) + '" placeholder="Ace Framing, Ace Framing LLC" autocomplete="off"></label>' +
      '<fieldset><legend>Jobs</legend><label class="ck"><input type="checkbox" name="alljobs"' + (allJobs ? ' checked' : '') + '><span>All jobs</span></label><div class="jb" id="tm-jb"' + (allJobs ? ' hidden' : '') + '>' +
      js.map(function (j) { return '<label class="ck"><input type="checkbox" name="job" value="' + esc(j.id) + '"' + (picked.indexOf(j.id) >= 0 ? ' checked' : '') + '><span>' + esc(j.name) + '</span></label>'; }).join('') + '</div></fieldset>' +
      (perms ? '<fieldset><legend>What they can do</legend>' + perms + '</fieldset>' : '') +
      (feats ? '<fieldset><legend>What they can see</legend>' + feats + '</fieldset>' : '') +
      '<label class="ck"><input type="checkbox" name="invite"><span>Send a sign-in email now' + (T.data.mail ? '' : ' (email is not set up yet)') + '</span></label>' +
      '<div class="note">Nothing is emailed unless this is ticked. They can sign in later with Google or an emailed link.</div>' +
      '<div class="bar"><button type="submit" class="go">' + (isNew ? 'Add person' : 'Save') + '</button><button type="button" data-x="cancel">Cancel</button>' +
      (!isNew && !selfEdit && !p.disabled && T.data.can_view_as && p.role !== 'admin' ? '<button type="button" data-x="viewas" data-email="' + esc(p.email) + '">View the app as ' + esc((p.name || p.email).split(' ')[0]) + ' (read-only)</button>' : '') + (!isNew && !selfEdit ? (p.disabled ? '<button type="button" data-x="on">Turn login back on</button>' : '<button type="button" data-x="off">Turn off login</button>') : '') + '</div><div class="msg' + (T.msgBad ? ' bad' : '') + '">' + esc(T.msg) + '</div></form>';
  }

  function visHtml() {
    var js = jobsList(); if (!js.length) return '';
    var h = '<hr><h2>What clients see</h2><p class="note">Per job: switch off anything a client should not see in their portal. The portal reads these settings.</p><label>Job<select id="tm-vj"><option value="">Pick a job…</option>' + js.map(function (j) { return '<option value="' + esc(j.id) + '"' + (T.visJob === j.id ? ' selected' : '') + '>' + esc(j.name) + '</option>'; }).join('') + '</select></label>';
    if (T.visJob) { var vj = js.filter(function (j) { return j.id === T.visJob; })[0]; if (vj) h += '<div class="bar" style="margin-top:8px"><button type="button" data-bfview="' + esc(vj.name) + '">View as client</button></div><div class="msg" id="tm-pv" role="status"></div>'; }
    if (T.vis && T.visJob) {
      h += '<div class="jb" style="margin-top:8px">' + Object.keys(T.vis.catalog || {}).map(function (k) { if ((T.vis.types || {})[k] === 'days') { var cur = parseInt(T.vis.client_features[k], 10) || 0, opts = [[0, 'Full schedule'], [30, 'Next 1 month']]; if (cur && cur !== 30) opts.push([cur, 'Next ' + cur + ' days (current)']); return '<label class="ck"><span>' + esc(T.vis.catalog[k]) + '</span><select data-vk="' + esc(k) + '"' + (T.data && T.data.limited ? ' disabled' : '') + '>' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === cur ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>'; } return '<label class="ck"><input type="checkbox" data-vk="' + esc(k) + '"' + (T.data && T.data.limited ? ' disabled' : '') + (T.vis.client_features[k] ? ' checked' : '') + '><span>' + esc(T.vis.catalog[k]) + '</span></label>'; }).join('') + '</div><div class="msg' + (T.visBad ? ' bad' : ' ok') + '">' + esc(T.visMsg || '') + '</div>';
      h += threadHtml();
    }
    return h;
  }


  // ---------------- Client and company contacts (Add / Edit / Remove) ----------------
  var C = { list: null, q: '', editing: null, msg: '', bad: false, loading: false, all: false };
  var CROLES = [['client', 'Client'], ['sub', 'Subcontractor'], ['vendor', 'Vendor'], ['designer', 'Designer'], ['staff', 'Staff'], ['other', 'Other']];
  function fapi(path, method, body) {
    return fetch('https://kdb-finance.mekovacs22.workers.dev/api/' + path, { method: method || 'GET', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { d._status = r.status; return d; }); }).catch(function () { return { _status: 0, error: 'Could not reach BuildFlowAI.' }; });
  }
  function loadContacts() {
    if (C.loading) return; C.loading = true;
    fapi('contacts?q=' + encodeURIComponent(C.q || '')).then(function (d) { C.loading = false; if (d._status !== 200 || !d.contacts) { C.list = []; C.err = d.error || 'Not allowed.'; } else { C.list = d.contacts; C.err = ''; } draw(); });
  }
  function contactsHtml() {
    if (C.list === null) { loadContacts(); return '<hr><h2>Contacts</h2><p class="note">Loading…</p>'; }
    if (C.err) return '<hr><h2>Contacts</h2><p class="note">' + esc(C.err) + '</p>';
    var msg = C.msg ? '<div class="msg' + (C.bad ? ' bad' : ' ok') + '">' + esc(C.msg) + '</div>' : '';
    if (C.editing) {
      var c = C.editing, opts = CROLES.map(function (r) { return '<option value="' + r[0] + '"' + ((c.role || 'client') === r[0] ? ' selected' : '') + '>' + r[1] + '</option>'; }).join('');
      return '<hr><h2>' + (c.id || c.email ? 'Edit contact' : 'Add contact') + '</h2><form data-cform><input type="hidden" name="id" value="' + esc(c.id || '') + '">' +
        '<label>Name<input name="name" required value="' + esc(c.name || '') + '"></label><label>Email<input name="email" type="email" value="' + esc(c.email || '') + '"></label>' +
        '<label>Phone<input name="phone" value="' + esc(c.phone || '') + '"></label><label>Mailing address<input name="address" value="' + esc(c.address || '') + '" placeholder="Where mail goes (not the job site)"></label>' +
        '<label>Role<select name="role">' + opts + '</select></label><label>Company<input name="company" value="' + esc(c.company || '') + '"></label>' +
        '<p class="note">Saving never sends anything to this person.</p><div class="bar"><button type="submit" class="go">Save</button><button type="button" data-cx="cancel">Cancel</button></div></form>' + msg;
    }
    var rows = C.list.map(function (c, i) {
      return '<div class="jb"><b>' + esc(c.name || c.email) + '</b> <span class="note">' + esc((CROLES.filter(function (r) { return r[0] === c.role; })[0] || ['', 'Contact'])[1]) + (c.company ? ' · ' + esc(c.company) : '') + '</span><br>' +
        '<span class="note">' + [c.email, c.phone, c.address ? 'Mailing: ' + c.address : ''].filter(Boolean).map(esc).join(' · ') + (!c.email ? ' · no email' : '') + '</span>' +
        '<div class="bar" style="margin-top:6px"><button type="button" data-cx="edit" data-i="' + i + '">Edit</button><button type="button" data-cx="remove" data-i="' + i + '">Remove</button></div></div>';
    }).join('') || '<p class="note">No matches.</p>';
    return '<hr><h2>Contacts</h2><p class="note">Clients, subs, vendors and staff. Remove keeps the person on record but hides them.</p>' +
      '<div class="bar"><input id="cx-q" placeholder="Search name, email or company" value="' + esc(C.q) + '"><button type="button" data-cx="search">Search</button><button type="button" class="go" data-cx="add">Add contact</button></div>' + msg + rows;
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-cx]') : null; if (!b || !T.el || !T.el.contains(b)) return; e.preventDefault();
    var a = b.getAttribute('data-cx'), i = +b.getAttribute('data-i'); C.msg = '';
    if (a === 'add') C.editing = { role: 'client' };
    else if (a === 'cancel') C.editing = null;
    else if (a === 'edit') C.editing = Object.assign({}, C.list[i]);
    else if (a === 'search') { var qi = document.getElementById('cx-q'); C.q = qi ? qi.value.trim() : ''; C.list = null; }
    else if (a === 'remove') {
      var c = C.list[i]; if (!c || !window.confirm('Remove ' + (c.name || c.email) + '? They stay on record but are hidden from lookups and sends.')) return;
      fapi('contacts/save', 'POST', { id: c.id || undefined, name: c.name, email: c.email, superseded: true, superseded_note: 'Removed in the app' }).then(function (d) { C.msg = d.ok ? 'Removed. Still on record.' : (d.error || 'Could not remove.'); C.bad = !d.ok; C.list = null; draw(); }); return;
    }
    draw();
  });
  document.addEventListener('submit', function (e) {
    var f = e.target; if (!f || !f.hasAttribute || !f.hasAttribute('data-cform')) return; e.preventDefault();
    var fd = new FormData(f), g = function (n) { return String(fd.get(n) || '').trim(); };
    var body = { id: g('id') || undefined, name: g('name'), email: g('email').toLowerCase(), phone: g('phone'), address: g('address'), role: g('role'), company: g('company'), source: 'app' };
    if (!body.name) { C.msg = 'Type a name.'; C.bad = true; return draw(); }
    fapi('contacts/save', 'POST', body).then(function (d) { if (d.ok) { C.editing = null; C.msg = 'Saved. Nothing was sent to this person.'; C.bad = false; C.list = null; } else { C.msg = d.error || 'Could not save.'; C.bad = true; } draw(); });
  });

  function privHtml() {
    if (!T.data || T.data.limited || !T.data.can_view_as) return '';
    var on = !!(T.data.ask_privacy && T.data.ask_privacy.enabled);
    return '<h2 style="margin-top:14px">Ask BF privacy</h2><p class="note">' + (on ? 'ON: each person reads only their own Ask BF chats, owners included. What Ask BF changes still shows in the shared activity log.' : 'OFF: owners can read everyone’s Ask BF chats.') + '</p><div class="bar"><button type="button" data-x="askpriv">' + (on ? 'Turn privacy off' : 'Turn privacy on') + '</button></div>';
  }
  function setAskPrivacy(on) {
    saying('Saving…'); draw();
    api('rights', 'POST', { ask_private: on }).then(function (d) {
      if (d._status !== 200 || d.error) { saying(d.error || 'Could not save.', true); return draw(); }
      T.data.ask_privacy = d.ask_privacy; saying(on ? 'Ask BF chats are now private to each person.' : 'Ask BF privacy is off.'); draw();
    });
  }
  function draw() {
    var el = T.el; if (!el || !document.body.contains(el)) return;
    if (!T.data) return;   // keep the plain list the dashboard drew
    var me = T.me || {};
    el.innerHTML = '<div class="tm"><div class="row"><div class="me"><span class="who">Signed in as ' + esc(me.name || me.email || 'you') + (me.label ? ' · ' + esc(me.label) : '') + '</span>' + (/^bf_/.test(tok()) ? '<button type="button" data-x="out">Sign out</button>' : '') + '</div>' +
      (T.editing || T.data.limited ? '' : '<button type="button" class="go" data-x="add">Add person</button>') + '</div>' +
      (T.data.limited ? '<p class="note">You can look at what clients see and the contacts. Only an owner changes the client switches or the team.</p>' : '') +
      (T.editing ? formHtml(T.editing) : (T.data.limited ? '' : listHtml()) + (T.msg ? '<div class="msg' + (T.msgBad ? ' bad' : ' ok') + '">' + esc(T.msg) + '</div>' : '')) + (T.editing ? '' : privHtml() + visHtml() + contactsHtml()) + '</div>';
  }

  function submit(f) {
    var fd = new FormData(f), get = function (n) { return String(fd.get(n) || '').trim(); };
    var email = get('email').toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { saying('Type a valid email.', true); return draw(); }
    var p = T.editing || {}, roleEl = f.elements.role, role = roleEl.disabled ? p.role : roleEl.value;
    var body = { email: email, name: get('name'), title: get('title'), phone: get('phone'), role: role, trade: get('trade'), vendor_id: get('vendor_id'), vendor_names: get('vendor_names').split(',').map(function (x) { return x.trim(); }).filter(Boolean) };
    body.jobs = f.elements.alljobs.checked ? 'all' : Array.prototype.filter.call(f.querySelectorAll('input[name=job]'), function (c) { return c.checked; }).map(function (c) { return c.value; });
    var perms = {}, feats = {};
    Array.prototype.forEach.call(f.elements, function (e) { if (/^perm_/.test(e.name)) perms[e.name.slice(5)] = e.checked; if (/^feat_/.test(e.name)) feats[e.name.slice(5)] = e.checked; });
    body.perms = perms; body.features = feats;
    if (f.elements.invite.checked) { body.invite = true; body.return_to = location.origin + location.pathname; }
    saying('Saving…'); draw();
    api('users', 'POST', body).then(function (d) {
      if (d._status !== 200 || d.error) { saying(d.error || 'Could not save.', true); return draw(); }
      T.editing = null; saying('Saved.' + (d.invited ? ' Sign-in email sent.' : '')); return load().then(draw);
    });
  }

  function onClick(e) {
    var t = e.target.closest('[data-ed],[data-x]'); if (!t) return;
    var x = t.getAttribute('data-x');
    if (t.hasAttribute('data-ed')) { T.editing = T.data.people[+t.getAttribute('data-ed')] || null; var sorted = (T.data.people || []).slice().sort(function (a, b) { return (a.disabled ? 1 : 0) - (b.disabled ? 1 : 0) || String(a.name || a.email).localeCompare(String(b.name || b.email)); }); T.editing = sorted[+t.getAttribute('data-ed')]; saying(''); return draw(); }
    if (x === 'reply') {
      var ta = document.getElementById('tm-rt'), txt = ta ? ta.value.trim() : ''; if (!txt) { T.replyMsg = 'Write a reply first.'; T.replyBad = true; return draw(); }
      T.replyMsg = 'Sending…'; T.replyBad = false; draw();
      return papi('reply', 'POST', { job: T.portalJob, text: txt }).then(function (d) { T.replyBad = d._status !== 200 || !!d.error; T.replyMsg = T.replyBad ? (d.error || 'Could not send.') : 'Sent. The client sees it in their portal.'; return T.replyBad ? draw() : loadThread(); });
    }
    if (x === 'preview') {
      var w = isIOS() ? null : window.open('', '_blank'); T.replyMsg = 'Opening…'; T.replyBad = false;
      return papi('preview', 'POST', { job: T.portalJob, name: '' }).then(function (d) { if (d.url) { if (w) w.location = d.url; else openCard(d.url, 'Client view ready'); T.replyMsg = 'Opened a read-only view of what the client sees.'; } else { if (w) w.close(); T.replyBad = true; T.replyMsg = d.error || 'Could not open the preview.'; } draw(); });
    }
    if (x === 'viewas') return startViewAs(t.getAttribute('data-email'));
    if (x === 'askpriv') return setAskPrivacy(!(T.data.ask_privacy && T.data.ask_privacy.enabled));
    if (x === 'out') return window.bfSignOut();
    if (x === 'add') { T.editing = {}; saying(''); return draw(); }
    if (x === 'cancel') { T.editing = null; saying(''); return draw(); }
    if (x === 'off') {   // two taps instead of a browser pop-up
      if (t.getAttribute('data-sure') !== '1') { t.setAttribute('data-sure', '1'); t.textContent = 'Tap again to turn off'; return; }
      return api('users', 'DELETE', { email: T.editing.email }).then(function (d) { if (d._status !== 200 || d.error) { saying(d.error || 'Could not turn off.', true); return draw(); } T.editing = null; saying('Login turned off. History is kept. Reassign their open to-dos and schedule items.'); return load().then(draw); });
    }
    if (x === 'on') { return api('users', 'POST', { email: T.editing.email, disabled: false }).then(function (d) { if (d._status !== 200 || d.error) { saying(d.error || 'Could not turn on.', true); return draw(); } T.editing = null; saying('Login is back on.'); return load().then(draw); }); }
  }
  function onChange(e) {
    var t = e.target;
    if (t.name === 'alljobs') { var jb = document.getElementById('tm-jb'); if (jb) jb.hidden = t.checked; }
    if (t.name === 'role' && T.editing) { var cur = (T.data.assignable || []).filter(function (a) { return a.role === t.value; })[0] || {}; var n = document.getElementById('tm-rn'); if (n) n.textContent = cur.note || ''; var tr = document.getElementById('tm-tr'); if (tr) tr.hidden = !(cur.sub || t.value === 'sub'); var aj = document.querySelector('#tm-f input[name=alljobs]'); if (aj && cur.all_jobs) { aj.checked = true; document.getElementById('tm-jb').hidden = true; } }
    if (t.id === 'tm-vj') { T.visJob = t.value; T.vis = null; T.visMsg = ''; T.thread = null; T.replyMsg = ''; if (!t.value) return draw(); loadThread(); api('visibility?job=' + encodeURIComponent(t.value)).then(function (d) { if (d._status === 200) T.vis = d; else { T.visMsg = d.error || 'Could not load.'; T.visBad = true; } draw(); }); }
    if (t.hasAttribute && t.hasAttribute('data-vk')) {
      var cf = {}; Array.prototype.forEach.call(document.querySelectorAll('[data-vk]'), function (c) { cf[c.getAttribute('data-vk')] = c.tagName === 'SELECT' ? parseInt(c.value, 10) || 0 : c.checked; });
      api('visibility', 'POST', { job: T.visJob, client_features: cf }).then(function (d) { T.visBad = d._status !== 200 || !!d.error; T.visMsg = T.visBad ? (d.error || 'Could not save.') : 'Saved.'; if (!T.visBad && T.vis) T.vis.client_features = cf; draw(); });
    }
  }

  window.teamMount = function (el) {
    injectCss(); T.el = el; if (!el._tm) { el._tm = 1; el.addEventListener('click', onClick); el.addEventListener('change', onChange); el.addEventListener('submit', function (e) { e.preventDefault(); submit(e.target); }); }
    if (!tok()) return;
    load().then(draw).catch(function () { });
  };
})();
