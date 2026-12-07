/* phonemoney.js: phone-friendly layout for the Change order and Purchase order screens (list, view, edit, new).
   LAYOUT ONLY. Same screens, fields and buttons as the desktop; nothing added, removed or changed in behavior.
   Applies only while the phone shell is on (body.ps-on). Written for any client. */
(function () {
  if (document.getElementById('pm-css')) return;
  var s = document.createElement('style'); s.id = 'pm-css';
  s.textContent =
    /* line items: every field lines up (label column + full-width input) instead of ragged inputs */
    'body.ps-on .bf-modal table.ps-cards td[data-l]::before{flex:0 0 88px}' +
    'body.ps-on .bf-modal table.ps-cards td>input:not([type=checkbox]),body.ps-on .bf-modal table.ps-cards td>select{flex:1 1 auto;min-width:0;width:100%}' +
    /* date + checkboxes: stack with full-size taps, no stray gap above the checkboxes */
    'body.ps-on .bf-modal .bf-row{flex-direction:column;align-items:stretch;gap:4px}' +
    'body.ps-on .bf-modal .bf-row>label.bf-chk{margin-top:0;min-height:44px;align-items:center}' +
    'body.ps-on .bf-modal .bf-chk input[type=checkbox]{width:22px;height:22px;flex:none}' +
    /* action row: every desktop button, in an even 2-column grid instead of a ragged wrap */
    'body.ps-on .bf-modal .bf-foot{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom,0px))}' +
    'body.ps-on .bf-modal .bf-foot .bf-btn{min-height:44px;width:100%;margin:0;padding:6px 10px;font-size:14px;line-height:1.2;white-space:normal;text-align:center;justify-content:center}' +
    'body.ps-on .bf-modal .bf-foot .bf-btn:last-child:nth-child(odd){grid-column:1/-1}' +
    /* file pickers and plain selects ("Attach as...") stay inside the screen and match the other fields */
    'body.ps-on .bf-modal input[type=file]{max-width:100%;width:100%;min-height:44px;box-sizing:border-box;font-size:14px}' +
    'body.ps-on .bf-modal select{background:#1F2226;color:#F1EEE6;border:1px solid #33373D;border-radius:10px;min-height:44px;font-size:16px;padding:0 10px;max-width:100%}' +
    'body.ps-on .bf-modal .bf-bar{flex-wrap:wrap}body.ps-on .bf-modal .bf-body{overflow-x:hidden}' +
    /* record-a-bill / payment rows: one field per line, full-width button */
    'body.ps-on .bf-modal .bf-inline{display:flex;flex-direction:column;align-items:stretch;gap:8px}' +
    'body.ps-on .bf-modal .bf-inline>*{flex:none}body.ps-on .bf-modal .bf-inline .bf-btn{width:100%;min-height:44px}' +
    /* attach button stays inside the screen */
    'body.ps-on .bf-modal label.bf-file{max-width:100%;box-sizing:border-box}';
  document.head.appendChild(s);
})();
