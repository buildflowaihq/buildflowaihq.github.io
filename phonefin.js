/* Phone view: Change orders and Purchase orders editors (layout only). Scoped to body.ps-on, so desktop, iPad and anyone without the phone view see no change.
   Same fields, same buttons, same taps as the desktop screens: this only lays them out for a thumb. Nothing client-specific here. */
(function () {
  if (document.getElementById('psFinCss')) return;
  var css = [
    /* the action row: every button the desktop has, in an even grid instead of a ragged wrap */
    'body.ps-on .bf-modal .bf-foot{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom,0px))}',
    'body.ps-on .bf-modal .bf-foot .bf-btn{min-height:44px;width:100%;margin:0;padding:6px 10px;font-size:14px;line-height:1.2;white-space:normal;text-align:center;justify-content:center}',
    'body.ps-on .bf-modal .bf-foot .bf-btn:last-child:nth-child(odd){grid-column:1/-1}',
    /* the form: native file pickers and plain selects stay inside the screen and match the other fields */
    'body.ps-on .bf-modal input[type=file]{max-width:100%;width:100%;min-height:44px;box-sizing:border-box;font-size:14px}',
    'body.ps-on .bf-modal .bf-bar select,body.ps-on .bf-modal select{background:#1F2226;color:#F1EEE6;border:1px solid #33373D;border-radius:10px;min-height:44px;font-size:16px;padding:0 10px;max-width:100%}',
    'body.ps-on .bf-modal .bf-bar{flex-wrap:wrap}',
    'body.ps-on .bf-modal .bf-body{overflow-x:hidden}',
    /* line items: label column lines up from one row to the next */
    'body.ps-on #dash .bf-modal .bf-lines td{display:grid;grid-template-columns:104px minmax(0,1fr);align-items:center;column-gap:10px}',
    'body.ps-on #dash .bf-modal .bf-lines td.ds,body.ps-on #dash .bf-modal .bf-lines td:nth-child(3),body.ps-on #dash .bf-modal .bf-lines td.r,body.ps-on #dash .bf-modal .bf-lines td:last-child{display:block}',
    'body.ps-on #dash .bf-modal .bf-lines td::before{margin:0}',
    /* record-a-bill / payment rows: one field per line, button full width */
    'body.ps-on .bf-modal .bf-inline{display:flex;flex-direction:column;align-items:stretch;gap:8px}',
    'body.ps-on .bf-modal .bf-inline>*{flex:none}','body.ps-on .bf-modal .bf-inline .bf-btn{width:100%;min-height:44px}'
  ].join('\n');
  var s = document.createElement('style'); s.id = 'psFinCss'; s.textContent = css; document.head.appendChild(s);
})();
