/* Ask BF answer renderer: turns a plain-text answer with light markdown into safe, formatted DOM.
   Generic (no client names). Never uses innerHTML: every piece of text goes in as a text node, and only
   https:, mailto: and tel: links are ever made, so nothing from an answer can run as HTML or script.
   Supports: # headings, - * bullets, 1. numbered lists (one nested level), **bold**, *italic*, `code`
   (shown as plain text, backticks dropped), [text](link), bare https links, emails, US phone numbers,
   --- rules, and "view it / see it / open it" links shown as a button.
   Browser: window.bfMarkdown.render(el, text). Node (tests): require('./askmd.js').parse(text). */
(function (root) {
  'use strict';
  var BTN = /^\s*(view|see|open|go to|show)\b[^\n]{0,40}$/i;   // link text that means "take me to the thing": shown as a button
  function safeHref(u) {
    u = String(u || '').trim();
    if (/^https:\/\/[^\s<>"]+$/i.test(u)) return u;
    if (/^mailto:[^\s<>"]+$/i.test(u)) return u;
    if (/^tel:\+?[0-9()\-.\s]+$/i.test(u)) return u.replace(/\s+/g, '');
    return '';
  }
  var TOKENS = [
    { k: 'code', re: /`([^`\n]+)`/ },
    { k: 'link', re: /\[([^\]\n]+)\]\(([^)\s]+)\)/ },
    { k: 'bold', re: /\*\*([^*\n]+?)\*\*/ },
    { k: 'ital', re: /(^|[^*\w])\*([^*\s][^*\n]*?)\*(?![*\w])/ },
    { k: 'url', re: /https:\/\/[^\s<>"')\]]+[^\s<>"')\].,;:!?]/ },
    { k: 'mail', re: /[A-Za-z0-9._%+\-]+@[A-Za-z0-9\-]+(?:\.[A-Za-z0-9\-]+)*\.[A-Za-z]{2,}/ },
    { k: 'tel', re: /(?:\+?1[\s.\-]?)?\(?\b[2-9]\d{2}\)?[\s.\-]\d{3}[\s.\-]\d{4}\b/ }
  ];
  // Inline text -> list of nodes {t:'text'|'b'|'i'|'a', ...}. Plain pieces (emails, phones, links) are found inside bold/italic too.
  function inline(s, depth) {
    s = String(s == null ? '' : s); depth = depth || 0; var out = [];
    while (s) {
      var best = null, bi = Infinity;
      TOKENS.forEach(function (T) { var m = T.re.exec(s); if (m) { var at = m.index + (T.k === 'ital' ? m[1].length : 0); if (at < bi) { bi = at; best = { T: T, m: m, at: at }; } } });
      if (!best) { out.push({ t: 'text', v: s }); break; }
      if (best.at > 0) out.push({ t: 'text', v: s.slice(0, best.at) });
      var m = best.m, k = best.T.k, len;
      if (k === 'ital') len = m[0].length - m[1].length; else len = m[0].length;
      if (k === 'code') { Array.prototype.push.apply(out, depth > 3 ? [{ t: 'text', v: m[1] }] : inline(m[1], depth + 1)); }
      else if (k === 'bold') out.push({ t: 'b', c: depth > 3 ? [{ t: 'text', v: m[1] }] : inline(m[1], depth + 1) });
      else if (k === 'ital') out.push({ t: 'i', c: depth > 3 ? [{ t: 'text', v: m[2] }] : inline(m[2], depth + 1) });
      else if (k === 'link') {
        var h = safeHref(m[2]);
        if (!h) out.push({ t: 'text', v: m[1] });
        else out.push({ t: 'a', href: h, c: [{ t: 'text', v: m[1].replace(/[*`]/g, '') }], btn: BTN.test(m[1]) && /^https:/i.test(h) });
      }
      else if (k === 'url') out.push({ t: 'a', href: m[0], c: [{ t: 'text', v: m[0].length > 48 ? m[0].slice(0, 45) + '…' : m[0] }] });
      else if (k === 'mail') out.push({ t: 'a', href: 'mailto:' + m[0], c: [{ t: 'text', v: m[0] }] });
      else if (k === 'tel') { var digits = m[0].replace(/\D/g, ''); if (digits.length === 11 && digits[0] === '1') digits = digits.slice(1); out.push({ t: 'a', href: 'tel:+1' + digits, c: [{ t: 'text', v: m[0] }] }); }
      s = s.slice(best.at + len);
    }
    return out;
  }
  // Text -> blocks: {t:'h',n,c} {t:'p',c} {t:'ul'|'ol',items:[{c,sub:block|null}]} {t:'hr'}
  function parse(text) {
    var lines = String(text == null ? '' : text).replace(/\r/g, '').split('\n'), blocks = [], para = [], list = null, m;
    function flushP() { if (para.length) { blocks.push({ t: 'p', c: inline(para.join('\n')) }); para = []; } }
    function flushL() { list = null; }
    lines.forEach(function (raw) {
      var l = raw.replace(/\s+$/, '');
      if (!l.trim()) { flushP(); flushL(); return; }
      if ((m = l.match(/^\s*(#{1,6})\s+(.*)$/))) { flushP(); flushL(); blocks.push({ t: 'h', n: Math.min(m[1].length, 4), c: inline(m[2].replace(/\s*#+\s*$/, '').replace(/^\*\*(.*)\*\*$/, '$1')) }); return; }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { flushP(); flushL(); blocks.push({ t: 'hr' }); return; }
      var ul = l.match(/^(\s*)[-*•]\s+(.*)$/), ol = l.match(/^(\s*)\d+[.)]\s+(.*)$/), it = ul || ol;
      if (it) {
        flushP(); var kind = ul ? 'ul' : 'ol', indent = it[1].replace(/\t/g, '    ').length;
        if (indent >= 2 && list && list.items.length) { var par = list.items[list.items.length - 1]; if (!par.sub || par.sub.t !== kind) par.sub = { t: kind, items: [] }; par.sub.items.push({ c: inline(it[2]) }); return; }
        if (!list || list.t !== kind) { list = { t: kind, items: [] }; blocks.push(list); }
        list.items.push({ c: inline(it[2]), sub: null }); return;
      }
      if (list && /^\s+\S/.test(raw) && list.items.length) { var last = list.items[list.items.length - 1]; last.c = last.c.concat([{ t: 'text', v: ' ' }], inline(l.trim())); return; }   // wrapped line of a bullet
      flushL(); para.push(l);
    });
    flushP();
    return blocks;
  }
  function nodes(doc, list, into) {
    list.forEach(function (n) {
      var e;
      if (n.t === 'text') into.appendChild(doc.createTextNode(n.v));
      else if (n.t === 'b' || n.t === 'i') { e = doc.createElement(n.t); nodes(doc, n.c, e); into.appendChild(e); }
      else if (n.t === 'a') { e = doc.createElement('a'); e.href = n.href; if (/^https:/i.test(n.href)) { e.target = '_blank'; e.rel = 'noopener noreferrer'; } if (n.btn) e.className = 'md-btn'; nodes(doc, n.c, e); into.appendChild(e); }
    });
  }
  function listEl(doc, L) {
    var e = doc.createElement(L.t);
    L.items.forEach(function (it) { var li = doc.createElement('li'); nodes(doc, it.c, li); if (it.sub) li.appendChild(listEl(doc, it.sub)); e.appendChild(li); });
    return e;
  }
  function render(el, text) {
    var doc = el.ownerDocument, wrap = doc.createElement('div'); wrap.className = 'md';
    parse(text).forEach(function (b) {
      var e;
      if (b.t === 'h') { e = doc.createElement('div'); e.className = 'md-h md-h' + b.n; e.setAttribute('role', 'heading'); e.setAttribute('aria-level', String(b.n + 1)); nodes(doc, b.c, e); }
      else if (b.t === 'p') { e = doc.createElement('p'); nodes(doc, b.c, e); }
      else if (b.t === 'hr') e = doc.createElement('hr');
      else e = listEl(doc, b);
      wrap.appendChild(e);
    });
    el.appendChild(wrap); return wrap;
  }
  var api = { parse: parse, inline: inline, render: render, safeHref: safeHref };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.bfMarkdown = api;
})(typeof window !== 'undefined' ? window : this);
