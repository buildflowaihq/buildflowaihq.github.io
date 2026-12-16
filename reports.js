/* BuildFlowAI financial reports: Budgeted vs. projected, Profitability, Work in progress, Change order profit, Invoicing.
   window.BFReports.mount(el, {api, key}). Pure tables over the finance worker's /api/company rollups (no new numbers invented here), with CSV export.
   Same gate as Job Health: the worker marks each job rollup report "admin_preview"/"live" when this key may see the figures; otherwise a plain Coming soon card, no numbers.
   Phone first: each job is a card with label/value rows; wide screens get the table. Nothing client-specific here. */
(function () {
  'use strict';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var n = function (v) { return Number(v) || 0; };
  var money = function (v) { var x = Math.round(n(v)); return (x < 0 ? '−$' : '$') + Math.abs(x).toLocaleString('en-US'); };
  var pct = function (v) { return (Math.round(n(v) * 10) / 10) + '%'; };
  var CSS = '.brp{margin:0 0 20px;border:1.5px solid #FFC21A;border-radius:16px;padding:14px;background:linear-gradient(180deg,rgba(255,194,26,.10),transparent 80px),var(--card,#1c1c1a);max-width:100%;overflow-wrap:anywhere}.brp *{box-sizing:border-box}' +
    '.brp h2{margin:0;font-size:16px}.brp .bh{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}.brp .mi{display:inline-block;width:20px;height:20px;line-height:20px;text-align:center;border-radius:50%;background:#FFC21A;color:#1A1300;font-size:13px;font-weight:700;margin-right:6px}' +
    '.brp .tabs{display:flex;gap:6px;overflow-x:auto;margin:10px 0;padding-bottom:4px;-webkit-overflow-scrolling:touch}.brp .tabs{scrollbar-width:thin;scrollbar-color:rgba(255,194,26,.5) transparent}.brp .tabs::-webkit-scrollbar{height:4px}.brp .tabs::-webkit-scrollbar-thumb{background:rgba(255,194,26,.5);border-radius:4px}.brp .tabs button{flex:0 0 auto;min-height:40px;padding:8px 12px;border-radius:999px;border:1px solid rgba(255,194,26,.5);background:none;color:inherit;font-size:13px;cursor:pointer;width:auto;white-space:nowrap}.brp .tabs button.on{background:#FFC21A;color:#1A1300;font-weight:700}' +
    '.brp .jc{border-top:1px solid rgba(255,194,26,.3);padding:10px 0}.brp .jc b{display:block;margin-bottom:4px}.brp .row{display:flex;justify-content:space-between;gap:10px;font-size:14px;padding:2px 0}.brp .row span:first-child{color:var(--muted,#A9A79F)}.brp .row span:last-child{font-weight:600;text-align:right}.brp .neg{color:#ff9f7a}.brp .pos{color:#8fe0a8}' +
    '.brp .tot{border-top:2px solid #FFC21A}.brp .note{font-size:12px;color:var(--muted,#A9A79F);margin:8px 0 0}.brp button.exp{width:auto;min-height:40px;border:0;border-radius:10px;background:rgba(255,255,255,.08);color:inherit;padding:8px 12px;cursor:pointer}' +
    '.brp table{display:none;width:100%;border-collapse:collapse;font-size:13px}.brp th,.brp td{padding:6px 8px;text-align:right;border-bottom:1px solid rgba(255,255,255,.08)}.brp th:first-child,.brp td:first-child{text-align:left}.brp .wide{display:none;overflow-x:auto}' +
    '.brp .ctl{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 8px}.brp .ctl input[type=search]{min-height:40px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:inherit;padding:6px 10px;font-size:14px;width:auto;flex:1 1 140px}.brp .cols{display:none;gap:6px 14px;flex-wrap:wrap;margin:0 0 10px;padding:8px 10px;border:1px solid rgba(255,194,26,.3);border-radius:10px}.brp .cols.on{display:flex}.brp th[data-brp-sort]{cursor:pointer}.brp th .ar{opacity:.7;font-size:11px;margin-left:3px}.brp .ctl select,.brp .dd select{min-height:40px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:inherit;padding:6px 10px;font-size:14px;max-width:100%}.brp .dd table{display:table;width:100%}.brp .dd tr.g td{font-weight:700;border-top:1px solid rgba(255,194,26,.3)}.brp .dd tr.c td:first-child{padding-left:22px}.brp .dd tr.i td{color:var(--muted,#A9A79F);font-size:12px}.brp .dd tr.i td:first-child{padding-left:44px}.brp .dd button.chev{width:auto;min-height:32px;border:0;background:none;color:inherit;cursor:pointer;padding:0 6px}.brp .dd .tw{overflow-x:auto}@media (min-width:760px){.brp .jc,.brp .tot.card{display:none}.brp .wide{display:block}.brp table{display:table}}.brp.soon{border-style:dashed}.brp.soon p{margin:6px 0 0;font-size:14px;color:var(--muted,#A9A79F)}.brp .pill{display:inline-block;padding:4px 12px;border-radius:999px;font-weight:700;font-size:13px;background:#444;color:#ddd}';
  function css() { if (document.getElementById('brp-css')) return; var s = document.createElement('style'); s.id = 'brp-css'; s.textContent = CSS; document.head.appendChild(s); }
  // Each report: columns [label, fn(job)->number, kind] ; kind money|pct|neg (negative is bad) ; totals computed by summing money cols and recomputing pct cols with tot()
  function base(j) { return { price: n(j.price && j.price.revised), basePrice: n(j.price && j.price.base), coPrice: n(j.price && j.price.co_approved), orig: n(j.cost && j.cost.original), rev: n(j.cost && j.cost.revised), act: n(j.cost && j.cost.actual), proj: n(j.cost && j.cost.projected), toc: n(j.cost && j.cost.to_complete), coCost: n(j.cost && j.cost.co_cost), inv: n(j.billing && j.billing.invoiced), paid: n(j.billing && j.billing.paid), bal: n(j.billing && j.billing.balance), left: n(j.billing && j.billing.left_to_invoice), drafts: n(j.pending && j.pending.invoices_draft), profit: n(j.projected_profit) }; }
  var REPORTS = [
    { id: 'bvp', name: 'Budgeted vs. projected', note: '"Percent complete" is cost spent divided by projected cost. It is not schedule progress.', cols: [['Original budget', function (b) { return b.orig; }, 'money'], ['Revised budget', function (b) { return b.rev; }, 'money'], ['Actual costs', function (b) { return b.act; }, 'money'], ['Projected costs', function (b) { return b.proj; }, 'money'], ['% of cost spent', function (b) { return b.proj ? (b.act / b.proj) * 100 : 0; }, 'pct', 'ratio:act:proj'], ['Costs to complete', function (b) { return b.toc; }, 'money'], ['Revised vs actual', function (b) { return b.rev - b.act; }, 'money'], ['Revised vs projected', function (b) { return b.rev - b.proj; }, 'neg']] },
    { id: 'prof', name: 'Profitability', note: 'Margin is projected profit divided by revised price. Plan margin is the original price and budget.', cols: [['Revised price', function (b) { return b.price; }, 'money'], ['Projected cost', function (b) { return b.proj; }, 'money'], ['Projected profit', function (b) { return b.profit; }, 'neg'], ['Margin', function (b) { return b.price ? (b.profit / b.price) * 100 : 0; }, 'pct', 'ratio:profit:price'], ['Plan margin', function (b) { return b.basePrice ? ((b.basePrice - b.orig) / b.basePrice) * 100 : 0; }, 'pct', 'plan']] },
    { id: 'wip', name: 'Work in progress', note: 'Over or under billed = billed minus (revised price x % of cost spent). Cost spent stands in for percent complete.', cols: [['Revised price', function (b) { return b.price; }, 'money'], ['Billed', function (b) { return b.inv; }, 'money'], ['% billed', function (b) { return b.price ? (b.inv / b.price) * 100 : 0; }, 'pct', 'ratio:inv:price'], ['% of cost spent', function (b) { return b.proj ? (b.act / b.proj) * 100 : 0; }, 'pct', 'ratio:act:proj'], ['Over (+) / under (−) billed', function (b) { return b.inv - b.price * (b.proj ? b.act / b.proj : 0); }, 'money', 'wip']] },
    { id: 'co', name: 'Change order profit', note: 'Approved change orders only: client price vs your cost.', cols: [['Client price', function (b) { return b.coPrice; }, 'money'], ['Your cost', function (b) { return b.coCost; }, 'money'], ['Profit', function (b) { return b.coPrice - b.coCost; }, 'neg'], ['Margin', function (b) { return b.coPrice ? ((b.coPrice - b.coCost) / b.coPrice) * 100 : 0; }, 'pct', 'co']] },
    { id: 'inv', name: 'Invoicing', note: '', cols: [['Revised price', function (b) { return b.price; }, 'money'], ['Invoiced', function (b) { return b.inv; }, 'money'], ['Paid by client', function (b) { return b.paid; }, 'money'], ['Still owed', function (b) { return b.bal; }, 'money'], ['Left to invoice', function (b) { return b.left; }, 'money'], ['Draft invoices', function (b) { return b.drafts; }, 'int']] }
  ];
  function sumB(a) { var t = base({}); Object.keys(t).forEach(function (k) { t[k] = a.reduce(function (s, x) { return s + x[k]; }, 0); }); return t; }
  function fmt(v, kind) { return kind === 'pct' ? pct(v) : kind === 'int' ? String(Math.round(v)) : money(v); }
  function cls(v, kind, special) { if (kind === 'neg' || special === 'wip') return v < -0.5 ? ' neg' : (v > 0.5 && kind === 'neg' ? ' pos' : ''); return ''; }
  function build(rep, rows, st) {
    st = st || {}; var hide = (st.hide || {})[rep.id] || {}; var colsAll = rep.cols; rep = Object.assign({}, rep, { cols: colsAll.filter(function (c) { return !hide[c[0]]; }) });
    var q = String(st.q || '').toLowerCase(); if (q) rows = rows.filter(function (r) { return String(r.name).toLowerCase().indexOf(q) >= 0; });
    var bs = rows.map(function (r) { return { name: r.name, b: base(r.j) }; }); if (st.sort && st.sort.rep === rep.id) { var sc = rep.cols.filter(function (c) { return c[0] === st.sort.col; })[0]; if (sc) bs.sort(function (a, b2) { return (sc[1](a.b) - sc[1](b2.b)) * st.sort.dir; }); else if (st.sort.col === 'Job') bs.sort(function (a, b2) { return String(a.name).localeCompare(String(b2.name)) * st.sort.dir; }); }
    var tot = { name: 'Totals', b: sumB(bs.map(function (x) { return x.b; })) };
    var ar = function (n2) { return st.sort && st.sort.rep === rep.id && st.sort.col === n2 ? '<span class="ar">' + (st.sort.dir > 0 ? '▲' : '▼') + '</span>' : ''; };
    var head = '<tr><th data-brp-sort="Job">Job' + ar('Job') + '</th>' + rep.cols.map(function (c) { return '<th data-brp-sort="' + esc(c[0]) + '">' + esc(c[0]) + ar(c[0]) + '</th>'; }).join('') + '</tr>';
    function cells(b) { return rep.cols.map(function (c) { var v = c[1](b); return { l: c[0], v: v, t: fmt(v, c[2]), k: cls(v, c[2], c[3]) }; }); }
    var tbl = '<div class="wide"><table><thead>' + head + '</thead><tbody>' + bs.concat([tot]).map(function (x) { return '<tr' + (x === tot ? ' class="tot"' : '') + '><td>' + esc(x.name) + '</td>' + cells(x.b).map(function (c) { return '<td class="' + c.k.trim() + '">' + c.t + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
    var cards = bs.concat([tot]).map(function (x) { return '<div class="jc' + (x === tot ? ' tot card' : '') + '"><b>' + esc(x.name) + '</b>' + cells(x.b).map(function (c) { return '<div class="row"><span>' + esc(c.l) + '</span><span class="' + c.k.trim() + '">' + c.t + '</span></div>'; }).join('') + '</div>'; }).join('');
    var csv = [['Job'].concat(rep.cols.map(function (c) { return c[0]; }))].concat(bs.concat([tot]).map(function (x) { return [x.name].concat(cells(x.b).map(function (c) { return String(Math.round(c.v * 100) / 100); })); })).map(function (r) { return r.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(','); }).join('\n');
    return { html: cards + tbl + (rep.note ? '<p class="note">' + esc(rep.note) + '</p>' : ''), csv: csv };
  }
  function render(el, o, jobs, tab) {
    var open = jobs.filter(function (j) { return !/^zz-/i.test(j.id) || o.showTest || window.BFReportsTest; }), vis = open.filter(function (j) { return j.report === 'admin_preview' || j.report === 'live'; });
    if (!open.length) { el.innerHTML = ''; return; }
    if (!vis.length) { el.innerHTML = '<section class="brp soon"><div class="bh"><h2><span class="mi">$</span>Financial Reports</h2><span class="pill">Coming soon</span></div><p>Coming soon: budgeted vs. projected, profitability, work in progress, change order profit and invoicing, for every job in one place. It turns on once QuickBooks sync is running both ways.</p></section>'; return; }
    if (tab === 'dd') {
      var st9 = el.__st = el.__st || {}; if (!st9.ddJob || !vis.some(function (j) { return j.id === st9.ddJob; })) st9.ddJob = vis[0].id;
      el.innerHTML = '<section class="brp"><div class="bh"><h2><span class="mi">$</span>Financial Reports</h2><button type="button" class="exp" data-brp-exp>Export CSV</button></div><div class="tabs">' + REPORTS.concat([{ id: 'dd', name: 'Costs by category' }]).map(function (r) { return '<button type="button" data-brp-tab="' + r.id + '" class="' + (r.id === 'dd' ? 'on' : '') + '">' + esc(r.name) + '</button>'; }).join('') + '</div><div class="ctl"><select data-brp-ddjob aria-label="Job">' + vis.map(function (j) { return '<option value="' + esc(j.id) + '"' + (j.id === st9.ddJob ? ' selected' : '') + '>' + esc(j.name || j.id) + '</option>'; }).join('') + '</select></div><div class="dd" data-brp-ddbody></div></section>';
      if (el.__bud && el.__budJob === st9.ddJob) el.querySelector('[data-brp-ddbody]').innerHTML = ddHtml(el, el.__bud); else { el.__budJob = st9.ddJob; loadDD(el, o); }
      return;
    }
    var rep = REPORTS.filter(function (r) { return r.id === tab; })[0] || REPORTS[0], st = el.__st = el.__st || {}, b = build(rep, vis.map(function (j) { return { name: j.name || j.id, j: j }; }), st), hide = (st.hide || {})[rep.id] || {};
    var ctl = '<div class="ctl"><input type="search" data-brp-q placeholder="Filter jobs" aria-label="Filter jobs" value="' + esc(st.q || '') + '"><button type="button" class="exp" data-brp-colbtn>Columns</button></div><div class="cols' + (st.colsOpen ? ' on' : '') + '">' + rep.cols.map(function (c) { return '<label class="bf-chk"><input type="checkbox" data-brp-col="' + esc(c[0]) + '"' + (hide[c[0]] ? '' : ' checked') + '> ' + esc(c[0]) + '</label>'; }).join('') + '</div>';
    el.__csv = b.csv; el.__csvName = rep.id;
    el.innerHTML = '<section class="brp"><div class="bh"><h2><span class="mi">$</span>Financial Reports</h2><button type="button" class="exp" data-brp-exp>Export CSV</button></div><div class="tabs">' + REPORTS.concat([{ id: 'dd', name: 'Costs by category' }]).map(function (r) { return '<button type="button" data-brp-tab="' + r.id + '" class="' + (r.id === rep.id || (tab === 'dd' && r.id === 'dd') ? 'on' : '') + '">' + esc(r.name) + '</button>'; }).join('') + '</div>' + ctl + b.html + '<p class="note">Preview for you only. Kyle and Mary see "Coming soon" until the books sync both ways.</p></section>';
  }
  var COLS = [['original', 'Original'], ['revised', 'Revised'], ['pending', 'Pending'], ['committed', 'Committed'], ['actual', 'Actual'], ['projected', 'Projected']];
  function ddHtml(el, bud) {
    var open = el.__open = el.__open || {}, cats = {}, order = [];
    bud.forEach(function (x) { var c = x.category || 'Uncategorized'; if (!cats[c]) { cats[c] = []; order.push(c); } cats[c].push(x); });
    order.sort();
    var sum = function (a, k) { return a.reduce(function (t, x) { return t + n(x[k]); }, 0); };
    var cells = function (v) { return COLS.map(function (c) { var x = v[c[0]]; return '<td>' + (x ? money(x) : '--') + '</td>'; }).join(''); };
    var rows = [], csv = [['Category', 'Cost code', 'Item', 'Kind', 'Column', 'Amount']];
    order.forEach(function (c, gi) {
      var a = cats[c], gv = {}; COLS.forEach(function (k) { gv[k[0]] = sum(a, k[0]); });
      var go = open['g' + gi] !== false;
      rows.push('<tr class="g"><td><button type="button" class="chev" data-brp-dd="g' + gi + '" aria-expanded="' + go + '" aria-label="Collapse or expand ' + esc(c) + '">' + (go ? '▾' : '▸') + '</button>' + esc(c) + '</td>' + cells(gv) + '</tr>');
      if (!go) return;
      a.forEach(function (x, ci) {
        var key = 'c' + gi + '_' + ci, co = !!open[key], its = x.items || [];
        rows.push('<tr class="c"><td>' + (its.length ? '<button type="button" class="chev" data-brp-dd="' + key + '" aria-expanded="' + co + '" aria-label="Show items for ' + esc(x.code) + '">' + (co ? '▾' : '▸') + '</button>' : '') + esc(x.code) + '</td>' + cells(x) + '</tr>');
        its.forEach(function (i) { csv.push([c, x.code, i.number + (i.title ? ' ' + i.title : ''), i.kind, i.col, i.amount]); });
        if (co) its.forEach(function (i) {
          var v = {}; v[i.col === 'co' ? 'revised' : i.col] = i.amount;
          rows.push('<tr class="i"><td>' + esc(i.number) + (i.title ? ' · ' + esc(i.title) : '') + (i.vendor ? ' · ' + esc(i.vendor) : '') + ' <small>(' + (i.kind === 'po' ? 'PO' : i.kind === 'bill' ? 'Bill' : i.kind === 'co' ? 'Change order' : 'Earlier records') + ')</small></td>' + cells(v) + '</tr>');
        });
      });
    });
    var tv = {}; COLS.forEach(function (k) { tv[k[0]] = sum(bud, k[0]); });
    rows.push('<tr class="g"><td>Totals</td>' + cells(tv) + '</tr>');
    bud.forEach(function (x) { csv.push([x.category || 'Uncategorized', x.code, 'TOTAL', 'code', '', '']); });
    el.__csv = csv.map(function (r) { return r.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(','); }).join('\n'); el.__csvName = 'cost-drilldown';
    return '<div class="tw"><table><thead><tr><th>Category &gt; cost code &gt; item</th>' + COLS.map(function (c) { return '<th>' + c[1] + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div><p class="note">Purchase orders sit under Committed (Pending when not yet approved), bills and payments under Actual, change orders under Revised. "Earlier records" is money paid before BuildFlow tracked it.</p>';
  }
  function loadDD(el, o) {
    var st = el.__st = el.__st || {}, jid = st.ddJob; if (!jid) return;
    el.querySelector('[data-brp-ddbody]').innerHTML = '<p class="note">Loading…</p>';
    fetch(o.api.replace(/\/$/, '') + '/api/job?job=' + encodeURIComponent(jid), { headers: { Authorization: 'Bearer ' + o.key }, cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (d) {
      var box = el.querySelector('[data-brp-ddbody]'); if (!box) return;
      if (!d || d.ok === false || !d.rollup || !d.rollup.budget) { box.innerHTML = '<p class="note">No budget to show for this job.</p>'; return; }
      el.__bud = d.rollup.budget; box.innerHTML = ddHtml(el, el.__bud);
    }).catch(function () { var box = el.querySelector('[data-brp-ddbody]'); if (box) box.innerHTML = '<p class="note">Could not load this job.</p>'; });
  }
  function load(el, o, tab) {
    fetch(o.api.replace(/\/$/, '') + '/api/company', { headers: { Authorization: 'Bearer ' + o.key }, cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (d) { if (!d || d.ok === false) { el.innerHTML = ''; return; } css(); el.__jobs = d.jobs || []; render(el, o, el.__jobs, tab || el.__tab || 'bvp'); }).catch(function () { el.innerHTML = ''; });
  }
  function bind(el, o) {
    if (el.__brp) return; el.__brp = true;
    el.addEventListener('input', function (e) { var q = e.target.closest('[data-brp-q]'); if (q) { var st2 = el.__st = el.__st || {}; st2.q = q.value; render(el, o, el.__jobs || [], el.__tab || 'bvp'); var n2 = el.querySelector('[data-brp-q]'); if (n2) { n2.focus(); n2.setSelectionRange(n2.value.length, n2.value.length); } } });
    el.addEventListener('change', function (e) { var js = e.target.closest('[data-brp-ddjob]'); if (js) { var sj = el.__st = el.__st || {}; sj.ddJob = js.value; el.__open = {}; el.__bud = null; render(el, o, el.__jobs || [], 'dd'); return; }
      var c = e.target.closest('[data-brp-col]'); if (c) { var st3 = el.__st = el.__st || {}, rp = el.__tab || 'bvp'; st3.hide = st3.hide || {}; st3.hide[rp] = st3.hide[rp] || {}; st3.hide[rp][c.getAttribute('data-brp-col')] = !c.checked; render(el, o, el.__jobs || [], rp); } });
    el.addEventListener('click', function (e) {
      var sh = e.target.closest('[data-brp-sort]'); if (sh) { var st0 = el.__st = el.__st || {}, rp = el.__tab || 'bvp', cn = sh.getAttribute('data-brp-sort'); st0.sort = { rep: rp, col: cn, dir: st0.sort && st0.sort.rep === rp && st0.sort.col === cn ? -st0.sort.dir : 1 }; render(el, o, el.__jobs || [], rp); return; }
      if (e.target.closest('[data-brp-colbtn]')) { var st1 = el.__st = el.__st || {}; st1.colsOpen = !st1.colsOpen; render(el, o, el.__jobs || [], el.__tab || 'bvp'); return; }
      var dg = e.target.closest('[data-brp-dd]'); if (dg) { var ok = dg.getAttribute('data-brp-dd'); el.__open = el.__open || {}; el.__open[ok] = ok.charAt(0) === 'g' ? (el.__open[ok] === false) : !el.__open[ok]; el.querySelector('[data-brp-ddbody]').innerHTML = ddHtml(el, el.__bud || []); return; }
      var t = e.target.closest('[data-brp-tab]'); if (t) { el.__tab = t.getAttribute('data-brp-tab'); render(el, o, el.__jobs || [], el.__tab); return; }
      if (e.target.closest('[data-brp-exp]') && el.__csv) { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([el.__csv], { type: 'text/csv' })); a.download = 'report-' + el.__csvName + '-' + new Date().toISOString().slice(0, 10) + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
    });
  }
  window.BFReports = { mount: function (el, o) { if (!el || !o || !o.key) return; bind(el, o); load(el, o); } };
})();
