/* Phone view: Bills, receipts and bill-from-PO polish. Looks only, no behavior changes.
   Loaded after phoneshell.js; does nothing unless the phone view is on (body.ps-on).
   - Bills tabs read as pills and the selected one is scrolled into view.
   - Forms in the bill / PO sheets get a visible label above each field (the desktop only has placeholders).
   - The sheet's button row becomes a two-column grid with full-size taps. */
(function () {
  'use strict';
  var css = '' +
    'body.ps-on #dash .bf-btabs{border-bottom:0;gap:8px;padding:2px 0 10px;margin:0;-webkit-overflow-scrolling:touch;scrollbar-width:none}' +
    'body.ps-on #dash .bf-btabs::-webkit-scrollbar{display:none}' +
    'body.ps-on #dash .bf-btab{flex:none;min-height:40px;padding:0 14px;border:1px solid #33373D;border-radius:999px;background:#1F2226;color:#A9A79F;font-size:14px}' +
    'body.ps-on #dash .bf-btab[aria-selected=true]{background:#B4EE3A;border-color:#B4EE3A;color:#15180F;font-weight:700}' +
    'body.ps-on #dash .bf-btab span{background:rgba(255,255,255,.1)}body.ps-on #dash .bf-btab[aria-selected=true] span{background:rgba(0,0,0,.16)}' +
    'body.ps-on #dash .bf-bar{display:flex;flex-direction:column;align-items:flex-start;gap:8px}' +
    'body.ps-on #dash .bf-bar .dk-m{font-size:12px;line-height:1.4;color:#A9A79F}' +
    'body.ps-on .bf-modal .bf-inline{display:grid;grid-template-columns:minmax(0,1fr);gap:6px}' +
    'body.ps-on .bf-modal .bf-inline input,body.ps-on .bf-modal .bf-inline select{width:100%;max-width:100%;box-sizing:border-box;flex:none}' +
    'body.ps-on .bf-modal .ps-lab{font-size:12px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#A9A79F;margin-top:6px}' +
    'body.ps-on .bf-modal .bf-file{display:block;max-width:100%;overflow:hidden;box-sizing:border-box}' +
    'body.ps-on .bf-modal .bf-file input[type=file]{max-width:100%;width:100%;font-size:14px}' +
    'body.ps-on .bf-modal .bf-inline .bf-btn{width:100%;min-height:46px;margin-top:6px}' +
    'body.ps-on .bf-modal .bf-foot{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:10px 14px calc(10px + env(safe-area-inset-bottom,0px))}' +
    'body.ps-on .bf-modal .bf-foot .bf-btn{width:100%;min-height:46px;margin:0}' +
    'body.ps-on .bf-modal .bf-foot .bf-btn:last-child:nth-child(odd){grid-column:1/-1}';
  var st = document.createElement('style'); st.id = 'psBillsCss'; st.textContent = css; document.head.appendChild(st);

  function nice(s) { s = String(s || '').replace(/[_-]+/g, ' ').trim(); return s.charAt(0).toUpperCase() + s.slice(1); }
  function polish() {
    if (!document.body.classList.contains('ps-on')) return;
    var tabs = document.querySelectorAll('#dash .bf-btabs');
    for (var i = 0; i < tabs.length; i++) {
      var sel = tabs[i].querySelector('[aria-selected=true]');
      if (sel && tabs[i].getAttribute('data-psb') !== sel.getAttribute('data-bf-bt')) { tabs[i].setAttribute('data-psb', sel.getAttribute('data-bf-bt') || '1'); tabs[i].scrollLeft += sel.getBoundingClientRect().left - tabs[i].getBoundingClientRect().left - 4; }
    }
    var fs = document.querySelectorAll('.bf-modal .bf-inline:not([data-psl])');
    for (var f = 0; f < fs.length; f++) {
      fs[f].setAttribute('data-psl', '1');
      var ins = fs[f].querySelectorAll('input:not([type=hidden]):not([type=file]),select');
      for (var k = 0; k < ins.length; k++) {
        var t = ins[k].getAttribute('aria-label') || ins[k].getAttribute('placeholder') || nice(ins[k].name);
        if (!t) continue;
        var sp = document.createElement('span'); sp.className = 'ps-lab'; sp.setAttribute('aria-hidden', 'true'); sp.textContent = t;
        ins[k].parentNode.insertBefore(sp, ins[k]);
      }
    }
  }
  var t = 0;
  new MutationObserver(function () { clearTimeout(t); t = setTimeout(polish, 100); }).observe(document.documentElement, { childList: true, subtree: true });
  polish();
})();
