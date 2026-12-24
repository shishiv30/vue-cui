# Browser API: endpoints

| Doc      | Build | Owner                 | Depends on                  | Updated    |
| -------- | ----- | --------------------- | --------------------------- | ---------- |
| approved | doing | application-developer | [principles](principles.md) | 2026-12-24 |

Status here is per endpoint: `todo`, `doing`, `done`, `accepted`, `later`. "Upstream today" is for orientation; only `server/soa/` may use it. Verify each upstream call before building (ACC-01).

## Account

| Endpoint                     | Send                                           | Get back         | Upstream today                             | Status |
| ---------------------------- | ---------------------------------------------- | ---------------- | ------------------------------------------ | ------ |
| `POST /api/login`            | `email, password`                              | `user`           | `/authentication`                          | doing  |
| `POST /api/signup`           | `email, password, firstName, lastName, phone?` | `user`           | `/users`                                   | doing  |
| `POST /api/logout`           | —                                              | `ok`             | none, session only                         | done   |
| `GET /api/me`                | —                                              | `user` or `null` | none, session only                         | done   |
| `POST /api/login/google`     | `credential`                                   | `user`           | `/social/secure/login/v2`                  | todo   |
| `POST /api/login/apple`      | —                                              | `user`           | not checked                                | later  |
| `POST /api/code/send`        | `channel` (`email` or `phone`), `email`        | `ok`             | `/email/otp`, `/phone/otp`                 | doing  |
| `POST /api/code/verify`      | `channel, email, code`                         | `user`           | `/email/otp/verify`, `/phone/otp/verify`   | doing  |
| `POST /api/code/link`        | `token`                                        | `user`           | `/email/otp/token/verify`                  | doing  |
| `POST /api/password/forgot`  | `email`                                        | `ok`             | `/email/reset-password`                    | doing  |
| `POST /api/password/reset`   | `token, password`                              | `ok`             | `/tokens/{token}/password`                 | doing  |
| `POST /api/password/change`  | —                                              | `ok`             | `/email/reset-password`, the session email | doing  |
| `POST /api/account/activate` | `token`                                        | `ok`             | `/tokens/{token}/activation`               | doing  |
| `POST /api/activation/send`  | —                                              | `ok`             | `/email/activation`, the session account   | doing  |
| `GET /api/profile/get`       | —                                              | `profile`        | `/users/{id}/info`                         | doing  |
| `POST /api/profile/save`     | changed fields                                 | `profile`        | `/users/{id}`                              | doing  |

`login` and `signup` answer `not_activated` for an account that waits for activation.

`user` is `{ firstName }` and nothing private. `profile` is only for the account page.

`doing` here and below: built, not tested against the real service ([user.md](../../api/user.md)). `signup` takes `phone` as 10 digits; `save` calls answer `{ profile }`, `{ searchId }` or `{ ok }`; lists answer `{ items }`.

## Saved things

| Endpoint                                       | Send         | Get back   | Upstream today                    | Status |
| ---------------------------------------------- | ------------ | ---------- | --------------------------------- | ------ |
| `GET /api/favorite/list`                       | —            | `items`    | `/users/{id}/favorite/properties` | doing  |
| `POST /api/favorite/add`                       | `propertyId` | `ok`       | `/users/{id}/favorites`           | doing  |
| `POST /api/favorite/remove`                    | `propertyId` | `ok`       | `/users/{id}/favorites`           | doing  |
| `GET /api/search/list`                         | —            | `items`    | `/users/{id}/saved-searches`      | doing  |
| `POST /api/search/save`                        | `name, url`  | `searchId` | `/users/{id}/saved-searches`      | doing  |
| `POST /api/search/remove`                      | `searchId`   | `ok`       | `/users/{id}/saved-searches/{id}` | doing  |
| `GET /api/notice/get`, `POST /api/notice/save` | choices      | choices    | **unknown**, verify               | later  |

## Business

| Endpoint                                                                                     | Send                                                   | Get back                 | Upstream today                                         | Status |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ------------------------ | ------------------------------------------------------ | ------ |
| `POST /api/lead/send`                                                                        | `type, name, email, phone, propertyId?, geoPath?, key` | `ok`                     | `/hotleads`                                            | doing  |
| `GET /api/value/get`                                                                         | `propertyId`                                           | `value, low, high, date` | home value service                                     | done   |
| `GET /api/rates/get`                                                                         | `state, years`                                         | `rate, date`             | rates service; our API done, SOA side empty            | doing  |
| `GET /api/home/list`, `POST /api/home/claim`, `POST /api/home/remove`, `POST /api/home/save` | `propertyId`, loan fields                              | homes                    | homeowner service (gRPC); our API done, SOA side empty | doing  |

`GET /api/home` already returns the Home page state. `/api/home/list`, `claim`, `remove` and `save` do not clash with it.

The four home calls need a session (`login_required`) and answer `{ homes }`. `claim` and `remove` take `propertyId`; `save` takes `propertyId, loans`. Types: `helpers/types/home.ts`, `helpers/types/rates.ts`.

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
