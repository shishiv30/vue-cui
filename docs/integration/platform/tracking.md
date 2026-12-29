# Tracking

| Doc      | Build | Owner                                      | Depends on | Updated    |
| -------- | ----- | ------------------------------------------ | ---------- | ---------- |
| approved | doing | component-developer, application-developer | API-02     | 2026-12-24 |

Takes over DS-45 and DS-46.

## GA4 (built)

- File: `client/src/utils/ga.ts`, the only one that knows GA. GA names: `ga` in `TRACK_EVENTS` (`helpers/trackEvents.ts`).
- Id: `GA_ID` (public) -> page state `gaId`. Empty: no script, no request, no listener.
- `gtag.js` loads once, after the page is loaded and idle.
- Page views: first page and each new path. A query-only change is not a page view.
- Sent: data keys from `helpers/trackEvents.ts`; page url, referrer and title as paths, without query or hash. The document title is never sent.
- Do Not Track and Global Privacy Control switch it off. Google signals and ad personalization are off.
- The app sends no Content-Security-Policy. If one is added, allow the GA hosts.
- Set in the GA property: turn off Enhanced measurement (history page views, site search, form interactions), or it sends its own data.

## Design

1. Pages and components emit `track` on the one event bus: `{ component, event, data }`.
2. One browser file collects events and sends them in batches to `POST /api/track` with `sendBeacon`.
3. GA4 is a second listener with one table: our event -> GA event. Nothing else knows GA.

- Event names: `<object>_<action>`, for example `favorite_add`, `workflow_step`.
- Each event has a list of allowed `data` keys. The server drops the rest.
- **Never:** email, phone, name, address, answers, loan amounts, search text.
- Account and lead events: `lead_send` (`type`), `sign_in` and `sign_up` (`method`), `favorite_add`, `favorite_remove`, `search_save`.
- Workflow events: `workflow_start`, `workflow_step`, `workflow_back`, `workflow_done`, with workflow id, version and step id.

## Tasks

| Task   | Do                                                                                                | Check                                  |
| ------ | ------------------------------------------------------------------------------------------------- | -------------------------------------- |
| PLT-01 | Fix the `add-ga-event` skill: `emit('track.x')` does not reach `on('track')`. Charter §9 approval | Skill example works                    |
| PLT-02 | Collector, `/api/track`, event list                                                               | Allow-list, size cap, rate limit tests |
| PLT-03 | GA4 listener (code done)                                                                          | Needs a GA id from the user            |

## Decide at kickoff

- [ ] Is a cookie or tracking consent banner needed? Waits for the GA id and a legal answer (user)
- [x] Raw events go to log lines, as built
