# User service

Status: **matches the API definition and service source (read 2026-12-27), not run.** Seen on stage: 404 for an unknown email. Code: `server/soa/user/`, `server/soa/lead/`. Base: `USER_API_DOMAIN`. Key: `SOA_API_KEY` as `X-MData-Key`. Bodies, query values and ids are masked in logs, and so is an email in a path.

## Calls

| Our call                                   | Upstream                                                                     | We send                                                                         | We read                                                                              |
| ------------------------------------------ | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `POST /api/user/email/check`               | `GET /users/email/{email}/info`                                              | -                                                                               | `id, role, activated, passwordStatus, phone, phoneVerifiedAt`                        |
| `POST /api/user/login`                     | `POST /authentication`                                                       | `email, password`                                                               | `authenticated`, `baseUserInfo` (`id, firstName, email, activated, googleConnected`) |
| `POST /api/user/signup`                    | `POST /users`                                                                | `email, userByEmail: true, needPasswordEmail: true, lastName: '', role: NORMAL` | `id` (the answer has `id, userType` only)                                            |
| `POST /api/user/activate`                  | `PUT /tokens/{token}/activation`, then `/users/{id}/info`, `/authentication` | `password`                                                                      | `isActivated, userId`; `email`                                                       |
| `POST /api/user/activation/send`           | `PUT /email/activation`                                                      | `id`                                                                            | `result`                                                                             |
| `POST /api/user/password/forgot`, `change` | `PUT /email/reset-password`                                                  | `email`                                                                         | `result`                                                                             |
| `POST /api/user/password/reset`            | `PUT /tokens/{token}/password`                                               | `password`                                                                      | `result`                                                                             |
| `POST /api/user/otp/email`                 | `POST /email/otp`                                                            | `email, returnUri, redirectUri`                                                 | `sent`                                                                               |
| `POST /api/user/otp/phone`                 | `POST /phone/otp`                                                            | `email, redirectUri`                                                            | `sent`; 422 (no verified phone) stays quiet                                          |
| `POST /api/user/otp/{email,phone}/verify`  | `POST /email/otp/verify`, `/phone/otp/verify`                                | `email, code`                                                                   | `authenticated`, `baseUserInfo`                                                      |
| `POST /api/user/otp/email/link`            | `POST /email/otp/token/verify`                                               | `token`                                                                         | the same                                                                             |
| `POST /api/user/phone`                     | `POST /users/{id}/phone`                                                     | `phone`                                                                         | `sent`                                                                               |
| `POST /api/user/phone/verify`              | `POST /users/{id}/phone/verify`                                              | `code`                                                                          | `result`; then the profile again                                                     |
| `GET /api/profile/get`                     | `GET /users/{id}/info`                                                       | -                                                                               | `firstName, lastName, email, phone`                                                  |
| `POST /api/profile/save`                   | `PUT /users/{id}`                                                            | the current four, with the changes                                              | `result`                                                                             |
| `GET /api/favorite/list`                   | `GET /users/{id}/favorite/properties`                                        | `pageLimit=500`                                                                 | `favorites[].propertyId`; listings from the property service (first 24)              |
| `POST /api/favorite/add`                   | `POST /users/{id}/favorites`                                                 | `propertyId, type: ADD_RED_HEART`                                               | `result`                                                                             |
| `POST /api/favorite/remove`                | `PUT /users/{id}/favorites`                                                  | `propertyId, enabled: false`                                                    | `result`                                                                             |
| `GET /api/search/list`                     | `GET /users/{id}/saved-searches`                                             | `page=1, size=50, sort=UPDATE_TIME`                                             | `savedSearches`: `searchID, searchName, url`                                         |
| `POST /api/search/save`                    | `POST /users/{id}/saved-searches`                                            | `searchName, savedSearchCriteria, url, checkDuplicate`                          | `savedSearchId`                                                                      |
| `POST /api/search/remove`                  | `DELETE /users/{id}/saved-searches/{searchId}`                               | -                                                                               | `result`                                                                             |
| `POST /api/lead/send`                      | `POST /hotleads`                                                             | see Lead                                                                        | 2xx                                                                                  |

