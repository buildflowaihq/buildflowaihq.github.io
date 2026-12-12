# App rules (every thread and every person reads this first)

This is the PUBLIC app repo (GitHub Pages). No keys, client data, pricing or internal notes here, ever.

1. **Read the engine's map first.** The system map and rules live in the private engine repo: `docs/system-map/SYSTEM-MAP.md`, `docs/system-map/GENERATED.md`, `CLAUDE.md`. Find which routes this screen calls and who depends on them before you change anything.
2. **Never change an `/api` call without the engine.** If you rename a route or change a response shape, the engine and this app change together (two PRs, linked, engine first and compatible). The engine guard checks every `/api` address this app calls.
3. **Run `node test/guard.mjs` before you merge.** It must say PASSED. CI runs the same thing. Never skip, loosen or delete a test to get green.
4. **One door to production.** Pull request, guard passes, one deployer merges to main (that is the deploy). Bump `BUILD` in `app.html` and `version.json` together (a unit test checks it). No direct edits to the live site.
5. **Screens follow Buildertrend's names, order and behavior**; no user-visible screen change goes live without Michael approving a screenshot (bug fixes still ship).
6. **Tests use zz data only.** Never message real people from a test.
7. **Done = proof.** One dated KDB Work Log line with the PR link.
