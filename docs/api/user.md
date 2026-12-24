# User service

Status: **matches the API definition, not run.** Code: `server/soa/user/`, `server/soa/lead/`. Base: `USER_API_DOMAIN`. Key: `SOA_API_KEY` as `X-MData-Key`. Bodies, query values and ids are masked in logs.

## Calls

| Our call                              | Upstream                                       | We send                                                      | We read                                                                              |
| ------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| `POST /api/login`                     | `POST /authentication`                         | `email, password`                                            | `authenticated`, `baseUserInfo` (`id, firstName, email, activated, googleConnected`) |
| `POST /api/signup`                    | `POST /users`                                  | `email, password, firstName, lastName, phone?, role: NORMAL` | `UserView`: `id, activated`; then `/authentication` or the activation mail           |
| `POST /api/password/forgot`, `change` | `PUT /email/reset-password`                    | `email`                                                      | `result`                                                                             |
| `POST /api/password/reset`            | `PUT /tokens/{token}/password`                 | `password`                                                   | `result`                                                                             |
| `POST /api/account/activate`          | `PUT /tokens/{token}/activation`               | `{}`                                                         | `isActivated`                                                                        |
| `POST /api/activation/send`, sign-up  | `PUT /email/activation`                        | `id`                                                         | `result`                                                                             |
| `POST /api/code/send`                 | `POST /email/otp`                              | `email, returnUri, redirectUri`                              | `sent`                                                                               |
| `POST /api/code/send` (phone)         | `POST /phone/otp`                              | `email, redirectUri`                                         | `sent`; 422 (no verified phone) stays quiet                                          |
| `POST /api/code/verify`               | `POST /email/otp/verify`, `/phone/otp/verify`  | `email, code`                                                | `authenticated`, `baseUserInfo`                                                      |
| `POST /api/code/link`                 | `POST /email/otp/token/verify`                 | `token`                                                      | the same                                                                             |
| `GET /api/profile/get`                | `GET /users/{id}/info`                         | -                                                            | `firstName, lastName, email, phone`                                                  |
| `POST /api/profile/save`              | `PUT /users/{id}`                              | the current four, with the changes                           | `result`                                                                             |
| `GET /api/favorite/list`              | `GET /users/{id}/favorite/properties`          | `pageLimit=500`                                              | `favorites[].propertyId`; listings from the property service (first 24)              |
| `POST /api/favorite/add`              | `POST /users/{id}/favorites`                   | `propertyId, type: ADD_RED_HEART`                            | `result`                                                                             |
| `POST /api/favorite/remove`           | `PUT /users/{id}/favorites`                    | `propertyId, enabled: false`                                 | `result`                                                                             |
| `GET /api/search/list`                | `GET /users/{id}/saved-searches`               | `page=1, size=50, sort=UPDATE_TIME`                          | `savedSearches`: `searchID, searchName, url`                                         |
| `POST /api/search/save`               | `POST /users/{id}/saved-searches`              | `searchName, savedSearchCriteria, url, checkDuplicate`       | `savedSearchId`                                                                      |
| `POST /api/search/remove`             | `DELETE /users/{id}/saved-searches/{searchId}` | -                                                            | `result`                                                                             |
| `POST /api/lead/send`                 | `POST /hotleads`                               | see Lead                                                     | 2xx                                                                                  |

`result: false`, `sent: false` = failure (`unavailable`; `code_expired` for a reset). Except forgot, code send and activation mail: they answer ok, like an unknown email, with a log step `soa.user.send.refused`. 429 = `too_many`. Any other unexpected status, no answer or unknown shape = `unavailable`.

**Criteria** (`SavedSearchCriteria`): `input, searchType`, price, bed, bath, sqft, lot, year, HOA ranges, `propertyTypes`, `searchPropertyStatus`, `isRental`, `hasPhoto, isNewConstruction, isOpenHousesOnly`, map box, `isHomeRoam`, `pageIndex, maxCountPerPage`. Sort and point-of-interest stay in our `url` only.

**Lead**: `firstName, lastName?, email, phone, zipcode, hotLeadType (300, 306), cta, consent`, and when known `propertyId, state, cityName, address, landingPage, pageUrl, propertyUrl`.

## Sign-in rules

- Password, code and link sign in only on `authenticated: true`. No such field: `unavailable`, and a log step `soa.user.signIn.missingField.authenticated`.
- The answer of `POST /users` never signs in. Its `id` is used only for the activation mail.
- `baseUserInfo.id` of a not activated account is used only after `authenticated: true`.

## Where the definition differs from what we assumed

- `UserForm` has no `name`; no user id in favorite or saved-search bodies.
- `googleConnected` is inside `baseUserInfo`.
- The favorite list has ids only, no listings.
- Saved searches require `page, size, sort`; their 200 answer is typed `string` in the definition, the description says list plus count.
- The lead field is `landingPage`; there is no text time zone (`hotLeadTimezone` is a number, not sent).
- `UserForm` has `password` and `newPassword`; we send `password` for a reset.
- No call changes a password with the old one.
- Error bodies are fixed status words; only the status is read.

## Email links the service must send

`{site}/any-path?reset=TOKEN` and `{site}/any-path?active=TOKEN&returnUrl=/path`. Sign-in: our `returnUri` `{APP_HOST}/?token={0}`.

## Settled by a working client of the same service

- Saved searches: `page` starts at 1; the list is `savedSearches`, a row's id is `searchID`.
- Favorites: no `favoritePropertyType` for a home with a listing, and we cannot tell which has none, so it is left out. The property record id is the right `propertyId`.

## Only a live test can tell

1. Status of a wrong password, and of a login to a not activated account (we expect 200, `authenticated: true`, `activated: false`).
2. Does sign-up send the activation mail itself (then the user gets two)? Status for an existing email (we read 409).
3. The link shapes above, and whether `returnUri` / `redirectUri` are on an allow-list.
4. Token form (we require 8 characters and a digit). Does activation accept an empty body?
5. Favorites: does `pageLimit=500` work?
6. Does `PUT /users/{id}` replace the record?
7. Lead: what `consent.profiles` must hold (sent empty).
