/* BuildFlowAI job budget health + subs paid vs owed: one card at the top of a job's Dash home.
   window.BFBudgetCard.mount(el, {api, key, job:{id,name}}). Reads the finance worker's job rollup (rollup.health, rollup.subs, rollup.report).
   The worker decides who sees real numbers: report "admin_preview" or "live" shows the card, "coming_soon" shows a plain Coming soon card, any error shows nothing.
   Nothing client-specific here (names and numbers come from the worker). Phone first: one column, big tap targets, no sideways scroll. */
(function () {
  'use strict';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var money = function (v) { var n = Math.round((Number(v) || 0) * 100) / 100; return (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 }); };
  var money2 = function (v) { var n = Math.round((Number(v) || 0) * 100) / 100; return (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var fdate = function (s) { var m = String(s || '').match(/^(\d{4})-(\d\d)-(\d\d)/); return m ? new Date(+m[1], m[2] - 1, +m[3]).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''; };
  var plain = function (t) { return /current software|^default$|^uncategor/i.test(String(t || '')) ? 'Uncoded' : t; };
  var CSS = '.bbc{margin-bottom:20px;border:1.5px solid #FFC21A;border-radius:16px;padding:14px 14px 12px;background:linear-gradient(180deg,rgba(255,194,26,.10),transparent 80px),var(--card,#1c1c1a);max-width:100%;overflow-wrap:anywhere}' +
    '.bbc *{box-sizing:border-box}.bbc h2{margin:0;font-size:16px}.bbc .bh{display:flex;align-items:center;gap:8px;justify-content:space-between;flex-wrap:wrap}.bbc .mi{display:inline-block;width:20px;height:20px;line-height:20px;text-align:center;border-radius:50%;background:#FFC21A;color:#1A1300;font-size:13px;font-weight:700;margin-right:6px}' +
    '.bbc .pill{display:inline-block;padding:4px 12px;border-radius:999px;font-weight:700;font-size:13px;border:1px solid transparent}.bbc .pill.on{background:#1f6b3b;color:#d9f7e4}.bbc .pill.under{background:#1f6b3b;color:#d9f7e4}.bbc .pill.watch{background:#FFC21A;color:#1A1300}.bbc .pill.over{background:#b3372b;color:#fff}.bbc .pill.none{background:#444;color:#ddd}' +
    '.bbc .hl{margin:8px 0 10px;font-size:14px;line-height:1.4}.bbc .grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:0 0 10px}.bbc .grid div{background:rgba(255,255,255,.04);border-radius:10px;padding:8px 10px}.bbc small{display:block;color:var(--muted,#A9A79F);font-size:12px}.bbc .grid b{font-size:17px}' +
    '.bbc .bar{height:8px;border-radius:5px;background:rgba(255,255,255,.1);position:relative;margin:2px 0 4px;overflow:hidden}.bbc .bar i{position:absolute;left:0;top:0;bottom:0;background:#FFC21A;border-radius:5px}.bbc .bar i.c{background:rgba(255,194,26,.35)}' +
    '.bbc h3{margin:14px 0 6px;font-size:14px;color:#FFD35C}.bbc ul{list-style:none;margin:0;padding:0}.bbc li.r{border-top:1px solid rgba(255,194,26,.3);padding:10px 0}.bbc .rt{display:flex;gap:8px;justify-content:space-between;align-items:flex-start;cursor:pointer;min-height:40px}' +
    '.bbc .amt{font-weight:700;color:#FFD35C;white-space:nowrap}.bbc .amt.neg{color:#ff9f7a}.bbc .amt.ok{color:#8fe0a8}.bbc .dt{display:none;margin-top:6px;font-size:13px;color:var(--muted,#A9A79F)}.bbc li.open .dt{display:block}' +
    '.bbc .tag{display:inline-block;font-size:11px;border-radius:6px;padding:1px 6px;margin-right:6px;background:rgba(255,255,255,.1);vertical-align:1px}.bbc .tag.price{background:#b3372b;color:#fff}.bbc .tag.co{background:#3a4a7a;color:#fff}.bbc .tag.sav{background:#1f6b3b;color:#d9f7e4}' +
    '.bbc button.go{width:auto;min-width:max-content;white-space:nowrap;display:inline-block;background:none;border:0;color:#FFD35C;padding:8px 0;font-size:14px;min-height:40px;cursor:pointer}.bbc button.flip{width:auto;white-space:nowrap;background:rgba(255,255,255,.08);border:0;color:inherit;border-radius:8px;padding:8px 12px;min-height:40px;margin-top:6px;cursor:pointer}' +
    '.bbc .sub{font-size:12px;color:var(--muted,#A9A79F);margin-top:2px}.bbc .note{font-size:12px;color:#FF9F7A;margin-top:4px}.bbc details>summary{cursor:pointer;min-height:40px;display:flex;align-items:center}.bbc .prev{font-size:12px;color:#FFD35C;margin-top:8px}' +
    '.bbbtn{border-color:#FFC21A!important;gap:6px}.bbbtn .bbmi{display:inline-block;width:18px;height:18px;line-height:18px;text-align:center;border-radius:50%;background:#FFC21A;color:#1A1300;font-size:12px;font-weight:700}.bbbtn .bbdot{width:8px;height:8px;border-radius:50%;display:inline-block}.bbbtn .bbst{font-size:12px;opacity:.85}' +
    '#bbc-modal .bbc .bh{padding-right:46px}#bbc-modal{position:fixed;inset:0;z-index:99990;background:rgba(0,0,0,.6);display:flex;justify-content:center;align-items:flex-start;overflow:auto;padding:12px}#bbc-modal .bbm{width:100%;max-width:560px;position:relative}#bbc-modal .bbx{position:sticky;top:0;float:right;z-index:2;margin:6px 6px 0 0;min-height:40px;min-width:40px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:#2a2a28;color:inherit;font-size:16px;cursor:pointer}' +
    '.bbc.soon{border-style:dashed;text-align:left}.bbc.soon p{margin:6px 0 0;font-size:14px;color:var(--muted,#A9A79F)}';
  function css() { if (document.getElementById('bbc-css')) return; var s = document.createElement('style'); s.id = 'bbc-css'; s.textContent = CSS; document.head.appendChild(s); }
  function call(o, method, path, body) {
    return fetch(o.api.replace(/\/$/, '') + '/api/' + path, { method: method, headers: { Authorization: 'Bearer ' + o.key, 'Content-Type': 'text/plain;charset=utf-8' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' }).then(function (r) { return r.json(); });
  }
  var TAG = { overrun: ['Over', ''], unbudgeted: ['No budget', ''], needs_code: ['Needs a code', 'co'], price_increase: ['Price up', 'price'], change_order: ['Change order', 'co'], savings: ['Under', 'sav'], bills_waiting: ['Bills', ''] };
  var GO = { jcb: ['fbud', 'See budget'], co: ['co', 'See change orders'], bills: ['fbills', 'See bills'] };
  function reasonHtml(r) {
    var t = TAG[r.kind] || ['', ''], goPg = r.open ? 'fpo' : (GO[r.tab] || [])[0], goLab = r.open ? 'See purchase order' : (GO[r.tab] || [])[1];
    var neg = r.kind === 'savings' ? 'ok' : (r.kind === 'change_order' || r.kind === 'bills_waiting' || r.kind === 'needs_code' ? '' : 'neg');
    return '<li class="r"><div class="rt" data-bbc-t><div><span class="tag ' + t[1] + '">' + esc(t[0]) + '</span>' + esc(r.title) + (r.suggest ? '<div class="sub">Looks like ' + esc(r.suggest) + '</div>' : (r.category ? '<div class="sub">' + esc(plain(r.category)) + '</div>' : '')) + '</div>' + (r.amount ? '<div class="amt ' + neg + '">' + (r.kind === 'savings' ? '−' : (r.kind === 'needs_code' ? '' : '+')) + money(r.amount) + '</div>' : '') + '</div><div class="dt">' + esc(r.detail) + (goPg ? '<br><button type="button" class="go" data-pg="' + goPg + '">' + esc(goLab) + ' →</button>' : '') + '</div></li>';
  }
  function subHtml(s, canFlip) {
    var lp = s.last_paid ? 'Last paid ' + money(s.last_paid.amount) + (s.last_paid.method ? ' by ' + esc(s.last_paid.method) : '') + ' on ' + fdate(s.last_paid.date) : 'No payment recorded here yet';
    var pct = s.committed > 0 ? Math.min(100, Math.round((s.paid / s.committed) * 100)) : 0;
    return '<li class="r"><div class="rt" data-bbc-t><div><b>' + esc(s.vendor) + '</b><div class="sub">' + (s.committed ? 'PO ' + money(s.committed) + ' · Paid ' + money(s.paid) : (s.pending_po ? 'PO waiting for approval ' + money(s.pending_po) : 'Billed ' + money(s.no_po_billed) + ' · Paid ' + money(s.paid))) + '</div></div><div style="text-align:right"><div class="amt ' + (s.owed > 0 ? '' : 'ok') + '">' + (s.status === 'waiting' ? '' : (s.owed > 0 ? 'Owed ' + money(s.owed) : 'Paid up')) + '</div></div></div>' +
      '<div class="dt">' + (s.committed ? '<div class="bar"><i style="width:' + pct + '%"></i></div>' : '') + esc(lp) + '<br>' + (s.pos || []).map(function (p) { return esc(p.number + ' ' + p.title) + ' · ' + money2(p.cost) + ', paid ' + money2(p.paid) + (p.status === 'draft' ? ' (still a draft PO)' : ''); }).join('<br>') + (s.no_po_billed && s.committed ? '<br>Bills with no PO: ' + money2(s.no_po_billed) + ' (' + money2(s.no_po_owed) + ' unpaid)' : '') +
      (s.notes || []).map(function (n) { return '<div class="note">' + esc(n) + '</div>'; }).join('') + (canFlip ? '<br><button type="button" class="flip" data-bbc-flip="' + esc(s.vendor) + '" data-to="' + (s.kind === 'sub' ? 'supplier' : 'sub') + '">Move to ' + (s.kind === 'sub' ? 'Suppliers' : 'Subs') + '</button>' : '') + '</div></li>';
  }
  function chip(el, status, label) {   // a pill button in the job's quick-action row; the full card opens in a pop-up
    var dot = { on: '#3fb56b', under: '#3fb56b', watch: '#FFC21A', over: '#e5533f', none: '#8a8a85' }[status] || '#8a8a85';
    el.innerHTML = '<button type="button" class="dk-chip bbbtn" data-bbc-open aria-label="Job Health: ' + esc(label) + '"><span class="bbmi">$</span>Job Health<span class="bbdot" style="background:' + dot + '"></span><span class="bbst">' + esc(label) + '</span></button>';
  }
  // Not for you yet (Kyle, Mary): a button that only says "Coming soon" (hover tooltip on a computer, a small bubble on tap for phones). No pop-up, no numbers.
  function soonChip(el) { el.innerHTML = '<button type="button" class="dk-chip bbbtn" data-bbc-soon title="Coming soon" aria-label="Job Health: coming soon"><span class="bbmi">$</span>Job Health</button>'; }
  function soonBubble(btn) {
    var old = document.getElementById('bbc-soon'); if (old) old.remove();
    var r = btn.getBoundingClientRect(), b = document.createElement('div'); b.id = 'bbc-soon'; b.setAttribute('role', 'status'); b.textContent = 'Coming soon';
    b.style.cssText = 'position:fixed;z-index:99991;top:' + Math.round(r.bottom + 8) + 'px;left:' + Math.max(8, Math.min(Math.round(r.left), window.innerWidth - 120)) + 'px;background:#FFC21A;color:#1A1300;font:600 13px/1 system-ui,sans-serif;padding:8px 12px;border-radius:10px;box-shadow:0 4px 14px rgba(0,0,0,.4)';
    document.body.appendChild(b); setTimeout(function () { if (b.parentNode) b.remove(); }, 2500);
  }
  function closeFull() { var m = document.getElementById('bbc-modal'); if (m) m.remove(); }
  function openFull(el) {
    var m = document.getElementById('bbc-modal'), fresh = !m;
    if (fresh) { m = document.createElement('div'); m.id = 'bbc-modal'; document.body.appendChild(m); m.addEventListener('click', function (e) { if (e.target === m || e.target.closest('[data-bbc-close]')) return closeFull(); handle(e, m.__el.__bbcO, m.__el); }); }
    m.__el = el; m.innerHTML = '<div class="bbm"><button type="button" class="bbx" data-bbc-close aria-label="Close">✕</button>' + (el.__bbcFull || '') + '</div>';
  }
  function render(el, o, d) {
    var h = d.rollup && d.rollup.health, sb = d.rollup && d.rollup.subs, rep = d.rollup && d.rollup.report;
    if (rep === 'coming_soon') { el.__bbcFull = '<section class="bbc soon"><div class="bh"><h2><span class="mi">$</span>Job Health</h2><span class="pill none">Coming soon</span></div><p>Coming soon: see at a glance whether this job is on budget and why, and what is paid and still owed to each sub. It turns on once QuickBooks sync is running both ways.</p></section>'; soonChip(el); return; }
    if (!h || !sb) { el.innerHTML = ''; return; }
    var canFlip = rep === 'admin_preview' || rep === 'live';
    var p = h.progress || {}, why = (h.reasons || []).map(reasonHtml).join('');
    var top = '<div class="bh"><h2><span class="mi">$</span>Job Health</h2><span class="pill ' + esc(h.status) + '">' + esc(h.label) + '</span></div><div class="hl">' + esc(h.headline) + '</div>';
    var grid = h.status === 'none' ? '' : '<div class="grid"><div><small>Budget</small><b>' + money(h.budget) + '</b></div><div><small>Projected cost</small><b>' + money(h.projected) + '</b></div><div><small>Committed</small><b>' + money(h.committed) + '</b></div><div><small>Paid out</small><b>' + money(h.actual) + '</b></div></div>' +
      '<small>Profit margin ' + esc(h.margin_now_pct) + '% (plan ' + esc(h.margin_plan_pct) + '%) · ' + esc(p.billed_pct) + '% billed to the client · ' + esc(p.spent_pct) + '% of budget paid out</small><div class="bar"><i class="c" style="width:' + Math.min(100, p.committed_pct || 0) + '%"></i><i style="width:' + Math.min(100, p.spent_pct || 0) + '%"></i></div>';
    var tr = (h.trades || []).length ? '<h3>Where it is over</h3><ul>' + h.trades.map(function (t) { return '<li class="r"><div class="rt"><div>' + esc(plain(t.trade)) + '<div class="sub">Budget ' + money(t.revised) + ' · committed ' + money(t.committed) + '</div></div><div class="amt neg">+' + money(t.over) + '</div></div></li>'; }).join('') + '</ul>' : '';
    var whyH = why ? '<h3>Why</h3><ul>' + why + '</ul>' : '';
    var t = sb.totals || {}, subsH = '<h3>Subs: paid vs owed</h3>' + ((sb.subs || []).length ? '<div class="grid"><div><small>Subs owed</small><b class="amt">' + money(t.owed) + '</b></div><div><small>Paid to subs</small><b>' + money(t.paid) + '</b></div></div><ul>' + sb.subs.map(function (s) { return subHtml(s, canFlip); }).join('') + '</ul>' : '<p class="sub">No subs with POs on this job yet.</p>');
    var sp = sb.suppliers || [], supH = sp.length ? '<details><summary><h3 style="margin:0">Suppliers and receipts · ' + sp.length + ' · owed ' + money((sb.supplier_totals || {}).owed) + '</h3></summary><ul>' + sp.map(function (s) { return subHtml(s, canFlip); }).join('') + '</ul></details>' : '';
    el.__bbcFull = '<section class="bbc">' + top + grid + tr + whyH + subsH + supH + (rep === 'admin_preview' ? '<div class="prev">Preview for you only. Kyle and Mary see "Coming soon" until the books sync both ways.</div>' : '') + '</section>';
    chip(el, h.status, h.label);
    if (document.getElementById('bbc-modal')) openFull(el);
  }
  function handle(e, o, el) {
    var t = e.target.closest('[data-bbc-t]'); if (t && !e.target.closest('button')) { t.parentNode.classList.toggle('open'); return; }
    var f = e.target.closest('[data-bbc-flip]'); if (!f) return; e.preventDefault(); e.stopPropagation();
    var name = f.getAttribute('data-bbc-flip'), to = f.getAttribute('data-to'); f.disabled = true; f.textContent = 'Saving…';
    call(o, 'GET', 'vendors').then(function (r) { var list = r.vendors || r || [], v = null; for (var i = 0; i < list.length; i++) if (String(list[i].name).toLowerCase() === name.toLowerCase()) v = list[i];
      var body = v ? Object.assign({}, v, { kind: to }) : { name: name, kind: to }; return call(o, 'POST', 'vendor/save', body); }).then(function (r) { if (r && r.ok === false) { f.textContent = r.error || 'Could not save'; return; } load(el, o); }).catch(function () { f.textContent = 'Could not save'; });
  }
  function bind(el, o) {
    if (el.__bbc) return; el.__bbc = true;
    el.addEventListener('click', function (e) { var sb = e.target.closest('[data-bbc-soon]'); if (sb) { soonBubble(sb); return; } if (e.target.closest('[data-bbc-open]')) { openFull(el); return; } handle(e, o, el); });
  }
  function load(el, o) { call(o, 'GET', 'job?job=' + encodeURIComponent(o.job.id)).then(function (d) { if (d && d.ok === false) { el.innerHTML = ''; return; } css(); render(el, o, d); }).catch(function () { el.innerHTML = ''; }); }
  window.BFBudgetCard = { mount: function (el, o) { if (!el || !o || !o.key || !o.job) return; bind(el, o); el.__bbcO = o; load(el, o); } };
})();
