# Tracking

| Doc      | Build | Owner                                      | Depends on | Updated    |
| -------- | ----- | ------------------------------------------ | ---------- | ---------- |
| approved | todo  | component-developer, application-developer | API-02     | 2026-12-23 |

Takes over DS-45 and DS-46.

## Design

1. Pages and components emit `track` on the one event bus: `{ component, event, data }`.
2. One browser file collects events and sends them in batches to `POST /api/track` with `sendBeacon`.
3. GA4 is a second listener with one table: our event -> GA event. Nothing else knows GA.

- Event names: `<object>_<action>`, for example `favorite_add`, `workflow_step`.
- Each event has a list of allowed `data` keys. The server drops the rest.
- **Never:** email, phone, name, address, answers, loan amounts, search text.
- Workflow events: `workflow_start`, `workflow_step`, `workflow_back`, `workflow_done`, with workflow id, version and step id.

## Tasks

| Task   | Do                                                                                                | Check                                  |
| ------ | ------------------------------------------------------------------------------------------------- | -------------------------------------- |
| PLT-01 | Fix the `add-ga-event` skill: `emit('track.x')` does not reach `on('track')`. Charter §9 approval | Skill example works                    |
| PLT-02 | Collector, `/api/track`, event list                                                               | Allow-list, size cap, rate limit tests |
| PLT-03 | GA4 listener                                                                                      | Needs a GA id from the user            |

## Decide at kickoff

- [ ] Is a cookie or tracking consent banner needed?
- [ ] Where raw events go: log lines (default) or a store