`result: false`, `sent: false` = failure (`unavailable`; `code_expired` for a reset). Except forgot, code send and activation mail: they answer ok, like an unknown email, with a log step `soa.user.send.refused`. 429 = `too_many`. Any other unexpected status, no answer or unknown shape = `unavailable`.

**Criteria** (`SavedSearchCriteria`): `input, searchType`, price, bed, bath, sqft, lot, year, HOA ranges, `propertyTypes`, `searchPropertyStatus`, `isRental`, `hasPhoto, isNewConstruction, isOpenHousesOnly`, map box, `isHomeRoam`, `pageIndex, maxCountPerPage`. Sort and point-of-interest stay in our `url` only.

**Lead**: `firstName, lastName?, email, phone, zipcode, hotLeadType (300, 306), cta, consent`, and when known `propertyId, state, cityName, address, landingPage, pageUrl, propertyUrl`.

## Sign-in rules

- Password, code and link sign in only on `authenticated: true`. No such field: `unavailable`, and a log step `soa.user.signIn.missingField.authenticated`.
- A code signs in only in the session that asked for it. A link token signs in from any browser: no session or email check of ours, only the service's answer.
- The answer of `POST /users` never signs in. Its `id` is used only for the activation mail.
- `baseUserInfo.id` of a not activated account is used only after `authenticated: true`.
- Activation signs in only by a real `/authentication` with the new password.

## Facts from the service source

- Unknown email on `/users/email/{email}/info`: 404. Any other failure is `unavailable`, never "no account".
- `hasPassword` = `passwordStatus: USER_SET`; `emailVerified` = `activated`; `phoneVerified` = `phoneVerifiedAt` is set.
- Role `LEAD` (made by a lead form) cannot sign in; sign-up upgrades it. We answer `exists: false`.
- Sign-up sends the activation mail itself and sets a random password. An existing email answers 400.
- `PUT /tokens/{token}/activation` activates and sets the password in one call; the token is then gone. Only an activation token works there, only a reset token on `/password`.
- A reset with the current password answers 400, the same as an old link.
- Phone update: US 10 digits (400), 422 wrong or old code, 429 with a 60 s wait.
- `PUT /users/{id}` replaces name and phone: we send the current phone along.

## Where the definition differs from what we assumed

- `UserForm` has no `name`; no user id in favorite or saved-search bodies.
- `googleConnected` is inside `baseUserInfo`.
- The favorite list has ids only, no listings.
- Saved searches require `page, size, sort`; their 200 answer is typed `string` in the definition, the description says list plus count.
- The lead field is `landingPage`; there is no text time zone (`hotLeadTimezone` is a number, not sent).
- `UserForm` has `password` and `newPassword`; we send `password`.
- No call changes a password with the old one.
- Error bodies are fixed status words; only the status is read.

## Email links the service must send

| Link       | Set in the user service              | Value                     |
| ---------- | ------------------------------------ | ------------------------- |
| Activation | `email.sendwithus.activation.url`    | `{site}/?active=` + token |
| Reset      | `email.sendwithus.resetpassword.url` | `{site}/?reset=` + token  |

The service's current paths also work: `{site}/activate_account/?token=` (activation) and `{site}/set_password/?token=` (reset). Only the host must be our site when our app replaces the current one.

Sign-in link: our `returnUri` `{APP_HOST}/?token={0}`. Opening it signs in on page load (one click when a user is already signed in), then the url has no token.

## Settled by a working client of the same service

- Saved searches: `page` starts at 1; the list is `savedSearches`, a row's id is `searchID`.
- Favorites: no `favoritePropertyType` for a home with a listing, and we cannot tell which has none, so it is left out. The property record id is the right `propertyId`.

## Only a live test can tell

1. Status of a wrong password, and of a login to a not activated account (we expect 200, `authenticated: true`, `activated: false`).
2. Are the link hosts set as above, and are `returnUri` / `redirectUri` on an allow-list?
3. Token form (we require 8 characters and a digit).
4. Favorites: does `pageLimit=500` work?
5. Lead: what `consent.profiles` must hold (sent empty).
