## What and why

## Impact (screens, /api routes called, engine PRs it depends on)

## If this copies a screen or feature from Buildertrend: every function
| Function | Works? (clicked it, desktop + phone) | Keep or drop, and why (our automation considered) |
|---|---|---|
| | | |

Dropped functions must be listed above with the reason. Not copying from BT: write "n/a".

## Checks
- [ ] Every new control (checkbox, switch, button, input, select) uses the app's existing styling (e.g. `<label class="bf-chk">`); no plain browser controls or one-off styles
- [ ] Client portal view: does this change anything a client sees (screens, emails, invoices, credits, amounts)? If yes, Michael approved it with a screenshot in the project chat BEFORE merge/deploy (link the approval). If no, write n/a.
- [ ] READY MEANS (CLAUDE.md): each role ran the button AND the Ask BF wording to the real result; phone + iPad + desktop (Safari/WebKit, untested in-app browsers listed); BT checked per function; side effects listed; money safety checked; report leads with a yes/no table + untested list (N/A for changes no person or client touches)
- [ ] I read `CLAUDE.md` and the engine system map for what I changed
- [ ] `node test/guard.mjs` says PASSED (nothing skipped, loosened or deleted)
- [ ] `BUILD` in app.html and version.json bumped together
- [ ] No keys, client data or pricing in this public repo
