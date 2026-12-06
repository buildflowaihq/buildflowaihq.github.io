/* BuildFlowAI phone shell. A thumb-friendly frame around the existing screens: job picker + Ask BF mic on top,
   Home / Schedule / + / Daily Logs / More on the bottom. It reuses the app's own screens and Ask BF paths; it builds none of them again.
   Menu names and order come from the app (window.dashNav), never from this file, so every client gets its own menu.
   OFF by default. Turned on per device with ?ps=1 (off with ?ps=0) or the "Phone view" switch under More > Settings,
   or company-wide by phone-shell.json ({"enabled":true,"who":[]}). `who` limits it to named people while it is being tested. */
(function () {
  'use strict';
  var KEY = 'bf-ps', on = false, built = false, cfg = { enabled: false, who: [] }, sheet = '', more = '';
  var $ = function (id) { return document.getElementById(id); };
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var qs = location.search.match(/[?&]ps=([01])/); if (qs) store(KEY, qs[1]);

  function narrow() { return window.innerWidth <= 720; }
  function me() { return String(window.__bfMe || '').toLowerCase(); }
  function wanted() {
    var o = store(KEY); if (o === '0') return false; if (o === '1') return true;
    if (!cfg.enabled) return false;
    return !cfg.who || !cfg.who.length || cfg.who.map(function (w) { return String(w).toLowerCase(); }).indexOf(me()) >= 0;
  }
  function jobs() { try { return (window.dashJobs && window.dashJobs()) || []; } catch (e) { return []; } }
  function curJob() { try { return window.dashJob ? window.dashJob() : 'all'; } catch (e) { return 'all'; } }
  function jobName() { var c = curJob(), j = jobs().filter(function (x) { return x.id === c; })[0]; return j ? j.name : 'All jobs'; }
  function tab(t) { if (window.showTab) window.showTab(t); }
  function dashTo(pg) { closeAll(); tab('dash'); var n = 0, t = setInterval(function () { n++; if (window.dashGoPage) { clearInterval(t); window.dashGoPage(pg); sync(); } else if (n > 40) clearInterval(t); }, 150); }
  function say(text) { closeAll(); tab('chat'); if (window.chatDraft) window.chatDraft(text); sync(); }
  function click(id) { var b = $(id); if (b) b.click(); }
  function jn() { var c = curJob(); return c === 'all' ? '' : jobName(); }
  function onJob(prefix, mid) { var j = jn(); return prefix + (j ? mid + j : '') + ': '; }

  var CSS = '' +
    'body.ps-on .app>.top,body.ps-on .dk-fabw,body.ps-on .dash .dk-mnav .dk-seg,body.ps-on .dash .dk-mnav .dk-mjob,body.ps-on .dash .dk-mnav .dk-menu{display:none!important}' +
    'body.ps-on .app{height:calc(var(--app-h,100dvh) - 66px - env(safe-area-inset-bottom,0px));padding-top:max(8px,env(safe-area-inset-top))}' +
    '#psTop{display:none}#psBar{display:none}' +
    'body.ps-on #psTop{display:flex;align-items:center;gap:8px;padding:2px 0 10px;flex:none}' +
    '#psTop .ps-job{flex:1;min-width:0;display:flex;align-items:center;gap:8px;min-height:48px;padding:0 14px;border-radius:14px;border:1px solid var(--line,#33373D);background:var(--card,#1F2226);color:var(--ink,#F1EEE6);font:inherit;font-weight:600;font-size:16px;text-align:left;cursor:pointer}' +
    '#psTop .ps-job span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '#psTop .ps-mic{flex:none;width:48px;height:48px;border-radius:14px;border:0;background:var(--accent,#B4EE3A);color:#15180F;display:flex;align-items:center;justify-content:center;cursor:pointer}' +
    'body.ps-on #psBar{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));position:fixed;left:0;right:0;bottom:0;z-index:60;height:calc(66px + env(safe-area-inset-bottom,0px));padding:0 6px env(safe-area-inset-bottom,0px);background:#1A1C20;border-top:1px solid #2A2E33;align-items:center}' +
    '#psBar button{background:none;border:0;color:#A9A79F;min-height:56px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font:inherit;font-size:12px;font-weight:600;cursor:pointer}' +
    '#psBar button.on{color:var(--accent,#B4EE3A)}#psBar svg{width:24px;height:24px}' +
    '#psBar .ps-plus{margin-top:-26px;width:64px;height:64px;min-height:0;justify-self:center;border-radius:50%;background:var(--accent,#B4EE3A);color:#15180F;border:5px solid #16181B;box-shadow:0 6px 18px rgba(0,0,0,.5)}' +
    '#psBar .ps-plus svg{width:30px;height:30px}' +
    '#psSheet{position:fixed;inset:0;z-index:70;display:none}#psSheet.open{display:block}' +
    '#psSheet .ps-bg{position:absolute;inset:0;background:rgba(0,0,0,.6)}' +
    '#psSheet .ps-pn{position:absolute;left:0;right:0;bottom:0;max-height:82vh;overflow-y:auto;background:#1F2226;color:#F1EEE6;border-radius:24px 24px 0 0;border-top:1px solid #33373D;padding:14px 16px calc(24px + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:8px}' +
    '#psSheet h3{margin:4px 0 2px;font-size:17px}' +
    '#psSheet .ps-row{min-height:56px;flex:none;background:#262A2F;border:1px solid #33373D;border-radius:14px;color:#F1EEE6;display:flex;align-items:center;gap:14px;padding:0 16px;text-align:left;font:inherit;font-size:16px;font-weight:600;cursor:pointer}' +
    '#psSheet .ps-row small{display:block;font-weight:400;color:#A9A79F;font-size:12px;margin-top:1px}' +
    '#psSheet .ps-row .ps-t{flex:1;min-width:0}#psSheet .ps-row .ps-ch{color:#A9A79F;font-size:20px}' +
    '#psSheet .ps-row svg{width:24px;height:24px;flex:none;stroke:var(--accent,#B4EE3A)}' +
    '#psSheet .ps-note{color:#A9A79F;font-size:13px;margin:2px 2px 0}' +
    '#psSheet .ps-sw{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:56px;padding:0 16px;border:1px solid #33373D;border-radius:14px;background:#262A2F;font-size:16px;font-weight:600}' +
    '#psSheet .ps-sw input{width:28px;height:28px}' +
    '#psSheet.full .ps-pn{top:0;max-height:none;border-radius:0;padding-top:calc(14px + env(safe-area-inset-top,0px))}';
  var IC = {
    home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', sched: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', logs: 'M6 3h9l4 4v14H6zM9 12h7M9 16h7', more: 'M4 7h16M4 12h16M4 17h16',
    mic: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4', plus: 'M12 5v14M5 12h14', cam: 'M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
    todo: 'M5 4h14v16H5zM9 12l2.5 2.5L16 9', bill: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', po: 'M7 3h8l4 4v14H7zM11 12h5M11 16h5', co: 'M7 3h8l4 4v14H7zM10 13h6M10 17h4M13 9v-5',
    file: 'M4 6h6l2 2h8v11H4z', msg: 'M4 5h16v11H9l-5 4z', dot: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', idea: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z', rec: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v3M12 18v3M3 12h3M18 12h3'
  };
  var svg = function (k) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + IC[k] + '"/></svg>'; };

  function build() {
    if (built) return; built = true;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    var app = document.querySelector('.app'); if (!app) return;
    var top = document.createElement('div'); top.id = 'psTop';
    top.innerHTML = '<button type="button" class="ps-job" id="psJob" aria-label="Pick a job"><span id="psJobName">All jobs</span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button><button type="button" class="ps-mic" id="psMic" aria-label="Ask BF, talk">' + svg('mic') + '</button>';
    app.insertBefore(top, app.firstChild);
    var bar = document.createElement('nav'); bar.id = 'psBar'; bar.setAttribute('aria-label', 'Main');
    bar.innerHTML = [['home', 'Home'], ['sched', 'Schedule'], ['+', ''], ['logs', 'Daily Logs'], ['more', 'More']].map(function (x) {
      return x[0] === '+' ? '<button type="button" class="ps-plus" data-ps="add" aria-label="Quick add">' + svg('plus') + '</button>' : '<button type="button" data-ps="' + x[0] + '">' + svg(x[0]) + x[1] + '</button>';
    }).join('');
    document.body.appendChild(bar);
    var sh = document.createElement('div'); sh.id = 'psSheet'; sh.innerHTML = '<div class="ps-bg" data-ps="close"></div><div class="ps-pn" role="dialog" aria-modal="true" id="psPn"></div>'; document.body.appendChild(sh);
    document.addEventListener('click', onClick, true);
    window.addEventListener('resize', apply);
    setInterval(sync, 1000);
  }
  function closeAll() { sheet = ''; more = ''; var s = $('psSheet'); if (s) { s.classList.remove('open'); s.classList.remove('full'); } }
  function openSheet(kind, full) { sheet = kind; var s = $('psSheet'); render(); s.classList.toggle('full', !!full); s.classList.add('open'); }
  var row = function (ic, t, sub, act) { return '<button type="button" class="ps-row" data-ps-act="' + esc(act) + '">' + svg(ic) + '<span class="ps-t">' + esc(t) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span></button>'; };
  var nav = function (t, sub, act) { return '<button type="button" class="ps-row" data-ps-act="' + esc(act) + '"><span class="ps-t">' + esc(t) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span><span class="ps-ch">›</span></button>'; };

  function render() {
    var h = '', j = jn();
    if (sheet === 'add') {
      h = '<h3>Add to ' + esc(j || 'a job') + '</h3>' +
        row('cam', 'Photo', 'Or say: "photo of the north wall"', 'photo') +
        row('logs', 'Daily log', 'Or say: "log: framing done today"', 'say:' + onJob('Add a daily log', ' to ')) +
        row('todo', 'To-do', 'Or say: "to-do for Tony, order windows"', 'say:Remind me to ') +
        row('sched', 'Schedule item', 'Or say: "add inspection Tuesday 1 PM"', 'say:' + onJob('Add to the schedule', ' on ')) +
        row('bill', 'Record a bill', 'Snap the receipt, we read it', 'say:' + onJob('Record a bill', ' on ')) +
        row('po', 'Issue a PO', 'Or say: "PO to Test Framing, $12,000"', 'say:' + onJob('PO', ' on ')) +
        row('co', 'Change order', 'Or say: "CO for the client: add fireplace"', 'say:' + onJob('Change order', ' on ')) +
        row('file', 'File or document', 'Or say: "file this under contracts"', 'photo') +
        row('msg', 'Message', 'Or say: "message Jaime, tile is Monday"', 'pg:msgs') +
        row('rec', 'Record a meeting', 'Saved to the job folder', 'rec') +
        row('mic', 'Ask BF (voice)', 'Say anything, it files it', 'mic');
    } else if (sheet === 'job') {
      h = '<h3>Pick a job</h3>' + row('dot', 'All jobs', '', 'job:all') + jobs().map(function (x) { return row('dot', x.name, x.presale ? 'Pre-sale' : '', 'job:' + x.id); }).join('');
    } else if (sheet === 'more') {
      if (!more) {
        var groups = (window.dashNav && window.dashNav()) || [];
        h = '<h3>More</h3>' + row('todo', 'To-do list', 'BuildFlowAI to-dos, assign to the team', 'todo') + row('mic', 'Ask BF', 'Chat, talk, send photos', 'chat') +
          groups.map(function (g) { return nav(g.name, g.pages.map(function (p) { return p.label; }).join(', '), 'grp:' + g.name); }).join('') +
          row('idea', 'Suggest an idea', 'Type it or say it', 'idea') + row('gear', 'Settings', 'Phone view switch, more', 'settings') +
          '<p class="ps-note">Same names and order as the desktop menu.</p>';
      } else if (more === 'settings') {
        h = '<h3>Settings</h3><label class="ps-sw">Phone view (this device)<input type="checkbox" id="psSw"' + (store(KEY) === '0' ? '' : ' checked') + '></label><p class="ps-note">Turn off to go back to the old phone layout on this device. Takes effect right away.</p>';
      } else {
        var g = ((window.dashNav && window.dashNav()) || []).filter(function (x) { return x.name === more; })[0];
        h = '<h3>' + esc(more) + '</h3>' + (g ? g.pages.map(function (p) { return nav(p.label, '', 'pg:' + p.id); }).join('') : '') + '<button type="button" class="ps-row" data-ps-act="back"><span class="ps-t">‹ Back to More</span></button>';
      }
    }
    $('psPn').innerHTML = h;
  }

  function act(a) {
    var m;
    if (a === 'photo') { closeAll(); tab('chat'); setTimeout(function () { click('plus'); }, 150); }
    else if (a === 'rec') { closeAll(); tab('chat'); setTimeout(function () { click('mic'); }, 150); }
    else if (a === 'mic') { closeAll(); tab('chat'); setTimeout(function () { click('mic'); }, 150); }
    else if (a === 'chat') { closeAll(); tab('chat'); }
    else if (a === 'todo') { closeAll(); tab('todo'); }
    else if (a === 'idea') { closeAll(); tab('chat'); setTimeout(function () { click('ideaBtn'); click('ideaCard'); }, 200); }
    else if (a === 'settings') { more = 'settings'; render(); }
    else if (a === 'back') { more = ''; render(); }
    else if ((m = a.match(/^say:([\s\S]*)$/))) say(m[1]);
    else if ((m = a.match(/^pg:(.+)$/))) dashTo(m[1]);
    else if ((m = a.match(/^grp:(.+)$/))) { more = m[1]; render(); }
    else if ((m = a.match(/^job:(.+)$/))) { closeAll(); if (window.dashSetJob) window.dashSetJob(m[1] === 'all' ? '' : m[1]); sync(); }
  }
  function onClick(e) {
    var t = e.target; if (!t.closest) return;
    var b = t.closest('[data-ps-act]'); if (b) { e.preventDefault(); e.stopPropagation(); act(b.getAttribute('data-ps-act')); return; }
    if (t.id === 'psSw') { store(KEY, t.checked ? '1' : '0'); setTimeout(apply, 50); return; }
    if (t.closest('#psJob')) { e.preventDefault(); openSheet('job'); return; }
    if (t.closest('#psMic')) { e.preventDefault(); act('mic'); return; }
    b = t.closest('[data-ps]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    var k = b.getAttribute('data-ps');
    if (k === 'close') closeAll();
    else if (k === 'add') openSheet('add');
    else if (k === 'more') { more = ''; openSheet('more', true); }
    else if (k === 'home') dashTo('summary');
    else if (k === 'sched') dashTo('sched');
    else if (k === 'logs') dashTo('logs');
  }
  function sync() {
    if (!on) return;
    var n = $('psJobName'); if (n) n.textContent = jobName();
    var cp = ''; try { cp = window.dashPage ? window.dashPage() : ''; } catch (e) { }
    var dashShown = $('dash') && !$('dash').hidden, key = !dashShown || sheet ? '' : ({ summary: 'home', sched: 'sched', logs: 'logs' })[cp] || '';
    var bs = document.querySelectorAll('#psBar [data-ps]'); for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i].getAttribute('data-ps') === key || (sheet === 'more' && bs[i].getAttribute('data-ps') === 'more'));
  }
  function apply() {
    var want = narrow() && wanted();
    if (want && !built) build();
    on = want && built; document.body.classList.toggle('ps-on', on);
    if (!on) closeAll(); else sync();
  }
  function start() {
    fetch('phone-shell.json?v=' + Date.now()).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j) cfg = j; }).catch(function () { }).then(function () {
      apply(); var n = 0, t = setInterval(function () { apply(); if (++n > 30) clearInterval(t); }, 500);   // the person's name arrives a moment after load
    });
  }
  window.bfPhoneShell = { apply: apply, enabled: function () { return on; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
