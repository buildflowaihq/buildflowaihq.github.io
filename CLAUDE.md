# App rules (every thread and every person reads this first)

This is the PUBLIC app repo (GitHub Pages). No keys, client data, pricing or internal notes here, ever.

1. **Read the engine's map first.** The system map and rules live in the private engine repo: `docs/system-map/SYSTEM-MAP.md`, `docs/system-map/GENERATED.md`, `CLAUDE.md`. Find which routes this screen calls and who depends on them before you change anything.
2. **Never change an `/api` call without the engine.** If you rename a route or change a response shape, the engine and this app change together (two PRs, linked, engine first and compatible). The engine guard checks every `/api` address this app calls.
3. **Run `node test/guard.mjs` before you merge.** It must say PASSED. CI runs the same thing. Never skip, loosen or delete a test to get green.
4. **One door to production.** Pull request, guard passes, one deployer merges to main (that is the deploy). Bump `BUILD` in `app.html` and `version.json` together (a unit test checks it). No direct edits to the live site.
5. **Copying a screen or feature from Buildertrend (BT)? Answer two questions for EVERY function, in the PR.** (Michael 12/12.) 1) *Does it work?* Prove it by actually clicking/using it, on desktop AND phone (zz test data); a function nobody clicked is "untested", say so. 2) *Do we need it?* Give a keep or drop recommendation, considering our automation (if BF already does it for them, or nobody uses it, recommend drop). Dropped functions are LISTED in the PR with the reason, never silently left out. Use the table in the PR template.
6. **A question comes up (how should it work, what does it show, who sees it)? First find out what Buildertrend does and lead your answer with that.** BT is the decider (Michael 12/12). Only thread 05 opens BT, so ask it for a fresh look. Locked decisions (email routing, money gates, portal rules) still win.
7. **Screens follow Buildertrend's names, order and behavior**; no user-visible screen change goes live without Michael approving a screenshot (bug fixes still ship).
8. **Tests use zz data only.** Never message real people from a test.
9. **Done = proof.** One dated KDB Work Log line with the PR link.
