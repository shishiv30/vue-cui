# Experiments (A/B tests)

| Doc      | Build | Owner                 | Depends on | Updated    |
| -------- | ----- | --------------------- | ---------- | ---------- |
| approved | todo  | application-developer | PLT-02     | 2026-12-23 |

Use the existing `add-feature-flag` skill. No own system for groups or results.

- The **server** asks Split for the treatment, once per request, and puts it in the page state. First HTML and browser agree, so nothing flickers.
- Components never know about a flag. They get a different `model`.
- A workflow test is two definitions (`valuation`, `valuation-b`). The server picks one at the start; a running workflow keeps its definition.
- Results come from tracking events that carry the treatment.
- If Split is down, everyone gets the default.

## Built

- Adapter: `server/utils/split.ts`. `split.searchTreatmentsByRequest(req)`, once per request.
- Flag names: `server/utils/splitFlags.ts` (empty). With no flags: no work, page state unchanged.
- Result: page state `flags` -> store `flags`. The controller or page maps it to a `model`; components never see it.
- Default treatment: `control`. Missing package, slow (300 ms) or failing Split: default, one warning.
- With `SPLIT_API_KEY`: needs the package `@splitsoftware/splitio`, **not installed yet**.
- Without a key: treatments from `data/split/local.json`, `{ "app_name": "on" }`.
- Traffic key: a random id kept in our session, never the session id. Bots have no session: default. It lasts as long as the session, so a variant can change the next day.
- A page with flags is sent `private, no-store`.
- Not built: treatments inside controller `get()` and on client-side navigation; flags are set on first paint.

## Tasks

| Task   | Do                                  | Check                                                  |
| ------ | ----------------------------------- | ------------------------------------------------------ |
| PLT-04 | Server adapter and page-state field | Split down -> default; same HTML in server and browser |

## Decide at kickoff

- [ ] First experiment and its measure. Waits for the Split key
- [ ] Split key and environment. Waits for the user
