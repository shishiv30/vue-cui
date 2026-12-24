# Roadmap

| Doc      | Build | Owner           | Depends on | Updated    |
| -------- | ----- | --------------- | ---------- | ---------- |
| approved | doing | docs-maintainer | —          | 2026-12-23 |

The **only** place for task status. Status values: [../README.md](../README.md).

## Order and why

The outside plan starts with the workflow engine. We start with the SOA folder and the API: login, leads and estimates all sit on them. The engine core needs neither, so it can run in parallel.

```
Phase 1  SOA folder ──► Phase 2  API base ──┬─► Phase 3  Account ──────┐
                                            ├─► Phase 4  Workflow ─────┼─► Phase 6  Apps
                                            └─► Phase 5  Tracking ─────┘
```

A phase is `accepted` only after the user signs off its criteria.

## Phase 1: SOA folder ([guide](../soa/guide.md))

| Task   | What                                     | Needs               | Status |
| ------ | ---------------------------------------- | ------------------- | ------ |
| SOA-01 | Mask tokens and user data in curls       | before ACC-01 calls | done   |
| SOA-02 | Same-domain check for public routes      | user decides when   | later  |
| SOA-03 | Record page output as fixtures           | —                   | done   |
| SOA-04 | Move logging to `server/utils/`          | SOA-03              | done   |
| SOA-05 | Ignore files, `config.ts`, `client.ts`   | SOA-04              | done   |
| SOA-06 | Move market, boundary, listing           | SOA-05              | done   |
| SOA-07 | Our own values in filter, vocab, geo ids | SOA-06, LNK-02      | done   |
| SOA-08 | Split mixed mappers                      | SOA-07              | done   |
| SOA-09 | Boundary test and CI                     | SOA-08              | done   |
| SOA-10 | Swap drill with a stub SOA               | SOA-09              | done   |

## Phase 1b: Geo and links ([geo guide](../geo/guide.md), [link guide](../links/guide.md))

Runs beside Phase 1. Independent of login and workflow.

| Task   | What                                        | Needs                  | Status |
| ------ | ------------------------------------------- | ---------------------- | ------ |
| LNK-01 | Record today's links                        | —                      | done   |
| LNK-02 | One filter format code                      | LNK-01                 | done   |
| LNK-03 | `buildLink`, `parseLink`                    | LNK-02                 | done   |
| LNK-04 | Move all callers                            | LNK-03                 | done   |
| GEO-01 | Address geo from POI, school, workplace     | —                      | done   |
| GEO-02 | Address to zip, city, county, state         | GEO-01                 | done   |
| GEO-03 | Point to places by boundary                 | boundary files shipped | done   |
| GEO-04 | `/api/geo/locate`, current location uses it | GEO-03                 | done   |
| GEO-05 | Search text: typed points and addresses     | GEO-02, GEO-04         | done   |
| LNK-05 | `getReferenceLinks`                         | LNK-04, GEO-01         | done   |
| LNK-06 | Drill with a second content type            | LNK-05                 | done   |
| GEO-06 | Check the geo reference against the code    | GEO-01 to GEO-05       | done   |

## Phase 2: API base ([guide](../api/guide.md))

| Task   | What                                                                  | Needs                 | Status |
| ------ | --------------------------------------------------------------------- | --------------------- | ------ |
| API-01 | Result, error codes, HTTP answers                                     | SOA-05                | done   |
| API-02 | Origin, content type, rate limit                                      | —                     | done   |
| API-03 | Session hardening                                                     | —                     | done   |
| API-04 | Browser helper                                                        | API-01                | done   |
| API-05 | Shared session store                                                  | second machine        | later  |
| API-06 | Proxy count in production (`trust proxy`), then limit `/api/school/*` | user checks the setup | todo   |
| API-07 | Every config name defined, with an empty slot                         | —                     | done   |

## Phase 3: Account ([guide](../account/guide.md))

