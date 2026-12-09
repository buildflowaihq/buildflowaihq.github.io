// Idea list: a done idea whose fix link is a private GitHub PR shows no "See before and after" link (it gave a 404); other links stay. Static check of the page source.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const src = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../app.html'), 'utf8');
const m = src.match(/function link\(i\) \{[^\n]*\n?/); if (!m) { console.log('FAIL link() not found'); process.exit(1); }
const fn = new Function('esc2', m[0] + '; return link;')((x) => x), link = fn;
const ok = [link({ fix: 'https://github.com/buildflowaihq/engine/pull/431' }) === '', /See before and after/.test(link({ fix: 'https://example.com/after.png' })), link({ fix: '' }) === ''];
console.log(ok.every(Boolean) ? 'IDEAS LINK TEST PASSED' : 'IDEAS LINK TEST FAILED ' + ok); process.exit(ok.every(Boolean) ? 0 : 1);
