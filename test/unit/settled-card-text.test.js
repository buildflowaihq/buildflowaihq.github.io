// Once an Ask BF card is settled (sent, saved, discarded) the model's words above it ("nothing has been sent yet, tap Send") are hidden: the card shows the result.
// The Change Orders page has ONE create path (like BT): the finance "+ New" button, not a second "Start a change order" chip.
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '../../app.html'), 'utf8');
assert.match(html, /else if \(msg\.card && msg\.cardDone && msg\.card\.type !== 'choose'\) \{ t\.style\.display = 'none'/, 'settled card hides the stale model text (every card type goes through bubble())');
assert.doesNotMatch(html, />Start a change order</, 'no second create button on the Change Orders page');
console.log('settled card text checks passed');
assert.match(html, /onDone: function \(m\) \{ draftDone\(msg\.card, 'sent'\); msg\.cardDone = m; closeTodoOnSend\(msg\); save\(\); redraw\(\);/, 'confirming a card redraws the chat so the old words above it go');
