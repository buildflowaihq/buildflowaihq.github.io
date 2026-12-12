/* BuildFlowAI message status. ONE rule for every client: what state is a conversation with a client in?
   needs    = the client wrote last, recently, and nobody on the team has answered
   answered = the team answered the client's last message (who, when)
   waiting  = the team wrote last and the client has not written in this conversation
   new      = the client's last message is newer than when THIS person last opened the conversation
   Old history (older than baselineDays, e.g. Buildertrend messages loaded at the start) is never "needs reply". Works in node too. */
(function (root) {
  function norm(x) { return String(x == null ? '' : x).replace(/<[^>]*>/g, ' ').toLowerCase().replace(/[^a-z0-9@. ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function emails(x) { return String(x == null ? '' : x).toLowerCase().match(/[\w.+'-]+@[\w.-]+\.[a-z]{2,}/g) || []; }
  // true = the client wrote it, false = the team (or anyone else) wrote it
  function fromClient(m, o) {
    if (m.dir === 'out' || m.sent) return false;
    if (m.portal && m.dir === 'in') return true;
    var fe = emails(m.from), ce = (o.clientEmails || []).map(function (e) { return String(e).toLowerCase(); });
    if (fe.some(function (e) { return ce.indexOf(e) >= 0; })) return true;
    var fn = norm(m.from);
    return (o.clientNames || []).some(function (n) { n = norm(n); if (!n) return false; if (fn === n) return true; var p = n.split(' '); return p.length > 1 && fn.indexOf(p[0]) === 0 && fn.indexOf(p[p.length - 1]) >= 0; });
  }
  function t(m) { var d = m.at || String(m.date || '').replace(' ', 'T') + (m.at ? '' : 'Z'); var v = Date.parse(d); return isNaN(v) ? 0 : v; }
  // conv: the client-visible messages of ONE conversation, any order. o: { clientNames, clientEmails, now (ms), baselineDays (14), isTeam (function(m), optional), readAt (ISO of the last time this person opened it) }
  function status(conv, o) {
    o = o || {}; var s = (conv || []).slice().sort(function (a, b) { return t(a) - t(b); });
    if (!s.length) return { tag: '', isNew: false };
    var last = s[s.length - 1], now = o.now || Date.now(), recent = now - t(last) <= (o.baselineDays || 14) * 864e5;
    if (fromClient(last, o)) {
      var isNew = recent && t(last) > (o.readAt ? Date.parse(o.readAt) || 0 : 0);
      return { tag: recent ? 'needs' : '', isNew: isNew, at: last.date };
    }
    if (o.isTeam && !o.isTeam(last)) return { tag: '', isNew: false };   // someone else (a vendor, an inspector): not the client, not us
    var hadClient = s.slice(0, -1).some(function (m) { return fromClient(m, o); });
    var by = norm(last.from).split(' ')[0]; by = by ? by.charAt(0).toUpperCase() + by.slice(1) : '';
    return { tag: hadClient ? 'answered' : 'waiting', isNew: false, by: by, at: last.date };
  }
  var api = { status: status, fromClient: fromClient };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MsgStatus = api;
})(typeof window !== 'undefined' ? window : this);
