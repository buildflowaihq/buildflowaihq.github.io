// A PO draft warns about lines with no budget line (and the warning follows the pickers); a send card's box title names the same button it shows
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const fin = fs.readFileSync(path.join(__dirname, '../../finance.js'), 'utf8'), ec = fs.readFileSync(path.join(__dirname, '../../entry-confirm.js'), 'utf8');
assert.ok(/function noCodeText\(r\)/.test(fin) && /data-nocode/.test(fin), 'PO modal has the no budget line warning');
assert.ok(/\[data-nocode\]/.test(fin) && /nc\.hidden = !nt/.test(fin), 'the warning updates when a line picks a code');
assert.ok(/T\.confirmFor \? '' : T\.effectsHead/.test(ec), 'a card whose button changes (Resend) never keeps a fixed "When you press Send" title');
console.log('ok po nocode + heading');
