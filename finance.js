/* BuildFlowAI Financial module: budget, purchase orders, change orders, invoices (modeled on the client's current job software).
   Defines only window.BFFinance.mount(el, {api, key, job, snap}). Nothing client-specific here; the client's names, numbers
   and rules come from the finance worker (per-client settings). Data never lives in this public repo. */
(function () {
  'use strict';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var n2 = function (v) { var n = parseFloat(String(v == null ? '' : v).replace(/[$,%\s]/g, '')); return isNaN(n) ? 0 : n; };
  var r2 = function (n) { return Math.round(n * 100) / 100; };
  var money = function (v) { var n = r2(n2(v)); return (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var ymd = function (d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  var fdate = function (s) { var m = String(s || '').match(/^(\d{4})-(\d\d)-(\d\d)/); return m ? new Date(+m[1], m[2] - 1, +m[3]).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''; };
  var ftime = function (s) { var d = new Date(s); return isNaN(d) ? '' : d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); };

  var S = { api: '', key: '', job: null, cfg: null, data: null, tab: 'overview', ed: null, el: null, busy: false, err: '', note: '', snap: null, review: null };

  function call(method, path, body) {
    return fetch(S.api + '/api/' + path, { method: method, headers: { Authorization: 'Bearer ' + S.key, 'Content-Type': 'text/plain;charset=utf-8' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
      .then(function (r) { return r.json().catch(function () { return { ok: false, error: 'Server said ' + r.status }; }); })
      .catch(function () { return { ok: false, error: 'Could not reach the finance service. Check your connection.' }; });
  }
  function modalErr(msg) { var m = document.querySelector('.bf-modal'); if (!m) return; var e = m.querySelector('.bf-err'); if (!msg) { if (e) e.remove(); return; } if (!e) { e = document.createElement('div'); e.className = 'bf-err'; e.setAttribute('role', 'alert'); e.style.cssText = 'position:sticky;bottom:0;margin:8px 0;padding:10px 12px;border-radius:8px;background:#5a1d1d;color:#fff;font-weight:600'; var f = m.querySelector('.bf-foot'); if (f) f.parentNode.insertBefore(e, f); else m.appendChild(e); } e.textContent = msg; }
  function flash(msg, bad) { if (S.ed) modalErr(bad ? msg : ''); S.note = msg; S.noteBad = !!bad; var t = S.el && S.el.querySelector('.bf-note'); if (t) { t.textContent = msg; t.className = 'bf-note show' + (bad ? ' bad' : ''); clearTimeout(flash.t); flash.t = setTimeout(function () { t.className = 'bf-note'; }, 6000); } }
  function load() {
    var sw = S.swept === S.job.id ? Promise.resolve() : (S.swept = S.job.id, call('POST', 'draw/sweep', { job: S.job.id }).catch(function () {}));   // schedule steps marked done turn into draft draw invoices (once per open)
    return sw.then(function () { return call('GET', 'job?job=' + encodeURIComponent(S.job.id)); }).then(function (d) {
      if (!d.ok) { S.err = d.error || 'Could not load'; S.data = null; draw(); return; }
      S.err = ''; S.data = d;
      return Promise.all([call('GET', 'vendors'), call('GET', 'payments?job=' + encodeURIComponent(S.job.id)), call('GET', 'moneygate/pending?job=' + encodeURIComponent(S.job.id)), call('GET', 'cm/offers?job=' + encodeURIComponent(S.job.id)).catch(function () { return {}; })]).then(function (a) { S.offers = a[3] && a[3].ok ? a[3].offers || {} : {}; S.vendors = a[0].ok ? a[0].vendors : []; S.pays = a[1].ok ? a[1] : null; S.mg = a[2] && a[2].ok && a[2].enabled ? a[2] : null; draw(); });
    });
  }
  // One-time (safe to repeat) copy of what's already in the client's current software, so numbers carry on from there.
  function btIso(v) { var d = new Date(String(v || '').replace(/,\s*\d+:\d+.*$/, '')); return isNaN(d) ? '' : d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function maybeImport() {
    var x = S.snap, d = S.data;
    if (!x || !x.f || !d || d.job.base.imported) return Promise.resolve();
    var f = x.f, num = n2;
    var codeOf = function (s) { return String(s || '').split(/[;,\n]/)[0].trim(); };
    var body = {
      job: S.job.id, name: S.job.name, base_contract: num(f['Total revised price']) - num(f['Change orders: approved Total price']),
      client: S.job.client ? { name: S.job.client, signers: [] } : undefined,
      budget: (x.codes || []).map(function (r) { return { code: r['Cost code'], category: r['Cost category'], name: r['Cost code'], original: num(r['Original budget costs']), actual_base: num(r['Actual costs']) }; }),
      pos: (x.pos || []).map(function (r) { var paid = String(r.Paid || '').toLowerCase() === 'paid'; var cost = num(r.Cost); return { number: r['PO #'], title: r.Title, vendor: r['Performed By'], status: r['PO Status'], cost: cost, paid_amount: paid ? cost : 0 }; }),
      cos: (x.cos || []).map(function (r) { return { number: r['CO ID#'], title: r.Title, status: r.Status, builder_cost: num(r['Builder cost']), price: num(r['Total price']) }; }),
      invoices: (x.inv || []).map(function (r) { return { number: r['Invoice ID'], title: r.Title, status: r.Status, total: num(r['Total price']), paid_amount: num(r['Amount paid']), due_date: String(r.Due || '').slice(0, 10), date_paid: String(r['Date paid'] || '').slice(0, 10), qb: r['QuickBooks invoice'] }; }),
      bills: (x.bills || []).map(function (r) { return { number: r['Bill #'], title: r['Bill title'], vendor: r['Pay to'], status: r['Bill status'], amount: num(r['Bill amount']), paid_amount: num(r['Amount paid']), bill_date: btIso(r['Invoice date']), due_date: btIso(r['Due date']), date_paid: btIso(r['Date paid']) }; })
    };
    return call('POST', 'import', body).then(function (r) {
      if (!r.ok) { flash('Could not copy numbers from the current job software: ' + r.error, true); return; }
      flash('Copied this job’s purchase orders, change orders, invoices and budget from the current job software (' + r.added.pos + ' POs, ' + r.added.cos + ' COs, ' + r.added.invoices + ' invoices).');
      return load();
    });
  }

  // ---------- drawing
  // a login that may view invoices but not change them (Sam): hide every invoice write control
  function lockRo() {
    var el = S.el; if (!el || !S.ro) return;
    [].slice.call(el.querySelectorAll('[data-bf-new="inv"],[data-bf-draws],[data-bf-drw],[data-bf-bill],form[data-bf-pay="inv"],.bf-iset')).forEach(function (n) { n.style.display = 'none'; });
    if (S.ed && S.ed.kind === 'inv') [].slice.call(document.querySelectorAll('.bf-modal [data-bf-act], .bf-modal form[data-bf-pay], .bf-modal [data-bf-pay]')).forEach(function (n) { if (!/close|back|cancel|view/i.test(n.textContent) || n.tagName === 'FORM') n.style.display = 'none'; });
    if (S.ed && S.ed.kind === 'inv') [].slice.call(document.querySelectorAll('.bf-modal input, .bf-modal select, .bf-modal textarea')).forEach(function (n) { n.disabled = true; });
    [].slice.call(el.querySelectorAll('[data-bf-open^="inv:"]')).forEach(function (n) { if (/send|review/i.test(n.textContent)) n.textContent = 'View'; });
  }
  function draw() { drawBase(); lockRo(); }
  function drawBase() {
    var el = S.el; if (!el) return;
    var keepM = [].slice.call(el.querySelectorAll('.bf-modal:not([data-editor])'));
    keepM.forEach(function (m) { m.remove(); });
    var d = S.data, h = '<div class="bf-note' + (S.note ? ' show' + (S.noteBad ? ' bad' : '') : '') + '">' + esc(S.note) + '</div>';
    if (!S.billsOnly) h += '<div class="ch"><h2>Financial</h2><span class="dk-src" style="margin:0">Live in BuildFlowAI · numbers start from your current software</span></div>';
    if (S.err) { el.innerHTML = h + '<p class="dk-empty">' + esc(S.err) + '</p>'; return; }
    if (!d) { el.innerHTML = h + '<p class="dk-empty">Loading…</p>'; return; }
    var T = [['overview', 'Overview'], ['est', 'Estimate'], ['jcb', 'Job costing budget'], ['po', 'Purchase orders', d.rollup.pending.pos], ['co', 'Change orders', d.rollup.pending.cos], ['inv', 'Invoices', d.rollup.pending.invoices_draft], ['bills', 'Bills', (d.rollup.pending.bills || 0)], ['pay', 'Payments'], ['cm', 'Credit memos'], ['dep', 'Deposits', (d.rollup.billing.deposits_held > 0 ? 1 : 0)], ['rfi', 'RFIs', (d.rollup.pending.rfis || 0)], ['vendors', 'Vendors']];
    if (!S.single) h += '<div class="dk-tabs bf-tabs" role="tablist">' + T.map(function (t) { return '<button role="tab" data-bf-tab="' + t[0] + '" aria-selected="' + (S.tab === t[0]) + '">' + t[1] + (t[2] ? ' <span class="n">' + t[2] + '</span>' : '') + '</button>'; }).join('') + '</div>';
    h += '<div class="bf-quick" aria-label="Quick actions">' + (S.billsOnly ? '' : '<button class="bf-btn" data-bf-new="co">+ Change order</button><button class="bf-btn" data-bf-new="po">+ PO</button><button class="bf-btn" data-bf-new="inv">+ Invoice</button>') + '<button class="bf-btn alt" data-bf-bnew>+ Bill / receipt</button></div>';
    h += S.tab === 'overview' ? overview(d) : S.tab === 'est' ? estTab(d) : S.tab === 'jcb' ? jcbTab(d) : S.tab === 'po' ? poList(d) : S.tab === 'co' ? coList(d) : S.tab === 'vendors' ? vendorTab() : S.tab === 'bills' ? billList(d) : S.tab === 'pay' ? payTab() : S.tab === 'cm' ? cmTab(d) : S.tab === 'dep' ? depTab(d) : S.tab === 'rfi' ? rfiTab(d) : invList(d);
    el.innerHTML = h;
    keepM.forEach(function (m) { el.appendChild(m); });
    if (S.ed) drawEditor();
  }
  function kpi(l, v, sub) { return '<div><small>' + esc(l) + '</small><b>' + v + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>'; }
  function proposalsView(pr) { return '<details class="fold sub"><summary><h3>Proposals · ' + pr.length + '</h3></summary><div class="tw"><table class="bt"><thead><tr><th>Proposal</th><th>Status</th><th>Last updated</th><th class="r">Total price</th><th>Client viewed</th></tr></thead><tbody>' + pr.map(function (x) { return '<tr><td>' + esc(x.title) + '</td><td>' + badge(x.status) + '</td><td>' + fdate(x.updated) + '</td><td class="r">' + money(x.total) + '</td><td>' + fdate(x.viewed) + '</td></tr>'; }).join('') + '</tbody></table></div></details>'; }
  // Finished estimate PDFs (staff only). The server lists only PDFs that passed the render check; replaced versions stay, marked Superseded.
  function estDocsView(ds) { var live = ds.filter(function (x) { return x.status !== 'Superseded'; }), old = ds.filter(function (x) { return x.status === 'Superseded'; });
    var row = function (x) { return '<tr' + (x.status === 'Superseded' ? ' class="bf-old"' : '') + '><td>' + (x.url ? '<a href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.title) + '</a>' : esc(x.title)) + '</td><td>' + esc(x.version || '') + '</td><td>' + badge(x.status) + '</td><td>' + fdate(x.updated) + '</td><td class="r">' + (x.total ? money(x.total) : '') + '</td></tr>'; };
    return '<details class="fold sub" open><summary><h3>Estimate PDFs · ' + live.length + '</h3></summary><div class="tw"><table class="bt"><thead><tr><th>Estimate (tap to open the PDF)</th><th>Version</th><th>Status</th><th>Last updated</th><th class="r">Total price</th></tr></thead><tbody>' + (live.concat(old)).map(row).join('') + '</tbody></table></div><p class="dk-src">Staff only. Clients never see these here.</p></details>'; }
  function estTab(d) { var e = d.job.estimate, pr = d.job.proposals || [], ds = d.job.estimate_docs || [], hasE = e && (e.lines || []).length; return (ds.length ? estDocsView(ds) : '') + (hasE ? estimateView(e).replace('<details class="fold sub">', '<details class="fold sub"' + (ds.length ? '' : ' open') + '>') : (ds.length ? '' : '<p class="dk-empty">No estimate loaded for this job yet.</p>')) + (pr.length ? proposalsView(pr) : ''); }
  function jcbTab(d) { // owner can edit the original budget per cost code (same as the old software's budget edit)
    var can = S.cfg && S.cfg.can_approve, bar = '';
    if (can && !S.bedit) bar = '<div class="bf-bar"><button class="bf-btn alt" data-bf-bedit="1">Edit budget</button></div>';
    if (can && S.bedit) return '<form data-bf-budget class="bf-card"><p class="dk-m">Change the original budget for a cost code, or add a new one. Change orders, purchase orders and bills still add on top. A code with costs carried from your old software can be set to $0 but not removed.</p><div class="tw"><table class="bt"><thead><tr><th>Cost code</th><th>Category</th><th class="r">Original budget costs</th></tr></thead><tbody>' + d.rollup.budget.map(function (x, i) { return '<tr><td>' + esc(x.code) + '<input type="hidden" name="code' + i + '" value="' + esc(x.code) + '"></td><td>' + esc(x.category || '') + '</td><td class="r"><input type="number" step="0.01" min="0" name="orig' + i + '" value="' + (Number(x.original) || 0) + '" data-was="' + (Number(x.original) || 0) + '" style="width:130px;text-align:right"></td></tr>'; }).join('') + '<tr><td><input type="text" name="ncode" placeholder="New cost code, for example 300 - Plumbing"></td><td><input type="text" name="ncat" placeholder="Category"></td><td class="r"><input type="number" step="0.01" min="0" name="norig" placeholder="0.00" style="width:130px;text-align:right"></td></tr></tbody></table></div><div class="bf-bar"><button class="bf-btn" type="submit">Save budget</button> <button class="bf-btn alt" type="button" data-bf-bedit="0">Cancel</button></div></form>';
    return bar + (d.rollup.budget.length ? jcb(d.rollup) : '<p class="dk-empty">No budget yet.</p>');
  }
  // Money changes that wait for an owner's OK (set per client in the finance settings). Gold + $ like every other money alert.
  function mgCard() {
    var m = S.mg; if (!m || !(m.waiting || []).length) return '';
    var can = !!m.can_decide;
    return '<div class="bf-card bf-mg"><h3><span class="bf-st bf-money">$</span> ' + (can ? 'Money changes waiting for your OK · ' : 'Waiting for the owner’s OK · ') + m.waiting.length + '</h3>' + (can ? '' : '<p class="dk-m">Nothing has changed yet. These apply once the owner taps OK.</p>') +
      '<ul class="al">' + m.waiting.map(function (x) {
        var notice = x.type === 'notice';
        return '<li><div><b>' + esc(x.summary) + '</b><div class="dk-m">' + esc(x.job_name || '') + (x.by ? ' · ' + esc(x.by) : '') + ' · ' + esc(ftime(x.at)) + (notice ? ' · already changed' : '') + '</div></div>' +
          (can ? '<span><button class="bf-btn sm" type="button" data-bf-mg="' + esc(x.id) + ':' + (notice ? 'ok' : 'approve') + '">OK</button> <button class="bf-btn alt sm" type="button" data-bf-mg="' + esc(x.id) + ':' + (notice ? 'flag' : 'reject') + '">' + (notice ? 'Not right' : 'No') + '</button></span>' : '') + '</li>';
      }).join('') + '</ul></div>';
  }
  function overview(d) {
    var r = d.rollup, p = r.price, b = r.billing, c = r.cost, att = [];
    d.pos.filter(function (x) { return x.status === 'draft'; }).forEach(function (x) { att.push(['po', x.id, poNo(x.number) + ' ' + x.title, 'Purchase order waiting for approval']); });
    d.cos.filter(function (x) { return x.status === 'pending'; }).forEach(function (x) { var w = x.signers.filter(function (s) { return s.status === 'pending'; }).map(function (s) { return s.name; }).join(', '); att.push(['co', x.id, x.number + ' ' + x.title, 'Waiting on the client: ' + w]); });
    d.cos.filter(function (x) { return x.status === 'declined'; }).forEach(function (x) { att.push(['co', x.id, x.number + ' ' + x.title, 'Client declined']); });
    d.invoices.filter(function (x) { return x.display === 'Overdue'; }).forEach(function (x) { att.push(['inv', x.id, x.number + ' ' + x.title, 'Overdue, ' + money(x.totals.balance) + ' due ' + fdate(x.due_date)]); });
    d.invoices.filter(function (x) { return x.status === 'draft'; }).forEach(function (x) { att.push(['inv', x.id, x.number + ' ' + x.title, 'Draft invoice, not sent']); });
    var h = '<div class="big">' + kpi('Revised contract price', money(p.revised), 'Original ' + money(p.base) + ' + ' + money(p.co_approved) + ' approved changes') + kpi('Invoiced', money(b.invoiced), money(b.left_to_invoice) + ' left to invoice') + kpi('Paid by client', money(b.paid), money(b.balance) + ' still owed') + kpi('Projected profit', money(r.projected_profit)) + '</div>';
    h += '<div class="big">' + kpi('Revised budget', money(c.revised), 'Original ' + money(c.original) + ' + ' + money(c.co_cost) + ' changes') + kpi('Committed (approved POs)', money(c.committed)) + kpi('Actual costs', money(c.actual)) + kpi('Cost to complete', money(c.to_complete), money((r.bills && r.bills.unpaid_bills) || 0) + ' in bills waiting to pay') + '</div>';
    h += overBillWarn(d);
    h += mgCard();
    h += '<details class="fold sub" open><summary><h3>Needs attention · ' + att.length + '</h3></summary>' + (att.length ? '<ul class="al">' + att.map(function (a) { return '<li><div><b>' + esc(a[2]) + '</b><div class="dk-m">' + esc(a[3]) + '</div></div><button class="link" data-bf-open="' + a[0] + ':' + a[1] + '">Open →</button></li>'; }).join('') + '</ul>' : '<p class="dk-empty">Nothing waiting.</p>') + '</details>';
    h += '<details class="fold sub" open><summary><h3>Job costing budget</h3></summary>' + (r.budget.length ? jcb(r) : '<p class="dk-empty">No budget yet.</p>') + '</details>';
    if (d.job.estimate && (d.job.estimate.lines || []).length) h += estimateView(d.job.estimate);
    if ((d.job.proposals || []).length) h += proposalsView(d.job.proposals);
    h += clientBox(d);
    return h;
  }
  function clientBox(d) {
    var c = d.job.client || {}, sg = c.signers || [];
    return '<details class="fold sub"><summary><h3>Who approves for the client' + (sg.length ? ' · ' + sg.length : ' · not set') + '</h3></summary><form class="bf-form" data-bf-client><p class="dk-m">Change orders go to these people to approve online. Invoices go to the first one.</p>' +
      [0, 1].map(function (i) { var s = sg[i] || {}; return '<div class="bf-row"><label>Name<input name="n' + i + '" value="' + esc(s.name || '') + '"></label><label>Email<input name="e' + i + '" type="email" value="' + esc(s.email || '') + '"></label></div>'; }).join('') +
      '<button class="bf-btn" type="submit">Save</button></form></details>';
  }
  function estimateView(e) { // Estimate view like the old software: groups with their lines, rolling up to the budget cost codes
    var groups = [], by = {}; e.lines.forEach(function (l) { if (!by[l.group]) { by[l.group] = { name: l.group, lines: [], total: 0 }; groups.push(by[l.group]); } by[l.group].lines.push(l); by[l.group].total += l.cost; });
    var total = e.lines.reduce(function (a, l) { return a + l.cost; }, 0), rows = '';
    groups.forEach(function (g) { rows += '<tr class="grp"><td colspan="5"><b>' + esc(g.name) + '</b></td><td class="r"><b>' + money(g.total) + '</b></td><td></td><td></td></tr>'; g.lines.forEach(function (l) { rows += '<tr><td>' + esc(l.title) + '</td><td>' + esc(l.code) + '</td><td>' + esc(l.desc) + '</td><td class="r">' + l.qty + '</td><td class="r">' + money(l.unit_cost) + '</td><td class="r">' + money(l.cost) + '</td><td class="r">' + (l.markup == null ? '' : l.markup + '%') + '</td><td class="r">' + (l.markup == null ? '' : (l.unit_price != null ? (Number(l.unit_price) < 0 ? '-$' : '$') + Math.abs(Number(l.unit_price)).toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 }) : money((l.unit_cost || 0) * (1 + l.markup / 100)))) + '</td></tr>'; }); });
    rows += '<tr class="grp"><td colspan="5"><b>Builder cost</b></td><td class="r"><b>' + money(total) + '</b></td><td></td><td></td></tr>' + (e.profit ? '<tr><td colspan="5">' + esc(e.profit_label || 'Profit') + '</td><td class="r">' + money(e.profit) + '</td></tr><tr class="grp"><td colspan="5"><b>Total price</b></td><td class="r"><b>' + money(e.price || total + e.profit) + '</b></td></tr>' : '');
    return '<details class="fold sub"><summary><h3>Estimate · ' + e.lines.length + ' lines' + (e.locked ? ' · ' + (typeof e.locked === 'string' && e.locked !== 'true' ? esc(e.locked) : 'Locked') : '') + ' · Total price ' + money(e.price || (total + (e.profit || 0))) + '</h3></summary><div class="tw"><table class="bt"><thead><tr><th>Title</th><th>Cost code</th><th>Description</th><th class="r">Qty</th><th class="r">Unit cost</th><th class="r">Builder cost</th><th class="r">Markup</th><th class="r">Unit price</th></tr></thead><tbody>' + rows + '</tbody></table></div></details>';
  }
  function jcb(r) { // Job costing budget: same columns and grouping as the old software (category rows with cost codes under them)
    var est = (S.data && S.data.job && S.data.job.estimate) || null, estBy = {};
    ((est && est.lines) || []).forEach(function (l) { (estBy[l.code] = estBy[l.code] || []).push(l); });
    function estItems(ls) { // the original estimate items behind one cost code: description, quantity, unit cost, allowance (read only, same for every client)
      var tot = ls.reduce(function (t, l) { return t + (Number(l.cost) || 0); }, 0);
      return '<table class="bt bf-esttbl"><thead><tr><th>Estimate item</th><th class="r">Qty</th><th>Unit</th><th class="r">Unit cost</th><th>Type</th><th class="r">Cost</th></tr></thead><tbody>' + ls.map(function (l) { var al = /allowance/i.test(l.cost_type || '') || /allowance/i.test(l.title || ''); return '<tr><td><b>' + esc(l.title) + '</b>' + (l.desc ? '<div class="dk-m">' + esc(l.desc) + '</div>' : '') + '</td><td class="r">' + esc(l.qty) + '</td><td>' + esc(l.unit || '') + '</td><td class="r">' + money(l.unit_cost) + '</td><td>' + (al ? '<span class="bf-st bf-draft">Allowance</span>' : esc(l.cost_type || '')) + '</td><td class="r">' + money(l.cost) + '</td></tr>'; }).join('') + '</tbody><tfoot><tr><td colspan="5"><b>Original estimate for this code</b></td><td class="r"><b>' + money(tot) + '</b></td></tr></tfoot></table>'; }
    var cats = {}, order = []; r.budget.forEach(function (x) { var c = x.category || 'Uncategorized'; if (!cats[c]) { cats[c] = []; order.push(c); } cats[c].push(x); });
    order.sort();
    var cols = ['original', 'revised', 'pending', 'committed', 'actual'];
    function sum(a, k) { return a.reduce(function (t, x) { return t + (Number(x[k]) || 0); }, 0); }
    function cells(a) { var v = {}; cols.forEach(function (k) { v[k] = sum(a, k); }); v.projected = sum(a, 'projected'); v.toc = v.projected - v.actual; v.variance = v.revised - v.projected;
      return cols.map(function (k) { return '<td class="r">' + (v[k] ? money(v[k]) : '--') + '</td>'; }).join('') + '<td class="r' + (v.variance < 0 ? ' bf-neg' : '') + '">' + (v.variance ? money(v.variance) : '--') + '</td><td class="r">' + money(v.projected) + '</td><td class="r">' + money(v.toc) + '</td>' + wcell(a); }
    var canWi = !!(S.cfg && S.cfg.can_whatif);
    function wcell(a) { // What-if cost: one editable box per cost code, a sum on group and total rows. Not a real cost.
      if (a.length === 1 && a[0].code && !a[0].isTotal) { var x = a[0]; return '<td class="r bf-wi">' + (canWi ? '<input type="number" min="0" step="1" inputmode="decimal" class="bf-wi-in" data-bf-wi="' + esc(x.code) + '" value="' + (x.whatif == null ? '' : esc(x.whatif)) + '" placeholder="--" aria-label="What-if cost for ' + esc(x.code) + '">' : (x.whatif == null ? '--' : money(x.whatif))) + '</td>'; }
      var any = a.some(function (x) { return x.whatif != null; }); return '<td class="r bf-wi">' + (any ? '<b>' + money(sum(a, 'projected_whatif')) + '</b>' : '--') + '</td>'; }
    var rows = order.map(function (c) { var a = cats[c]; var gi = order.indexOf(c); return '<tr class="grp"><td><button type="button" class="bf-chev" data-bf-grp="' + gi + '" aria-expanded="true" aria-label="Collapse or expand">▾</button> <b>' + esc(c) + '</b></td>' + cells(a) + '</tr>' + a.map(function (x) { var el = estBy[x.code] || []; return '<tr data-bf-gc="' + gi + '"><td style="padding-left:22px">' + (el.length ? '<button type="button" class="bf-chev bf-estb" data-bf-est="' + esc(x.code) + '" aria-expanded="false" title="Show the original estimate items for this cost code" aria-label="Show estimate items for ' + esc(x.code) + '">▸</button> ' : '') + esc(x.code) + (el.length ? ' <small class="dk-m">' + el.length + ' item' + (el.length === 1 ? '' : 's') + '</small>' : '') + '</td>' + cells([x]) + '</tr>' + (el.length ? '<tr class="bf-estrow" data-bf-ge="' + gi + '" hidden><td colspan="10">' + estItems(el) + '</td></tr>' : ''); }).join(''); }).join('');
    var c = r.cost || {}, pr = r.price || {}, mg = pr.revised ? Math.round(r.projected_profit / pr.revised * 100) : 0;
    return '<div class="bf-istrip"><div><small>Revised price</small><b>' + money(pr.revised) + '</b></div><i>−</i><div><small>Projected cost</small><b>' + money(c.projected) + '</b></div><i>=</i><div><small>Projected profit</small><b>' + money(r.projected_profit) + '</b></div><span class="bf-st">' + mg + '% profit margin</span></div>' +
      (r.whatif && r.whatif.count ? '<div class="bf-istrip bf-wistrip"><div><small>What-if projected cost</small><b>' + money(r.whatif.projected_cost) + '</b></div><i>→</i><div><small>What-if projected profit</small><b>' + money(r.whatif.projected_profit) + '</b></div><span class="bf-st">' + (pr.revised ? Math.round(r.whatif.projected_profit / pr.revised * 100) : 0) + '% margin · ' + r.whatif.count + ' what-if line' + (r.whatif.count > 1 ? 's' : '') + ' · test only, not real</span></div>' : '') +
      (r.variance ? '<p class="bf-how"><b>Variance POs:</b> client pays ' + money(r.variance.client) + ' / you pay ' + money(r.variance.builder) + '.</p>' : '') +
      '<div class="tw"><table class="bt"><thead><tr><th>Cost codes</th><th class="r">Original budget costs</th><th class="r">Revised budget costs</th><th class="r">Pending costs</th><th class="r">Committed costs</th><th class="r">Actual costs</th><th class="r">Builder variance</th><th class="r">Projected costs</th><th class="r">Cost to complete</th><th class="r bf-wi-h" title="A made-up cost to test a sub bid. Never changes the real numbers.">What-if cost</th></tr></thead><tbody>' + rows +
      '<tr class="grp"><td><b>Totals</b></td>' + cells(r.budget.map(function (x) { return Object.assign({}, x, { isTotal: true }); })) + '</tr></tbody></table></div>';
  }
  function intakeTag(r) { return r && r.intake && r.intake.needs_review ? ' <span class="bf-st bf-money" title="Drafted from an email. Review and approve.">$ From email: needs your OK</span>' : ''; }
  function badge(s) { var k = String(s).toLowerCase().replace(/\s+/g, '-'); return '<span class="bf-st bf-' + esc(k) + '">' + esc(s) + '</span>'; }
  var LOWP = ['Variance','RFIs','Comments','Client','Created','Files','Builder cost','Viewed','QuickBooks','Due','Paid','Remaining','Billed','Left to bill'];   // less important columns drop out on a phone so price and status stay on screen
  function cc(c) { var k = (c[2] ? 'r' : '') + (LOWP.indexOf(c[0]) >= 0 ? ' lo' : ''); return k.trim() ? ' class="' + k.trim() + '"' : ''; }
  function table(cols, rows, kind, empty, foot) {
    if (!rows.length) return '<p class="dk-empty">' + empty + '</p>';
    if (kind && rows.every(function (r) { return r && r.created_at; })) rows = rows.slice().sort(function (x, y) { return String(y.created_at).localeCompare(String(x.created_at)); });   // newest on top, everywhere (Michael 12/12)
    return '<div class="tw"><table class="bt bf-click"><thead><tr>' + cols.map(function (c) { return '<th' + cc(c) + '>' + c[0] + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr data-bf-open="' + kind + ':' + r.id + '" tabindex="0">' + cols.map(function (c) { var v = c[1](r); return '<td' + cc(c) + ' data-l="' + esc(String(c[0])) + '">' + v + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody>' + (foot ? '<tfoot><tr>' + cols.map(function (c, i) { return '<td' + cc(c) + '><b>' + (i === 0 ? 'Totals' : (foot[c[0]] != null ? foot[c[0]] : '')) + '</b></td>'; }).join('') + '</tr></tfoot>' : '') + '</table></div>';
  }
  function insBadge(v) { return v.insurance_status === 'ok' ? badge('Insured') : v.insurance_status === 'expiring' ? badge('Draft').replace('Draft', 'Expires ' + fdate(v.insurance_expires)) : v.insurance_status === 'expired' ? badge('Void').replace('Void', 'Insurance expired') : '<span class="dk-m">None on file</span>'; }
  var BILL_TABS = [['inbox', 'Inbox', function (b) { return b.display === 'Draft'; }], ['review', 'In Review', function (b) { return /review|pending/i.test(b.display); }], ['ready', 'Ready for Payment', function (b) { return b.display === 'Ready For Payment' || b.display === 'Partially paid' || b.display === 'Available'; }], ['paid', 'Paid', function (b) { return b.display === 'Paid'; }], ['all', 'All Bills', function (b) { return b.display !== 'Draft'; }]];
  function billList(d) {
    var all = d.bills || [], bt = S.bt || (all.some(function (b) { return b.display === 'Draft'; }) ? 'inbox' : 'all'), cur = BILL_TABS.filter(function (t) { return t[0] === bt; })[0] || BILL_TABS[4];
    var bl = all.filter(cur[2]);
    var strip = '<div class="bf-btabs">' + BILL_TABS.map(function (t) { return '<button class="bf-btab" data-bf-bt="' + t[0] + '" aria-selected="' + (t[0] === bt) + '">' + t[1] + ' <span>' + all.filter(t[2]).length + '</span></button>'; }).join('') + '</div>';
    return strip + '<div class="bf-bar"><label class="bf-btn alt bf-file">Snap receipt<input type="file" accept="image/*" capture="environment" multiple hidden data-bf-rcpt></label><span class="dk-m">' + (S.billsOnly ? 'Company expenses with no job: a team lunch, office supplies, fuel. Snap the receipt and it is recorded as paid on the company card.' : 'Receipts and supplier bills that aren’t on a purchase order. Paid amounts count as actual cost. For a PO, record the bill on the PO.') + '</span></div>' +
      table([['Bill', function (r) { return esc(r.number); }], ['Title', function (r) { return esc(r.title); }], ['Pay to', function (r) { return esc(r.vendor.name); }], ['Status', function (r) { return badge(r.display) + intakeTag(r); }], ['Amount', function (r) { return money(r.totals.amount); }, 1], ['Paid', function (r) { return money(r.totals.paid); }, 1], ['Remaining', function (r) { return money(r.totals.remaining); }, 1], ['Due', function (r) { return fdate(r.due_date); }]], bl, 'bill', 'Nothing here.');
  }
  function poNo(n) { var m = /(\d+)\s*$/.exec(String(n || '')); return m ? 'PO ' + m[1] : String(n || ''); }   // staff read a PO as "PO 0115" everywhere, the same as the vendor does
  // the job a bill sits on: always shown; a draft or in-review bill can be moved to another job the person can use (its PO link and cost code are cleared, they belong to the old job)
  function billJobRow(b, ro) {
    var cur = S.job && S.job.id, jobs = (S.jobs || []).filter(function (j) { return j.id !== cur; });
    var name = (S.job && S.job.name) || cur;
    if (ro || !b.id || (b.status !== 'draft' && b.status !== 'review') || !jobs.length) return '<label>Job<input value="' + esc(name) + '" disabled></label>';
    return '<label>Job<select data-bjob><option value="">' + esc(name) + '</option>' + jobs.map(function (j) { return '<option value="' + esc(j.id) + '">Move to ' + esc(j.name) + '</option>'; }).join('') + '</select></label>';
  }
  function openBill(id) {
    var rec = id ? (S.data.bills || []).filter(function (x) { return x.id === id; })[0] : null;
    var b = rec ? JSON.parse(JSON.stringify(rec)) : { title: '', vendor: { name: '' }, cost_code: '', amount: '', bill_date: ymd(new Date()), due_date: '', notes: '', status: 'draft', payments: [], events: [] };
    var m = document.createElement('div'); m.className = 'bf-modal'; document.documentElement.classList.add('bf-lock');
    var ro = b.status === 'void';   // Approve shows only when the server will take it: full approvers always; a person with the approve-bills switch only for a plain bill (the reason a bill waits for an owner is shown instead)
    function canAppr() { var c = S.cfg; if (c.can_approve_act) return true; return !!c.can_approve_bill && !b._hold; }   // never show an Approve that the server will refuse (a person without the money right sends it for review instead)
    function close() { m.remove(); document.documentElement.classList.remove('bf-lock'); }
    function paint() {
      var t = b.totals || { amount: n2(b.amount), paid: 0, remaining: n2(b.amount) };
      m.innerHTML = '<div class="bf-panel"><div class="bf-head"><div><b>Bill ' + esc(b.number || '(new)') + '</b> ' + badge(b.display || 'Draft') + '</div><button class="bf-x big" data-x>×</button></div><div class="bf-body"><form class="bf-form" data-bform><fieldset ' + (ro ? 'disabled' : '') + '>' + billJobRow(b, ro) + '<label>Title<input data-b="title" value="' + esc(b.title) + '"></label><div class="bf-row"><label>Pay to<input data-b="vendor.name" list="bf-vendors" value="' + esc(b.vendor.name) + '"></label><label>Cost code' + codeSelB(b.cost_code, 'data-b="cost_code"', ro) + '</label></div><div class="bf-row"><label>Amount <b class="bf-st bf-money">' + money(b.amount) + '</b><input data-b="amount" inputmode="decimal" value="' + esc(b.amount) + '"></label><label>Bill date<input data-b="bill_date" type="date" value="' + esc(b.bill_date) + '"></label><label>Due<input data-b="due_date" type="date" value="' + esc(b.due_date) + '"></label></div><label>Notes<input data-b="notes" value="' + esc(b.notes) + '"></label><div class="bf-row"><label>Purchase order<select data-b="po_id"><option value="">Not on a PO</option>' + (S.data.pos || []).filter(function (x) { return x.status !== 'void'; }).map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === b.po_id ? ' selected' : '') + '>' + esc(poNo(x.number) + ' ' + x.title) + '</option>'; }).join('') + '</select></label>' + (b.po_id ? '<label>PO line<select data-b="po_line"><option value="">Whole PO</option>' + ((((S.data.pos || []).filter(function (x) { return x.id === b.po_id; })[0] || {}).lines) || []).map(function (l, i) { return '<option value="' + i + '"' + (String(b.po_line) === String(i) ? ' selected' : '') + '>' + esc((l.desc || 'Line ' + (i + 1)) + (l.cost_code ? ' (' + l.cost_code + ')' : '')) + '</option>'; }).join('') + '</select></label>' : '') + '</div></fieldset></form><datalist id="bf-vendors">' + (S.vendors || []).map(function (v) { return '<option value="' + esc(v.name) + '">'; }).join('') + '</datalist><datalist id="bf-codes">' + (S.data.rollup.budget || []).map(function (x) { return '<option value="' + esc(x.code) + '">'; }).join('') + '</datalist>' +
        (b.status === 'approved' ? '<h4>Payments</h4>' + (b.payments.length ? '<div class="tw"><table class="bt"><thead><tr><th>Date</th><th>Method</th><th>Ref</th><th class="r">Amount</th><th></th></tr></thead><tbody>' + b.payments.map(function (p) { return '<tr><td>' + fdate(p.date) + '</td><td>' + esc(p.method || (act === 'bill_delete' ? 'Not paid yet' : '')) + '</td><td>' + esc(p.ref) + '</td><td class="r">' + money(p.amount) + '</td><td><button class="bf-x" data-delpay="' + p.id + '">×</button></td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="dk-empty">None yet.</p>') + (t.remaining > 0.004 ? '<form class="bf-form bf-inline" data-bpay><input name="amount" inputmode="decimal" value="' + t.remaining + '" required><input name="date" type="date" value="' + ymd(new Date()) + '"><input name="method" placeholder="Method (card, check, ACH)"><input name="ref" placeholder="Ref"><button class="bf-btn" type="submit">Record payment</button></form>' : '') : '') +
        (b._hold ? '<p class="bf-warn">' + (S.cfg.can_approve_act ? 'Check before approving: ' : 'An owner approves this one: ') + esc(b._hold) + '.</p>' : '') + (b.possible_duplicate ? '<p class="bf-warn">This looks like a receipt already entered (' + esc(b.possible_duplicate.number) + '). Check before approving.</p>' : '') + (b.receipt_ref ? '<h4>Receipt photo</h4><div class="bf-rcpt" data-rimg>Loading photo…</div>' : '') + (b.id ? commentsBox(b) : '') + '<details class="fold sub"><summary><h3>History</h3></summary><ul class="bf-hist">' + (b.events || []).slice().reverse().map(function (e) { return '<li><time>' + ftime(e.at) + '</time> <b>' + esc(e.who) + '</b> ' + esc(e.what) + '</li>'; }).join('') + '</ul></details></div><div class="bf-foot">' + (ro ? '' : '<button class="bf-btn" data-bact="save">Save</button>' + (b.status === 'draft' && b.id ? '<button class="bf-btn alt" data-bact="review">Send for review</button>' : '') + (b.status === 'review' ? '<button class="bf-btn alt" data-bact="back">Back to draft</button>' : '') + ((b.status === 'draft' || b.status === 'review') && b.id && canAppr() ? '<button class="bf-btn" data-bact="approve">Approve</button>' : '') + (b.id && b.status === 'draft' ? '<button class="bf-btn alt" data-bact="delete">Delete</button>' : '') + (b.status === 'approved' && !b.payments.length ? '<button class="bf-btn alt" data-bact="void">Void</button>' : '')) + '<button class="bf-btn alt" data-x>Close</button></div></div>';
    }
    function act(a, extra) { return call('POST', 'bill/act', Object.assign({ job: S.job.id, id: b.id, action: a }, extra || {})).then(function (r) { if (!r.ok) { flash(r.error, true); return; } if (r.deleted) { close(); flash('Deleted.'); load(); return; } b = r.bill; flash(a === 'payment' ? 'Payment recorded.' : a === 'approve' ? 'Approved.' : 'Done.'); paint(); load(); }); }
    function save() { return call('POST', 'bill/save', { job: S.job.id, id: b.id, title: b.title, vendor: b.vendor, cost_code: b.cost_code, amount: b.amount, bill_date: b.bill_date, due_date: b.due_date, notes: b.notes, po_id: b.po_id, po_line: b.po_line }).then(function (r) { if (!r.ok) { flash(r.error, true); return null; } b = r.bill; flash('Saved ' + b.number + '.'); paint(); holdLoad(); load(); return b; }); }
    function holdLoad() { if (!b.id || (b.status !== 'draft' && b.status !== 'review')) { b._hold = null; return; } call('GET', 'bill/hold?job=' + encodeURIComponent(S.job.id) + '&id=' + encodeURIComponent(b.id)).then(function (r) { b._hold = r && r.ok ? r.reason : null; paint(); }); }
    m.addEventListener('input', function (e) { var k = e.target.dataset.b; if (k) { if (k === 'vendor.name') b.vendor.name = e.target.value; else b[k] = e.target.value; } });
    m.addEventListener('change', function (e) { if (e.target.hasAttribute('data-bjob')) { var to = e.target.value; if (!to) return; save().then(function (r) { if (!r) return; call('POST', 'bill/act', { job: S.job.id, id: b.id, action: 'move_job', to_job: to }).then(function (x) { if (!x.ok) { flash(x.error, true); e.target.value = ''; return; } close(); flash('Moved to ' + (S.jobs.filter(function (j) { return j.id === to; })[0] || {}).name + ' as ' + x.bill.number + '. Pick its cost code and PO there.'); load(); }); }); return; } if (e.target.dataset.b === 'po_id') { b.po_line = null; paint(); photo(); } });
    m.addEventListener('click', function (e) { var t = e.target, x;
      if (t.closest('[data-x]')) return close();
      if ((x = t.closest('[data-bact]'))) { var a = x.dataset.bact; if (a === 'save') save(); else if (a === 'review') save().then(function (r) { if (r) act('review'); }); else if (a === 'back') act('back_to_draft'); else if (a === 'approve') save().then(function (r) { if (r) act('approve'); }); else if (a === 'void') { if (confirm('Void this bill?')) act('void'); } else if (a === 'delete') { if (confirm('Delete this draft?')) act('delete'); } return; }
      if ((x = t.closest('[data-delpay]'))) act('payment_delete', { payment_id: x.dataset.delpay }); });
    m.addEventListener('submit', function (e) { e.preventDefault(); if (e.target.hasAttribute('data-bf-comment')) { var cf = e.target; call('POST', 'comment/add', { job: S.job.id, kind: 'bill', id: b.id, text: cf.text.value }).then(function (r) { if (!r.ok) return flash(r.error, true); b.comments = r.comments; paint(); photo(); }); return; } if (e.target.hasAttribute('data-bpay')) { var f = e.target; act('payment', { amount: f.amount.value, date: f.date.value, method: f.method.value, ref: f.ref.value }); } });
    function photo() { var h = m.querySelector('[data-rimg]'); if (!h || !b.receipt_ref || h.dataset.done) return; h.dataset.done = 1; call('GET', 'receipt/img?job=' + encodeURIComponent(S.job.id) + '&id=' + encodeURIComponent(b.receipt_ref)).then(function (r) { if (!r.ok) { h.textContent = 'Photo not available.'; return; } h.innerHTML = '<img alt="Receipt" src="data:' + r.mime + ';base64,' + r.image + '">'; }); }
    paint(); S.el.appendChild(m); photo(); holdLoad();
  }
  // phone photo -> smaller JPEG -> service reads it -> draft bill
  function shrink(file) {
    return new Promise(function (ok, no) {
      var img = new Image(), u = URL.createObjectURL(file);
      img.onload = function () { var m = 1600, sc = Math.min(1, m / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', 0.8).split(',')[1]); };
      img.onerror = function () { URL.revokeObjectURL(u); no(new Error('That file is not a photo I can open.')); };
      img.src = u;
    });
  }
  function uploadReceipts(files) {
    var list = [].slice.call(files), n = 0, bad = 0, dup = 0;
    flash('Reading ' + list.length + ' receipt' + (list.length > 1 ? 's' : '') + '…');
    return list.reduce(function (p, f) {
      return p.then(function () { return shrink(f).then(function (b64) { return call('POST', 'receipt/upload', { job: S.job.id, mime: 'image/jpeg', image: b64 }); }).then(function (r) { if (r.ok) { n++; if (r.bill && r.bill.possible_duplicate) dup++; if (r.bill && !r.read) bad++; } else bad++; }).catch(function () { bad++; }); });
    }, Promise.resolve()).then(function () { flash(n + ' receipt' + (n === 1 ? '' : 's') + ' added as draft ' + (n === 1 ? 'bill' : 'bills') + '. Check ' + (n === 1 ? 'it' : 'each one') + ', then approve.' + (dup ? ' ' + dup + ' may be duplicates.' : '') + (bad ? ' ' + bad + ' could not be read; open them and fill in the details.' : ''), bad > 0); return load(); });
  }
  function vendorTab() {
    var vs = S.vendors || [], ev = S.vEdit || null;
    var f = '<form class="bf-form" data-bf-vendor><input type="hidden" name="id" value="' + esc(ev ? ev.id : '') + '"><div class="bf-row"><label>Name<input name="name" required value="' + esc(ev ? ev.name : '') + '"></label><label>Trade<input name="trade" value="' + esc(ev ? ev.trade : '') + '"></label></div><div class="bf-row"><label>Email<input name="email" type="email" value="' + esc(ev ? ev.email : '') + '"></label><label>Phone<input name="phone" value="' + esc(ev ? ev.phone : '') + '"></label></div><div class="bf-row"><label>Insurance expires<input name="insurance_expires" type="date" value="' + esc(ev ? ev.insurance_expires : '') + '"></label><label class="bf-chk"><input name="w9_on_file" type="checkbox" ' + (ev && ev.w9_on_file ? 'checked' : '') + '> W-9 on file</label></div><div class="bf-row"><label>Workers comp expires<input name="workers_comp_expires" type="date" value="' + esc(ev ? ev.workers_comp_expires : '') + '"></label><label>Payment method<input name="payment_method" list="bf-paym" value="' + esc(ev ? ev.payment_method : '') + '"></label><label>Trade agreement<select name="trade_agreement"><option value="">None</option><option value="sent"' + (ev && ev.trade_agreement === 'sent' ? ' selected' : '') + '>Sent</option><option value="signed"' + (ev && ev.trade_agreement === 'signed' ? ' selected' : '') + '>Signed</option></select></label></div><datalist id="bf-paym"><option>Check</option><option>ACH</option><option>Wire</option><option>Card</option></datalist><label>More contacts (one per line: name, role, phone, email)<textarea name="contacts" rows="2">' + esc(ev ? (ev.contacts || []).map(function (c) { return [c.name, c.role, c.phone, c.email].join(', '); }).join('\n') : '') + '</textarea></label><label>Notes<input name="notes" value="' + esc(ev ? ev.notes : '') + '"></label><div class="bf-bar"><button class="bf-btn" type="submit">' + (ev ? 'Save changes' : 'Add vendor') + '</button>' + (ev ? '<button class="bf-btn alt" type="button" data-bf-vcancel>Cancel</button>' : '') + '</div></form>';
    var t = vs.length ? '<div class="tw"><table class="bt"><thead><tr><th>Name</th><th>Trade</th><th>Email</th><th>Phone</th><th>Insurance</th><th>Workers comp</th><th>Pays by</th><th>Agreement</th><th>W-9</th><th></th></tr></thead><tbody>' + vs.map(function (v) { return '<tr><td>' + esc(v.name) + '</td><td>' + esc(v.trade) + '</td><td>' + esc(v.email) + '</td><td>' + esc(v.phone) + '</td><td>' + insBadge(v) + '</td><td>' + insBadge({ insurance_status: v.workers_comp_status, insurance_expires: v.workers_comp_expires }) + '</td><td>' + esc(v.payment_method || '') + '</td><td>' + esc(v.trade_agreement === 'signed' ? 'Signed' : v.trade_agreement === 'sent' ? 'Sent' : '') + '</td><td>' + (v.w9_on_file ? 'Yes' : '') + '</td><td><button class="link" data-bf-vedit="' + esc(v.id) + '">Edit</button> <button class="bf-x" data-bf-vdel="' + esc(v.id) + '" title="Remove">×</button></td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="dk-empty">No vendors yet. Add the subs and suppliers you use; they show up when you make a purchase order.</p>';
    return '<div class="bf-bar"><span class="dk-m">Everyone you buy from, shared by all jobs.</span></div>' + t + '<details class="fold sub"' + (ev || !vs.length ? ' open' : '') + '><summary><h3>' + (ev ? 'Edit vendor' : 'Add a vendor') + '</h3></summary>' + f + '</details>';
  }
  function poList(d) {
    return '<div class="bf-bar"><button class="bf-btn" data-bf-new="po">+ Purchase order</button><span class="dk-m">Approved POs count as committed costs.</span></div>' +
      table([['PO #', function (r) { return esc(poNo(r.number)) + (r.imported ? ' <small class="bf-imp">Imported</small>' : ''); }], ['Title', function (r) { return esc(r.title); }], ['Status', function (r) { return badge(r.display); }], ['Work', function (r) { return r.status === 'void' ? '' : esc(r.work_status === 'complete' ? 'Complete' : 'Not complete'); }], ['Performed by', function (r) { return esc(r.vendor.name); }], ['Variance', function (r) { var cs = []; (r.lines || []).forEach(function (l) { if (l.variance_code && cs.indexOf(l.variance_code) < 0) cs.push(l.variance_code); }); return esc(cs.join(', ')); }], ['Cost', function (r) { return money(r.totals.cost); }, 1], ['Billed', function (r) { return money(r.totals.billed != null ? r.totals.billed : r.totals.paid); }, 1], ['Paid', function (r) { return money(r.totals.paid); }, 1], ['Left to bill', function (r) { return money(r.totals.remaining); }, 1]], d.pos, 'po', 'No purchase orders yet.');
  }
  function coList(d) {
    var rf = d.rfis || [], poN = {}; (d.pos || []).forEach(function (p) { poN[p.id] = p.number; });
    var cl = (d.job.client && d.job.client.name) || '';
    var tc = 0, tp = 0; d.cos.forEach(function (c) { if (c.status !== 'void') { tc += c.totals.builder; tp += c.totals.price; } });
    var rows = d.cos.slice().sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); });
    var cols = [['CO ID', function (r) { return esc(r.number) + (r.imported ? ' <small class="bf-imp">Imported</small>' : ''); }], ['Title', function (r) { return esc(r.title); }],
      ['RFIs', function (r) { return rf.filter(function (x) { return x.link_kind === 'co' && x.link_id === r.id; }).length || ''; }], ['Comments', function (r) { return (r.comments || []).length || ''; }],
      ['Client', function () { return esc(cl); }], ['Created', function (r) { return fdate((r.created_at || '').slice(0, 10)); }], ['Files', function (r) { return (r.attachments || []).length || ''; }],
      ['Builder cost', function (r) { return money(r.totals.builder); }, 1], ['Total price', function (r) { return money(r.totals.price); }, 1],
      ['Status', function (r) { return badge(r.superseded ? 'Replaced' : r.status === 'pending' ? 'Waiting on client' : r.status.charAt(0).toUpperCase() + r.status.slice(1)) + intakeTag(r); }],
      ['Status changed', function (r) { return fdate((r.decided_at || r.sent_at || r.created_at || '').slice(0, 10)); }],
      ['Related POs', function (r) { return esc((r.po_ids || []).map(function (id) { return poN[id]; }).filter(Boolean).join(', ')); }],
      ['Signed', function (r) { var sg = (r.signers || []).filter(function (x) { return x.status === 'approved'; }); return sg.length ? fdate((sg[sg.length - 1].signed_at || '').slice(0, 10)) + (sg.length < (r.signers || []).length ? ' (' + sg.length + '/' + r.signers.length + ')' : '') : ''; }],
      ['Evidence', function (r) { return r.approval_pdf ? '<button class="link" type="button" data-bf-fdl="' + esc(r.approval_pdf) + '">Approval PDF</button>' : '';}],
      ['', function (r) { return '<button class="bf-btn alt sm" type="button" data-bf-open="co:' + esc(r.id) + '">' + (r.status === 'draft' || r.status === 'pending' ? 'Edit' : 'View') + '</button>'; }]];
    var h = waitCard(d) + billingCard(d) + '<div class="bf-bar"><button class="bf-btn" data-bf-new="co">+ Change order</button><span class="dk-m">Approved changes raise the contract price and the budget.</span></div>' + table(cols, rows, 'co', 'No change orders yet.');
    if (rows.length) h += '<p class="dk-m" style="text-align:right"><b>Totals</b> · builder cost ' + money(tc) + ' · total price ' + money(tp) + ' (void excluded)</p>';
    return h;
  }
  function waitCard(d) {   // in-app reminder only: nothing is sent to the client. Sent change orders still unsigned after 3 days.
    var cut = Date.now() - 3 * 864e5;
    var rows = (d.cos || []).filter(function (c) { return c.status === 'pending' && c.sent_at && Date.parse(c.sent_at) < cut; });
    if (!rows.length) return '';
    return '<div class="bf-ready"><b>Still waiting on the client · ' + rows.length + '</b>' + rows.map(function (c) { var n = Math.floor((Date.now() - Date.parse(c.sent_at)) / 864e5); return '<div class="bf-ready-row" data-bf-rowopen="co:' + esc(c.id) + '" tabindex="0" role="button"><span>' + esc(c.number) + ' ' + esc(c.title) + ' · sent ' + n + ' days ago</span></div>'; }).join('') + '<div class="dk-m">Worth a call. Nothing is sent from here.</div></div>';
  }
  function drawCard(d) {   // drafted invoices (a due draw or a signed change order) waiting for ONE tap that approves and sends them to the client
    var rows = (d.invoices || []).filter(function (i) { return i.approval && i.approval.status === 'awaiting_approval' && i.status === 'draft'; });
    if (!rows.length) return '';
    var st = S.cfg.settings, can = st.can_release_invoice != null ? st.can_release_invoice : (st.can_approve_draw != null ? st.can_approve_draw : st.can_send_invoice);
    return '<div class="bf-ready"><b>Invoices ready to send · ' + rows.length + '</b>' + rows.map(function (i) { var to = i.client && (i.client.name || i.client.email); return '<div class="bf-ready-row" data-bf-rowopen="inv:' + esc(i.id) + '" tabindex="0" role="button"><span>' + esc(i.title) + ' · ' + money(i.totals ? i.totals.total : i.flat_amount) + (to ? ' · to ' + esc(to) : '') + '<br><small class="dk-m">' + esc(i.approval.because || 'Ready') + '</small></span>' + (can ? '<span class="bf-ready-btns"><button class="bf-btn" data-bf-drw="approve:' + esc(i.id) + '">Approve and send to client</button><button class="bf-btn alt" data-bf-drw="dismiss:' + esc(i.id) + '">Not now</button></span>' : '<small class="dk-m">Waiting on the approver</small>') + '</div>'; }).join('') + '<small class="dk-m">One tap sends it to the client. It does not wait for QuickBooks; it is listed under "QuickBooks changes" until it is entered there.</small></div>';
  }
  function billingCard(d) {
    var rows = (d.cos || []).filter(function (c) { return c.billing && c.billing.status === 'awaiting_approval'; });
    if (!rows.length) return '';
    var can = S.cfg.settings.can_send_invoice;
    return '<div class="bf-ready"><b>Signed change orders to bill · ' + rows.length + '</b>' + rows.map(function (c) { return '<div class="bf-ready-row" data-bf-rowopen="co:' + esc(c.id) + '" tabindex="0" role="button"><span>' + esc(c.number) + ' ' + esc(c.title) + ' · ' + money(c.billing.amount) + '</span>' + (can ? '<span class="bf-ready-btns"><button class="bf-btn" data-bf-bill="approve:' + esc(c.id) + '">Approve billing</button><button class="bf-btn alt" data-bf-bill="dismiss:' + esc(c.id) + '">Not now</button></span>' : '<small class="dk-m">Waiting on the approver</small>') + '</div>'; }).join('') + '<small class="dk-m">Approving drafts the invoice at once (it never waits for QuickBooks). Send it with one tap under "Invoices ready to send".</small></div>';
  }
  function invReady(d) {
    var rows = (d.invoices || []).filter(function (i) { return i.status === 'draft' && i.draw_id && !i.approval; });
    if (!rows.length) return '';
    var can = S.cfg.settings.can_send_invoice;
    return '<div class="bf-ready"><b>Ready for approval · ' + rows.length + '</b>' + rows.map(function (i) { return '<div class="bf-ready-row" data-bf-rowopen="inv:' + esc(i.id) + '" tabindex="0" role="button"><span>' + esc(i.title) + ' · ' + money(i.totals.total) + (i.client && i.client.name ? ' · ' + esc(i.client.name) : '') + '</span><button class="bf-btn" data-bf-open="inv:' + esc(i.id) + '">' + (can ? 'Review & send' : 'Review') + '</button></div>'; }).join('') + (can ? '' : '<small class="dk-m">Only ' + esc((S.cfg.settings.invoice_approvers || []).join(', ') || 'the approver') + ' can send.</small>') + '</div>';
  }
  // ---------- QuickBooks panel (owner only): connect, keys, test, sync. All the work is done by the finance worker; this only shows state and presses its buttons.
  function qbLoad() { if (S.qb && (S.qb.loading || S.qb.data || S.qb.err)) return; var keep = S.qb || {}; S.qb = { loading: true, steps: keep.steps, link: keep.link }; call('GET', 'accounting/status').then(function (r) { S.qb = { data: r.ok ? r : null, err: r.ok ? '' : r.error, steps: keep.steps, link: keep.link }; draw(); }); }
  function qbPanel() {
    if (!S.cfg.user || S.cfg.user.role !== 'owner') return '';
    qbLoad(); var q = S.qb || {}, d = q.data, h = '<details class="fold sub bf-qbp" open><summary><h3>QuickBooks</h3></summary>';
    if (!d) return h + '<p class="dk-m">' + (q.err ? esc(q.err) : 'Loading…') + '</p></details>';
    var sb = d.environment !== 'production', ok = function (v, t, f) { return '<li>' + (v ? '✓ ' + t : '○ ' + f) + '</li>'; };
    h += '<p><span class="bf-qbtag' + (sb ? '' : ' live') + '">' + (sb ? 'SANDBOX (test company, no real money)' : 'LIVE') + '</span></p><ul class="bf-qbl">' +
      ok(d.keys_installed, 'App keys installed', 'App keys not installed yet') + ok(d.connected, 'Connected' + (d.company ? ' to ' + esc(d.company) : ''), 'Not connected to a QuickBooks company') +
      ok(d.switch_on, 'Sending invoices to QuickBooks is ON', 'Sending invoices to QuickBooks is OFF (use the checkbox above when ready)') + '</ul>' +
      (d.last_sync ? '<small class="dk-m">Last sync ' + esc(ftime(d.last_sync)) + (d.last_report ? ' · sent ' + d.last_report.pushed + ', payments in ' + d.last_report.pulled + (d.last_report.flagged ? ', check ' + d.last_report.flagged : '') : '') + '</small>' : '') +
      (d.last_error ? '<p class="bf-warn">' + esc(d.last_error) + '</p>' : '') + '<div class="bf-bar">';
    if (!d.keys_installed) h += '<button class="bf-btn" data-bf-qb="keys:sandbox">Add sandbox keys</button>';
    else if (!d.connected) h += '<button class="bf-btn" data-bf-qb="connect">Connect QuickBooks</button><button class="bf-btn alt" data-bf-qb="kyle">Make a link for Kyle</button>';
    else h += (sb ? '<button class="bf-btn" data-bf-qb="selftest">Run sandbox test</button>' : '') + '<button class="bf-btn alt" data-bf-qb="sync">Sync now</button><button class="bf-btn alt" data-bf-qb="paycheck">Check QuickBooks Payments</button><button class="bf-btn alt" data-bf-qb="disconnect">Disconnect</button>';
    h += '</div>';
    if (d.keys_installed) h += '<small class="dk-m"><a href="#" data-bf-qb="keys:production">Production keys link</a></small>';
    if (q.busy) h += '<p class="dk-m">Working…</p>';
    if (q.link) h += '<div class="bf-ready"><b>' + esc(q.link.label) + '</b><input readonly value="' + esc(q.link.url) + '" onclick="this.select()"><div class="bf-bar"><button class="bf-btn" data-bf-qb="copy">Copy link</button>' + (navigator.share ? '<button class="bf-btn alt" data-bf-qb="share">Share…</button>' : '') + '</div><small class="dk-m">' + esc(q.link.note) + '</small></div>';
    if (q.steps) h += '<ul class="bf-qbl">' + q.steps.map(function (s) { return '<li>' + (s.ok ? '✓ ' : '✗ ') + esc(s.name) + (s.detail ? ' · <small>' + esc(s.detail) + '</small>' : '') + '</li>'; }).join('') + '</ul>';
    h += '<small class="dk-m">Help: <a href="mailto:support@buildflowai.io">support@buildflowai.io</a></small>';
    return h + '</details>';
  }
  function qbAct(a) {
    var q = S.qb || (S.qb = {}); var done = function () { q.busy = false; q.data = null; q.err = ''; q.loading = false; draw(); };
    if (a === 'copy' || a === 'share') { var u = q.link && q.link.url; if (!u) return; if (a === 'share' && navigator.share) { navigator.share({ url: u, title: q.link.label }).catch(function () {}); return; } (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () { flash('Link copied.'); }, function () { flash('Press and hold the link to copy it.', true); }); return; }
    if (a === 'disconnect' && !confirm('Disconnect QuickBooks? Nothing in QuickBooks is deleted. Sending invoices there turns off.')) return;
    q.busy = true; q.steps = a === 'selftest' ? null : q.steps; draw();
    var p = a.split(':'), path = { connect: 'connect-link', kyle: 'connect-link', keys: 'keys-link', selftest: 'selftest', sync: 'sync', paycheck: 'payments-check', disconnect: 'disconnect' }[p[0]];
    call('POST', 'accounting/' + path, p[0] === 'keys' ? { env: p[1] } : {}).then(function (r) {
      if (!r.ok && r.ok !== undefined && !r.steps) { q.busy = false; draw(); return flash(r.error || 'Did not work', true); }
      if (p[0] === 'connect' || p[0] === 'keys') { window.location.href = r.link; return; }
      if (p[0] === 'kyle') { q.link = { url: r.link, label: 'Connect link for Kyle (one use, ' + r.expires_in_days + ' days)', note: 'Kyle opens this on his phone or computer, signs in to QuickBooks and taps Connect. It is not sent to anyone from here.' }; q.busy = false; draw(); return; }
      if (p[0] === 'selftest') { q.steps = r.steps; flash(r.ok ? 'Sandbox test passed.' : 'Sandbox test stopped. See below.', !r.ok); }
      else if (p[0] === 'sync') flash('Synced. Sent ' + r.pushed.length + ', payments in ' + r.pulled.length + (r.errors.length ? ', problems ' + r.errors.length : '') + '.', !!r.errors.length);
      else if (p[0] === 'paycheck') { q.steps = [{ ok: !!r.enabled_guess, name: r.enabled_guess ? 'QuickBooks Payments looks turned on' : 'QuickBooks Payments does not look turned on', detail: Object.keys(r.online_payment_flags || {}).map(function (k) { return k + ': ' + r.online_payment_flags[k]; }).join(', ') }]; }
      done();
    });
  }
  function swPanel() { // owner on/off switches (Kyle or Mary): flip a feature for the team without asking BuildFlowAI
    var w = S.cfg.switches; if (!w || !w.can_edit) return '';
    return '<details class="fold sub bf-iset bf-sw"><summary><h3>Feature switches</h3></summary><p class="dk-m">You can turn these on or off yourself. They apply to the whole team right away.</p>' +
      '<label class="bf-chk"><input type="checkbox" data-bf-sw="whatif"' + (w.whatif ? ' checked' : '') + '> What-if costs on Job Costing (a made-up cost per line and a second profit number; never changes real numbers or QuickBooks)</label>' +
      '<div><button type="button" class="bf-btn alt" data-bf-rm="list">Removed items (restore)</button><div data-bf-rmbox></div></div>' +
      '<label class="bf-chk"><input type="checkbox" data-bf-sw="money_gate"' + (w.money_gate ? ' checked' : '') + '> Owner OK required before staff money changes apply</label></details>';
  }
  function invSettings() {
    if (!S.cfg.user || (S.cfg.user.role !== 'owner' && S.cfg.user.login_role !== 'owner')) return '';
    var st = S.cfg.settings;
    return '<details class="fold sub bf-iset"><summary><h3>Invoice settings</h3></summary><label>Who sends invoices (names, comma separated; blank = any approver)<input data-bf-iapp value="' + esc((st.invoice_approvers || []).join(', ')) + '"></label><label class="bf-chk"><input type="checkbox" data-bf-iqb' + (st.qbo && st.qbo.enabled ? ' checked' : '') + '> Hand sent invoices to QuickBooks (turn on after QuickBooks is connected)</label>' + (S.cfg.user && S.cfg.user.role === 'owner' ? '<label class="bf-chk"><input type="checkbox" data-bf-igoogle' + (st.require_google ? ' checked' : '') + '> Money screens need Google sign-in (people who signed in by emailed link cannot open invoices or payments)</label>' : '') + '<button class="bf-btn alt" data-bf-isave>Save</button></details>' + (S.cfg.user && S.cfg.user.role === 'owner' ? '<details class="fold sub bf-bank" data-bf-bank><summary><h3>Pay by bank (small invoices)</h3></summary><div data-bf-bankbody class="muted">Open to load.</div></details>' : '');
  }
  function invFoot(d) { var a = (d.invoices || []).filter(function (i) { return i.status !== 'void'; }), t = function (f) { return money(a.reduce(function (x, i) { return x + n2(f(i)); }, 0)); }; return { Total: t(function (i) { return i.totals.total; }), Paid: t(function (i) { return i.totals.paid; }), 'Balance due': t(function (i) { return i.totals.balance; }) }; }
  function overBillWarn(d, extra) {   // C2: billed above the contract price plus approved changes. A warning for staff only; nothing is blocked
    var M = d && d.rollup && d.rollup.money; if (!M) return '';
    var over = M.over_billed ? n2(M.over_by) : 0, add = n2(extra || 0), after = Math.max(0, n2(M.invoiced) + add - n2(M.client_total));
    if (extra == null) return over > 0 ? '<p class="bf-warn">This job is billed ' + money(over) + ' above its contract price plus approved changes (billed ' + money(M.invoiced) + ', contract ' + money(M.client_total) + '). Check the contract price or add the change order.</p>' : '';
    return after > 0.004 ? '<p class="bf-warn">Sending this invoice makes the job billed ' + money(after) + ' above its contract price plus approved changes (billed ' + money(n2(M.invoiced) + add) + ', contract ' + money(M.client_total) + '). You can still send it; check the contract price or add the change order first.</p>' : '';
  }
  function invStrip(d) {
    var M = d.rollup && d.rollup.money, rev = M ? M.revised : d.rollup.price.revised, paid = M ? M.paid : (d.invoices || []).reduce(function (t, i) { return t + (i.status === 'void' ? 0 : n2(i.totals.paid)); }, 0), left = M ? M.remaining : rev - paid;   // C2: the money comes from finance's one answer (rollup.money); the old sum stays only for a worker that does not send it
    return '<div class="bf-istrip"><div><small>Total revised price</small><b>' + money(rev) + '</b></div><i>−</i><div><small>Payments</small><b>' + money(paid) + '</b></div><i>=</i><div><small>Remaining balance</small><b>' + money(left) + '</b></div></div>' + overBillWarn(d);
  }
  function invList(d) {
    return invStrip(d) + drawCard(d) + billingCard(d) + invReady(d) + invSettings() + swPanel() + qbPanel() + '<div class="bf-bar"><button class="bf-btn" data-bf-new="inv">+ Invoice</button><button class="bf-btn alt" data-bf-draws>Payment schedule</button><button class="bf-btn alt" data-bf-qb>QuickBooks export</button></div>' +
      table([['Invoice', function (r) { return esc(r.number) + (r.imported ? ' <small class="bf-imp">Imported</small>' : ''); }], ['Title', function (r) { var ds = r.description || ''; return esc(r.title) + (ds && String(r.title || '').indexOf(ds) < 0 ? '<br><small class="dk-m">' + esc(ds) + '</small>' : ''); }], ['Status', function (r) { return badge(r.display); }], ['Total', function (r) { return money(r.totals.total); }, 1], ['Paid', function (r) { return money(r.totals.paid); }, 1], ['Balance due', function (r) { return money(r.totals.balance); }, 1], ['Viewed', function (r) { return r.viewed_at ? 'Yes' : ''; }], ['Due', function (r) { return fdate(r.due_date); }], ['QuickBooks', function (r) { return r.qb && r.qb.status === 'synced' ? 'Synced' : r.qb && (r.qb.status === 'ready' || r.qb.status === 'queued') ? (r.qb.status === 'queued' ? 'Queued' : 'Ready') : '—'; }]], (d.invoices || []).slice().sort(function (a, b) { return String(a.number).localeCompare(String(b.number), undefined, { numeric: true }); }), 'inv', 'No invoices yet.', invFoot(d));
  }

  // ---------- editor (one panel for all three, same grid as the current job software)
  function blankLine(kind) { return { desc: '', cost_type: '', cost_code: '', qty: 1, unit: '', unit_cost: '', markup_pct: kind === 'po' ? null : '' }; }
  function openEditor(kind, id) {
    var d = S.data, rec = id ? (kind === 'po' ? d.pos : kind === 'co' ? d.cos : d.invoices).filter(function (x) { return x.id === id; })[0] : null;
    var cs = (d.job.client && d.job.client.signers) || [];
    if (rec) S.ed = { kind: kind, rec: JSON.parse(JSON.stringify(rec)), isNew: false };
    else {
      var base = { lines: [blankLine(kind)], status: 'draft', events: [], bills: [], payments: [], title: '' };
      if (kind === 'po') Object.assign(base, { vendor: { name: '', email: '' }, scope: '', notes_internal: '', notes_vendor: '', variance: {}, due_date: '' });
      if (kind === 'co') Object.assign(base, { invoice_on_approval: true, description: '', days_impact: 0, signers_planned: cs.map(function (s) { return { name: s.name, email: s.email }; }), approval_deadline: '', notes_internal: '' });
      if (kind === 'inv') Object.assign(base, { mode: 'lines', flat_amount: '', terms: S.cfg.settings.default_terms, invoice_date: ymd(new Date()), due_date: '', tax_pct: 0, retainage_pct: 0, notes_client: '', milestone: '', client: cs[0] ? { name: cs[0].name, email: cs[0].email } : { name: '', email: '' }, co_ids: [] });
      S.ed = { kind: kind, rec: base, isNew: true };
    }
    S.review = null; drawEditor();
  }
  function closeEditor() { S.ed = null; S.review = null; var m = S.el.querySelector('.bf-modal'); if (m) m.remove(); document.documentElement.classList.remove('bf-lock'); }
  function codeLabel(b) { return (b.category ? b.category + ' / ' : '') + b.code + (b.name && String(b.code).indexOf(b.name) < 0 ? ' ' + b.name : ''); }   // trade heading with the code, so the same number under two trades is never ambiguous
  function codeOpts(cur) {   // only this job's budget lines; a code already on the record that is not in the budget stays visible so nothing is silently changed
    var bl = (S.data.rollup.budget || []).filter(function (b) { return b.code && b.code !== 'Uncoded'; }).sort(function (a, b) { return String(a.category || '~').localeCompare(String(b.category || '~'), undefined, { numeric: true }) || String(a.code).localeCompare(String(b.code), undefined, { numeric: true }); }), found = false, o = bl.map(function (b) { var on = b.code === cur; if (on) found = true; return '<option value="' + esc(b.code) + '"' + (on ? ' selected' : '') + '>' + esc(codeLabel(b)) + '</option>'; }).join('');
    return '<option value="">Choose a budget line</option>' + (cur && !found ? '<option value="' + esc(cur) + '" selected>' + esc(cur) + ' (not in this job\'s budget)</option>' : '') + o;
  }
  function codeSelB(cur, attr, ro) { return '<select ' + attr + ' ' + (ro ? 'disabled' : '') + '>' + codeOpts(cur) + '</select>'; }
  function codeSel(cur, i, ro, allowNew, isNew) {
    if (isNew) return '<input data-l="' + i + ':cost_code" value="' + esc(cur || '') + '" placeholder="New budget line: code and name" ' + (ro ? 'disabled' : '') + '> <button type="button" class="bf-x" data-bf-codepick="' + i + '" title="Pick from the budget instead">↩</button>';
    return '<select data-l="' + i + ':cost_code" ' + (ro ? 'disabled' : '') + '>' + codeOpts(cur).replace('</option>', '</option>' + (allowNew ? '<option value="__new__">+ New budget line…</option>' : ''), 1) + '</select>';
  }
  function varCodes() { return (S.cfg && S.cfg.variance_codes) || []; }
  function lineRow(l, i, kind, ro) {
    var cs = S.cfg.settings.cost_types, codes = (S.data.rollup.budget || []).map(function (b) { return b.code; });
    var inp = function (f, v, extra) { return '<input data-l="' + i + ':' + f + '" value="' + esc(v == null ? '' : v) + '" ' + (ro ? 'disabled' : '') + ' ' + (extra || '') + '>'; };
    var mk = kind !== 'po' ? '<td class="mk">' + inp('markup_pct', l.markup_pct == null ? '' : l.markup_pct, 'inputmode="decimal" placeholder="' + S.cfg.settings.default_markup_pct + '"') + '</td>' : '';
    return '<tr data-line="' + i + '"><td class="ds">' + inp('desc', l.desc, 'placeholder="Item"') + '</td><td><select data-l="' + i + ':cost_type" ' + (ro ? 'disabled' : '') + '><option value=""></option>' + cs.map(function (c) { return '<option' + (c === l.cost_type ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></td><td>' + codeSel(l.cost_code, i, ro, kind !== 'po', !!l._newcode) + '</td>' + (kind === 'po' && S.ed && S.ed.rec.variance && S.ed.rec.variance.is ? '<td class="vc"><select data-l="' + i + ':variance_code" ' + (ro ? 'disabled' : '') + '><option value="">' + esc(S.ed.rec.variance.code || 'PO code') + '</option>' + varCodes().map(function (c) { return '<option' + (c.code === l.variance_code ? ' selected' : '') + '>' + esc(c.code) + '</option>'; }).join('') + '</select></td>' : '') + '<td class="q">' + inp('unit_cost', (l.budget_ref && !Number(l.unit_cost)) ? '' : l.unit_cost, 'inputmode="decimal" placeholder="' + (l.budget_ref ? 'Amount' : '0.00') + '"') + (l.budget_ref ? '<small class="bf-ref">Budget: ' + money(l.budget_ref) + '</small>' : '') + '</td><td class="q">' + inp('qty', l.qty, 'inputmode="decimal"') + '</td><td class="u">' + inp('unit', l.unit) + '</td>' + mk + '<td class="r bf-lt" data-lt="' + i + '"></td><td>' + (ro ? '' : '<button class="bf-x" type="button" data-bf-delline="' + i + '" title="Remove line">×</button>') + '</td></tr>' +
      (i === 0 && codes.length ? '' : '');
  }
  function calc(kind, rec) {
    var mk = S.cfg.settings.default_markup_pct, b = 0, p = 0, lt = [], bcs = [];
    (rec.lines || []).forEach(function (l) {
      var q = l.qty === '' || l.qty == null ? 1 : n2(l.qty), bc = r2(q * n2(l.unit_cost)), m = l.markup_pct === '' || l.markup_pct == null ? (kind === 'po' ? 0 : mk) : n2(l.markup_pct), pr = (kind !== 'po' && l.price_override != null && l.price_override !== '') ? r2(n2(l.price_override)) : r2(bc * (1 + m / 100)); b += bc; p += pr; bcs.push(bc); lt.push(kind === 'po' ? bc : pr);
    });
    return { builder: r2(b), price: r2(p), lt: lt, bc: bcs };
  }
  // read-only record from the old system: a plain summary instead of a form full of empty fields
  function billingBox(r) {
    var out = ''; { var BB = [['unknown', 'Not checked yet'], ['not_billed', 'Not billed'], ['partly_billed', 'Partly billed'], ['billed', 'Billed']], cur = (r.bt_billing && r.bt_billing.status) || 'unknown'; out += '<div class="bf-sum"><p><b>Billed in the old system?</b> ' + esc((BB.filter(function (x) { return x[0] === cur; })[0] || BB[0])[1]) + (r.bt_billing && r.bt_billing.note ? ' <span class="dk-m">(' + esc(r.bt_billing.note) + ')</span>' : '') + '</p>' + (S.cfg.can_approve ? '<div class="bf-row"><select data-bf-btb>' + BB.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === cur ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select><button class="bf-btn alt" type="button" data-bf-act="co_billing">Save</button></div>' : '') + '<p class="dk-m">Only change orders marked "Not billed" are added to a new draw invoice. The old invoices are not linked to them, so this is how we avoid billing one twice.</p></div>'; 
 }
    return out;
  }
  function importedSummary(k, r) {
    var t = r.totals || {}, total = k === 'inv' ? t.total : (t.price != null ? t.price : t.total), nm = k === 'po' ? 'purchase order' : k === 'co' ? 'change order' : 'invoice';
    var st = k === 'co' ? ({ draft: 'Draft', pending: 'Waiting on client', approved: 'Approved', declined: 'Declined', void: 'Void' }[r.status]) : (r.display || r.status);
    var next = r.superseded ? 'Replaced by ' + r.superseded.number + ', the BuildFlow copy. This one is kept for the record.' : r.status === 'draft' ? 'Still a draft. It was not sent from the old system. Create it again here with + ' + (k === 'co' ? 'Change order' : k === 'po' ? 'PO' : 'Invoice') + ' to send it.' : r.status === 'void' ? 'Nothing. It was voided.' : k === 'inv' ? (t.balance > 0.004 ? money(t.balance) + ' is still due.' : 'Nothing. It is paid.') : 'Nothing. It is done and counted in the job total.';
    var out = '<div class="bf-sum"><div class="bf-sum-top"><div><div class="dk-m">' + esc(nm) + ' copied from your current software</div><h3>' + esc(r.title || r.number) + '</h3></div><div class="bf-sum-total">' + money(total) + '<small>' + esc(st || '') + '</small></div></div>' +
      '<p><b>Next step:</b> ' + esc(next) + '</p>' + (r.approval_deadline ? '<p class="dk-m">Respond by ' + fdate(r.approval_deadline) + '</p>' : '') + (r.description ? '<p>' + esc(r.description) + '</p>' : '') + '</div>';
    var ls = (r.lines || []).filter(function (l) { return !/^Imported from your current software/.test(l.desc || ''); });
    if (ls.length) out += '<h4>What it covers</h4><ul class="bf-sum-lines">' + ls.map(function (l, i) { var pr = l.price_override != null ? l.price_override : r2(n2(l.unit_cost) * (l.qty == null || l.qty === '' ? 1 : n2(l.qty)) * (1 + n2(l.markup_pct) / 100)); return '<li><span>' + esc(l.desc) + (l.cost_code ? '<small>' + esc(l.cost_code) + '</small>' : '') + '</span><b>' + money(pr) + '</b></li>'; }).join('') + '</ul>';
    return out;
  }
  function drawEditor() {
    var ed = S.ed; if (!ed) return; var k = ed.kind, r = ed.rec, d = S.data, can = S.cfg.can_approve;
    var locked = (k === 'po' && r.status === 'void') || (k === 'co' && r.status !== 'draft') || (k === 'inv' && r.status === 'void');   // invoices copied from the old system are edited like any other; the other types stay a read-only summary for now
    var title = (k === 'po' ? 'Purchase order' : k === 'co' ? 'Change order' : 'Invoice') + (r.number ? ' ' + (k === 'po' ? poNo(r.number).slice(3) : r.number) : ' (new)');
    var stat = k === 'po' ? r.display || 'Draft' : k === 'co' ? ({ draft: 'Draft', pending: 'Waiting on client', approved: 'Approved', declined: 'Declined', void: 'Void' }[r.status]) : r.display || 'Draft';
    var h = '<div class="bf-head"><div><b>' + esc(title) + '</b> ' + badge(stat) + (r.imported ? ' <small class="bf-imp">from your current software</small>' : '') + '</div><button class="bf-x big" data-bf-close aria-label="Close">×</button></div><div class="bf-body">';
    if (k === 'po' && r.status === 'approved') h += '<p class="bf-warn" data-redraft>If you change anything here and press Save, this PO goes back to Draft and needs approval again' + ((r.bills || []).length ? '. The ' + r.bills.length + (r.bills.length === 1 ? ' bill' : ' bills') + ' recorded on it stay attached' : '') + '. The vendor is not emailed again until you send it.</p>';
    if (k === 'po' && r.status === 'draft') h += '<p class="bf-warn" data-nocode' + (noCodeText(r) ? '' : ' hidden') + '>' + esc(noCodeText(r)) + '</p>';
    if (k === 'po' && r.status === 'draft' && r.vendor && r.vendor.name) { var vv = (S.vendors || []).filter(function (x) { return x.name.toLowerCase() === r.vendor.name.toLowerCase(); })[0]; if (vv && (vv.insurance_status === 'expired' || vv.insurance_status === 'none')) h += '<p class="bf-warn">' + esc(vv.name) + ' has ' + (vv.insurance_status === 'expired' ? 'insurance that expired ' + fdate(vv.insurance_expires) : 'no insurance on file') + '. Check before you approve.</p>'; else if (!vv) h += '<p class="dk-m">Not in your vendor list yet. Add them under Vendors to track insurance.</p>'; }
    if (k === 'po' && r.sent_at) h += '<p class="bf-sentline" style="margin:4px 0 2px;font-weight:600;color:var(--ok,#7bd88f)">\u2713 Sent to ' + esc(r.sent_to || (r.vendor && r.vendor.email) || (r.vendor && r.vendor.name) || 'the vendor') + (r.vendor && r.vendor.name && r.sent_to ? ' (' + esc(r.vendor.name) + ')' : '') + ' on ' + fdate((r.sent_at || '').slice(0, 10)) + (r.sent_by ? ' by ' + esc(r.sent_by) : '') + '</p>';   // like BT: staff can see it already went out, who sent it, when and where
    if (k === 'po' && r.approved_by) h += '<p class="dk-m">Approved by ' + esc(r.approved_by) + ' on ' + fdate((r.approved_at || '').slice(0, 10)) + '</p>';
    if (k === 'co' && r.status === 'approved') h += '<p class="bf-warn">This change order is signed, so it is locked: it cannot be edited, recalled or voided. To fix a mistake or take something out, tap <b>Negative change order…</b> below. That makes a new change order with a negative amount that lowers the contract price, it names this one, and the client signs it like any other (the same as in Buildertrend).</p>';
    if (k === 'co' && (r.reverses || r.reverses_id)) h += '<p class="bf-warn">This change order reverses ' + esc((r.reverses && r.reverses.number) || r.reverses_number || '') + ((r.reverses && r.reverses.title) ? ' (' + esc(r.reverses.title) + ')' : '') + ', which is signed. Enter the amount as a negative number: the full amount to take the whole change order out, or less to take part of it out. The client signs this one too, and the contract price goes down by that amount.</p>';
    var hForm = h.length;
    h += '<form class="bf-form" data-bf-form autocomplete="off"><fieldset ' + (locked ? 'disabled' : '') + '>';
    h += '<label>Title<input data-f="title" value="' + esc(r.title) + '"></label>';
    if (k === 'po' && r.sched_note) h += '<p class="bf-warn">' + esc(r.sched_note) + '</p>';   // the schedule moved after this PO went out: nothing was emailed
    if (k === 'po') h += '<div class="bf-row"><label>Assigned to (who is doing the work)<input data-f="vendor.name" list="bf-vendors" value="' + esc(r.vendor.name) + '"></label><datalist id="bf-vendors">' + (S.vendors || []).map(function (v) { return '<option value="' + esc(v.name) + '">'; }).join('') + '</datalist><label>Their email<input data-f="vendor.email" type="email" value="' + esc(r.vendor.email) + '"></label></div><div class="bf-row"><label>Scheduled completion<input data-f="due_date" type="date" value="' + esc(r.due_date) + '"></label><label class="bf-chk"><input data-f="materials_only" type="checkbox" ' + (r.materials_only ? 'checked' : '') + '> Materials only</label>' + '<label class="bf-chk"><input data-f="variance.is" type="checkbox" ' + (r.variance && r.variance.is ? 'checked' : '') + (locked ? ' disabled' : '') + '> Mark as a Variance PO</label>' + '</div>' + (r.variance && r.variance.is ? '<div class="bf-row"><label>Variance code (for every line; change a line below if it differs)<select data-f="variance.code" ' + (locked ? 'disabled' : '') + '><option value="">Choose…</option>' + varCodes().map(function (c) { return '<option value="' + esc(c.code) + '"' + (r.variance.code === c.code ? ' selected' : '') + '>' + esc(c.code) + (c.client ? ' (client pays)' : ' (you pay)') + '</option>'; }).join('') + '</select></label></div>' : '') + '<label>Scope of work<textarea data-f="scope" rows="3">' + esc(r.scope) + '</textarea></label>';
    if (k === 'co') h += '<label>Description for the client<textarea data-f="description" rows="3">' + esc(r.description) + '</textarea></label><div class="bf-row"><label>Days added to schedule<input data-f="days_impact" inputmode="numeric" value="' + esc(r.days_impact || 0) + '"></label><label>Respond by<input data-f="approval_deadline" type="date" value="' + esc(r.approval_deadline) + '"></label></div><div class="bf-row"><label>How is this billed?<select data-f="payment_effect"><option value="">Choose…</option><option value="billed_with_next_progress"' + (r.payment_effect === 'billed_with_next_progress' ? ' selected' : '') + '>With the next progress payment</option><option value="billed_on_approval"' + (r.payment_effect === 'billed_on_approval' ? ' selected' : '') + '>When approved</option><option value="custom"' + (r.payment_effect === 'custom' ? ' selected' : '') + '>Custom</option></select></label><label>Custom billing wording<input data-f="payment_text" value="' + esc(r.payment_text || '') + '"></label></div><label class="bf-chk"><input type="checkbox" data-f="invoice_on_approval"' + (r.invoice_on_approval ? ' checked' : '') + '> When this is signed, ask the approver to approve billing it (goes to QuickBooks)</label><label>Plans and specs link<input data-f="plans_url" value="' + esc(r.plans_url || '') + '" placeholder="https://…"></label><label>Scope sections for the agreement (a heading on its own line, then the text; blank line between sections)<textarea data-f="_sections" rows="6" placeholder="Summary&#10;What this change covers…">' + esc(r._sections != null ? r._sections : (r.sections || []).map(function (x) { return x.title + '\n' + x.body; }).join('\n\n')) + '</textarea></label><div class="bf-bar"><button type="button" class="bf-btn alt" data-bf-sectpl>Use the standard section headings</button></div>';
    if (k === 'inv') {
      var draws = (d.job.draws || []).filter(function (x) { return !x.invoice_id || x.invoice_id === r.id; });
      h += '<div class="bf-row"><label>Bill to<input data-f="client.name" value="' + esc(r.client.name) + '"></label><label>Their email<input data-f="client.email" type="email" value="' + esc(r.client.email) + '"></label></div>' +
        '<div class="bf-row"><label>Invoice date<input data-f="invoice_date" type="date" value="' + esc(r.invoice_date) + '"></label><label>Payment terms<select data-f="terms">' + S.cfg.settings.payment_terms.map(function (t) { return '<option' + (t === r.terms ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select></label><label>Due<input data-f="due_date" type="date" value="' + esc(r.due_date) + '"></label></div>' +
        '<label>Description (shows under the title for the client)<textarea data-f="description" rows="2">' + esc(r.description || '') + '</textarea></label>' + '<div class="bf-row"><label>Milestone / draw<input data-f="milestone" value="' + esc(r.milestone) + '" list="bf-draws"></label><label>Build it as<select data-f="mode"><option value="lines"' + (r.mode === 'lines' ? ' selected' : '') + '>Line items</option><option value="flat"' + (r.mode === 'flat' ? ' selected' : '') + '>Flat fee</option></select></label></div><datalist id="bf-draws">' + draws.map(function (x) { return '<option value="' + esc(x.name) + '">'; }).join('') + '</datalist>';
    }
    var flat = k === 'inv' && r.mode === 'flat';
    if (flat) h += '<label>Amount<input data-f="flat_amount" inputmode="decimal" value="' + esc(r.flat_amount) + '"></label>';
    else h += (k !== 'po' ? '<p class="bf-how"><b>Your cost</b> is what you pay for the line. <b>Client pays</b> is your cost plus markup (' + esc(S.cfg.settings.default_markup_pct) + '% unless you type a different markup on the line). The totals under the lines show your cost, your markup and the price to the client.</p>' : '') + '<div class="tw"><table class="bf-lines"><thead><tr><th>Item</th><th>Cost type</th><th>Cost code</th>' + (k === 'po' && r.variance && r.variance.is ? '<th>Variance</th>' : '') + '<th class="q">' + (k === 'po' ? 'Unit cost' : 'Your cost (each)') + '</th><th class="q">Qty</th><th class="u">Unit</th>' + (k !== 'po' ? '<th class="mk">Markup % (blank = ' + S.cfg.settings.default_markup_pct + ')</th>' : '') + '<th class="r">' + (k === 'po' ? 'Total' : 'Client pays') + '</th><th></th></tr></thead><tbody>' + (r.lines || []).map(function (l, i) { return lineRow(l, i, k, locked); }).join('') + '</tbody></table></div>' + (locked ? '' : '<div class="bf-bar"><button type="button" class="bf-btn alt" data-bf-addline>+ Add line</button>' + (k === 'co' ? '<button type="button" class="bf-btn alt" data-bf-addline="group">+ Add group</button><button type="button" class="bf-btn alt" data-bf-addline="allowance">+ Add allowance</button><button type="button" class="bf-btn alt" data-bf-addline="flat">+ Add flat fee</button><button type="button" class="bf-btn alt" data-bf-preview>Client preview</button>' : '') + (k === 'inv' ? '<button type="button" class="bf-btn alt" data-bf-addco>+ Add approved change order</button>' : '') + '</div>') + '<datalist id="bf-codes">' + (d.rollup.budget || []).map(function (b) { return '<option value="' + esc(b.code) + '">'; }).join('') + '</datalist>';
    h += '<div class="bf-tot" data-tot></div>';
    if (k === 'inv') h += '<div class="bf-row"><label>Tax %<input data-f="tax_pct" inputmode="decimal" value="' + esc(r.tax_pct) + '"></label><label>Retainage %<input data-f="retainage_pct" inputmode="decimal" value="' + esc(r.retainage_pct) + '"></label></div><label>Note to the client<textarea data-f="notes_client" rows="2">' + esc(r.notes_client) + '</textarea></label>';
    if (k === 'co') h += '<h4>Who approves</h4>' + ((r.status === 'draft' ? r.signers_planned : r.signers) || []).map(function (s, i) { return '<div class="bf-row"><label>Name<input data-sg="' + i + ':name" value="' + esc(s.name) + '" ' + (r.status === 'draft' ? '' : 'disabled') + '></label><label>Email<input data-sg="' + i + ':email" value="' + esc(s.email) + '" ' + (r.status === 'draft' ? '' : 'disabled') + '></label>' + (r.status !== 'draft' ? '<span class="bf-sgst">' + badge(s.status === 'approved' ? 'Approved' : s.status === 'declined' ? 'Declined' : 'Waiting') + (s.signed_at ? '<small>' + esc(s.signed_name || '') + ' · ' + ftime(s.signed_at) + '</small>' : '') + '</span>' : '') + '</div>'; }).join('') + (r.status === 'draft' ? '<button type="button" class="bf-btn alt" data-bf-addsg>+ Add approver</button>' : '') + (r.manual ? '<p class="dk-m">Approved manually by ' + esc(r.manual.by) + ': ' + esc(r.manual.note) + '</p>' : '');
    if (k === 'po') h += '<div class="bf-row"><label>Internal notes (never shown to the vendor)<textarea data-f="notes_internal" rows="2">' + esc(r.notes_internal) + '</textarea></label><label>Notes to the vendor<textarea data-f="notes_vendor" rows="2">' + esc(r.notes_vendor) + '</textarea></label></div>';
    else h += '<label>Internal notes (never shown to the client)<textarea data-f="notes_internal" rows="2">' + esc(r.notes_internal) + '</textarea></label>';

    if (k === 'po') {
      var optPo = function (sel) { return '<option value="">None</option>' + (d.pos || []).filter(function (x) { return x.id !== r.id; }).map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === sel ? ' selected' : '') + '>' + esc(poNo(x.number) + ' ' + x.title) + '</option>'; }).join(''); };
      var optCo = function (sel) { return '<option value="">None</option>' + (d.cos || []).map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === sel ? ' selected' : '') + '>' + esc(x.number + ' ' + x.title) + '</option>'; }).join(''); };
      h += '<div class="bf-row"><label>Completion date<input data-f="completion_date" type="date" value="' + esc(r.completion_date || '') + '"></label>' + (r.plans_url ? '<label>Plans and specs link<input data-f="plans_url" value="' + esc(r.plans_url) + '" placeholder="https://…"></label>' : '') + '</div>' +
        '<div class="bf-row"><label>Linked purchase order<select data-f="ref_po">' + optPo(r.ref_po) + '</select></label><label>Linked change order<select data-f="ref_co">' + optCo(r.ref_co) + '</select></label></div>';
    }
    if (k === 'co') {
      h += '<div class="bf-row"><label>Notes to the client<textarea data-f="notes_client" rows="2">' + esc(r.notes_client || '') + '</textarea></label><label>Notes to the sub/vendor<textarea data-f="notes_vendor" rows="2">' + esc(r.notes_vendor || '') + '</textarea></label></div>' +
        '<label>Terms (leave blank to use your standard terms)<textarea data-f="terms" rows="2">' + esc(r.terms || '') + '</textarea></label>' +
        '<label>Subs/vendors on this change order (comma separated)<input data-subs value="' + esc((r.subs || []).join(', ')) + '" list="bf-vendors2"></label><datalist id="bf-vendors2">' + (S.vendors || []).map(function (v) { return '<option value="' + esc(v.name) + '">'; }).join('') + '</datalist>' +
        ((d.pos || []).length ? '<h4>Related purchase orders</h4><div class="bf-checks">' + d.pos.map(function (x) { return '<label class="bf-chk"><input type="checkbox" data-poid="' + esc(x.id) + '"' + ((r.po_ids || []).indexOf(x.id) >= 0 ? ' checked' : '') + '> ' + esc(poNo(x.number) + ' ' + x.title) + '</label>'; }).join('') + '</div>' : '');
    }
    h += '</fieldset></form>';
    if (k === 'co' && r.imported && r.status === 'approved') h += billingBox(r);
    if (!S.ed.isNew) h += attachBox(r, k) + (k === 'po' ? waiverBox(r) : '');
    // bills / payments
    if (k === 'po' && r.status === 'approved') h += '<h4>Bills</h4>' + payTable(r.bills, 'bill_delete', 'bill_id') + (r.totals.remaining > 0.004 ? '<p class="dk-m">Fills in what is left on this PO (' + money(r.totals.remaining) + '). Change the amount if the bill is smaller.</p><form class="bf-form bf-inline" data-bf-pay="bill"><input name="amount" inputmode="decimal" placeholder="Amount" value="' + r.totals.remaining + '" required><input name="date" type="date" value="' + ymd(new Date()) + '"><select name="method" aria-label="How it was paid"><option value="">Not paid yet</option><option>Zelle</option><option>Check</option><option>ACH</option><option>Card</option><option>Cash</option></select><input name="ref" placeholder="Bill / ref #"><label class="bf-file">Proof of payment <input name="proof" type="file" accept="image/*,application/pdf" multiple></label><button class="bf-btn" type="submit">Record bill</button></form>' : '');
    if (k === 'inv' && r.pending_payment && r.status !== 'void') h += '<div class="bf-ready"><b>Payment pending: ' + money(r.pending_payment.amount) + '</b><div class="bf-note">' + esc(r.pending_payment.note || 'Paid in the old system, funds not cleared') + (r.pending_payment.date ? ' (shown paid ' + esc(r.pending_payment.date) + ')' : '') + '. The invoice stays unpaid until the money reaches the bank. When it does, tap Funds cleared. There is no need to record the payment separately.</div>' + (S.cfg.can_approve ? '<form class="bf-form" data-bf-clear="1">' + proofBox(r.pending_payment.amount, '') + '<button class="bf-btn" type="submit">Funds cleared</button></form>' : '<div class="bf-note">An owner confirms when the funds clear.</div>') + '</div>';
    if (k === 'inv' && r.id && r.status !== 'void') h += '<h4>Credit memos</h4>' + ((r.credits || []).length ? (r.credits || []).map(function (c) { return '<div class="dk-m">Credit memo ' + esc(c.number) + ' applied -' + money(c.amount) + ' · <button class="link" data-bf-x2="cm:unapply:' + esc(c.cm_id) + ':' + esc(c.id) + '">Remove</button></div>'; }).join('') : '<p class="dk-m">No credit applied.</p>') + (function () { var open = ((S.data && S.data.cms) || []).filter(function (c) { return c.status === 'issued' && c.remaining > 0.004; }); if (!(r.totals.balance > 0.004) || !open.length) return ''; return '<form class="bf-form bf-inline" data-bf-apply="inv:' + esc(r.id) + '"><select name="cm_id" required aria-label="Credit memo">' + open.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.number + ' ' + c.title + ' (' + money(c.remaining) + ' left)') + '</option>'; }).join('') + '</select><input name="amount" inputmode="decimal" value="' + Math.min(r.totals.balance, open[0].remaining) + '" aria-label="Amount to apply"><button class="bf-btn alt" type="submit">Apply credit</button></form>'; })();
    if (k === 'inv' && r.status !== 'draft' && r.status !== 'void' && S.offers && S.offers[r.id]) h += '<div class="bf-card"><b>Credit available to cover the rest</b><div class="dk-m">This invoice was paid short by ' + money(S.offers[r.id].amount) + ' and the job has open credit that covers it (' + S.offers[r.id].credits.map(function (c) { return esc(c.number); }).join(', ') + '). Nothing is applied until you tap.</div><button class="bf-btn" type="button" data-bf-creditoffer="' + esc(r.id) + '">Apply ' + money(S.offers[r.id].amount) + ' credit</button></div>';
    if (k === 'inv' && r.status !== 'draft' && r.status !== 'void') h += '<h4>Payments</h4>' + payTable(r.payments, 'payment_delete', 'payment_id') + (r.totals.balance > 0.004 && !r.pending_payment ? '<form class="bf-form bf-inline" data-bf-pay="payment"><input name="amount" inputmode="decimal" placeholder="Amount received (balance ' + money(r.totals.balance) + ')" value="" required><input name="date" type="date" value="' + ymd(new Date()) + '"><input name="method" placeholder="Method" value="Check"><input name="ref" placeholder="Check # / ref">' + proofBox(null, '') + '<button class="bf-btn" type="submit">Record payment</button></form>' : '');
    if (k === 'inv' && r.qb) h += '<p class="dk-m">QuickBooks: ' + (r.qb.status === 'synced' ? 'synced' + (r.qb.qbo_id ? ' (#' + esc(r.qb.qbo_id) + ')' : '') : r.qb.status === 'ready' ? 'ready to sync later (not connected yet)' : 'not ready until sent') + '</p>';
    if (S.review) h += reviewBox();
    h += '<details class="fold sub"><summary><h3>History</h3></summary><ul class="bf-hist">' + (r.events || []).slice().reverse().map(function (e) { return '<li><time>' + ftime(e.at) + '</time> <b>' + esc(e.who) + '</b> ' + esc(e.what) + '</li>'; }).join('') + '</ul></details>';
    if (!S.ed.isNew) h += (k === 'inv' || k === 'co' || k === 'cm') ? cmPanel(k, r) : commentsBox(r);
    if (k === 'inv' && !locked && r.status !== 'draft') {   // 12/12 (Michael, same as Buildertrend): a sent invoice's title, dates, amount, lines, tax and retainage are locked for everyone; notes, description and the client's name and email still save
      var head = h.slice(0, hForm), rest = h.slice(hForm);
      rest = rest.replace(/data-f="(title|invoice_date|terms|due_date|mode|flat_amount|tax_pct|retainage_pct)"/g, 'data-f="$1" disabled').replace(/<table class="bf-lines">[\s\S]*?<\/table>/, function (t) { return t.replace(/<(input|select|textarea|button)\b/g, '<$1 disabled'); });
      h = head + '<p class="bf-warn" data-sentlock>Sent invoices can\u2019t be changed. Issue a credit memo or void and reissue.</p>' + rest;
    }
    h += '</div><div class="bf-foot">' + (k === 'inv' && r.status === 'draft' && r.totals ? overBillWarn(S.data, r.totals.total) : '') + actions(k, r, locked, can) + '</div>';
    var m = S.el.querySelector('.bf-modal');
    if (!m) { m = document.createElement('div'); m.className = 'bf-modal'; m.setAttribute('data-editor', '1'); S.el.appendChild(m); document.documentElement.classList.add('bf-lock'); }
    var keep = m.querySelector('.bf-body'), st = keep ? keep.scrollTop : 0;
    m.innerHTML = '<div class="bf-panel" role="dialog" aria-modal="true">' + h + '</div>';
    lockRo();
    var nb = m.querySelector('.bf-body'); if (nb) nb.scrollTop = st;
    if (S.review && !S.review.seen) { S.review.seen = true; var rvb = m.querySelector('.bf-review'); if (rvb && rvb.scrollIntoView) setTimeout(function () { rvb.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 30); }   // Resend: the preview opens below the form; bring it into view so the tap visibly does something (iPad 12/12)
    refreshTotals();
  }
  // BT-style comments side panel for an invoice or change order: Internal (team only) and Clients (the client's own conversation on this item, same as the portal).
  var CMS = {}, CM_PORTAL = 'https://kdb-portal.mekovacs22.workers.dev', CM_TYPE = { inv: 'invoice', co: 'changeorder', cm: 'creditmemo' };
  function cmCall(method, path, body) {
    var ac = window.AbortController ? new AbortController() : null, tm = ac ? setTimeout(function () { ac.abort(); }, 12000) : 0;   // never leave the panel on "Loading..." if the portal does not answer
    return fetch(CM_PORTAL + path, { method: method, headers: { Authorization: 'Bearer ' + S.key, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store', signal: ac ? ac.signal : undefined })
      .then(function (r) { clearTimeout(tm); return r.json().catch(function () { return { ok: false, error: 'Server said ' + r.status }; }); }).catch(function () { clearTimeout(tm); return { ok: false, error: 'Could not reach the client portal.' }; });
  }
  // the finance job id and the portal job id can differ: match by id, else by the job's name
  var CM_JOBS = null;
  function cmPortalJob() {
    if (CM_JOBS) return Promise.resolve(CM_JOBS);
    return cmCall('GET', '/api/app/jobs').then(function (d) { CM_JOBS = (d && d.jobs) || []; return CM_JOBS; });
  }
  function cmJobId() {
    var saved = (S.data && S.data.job && S.data.job.portal_job) || (S.job && S.job.portal_job) || '';   // the portal id finance already saved for this job wins; matching by name is only the fallback (12/14 Glen-0007, 12/16 "Unknown job")
    if (saved) return Promise.resolve(saved);
    return cmPortalJob().then(function (js) {
      var nm = function (x) { return String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }, id = S.job.id, name = nm(S.job.name);
      var hit = js.filter(function (j) { return j.id === id; })[0] || js.filter(function (j) { return !/^zz-/.test(j.id) && name && nm(j.name) === name; })[0];
      return hit ? hit.id : id;
    });
  }
  function cmLoad(st, k, r) {
    if (st.busy) return; st.busy = true;
    cmJobId().then(function (pj) { st.pj = pj; return cmCall('GET', '/api/app/item-comments?job=' + encodeURIComponent(pj) + '&type=' + CM_TYPE[k] + '&ref=' + encodeURIComponent(r.number || r.id)); }).then(function (d) { st.busy = false; st.data = d; if (S.ed ? (S.ed.rec && S.ed.rec.id === r.id) : k === 'cm') redrawCmp(); });
  }
  function redrawCmp() { if (S.ed) drawEditor(); else draw(); }
  function cmPanel(k, r) {
    var key = k + '|' + r.id, st = CMS[key] || (CMS[key] = { tab: 'clients' });
    if (!st.data) cmLoad(st, k, r);
    var cl = st.data && st.data.ok && st.data.found ? st.data.client : [], intl = r.comments || [];
    var tabs = '<div class="bf-btabs"><button class="bf-btab" type="button" data-bf-cmtab="clients" data-cmk="' + key + '" aria-selected="' + (st.tab === 'clients') + '">Clients <span>' + cl.length + '</span></button><button class="bf-btab" type="button" data-bf-cmtab="internal" data-cmk="' + key + '" aria-selected="' + (st.tab === 'internal') + '">Internal <span>' + intl.length + '</span></button></div>';
    var body;
    if (st.tab === 'internal') body = '<p class="dk-m">Only your team sees these.</p>' + (intl.length ? '<ul class="bf-hist">' + intl.map(function (c) { return '<li><time>' + ftime(c.at) + '</time> <b>' + esc(c.who) + '</b> ' + esc(c.text) + '</li>'; }).join('') + '</ul>' : '<p class="dk-empty">No internal comments yet.</p>') +
      '<form class="bf-form bf-inline" data-bf-comment data-ck="' + k + '" data-cid="' + esc(r.id) + '"><input name="text" placeholder="Add an internal comment" required><button class="bf-btn alt" type="submit">Send</button></form>';
    else if (r.status === 'draft') body = '<p class="dk-empty">Not sent to the client yet. Once it is sent, their comments on it show here.</p>';
    else if (!st.data) body = '<p class="dk-empty">Loading the client conversation…</p>';
    else if (!st.data.ok) body = '<p class="bf-warn">' + esc(st.data.error || 'Could not load the client comments.') + '</p>';
    else if (!st.data.found) body = '<p class="dk-empty">This is not on the client portal yet, so there is no client conversation.</p>';
    else body = '<p class="dk-m">Visible to the client and your team.</p>' + (cl.length ? '<ul class="bf-hist">' + cl.map(function (c) { return '<li><time>' + ftime(c.at) + '</time> <b>' + esc(c.from) + (c.by_client ? '' : ' (team)') + '</b> ' + esc(c.body) + '</li>'; }).join('') + '</ul>' : '<p class="dk-empty">No comments from the client yet.</p>') +
      '<form class="bf-form bf-inline" data-bf-clcm="' + key + '"><input name="text" placeholder="Reply to the client on this ' + (k === 'inv' ? 'invoice' : k === 'cm' ? 'credit memo' : 'change order') + '" required><button class="bf-btn" type="submit">Send</button></form>';
    return '<aside class="bf-cmside"><h4>Comments</h4>' + tabs + body + '</aside>';
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-bf-cmtab]'); if (!t) return;
    var st = CMS[t.getAttribute('data-cmk')]; if (st) { st.tab = t.getAttribute('data-bf-cmtab'); redrawCmp(); }
  });
  document.addEventListener('submit', function (e) {
    var f = e.target; if (!f || !f.getAttribute || !f.getAttribute('data-bf-clcm')) return;
    e.preventDefault(); var st = CMS[f.getAttribute('data-bf-clcm')], txt = f.text.value.trim(); if (!st || !st.data || !txt) return;
    cmCall('POST', '/api/app/comment', { job: st.pj || S.job.id, text: txt, on: st.data.item_id }).then(function (r) { if (!r.ok) return flash(r.error || 'Could not send.', true); flash('Sent to the client.'); st.data = null; st.busy = false; redrawCmp(); });
  });
  function commentsBox(r) {
    return '<h4>Comments</h4>' + ((r.comments || []).length ? '<ul class="bf-hist">' + r.comments.map(function (c) { return '<li><time>' + ftime(c.at) + '</time> <b>' + esc(c.who) + '</b> ' + esc(c.text) + '</li>'; }).join('') + '</ul>' : '<p class="dk-empty">No comments yet. These are for your team only.</p>') +
      '<form class="bf-form bf-inline" data-bf-comment><input name="text" placeholder="Add a comment for the team" required><button class="bf-btn alt" type="submit">Post</button></form>';
  }
  // Proof that the money is in the bank (bank-feed date, amount, description). Required only when the client setting payment_proof.enforce is on.
  function proofOn() { return !!(S.cfg && S.cfg.settings && S.cfg.settings.payment_proof && S.cfg.settings.payment_proof.enforce); }
  function proofBox(amount, date) {
    var req = proofOn() ? ' required' : '';
    return '<fieldset class="bf-proof"><legend>Proof it is in the bank' + (proofOn() ? '' : ' (recommended)') + '</legend><div class="bf-note">Copy the line from the QuickBooks bank feed that shows this money.</div><input name="pdate" type="date" aria-label="Bank-feed date" value="' + esc(date || ymd(new Date())) + '"' + req + '><input name="pamount" inputmode="decimal" aria-label="Bank-feed amount" placeholder="Bank-feed amount" value="' + esc(amount == null ? '' : amount) + '"' + req + '><input name="pdesc" aria-label="Bank-feed description" placeholder="Bank-feed description" maxlength="200"' + req + '></fieldset>';
  }
  function readProof(f) {
    var d = f.pdate && f.pdate.value, a = f.pamount && f.pamount.value, t = f.pdesc && f.pdesc.value.trim();
    if (!d && !a && !t) return null;
    return { date: d, amount: a, description: t };
  }
  function payTable(rows, act, idf) {
    if (!rows || !rows.length) return '<p class="dk-empty">None recorded yet.</p>';
    return '<div class="tw"><table class="bt"><thead><tr><th>Date</th><th>Method</th><th>Ref</th><th class="r">Amount</th><th></th></tr></thead><tbody>' + rows.map(function (p) { return '<tr><td>' + fdate(p.date) + '</td><td>' + esc(p.method || (act === 'bill_delete' ? 'Not paid yet' : '')) + '</td><td>' + esc(p.ref) + '</td><td class="r">' + money(p.amount) + '</td><td>' + (act === 'bill_delete' && !p.method && S.cfg.can_approve ? '<select class="bf-bpm" data-bpm="' + p.id + '" aria-label="How it was paid"><option value="">How paid</option><option>Zelle</option><option>Check</option><option>ACH</option><option>Card</option><option>Cash</option></select> <button class="bf-btn alt" type="button" data-bf-act="bill_pay" data-idv="' + p.id + '">Mark paid</button> ' : '') + (S.cfg.can_approve && !p.dep_id ? '<button class="bf-btn alt bf-rm" type="button" data-bf-act="' + act + '" data-idf="' + idf + '" data-idv="' + p.id + '" data-amt="' + esc(money(p.amount)) + '" data-what="' + (act === 'payment_delete' ? 'payment' : 'bill') + '">Remove</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div>';
  }
  function actions(k, r, locked, can) {
    var h0 = actions0(k, r, locked, can);
    // same "Ask BF" button the credit memo screen has, in the same place (right after Save): opens Ask BF with the sentence started; Ask BF drafts the review screen. Drafts only.
    if ((k === 'co' || k === 'inv' || k === 'po') && (r.status === 'draft' || S.ed.isNew)) h0 = h0.replace('</button>', '</button><button class="bf-btn alt" type="button" data-bf-act="askbf">Ask BF</button>');
    if (k !== 'co' || S.ed.isNew) return h0;
    var bb = function (a, label, cls) { return '<button class="bf-btn ' + (cls || '') + '" type="button" data-bf-act="' + a + '">' + label + '</button>'; };
    return bb('contract', 'Preview contract', 'alt') + h0;
  }
  function actions0(k, r, locked, can) {
    var b = function (a, label, cls) { return '<button class="bf-btn ' + (cls || '') + '" type="button" data-bf-act="' + a + '">' + label + '</button>'; };
    var h = '';
    if (k === 'po') {
      if (r.status === 'draft') h += b('save', 'Save') + (can && S.cfg.can_approve_po !== false && !S.ed.isNew ? b('approve', 'Approve', 'alt') + b('send', 'Approve and send to vendor') : (!S.ed.isNew && S.cfg.can_approve_po === false ? '<span class="dk-m">An owner approves this PO, then it can be sent.</span>' : '')) + (!S.ed.isNew ? b('del', 'Delete', 'alt') : '');
      if (r.status === 'approved') h += b('save', 'Save (needs re-approval)', 'alt') + (r.sent_at ? b('send', 'Resend', 'alt') : b('send', 'Send to vendor')) + b('work', r.work_status === 'complete' ? 'Reopen work' : 'Mark work complete', 'alt') + b('void', 'Void', 'alt');
      if (r.status === 'void') h += '<span class="dk-m">Void: counts nowhere.</span>';
      if (!S.ed.isNew && r.status !== 'void') h += b('print', 'Print', 'alt');   // staff copy of the same PDF the vendor's link prints
    }
    if (k === 'co') {
      if (r.status === 'draft') h += b('save', 'Save') + b('send', 'Send to client for approval') + (!S.ed.isNew ? (can ? b('manual', 'Approve for client…', 'alt') : '') + b('del', 'Delete', 'alt') : '');
      if (r.status === 'pending' && r.signing) h += b('signlink', 'Open signing page (test)', 'alt');
      if (r.status === 'pending' && r.signing && r.signing.via === 'e-signature') h += b('resend', 'Resend for signature', 'alt') + (r.last_resent_at ? '<span class="dk-m">Last resent ' + esc(String(r.last_resent_at).slice(0, 10)) + '</span>' : '');   // the client says they did not get it: the SAME link is emailed again (a tap, never automatic)
      if (r.status === 'pending') h += b('recall', 'Edit (cancels the sent link)', 'alt') + (can ? b('manual', 'Approve for client…', 'alt') : '') + b('void', 'Void', 'alt');
      if (r.status === 'approved') h += b('reverse', 'Negative change order…', 'alt');   // a signed change order is locked: no edit, recall or void. A correction is a new change order that references it
      if (r.status === 'declined') h += b('void', 'Void', 'alt');
    }
    if (k === 'inv') {
      if (r.status === 'draft') h += b('save', 'Save') + b('send', 'Send to client') + (!S.ed.isNew ? b('del', 'Delete', 'alt') : '');
      else if (r.status !== 'void') h += b('save', 'Save', 'alt') + b('send', 'Resend', 'alt') + (r.payments && r.payments.length ? '' : b('void', 'Void', 'alt'));
      if (!S.ed.isNew) h += b('print', 'Print', 'alt');   // staff copy of the invoice PDF the client link prints
    }
    return h + b('close', 'Close', 'alt');
  }
  function reviewFrame(v) {   // the REAL email the send makes (the server draws it with the same template), in a white frame; never a hand-made copy
    if (!v || !v.html) return '';
    return '<div class="bf-pv"><div class="dk-m" style="margin:6px 0 4px">' + (v.message != null ? 'What they get (the email as it is now, before any wording change)' : 'What they get (the exact email)') + '</div><iframe sandbox="" title="The email as it will go" data-bf-pvframe style="width:100%;height:420px;border:1px solid #ccc;border-radius:6px;background:#fff" srcdoc="' + esc('<base target="_blank">' + v.html) + '"></iframe></div>';
  }
  function reviewBox() {
    var html = reviewBoxHtml(), po = S.ed && S.ed.kind === 'po' && S.ed.rec && S.ed.rec.sent_at;
    return po ? html.replace('>Yes, send it</button>', '>Yes, resend it</button>') : html;   // a PO that already went out asks "Yes, resend it"
  }
  function reviewBoxHtml() {
    var v = S.review;
    return '<div class="bf-review"><h4>Review before it goes out</h4>' + (S.ed && S.ed.kind === 'inv' && S.ed.rec && S.ed.rec.status === 'draft' && S.ed.rec.totals ? overBillWarn(S.data, S.ed.rec.totals.total) : '') + '<dl class="mt"><dt>To</dt><dd>' + v.to.map(esc).join(', ') + '</dd>' + (v.message != null ? '<dt>Subject</dt><dd><input data-bf-subj value="' + esc(v.subject) + '" maxlength="150" style="width:100%;color:#111"></dd><dt>Message (you can change this)</dt><dd><textarea data-bf-msg rows="4" maxlength="1500" style="width:100%">' + esc(v.message) + '</textarea></dd><dt>Invoice details (fixed)</dt><dd style="white-space:pre-wrap">' + esc(v.details) + '</dd>' : '<dt>Subject</dt><dd>' + esc(v.subject) + '</dd>' + (v.html ? '' : '<dt>Message</dt><dd style="white-space:pre-wrap">' + esc(v.body) + '</dd>')) + '</dl>' + reviewFrame(v) +
      (S.cfg.settings.mail_mode === 'test' ? '<p class="bf-warn">Test mode: nothing is emailed to the real recipient. The message goes only to the operator, and you get the link below to try the client page yourself.</p>' : '') + (S.ed && S.ed.rec && S.ed.rec.internal_only ? '<p class="bf-warn">This invoice was kept internal. Sending releases it to the client; its invoice and due dates stay the same.</p>' : '') +
      (S.ed && S.ed.kind === 'po' && S.ed.rec && S.ed.rec.sent_at && v.action === 'send' ? '<p class="bf-warn">This PO was already sent' + (S.ed.rec.sent_to ? ' to ' + esc(S.ed.rec.sent_to) : '') + ' on ' + fdate((S.ed.rec.sent_at || '').slice(0, 10)) + '. Sending again emails the vendor a second time.</p>' : '') + (v.needEmail ? '<p class="bf-warn">' + (S.ed && S.ed.kind === 'po' ? 'There is no email on file for this vendor. Type it here and it is saved to the Vendors list for next time.' : 'This job has no client email yet. Type it here and it is saved to the job for next time.') + '</p><input class="bf-in" type="email" data-bf-ce placeholder="' + (S.ed && S.ed.kind === 'po' ? 'vendor@email.com' : 'client@email.com') + '" value="' + esc(v.ce || '') + '">' : '') + '<div class="bf-bar"><button class="bf-btn" type="button" data-bf-act="confirm-' + v.action + '">Yes, send it</button><button class="bf-btn alt" type="button" data-bf-act="cancel-review">Cancel</button></div></div>';
  }
  function noCodeText(r) {   // a PO line with no budget line saves fine as a draft, but it lands as Uncoded on the budget, so warn before it is approved
    var n = ((r && r.lines) || []).filter(function (l) { return !String(l.cost_code || '').trim(); }).length;
    return n ? (n === 1 ? '1 line has no budget line' : n + ' lines have no budget line') + '. Pick one for each before you approve, or it shows as Uncoded on the budget.' : '';
  }
  function refreshTotals() {
    var m = S.el.querySelector('.bf-modal'); if (!m || !S.ed) return;
    var k = S.ed.kind, r = S.ed.rec, c = calc(k, r), t = m.querySelector('[data-tot]'); if (!t) return;
    var nc = m.querySelector('[data-nocode]'); if (nc && k === 'po') { var nt = noCodeText(r); nc.textContent = nt; nc.hidden = !nt; }
    c.lt.forEach(function (v, i) { var e = m.querySelector('[data-lt="' + i + '"]'); if (e) { if (k === 'po') e.textContent = money(v); else e.innerHTML = money(v) + '<small class="bf-lc">your cost ' + money(c.bc[i]) + '</small>'; } });
    if (k === 'po') t.innerHTML = '<div><small>PO total</small><b>' + money(c.builder) + '</b></div>' + (r.totals ? (function () { var bl = r.totals.billed != null ? r.totals.billed : r.totals.paid; return '<div><small>Billed</small><b>' + money(bl) + '</b></div><div><small>Paid</small><b>' + money(r.totals.paid) + '</b></div><div><small>Left to bill</small><b>' + money(Math.round((c.builder - bl) * 100) / 100) + '</b></div>'; })() : '');
    if (k === 'co') t.innerHTML = '<div><small>Your cost</small><b>' + money(c.builder) + '</b></div><div><small>Your markup</small><b>' + money(c.price - c.builder) + '</b></div><div><small>Client pays</small><b>' + money(c.price) + '</b></div>';
    if (k === 'inv') { var sub = r.mode === 'flat' ? n2(r.flat_amount) : c.price, tax = r2(sub * n2(r.tax_pct) / 100), ret = r2(sub * n2(r.retainage_pct) / 100), paid = r.totals ? r.totals.paid : 0, cr = r.totals ? n2(r.totals.credited) : 0; t.innerHTML = '<div><small>Subtotal</small><b>' + money(sub) + '</b></div>' + (tax ? '<div><small>Tax</small><b>' + money(tax) + '</b></div>' : '') + (ret ? '<div><small>Retainage held</small><b>-' + money(ret) + '</b></div>' : '') + '<div><small>Total</small><b>' + money(sub + tax - ret) + '</b></div>' + (cr ? '<div><small>Credit memos applied</small><b>-' + money(cr) + '</b></div>' : '') + '<div><small>Balance due</small><b>' + money(sub + tax - ret - paid - cr) + '</b></div>'; }
  }
  function setPath(o, path, v) { var p = path.split('.'); for (var i = 0; i < p.length - 1; i++) { o[p[i]] = o[p[i]] || {}; o = o[p[i]]; } o[p[p.length - 1]] = v; }
  function syncField(t) {
    var ed = S.ed; if (!ed) return;
    if (t.dataset.f === 'materials_only') ed.rec._mo_set = true;   // a person chose: from then on the lines no longer decide it
    if (t.dataset.f === 'variance.code' && ed.rec.variance) { var oldv = ed.rec.variance.code || ''; (ed.rec.lines || []).forEach(function (l) { if (l.variance_code === oldv) delete l.variance_code; }); }   // the PO code is the code for every line that still follows it
    if (t.dataset.f) setPath(ed.rec, t.dataset.f, t.type === 'checkbox' ? t.checked : t.value);
    else if (t.dataset.l) { var p = t.dataset.l.split(':'); if (p[1] === 'cost_code' && t.value === '__new__') { ed.rec.lines[+p[0]]._newcode = true; ed.rec.lines[+p[0]].cost_code = ''; drawEditor(); return; } ed.rec.lines[+p[0]][p[1]] = t.value; if (ed.kind === 'po' && p[1] === 'cost_type' && !ed.rec._mo_set) { var ls = ed.rec.lines.filter(function (l) { return l.desc || n2(l.unit_cost); }), allMat = ls.length > 0 && ls.every(function (l) { return l.cost_type === 'Materials'; }); if (!!ed.rec.materials_only !== allMat) { ed.rec.materials_only = allMat; var mo = document.querySelector('[data-f="materials_only"]'); if (mo) mo.checked = allMat; } } }
    else if (t.hasAttribute('data-subs')) ed.rec.subs = t.value.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
    else if (t.dataset.poid) { var ids = ed.rec.po_ids || []; ed.rec.po_ids = t.checked ? ids.concat(t.dataset.poid) : ids.filter(function (x) { return x !== t.dataset.poid; }); }
    else if (t.dataset.sg) { var q = t.dataset.sg.split(':'); ed.rec.signers_planned[+q[0]][q[1]] = t.value; }
  }
  function sectionsOf(r) {
    var t = r._sections != null ? r._sections : (r.sections || []).map(function (x) { return x.title + '\n' + x.body; }).join('\n\n');
    return String(t).split(/\n\s*\n/).map(function (b) { var l = b.split('\n'); return { title: (l.shift() || '').trim(), body: l.join('\n').trim() }; }).filter(function (x) { return x.title || x.body; });
  }
  function payload() {
    var ed = S.ed, r = ed.rec, b = { job: S.job.id, id: ed.isNew ? undefined : r.id, title: r.title, lines: r.lines, notes_internal: r.notes_internal };
    if (ed.kind === 'co' && ed.isNew && r.reverses_id) b.reverses = r.reverses_id;   // a correction to a signed change order points at it
    if (ed.kind === 'po') Object.assign(b, { vendor: r.vendor, materials_only: r.materials_only, due_date: r.due_date, completion_date: r.completion_date, plans_url: r.plans_url, ref_po: r.ref_po, ref_co: r.ref_co, scope: r.scope, variance: r.variance, notes_vendor: r.notes_vendor });
    if (ed.kind === 'co') Object.assign(b, { description: r.description, days_impact: r.days_impact, approval_deadline: r.approval_deadline, notes_client: r.notes_client, notes_vendor: r.notes_vendor, terms: r.terms, subs: r.subs, po_ids: r.po_ids, sections: sectionsOf(r), payment_effect: r.payment_effect, payment_text: r.payment_text, invoice_on_approval: r.invoice_on_approval, plans_url: r.plans_url, signers: (r.signers_planned || []).filter(function (s) { return s.name || s.email; }) });
    if (ed.kind === 'inv') Object.assign(b, { mode: r.mode, flat_amount: r.flat_amount, invoice_date: r.invoice_date, terms: r.terms, due_date: r.due_date, milestone: r.milestone, description: r.description || '', tax_pct: r.tax_pct, retainage_pct: r.retainage_pct, notes_client: r.notes_client, client: r.client, co_ids: r.co_ids, draw_id: r.draw_id });
    return b;
  }
  // One save at a time: a second tap while the first is still going would otherwise make a second record. The buttons grey out and say "Saving..." until the answer comes back.
  function setSaving(on) {
    if (!S.el) return;
    [].forEach.call(S.el.querySelectorAll('[data-bf-act="save"],[data-bf-act="send"],[data-bf-act="confirm-send"]'), function (x) {
      if (on) { x.dataset.was = x.textContent; x.disabled = true; if (x.dataset.bfAct === 'save') x.textContent = 'Saving...'; } else { x.disabled = false; if (x.dataset.was) { x.textContent = x.dataset.was; delete x.dataset.was; } }
    });
  }
  function save() {
    if (S.saving) return Promise.resolve(null);
    S.saving = true; setSaving(true);
    var done = function (v) { S.saving = false; setSaving(false); return v; };
    return saveNow().then(done, function (e) { done(); throw e; });
  }
  function saveNow() {
    var ed = S.ed, ep = { po: 'po/save', co: 'co/save', inv: 'inv/save' }[ed.kind];
    if (ed.kind === 'inv' && !ed.isNew && ed.rec.status !== 'draft') {   // an invoice already sent: changing its amount changes what the client owes. One plain confirm; the client is not emailed.
      var was = ((S.data && S.data.invoices) || []).filter(function (x) { return x.id === ed.rec.id; })[0], nowAmt = ed.rec.mode === 'flat' ? n2(ed.rec.flat_amount) : null;
      if (was && was.mode === 'flat' && nowAmt != null && Math.abs(nowAmt - n2(was.flat_amount)) > 0.004 && !confirm('Change the amount of ' + (ed.rec.number || 'this invoice') + ' from ' + money(was.flat_amount) + ' to ' + money(nowAmt) + '? It was already sent. The client is not emailed about the change.')) return Promise.resolve(null);
    }
    var save = function (extra) { return call('POST', ep, Object.assign(payload(), extra || {})); };
    return save().then(function (r0) {
      if (r0 && r0.needs_confirm) {   // a real change to an approved PO takes it back to draft: say so first, save only after a yes
        if (!confirm(r0.warning || 'This takes the PO back to draft. The vendor gets the new version when you send it again.')) return { ok: false, error: 'Not saved. The PO is unchanged.' };
        return save({ confirm_draft: true });
      }
      return r0;
    }).then(function (r) {
      if (!r.ok) { flash(r.error, true); return null; }
      var rec = r.po || r.co || r.invoice; S.ed = { kind: ed.kind, rec: rec, isNew: false }; flash('Saved ' + rec.number + '.'); return load().then(function () { return rec; });
    });
  }
  function actCall(kind, a, extra) {
    var ep = { po: 'po/act', co: 'co/act', inv: 'inv/act' }[kind], r = S.ed.rec;
    return call('POST', ep, Object.assign({ job: S.job.id, id: r.id, action: a }, extra || {})).then(function (res) {
      if (!res.ok) { flash(res.error, true); return null; }
      return res;
    });
  }
  // After a change order goes out for e-signature the firm's own mailbox emails the signer. The portal's outbox says whether that email really went out or was held (test data never leaves the team's mail),
  // so the banner is filled in from that record, never assumed. Owners and office read it; anyone else keeps the neutral wording.
  function signMailCheck(res) {
    var co = res.co || {}, num = co.number || '', t0 = Date.now() - 20000, who = ((co.signers || []).map(function (x) { return x.name || x.email; }).filter(Boolean).join(', ')) || 'the client', n = 0, job = S.job && S.job.id;
    var say = function (m, bad) { S.note = m; S.noteBad = !!bad; var t = S.el && S.el.querySelector('.bf-note'); if (t) { t.textContent = m; t.className = 'bf-note show' + (bad ? ' bad' : ''); } };
    var base = S.chat || '';
    if (!base || !job) { say('Sent for e-signature. The firm\'s own email carries the signing link to ' + who + '.'); return; }
    var tryOnce = function () {
      n++;
      fetch(base + '/api/dash/portal-mail-log?job=' + encodeURIComponent(job), { headers: { Authorization: 'Bearer ' + S.key }, cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
        if (!j || !j.ok) { say('Sent for e-signature. The firm\'s own email carries the signing link to ' + who + '. The send record is in the job\'s Messages.'); return; }
        var m = (j.mail || []).filter(function (x) { return x.kind === 'signing' && Date.parse(x.at) >= t0 && (!num || String(x.subject || '').indexOf(num) >= 0); })[0];
        if (!m) { if (n < 4) setTimeout(tryOnce, 4000); else say('Sent for e-signature. The signing email has not shown up in the send record yet. Check again in a minute before telling the client.'); return; }
        var held = (m.held || []).length > 0, got = (m.to || []).length > 0 && m.delivered;
        if (got && !held) say('Signing email sent to ' + (m.to || []).join(', ') + ' from the firm\'s mailbox.');
        else if (got && held) say('Test data: the signing email went to the test address, not to ' + (m.held || []).join(', ') + '. The client was not emailed.', true);
        else say('Nothing was emailed to ' + ((m.would_send_to || m.held || []).join(', ') || who) + '. The email was held, so the signer has no link. Test data only goes to the team\'s own mail.', true);
      }).catch(function () { say('Sent for e-signature. The firm\'s own email carries the signing link to ' + who + '.'); });
    };
    setTimeout(tryOnce, 3000);
  }
  function afterAct(res, msg) {
    var rec = res.po || res.co || res.invoice; if (res.deleted) { closeEditor(); flash(msg || 'Deleted.'); return load(); }
    S.ed = { kind: S.ed.kind, rec: rec, isNew: false }; S.review = null;
    var m = msg || 'Done.'; if (res.link) m += ' Link for the ' + (S.ed.kind === 'po' ? 'vendor' : 'client') + ': ' + res.link; if (res.links) m += ' Links: ' + res.links.map(function (l) { return l.name + ': ' + l.link; }).join(' · ');
    S.lastLinks = res.links || (res.link ? [{ name: '', link: res.link }] : null);
    flash(m); return load();
  }
  function startSend(kind) {
    var r = S.ed.rec, to, subj, body;
    if (kind === 'po') { to = [r.vendor.email || '(checking the vendor email…)']; subj = 'Purchase order ' + r.number + ' from ' + S.cfg.settings.company; body = 'Getting the exact email…'; }
    var needEmail = false; if (kind === 'po') { needEmail = !r.vendor.email; if (needEmail) to = ['(no email on file for ' + (r.vendor.name || 'this vendor') + ')']; } if (kind === 'co') { var jc = (S.data && S.data.job && S.data.job.client) || {}, pl = (r.signers_planned || []).filter(function (s) { return s.email; }), js = (jc.signers || []).filter(function (s) { return s.email; }); if (!js.length && jc.email) js = [{ name: jc.name, email: jc.email }]; var sg = js.length ? js : pl; needEmail = !sg.length; to = needEmail ? ['(no client email yet)'] : sg.map(function (s) { return s.name + ' <' + s.email + '>'; }); subj = 'Change order ' + r.number + ' for your approval'; body = r.title + '\nPrice ' + money(r.totals ? r.totals.price : calc('co', r).price) + (n2(r.days_impact) ? ', adds ' + n2(r.days_impact) + ' day(s)' : '') + '\nA link to review and approve online. They never see your cost or markup.'; }
    if (kind === 'inv') { to = [(r.client.name || '') + ' <' + r.client.email + '>']; subj = 'Invoice ' + r.number + ' from ' + S.cfg.settings.company; body = r.title + '\nBalance due ' + money(r.totals ? r.totals.balance : 0) + ' by ' + fdate(r.due_date) + '\nA link to view the invoice.'; }
    S.review = { action: 'send', to: to, subject: subj, body: body, needEmail: needEmail, loading: kind === 'po' }; drawEditor();
    if (kind === 'po') call('POST', 'po/act', { job: S.job.id, id: r.id, action: 'preview_send' }).then(function (p) { if (p && p.ok && S.review && S.review.action === 'send') { S.review.to = p.to && p.to.length ? p.to : ['(no email on file for ' + (r.vendor.name || 'this vendor') + ')']; S.review.needEmail = p.needs_email === true; S.review.expectTo = p.to && p.to[0] || ''; S.review.subject = p.subject; S.review.body = p.body; S.review.html = p.html || ''; S.review.loading = false; drawEditor(); } else if (p && !p.ok && S.review) { S.review = null; drawEditor(); flash(p.error || 'The email preview did not load.', true); } });   // the exact email from the server (same builder the send uses), and the Vendors list email
    if (kind === 'co') call('POST', 'co/act', { job: S.job.id, id: r.id, action: 'preview_send' }).then(function (p) { if (p && p.ok && S.review && S.review.action === 'send' && p.html) { S.review.subject = p.subject || S.review.subject; S.review.html = p.html; drawEditor(); } });   // the real email the send makes, drawn by the server
    if (kind === 'inv') call('POST', 'inv/act', { job: S.job.id, id: r.id, action: 'preview_send' }).then(function (p) { if (p && p.ok && S.review && S.review.action === 'send') { S.review.subject = p.subject; S.review.message = p.message; S.review.msg0 = p.message; S.review.subj0 = p.subject; S.review.details = p.details; S.review.body = p.body; S.review.html = p.html || ''; drawEditor(); } });   // the real email, so the person can change its wording before it goes
  }


  // ---------- batch 2: attachments, lien waivers, payments, credit memos, deposits, RFIs
  function fileB64(f) {
    if (/^image\//.test(f.type)) return shrink(f).then(function (b) { return { mime: 'image/jpeg', data: b, name: f.name.replace(/\.[^.]+$/, '') + '.jpg' }; });
    return new Promise(function (ok, no) { var rd = new FileReader(); rd.onload = function () { ok({ mime: f.type, data: String(rd.result).split(',')[1] || '', name: f.name }); }; rd.onerror = function () { no(new Error('Could not read that file.')); }; rd.readAsDataURL(f); });
  }
  function attachBox(r, k) {
    var at = r.attachments || [];
    return '<h4>Attachments</h4>' + (at.length ? '<ul class="bf-hist">' + at.map(function (a) { return '<li><button class="link" type="button" data-bf-fdl="' + esc(a.id) + '">' + esc(a.name) + '</button> ' + (a.stage ? '<span class="dk-m">' + (a.stage === 'pre' ? 'before work' : 'after work') + '</span> ' : '') + '<span class="dk-m">' + Math.max(1, Math.round((a.size || 0) / 1024)) + ' KB · ' + esc(a.by || '') + '</span> <button class="link" type="button" data-bf-fdel="' + esc(a.id) + '">Remove</button></li>'; }).join('') + '</ul>' : '<p class="dk-empty">No files yet.</p>') +
      '<div class="bf-bar">' + (k === 'po' ? '<select data-bf-stage><option value="">Attach as…</option><option value="pre">Before work</option><option value="post">After work</option></select>' : '') + '<label class="bf-btn alt bf-file">Attach photo or file<input type="file" accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt" multiple hidden data-bf-att></label><span class="dk-m">Photos are shrunk to fit. Files up to about 2 MB.</span></div>';
  }
  function waiverBox(r) {
    var w = r.waivers || [], nm = { conditional: 'Conditional', unconditional: 'Unconditional', progress: 'progress', final: 'final' };
    return '<h4>Lien waivers</h4>' + (w.length ? '<div class="tw"><table class="bt"><thead><tr><th>Type</th><th>Through</th><th class="r">Amount</th><th>Status</th><th></th></tr></thead><tbody>' + w.map(function (x) { return '<tr><td>' + nm[x.type] + ' ' + nm[x.stage] + '</td><td>' + fdate(x.through_date) + '</td><td class="r">' + money(x.amount) + '</td><td>' + badge(x.status === 'received' ? 'Approved' : x.status === 'not_needed' ? 'Void' : 'Draft').replace(/>[^<]*</, '>' + (x.status === 'received' ? 'Received' : x.status === 'not_needed' ? 'Not needed' : 'Requested') + '<') + '</td><td>' +
      (x.file_id ? '<button class="link" type="button" data-bf-fdl="' + esc(x.file_id) + '">View</button> ' : '<label class="bf-file link">Upload<input type="file" accept=".pdf,image/*" hidden data-bf-att data-waiver="' + esc(x.id) + '"></label> ') +
      (x.status === 'requested' ? '<button class="link" type="button" data-bf-wa="waiver_update:' + esc(x.id) + ':received">Mark received</button> ' : '') + '<button class="link" type="button" data-bf-wa="waiver_delete:' + esc(x.id) + '">Remove</button></td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="dk-empty">None requested.</p>') +
      '<form class="bf-form bf-inline" data-bf-waiver><select name="type"><option value="conditional">Conditional</option><option value="unconditional">Unconditional</option></select><select name="stage"><option value="progress">Progress</option><option value="final">Final</option></select><input name="amount" inputmode="decimal" placeholder="Amount"><input name="through_date" type="date"><button class="bf-btn alt" type="submit">Request waiver</button></form>';
  }
  function dlFile(id) {
    call('GET', 'file/get?job=' + encodeURIComponent(S.job.id) + '&id=' + encodeURIComponent(id)).then(function (r) {
      if (!r.ok) return flash(r.error, true);
      var bin = atob(r.data), u8 = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      var url = URL.createObjectURL(new Blob([u8], { type: r.mime })), a = document.createElement('a'); a.href = url; a.download = r.name; if (/^(image|application\/pdf)/.test(r.mime)) { a.target = '_blank'; a.removeAttribute('download'); } document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    });
  }
  function attachFiles(files, waiverId, stage) {
    var ed = S.ed; if (!ed) return; var list = [].slice.call(files); flash('Attaching…');
    return list.reduce(function (p, f) {
      return p.then(function () { return fileB64(f).then(function (x) { return call('POST', 'file/upload', { job: S.job.id, kind: ed.kind, id: ed.rec.id, name: x.name, mime: x.mime, data: x.data, stage: stage || '', waiver_id: waiverId || undefined }); }).then(function (r) { if (!r.ok) { flash(r.error, true); return; } ed.rec.attachments = r.attachments; if (r.waivers) ed.rec.waivers = r.waivers; }).catch(function (e) { flash(e.message, true); }); });
    }, Promise.resolve()).then(function () { flash('Attached.'); drawEditor(); load(); });
  }
  function pill(t) { return '<span class="bf-st">' + esc(t) + '</span>'; }
  function payTab() {
    var p = S.pays; if (!p) return '<p class="dk-empty">Loading…</p>';
    return '<div class="big">' + kpi('Payments received', money(p.total_payments)) + kpi('Credits applied', money(p.total_credits)) + kpi('Deposits held', money(p.deposits_held)) + '</div>' + (p.rows.length ? '<div class="tw"><table class="bt"><thead><tr><th>Date</th><th>Type</th><th>For</th><th>Method</th><th>Ref</th><th class="r">Amount</th></tr></thead><tbody>' + p.rows.map(function (x) { return '<tr><td>' + fdate(x.date) + '</td><td>' + esc(x.type) + '</td><td>' + esc((x.ref_number || '') + ' ' + (x.title || '')) + '</td><td>' + esc(x.method || '') + '</td><td>' + esc(x.ref || '') + '</td><td class="r">' + money(x.amount) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="dk-empty">No payments yet. Record them on an invoice.</p>');
  }
  function invSelect(d) { return '<select name="inv_id" required><option value="">Apply to invoice…</option>' + d.invoices.filter(function (i) { return i.status !== 'draft' && i.status !== 'void' && i.totals.balance > 0.004; }).map(function (i) { return '<option value="' + esc(i.id) + '">' + esc(i.number + ' ' + i.title + ' (' + money(i.totals.balance) + ' due)') + '</option>'; }).join('') + '</select>'; }
  var CMF = { mode: 'lines', n: 1 };
  function cmTypes() { var t = (S.cfg && S.cfg.settings && S.cfg.settings.cost_types) || []; return t.length ? t : ['Labor', 'Materials', 'Subcontractor', 'Equipment', 'Other']; }
  function cmRow(i) { return '<div class="bf-card" data-bf-cmrow style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><input name="idesc" placeholder="Item" aria-label="Item"> <select name="itype" aria-label="Cost type"><option value="">Cost type</option>' + cmTypes().map(function (x) { return '<option>' + esc(x) + '</option>'; }).join('') + '</select> <input name="iunit" inputmode="decimal" placeholder="Unit amount" aria-label="Unit amount" data-bf-cmcalc> <input name="iqty" inputmode="decimal" value="1" placeholder="Quantity" aria-label="Quantity" data-bf-cmcalc> <b data-bf-cmamt>$0.00</b>' + (i > 0 ? ' <button class="link" type="button" data-bf-cmdel="' + i + '">Remove</button>' : '') + '</div>'; }
  function cmForm() {
    var rows = ''; if (CMF.mode === 'lines') for (var i = 0; i < CMF.n; i++) rows += cmRow(i);
    return '<form class="bf-form" data-bf-cm><h4>New credit memo <span class="bf-st">Draft</span></h4><label>Title <b>*</b><input name="title" required></label><label>ID # (optional, blank = automatic)<input name="number" placeholder="Automatic"></label><label>Description<textarea name="description" rows="2"></textarea></label><label>Reason (what work or materials were removed)<input name="reason"></label>' +
      '<div class="bf-bar"><b>Amount</b> <button class="bf-btn' + (CMF.mode === 'flat' ? '' : ' alt') + '" type="button" data-bf-cmmode="flat">Flat fee</button><button class="bf-btn' + (CMF.mode === 'lines' ? '' : ' alt') + '" type="button" data-bf-cmmode="lines">Line items</button></div>' +
      (CMF.mode === 'flat' ? '<label>Amount<input name="amount" inputmode="decimal" placeholder="0.00"></label>' : rows + '<button class="bf-btn alt" type="button" data-bf-cmadd>+ Item</button> <div class="dk-m">Cost types are never shown to the client.</div> <div>Total <b data-bf-cmtot>$0.00</b></div>') +
      '<label class="bf-chk" style="margin-top:10px"><input type="checkbox" name="show_lines" checked> Show line items to client</label>' +
      '<div class="dk-m"><b>QuickBooks</b> Status: Not released. When you release it, it goes on the QuickBooks changes list.</div>' +
      '<div class="bf-bar"><button class="bf-btn" type="submit">Save</button><button class="bf-btn alt" type="button" data-bf-askcm="1">Ask BF</button></div></form>';
  }
  function cmRead(f) { var lines = [].slice.call(f.querySelectorAll('[data-bf-cmrow]')).map(function (r) { var q = Number(r.querySelector('[name=iqty]').value || 1), u = Number(String(r.querySelector('[name=iunit]').value).replace(/[$,]/g, '') || 0); return { desc: r.querySelector('[name=idesc]').value, cost_type: r.querySelector('[name=itype]').value, qty: q, unit_amount: u, amount: Math.round(q * u * 100) / 100 }; }); return lines; }
  function cmSnap(f) { var o = { f: {}, rows: [] }; ['title', 'number', 'description', 'reason', 'amount'].forEach(function (k) { if (f[k]) o.f[k] = f[k].value; }); o.rows = [].slice.call(f.querySelectorAll('[data-bf-cmrow]')).map(function (r) { return { d: r.querySelector('[name=idesc]').value, t: r.querySelector('[name=itype]').value, u: r.querySelector('[name=iunit]').value, q: r.querySelector('[name=iqty]').value }; }); return o; }
  function cmRestore(o) { var f = S.el.querySelector('[data-bf-cm]'); if (!f) return; Object.keys(o.f).forEach(function (k) { if (f[k]) f[k].value = o.f[k]; }); [].slice.call(f.querySelectorAll('[data-bf-cmrow]')).forEach(function (r, i) { var x = o.rows[i]; if (!x) return; r.querySelector('[name=idesc]').value = x.d; r.querySelector('[name=itype]').value = x.t; r.querySelector('[name=iunit]').value = x.u; r.querySelector('[name=iqty]').value = x.q; }); cmCalc(f); }
  function cmCalc(f) { var t = 0; [].slice.call(f.querySelectorAll('[data-bf-cmrow]')).forEach(function (r) { var q = Number(r.querySelector('[name=iqty]').value || 0), u = Number(String(r.querySelector('[name=iunit]').value).replace(/[$,]/g, '') || 0), a = Math.round(q * u * 100) / 100; t += a; r.querySelector('[data-bf-cmamt]').textContent = money(a); }); var el = f.querySelector('[data-bf-cmtot]'); if (el) el.textContent = money(t); }
  function cmAtt(c) {   // files on a credit memo (staff only: the client portal never gets them). Same upload route and file viewer as invoices and bills.
    var at = c.attachments || [];
    return '<div class="dk-m" style="margin:10px 0">' + at.map(function (a) { return '<button class="link" type="button" data-bf-fdl="' + esc(a.id) + '">' + esc(a.name) + '</button> <button class="link" type="button" data-bf-cmfdel="' + esc(c.id) + ':' + esc(a.id) + '">Remove</button>'; }).join(' · ') + (at.length ? ' ' : '') + '<label class="bf-btn alt bf-file">Attach photo or file<input type="file" accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt" multiple hidden data-bf-cmatt="' + esc(c.id) + '"></label> <span>Staff only. The client does not see these.</span></div>';
  }
  function cmAttach(id, files) {
    var list = [].slice.call(files); flash('Attaching…');
    return list.reduce(function (p, f) { return p.then(function () { return fileB64(f).then(function (x) { return call('POST', 'file/upload', { job: S.job.id, kind: 'cm', id: id, name: x.name, mime: x.mime, data: x.data }); }).then(function (r) { if (!r.ok) flash(r.error, true); }).catch(function (e) { flash(e.message, true); }); }); }, Promise.resolve()).then(function () { flash('Attached.'); load(); });
  }
  function cmTab(d) {
    var l = d.cms || [];
    return cmForm() + '<p class="dk-m">A credit memo lowers what the client owes. Release it and the client is emailed right away and sees it in their portal, and it goes on the QuickBooks changes list. It can sit open: if a short payment comes in, BF offers to apply it. You can also apply it yourself to any invoice that is not void, and split it across more than one. Or tell Ask BF the property, amount and reason.</p>' +
      (l.length ? l.map(function (c) { return '<div class="bf-card"><b>' + esc(c.number + ' ' + c.title) + '</b> ' + pill(c.status === 'void' ? 'Void' : c.status === 'awaiting_ok' ? 'Waiting for OK \u00b7 ' + money(c.amount) : c.status === 'draft' ? 'Draft \u00b7 Not released \u00b7 ' + money(c.amount) : money(c.remaining) + ' left of ' + money(c.amount)) + (c.client_visible === false ? ' ' + pill('Internal only') : '') + (c.reason ? '<div class="dk-m">' + esc(c.reason) + '</div>' : '') + (c.applied || []).map(function (a) { return '<div class="dk-m">Applied ' + money(a.amount) + ' to ' + esc(a.inv_number) + ' · <button class="link" data-bf-x2="cm:unapply:' + esc(c.id) + ':' + esc(a.id) + '">Remove</button></div>'; }).join('') + cmAtt(c) + (c.status !== 'void' ? '<div style="margin:10px 0"><button class="link" type="button" data-bf-cmcom="' + esc(c.id) + '">' + (S.cmcom && S.cmcom[c.id] ? 'Hide comments' : 'Comments') + '</button></div>' + (S.cmcom && S.cmcom[c.id] ? cmPanel('cm', c) : '') : '') + (c.status === 'draft' ? '<button class="bf-btn" data-bf-x2="cm:release:' + esc(c.id) + '">Release</button>' : '') + (c.status === 'issued' && c.client_visible !== false ? '<div class="dk-m">' + (c.emailed_at ? 'Emailed to ' + esc(c.emailed_to || 'the client') + ' on ' + esc(String(c.emailed_at).slice(0, 10)) + '.' : 'Not emailed yet. Add the client\'s email on the job, then press Email to client.') + '</div>' + (S.cfg && S.cfg.can_release_invoice ? '<button class="bf-btn alt" type="button" data-bf-cmmail="' + esc(c.id) + (c.emailed_at ? ':again' : '') + '">' + (c.emailed_at ? 'Resend to client' : 'Email to client') + '</button>' : '') : '') + (c.status === 'awaiting_ok' ? '<div class="dk-m">From an approved deductive change order. It comes off the next draw invoice once approved.</div><button class="bf-btn" data-bf-x2="cm:approve:' + esc(c.id) + '">Approve credit</button>' : '') + (c.status !== 'void' && c.status !== 'awaiting_ok' && c.status !== 'draft' && c.remaining > 0.004 ? '<form class="bf-form bf-inline" data-bf-apply="cm:' + esc(c.id) + '">' + invSelect(d) + '<input name="amount" inputmode="decimal" value="' + c.remaining + '"><button class="bf-btn alt" type="submit">Apply to invoice</button></form>' : '') + (c.status !== 'void' && !(c.applied || []).length ? '<div style="margin-top:12px;display:flex;gap:18px"><button class="link" data-bf-x2="cm:void:' + esc(c.id) + '">Void</button>' + (c.status === 'draft' ? '<button class="link" data-bf-x2="cm:delete:' + esc(c.id) + '">Delete draft</button>' : '') + '</div>' : '') + '</div>'; }).join('') : '<p class="dk-empty">No credit memos.</p>');
  }
  function depTab(d) {
    var l = d.deps || [];
    return '<form class="bf-form bf-inline" data-bf-dep><input name="title" placeholder="Deposit (for example Retainer)"><input name="amount" inputmode="decimal" placeholder="Amount" required><input name="method" placeholder="Method (check, wire)"><input name="ref" placeholder="Check # / ref"><button class="bf-btn" type="submit">Record deposit</button></form><p class="dk-m">A deposit is money received before an invoice. Apply it to an invoice and it becomes a payment on it.</p>' +
      (l.length ? l.map(function (c) { return '<div class="bf-card"><b>' + esc(c.number + ' ' + c.title) + '</b> ' + pill(c.status === 'void' ? 'Void' : money(c.remaining) + ' left of ' + money(c.amount)) + '<div class="dk-m">' + fdate(c.date) + (c.method ? ' · ' + esc(c.method) : '') + (c.ref ? ' · ' + esc(c.ref) : '') + '</div>' + (c.applied || []).map(function (a) { return '<div class="dk-m">Applied ' + money(a.amount) + ' to ' + esc(a.inv_number) + ' · <button class="link" data-bf-x2="dep:unapply:' + esc(c.id) + ':' + esc(a.id) + '">Remove</button></div>'; }).join('') + (c.status !== 'void' && c.remaining > 0.004 ? '<form class="bf-form bf-inline" data-bf-apply="dep:' + esc(c.id) + '">' + invSelect(d) + '<input name="amount" inputmode="decimal" value="' + c.remaining + '"><button class="bf-btn alt" type="submit">Apply</button></form>' : '') + (c.status !== 'void' && !(c.applied || []).length ? '<button class="link" data-bf-x2="dep:void:' + esc(c.id) + '">Void</button> <button class="link" data-bf-x2="dep:delete:' + esc(c.id) + '">Delete</button>' : '') + '</div>'; }).join('') : '<p class="dk-empty">No deposits.</p>');
  }
  function rfiTab(d) {
    var l = d.rfis || [];
    return '<form class="bf-form bf-inline" data-bf-rfi><input name="title" placeholder="RFI title" required><input name="to" placeholder="Ask who"><input name="question" placeholder="Question" required><input name="due_date" type="date"><button class="bf-btn" type="submit">Add RFI</button></form>' +
      (l.length ? l.map(function (x) { return '<div class="bf-card"><b>' + esc(x.number + ' ' + x.title) + '</b> ' + pill(x.status) + '<div class="dk-m">' + (x.to ? 'To ' + esc(x.to) + ' · ' : '') + (x.due_date ? 'due ' + fdate(x.due_date) : '') + '</div><div>' + esc(x.question) + '</div>' + (x.answer ? '<div class="dk-m">Answer: ' + esc(x.answer) + '</div>' : '') + (x.status === 'open' ? '<form class="bf-form bf-inline" data-bf-rfians="' + esc(x.id) + '"><input name="answer" placeholder="Answer" required><button class="bf-btn alt" type="submit">Record answer</button></form>' : '') + '<button class="link" data-bf-x2="rfi:' + (x.status === 'closed' ? 'reopen' : 'close') + ':' + esc(x.id) + '">' + (x.status === 'closed' ? 'Reopen' : 'Close') + '</button> <button class="link" data-bf-x2="rfi:delete:' + esc(x.id) + '">Delete</button></div>'; }).join('') : '<p class="dk-empty">No RFIs.</p>');
  }
  function b2Click(t) {
    var b;
    if ((b = t.closest('[data-bf-fdl]'))) { dlFile(b.dataset.bfFdl); return true; }
    if ((b = t.closest('[data-bf-cmmode]'))) { var sf = t.closest('form'), sn = cmSnap(sf); if (CMF.mode !== b.dataset.bfCmmode) { if (b.dataset.bfCmmode === 'flat' && sn.rows.some(function (x) { return x.d || x.u; }) && !confirm('Switching to Flat fee removes the line items.')) return true; CMF.mode = b.dataset.bfCmmode; CMF.n = 1; sn.rows = []; } draw(); cmRestore(sn); return true; }
    if (t.closest('[data-bf-cmadd]')) { var af2 = t.closest('form'), sn2 = cmSnap(af2); CMF.n++; draw(); cmRestore(sn2); return true; }
    if ((b = t.closest('[data-bf-cmdel]'))) { var df = t.closest('form'), sn3 = cmSnap(df); sn3.rows.splice(+b.dataset.bfCmdel, 1); CMF.n = Math.max(1, CMF.n - 1); draw(); cmRestore(sn3); return true; }
    if (t.closest('[data-bf-askcm]')) { var af = t.closest('form'), amt0 = af && af.amount && af.amount.value ? String(af.amount.value).trim() : (af ? String(cmRead(af).reduce(function (a, x) { return a + x.amount; }, 0) || '') : ''), why0 = af && af.reason && af.reason.value ? String(af.reason.value).trim() : ''; if (window.chatDraft) window.chatDraft('Issue a credit memo for ' + (amt0 ? '$' + amt0.replace(/^\$/, '') : '$') + ' on ' + (S.job.name || S.job.id) + (why0 ? (/^(because|for|due to)\b/i.test(why0) ? ' ' : ' because ') + why0 : ' because ')); return true; }   // opens Ask BF with the sentence started; Ask BF drafts the review screen
    if ((b = t.closest('[data-bf-creditoffer]'))) { var oid = b.dataset.bfCreditoffer; if (!confirm('Apply the open credit to this invoice? It covers the rest of what is owed.')) return true; b.disabled = true; call('POST', 'cm/apply-open', { job: S.job.id, inv_id: oid, action: 'apply_open' }).then(function (r) { b.disabled = false; if (!r.ok) return flash(r.error, true); flash(r.held ? 'Sent to Kyle or Mary for OK.' : 'Credit applied.'); load(); }); return true; }
    if ((b = t.closest('[data-bf-cmmail]'))) { var mq = b.dataset.bfCmmail.split(':'); if (mq[1] && !confirm('Send this credit memo to the client again?')) return true; b.disabled = true; call('POST', 'cm/email-send', { job: S.job.id, id: mq[0], again: !!mq[1] }).then(function (r) { b.disabled = false; if (!r.ok) return flash(r.error, true); flash('Emailed to ' + r.sent_to.join(', ') + '.'); load(); }); return true; }
    if ((b = t.closest('[data-bf-cmcom]'))) { var cid = b.getAttribute('data-bf-cmcom'); S.cmcom = S.cmcom || {}; S.cmcom[cid] = !S.cmcom[cid]; draw(); return true; }
    if ((b = t.closest('[data-bf-cmfdel]'))) { var cq = b.dataset.bfCmfdel.split(':'); if (!confirm('Remove this file?')) return true; call('POST', 'file/delete', { job: S.job.id, kind: 'cm', id: cq[0], file_id: cq[1] }).then(function (r) { if (!r.ok) return flash(r.error, true); load(); }); return true; }
    if ((b = t.closest('[data-bf-x2]'))) {
      var p = b.dataset.bfX2.split(':'), body = { job: S.job.id, id: p[2], action: p[1] }; if (p[3]) body.applied_id = p[3];
      if ((p[1] === 'delete' || p[1] === 'void') && !confirm((p[1] === 'void' ? 'Void' : 'Delete') + ' this?')) return true;
      call('POST', p[0] + '/act', body).then(function (r) { if (!r.ok) return flash(r.error, true); flash('Done.'); load(); }); return true;
    }
    if (S.ed && (b = t.closest('[data-bf-fdel]'))) { if (!confirm('Remove this file?')) return true; call('POST', 'file/delete', { job: S.job.id, kind: S.ed.kind, id: S.ed.rec.id, file_id: b.dataset.bfFdel }).then(function (r) { if (!r.ok) return flash(r.error, true); S.ed.rec.attachments = r.attachments; if (r.waivers) S.ed.rec.waivers = r.waivers; drawEditor(); load(); }); return true; }
    if (S.ed && (b = t.closest('[data-bf-wa]'))) { var q = b.dataset.bfWa.split(':'); call('POST', 'po/act', { job: S.job.id, id: S.ed.rec.id, action: q[0], waiver_id: q[1], status: q[2] }).then(function (r) { if (!r.ok) return flash(r.error, true); S.ed.rec.waivers = r.po.waivers; S.ed.rec.events = r.po.events; drawEditor(); load(); }); return true; }
    return false;
  }
  function b2Submit(f, e) {
    var job = S.job.id, done = function (m) { return function (r) { if (!r.ok) return flash(r.error, true); flash(m); load().then(function () { var e = S.ed; if (e && e.kind === 'inv' && e.rec && e.rec.id && S.data) { var f = S.data.invoices.filter(function (x) { return x.id === e.rec.id; })[0]; if (f) { e.rec.credits = f.credits; e.rec.totals = f.totals; e.rec.payments = f.payments; e.rec.status = f.status; draw(); } } }); }; };
    if (f.hasAttribute('data-bf-cm')) { e.preventDefault(); var ls = CMF.mode === 'lines' ? cmRead(f).filter(function (x) { return x.desc || x.amount; }) : [], body = { job: job, title: f.title.value, number: f.number.value, description: f.description.value, reason: f.reason.value, show_lines: f.show_lines.checked, draft: true, mode: CMF.mode }; if (CMF.mode === 'lines') { if (!ls.length) return flash('Add at least one item.', true); body.lines = ls; } else body.amount = f.amount.value; call('POST', 'cm/save', body).then(function (r) { if (r.ok) { CMF.n = 1; } done(r.pending ? 'Sent to Kyle or Mary for OK.' : 'Saved as a draft. Release it when ready.')(r); }); return true; }
    if (f.hasAttribute('data-bf-dep')) { e.preventDefault(); call('POST', 'dep/save', { job: job, title: f.title.value, amount: f.amount.value, method: f.method.value, ref: f.ref.value }).then(done('Deposit recorded.')); return true; }
    if (f.hasAttribute('data-bf-rfi')) { e.preventDefault(); call('POST', 'rfi/save', { job: job, title: f.title.value, question: f.question.value, to: f.to.value, due_date: f.due_date.value }).then(done('RFI added.')); return true; }
    if (f.hasAttribute('data-bf-rfians')) { e.preventDefault(); call('POST', 'rfi/act', { job: job, id: f.getAttribute('data-bf-rfians'), action: 'answer', answer: f.answer.value }).then(done('Answer recorded.')); return true; }
    if (f.hasAttribute('data-bf-apply') && f.getAttribute('data-bf-apply').indexOf('inv:') === 0) { e.preventDefault(); call('POST', 'cm/act', { job: job, id: f.cm_id.value, action: 'apply', inv_id: f.getAttribute('data-bf-apply').split(':')[1], amount: f.amount.value }).then(done('Credit applied.')); return true; }
    if (f.hasAttribute('data-bf-apply')) { e.preventDefault(); var p = f.getAttribute('data-bf-apply').split(':'); call('POST', p[0] + '/act', { job: job, id: p[1], action: 'apply', inv_id: f.inv_id.value, amount: f.amount.value }).then(done('Applied.')); return true; }
    if (f.hasAttribute('data-bf-waiver') && S.ed) { e.preventDefault(); call('POST', 'po/act', { job: job, id: S.ed.rec.id, action: 'waiver_add', type: f.type.value, stage: f.stage.value, amount: f.amount.value, through_date: f.through_date.value }).then(function (r) { if (!r.ok) return flash(r.error, true); S.ed.rec.waivers = r.po.waivers; S.ed.rec.events = r.po.events; drawEditor(); load(); }); return true; }
    return false;
  }

  // ---------- events
  function onClick(e) {
    var t = e.target, b;
    if (b2Click(t)) return;
    if ((b = t.closest('[data-bf-grp]'))) { var open = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', open); b.textContent = open ? '▾' : '▸'; b.closest('table').querySelectorAll('[data-bf-gc="' + b.dataset.bfGrp + '"]').forEach(function (r) { r.hidden = !open; }); b.closest('table').querySelectorAll('[data-bf-ge="' + b.dataset.bfGrp + '"]').forEach(function (r) { r.hidden = !open || !r.dataset.on; }); return; }
    if ((b = t.closest('[data-bf-est]'))) { var eo = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', eo); b.textContent = eo ? '▾' : '▸'; var er = b.closest('tr').nextElementSibling; if (er && er.classList.contains('bf-estrow')) { if (eo) er.dataset.on = '1'; else delete er.dataset.on; er.hidden = !eo; } return; }
    if ((b = t.closest('[data-bf-bt]'))) { S.bt = b.dataset.bfBt; draw(); return; }
    if ((b = t.closest('[data-bf-bedit]'))) { S.bedit = b.dataset.bfBedit === '1'; draw(); return; }
    if ((b = t.closest('[data-bf-mg]'))) { var q = b.dataset.bfMg.split(':'); b.disabled = true; call('POST', 'moneygate/decide', { id: q[0], decision: q[1] }).then(function (r) { if (!r.ok) { flash(r.error || 'Could not do that', true); b.disabled = false; return; } flash(q[1] === 'approve' ? 'OK’d. The change is now applied.' : q[1] === 'reject' ? 'Said no. Nothing changed.' : q[1] === 'flag' ? 'Marked not right. The office will look.' : 'Thanks.'); return load(); }); return; }
    if ((b = t.closest('[data-bf-tab]'))) { S.tab = b.dataset.bfTab; draw(); return; }
    if ((b = t.closest('[data-bf-new]'))) { openEditor(b.dataset.bfNew); return; }
    if ((b = t.closest('[data-bf-open]'))) { var p = b.dataset.bfOpen.split(':'); S.tab = p[0]; if (p[0] === 'bill') openBill(p[1]); else openEditor(p[0], p[1]); return; }
    if (t.closest('[data-bf-close]')) { closeEditor(); return; }
    if ((b = t.closest('[data-bf-vedit]'))) { S.vEdit = (S.vendors || []).filter(function (v) { return v.id === b.dataset.bfVedit; })[0]; draw(); return; }
    if (t.closest('[data-bf-vcancel]')) { S.vEdit = null; draw(); return; }
    if ((b = t.closest('[data-bf-vdel]'))) { if (confirm('Remove this vendor from your list? Existing purchase orders keep their name.')) call('POST', 'vendor/delete', { id: b.dataset.bfVdel }).then(function () { flash('Vendor removed.'); load(); }); return; }
    if (t.closest('[data-bf-bnew]')) { openBill(); return; }
    if ((b = t.closest('[data-bf-drw]'))) { var dq = b.dataset.bfDrw.split(':'); call('POST', 'inv/act', { job: S.job.id, id: dq[1], action: dq[0] === 'approve' ? 'approve_send' : 'draw_dismiss' }).then(function (r) { if (!r.ok) return flash(r.error, true); flash(dq[0] === 'approve' ? 'Approved and sent to the client.' : 'Dismissed.'); load(); }); return; }
    if ((b = t.closest('[data-bf-bill]'))) { var q = b.dataset.bfBill.split(':'); call('POST', 'co/act', { job: S.job.id, id: q[1], action: q[0] === 'approve' ? 'billing_approve' : 'billing_dismiss' }).then(function (r) { if (!r.ok) return flash(r.error, true); flash(q[0] === 'approve' ? 'Billing approved.' : 'Dismissed.'); load(); }); return; }
    if ((b = t.closest('[data-bf-rowopen]'))) { var ro = b.dataset.bfRowopen.split(':'); S.tab = ro[0]; openEditor(ro[0], ro[1]); return; }   /* the whole ready/waiting row opens its record; the buttons inside keep their own action (handled above) */
    if ((b = t.closest('[data-bf-rm]'))) { var rbox = S.el.querySelector('[data-bf-rmbox]'), rk = b.getAttribute('data-bf-rm');
      if (rk === 'list') { call('GET', 'removed/list?job=' + encodeURIComponent(S.job.id)).then(function (r) { if (!r.ok) { flash(r.error, true); return; } rbox.innerHTML = r.removed.length ? '<table class="bt"><thead><tr><th>Kind</th><th>Number</th><th>Title</th><th>Removed by</th><th></th></tr></thead><tbody>' + r.removed.map(function (x) { return '<tr><td>' + esc(x.kind) + '</td><td>' + esc(x.number) + '</td><td>' + esc(x.title) + '</td><td>' + esc(x.removed_by) + '</td><td><button type="button" class="bf-btn" data-bf-rm="' + esc(x.key) + '">Restore</button></td></tr>'; }).join('') + '</tbody></table>' : '<p class="dk-m">Nothing has been removed on this job.</p>'; }); return; }
      call('POST', 'removed/restore', { key: rk }).then(function (r) { if (!r.ok) { flash(r.error, true); return; } flash('Restored.'); load(); }); return; }
    if ((b = t.closest('[data-bf-sw]')) && b.tagName === 'INPUT') { var sk = b.getAttribute('data-bf-sw'), sb = {}; sb[sk] = b.checked; call('POST', 'cfg/switches', sb).then(function (r) { if (!r.ok) { flash(r.error, true); b.checked = !b.checked; return; } flash((r.changes || ['Saved'])[0] + '.'); load(); }); return; }
    if (t.closest('[data-bf-bank] summary')) { var bb = S.el.querySelector('[data-bf-bankbody]'); if (bb && !bb.getAttribute('data-loaded')) { bb.setAttribute('data-loaded', '1'); call('GET', 'stripe/status').then(function (r) { if (!r.ok) { bb.removeAttribute('data-loaded'); bb.textContent = r.error || 'Could not load.'; return; } bb.innerHTML = '<p class="muted">Mode: ' + esc(r.mode) + '. Key installed: ' + (r.key_installed ? 'yes' : 'no') + '. Webhook secret installed: ' + (r.webhook_secret_installed ? 'yes' : 'no') + '.</p><label>Largest invoice that shows Pay by bank, in dollars (0 = no limit)<input type="number" min="0" step="0.01" data-bf-bankmax value="' + esc(String(r.max_amount || 0)) + '"></label><label class="bf-chk"><input type="checkbox" data-bf-bankon' + (r.enabled ? ' checked' : '') + '> Show Pay by bank to clients</label><button class="bf-btn alt" data-bf-banksave>Save</button>'; }); } return; }
    if (t.closest('[data-bf-banksave]')) { var bm = S.el.querySelector('[data-bf-bankmax]'), bo = S.el.querySelector('[data-bf-bankon]'); call('POST', 'stripe/cfg', { max_amount: Number(bm.value || 0), enabled: bo.checked }).then(function (r) { if (!r.ok) return flash(r.error, true); flash('Saved.'); }); return; }
    if (t.closest('[data-bf-isave]')) { var ap = S.el.querySelector('[data-bf-iapp]').value.split(',').map(function (x) { return x.trim(); }).filter(Boolean), qb = S.el.querySelector('[data-bf-iqb]').checked, gg = S.el.querySelector('[data-bf-igoogle]'), body = { approvers: ap, qb_enabled: qb }; if (gg) body.require_google = gg.checked; call('POST', 'cfg/invoicing', body).then(function (r) { if (!r.ok) return flash(r.error, true); S.cfg.settings.invoice_approvers = r.approvers; S.cfg.settings.qbo.enabled = r.qb_enabled; S.cfg.settings.require_google = r.require_google; flash('Saved.'); }); return; }
    if (t.closest('[data-bf-draws]')) { openDraws(); return; }
    if ((b = t.closest('[data-bf-qb]')) && b.dataset.bfQb) { if (b.tagName === 'A') e.preventDefault(); qbAct(b.dataset.bfQb); return; }
    if (t.closest('[data-bf-qb]')) { call('GET', 'qb-export?job=' + encodeURIComponent(S.job.id)).then(function (r) { openText('QuickBooks-ready invoices', r.ok ? JSON.stringify(r.invoices, null, 2) : r.error, 'Not sent to QuickBooks. This is the shape a later sync will use. ' + r.invoices.length + ' invoice(s).'); }); return; }
    if (!S.ed) return;
    if ((b = t.closest('[data-bf-addline]'))) { var ty = b.dataset.bfAddline, nl = blankLine(S.ed.kind); if (ty) { nl.type = ty; nl.desc = { group: 'Group: ', allowance: 'Allowance: ', flat: 'Flat fee: ' }[ty]; if (ty === 'group') { nl.unit_cost = 0; nl.qty = 0; } } S.ed.rec.lines.push(nl); drawEditor(); return; }
    if (t.closest('[data-bf-sectpl]')) { S.ed.rec._sections = ['Summary', 'Scope of work', 'Included work', 'Contract price', 'Progress billing', 'Assumptions and exclusions', 'Schedule and warranty', 'Acceptance'].join('\n\n'); drawEditor(); return; }
    if (t.closest('[data-bf-preview]')) { var pr = S.ed.rec, pc = calc('co', pr); openText('Client preview (what the client sees)', (pr.number || 'New change order') + ' · ' + (pr.title || '') + '\n\n' + (pr.description || '') + '\n\n' + (pr.lines || []).filter(function (l) { return l.desc || n2(l.unit_cost); }).map(function (l, i) { return l.desc + '  ' + money(pc.lt[i] || 0); }).join('\n') + '\n\nTotal ' + money(pc.price) + '\nSchedule: ' + (n2(pr.days_impact) ? 'adds ' + n2(pr.days_impact) + ' working day(s)' : 'no change to the completion date') + '\nBilling: ' + ({ billed_with_next_progress: 'with the next progress payment', billed_on_approval: 'when approved', custom: pr.payment_text }[pr.payment_effect] || '(not chosen yet)') + (pr.approval_deadline ? '\nPlease respond by ' + fdate(pr.approval_deadline) : '') + '\n\n' + (pr.terms || ''), 'This is a text preview. The real page also shows your logo, license and the approval box.'); return; }
    if (t.closest('[data-bf-addsg]')) { (S.ed.rec.signers_planned = S.ed.rec.signers_planned || []).push({ name: '', email: '' }); drawEditor(); return; }
    if ((b = t.closest('[data-bf-codepick]'))) { var cl = S.ed.rec.lines[+b.dataset.bfCodepick]; cl._newcode = false; cl.cost_code = ''; drawEditor(); return; }
    if ((b = t.closest('[data-bf-delline]'))) { S.ed.rec.lines.splice(+b.dataset.bfDelline, 1); if (!S.ed.rec.lines.length) S.ed.rec.lines.push(blankLine(S.ed.kind)); drawEditor(); return; }
    if (t.closest('[data-bf-addco]')) {
      var cos = S.data.cos.filter(function (c) { return c.status === 'approved' && (!c.imported || (c.bt_billing && c.bt_billing.status === 'not_billed')) && (S.ed.rec.co_ids || []).indexOf(c.id) < 0; });
      if (!cos.length) { flash('No approved change orders left to add.', true); return; }
      cos.forEach(function (c) { S.ed.rec.co_ids = (S.ed.rec.co_ids || []).concat(c.id); S.ed.rec.lines.push({ desc: c.number + ' ' + c.title, cost_type: '', cost_code: '', qty: 1, unit: '', unit_cost: c.totals.price, markup_pct: 0 }); });
      S.ed.rec.lines = S.ed.rec.lines.filter(function (l) { return l.desc || n2(l.unit_cost); }); drawEditor(); flash('Added ' + cos.length + ' approved change order(s) at their client price.'); return;
    }
    if ((b = t.closest('[data-bf-act]'))) { doAct(b.dataset.bfAct, b); return; }
  }
  function doAct(a, btn) {
    var ed = S.ed, k = ed.kind, r = ed.rec;
    if (a === 'close') return closeEditor();
    if (a === 'cancel-review') { S.review = null; return drawEditor(); }
    if (a === 'save') return save();
    if (a === 'print') {   // the same PDF the client's invoice link prints; opened in a tab opened right now so a phone's pop-up blocker allows it
      var pw = null; try { pw = window.open('', '_blank'); } catch (e) { pw = null; }
      return call('GET', (k === 'po' ? 'po/pdf' : 'inv/pdf') + '?job=' + encodeURIComponent(S.job.id) + '&id=' + encodeURIComponent(r.id)).then(function (res) {
        if (!res || !res.ok) { if (pw) pw.close(); return flash((res && res.error) || 'Could not make the PDF.', true); }
        var bin = atob(res.data), u8 = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        var url = URL.createObjectURL(new Blob([u8], { type: 'application/pdf' }));
        if (pw) { pw.location.href = url; return; }
        var dl = document.createElement('a'); dl.href = url; dl.download = res.name || (k === 'po' ? 'Purchase order.pdf' : 'Invoice.pdf'); document.body.appendChild(dl); dl.click(); dl.remove();   // no new tab allowed: save the file instead
      });
    }
    if (a === 'signlink') return call('GET', 'co/test-signing-link?id=' + encodeURIComponent(r.id)).then(function (res) {   // test documents only; the server refuses live ones and non owner/office roles
      if (!res || !res.ok) return flash((res && res.error) || 'Could not get the signing page.', true);
      if (!res.links || !res.links.length) return flash('No test signing link for this change order. Live ones are emailed to the signer.', true);
      var m = document.querySelector('.bf-modal'), box = m && m.querySelector('.bf-signlinks');
      if (!box && m) { box = document.createElement('div'); box.className = 'bf-signlinks'; box.style.cssText = 'margin:10px 0;padding:10px;border:1px solid #cfc7b5;border-radius:8px'; m.appendChild(box); }
      if (box) box.innerHTML = '<b>Test signing pages (nothing is emailed in test mode)</b><br>' + res.links.map(function (x) { return '<a href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.email) + '</a>'; }).join('<br>');
    });
    if (a === 'work') return actCall('po', 'work', { complete: r.work_status !== 'complete' }).then(function (res) { if (res) afterAct(res, res.po.work_status === 'complete' ? 'Work marked complete.' : 'Work reopened.'); });
    if (a === 'bill_pay') { var sel = S.el.querySelector('select[data-bpm="' + btn.dataset.idv + '"]'), how = sel ? sel.value : ''; if (!how) { flash('Pick how it was paid first.', true); return; } return actCall(k, 'bill_pay', { bill_id: btn.dataset.idv, method: how }).then(function (res) { if (!res) return; if (res.pending || !res.po) { flash('Sent to Kyle or Mary for OK. Nothing has changed yet.'); return load(); } afterAct(res, 'Marked paid.'); }); }
    if (a === 'bill_delete' || a === 'payment_delete') { if (!confirm('Remove this ' + (btn.dataset.what || 'payment') + (btn.dataset.amt ? ' of ' + btn.dataset.amt : '') + '? It stays on file and an owner can restore it.')) return; var x = {}; x[btn.dataset.idf] = btn.dataset.idv; return actCall(k, a, x).then(function (res) { if (res) afterAct(res, 'Removed.'); }); }
    if (a === 'confirm_payment') { if (!confirm('Confirm the money has reached the bank? This records ' + money(r.pending_payment ? r.pending_payment.amount : 0) + ' as paid.')) return; return actCall(k, 'confirm_payment').then(function (res) { if (res) afterAct(res, 'Marked paid: funds cleared.'); }); }
    if (a === 'send') { if (k === 'inv' && r.status !== 'draft') return startSend(k); return save().then(function (rec) { if (rec) startSend(k); }); }   // Resend previews the invoice as saved (no edit needed, so a login that cannot edit invoices can still resend); Save is its own button
    if (a === 'confirm-send') { var ex = null; if (S.review && S.review.loading) { flash('One moment, the email is still loading.', true); return; } if (S.review && S.review.needEmail && k === 'po') { var vi = S.el.querySelector('[data-bf-ce]'), vv = vi ? vi.value.trim() : ''; if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(vv)) { flash('Type the vendor email first.', true); return; } ex = { vendor_email: vv }; } else if (k === 'po' && S.review && S.review.expectTo) { ex = { expect_to: S.review.expectTo }; } else if (S.review && S.review.needEmail) { var ci = S.el.querySelector('[data-bf-ce]'), cv = ci ? ci.value.trim() : ''; if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cv)) { flash('Type the client email first.', true); return; } ex = { client_email: cv, client_name: ((S.data && S.data.job && S.data.job.client) || {}).name || '' }; } }
    if (a === 'confirm-send') { if (k === 'inv' && r.internal_only) ex = Object.assign({}, ex || {}, { release: true }); if (k === 'inv' && S.review && S.review.message != null) { var si = S.el.querySelector('[data-bf-subj]'), mi = S.el.querySelector('[data-bf-msg]'); if (si && si.value.trim() && si.value.trim() !== S.review.subj0) ex = Object.assign({}, ex || {}, { subject: si.value.trim() }); if (mi && mi.value.trim() && mi.value.trim() !== S.review.msg0) ex = Object.assign({}, ex || {}, { message: mi.value.trim() }); } } if (a === 'confirm-send') return actCall(k, k === 'po' && r.status === 'draft' ? 'approve_send' : 'send', ex).then(function (res) { if (res) afterAct(res, res.mail && res.mail.delivered ? 'Sent' + (res.mail.mode === 'test' ? ' in test mode: the email went only to the operator, not the real recipient.' : ' to ' + ((res.mail.redirected_to || []).join(', ') || 'the client') + '.') : (res.signing ? (signMailCheck(res), 'Sent for e-signature. Still loading: checking whether the signing email went out to ' + (((res.co && res.co.signers) || []).map(function (x) { return x.name || x.email; }).filter(Boolean).join(', ') || 'the client') + ' (about 10 seconds)...') : 'Link ready. The email service is not connected yet, so nothing was emailed. Copy the link below to send it yourself.')); });
    if (a === 'approve') return save().then(function (rec) { if (rec) actCall('po', 'approve').then(function (res) { if (res) afterAct(res, 'Approved. It now counts as a committed cost.'); }); });
    if (a === 'reverse') { var o = JSON.parse(JSON.stringify(S.ed.rec)); closeEditor(); openEditor('co'); S.ed.rec.reverses_id = o.id; S.ed.rec.reverses_number = o.number; S.ed.rec.title = 'Deduct from ' + o.number + ': ' + o.title; S.ed.rec.lines = [{ desc: 'Deduct ' + o.number + ' (change the amount to take out only part of it)', cost_type: '', cost_code: '', qty: 1, unit: '', unit_cost: -((o.totals && o.totals.price) || 0), markup_pct: 0 }]; S.ed.rec.notes_internal = 'Negative change order for signed change order ' + o.number + '.'; drawEditor(); return; }
    if (a === 'void') { if (!confirm('Void this ' + (k === 'po' ? 'purchase order' : k === 'co' ? 'change order' : 'invoice') + '? It stops counting everywhere.')) return; return actCall(k, 'void').then(function (res) { if (res) afterAct(res, 'Voided.'); }); }
    if (a === 'contract') { return call('GET', 'co/contract?job=' + encodeURIComponent(S.job.id) + '&id=' + encodeURIComponent(S.ed.rec.id)).then(function (res) { if (!res.ok) return flash(res.error || 'Could not open the contract', true); var m = document.createElement('div'); m.className = 'bf-modal bf-contract'; document.documentElement.classList.add('bf-lock'); m.innerHTML = '<div class="bf-panel"><div class="bf-head"><b>Contract preview</b><button class="bf-x big" data-bf-close2>×</button></div><div class="bf-body bf-cbody"><iframe class="bf-cframe" title="Contract preview"></iframe></div></div>'; m.querySelector('iframe').srcdoc = res.html; m.addEventListener('click', function (e) { if (e.target.closest('[data-bf-close2]')) { m.remove(); if (!S.ed) document.documentElement.classList.remove('bf-lock'); } }); S.el.appendChild(m); }); }
    if (a === 'co_billing') { var bsel = document.querySelector('.bf-modal [data-bf-btb]'); if (!bsel) return; return actCall('co', 'set_billing_status', { status: bsel.value }).then(function (res) { if (res) afterAct(res, 'Saved.'); }); }
    if (a === 'finish') { if (!confirm('Make an editable BuildFlow copy of this change order? The imported one stays on file, marked as replaced.')) return; return actCall('co', 'finish').then(function (res) { if (!res) return; flash('Copy ' + res.co.number + ' created. Fill in the rest, preview the contract, then send.'); closeEditor(); S.tab = 'co'; load().then(function () { openEditor('co', res.co.id); }); }); }
    if (a === 'askbf') { var rr = S.ed.rec, cost = (rr.lines || []).reduce(function (t, l) { return t + (Number(l.qty == null || l.qty === '' ? 1 : l.qty) || 0) * (Number(l.unit_cost) || 0); }, 0), ttl = String(rr.title || '').trim(), what = k === 'co' ? 'a change order' : k === 'po' ? 'a purchase order' : 'an invoice', vn = k === 'po' && rr.vendor && rr.vendor.name ? String(rr.vendor.name).trim() : '', amt = k === 'inv' && rr.mode === 'flat' && rr.flat_amount ? String(rr.flat_amount) : (cost ? String(Math.abs(cost)) : ''); if (window.chatDraft) { var sent = 'Create ' + what + ' on ' + (S.job.name || S.job.id) + (vn ? ' to ' + vn : '') + (ttl ? ' for ' + ttl : ' for ') + (amt ? (k === 'co' && !(rr.mode === 'flat') ? ', my cost $' : ', $') + amt : ''); closeEditor(); window.chatDraft(sent); } return; }   // the same hand-off as the credit memo's Ask BF button
    if (a === 'resend') return actCall(k, 'resend').then(function (res) { if (res) { if (res.duplicate) flash(res.note || 'It was just resent.'); else afterAct(res, 'Sent again: the client got the same signing link by email.'); } });
    if (a === 'recall') return actCall(k, 'recall').then(function (res) { if (res) afterAct(res, 'The sent link no longer works. Edit it, then send it again.'); });
    if (a === 'del') { if (!confirm('Delete this draft?')) return; return actCall(k, 'delete').then(function (res) { if (res) afterAct(res, 'Deleted.'); }); }
    if (a === 'manual') { var note = prompt('How did the client approve? (for example: signed paper copy, or email on Nov 22)'); if (!note) return; return actCall('co', 'manual_approve', { note: note }).then(function (res) { if (res) afterAct(res, 'Approved for the client. Price and budget updated.'); }); }
  }
  function onSubmit(e) {
    var f = e.target;
    if (b2Submit(f, e)) return;
    if (f.hasAttribute('data-bf-budget')) {
      e.preventDefault(); var rows = [], i = 0;
      while (f['code' + i]) { var inp = f['orig' + i]; if (inp.value !== '' && Number(inp.value) !== Number(inp.dataset.was)) rows.push({ code: f['code' + i].value, original: Number(inp.value) }); i++; }
      if (f.ncode.value.trim()) rows.push({ code: f.ncode.value.trim(), category: f.ncat.value.trim(), original: Number(f.norig.value) || 0 });
      if (!rows.length) { S.bedit = false; draw(); return flash('Nothing changed.'); }
      call('POST', 'budget/save', { job: S.job.id, rows: rows }).then(function (r) { if (!r.ok) return flash(r.error || 'Could not save the budget', true); S.bedit = false; flash('Budget saved: ' + r.changes.join('; ') + '.'); load(); }); return;
    }
    if (f.hasAttribute('data-bf-client')) {
      e.preventDefault(); var sg = [0, 1].map(function (i) { return { name: f['n' + i].value.trim(), email: f['e' + i].value.trim() }; }).filter(function (s) { return s.name || s.email; });
      call('POST', 'job/setup', { job: S.job.id, client: { name: sg[0] ? sg[0].name : '', email: sg[0] ? sg[0].email : '', signers: sg } }).then(function (r) { if (!r.ok) return flash(r.error, true); flash('Saved.'); load(); }); return;
    }
    if (f.hasAttribute('data-bf-vendor')) {
      e.preventDefault(); var vb = {}; ['id', 'name', 'trade', 'email', 'phone', 'insurance_expires', 'workers_comp_expires', 'payment_method', 'trade_agreement', 'notes'].forEach(function (n) { vb[n] = f[n].value.trim(); }); vb.w9_on_file = f.w9_on_file.checked; vb.contacts = f.contacts.value.split('\n').map(function (l) { var p = l.split(',').map(function (x) { return x.trim(); }); return { name: p[0] || '', role: p[1] || '', phone: p[2] || '', email: p[3] || '' }; }).filter(function (c) { return c.name || c.phone || c.email; }); if (!vb.id) delete vb.id;
      call('POST', 'vendor/save', vb).then(function (r) { if (!r.ok) return flash(r.error, true); S.vEdit = null; flash('Saved ' + r.vendor.name + '.'); load(); }); return;
    }
    if (f.hasAttribute('data-bf-clear')) {
      e.preventDefault(); var cp = readProof(f), cr = S.ed.rec;
      if (!confirm('Confirm the money has reached the bank? This records ' + money(cr.pending_payment ? cr.pending_payment.amount : 0) + ' as paid.')) return;
      actCall(S.ed.kind, 'confirm_payment', cp ? { proof: cp } : {}).then(function (res) { if (res) afterAct(res, 'Marked paid: funds cleared.'); }); return;
    }
    if (f.hasAttribute('data-bf-pay')) {
      e.preventDefault(); var kind = f.getAttribute('data-bf-pay'), body = { amount: f.amount.value, date: f.date.value, method: f.method.value, ref: f.ref.value };
      if (kind === 'payment' && !confirm('Record ' + money(n2(body.amount)) + ' as paid on this invoice? Only do this if the money is in the bank feed.')) return;   // Return in a field must never mark money paid by accident
      if (kind === 'payment') { var pr = readProof(f); if (pr) body.proof = pr; }
      var proofs = f.proof && f.proof.files && f.proof.files.length ? [].slice.call(f.proof.files) : [], ed0 = S.ed;
      actCall(S.ed.kind, kind, body).then(function (res) { if (!res) return; if (kind === 'bill' && proofs.length) { afterAct(res, 'Bill recorded. Attaching proof of payment…'); attachFiles(proofs, undefined, 'post'); } else afterAct(res, (kind === 'bill' ? 'Bill' : 'Payment') + ' recorded.'); }); return;
    }
    if (f.hasAttribute('data-bf-comment')) { e.preventDefault(); var ed2 = S.ed || { kind: f.getAttribute('data-ck'), rec: ((S.data && S.data.cms) || []).filter(function (x) { return x.id === f.getAttribute('data-cid'); })[0] || { id: f.getAttribute('data-cid') } }; call('POST', 'comment/add', { job: S.job.id, kind: ed2.kind, id: ed2.rec.id, text: f.text.value }).then(function (r) { if (!r.ok) return flash(r.error, true); ed2.rec.comments = r.comments; redrawCmp(); }); return; }
    if (f.hasAttribute('data-bf-form')) e.preventDefault();
  }
  function openText(title, text, note) {
    var m = document.createElement('div'); m.className = 'bf-modal'; document.documentElement.classList.add('bf-lock');
    m.innerHTML = '<div class="bf-panel"><div class="bf-head"><b>' + esc(title) + '</b><button class="bf-x big" data-bf-close2>×</button></div><div class="bf-body"><p class="dk-m">' + esc(note) + '</p><pre class="bf-pre">' + esc(text) + '</pre></div></div>';
    m.addEventListener('click', function (e) { if (e.target.closest('[data-bf-close2]')) { m.remove(); document.documentElement.classList.remove('bf-lock'); } }); S.el.appendChild(m);
  }
  function openDraws() {
    var d = S.data, draws = (d.job.draws || []).map(function (x) { return Object.assign({}, x); });
    var m = document.createElement('div'); m.className = 'bf-modal'; document.documentElement.classList.add('bf-lock');
    function paint() {
      var rev = d.rollup.price.revised;
      m.innerHTML = '<div class="bf-panel"><div class="bf-head"><b>Payment schedule</b><button class="bf-x big" data-x>×</button></div><div class="bf-body"><p class="dk-m">Draws billed at milestones, like the current job software’s payment schedule. Percent is of the revised contract price (' + money(rev) + '). “Make invoice” creates a draft you can review.</p><div class="tw"><table class="bf-lines"><thead><tr><th>Draw</th><th>Milestone</th><th class="q">%</th><th class="q">Amount</th><th>Invoice</th><th></th></tr></thead><tbody>' +
        draws.map(function (x, i) { var amt = x.amount != null && x.amount !== '' ? n2(x.amount) : r2(rev * n2(x.pct) / 100); var inv = x.invoice_id && d.invoices.filter(function (v) { return v.id === x.invoice_id; })[0]; return '<tr><td><input data-d="' + i + ':name" value="' + esc(x.name) + '"></td><td><input data-d="' + i + ':milestone" value="' + esc(x.milestone) + '"></td><td class="q"><input data-d="' + i + ':pct" value="' + esc(x.pct == null ? '' : x.pct) + '"></td><td class="q"><input data-d="' + i + ':amount" value="' + esc(x.amount == null ? '' : x.amount) + '" placeholder="' + amt + '"></td><td>' + (inv ? esc(inv.number) + ' ' + badge(inv.display) : (x.id && !x.id.startsWith('new') ? '<button class="bf-btn alt" data-mk="' + i + '">Make invoice</button>' : '<small>Save first</small>')) + '</td><td><button class="bf-x" data-rm="' + i + '">×</button></td></tr>'; }).join('') + '</tbody></table></div><div class="bf-bar"><button class="bf-btn alt" data-add>+ Add draw</button><button class="bf-btn" data-save>Save schedule</button></div></div></div>';
    }
    paint();
    m.addEventListener('input', function (e) { var t = e.target; if (t.dataset.d) { var p = t.dataset.d.split(':'); draws[+p[0]][p[1]] = t.value; } });
    m.addEventListener('click', function (e) {
      var t = e.target, b;
      if (t.closest('[data-x]')) { m.remove(); document.documentElement.classList.remove('bf-lock'); return; }
      if (t.closest('[data-add]')) { draws.push({ id: 'new' + Date.now(), name: 'Draw ' + (draws.length + 1), milestone: '', pct: '', amount: '' }); paint(); return; }
      if ((b = t.closest('[data-rm]'))) { draws.splice(+b.dataset.rm, 1); paint(); return; }
      if (t.closest('[data-save]')) { call('POST', 'draw/save', { job: S.job.id, draws: draws.map(function (x) { return Object.assign({}, x, { id: String(x.id).startsWith('new') ? '' : x.id }); }) }).then(function (r) { if (!r.ok) return flash(r.error, true); flash('Payment schedule saved.'); m.remove(); document.documentElement.classList.remove('bf-lock'); load().then(openDraws); }); return; }
      if ((b = t.closest('[data-mk]'))) {
        var x = draws[+b.dataset.mk], rev = d.rollup.price.revised, amt = x.amount != null && x.amount !== '' ? n2(x.amount) : r2(rev * n2(x.pct) / 100);
        if (!(amt > 0)) return flash('Set a percent or amount first.', true);
        call('POST', 'draw/save', { job: S.job.id, draws: draws }).then(function () { return call('POST', 'draw/draft', { job: S.job.id, draw_id: x.id }); }).then(function (r) {
          if (!r.ok) return flash(r.error, true);
          flash('Draft invoice ' + r.invoice.number + ' created' + (r.includes_cos ? ' with ' + r.includes_cos + ' change order(s)' : '') + '. Review it, then send.'); m.remove(); document.documentElement.classList.remove('bf-lock'); S.tab = 'inv'; load().then(function () { openEditor('inv', r.invoice.id); });
        });
      }
    });
    S.el.appendChild(m);
  }

  var bound = new WeakSet();
  function bind(el) {
    if (bound.has(el)) return; bound.add(el);
    el.addEventListener('change', function (e) { var t = e.target; if (!t || !t.hasAttribute || !t.hasAttribute('data-bf-wi')) return; var v = String(t.value).trim(); call('POST', 'whatif/save', { job: S.job.id, code: t.getAttribute('data-bf-wi'), amount: v === '' ? null : Number(v) }).then(function (r) { if (!r.ok) { flash(r.error || 'Could not save the what-if', true); return load(); } flash(v === '' ? 'What-if cleared. Nothing real changed.' : 'What-if saved. Nothing real changed.'); load(); }); });
    el.addEventListener('change', function (e) { var t = e.target; if (t && t.hasAttribute && t.hasAttribute('data-bf-rcpt') && t.files && t.files.length) { var fs = t.files; uploadReceipts(fs).then(function () { t.value = ''; }); } }); el.addEventListener('click', onClick); el.addEventListener('input', function (e) { if (e.target.hasAttribute && e.target.hasAttribute('data-bf-cmcalc')) cmCalc(e.target.closest('form')); }); el.addEventListener('submit', onSubmit);
    el.addEventListener('change', function (e) { var t = e.target; if (t && t.hasAttribute && t.hasAttribute('data-bf-att') && t.files && t.files.length) { var st = t.closest('.bf-body') && t.closest('.bf-body').querySelector('[data-bf-stage]'); attachFiles(t.files, t.dataset.waiver, st ? st.value : ''); } });
    el.addEventListener('input', function (e) { if (!S.ed || !e.target.closest('.bf-modal')) return; syncField(e.target); if (e.target.dataset.f === 'mode' || e.target.dataset.f === 'variance.is' || e.target.dataset.f === 'variance.code') drawEditor(); else refreshTotals(); });
    el.addEventListener('change', function (e) { var t = e.target; if (t && t.hasAttribute && t.hasAttribute('data-bf-cmatt') && t.files && t.files.length) { cmAttach(t.dataset.bfCmatt, t.files).then(function () { t.value = ''; }); } });
    el.addEventListener('change', function (e) { if (!S.ed || !e.target.closest('.bf-modal')) return; syncField(e.target); if (e.target.dataset.f === 'vendor.name') { var vm = (S.vendors || []).filter(function (x) { return x.name.toLowerCase() === e.target.value.toLowerCase(); })[0]; if (vm && !S.ed.rec.vendor.email) { S.ed.rec.vendor.email = vm.email; drawEditor(); return; } } if (e.target.dataset.f === 'mode' || e.target.dataset.f === 'variance.is' || e.target.dataset.f === 'variance.code') drawEditor(); else refreshTotals(); });
    el.addEventListener('keydown', function (e) { if (e.key === 'Escape' && S.ed) closeEditor(); if (e.key === 'Enter' && e.target.matches('tr[data-bf-open]')) e.target.click(); });
  }

  // Field crew screen: pick the job, photograph the receipt, done. No lists, no amounts.
  function receiptOnly(el, opts) {
    S.api = String(opts.api || '').replace(/\/$/, ''); S.chat = String(opts.chat || '').replace(/\/$/, ''); S.key = opts.key; S.el = el;
    var jobs = [], sel = '', msg = '', loadedJobs = false;
    function paint() {
      el.innerHTML = '<div class="bf-note' + (msg ? ' show' : '') + '">' + esc(msg) + '</div><h2>Add a receipt</h2>' + (jobs.length ? '<label>Which job?<select data-bf-rj>' + (sel ? '' : '<option value="" selected>Choose the job…</option>') + jobs.map(function (j) { return '<option value="' + esc(j.id) + '"' + (j.id === sel ? ' selected' : '') + '>' + esc(j.name) + '</option>'; }).join('') + '</select></label><p><label class="bf-btn">Take or choose a photo<input type="file" accept="image/*" capture="environment" multiple data-bf-rf style="display:none"></label></p>' : '<p class="dk-empty">' + (loadedJobs ? 'No jobs are set up for your login yet.' : 'Loading your jobs…') + '</p>');
    }
    el.addEventListener('change', function (e) {
      if (e.target.hasAttribute('data-bf-rj')) { sel = e.target.value; try { localStorage.setItem('bf_rcpt_job', sel); } catch (x) { } return; }
      if (!e.target.hasAttribute('data-bf-rf')) return;
      if (!sel) { e.target.value = ''; msg = 'Choose the job first, then take the photo.'; paint(); return; }
      var list = [].slice.call(e.target.files), n = 0; msg = 'Sending ' + list.length + '…'; paint();
      list.reduce(function (p, f) { return p.then(function () { return shrink(f).then(function (b64) { return call('POST', 'receipt/upload', { job: sel, mime: 'image/jpeg', image: b64 }); }).then(function (r) { if (r.ok) n++; }).catch(function () {}); }); }, Promise.resolve()).then(function () { msg = n + ' receipt' + (n === 1 ? '' : 's') + ' saved. The office will check ' + (n === 1 ? 'it' : 'them') + '.' + (n < list.length ? ' ' + (list.length - n) + ' did not go through, try again.' : ''); paint(); });
    });
    call('GET', 'receipt/jobs').then(function (r) {
      loadedJobs = true; jobs = r.ok ? r.jobs : [];
      /* only the jobs actually being built (same list the Dash shows), in the Dash's order; pre-sale and old jobs are left out so a receipt cannot land on the wrong one */
      try { var dj = window.dashJobs ? window.dashJobs() : null; if (dj && dj.length) { var live = dj.filter(function (x) { return !x.presale; }), byId = {}; jobs.forEach(function (x) { byId[x.id] = x; }); var f = live.map(function (x) { return byId[x.id] && { id: x.id, name: x.name }; }).filter(Boolean); if (f.length) jobs = f; } } catch (e) { }
      var last = ''; try { last = localStorage.getItem('bf_rcpt_job') || ''; } catch (e) { }
      sel = jobs.some(function (x) { return x.id === last; }) ? last : (jobs.length === 1 ? jobs[0].id : '');   /* never guess: with several jobs and no earlier choice, ask which job first */
      if (!r.ok) msg = r.error || 'Could not load'; paint();
    });
    paint();
  }
  // Tapping the "Issue PO" To-do or Bell item: finance finds the draft for that schedule step (or makes it once if it was deleted) and the PO opens on the PO screen. A step that is gone says so.
  function openPrompt(key, title) {
    if (!S.job || !(key || title)) return Promise.resolve(null);
    return call('POST', 'po/prompt/open', key ? { job: S.job.id, key: String(key) } : { job: S.job.id, title: String(title) }).then(function (r) {
      if (!r || !r.ok) { flash((r && r.error) || 'That step is no longer on the schedule.', true); return null; }
      S.tab = 'po'; return load().then(function () { openEditor('po', r.po_id); return r.po_id; });
    });
  }
  window.BFFinance = {
    receiptOnly: receiptOnly, openPrompt: openPrompt,
    refresh: function () { if (S.data && S.job && S.el && document.body.contains(S.el) && !S.ed) load(); },   // called when the Dashboard tab is shown again
    // opts: { api, key, job:{id,name,client}, snap:{f,pos,cos,inv,budget} }
    mount: function (el, opts) {
      var sameJob = !!(S.job && S.job.id === opts.job.id);
      S.single = !!opts.tab; S.billsOnly = !!opts.billsOnly; if (opts.tab) S.tab = opts.tab; if (opts.fresh && !opts.tab) S.tab = 'overview';   /* opening Job Price Summary from the menu starts on Overview, not the last tab used */
      S.api = String(opts.api || '').replace(/\/$/, ''); S.chat = String(opts.chat || '').replace(/\/$/, ''); S.key = opts.key; S.job = opts.job; S.jobs = opts.jobs || []; S.snap = opts.snap || null; S.el = el; bind(el);
      if (sameJob && S.data) { draw(); if (!S.ed) load(); return; }   // same job re-opened: show what we have now, then fetch the latest (a change order saved from Ask BF would otherwise be missing)
      if (!sameJob) { S.tab = opts.tab || 'overview'; S.ed = null; S.data = null; S.note = ''; }
      draw();
      var jobId = S.job.id;
      (S.cfg ? Promise.resolve() : call('GET', 'config').then(function (c) { if (!c.ok) { S.err = c.error === 'not signed in' ? 'The finance tools are not turned on for this link yet.' : c.error; return; } S.cfg = c; S.ro = !!(c.user && c.user.perms && c.user.perms.create_invoices === false); }))
        .then(function () { if (S.err || S.job.id !== jobId) return; return load(); })
        .then(function () { if (S.data && S.job.id === jobId) return maybeImport(); });
    }
  };
})();
