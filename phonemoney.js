/* phonemoney.js: phone-friendly layout for the Change order and Purchase order screens (list, view, edit, new).
   LAYOUT ONLY. Same screens, fields and buttons as the desktop; nothing added, removed or changed in behavior.
   Applies only while the phone shell is on (body.ps-on). Written for any client. */
(function () {
  if (document.getElementById('pm-css')) return;
  var s = document.createElement('style'); s.id = 'pm-css';
  s.textContent =
    /* a <datalist> is never shown; the phone form's "every child of a row is a block" rule made it a 2,000px blank gap */
    'body.ps-on .bf-modal .bf-row>datalist,body.ps-on .bf-modal datalist{display:none}' +
    /* line items: every field lines up (label column + full-width input) instead of ragged inputs */
    'body.ps-on .bf-modal table.ps-cards td[data-l]::before{flex:0 0 88px}' +
    'body.ps-on .bf-modal table.ps-cards td>input:not([type=checkbox]),body.ps-on .bf-modal table.ps-cards td>select{flex:1 1 auto;min-width:0;width:100%}' +
    'body.ps-on .bf-modal .bf-chk input[type=checkbox]{width:22px;height:22px;min-height:0;padding:0;flex:none}' +
    'body.ps-on .bf-modal .bf-row>label.bf-chk{align-items:center;min-height:44px;margin-bottom:0}' +
    /* plain selects ("Attach as...") match the other fields instead of a white native box */
    'body.ps-on .bf-modal select{background:#1F2226;color:#F1EEE6;border:1px solid #33373D;border-radius:10px;min-height:44px;font-size:16px;padding:0 10px;max-width:100%}' +
    'body.ps-on .bf-modal .bf-bar{flex-wrap:wrap}' +
    /* attach button stays inside the screen */
    'body.ps-on .bf-modal label.bf-file{max-width:100%;box-sizing:border-box}';
  document.head.appendChild(s);
})();
