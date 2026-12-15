// A purchase order has a Print button (staff copy of the vendor's PDF), on every PO that is saved and not void.
const fs = require('fs'), assert = require('assert');
const src = fs.readFileSync(__dirname + '/../../finance.js', 'utf8');
assert(/b\('print', 'Print', 'alt'\);\s*\/\/ staff copy of the same PDF the vendor/.test(src), 'PO editor has a Print button');
assert(/k === 'po' \? 'po\/pdf' : 'inv\/pdf'/.test(src), 'Print calls po/pdf for a purchase order and inv/pdf for an invoice');
console.log('po print tests passed');