| Task   | What                                       | Needs                               | Status |
| ------ | ------------------------------------------ | ----------------------------------- | ------ |
| ACC-01 | Verify the user service                    | the user tests by hand (2026-12-24) | later  |
| ACC-02 | Validation rules, header user              | —                                   | done   |
| ACC-03 | `me`, logout, first paint                  | API-01 to API-04                    | done   |
| ACC-04 | Login and signup dialog                    | ACC-02, ACC-03                      | done   |
| ACC-05 | Forgot, reset, change password, activation | ACC-04                              | done   |
| ACC-06 | Email code and link                        | ACC-04                              | done   |
| ACC-07 | SMS code                                   | ACC-06                              | done   |
| ACC-08 | Google                                     | ACC-04, user decides later          | later  |
| ACC-09 | Account page                               | ACC-04                              | done   |
| ACC-10 | Favorites                                  | ACC-09                              | done   |
| ACC-11 | Saved searches                             | ACC-09                              | done   |
| ACC-12 | Security review                            | ACC-05 to ACC-11                    | done   |
| ACC-13 | Apple login                                | user decision                       | later  |

## Phase 4: Workflow ([guide](../workflow/guide.md))

| Task  | What                                 | Needs                 | Status |
| ----- | ------------------------------------ | --------------------- | ------ |
| WF-01 | Moving logic                         | —                     | done   |
| WF-02 | Definition check                     | WF-01                 | done   |
| WF-03 | Store and API                        | API-01 to API-03      | done   |
| WF-04 | `useWorkflow`                        | WF-01, WF-03          | done   |
| WF-05 | Host component                       | WF-04                 | done   |
| WF-06 | Progress component                   | —                     | done   |
| WF-07 | Animation and rule exception         | WF-05                 | done   |
| WF-08 | Keyboard, error text, loading button | —                     | done   |
| WF-09 | Demo with mock data                  | WF-02, WF-05 to WF-08 | done   |
| WF-10 | SOA store                            | an SOA that offers it | later  |

## Phase 5: Tracking, experiments, components

| Task   | What                       | Needs                          | Status |
| ------ | -------------------------- | ------------------------------ | ------ |
| PLT-01 | Fix the tracking skill     | charter §9 approval            | done   |
| PLT-02 | Collector and `/api/track` | API-02, PLT-01                 | done   |
| PLT-03 | GA4 listener               | PLT-02 (GA id comes later)     | done   |
| PLT-04 | Split adapter              | PLT-02 (Split key comes later) | done   |
| CMP-01 | Date picker                | —                              | done   |
| CMP-02 | Video player               | a page that needs it           | later  |

## Phase 6: Apps

| Task   | What                                         | Needs                                            | Status |
| ------ | -------------------------------------------- | ------------------------------------------------ | ------ |
| APP-01 | [Lead](../apps/lead.md)                      | API-02                                           | done   |
| APP-02 | Verify the value service                     | access                                           | done   |
| APP-03 | [Valuation](../apps/valuation.md)            | source project from the user                     | later  |
| APP-04 | Verify the rates service                     | host and auth rule from the user                 | later  |
| APP-05 | [Rate estimate](../apps/rates.md)            | our API is done; the SOA side waits for the host | later  |
| APP-06 | Homeowner adapter (gRPC)                     | our API is done; gRPC waits                      | later  |
| APP-07 | [Claim and owner page](../apps/homeowner.md) | ACC-09, gRPC in APP-06                           | later  |

## Before each sub-project

1. Ask the user its kickoff questions ([open-questions.md](open-questions.md)).
2. Write the answers in [decisions.md](decisions.md).
3. Update that sub-project's docs. Set their Doc status to `approved`.
4. Only then write code.

## Risks

| Risk                                       | Answer                                               |
| ------------------------------------------ | ---------------------------------------------------- |
| The SOA move breaks listing pages          | Fixtures first (SOA-03), one domain per commit       |
| SOA enums reach into the geo canvas parser | Own step (SOA-07) with `eval:geo`                    |
| Test accounts come late                    | Only Phase 3 and leads wait. Phases 1, 2 and 4 go on |
| Engine grows too big                       | It grows only when a real workflow needs it          |
| Sessions are lost on restart               | Accepted: one machine (user, 2026-12-24)             |

## Old tickets

| Old (REQ-20261201) | New                    |
| ------------------ | ---------------------- |
| DS-30              | ACC-01, APP-02, APP-04 |
| DS-31              | ACC-02                 |
| DS-32              | SOA-01, API-02, API-03 |
| DS-33 to DS-41     | ACC-03 to ACC-11       |
| DS-42              | APP-01                 |
| DS-43, DS-44       | APP-06, APP-07         |
| DS-45, DS-46       | PLT-01, PLT-02         |
| DS-47              | ACC-12                 |
