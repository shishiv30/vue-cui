# Browser API: endpoints

| Doc      | Build | Owner                 | Depends on                  | Updated    |
| -------- | ----- | --------------------- | --------------------------- | ---------- |
| approved | doing | application-developer | [principles](principles.md) | 2026-12-24 |

Status here is per endpoint: `todo`, `doing`, `done`, `accepted`, `later`. "Upstream today" is for orientation; only `server/soa/` may use it. Verify each upstream call before building (ACC-01).

## Account

| Endpoint                    | Send                                           | Get back         | Upstream today                           | Status |
| --------------------------- | ---------------------------------------------- | ---------------- | ---------------------------------------- | ------ |
| `POST /api/login`           | `email, password`                              | `user`           | `/authentication`                        | todo   |
| `POST /api/signup`          | `email, password, firstName, lastName, phone?` | `user`           | `/users`                                 | todo   |
| `POST /api/logout`          | —                                              | `ok`             | none, session only                       | done   |
| `GET /api/me`               | —                                              | `user` or `null` | none, session only                       | done   |
| `POST /api/login/google`    | `credential`                                   | `user`           | `/social/secure/login/v2`                | todo   |
| `POST /api/login/apple`     | —                                              | `user`           | not checked                              | later  |
| `POST /api/code/send`       | `channel` (`email` or `phone`), `email`        | `ok`             | `/email/otp`, `/phone/otp`               | todo   |
| `POST /api/code/verify`     | `channel, email, code`                         | `user`           | `/email/otp/verify`, `/phone/otp/verify` | todo   |
| `POST /api/code/link`       | `token`                                        | `user`           | `/email/otp/token/verify`                | todo   |
| `POST /api/password/forgot` | `email`                                        | `ok`             | `/email/reset-password`                  | todo   |
| `POST /api/password/reset`  | `token, password`                              | `ok`             | `/tokens/{token}/password`               | todo   |
| `POST /api/password/change` | `oldPassword, password`                        | `ok`             | **unknown**, verify                      | todo   |
| `GET /api/profile/get`      | —                                              | `profile`        | `/users/{id}/info`                       | todo   |
| `POST /api/profile/save`    | changed fields                                 | `profile`        | `/users/{id}`                            | todo   |

`user` is `{ firstName }` and nothing private. `profile` is only for the account page.

## Saved things

| Endpoint                                       | Send         | Get back   | Upstream today                    | Status |
| ---------------------------------------------- | ------------ | ---------- | --------------------------------- | ------ |
| `GET /api/favorite/list`                       | —            | `items`    | `/users/{id}/favorite/properties` | todo   |
| `POST /api/favorite/add`                       | `propertyId` | `ok`       | `/users/{id}/favorites`           | todo   |
| `POST /api/favorite/remove`                    | `propertyId` | `ok`       | `/users/{id}/favorites`           | todo   |
| `GET /api/search/list`                         | —            | `items`    | `/users/{id}/saved-searches`      | todo   |
| `POST /api/search/save`                        | `name, url`  | `searchId` | `/users/{id}/saved-searches`      | todo   |
| `POST /api/search/remove`                      | `searchId`   | `ok`       | `/users/{id}/saved-searches/{id}` | todo   |
| `GET /api/notice/get`, `POST /api/notice/save` | choices      | choices    | **unknown**, verify               | later  |

## Business

| Endpoint                                                                                     | Send                                                           | Get back                 | Upstream today           | Status |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------ | ------------------------ | ------ |
| `POST /api/lead/send`                                                                        | `type, firstName, email, phone, zipcode, consent, propertyId?` | `ok`                     | `/hotleads`              | todo   |
| `GET /api/value/get`                                                                         | `propertyId`                                                   | `value, low, high, date` | home value service       | done   |
| `GET /api/rates/get`                                                                         | `state, years`                                                 | `rate, date`             | rates service            | todo   |
| `GET /api/home/list`, `POST /api/home/claim`, `POST /api/home/remove`, `POST /api/home/save` | `propertyId`, loan fields                                      | homes                    | homeowner service (gRPC) | todo   |

`GET /api/home` already returns the Home page state. The paths above do not clash, but confirm the name at kickoff.

## Workflow

| Endpoint                   | Send        | Get back          | Stored in                            | Status |
| -------------------------- | ----------- | ----------------- | ------------------------------------ | ------ |
| `GET /api/workflow/get`    | `id`        | `state` or `null` | Session store by default, or the SOA | done   |
| `POST /api/workflow/save`  | `id, state` | `revision`        | same                                 | done   |
| `POST /api/workflow/clear` | `id`        | `ok`              | same                                 | done   |

Details: [workflow/storage.md](../workflow/storage.md).

## Tracking

| Endpoint          | Send              | Get back | Status |
| ----------------- | ----------------- | -------- | ------ |
| `POST /api/track` | a batch of events | `ok`     | done   |

## Existing routes

`/api/geo*`, `/api/property/*`, `/api/school/*`, `/api/poi/*`, `/api/home`, `/api/geo-section/*` and `/api/soa/*` stay as they are, public. `/api/geo/locate` replaced `/api/geo/nearest`; `/api/geo/address` is new. A same-domain check may come later (SOA-02).
