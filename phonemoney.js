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
    'body.ps-on .bf-modal .bf-row:has(>label.bf-chk){flex-wrap:wrap;gap:0 16px;align-items:center}' +
    'body.ps-on .bf-modal .bf-row:has(>label.bf-chk)>label:not(.bf-chk){flex:1 1 100%}' +
    'body.ps-on .bf-modal .bf-row>label.bf-chk{margin-top:0;min-height:44px;align-items:center}' +
    'body.ps-on .bf-modal .bf-chk input[type=checkbox]{width:22px;height:22px;flex:none}' +
    /* plain selects ("Attach as...") match the other fields instead of a white native box */
    'body.ps-on .bf-modal select{background:#1F2226;color:#F1EEE6;border:1px solid #33373D;border-radius:10px;min-height:44px;font-size:16px;padding:0 10px;max-width:100%}' +
    'body.ps-on .bf-modal .bf-bar{flex-wrap:wrap}' +
    /* attach button stays inside the screen */
    'body.ps-on .bf-modal label.bf-file{max-width:100%;box-sizing:border-box}';
  document.head.appendChild(s);
})();
