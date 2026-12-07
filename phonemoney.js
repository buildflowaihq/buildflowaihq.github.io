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
    /* attach button stays inside the screen */
    'body.ps-on .bf-modal label.bf-file{max-width:100%;box-sizing:border-box}';
  document.head.appendChild(s);
})();
