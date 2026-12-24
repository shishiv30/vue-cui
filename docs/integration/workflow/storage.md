# Workflow: saving and restoring

| Doc      | Build | Owner                 | Depends on                          | Updated    |
| -------- | ----- | --------------------- | ----------------------------------- | ---------- |
| approved | doing | application-developer | [navigation](navigation.md), API-01 | 2026-12-24 |

## One API, two stores

The browser knows only `GET /api/workflow/get`, `POST /api/workflow/save` and `POST /api/workflow/clear`.

| Store                   | When                                                     | Key                      | Lives               |
| ----------------------- | -------------------------------------------------------- | ------------------------ | ------------------- |
| Session store (default) | Always available                                         | Session id + workflow id | 1 day, same browser |
| SOA store               | `server/soa/workflow/` exists, and the user is signed in | User id + workflow id    | Upstream decides    |

- The server picks: if `soa.workflow` is exported and there is a user, use it. Otherwise the session store. The browser cannot tell.
- Upstream names stay in `server/soa/workflow/`, for example `persistJourneyContext` -> `save`.
- After login with an SOA store: the session copy moves up. If both exist, the rule is a kickoff decision (default: newest wins).

The session store is its own small, capped store, **not** `req.session`. Every page view rewrites `req.session` (view count), so two requests at once could lose answers.

## URL

Only `?step=<id>`. No answers and no session id in the URL: a shared link must not open someone's data.

- Next adds a browser history entry. Browser Back and Forward then work.
- The URL asks for a step not in `path`, or one ahead that was never confirmed: go to the saved step instead.
- A shared link opens the first step for the other person.

## Two tabs

Each save sends the last `revision`. An older one gets `409 conflict`. The tab loads the newest state and says so. No live sync between tabs.

## First paint

The server loads the state and puts it in the page state, so the right step is in the first HTML. Do not restore from browser storage before mount: the markup would not match. The route must be added to the page list in `server/index.ts` and every field to `propertyPageState.ts`. Send `private, no-store`.

## Failure

| Case          | Behavior                                                                  |
| ------------- | ------------------------------------------------------------------------- |
| Save fails    | Keep going, show "We couldn't save. Try again.", retry with the next save |
| Expired       | Start again with a short note                                             |
| State damaged | Same as expired; log the workflow id only                                 |

## Private data

- The server accepts only known step ids, caps the size and never logs answers.
- Never store passwords, codes or tokens.
- Contact details: keep only as long as the retention rule says. Default until kickoff: 1 day.

## Limits today

Sessions live in memory: a restart loses them, and they work on one server only. That is accepted for one machine (user, 2026-12-24). A second machine needs a shared store (API-05).
