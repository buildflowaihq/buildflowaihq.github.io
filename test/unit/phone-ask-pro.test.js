// Phone Ask BF screen, pro chat look (Michael 12/19). Guards: one + (in the box, opens Camera/Photos/Files), small mic, What's new desktop only,
// menu holds Earlier chats / Clear chat / Suggest an idea with the app's own icons, quick starts make no promise the app cannot keep.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs');
const ps = fs.readFileSync('phoneshell.js', 'utf8'), app = fs.readFileSync('app.html', 'utf8'), wn = fs.readFileSync('whatsnew.js', 'utf8');
test('the + lives in the box and the sheet is Camera / Photos / Files', () => {
  assert.ok(/row\.insertBefore\(plus, row\.firstChild\)/.test(ps), '+ moves into the composer row on the phone Ask screen');
  assert.ok(/id="photosBtn"/.test(app) && /id="filesBtn"/.test(app) && /id="camBtn"/.test(app), 'Camera, Photos and Files buttons exist');
  assert.ok(/'Camera'/.test(ps), 'the phone label for the camera row is Camera');
  assert.ok(/body\.ps-ask\.ps-phone \.tools\{display:none!important\}/.test(ps), 'the old tools row (second +, big mic, lightbulb) is gone on the phone Ask screen');
});
test('mic is small and turns into Send; the mic stays while listening', () => {
  assert.ok(/composer\.abf-t:not\(\.abf-rec\) #mic\{display:none\}/.test(ps) && /composer:not\(\.abf-t\) #send\{display:none\}/.test(ps));
});
test("What's new is desktop only", () => {
  assert.ok(/body\.ps-on #wnBtn,body\.ps-phone #wnBtn\{display:none!important\}/.test(wn));
  assert.ok(!/ps-on \.app>\.top>#wnBtn\{display:inline-flex/.test(wn), 'no rule forces the megaphone back on the phone');
});
test('menu keeps the old handlers and uses the app icons, not emoji', () => {
  assert.ok(/\['oldchats', 'Earlier chats', svgOf\('oldchats'\)\]/.test(ps) && /'newchat', 'Clear chat'/.test(ps) && /'ideaBtn', 'Suggest an idea', svgOf\('ideaBtn'\)/.test(ps));
  const block = ps.slice(ps.indexOf('Phone Ask BF screen, pro chat look'));
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(block), 'no emoji in the phone Ask screen');
});
test('quick starts promise nothing the app does not do', () => {
  const block = ps.slice(ps.indexOf('Phone Ask BF screen, pro chat look'));
  assert.ok(/Snap a bill or receipt/.test(block) && !/I match|matches the bill/i.test(block));
});
test('the home-screen nudge is a slim bar on every phone screen', () => {
  assert.ok(/body\.ps-phone #a2hs\{display:flex;flex-direction:row/.test(ps), 'one row on the phone');
  assert.ok(/body\.ps-phone #a2hs>span\{display:none/.test(ps), 'steps hidden until the title is tapped');
});
test('photo chips show a thumbnail with an x on the phone', () => {
  assert.ok(/className = 'fthumb'/.test(app) && /\.flist \.fthumb\{display:block;width:64px/.test(ps));
});

test('quick starts: small chips, daily log opens the same form as + Daily Log, tagline cropped (Michael 12/19)', () => {
  assert.ok(/data-q="log"[^>]*>Add today\\u2019s daily log<\/button>/.test(ps), 'chip is one line');
  assert.ok(!/abf-chip[^']*min-height:48px/.test(ps), 'not the big cards');
  assert.ok(/bfPhoneShell\.act\('compose'\)/.test(ps), 'daily log chip uses the + Daily Log action');
  assert.ok(/window\.bfPhoneShell = \{ apply: apply, act: act,/.test(ps), 'shell exposes act');
  assert.ok(/\.hello img\{[^}]*aspect-ratio:1500\/500;object-fit:cover/.test(ps), 'AI Business Builder line cropped off the logo');
});
