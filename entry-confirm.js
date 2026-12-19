/* BFConfirm: one preview-and-confirm screen for anything created by voice (or typed).
 *
 * The assistant prepares the entry. This screen shows it the way the old system shows it (job, title, status, fields
 * laid out label-over-value, line items, a Client preview tab). Everything is editable. Nothing is saved, sent or moved
 * until the person presses the confirm button, and the screen says what that press will do first.
 *
 * Reusable: no client names, ids or branding live here. Which entry types are on, their wording, which ones are held
 * (client sends, money) and the client-facing look all come from the per-client config (entry-types.<client>.json).
 *
 *   BFConfirm.mount(host, card, {
 *     config,                       // per-client settings (see entry-types.kdb.json)
 *     values: {}, onEdit(values),   // optional: restore and persist edits
 *     done: 'text',                 // optional: already confirmed -> shows the result only
 *     execute(type, values, card, ctx) -> Promise<string>   // runs ONLY after confirm; resolves to the result line
 *     onDone(text), onDiscard()
 *   })
 */
(function (root) {
  'use strict';
  function poN(n) { var m = /(\d+)\s*$/.exec(String(n || '')); return m ? 'PO ' + m[1] : String(n || ''); }   // PO numbers read "PO 0115", same as the vendor sees
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  // The email picture comes from the server (the same builder the send uses). Plain-text emails are shown as the exact text that goes out. Nothing here draws an email by hand.
  function rawHead(to, subject) { return '<p class="m" style="margin:0 0 4px;color:#9aa;font-size:12px">To: ' + esc(to) + '</p><p class="m" style="margin:0 0 6px;color:#9aa;font-size:12px">Subject: ' + esc(subject) + '</p>'; }
  function rawFrame(to, subject, html, title) { if (!html) return ''; return '<div style="margin:0 0 14px">' + rawHead(to, subject) + '<iframe sandbox="" title="' + esc(title) + '" style="width:100%;height:440px;border:1px solid #ccc;border-radius:6px;background:#fff" srcdoc="' + esc('<base target="_blank">' + html) + '"></iframe></div>'; }
  function rawText(to, subject, body) { return '<div style="margin:0 0 14px">' + rawHead(to, subject) + '<div style="border:1px solid #ccc;border-radius:6px;background:#fff;color:#000;padding:12px 14px;font:14px/1.5 Arial,Helvetica,sans-serif;white-space:pre-wrap">' + esc(body) + '</div></div>'; }
  var codeFld = function (k, c) { var opts = [['', (c.codes && c.codes.length) ? 'Choose a budget line' : 'Pick the job first']].concat(c.codes || []); return { k: k, l: 'Cost code', v: k === 'costcode' ? (c.costcode || '') : (c.code || ''), half: 1, select: opts }; };   // this job's budget lines only, with the trade heading; never free text
  var money = function (n) { n = Number(n) || 0; return (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); };
  var noCode = function (c, v) { var n = (c.lines && c.lines.length) ? c.lines.filter(function (l, i) { return !(v['lc' + i] || l.costcode); }).length : (v.costcode ? 0 : 1); return n ? ['No budget line chosen for ' + (n === 1 ? 'one line' : n + ' lines') + ': it is saved without a cost code and shows as Uncoded on the budget. Pick one now, or on the PO before approving.'] : []; };
  var parseLines = function (t) { return String(t || '').split('\n').map(function (l) { var m = l.match(/^(.*?)[|\t]+\s*\$?\s*([\d,]+(?:\.\d+)?)\s*$/); return m ? { desc: m[1].trim(), price: parseFloat(m[2].replace(/,/g, '')) } : null; }).filter(function (l) { return l && l.desc; }); };
  // Change order lines: "item | client price | your cost". Price blank = your cost plus the company markup (cfg.markupPct, a per-client setting).
  var parseCo = function (t) { return String(t || '').split('\n').map(function (l) { var m = l.match(/^(.*?)[|\t]+\s*\$?\s*([\d,]*(?:\.\d+)?)\s*(?:[|\t]+\s*\$?\s*([\d,]+(?:\.\d+)?)\s*)?$/); if (!m) return null; var pr = m[2] ? parseFloat(m[2].replace(/,/g, '')) : 0, cs = m[3] ? parseFloat(m[3].replace(/,/g, '')) : 0; return (pr || cs) && m[1].trim() ? { desc: m[1].trim(), price: pr, cost: cs } : null; }).filter(Boolean); };
  var coPrice = function (l, cfg) { return l.price || Math.round(l.cost * (1 + (Number((cfg || {}).markupPct) || 0) / 100) * 100) / 100; };
  var coTotal = function (ls, cfg) { return ls.reduce(function (s, l) { return s + coPrice(l, cfg); }, 0); };
  var fmtDate = function (d) { if (!/^\d{4}-\d\d-\d\d$/.test(d || '')) return d || ''; var x = new Date(d + 'T12:00:00'); return x.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }); };

  // ---- the entry types. "area" is the screen name the person knows; "confirm" is the button; fields use the same keys as the
  // existing action executors, so confirming runs the same code that already exists (nothing new to trust).
  // KDB does not work Saturday or Sunday: warn when a picked date lands on one (a weekend date stays only with an owner's OK).
  function wkWarn(d) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || '')); if (!m) return []; var g = new Date(+m[1], +m[2] - 1, +m[3], 12).getDay(); return g === 0 || g === 6 ? ['That date is a ' + (g === 0 ? 'Sunday' : 'Saturday') + ' (a non-work day). Pick a weekday, or an owner has to OK it.'] : []; }
  var TYPES = {
    schedmove: {
      review: 'full', area: 'Schedule', noun: 'Schedule item', verb: 'Move', confirm: 'Apply move', effectsHead: 'When you apply this',
      fields: function (c) { return [{ k: 'job', l: 'Job', v: c.jobName || c.job, ro: 1, half: 1 }, { k: 'item', l: 'Item', v: c.title, ro: 1, half: 1 }, { k: 'was', l: 'Was', v: c.from, date: 1, ro: 1, half: 1 }, { k: 'start', l: 'New start', v: c.to, type: 'date', half: 1 }]; },
      ripple: function (c) { return { head: (c.checking ? 'Checking what shifts…' : 'Everything that shifts (' + (c.changes || []).length + ')'), cols: ['Item', 'Was', 'Now'], rows: (c.changes || []).map(function (x) { return [x.title || x.id, x.from || '', x.to || '']; }) }; },
      effects: function (c, v) { return ['Moves ' + esc(c.title) + ' to ' + fmtDate((v && v.start) || c.to) + '.', 'Items that depend on it move with it (' + (c.changes || []).length + ' in all). Dashboard, agenda and the calendar update at once.', 'Activity feed records who moved it.'].concat(wkWarn((v && v.start) || c.to)); },
      gate: function (c) { return c.checking ? { block: 'Checking what shifts with the new date…' } : (c.cv === 2 && (Array.isArray(c.cycle) ? c.cycle.length : c.cycle)) ? { block: 'That move would create a loop in the schedule, so it can’t be applied.' } : (Array.isArray(c.needsApproval) ? c.needsApproval.length : c.needsApproval) ? { note: 'This move needs an owner OK.' } : null; }
    },
    schedadd: {
      review: 'quick', area: 'Schedule', noun: 'Schedule item', verb: 'New', confirm: 'Add to schedule',
      fields: function (c) { return [{ k: 'job', l: 'Job', v: c.jobName || c.job, ro: 1 }, { k: 'title', l: 'Title', v: c.title }, { k: 'start', l: 'Start', v: c.start, type: 'date', half: 1 }, { k: 'time', l: 'Start time (optional)', v: c.time || '', type: 'time', half: 1 }, { k: 'days', l: 'Work days', v: String(c.workDays || 1), type: 'number', half: 1 }, { k: 'assignees', l: 'Assigned to (names, comma between)', v: (c.assignees || []).join(', ') }, { k: 'notes', l: 'Notes', v: c.notes, area: 1 }]; },
      effects: function (c, v) { return ['Adds “' + esc(v.title) + '” to the job’s schedule starting ' + fmtDate(v.start) + ' for ' + esc(v.days) + ' work day(s) (weekends skipped).', 'Shows on the calendar and the agenda. Activity feed records it.'].concat(wkWarn(v.start)); },
      valid: function (v) { return !v.title.trim() || !/^\d{4}-\d\d-\d\d$/.test(v.start) ? 'Add a title and a start date.' : ''; }
    },
    changeorder: {
      review: 'full', area: 'Change Orders', noun: 'Change Order', verb: 'New', confirm: 'Save draft', photos: 1,
      fields: function (c) { return [{ k: 'job', l: 'Job', v: c.jobName || c.job, ro: 1, half: 1 }, { k: 'title', l: 'Title', v: c.title, half: 1 }, { k: 'description', l: 'What is changing (the words the client reads)', v: c.description, area: 1 }].concat(c.corrects ? [{ k: 'reverses', l: 'Signed change order this takes out', v: c.reversesId || '', select: [['', c.checking ? 'Looking…' : 'Choose the change order…']].concat((c.signedCos || []).map(function (x) { return [x.id, x.number + ' ' + x.title + ' (' + money(x.left) + ' left to take out)']; })) }] : []).concat([{ k: 'lines', l: c.corrects ? 'Amount to take out (enter it as a positive number)' : 'Cost and price', v: (c.lines || []).map(function (l) { return l.desc + ' | ' + (l.price || '') + (l.cost ? ' | ' + l.cost : ''); }).join('\n'), costlines: 1, deduct: c.corrects ? 1 : 0 }, { k: 'days', l: 'Days added to the schedule', v: String(c.days_impact || 0), type: 'number', half: 1 }]); },
      effects: function (c, v, cfg) { if (c.corrects) { var amt = parseCo(v.lines).reduce(function (s0, l) { return s0 + (l.price || l.cost || 0); }, 0), hit = (c.signedCos || []).filter(function (x) { return x.id === v.reverses; })[0]; return ['Saves a draft that takes ' + money(amt) + ' off the contract for ' + esc(c.jobName || c.job) + (hit ? ', linked to ' + esc(hit.number) : ', linked to the signed change order you choose above') + (Number(v.days) ? ', taking ' + esc(v.days) + ' day(s) off the schedule once signed' : '') + '. The client signs it.', 'Nothing goes to the client until you open it and tap Send to client for approval.']; } var ls = parseCo(v.lines), cost = ls.reduce(function (s, l) { return s + l.cost; }, 0), t = coTotal(ls, cfg); var mk = Number(cfg.markupPct) || 0, withMk = cost > 0 ? '' : ls.reduce(function (s2, l) { return s2 + l.price; }, 0), note = (!cost && withMk > 0 && mk) ? 'No markup is added to a price you type. If ' + money(withMk) + ' is your COST instead, put it in the Your cost box: the ' + mk + '% markup makes the client price ' + money(Math.round(withMk * (1 + mk / 100) * 100) / 100) + '.' : ''; return ['Saves a draft change order for ' + esc(c.jobName || c.job) + ': your cost ' + money(cost) + ', client price ' + money(t) + (Number(v.days) ? ', adding ' + esc(v.days) + ' day(s) to the schedule once approved' : '') + '.'].concat(note ? [note] : []).concat(['Nothing goes to the client until you open it and tap Send to client for approval.']); },
      valid: function (v, c) { return c && c.corrects && !v.reverses ? 'Choose the signed change order this takes out.' : !v.title.trim() ? 'Give the change order a title.' : !parseCo(v.lines).length ? 'Add at least one item with its cost or its price.' : ''; },
    },
    portalinvite: {
      review: 'full', area: 'Client portal', noun: 'Portal invite', verb: 'Invite', confirm: 'Approve and send invites', twoStep: true, clientTab: true, effectsHead: 'When you approve this',
      fields: function (c) { return [{ k: 'job', l: 'Job', v: c.jobName || c.job, ro: 1 }, { k: 'to', l: 'Sent to', v: (c.owners || []).map(function (o) { return o.name + ' <' + o.email + '>'; }).join('\n'), area: 1, ro: 1 }, { k: 'subject', l: 'Subject', v: c.subject, ro: 1 }, { k: 'note', l: 'Add a note to the email (optional)', v: c.note || '', area: 1 }]; },
      effects: function (c, v) { var n = (c.owners || []).length; return ['Emails ' + n + ' client' + (n === 1 ? '' : 's') + ' the link to sign in to their portal (see the tab “What they see” for the full email).', c.live ? 'The job is already live for its clients.' : 'Marks ' + esc(c.jobName || c.job) + ' live for its clients. Portal emails only reach live jobs.', 'They sign in with a one-time code sent to their email. No password.']; },
      clientRaw: function (c, v) { var em = c.emails || []; if (!em.length || !em[0].html) { var body = String(c.body || ''), note = String((v && v.note) || '').trim(); if (note) body = body.replace(/Open it here:/, note + '\n\nOpen it here:'); var link = String(c.link || ''), h = esc(body); if (link) h = h.split(esc(link)).join('<a href="' + esc(link) + '" target="_blank" rel="noopener">' + esc(link) + '</a>'); return '<div style="margin:0 0 14px">' + rawHead((c.owners || []).map(function (o) { return o.email; }).join(', '), c.subject) + '<div style="border:1px solid #ccc;border-radius:6px;background:#fff;color:#000;padding:12px 14px;font:14px/1.5 Arial,Helvetica,sans-serif;white-space:pre-wrap">' + h + '</div></div>'; } var note = String((v && v.note) || '').trim(); return em.map(function (e) { return '<div style="margin:0 0 14px"><p class="m" style="margin:0 0 4px;color:#9aa;font-size:12px">To: ' + esc(e.name ? e.name + ' <' + e.to + '>' : e.to) + '</p>' + (note ? '<p style="margin:0 0 6px;font-size:12px;color:#9aa">Your note is added above the button when it is sent: ' + esc(note) + '</p>' : '') + '<iframe sandbox="" title="Email to ' + esc(e.name || e.to) + '" style="width:100%;height:440px;border:1px solid #ccc;border-radius:6px;background:#fff" srcdoc="' + esc('<base target="_blank">' + e.html) + '"></iframe></div>'; }).join(''); },
    },
    invoicesend: {
      review: 'full', area: 'Invoices', noun: 'Invoice email', verb: 'Resend', confirm: 'Send to client', twoStep: true, clientTab: true, effectsHead: 'When you press Send',
      fields: function (c) { return [{ k: 'job', l: 'Job', v: c.jobName || c.job, ro: 1 }, { k: 'to', l: 'Sent to', v: (c.to || []).join(', ') || '(no client email on the invoice)', ro: 1 }, { k: 'subject', l: 'Subject (you can change it)', v: c.subject }, { k: 'message', l: 'Message (you can change it)', v: c.message || c.body, area: 1 }, { k: 'details', l: 'Invoice details (fixed)', v: c.details || '', area: 1, ro: 1 }]; },
      effects: function (c) { return ['Emails invoice ' + esc(c.number) + (c.title ? ' (' + esc(c.title) + ')' : '') + ' to ' + esc((c.to || []).join(', ') || 'the client') + ' (see “What they see” for the email).'].concat(c.status === 'draft' ? [c.awaiting ? 'This invoice has not been sent yet. Sending it approves it and clears it for everyone who was asked to send it.' : 'This invoice has not been sent yet. Sending it makes it final.'] : []).concat(c.internal ? ['This invoice was kept internal. Sending releases it to the client; its invoice and due dates stay the same.'] : []).concat(['It shows on the client portal. Nothing is sent until you press Send.']); },
      valid: function (v, c) { return !(c && c.to && c.to.length) ? 'This invoice has no client email. Add one on the invoice first.' : ''; },
      clientRaw: function (c, v) { if (!c.html) return ''; var edited = v && ((v.message && v.message !== (c.message || c.body)) || (v.subject && v.subject !== c.subject)); return '<div style="margin:0 0 14px"><p class="m" style="margin:0 0 4px;color:#9aa;font-size:12px">To: ' + esc((c.to || []).join(', ')) + '</p><p class="m" style="margin:0 0 6px;color:#9aa;font-size:12px">Subject: ' + esc((v && v.subject) || c.subject) + '</p>' + (edited ? '<p style="margin:0 0 6px;font-size:12px;color:#9aa">You changed the words: this picture shows the email as first drafted. Your changed words go in when it is sent.</p>' : '') + '<iframe sandbox="" title="Invoice email" style="width:100%;height:440px;border:1px solid #ccc;border-radius:6px;background:#fff" srcdoc="' + esc('<base target="_blank">' + c.html) + '"></iframe></div>'; },
    },
    posend: {
      review: 'full', area: 'Purchase orders', noun: 'Purchase order email', verb: 'Send', confirm: 'Approve and send to vendor', twoStep: true, clientTab: true, effectsHead: 'When you press Send',
      fields: function (c) { var f = [{ k: 'job', l: 'Job', v: c.jobName || c.job, ro: 1 }, { k: 'po', l: 'Purchase order', v: poN(c.number) + (c.title ? ' · ' + c.title : '') + (c.total ? ' · $' + Number(c.total).toLocaleString('en-US', { minimumFractionDigits: 2 }) : ''), ro: 1 }]; f.push(c.needs_email ? { k: 'vendor_email', l: 'What is the email for ' + (c.vendor || 'the vendor') + '? (saved to the Vendors list)', v: '' } : { k: 'to', l: 'Sent to', v: (c.to || []).join(', '), ro: 1 }); return f.concat([{ k: 'subject', l: 'Subject', v: c.subject, ro: 1 }, c.html ? { k: 'emailframe', l: 'What the vendor gets (the exact email)', rawhtml: rawFrame((c.to || []).join(', ') || '(email typed above)', c.subject, c.html, 'Purchase order email') } : { k: 'body', l: 'Email', v: c.body, area: 1, ro: 1 }]); },
      confirmFor: function (c) { return c.already_sent ? 'Resend' : c.approved ? 'Send to vendor' : 'Approve and send to vendor'; },
      effects: function (c) { return [(c.approved ? '' : 'Approves ' + esc(poN(c.number)) + ' (counts as a committed cost) and ') + 'emails it to ' + esc(c.vendor || 'the vendor') + (c.to && c.to.length ? ' at ' + esc(c.to.join(', ')) : '') + '.', c.paid ? 'The ' + Number(c.paid).toLocaleString('en-US', { style: 'currency', currency: 'USD' }) + ' already paid on it stays as it is.' : 'No payment is recorded by sending, and bills already recorded on it are not touched.', c.already_sent ? 'This PO was already sent once; this sends it again.' : 'Nothing is sent until you press Send.']; },
      valid: function (v, c) { return c && c.needs_email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String((v && v.vendor_email) || '').trim()) ? 'Type the vendor email first.' : ''; },
      clientRaw: function (c, v) { var to = (c.to || []).join(', ') || (v && v.vendor_email) || ''; return c.html ? rawFrame(to, c.subject, c.html, 'Purchase order email') : rawText(to, c.subject, c.body); }   // the same email the send makes (finance draws it), shown in a white frame
    },
    cosend: {
      review: 'full', area: 'Change orders', noun: 'Change order', verb: 'Send', confirm: 'Send to client', twoStep: true, clientTab: true, effectsHead: 'When you press Send',
      fields: function (c) { return [{ k: 'job', l: 'Job', v: c.jobName || c.job, ro: 1 }, { k: 'co', l: 'Change order', v: (c.number || '') + (c.title ? ' · ' + c.title : '') + (c.price ? ' · ' + (Number(c.price) < 0 ? '-$' : '$') + Math.abs(Number(c.price)).toLocaleString('en-US', { minimumFractionDigits: 2 }) : ''), ro: 1 }, { k: 'to', l: 'Sent to', v: (c.toNames || []).map(function (nm, i) { return nm + ((c.to || [])[i] && nm !== c.to[i] ? ' <' + c.to[i] + '>' : ''); }).join(', ') || (c.to || []).join(', ') || '(no client email on the job)', ro: 1 }, { k: 'subject', l: 'Subject', v: c.subject, ro: 1 }, { k: 'body', l: c.via === 'e-signature' ? 'What happens' : 'Email', v: c.resend ? 'The same signing link for ' + (c.number || '') + (c.title ? ' "' + c.title + '"' : '') + ' will be emailed again. No new document is made, and nothing goes until you press Resend for signature.' : c.body, area: 1, ro: 1 }]; },
      confirmFor: function (c) { return c.resend ? 'Resend for signature' : 'Send to client'; },
      titleFor: function (c) { return c.resend ? 'Resend change order' : ''; },
      pillFor: function (c) { return c.resend ? 'Already sent · waiting for the client' : ''; },
      effects: function (c) { if (c.resend) return ['The same signing link for ' + esc(c.number) + ' is emailed again to ' + esc((c.to || []).join(', ') || 'the client') + '. No new document is made and the price and wording stay as signed-for.', 'It stays waiting for the client to sign. The follow-up reminder starts its count again.', 'Nothing is sent until you press Resend for signature.']; return [c.via === 'e-signature' ? 'The e-signature service emails ' + esc((c.to || []).join(', ') || 'the client') + ' to review and sign change order ' + esc(c.number) + '.' : 'Emails change order ' + esc(c.number) + ' to ' + esc((c.to || []).join(', ') || 'the client') + ' (see “What they see”).', 'A change order can only be sent once. After you send it, it waits for the client to sign.', 'Nothing is sent until you press Send.']; },
      valid: function (v, c) { return !(c && c.to && c.to.length) ? 'This job has no client email. Add one on the job first.' : ''; },
      clientRaw: function (c) { return rawFrame((c.to || []).join(', '), c.subject, c.html, 'Change order email'); }
    },
    staffinvite: {
      review: 'full', area: 'Team', noun: 'Login invite', verb: 'Invite', confirm: 'Approve and send invite', twoStep: true, clientTab: true, effectsHead: 'When you approve this',
      fields: function (c) { return [{ k: 'to', l: 'Sent to', v: (c.name ? c.name + ' <' + c.email + '>' : c.email), ro: 1 }, { k: 'role', l: 'Title', v: c.role_label || c.title || '', ro: 1 }, { k: 'subject', l: 'Subject', v: c.subject, ro: 1 }]; },
      effects: function (c) { return ['Emails ' + esc(c.name || c.email) + ' a one-use sign-in link, good for 7 days (see “What they see” for the email).', 'Their access does not change. Nothing else is sent.']; },
      clientRaw: function (c) { return rawText(c.email, c.subject, c.body); }
    },
    email: {
      review: 'full', area: 'Messaging', noun: 'Email', verb: 'New', confirm: 'Send', clientTab: true,
      fields: function (c) { return [{ k: 'to', l: 'To', v: (c.to || []).map(function (x) { return x.email; }).join(', ') }, { k: 'subject', l: 'Subject', v: c.subject }, { k: 'body', l: 'Message', v: c.body, area: 1 }]; },
      effects: function (c, v) { var n = String(v.to).split(/[,;\s]+/).filter(Boolean).length; return ['Sends from your own email address to ' + n + ' address' + (n === 1 ? '' : 'es') + (((c.attachments || []).filter(function (f) { return !f.off; }).length) ? ' with ' + (c.attachments || []).filter(function (f) { return !f.off; }).length + ' file(s) attached' : '') + '.', 'Replies come back to you and land in the job thread.', 'It lands in your Sent folder, and I check it is there after sending.']; },
      clientRaw: function (c, v, cfg, o) {   // to a client: the approved client notice, fetched from the server (same builder the send uses); anything else: the exact plain text
        if (!/^client/i.test(String(v.audience || ''))) return rawText(v.to, v.subject, v.body);
        var k = String(v.subject) + '\u0001' + String(v.body);
        if (c.__pv && c.__pv.k === k) return c.__pv.html ? rawFrame(v.to, c.__pv.subject || v.subject, c.__pv.html, 'Client message email') : '';
        if (c.__pvBusy !== k && o && o.clientPreview) { c.__pvBusy = k; Promise.resolve(o.clientPreview(c, v)).then(function (r) { c.__pv = { k: k, html: (r && r.html) || '', subject: (r && r.subject) || '' }; c.__pvBusy = ''; (o._draw || o.onRedraw || function () {})(); }, function () { c.__pv = { k: k, html: '', subject: '' }; c.__pvBusy = ''; (o._draw || o.onRedraw || function () {})(); }); }
        return '<p class="bfc-note">Getting the email picture\u2026</p>';
      }
    },
    invite: {
      review: 'quick', area: 'Calendar', noun: 'Meeting invite', verb: 'Send', confirm: 'Yes, send the invite',
      fields: function (c) { return [{ k: 'job', l: 'Job', v: c.job, ro: 1, half: 1 }, { k: 'title', l: 'Meeting', v: c.title, ro: 1, half: 1 }, { k: 'when', l: 'When', v: c.when, ro: 1 }].concat((c.people || []).map(function (p, i) { return { k: 'p' + i, l: p.match && !p.match.confirmed ? (p.match.question || 'Is this the right person?') : 'Invited', v: p.name + ' <' + p.email + '>' + (p.match && p.match.source ? '\nFound in: ' + p.match.source : ''), area: 1, ro: 1 }; })).concat([{ k: 'fix', l: 'Not them? Type the right email instead (optional)', v: '' }]); },
      effects: function (c) { return ['Sends a standard calendar invite from the company address. They can accept, decline or ask for a new time.', 'The person is saved as a contact on this job.']; },
      valid: function () { return ''; }
    },
    invitesent: {
      review: 'quick', area: 'Calendar', noun: 'Meeting invite', verb: 'Sent', confirm: 'Cancel the invite',
      fields: function (c) { return [{ k: 'job', l: 'Job', v: c.job, ro: 1, half: 1 }, { k: 'title', l: 'Meeting', v: c.title, ro: 1, half: 1 }, { k: 'when', l: 'When', v: c.when, ro: 1 }, { k: 'who', l: 'Sent to', v: (c.people || []).map(function (p) { return p.name + ' <' + p.email + '> (' + p.response + ')'; }).join('\n'), area: 1, ro: 1 }]; },
      effects: function () { return ['Already sent. Pressing the button sends a cancel notice and removes it from their calendars.']; },
      valid: function () { return ''; }
    },
    meeting: {
      review: 'quick', area: 'Calendar', noun: 'Meeting', verb: 'New', confirm: 'Send invite',
      fields: function (c) { return [{ k: 'title', l: 'Title', v: c.title }, { k: 'date', l: 'Date', v: c.date, type: 'date', half: 1 }, { k: 'time', l: 'Time', v: c.time, type: 'time', half: 1 }, { k: 'minutes', l: 'Minutes', v: String(c.minutes || 30), type: 'number', half: 1 }, { k: 'attendees', l: 'Who (emails)', v: (c.attendees || []).map(function (x) { return x.email; }).join(', ') }, { k: 'note', l: 'Note', v: c.note || '', area: 1 }]; },
      effects: function (c, v) { var who = String(v.attendees || '').split(/[,;\s]+/).filter(Boolean); return ['<b>' + esc(v.title || 'Meeting') + '</b> on ' + (v.date ? fmtDate(v.date) : 'no date yet') + ' at ' + (esc(v.time) || 'no time yet') + ' for ' + (Number(v.minutes) || 30) + ' minutes, with ' + (who.length ? esc(who.join(', ')) : 'nobody yet (tap Edit details and add who it is for)') + '. Sends the invite with a Google Meet link and puts it on the calendars.']; }
    },
    estimate: {
      review: 'full', area: 'Estimates', noun: 'Estimate', verb: 'New', confirm: 'Finalize estimate', twoStep: true,
      effectsHead: 'When you finalize',
      fields: function (c) { return [{ k: 'job', l: 'Job', v: c.jobName || c.job, ro: 1, half: 1 }, { k: 'title', l: 'Title', v: c.title, half: 1 }, { k: 'markup', l: 'Markup %', v: c.markup, type: 'number', half: 1 }, { k: 'lines', l: 'Line items, one per row: description | cost', v: (c.lines || []).map(function (l) { return l.desc + ' | ' + l.price; }).join('\n'), area: 1 }]; },
      ripple: function (c, v) { var ls = parseLines(v.lines), sub = ls.reduce(function (s, l) { return s + l.price; }, 0), mk = sub * (Number(v.markup) || 0) / 100; return { head: 'Totals', cols: ['', 'Amount'], rows: [['Subtotal (' + ls.length + ' items)', money(sub)], ['Markup ' + (Number(v.markup) || 0) + '%', money(mk)], ['Total', money(sub + mk)]] }; },
      effects: function (c, v) { return ['Makes this estimate final for ' + esc(c.jobName || c.job) + '. Until then it is a draft and the budget does not use it.', 'Nothing goes to the client. A proposal is a separate step.', 'After it is final, small edits (a typo, a date) go straight through; anything that changes money comes back to this screen.']; },
      valid: function (v) { return !parseLines(v.lines).length ? 'Add at least one line item like: Framing | 52000' : ''; },
    },
    schedbuild: {
      review: 'full', area: 'Schedule', noun: 'Schedule', verb: 'Build', confirm: 'Make schedule final', twoStep: true, effectsHead: 'When you make it final',
      fields: function (c) { return [{ k: 'job', l: 'Job', v: c.jobName || c.job, ro: 1, half: 1 }, { k: 'start', l: 'Project start', v: c.start, type: 'date', half: 1 }]; },
      ripple: function (c) { return { head: 'Schedule items (' + (c.items || []).length + ')', cols: ['Item', 'Start', 'Days'], rows: (c.items || []).map(function (x) { return [x.title, x.start, x.days]; }) }; },
      effects: function (c) { return ['Replaces the draft with ' + (c.items || []).length + ' schedule items on ' + esc(c.jobName || c.job) + '. Until then nothing is on the real schedule.', 'Appears on the calendar, agenda and dashboard. Nothing goes to the client or the subs.', 'After it is final, a date nudge goes straight through; moves that shift other items come back here.']; }
    },
    lienwaiver: {
      review: 'full', area: 'Lien Waivers', noun: 'Lien Waiver', verb: 'New', confirm: 'Save waiver draft', twoStep: true, effectsHead: 'When you save',
      fields: function (c) { return [{ k: 'job', l: 'Job', v: c.jobName || c.job, ro: 1, half: 1 }, { k: 'kind', l: 'Form', v: c.kind || 'cond_progress', half: 1, select: [['cond_progress', 'Conditional, progress payment'], ['uncond_progress', 'Unconditional, progress payment'], ['cond_final', 'Conditional, final payment'], ['uncond_final', 'Unconditional, final payment']] }, { k: 'claimant', l: 'Who is giving the waiver', v: c.claimant || '', half: 1 }, { k: 'owner', l: 'Property owner', v: c.owner || '', half: 1 }, { k: 'amount', l: 'Payment amount', v: c.amount, type: 'number', half: 1 }, { k: 'through', l: 'Through date', v: c.through, type: 'date', half: 1 }, { k: 'ref', l: 'Draw or check no.', v: c.ref || '' }]; },
      effects: function (c, v) { return ['Fills the California statutory waiver form (the wording is set by law and is not changed) for ' + money(v.amount) + ' through ' + fmtDate(v.through) + ' and saves it as a draft in the job\u2019s Files.', 'Nothing is signed, sent to the lender or sent to anyone. A conditional waiver is only valid once the payment clears, so check the amount and date before it goes out.']; },
      valid: function (v) { return !v.claimant.trim() || !v.owner.trim() || !(Number(v.amount) > 0) || !/^\d{4}-\d\d-\d\d$/.test(v.through) ? 'Fill in who is giving the waiver, the owner, the amount and the through date.' : ''; }
    },
    // ---- types the voice step files today as drafts; same screen, same confirm rule
    dailylog: {
      review: 'quick', area: 'Daily Logs', noun: 'Daily Log', title: 'Add Daily Log', verb: 'New', confirm: 'Publish', photos: 1,
      fields: function (c) { return [{ k: 'title', l: 'Title (optional)', v: c.title || '', ph: 'Title (optional)' }, { k: 'job', l: 'Job', v: c.jobName || c.job, ro: 1, half: 1 }, { k: 'date', l: 'Date', v: c.date, type: 'date', fmt: 1, half: 1 }, { k: 'notes', l: 'Notes', v: c.notes, area: 1, ph: 'Progress:\nIssues:\nMaterials Delivered:' }, { k: 'share', l: 'Client can see', hint: 'shows on their portal', v: c.share || 'internal', check: ['client', 'internal'] }]; },
      effects: function (c, v) { return ['Posts the log on ' + esc(c.jobName || c.job) + ' for ' + fmtDate(v.date) + '.', v.share === 'client' ? 'The client sees it in their portal and in the weekly update.' : 'Team only. The client does not see it.', 'Shows in the activity feed.']; }
    },
    sitenote: {   // legacy: site notes are gone, an old card shows as the Daily Log it will become
      review: 'quick', area: 'Daily Logs', noun: 'Daily Log', verb: 'New', confirm: 'Publish',
      fields: function (c) { return [{ k: 'job', l: 'Job', v: c.jobName || c.job || '', ro: 1, half: 1 }, { k: 'text', l: 'Notes', v: c.text, area: 1 }]; },
      effects: function (c, v) { return ['Posts the log on ' + esc(c.jobName || c.job) + '.', 'Team only. The client does not see it.', 'Shows in the activity feed.']; },
      valid: function (v) { return !String(v.text || '').trim() ? 'Write what happened on site.' : ''; }
    },
    todo: {
      review: 'quick', area: 'To-do', noun: 'To-do', verb: 'New', confirm: 'Add To-do',
      fields: function (c) { return [{ k: 'title', l: 'To-do', v: c.title }, { k: 'job', l: 'Job', v: c.jobName || c.job || '', ro: 1, half: 1 }, { k: 'due', l: 'Due', v: c.due, type: 'date', half: 1 }, { k: 'assignee', l: 'Assigned to', v: c.assignee || '' }]; },
      effects: function (c, v) { return ['Adds the To-do \u201c' + esc(v.title) + '\u201d' + (v.assignee ? ' for ' + esc(v.assignee) : '') + (v.due ? ', due ' + fmtDate(v.due) : '') + '.', v.due ? 'Dated, so it shows on the calendar and in To-dos.' : 'No date, so it shows only in To-dos.']; }
    },
    message: {
      review: 'full', area: 'Messaging', noun: 'Message', verb: 'New', confirm: 'Send', clientTab: true,
      fields: function (c) { return [{ k: 'job', l: 'Job', v: c.jobName || c.job, ro: 1, half: 1 }, { k: 'audience', l: 'To', v: c.audience || 'internal', half: 1, select: [['internal', 'Internal'], ['client', 'Client'], ['subs', 'Subs and vendors']] }, { k: 'to', l: 'Recipients', v: c.to || '' }, { k: 'subject', l: 'Subject', v: c.subject }, { k: 'body', l: 'Message', v: c.body, area: 1 }]; },
      effects: function (c, v) { return ['Posts to the ' + esc(c.jobName || c.job) + ' thread (' + esc(v.audience) + ') and emails ' + (esc(v.to) || 'the recipients') + '.', 'Replies come back into the thread.']; },
      gateClient: function (c, v) { return v.audience === 'client'; },
      clientRaw: function (c, v) { return rawText(v.to, v.subject, v.body); }
    },
    file: {
      review: 'quick', area: 'Files', noun: 'Document', verb: 'New', confirm: 'File it',
      fields: function (c) { return [{ k: 'job', l: 'Job', v: c.jobName || c.job, ro: 1, half: 1 }, { k: 'name', l: 'Name', v: c.name, half: 1 }, { k: 'folder', l: 'Folder', v: c.folder || '' }, { k: 'portal', l: 'Client portal', v: c.portal || 'no', select: [['no', 'Not shared'], ['yes', 'Shared with the client']] }]; },
      effects: function (c, v) { return ['Files “' + esc(v.name) + '” in ' + esc(c.jobName || c.job) + (v.folder ? ' / ' + esc(v.folder) : '') + '.', v.portal === 'yes' ? 'Published to the client portal.' : 'Not visible to the client.']; }
    },
    bill: {
      review: 'quick', area: 'Bills', noun: 'Bill', verb: 'New', confirm: 'Record bill', photos: 1,
      fields: function (c) { var t = new Date(), td = t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2); return [{ k: 'job', l: 'Job', v: c.jobName || c.job, ro: 1, half: 1 }, { k: 'po', l: 'Purchase order (optional)', v: c.po || '', half: 1 }, { k: 'vendor', l: 'Vendor', v: c.vendor, half: 1 }, { k: 'amount', l: 'Amount', v: c.amount, type: 'number', half: 1 }, { k: 'date', l: 'Paid on', v: c.date || td, type: 'date', half: 1 }, { k: 'method', l: 'How it was paid', v: c.method || '', half: 1, select: [['', 'Not paid yet'], ['Zelle', 'Zelle'], ['Check', 'Check'], ['ACH', 'ACH / bank transfer'], ['Card', 'Card'], ['Cash', 'Cash']] }, codeFld('costcode', c), { k: 'note', l: 'Notes / reference', v: c.note, area: 1 }]; },
      effects: function (c, v) { var where = ' on ' + esc(c.jobName || c.job || 'the job'); var paid = v.method ? ' Marked paid by ' + esc(v.method) + ' on ' + fmtDate(v.date) + '.' : ''; return v.po ? ['Records a ' + money(v.amount) + ' bill against purchase order ' + esc(v.po) + where + (v.vendor ? ' (' + esc(v.vendor) + ')' : '') + '.' + paid, 'It counts against what is left on that PO. Proof of payment you add here is saved with the PO. No money moves from here.'] : ['Saves a bill from ' + esc(v.vendor) + ' for ' + money(v.amount) + where + ' in the Bills inbox.' + paid, 'Proof of payment you add here is saved with the bill. No money moves from here.']; }
    },
    proof: {
      review: 'quick', area: 'Bills', noun: 'Proof of payment', verb: 'Attach', confirm: 'Attach proof', photos: 1,
      fields: function (c) { return [{ k: 'job', l: 'Job', v: c.jobName || c.job, ro: 1, half: 1 }, { k: 'po', l: 'Which PO or bill (number or a word like grading)', v: c.po || '', half: 1 }, { k: 'vendor', l: 'Vendor (if it helps find it)', v: c.vendor || '', half: 1 }, { k: 'note', l: 'Note', v: c.note, area: 1 }]; },
      effects: function (c, v) { return ['Finds the bill that is already recorded' + (v.po ? ' for ' + esc(v.po) : '') + ' on ' + esc(c.jobName || c.job || 'the job') + ' and attaches your file to it.', 'No new bill is created and nothing is paid. If more than one matches, it asks you for the PO number.']; }
    },
    payment: {
      review: 'full', area: 'Bills', noun: 'Bill payment', verb: 'Record', confirm: 'Record payment', twoStep: true,
      fields: function (c) { return [{ k: 'job', l: 'Job', v: c.jobName || c.job, ro: 1, half: 1 }, { k: 'vendor', l: 'Vendor', v: c.vendor, ro: 1, half: 1 }, { k: 'amount', l: 'Amount', v: c.amount, type: 'number', half: 1 }, { k: 'date', l: 'Paid on', v: c.date, type: 'date', half: 1 }, { k: 'method', l: 'How', v: c.method || 'Check' }]; },
      effects: function (c, v) { return ['Records ' + money(v.amount) + ' paid to ' + esc(v.vendor) + ' on ' + fmtDate(v.date) + '.', 'This only records the payment. No money moves from here; pay through your bank.']; }
    },
    invoice: {
      review: 'full', area: 'Invoices', noun: 'Invoice', verb: 'New', confirm: 'Create draft invoice', twoStep: true,
      fields: function (c) { return [{ k: 'job', l: 'Job', v: c.jobName || c.job, ro: 1, half: 1 }, { k: 'title', l: 'Title', v: c.title, half: 1 }, { k: 'amount', l: 'Amount', v: c.amount, type: 'number', half: 1 }, { k: 'due', l: 'Due', v: c.due, type: 'date', half: 1 }, { k: 'note', l: 'Description', v: c.note, area: 1 }]; },
      effects: function (c, v, cfg) { return ['Creates a DRAFT invoice for ' + money(v.amount) + ' on ' + esc(c.jobName || c.job) + ' in BuildFlow for Kyle or Mary to review.', 'Nothing goes to the client' + (cfg.holdClientSends ? ' (client sends are switched off)' : '') + '. No card is charged.']; },
    },
    creditmemo: {
      review: 'full', area: 'Credit Memos', noun: 'Credit memo', verb: 'New', confirm: 'Issue credit memo', touchesMoney: 1,
      fields: function (c) { return [{ k: 'job', l: 'Job', v: c.jobName || c.job, ro: 1, half: 1 }, { k: 'amount', l: 'Credit amount' + (c.hintPrice && !(Number(c.amount) > 0) ? ' (how much? the matching line is ' + money(c.hintPrice) + ')' : ''), v: Number(c.amount) > 0 ? c.amount : '', type: 'number', half: 1 }, { k: 'reason', l: 'Reason (what work or materials were removed)', v: c.reason, area: 1 }]; },
      ripple: function (c, v) { var ms = c.matches || []; if (!ms.length) return c.line && !c.checking ? { head: 'Contract line', cols: ['Line', 'Amount'], rows: [['No matching line found in the contract. Type the reason yourself.', '']] } : null; return { head: 'Matching contract lines', cols: ['Line', 'Cost', 'Client price'], rows: ms.map(function (m, i) { return [(i === 0 ? '\u25b6 ' : '') + m.code + (m.title && m.code.indexOf(m.title) < 0 ? ' \u00b7 ' + m.title : ''), money(m.cost), m.client_price != null ? money(m.client_price) : '\u2014']; }) }; },
      effects: function (c, v) { return ['Issues a credit memo ' + (Number(v.amount) > 0 ? 'for ' + money(v.amount) + ' ' : '(add the amount first) ') + 'on ' + esc(c.jobName || c.job) + '.' + (c.canApprove ? ' You can approve credits, so it is issued as soon as you press the button.' : ' Kyle or Mary taps OK first; nothing changes until they do.'), 'Once OK\u2019d it lowers the job balance' + (v.visible === 'internal' ? ' (internal only, the client does not see it)' : ', and the client is emailed the credit memo right away from the office address (after OK if it waits) and sees it in their portal') + '. It goes to QuickBooks as a matching credit.']; },
      valid: function (v, c) { return !(Number(v.amount) > 0) ? (c && c.hintPrice ? 'How much is the credit? The matching contract line is $' + Number(c.hintPrice).toLocaleString('en-US', { maximumFractionDigits: 2 }) + '. Type how much of it to credit.' : 'How much is the credit? Add the amount.') : !String(v.reason || '').trim() ? 'Add the reason: what work or materials were removed.' : ''; }
    },
    creditapply: {
      review: 'full', area: 'Credit Memos', noun: 'Credit applied', verb: 'Apply', confirm: 'Apply credit', touchesMoney: 1, effectsHead: 'When you press Apply credit',
      fields: function (c) { var cs = c.cms || [], is = c.invs || []; return [{ k: 'job', l: 'Job', v: c.jobName || c.job, ro: 1, half: 1 }, { k: 'credit', l: 'Credit memo', v: c.creditId || '', half: 1, select: [['', 'Pick a credit memo\u2026']].concat(cs.map(function (x) { return [x.id, x.number + ' ' + x.title + ' (' + money(x.remaining) + ' left)']; })) }, { k: 'invoice', l: 'Invoice', v: c.invId || '', half: 1, select: [['', 'Pick an invoice\u2026']].concat(is.map(function (x) { return [x.id, x.number + ' ' + x.title + ' (' + money(x.balance) + ' due)']; })) }, { k: 'amount', l: 'Amount to apply', v: Number(c.amount) > 0 ? c.amount : '', type: 'number', half: 1 }]; },
      gate: function (c) { return c.lookupError ? { block: c.lookupError } : c.checking ? { block: 'Looking up the credit memos and invoices\u2026' } : (c.cms && !c.cms.length) ? { block: 'This job has no issued credit memo with credit left to apply.' } : (c.invs && !c.invs.length) ? { block: 'This job has no sent invoice with a balance due.' } : null; },
      effects: function (c, v) { return ['Takes ' + (Number(v.amount) > 0 ? money(v.amount) + ' ' : '') + 'off the chosen invoice from the chosen credit memo. The invoice shows \u201cCredit memo applied\u201d and a new balance due.', c.canApprove ? 'You can approve money changes, so it is applied as soon as you press the button.' : 'Kyle or Mary taps OK first; nothing changes until they do.', 'You can remove it later from the invoice or the credit memo.']; },
      valid: function (v) { return !v.credit ? 'Pick which credit memo to apply.' : !v.invoice ? 'Pick which invoice to apply it to.' : !(Number(v.amount) > 0) ? 'Add the amount to apply.' : ''; }
    },
    po: {
      review: 'full', area: 'Purchase Orders', noun: 'Purchase Order', verb: 'New', confirm: 'Save PO', touchesMoney: 1,
      fields: function (c) {
        var hasLines = c.lines && c.lines.length, tot = hasLines ? c.lines.reduce(function (t, l) { return t + Number(l.amount || 0); }, 0) : 0;
        var f = [{ k: 'job', l: 'Job', v: c.jobName || c.job, ro: 1, half: 1 }, { k: 'vendor', l: 'Vendor', v: c.vendor, half: 1 }, { k: 'vendorEmail', l: 'Vendor email (optional, filled in from your vendor list)', v: c.vendorEmail || '', half: 1 }, { k: 'title', l: 'Title', v: c.title, half: 1 }];
        if (hasLines) {   // each line has its own amount and its own budget line, same as the form
          f.push({ k: 'linesView', l: 'Total (change the amounts on the PO after saving)', v: money(tot) + ' in ' + c.lines.length + ' lines', ro: 1 });
          c.lines.forEach(function (l, i) { var opts = [['', (c.codes && c.codes.length) ? 'Choose a budget line' : 'Pick the job first']].concat(c.codes || []); f.push({ k: 'lc' + i, l: l.desc + ' (' + money(l.amount) + ') belongs to', v: l.costcode || '', half: 1, select: opts }); });
        } else { f.push({ k: 'amount', l: 'Cost', v: c.amount, type: 'number', half: 1 }, codeFld('costcode', c)); }
        if (c.varianceCodes && c.varianceCodes.length) f.push({ k: 'variance', l: 'Variance PO (extra cost outside the estimate)', v: c.variance || '', half: 1, select: [['', 'Not a variance PO']].concat(c.varianceCodes.map(function (x) { return [x.code, x.code + (x.client ? ' (client pays)' : ' (you pay)')]; })) });
        return f.concat([{ k: 'materials', l: 'What it covers', v: c.materialsOnly ? 'yes' : 'no', select: [['no', 'Labor, services or both'], ['yes', 'Materials only']], half: 1 }, ].concat(c.canApprovePo === false ? [] : [{ k: 'approve', l: 'After saving', v: 'no', select: [['no', 'Keep as a draft'], ['yes', 'Approve it (owner only)']] }]));
      },
      effects: function (c, v) { var tot = (c.lines && c.lines.length) ? c.lines.reduce(function (a, l) { return a + Number(l.amount || 0); }, 0) : v.amount; return v.approve === 'yes' ? ['Saves the purchase order to ' + esc(v.vendor) + ' for ' + money(tot) + ' and approves it.', 'Approved means it counts as a committed cost on the budget. Only an owner can approve.', 'It is NOT emailed to the vendor. Sending it is a separate step on the Purchase Orders page.'].concat(noCode(c, v)).concat(v.variance ? ['Marked as a Variance PO: ' + esc(v.variance) + '.'] : []) : ['Saves a DRAFT purchase order to ' + esc(v.vendor) + ' for ' + money(tot) + '.', 'A draft shows as Pending cost on the budget. It is not sent to the vendor until you approve and send it.'].concat(noCode(c, v)).concat(v.variance ? ['Marked as a Variance PO: ' + esc(v.variance) + '.'] : []); },
      valid: function (v, c) { return !String(v.vendor || '').trim() || !String(v.title || '').trim() ? 'Add the vendor and a title.' : !(c && c.lines && c.lines.length) && !(Number(v.amount) > 0) ? 'Add the cost.' : String(v.vendorEmail || '').trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v.vendorEmail || '').trim()) ? 'That email does not look right. Fix it or clear the box (it is only needed to send the PO later).' : ''; }
    },
    budget: {
      review: 'full', area: 'Job Costing Budget', noun: 'Budget change', verb: 'Edit', confirm: 'Change budget', touchesMoney: 1, effectsHead: 'When you change it',
      fields: function (c) { var rs = c.options || c.rows || []; return [{ k: 'job', l: 'Job', v: c.jobName || c.job, ro: 1, half: 1 }, (!c.rows && !c.job) ? { k: 'code', l: 'Budget line (as you said it)', v: c.code || '', ro: 1, half: 1 } : rs.length > 1 || !c.code ? { k: 'code', l: 'Budget line', v: c.code || '', half: 1, select: [['', 'Pick a line\u2026']].concat(rs.map(function (r) { return [r.code, r.code + (r.name && r.name !== r.code ? ' \u00b7 ' + r.name : '') + ' (' + money(r.original) + ')']; })) } : { k: 'code', l: 'Budget line', v: c.code, ro: 1, half: 1 }, { k: 'amount', l: 'New budget', v: c.amount, type: 'number', half: 1 }].concat(c.rows ? [{ k: 'newcode', l: 'Or add a new line (type its name)', v: c.newName || '', half: 1 }] : []); },
      ripple: function (c, v) { var rs = (c.options || c.rows || []).slice(0, 10); if (!rs.length) return null; return { head: 'Budget lines', cols: ['Line', 'Budget now', 'Spent'], rows: rs.map(function (r) { return [(r.code === v.code ? '\u25b6 ' : '') + r.code + (r.name && r.name !== r.code ? ' \u00b7 ' + r.name : ''), money(r.original), money(r.actual)]; }) }; },
      effects: function (c, v) { if (v.newcode && String(v.newcode).trim()) return ['Adds a new budget line \u201c' + esc(String(v.newcode).trim()) + '\u201d at ' + money(v.amount) + '.', 'Projected profit and the Job Costing page update at once. Change orders, purchase orders and bills still add on top of this number.', 'Owner only. Saved in the activity log as \u201cjob budget edited\u201d. Nothing goes to the client.']; var r = (c.rows || []).filter(function (x) { return x.code === v.code; })[0], was = r ? Number(r.original) : 0, d = (Number(v.amount) || 0) - was; return [r ? 'Changes the budget for ' + esc(r.code) + ' from ' + money(was) + ' to ' + money(v.amount) + ' (' + (d >= 0 ? '+' : '\u2212') + money(Math.abs(d)) + ').' : 'Pick the budget line to change.', 'Projected profit and the Job Costing page update at once. Change orders, purchase orders and bills still add on top of this number.', 'Owner only. Saved in the activity log as \u201cjob budget edited\u201d. Nothing goes to the client.']; },
      gate: function (c) { return c.lookupError ? { block: c.lookupError } : (c.rows && !c.rows.length) ? { block: 'This job has no budget loaded yet, so there is nothing to change.' } : c.checking ? { block: 'Loading the job\u2019s budget\u2026' } : null; },
      valid: function (v, c) { return !v.code && !(v.newcode && String(v.newcode).trim()) ? 'Pick which budget line to change, or type a new line.' : !(Number(v.amount) >= 0) || v.amount === '' ? 'Add the new budget (zero or more).' : ''; }
    }
  };

  var CSS = '.bfc{--a:var(--accent,#b4ee3a);--ink:var(--ink,#e8ece8);--mu:var(--muted,#8a948a);--ln:var(--line,#2c352d);--cd:var(--card,#161c17);--bgc:var(--bg,#0e130f);margin-top:12px;border:1.5px solid var(--ln);border-radius:14px;background:var(--cd);color:var(--ink);overflow:hidden;font-size:15px}' +
    '.bfc *{box-sizing:border-box}.bfc-top{display:flex;gap:8px;align-items:center;padding:10px 14px 0;font-size:12.5px;color:var(--mu)}.bfc-top b{color:var(--ink);font-weight:600}' +
    '.bfc-ttl{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:2px 14px 4px}.bfc-ttl h3{margin:0;font-size:21px;font-weight:700;color:var(--ink)}' +
    '.bfc-pill{font-size:12px;padding:2px 10px;border-radius:999px;background:rgba(180,238,58,.14);color:var(--a);border:1px solid rgba(180,238,58,.4)}.bfc-pill.ok{background:rgba(80,200,120,.16);color:#6fdc98;border-color:rgba(80,200,120,.45)}.bfc-pill.hold{background:rgba(255,190,70,.14);color:#f1b84b;border-color:rgba(255,190,70,.45)}' +
    '.bfc-tabs{display:flex;gap:18px;padding:0 14px;border-bottom:1px solid var(--ln)}.bfc-tabs button{background:none;border:0;border-bottom:2px solid transparent;color:var(--mu);font:inherit;font-size:14px;padding:8px 0;cursor:pointer;min-height:40px}.bfc-tabs button.on{color:var(--a);border-bottom-color:var(--a);font-weight:600}' +
    '.bfc-body{padding:12px 14px}.bfc-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px}.bfc-grid>div{min-width:0}.bfc-grid>.w{grid-column:1/-1}' +
    '.bfc label{display:block;font-size:12px;color:var(--mu);margin:0 0 3px}.bfc input,.bfc textarea,.bfc select{width:100%;font:inherit;font-size:16px;color:var(--ink);background:var(--bgc);border:1.5px solid var(--ln);border-radius:10px;padding:8px 10px}.bfc textarea{min-height:110px;resize:vertical;line-height:1.4}' +
    '.bfc .ro{white-space:pre-wrap;padding:8px 0;border-bottom:1px solid var(--ln);color:var(--ink)}.bfc .ed{border-color:var(--a)}.bfc .edm{color:var(--a);font-size:11px;margin-left:6px}' +
    '.bfc-rip{margin-top:14px}.bfc-rip h5,.bfc-fx h5{margin:0 0 6px;font-size:13px;color:var(--mu);font-weight:600}.bfc-rip table{width:100%;border-collapse:collapse;font-size:13.5px}.bfc-rip th{text-align:left;color:var(--mu);font-weight:500;padding:4px 6px;border-bottom:1px solid var(--ln)}.bfc-rip td{padding:6px;border-bottom:1px solid var(--ln)}.bfc-rip .sc{max-height:180px;overflow:auto}' +
    '.bfc-fx{margin-top:14px;padding:10px 12px;border-radius:10px;background:rgba(180,238,58,.06);border:1px dashed rgba(180,238,58,.35)}.bfc-fx ul{margin:0;padding-left:18px;line-height:1.5;font-size:14px}.bfc-fx.hold{background:rgba(255,190,70,.08);border-color:rgba(255,190,70,.45)}' +
    '.bfc-cl{background:#F2EBDD;color:#00280F;border-radius:10px;padding:16px;font-family:Georgia,serif;border:1px solid #d9cfb8}.bfc-cl h4{margin:6px 0;font-size:18px}.bfc-cl .m{color:#5b665c;font-size:13px}.bfc-cl .lh{font-size:12px;letter-spacing:.14em;text-transform:uppercase;border-bottom:2px solid #00280F;padding-bottom:6px;margin-bottom:8px}.bfc-cl table{width:100%;border-collapse:collapse;margin:8px 0}.bfc-cl td,.bfc-cl th{padding:6px 4px;border-bottom:1px solid #d9cfb8;text-align:left}.bfc-cl .r{text-align:right}.bfc-cl .t td{font-weight:700;border-top:2px solid #00280F}.bfc-cl .note{font:12px system-ui;color:#5b665c;margin-top:10px}' +
    '.bfc-ft{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:12px 14px;border-top:1px solid var(--ln);background:rgba(255,255,255,.02)}.bfc-ft .sp{flex:1}.bfc-ft button{padding:10px 18px;border-radius:12px;border:1.5px solid var(--ln);background:transparent;color:var(--ink);font:inherit;font-size:15px;cursor:pointer;min-height:44px}.bfc-ft button.pri{background:var(--a);border-color:var(--a);color:var(--bgc);font-weight:700}.bfc-ft button.warn{background:#f1b84b;border-color:#f1b84b;color:#1b1400;font-weight:700}.bfc-ft button:disabled{opacity:.5}' +
    '.bfc-note{margin:0 14px 12px;font-size:12.5px;color:var(--mu)}.bfc-bad{color:#e5675f;font-size:13px;margin:0 14px 10px}.bfc-ok{padding:12px 14px;color:#6fdc98;font-weight:600}.bfc-gone{padding:12px 14px;color:var(--mu)}' +
    '.bfc-clh,.bfc-clr{display:grid;grid-template-columns:2.2fr 1fr 1fr 28px;gap:6px;align-items:center}.bfc-clh{font-size:12px;color:var(--mu);margin-bottom:3px}.bfc-clr{margin:4px 0}.bfc-clr button{background:none;border:0;color:var(--mu);font-size:20px;cursor:pointer;min-height:36px;padding:0}.bfc-clh2{font-size:12.5px;color:var(--mu);margin:6px 0}.bfc-add{background:none;border:1.5px solid var(--ln);border-radius:10px;color:var(--ink);font:inherit;font-size:14px;padding:8px 12px;min-height:40px;cursor:pointer}' +
    '.bfc,.bfc *{box-sizing:border-box}.bfc{max-width:100%}.bfc input[type=date],.bfc input[type=time],.bfc input[type=number]{min-width:0;max-width:100%;display:block;-webkit-appearance:none;appearance:none;min-height:44px}.bfc select{min-height:44px;touch-action:manipulation;max-width:100%}' +
    '@media(max-width:520px){.bfc-grid{grid-template-columns:1fr}.bfc-ft button{flex:1 1 auto}}';
  var cssIn = false;
  function css() { if (cssIn) return; cssIn = true; var s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); }

  function mount(host, card, o) {
    css(); o = o || {}; var cfg = o.config || {}, T = TYPES[card.type], types = cfg.types || {};   // a card with no job but the person's own job list (card.jobs) gets a job picker instead of a silent guess
    var tc = types[card.type] || {};
    if (tc.client_default && card.type === 'dailylog' && !card.share) card.share = 'client';   // per-client: Client can see starts ticked (a person's own un-tick is kept: card.share is then 'internal')
    var el = document.createElement('div'); el.className = 'bfc'; host.appendChild(el);
    if (!T || tc.enabled === false) { el.innerHTML = '<div class="bfc-gone">This kind of entry is not switched on for your company yet.</div>'; return el; }
    var rv = tc.review || T.review || 'full'; if (card.minor && !card.touchesMoney && !card.touchesClient || (rv === 'none' && !card.touchesMoney && !card.touchesClient)) { var mn = document.createElement('div'); mn.className = 'bfc'; mn.innerHTML = '<div class="bfc-body"><b>' + esc(card.summary || (T.effects ? String(T.effects(card, (function(){var q={};T.fields(card).forEach(function(f){q[f.k]=f.v==null?'':String(f.v)});return q})(), cfg)[0]).replace(/<[^>]+>/g, '') : 'Small change')) + '</b><div class="bfc-note" style="margin:6px 0 0">Simple and easy to undo, so no review: applied right away and shown in the activity feed.</div></div>'; el.replaceWith(mn); Promise.resolve(o.execute(card.type, {}, card, {minor: true})).then(function (m) { mn.querySelector('.bfc-note').textContent = '\u2713 ' + m; }, function (e) { mn.querySelector('.bfc-note').textContent = (e && e.message) || 'Not applied.'; }); return mn; }
    var baseLabel = (T.confirmFor && T.confirmFor(card)) || tc.confirm || T.confirm, label = baseLabel, area = tc.area || T.area, noun = tc.noun || T.noun;
    var compact = rv === 'quick' && !card.manual && !(o.values && Object.keys(o.values).length), vals = {}, fields = T.fields(card), tab = 'details', state = 'edit', armed = 0, photos = (o.initPhotos && o.initPhotos(card)) || [], timer = null, rt = null;
    var needJob = !card.job && (card.jobs || []).length > 0 && card.type !== 'changeorder';
    var fxCard = function () { return needJob && !card.job && !card.jobName ? Object.assign({}, card, { jobName: 'the job you pick' }) : card; };   // before a job is picked the effects line read "Posts the log on  for ..." (12/10 QA)
    if (needJob) { compact = false; fields = fields.map(function (f) { return f.k === 'job' ? { k: 'job', l: 'Job', v: '', half: f.half, select: [['', card.type === 'todo' ? 'No specific job' : 'Pick the job\u2026']].concat(card.jobs.map(function (j) { return [j.id, j.name || j.id]; })) } : f; }); }
    fields.forEach(function (f) { vals[f.k] = (o.values && o.values[f.k] != null) ? o.values[f.k] : (f.v == null ? '' : String(f.v)); });
    var orig = {}; fields.forEach(function (f) { orig[f.k] = f.v == null ? '' : String(f.v); });
    var edited = function (k) { return vals[k] !== orig[k]; };

    function holdInfo() { // client sends and money stay held until the owner switches them on in the client's settings
      var g = T.gate && T.gate(card, vals); if (g && g.block) return { block: g.block };
      var hold = '';
      if (T.gateClient && T.gateClient(card, vals) && cfg.holdClientSends !== false) hold = 'Client sends are switched off, so this is saved as a draft and not sent.';
      return { hold: hold, note: g && g.note };
    }
    o._draw = function () { draw(); };
    function draw() {
      if (o.done || (state && state.msg)) { el.innerHTML = '<div class="bfc-top"><b>' + esc(card.jobName || card.job || '') + '</b> › ' + esc(area) + '</div><div class="bfc-ok">✓ ' + esc(o.done || (state && state.msg) || '') + '</div>'; return; }
      if (state === 'gone') { el.innerHTML = '<div class="bfc-gone">Discarded. Nothing was saved or sent.</div>'; return; }
      var hi = holdInfo(), ed = fields.filter(function (f) { return edited(f.k); }).length; label = hi.hold ? 'Save draft' : baseLabel;
      if (compact && !hi.block) { var q0 = T.effects ? T.effects(card, vals, cfg)[0] : ''; el.innerHTML = '<div class="bfc-top"><b>' + esc(card.jobName || card.job || '') + '</b> \u203a ' + esc(area) + '</div><div class="bfc-body"><b>' + esc(noun) + ':</b> ' + q0 + (hi.hold ? '<div class="bfc-note" style="margin:6px 0 0">' + esc(hi.hold) + '</div>' : '') + '</div><div class="bfc-bad" data-er hidden></div><div class="bfc-ft"><button type="button" data-edit>Edit details</button><span class="sp"></span><button type="button" data-go class="pri">' + esc(label) + '</button></div>'; el.querySelector('[data-edit]').onclick = function () { compact = false; draw(); }; el.querySelector('[data-go]').onclick = confirmNow; return; }
      var h = '<div class="bfc-top"><b>' + esc(card.jobName || card.job || '') + '</b> › <span>' + esc(area) + '</span></div>' +
        '<div class="bfc-ttl"><h3>' + esc((T.titleFor && T.titleFor(card)) || tc.title || T.title || (T.verb === 'Move' ? 'Move ' : T.verb === 'Record' ? '' : 'New ') + noun) + '</h3><span class="bfc-pill' + (hi.hold ? ' hold' : '') + '">' + (hi.hold ? 'Draft · not sent' : (T.pillFor && T.pillFor(card)) || 'Draft · nothing saved yet') + '</span>' + (ed ? '<span class="edm">' + ed + ' edited</span>' : '') + '</div>';
      if (T.clientTab) h += '<div class="bfc-tabs"><button data-t="details" class="' + (tab === 'details' ? 'on' : '') + '">Details</button><button data-t="client" class="' + (tab === 'client' ? 'on' : '') + '">' + (card.type === 'email' || card.type === 'message' ? 'Email preview' : 'What they see') + '</button></div>';
      h += '<div class="bfc-body">';
      if (tab === 'client' && T.clientRaw) {
        var b = cfg.brand || {};
        var raw = T.clientRaw ? T.clientRaw(card, vals, cfg, o) : '';   // the real email, one box per person, white like the email itself (no app styling around it)
        if (raw) h += raw + '<p class="bfc-note" style="margin:8px 0 0">This is the email exactly as it is sent. Switch back to Details to change it.</p>';
        else h += '<p class="bfc-note">The email picture is not available right now, so nothing is drawn in its place. Nothing is sent by looking. Switch back to Details.</p>';
      } else {
        h += '<div class="bfc-grid">';
        fields.forEach(function (f) {
          var w = f.half ? '' : ' class="w"', v = vals[f.k], id = 'bfc-' + f.k;
          if (f.check) { h += '<div class="w"><label class="bf-chk"><input type="checkbox" id="' + id + '" data-k="' + f.k + '" data-chk data-on="' + esc(f.check[0]) + '" data-off="' + esc(f.check[1]) + '"' + (v === f.check[0] ? ' checked' : '') + '> ' + esc(f.l) + (f.hint ? ' <small>(' + esc(f.hint) + ')</small>' : '') + '</label></div>'; return; }
          h += '<div' + w + '><label for="' + id + '">' + esc(f.l) + (edited(f.k) ? '<span class="edm">edited</span>' : '') + '</label>';
          if (f.costlines) {
            var rws = String(v || '').split('\n').filter(function (x) { return x.trim(); }).map(function (x) { var p = x.split('|'); return { d: (p[0] || '').trim(), p: (p[1] || '').trim(), c: (p[2] || '').trim() }; }); if (!rws.length) rws = [{ d: '', p: '', c: '' }];
            h += '<div class="bfc-cl3" data-cl="' + f.k + '"><div class="bfc-clh"><span>Item</span><span>Your cost $</span><span>Client price $</span><span></span></div>' + rws.map(function (r) { return '<div class="bfc-clr"><input data-c="d" placeholder="What is it" value="' + esc(r.d) + '"><input data-c="c" inputmode="decimal" placeholder="0.00" value="' + esc(r.c) + '"><input data-c="p" inputmode="decimal" placeholder="auto" value="' + esc(r.p) + '"><button type="button" data-cx title="Remove line">\u00d7</button></div>'; }).join('') + '</div><div class="bfc-clh2">' + (f.deduct ? 'Type the amount to take out in Client price, as a positive number. The change order saves it as a deduction.' : 'Your cost is what you pay. Client price is what the client pays. Leave Client price empty and the markup' + (Number(cfg.markupPct) ? ' (' + esc(cfg.markupPct) + '%)' : '') + ' is added to your cost for you.') + '</div><button type="button" class="bfc-add" data-cadd="' + f.k + '">+ Add line</button>';
          } else if (f.rawhtml) h += f.rawhtml;
          else if (f.ro) h += '<div class="ro">' + esc(f.date ? fmtDate(v) : v) + '</div>';
          else if (f.select) h += '<select id="' + id + '" data-k="' + f.k + '"' + (edited(f.k) ? ' class="ed"' : '') + '>' + f.select.map(function (s) { return '<option value="' + esc(s[0]) + '"' + (s[0] === v ? ' selected' : '') + '>' + esc(s[1]) + '</option>'; }).join('') + '</select>';
          else if (f.area) h += '<textarea id="' + id + '" data-k="' + f.k + '"' + (f.ph ? ' placeholder="' + esc(f.ph) + '"' : '') + (edited(f.k) ? ' class="ed"' : '') + '>' + esc(v) + '</textarea>';
          else if (f.fmt && f.type === 'date') h += '<div style="position:relative"><div class="ro" style="min-height:44px;border:1.5px solid var(--ln);border-radius:10px;padding:10px;background:var(--bgc)">' + esc(fmtDate(v)) + ' <span style="float:right;opacity:.6">&#9662;</span></div><input id="' + id + '" data-k="' + f.k + '" type="date" data-fmtd value="' + esc(v) + '" aria-label="' + esc(f.l) + '" style="position:absolute;inset:0;opacity:0;width:100%;height:100%"></div>';
          else h += '<input id="' + id + '" data-k="' + f.k + '" type="' + (f.type || 'text') + '" value="' + esc(v) + '"' + (f.ph ? ' placeholder="' + esc(f.ph) + '"' : '') + (f.type === 'number' ? ' inputmode="decimal" step="any"' : '') + (edited(f.k) ? ' class="ed"' : '') + '>';
          h += '</div>';
        });
        h += '</div>';
        var rp = T.ripple && T.ripple(card, vals);
        if (rp && rp.rows.length) h += '<div class="bfc-rip"><h5>' + esc(rp.head) + '</h5><div class="sc"><table><tr>' + rp.cols.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr>' + rp.rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table></div></div>';
        if ((card.attachments || []).length) h += '<div class="bfc-fx" style="background:none;border-style:solid"><h5>Attached (untick to leave one out)</h5>' + card.attachments.map(function (f, i) { return '<label style="display:flex;gap:8px;align-items:center;margin:4px 0;font-size:14px;color:var(--ink)"><input type="checkbox" data-att="' + i + '" style="width:auto"' + (f.off ? '' : ' checked') + '> ' + esc(f.title) + '</label>'; }).join('') + '</div>';
        if (T.photos) h += '<div style="margin-top:10px"><button type="button" data-photos style="padding:8px 14px;border-radius:12px;border:1.5px solid var(--ln);background:none;color:var(--ink);font:inherit;min-height:40px">' + (card.type === 'bill' ? 'Add proof of payment' : card.type === 'dailylog' ? 'Camera or library' : 'Add photos') + '</button><input type="file" accept="image/*,application/pdf" multiple hidden data-pf> <span class="edm" data-pl style="margin:0"></span></div>';
        var fx = T.effects ? T.effects(fxCard(), vals, cfg) : [];
        if (card.type !== 'email' || hi.hold || hi.note) h += '<div class="bfc-fx' + (hi.hold ? ' hold' : '') + '"><h5>' + esc((T.confirmFor ? '' : T.effectsHead) || 'When you press ' + label) + '</h5><ul>' + fx.map(function (x) { return '<li>' + x + '</li>'; }).join('') + (hi.hold ? '<li><b>' + esc(hi.hold) + '</b></li>' : '') + (hi.note ? '<li><b>' + esc(hi.note) + '</b></li>' : '') + '</ul></div>';
      }
      h += '</div>';
      if (hi.block) h += '<div class="bfc-bad">' + esc(hi.block) + '</div>';
      h += '<div class="bfc-bad" data-er hidden></div><div class="bfc-ft"><button type="button" data-discard>Discard</button><span class="sp"></span><button type="button" data-go class="' + (armed ? 'warn' : 'pri') + '"' + (hi.block ? ' disabled' : '') + '>' + esc(armed ? 'Tap again to confirm' : label) + '</button></div>' +
        '<p class="bfc-note">Nothing is saved, sent or moved until you press ' + esc(label) + '.</p>';
      var keep = el.querySelector('textarea:focus,input:focus,select:focus'), fk = keep && keep.getAttribute('data-k'), pos = keep && keep.selectionStart;
      el.innerHTML = h; wire();
      if (fk) { var n = el.querySelector('[data-k="' + fk + '"]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} } }
    }
    function wire() {
      el.querySelectorAll('[data-t]').forEach(function (b) { b.onclick = function () { tab = b.getAttribute('data-t'); draw(); }; });
      el.querySelectorAll('[data-k]').forEach(function (n) {
        var k = n.getAttribute('data-k'), wasEd = edited(k);
        if (n.hasAttribute('data-fmtd')) n.addEventListener('change', function () { vals[k] = n.value; draw(); });
        if (n.hasAttribute('data-chk')) { n.onchange = function () { vals[k] = n.checked ? n.getAttribute('data-on') : n.getAttribute('data-off'); armed = 0; draw(); }; return; }
        n.oninput = function () { vals[k] = n.value; armed = 0; if (k === 'job' && needJob && n.value && o.onJob) { var pj0 = card.jobs.filter(function (j) { return j.id === n.value; })[0]; if (pj0) { var jp = o.onJob(card, pj0); if (jp) { card.job = pj0.id; card.jobName = pj0.name || pj0.id; if (o.onEdit) o.onEdit(vals); jp.then(function () { if (o.onRedraw) o.onRedraw(); }); return; } } } if (o.onEdit) o.onEdit(vals); if (k === 'start' && card.type === 'schedmove' && o.recalc && /^\d{4}-\d\d-\d\d$/.test(n.value)) { card.checking = true; clearTimeout(rt); var want = n.value; rt = setTimeout(function () { Promise.resolve(o.recalc(card, want)).then(function (r) { if (vals.start !== want) return; card.changes = r.changes || []; card.needsApproval = !!r.needsApproval; card.held = r.held || null; card.cycle = !!r.cycle; card.checking = false; draw(); }, function (e) { card.checking = false; draw(); bad((e && e.message) || 'Could not check that date.'); }); }, 500); draw(); return; } if (n.tagName === 'SELECT' || edited(k) !== wasEd || k === 'lines' || k === 'to' || k === 'start' || k === 'days' || k === 'amount' || k === 'audience') { n.dispatchEvent(new Event('bfc-redraw')); } };
        n.addEventListener('bfc-redraw', function () { clearTimeout(timer); timer = setTimeout(draw, n.tagName === 'SELECT' ? 0 : 450); });
      });
      el.querySelectorAll('[data-cl]').forEach(function (box) {
        var k = box.getAttribute('data-cl'), sync = function () { vals[k] = Array.prototype.map.call(box.querySelectorAll('.bfc-clr'), function (r) { var g = function (c) { var x = r.querySelector('[data-c="' + c + '"]').value; return c === 'd' ? x.replace(/[|\n]+/g, ' ').trim() : x.replace(/[$,\s]/g, ''); }; var d = g('d'); return d ? d + ' | ' + g('p') + (g('c') ? ' | ' + g('c') : '') : ''; }).filter(Boolean).join('\n'); armed = 0; if (o.onEdit) o.onEdit(vals); };
        box.querySelectorAll('input').forEach(function (i) { i.oninput = function () { sync(); var ul = el.querySelector('.bfc-fx ul'); if (ul && T.effects) ul.innerHTML = T.effects(fxCard(), vals, cfg).map(function (x) { return '<li>' + x + '</li>'; }).join(''); }; });   // no redraw while typing or on blur: a redraw would swallow the tap on Save
        box.querySelectorAll('[data-cx]').forEach(function (b) { b.onclick = function () { var r = b.parentNode; if (box.querySelectorAll('.bfc-clr').length > 1) r.parentNode.removeChild(r); else r.querySelectorAll('input').forEach(function (i) { i.value = ''; }); sync(); draw(); }; });
      });
      el.querySelectorAll('[data-cadd]').forEach(function (b) { b.onclick = function () { var k = b.getAttribute('data-cadd'); vals[k] = String(vals[k] || '').replace(/\s+$/, '') + (vals[k] ? '\n' : '') + ' | '; draw(); var ins = el.querySelectorAll('.bfc-clr'); var last = ins[ins.length - 1]; if (last) last.querySelector('input').focus(); }; });
      el.querySelectorAll('[data-att]').forEach(function (cb) { cb.onchange = function () { card.attachments[+cb.getAttribute('data-att')].off = !cb.checked; if (o.onEdit) o.onEdit(vals); }; });
      var pb = el.querySelector('[data-photos]'), pf = el.querySelector('[data-pf]'), pl = el.querySelector('[data-pl]');
      if (pl && photos.length) pl.textContent = photos.length + ' file' + (photos.length > 1 ? 's' : '') + ' attached (up to 4)';
      if (pb) { pb.onclick = function () { pf.click(); }; pf.onchange = function () { pl.textContent = 'Preparing photos…'; var rd = o.readPhotos || function () { return Promise.resolve([]); }; rd(Array.prototype.slice.call(pf.files, 0, 4)).then(function (d) { photos = d; pl.textContent = d.length ? d.length + ' photo' + (d.length > 1 ? 's' : '') + ' attached (up to 4)' : ''; }); }; }
      el.querySelector('[data-discard]').onclick = function () { state = 'gone'; if (o.onDiscard) o.onDiscard(); draw(); };
      el.querySelector('[data-go]').onclick = confirmNow;
    }
    function bad(m) { var e = el.querySelector('[data-er]'); if (e) { e.hidden = !m; e.textContent = m || ''; } }
    function confirmNow() {
      Object.keys(vals).forEach(function (k) { vals[k] = String(vals[k]).trim(); });
      if (needJob && !vals.job && card.type !== 'todo') { bad('Pick the job first.'); return; }
      var why = T.valid && T.valid(vals, card); if (why) { bad(why); return; }
      if (needJob) { var pj = card.jobs.filter(function (j) { return j.id === vals.job; })[0]; if (pj) { card.job = pj.id; card.jobName = pj.name || pj.id; } }
      if (T.twoStep && !armed) { armed = 1; draw(); clearTimeout(timer); timer = setTimeout(function () { armed = 0; if (state === 'edit') draw(); }, 20000); return; }
      armed = 0; clearTimeout(timer);
      var go = el.querySelector('[data-go]'); go.disabled = true; go.textContent = 'Working…'; bad('');
      var hi = holdInfo();
      Promise.resolve().then(function () { return o.execute(card.type, vals, card, { photos: photos, hold: hi.hold }); }).then(function (msg) {
        state = { msg: msg }; draw(); if (o.onDone) o.onDone(msg);
      }, function (e) { draw(); bad((e && e.message) || 'That didn’t go through. Nothing was changed.'); });
    }
    draw(); return el;
  }
  root.BFConfirm = { mount: mount, types: TYPES, parseLines: parseLines };
})(typeof window !== 'undefined' ? window : this);
