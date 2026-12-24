# User service

Status: **built, not tested against the real service.** Contracts are recorded (stage swagger, REQ-20261201 §14.2 and §18.2), never run. Code: `server/soa/user/`, `server/soa/lead/`. Base: `USER_API_DOMAIN`. Key: `SOA_API_KEY` as `X-MData-Key`. Bodies, query values and ids are masked in logs.

## Calls

| Our call                    | Upstream                                       | We send                                                                                                       | We expect                                                                 |
| --------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `POST /api/login`           | `POST /authentication`                         | `name` (= email), `email`, `password`                                                                         | `authenticated`, `userId`, `firstName`, `activated`; or `googleConnected` |
| `POST /api/signup`          | `POST /users`                                  | `email, password, firstName, lastName, phone?, role: NORMAL`                                                  | anything 2xx; then we call `/authentication`                              |
| `POST /api/password/forgot` | `PUT /email/reset-password`                    | `email`                                                                                                       | 200; 400 to 404 read as ok                                                |
| `POST /api/password/reset`  | `PUT /tokens/{token}/password`                 | `password`                                                                                                    | 200; 400 to 410 = `code_expired`                                          |
| `POST /api/password/change` | none                                           | nothing                                                                                                       | always `unavailable`                                                      |
| `POST /api/code/send`       | `POST /email/otp`                              | `email, returnUri, redirectUri`                                                                               | 200                                                                       |
| `POST /api/code/send`       | `POST /phone/otp`                              | `email, redirectUri`                                                                                          | 200                                                                       |
| `POST /api/code/verify`     | `POST /email/otp/verify`, `/phone/otp/verify`  | `email, code`                                                                                                 | `authenticated`, `baseUserInfo`                                           |
| `POST /api/code/link`       | `POST /email/otp/token/verify`                 | `token`                                                                                                       | the same, with `email`                                                    |
| `GET /api/profile/get`      | `GET /users/{id}/info`                         | -                                                                                                             | `firstName, lastName, email, phone`                                       |
| `POST /api/profile/save`    | `PUT /users/{id}`                              | the current four, with the changes                                                                            | 200                                                                       |
| `GET /api/favorite/list`    | `GET /users/{id}/favorite/properties`          | -                                                                                                             | a list of listings, or of `{ propertyId }`                                |
| `POST /api/favorite/add`    | `POST /users/{id}/favorites`                   | `userId, propertyId, type: ADD_RED_HEART`                                                                     | 200                                                                       |
| `POST /api/favorite/remove` | `PUT /users/{id}/favorites`                    | `userId, propertyId, enabled: false`                                                                          | 200                                                                       |
| `GET /api/search/list`      | `GET /users/{id}/saved-searches`               | -                                                                                                             | a list: `id`, `searchName`, `url`                                         |
| `POST /api/search/save`     | `POST /users/{id}/saved-searches`              | `userId, searchName, savedSearchCriteria, url, checkDuplicate`                                                | an id                                                                     |
| `POST /api/search/remove`   | `DELETE /users/{id}/saved-searches/{searchId}` | -                                                                                                             | 200                                                                       |
| `POST /api/lead/send`       | `POST /hotleads`                               | `firstName, lastName?, email, phone, zipcode, hotLeadType (300, 306), cta, consent, propertyId?, landingUrl?` | 200                                                                       |

429 = `too_many`. Any other unexpected status, no answer or unknown shape = `unavailable`.

## Sign-in rules

- Password, code and link sign in only on `authenticated: true`. No such field: `unavailable`, and a log step `soa.user.signIn.missingField.authenticated`.
- The answer of `POST /users` is not trusted: sign-up then logs in with the typed password.

## Confirm when testing

- Does `POST /authentication` answer `authenticated: true`? The recorded contract names no success field for it (`UserAuthenticationView`); the code calls have it.

1. Login: status of a wrong password (we read 400, 401, 403, 404). Are `userType`, `timezone`, `phone` needed?
2. Too many tries with codes `401002` / `401003`: shows as wrong password or code; the error body is not read.
3. Sign-up: status for an existing email (we read 409). Are `timezone`, `userByEmail`, `needPasswordEmail`, `userType` needed?
4. Forgot password: where does the emailed link point? No return URL is recorded.
5. Reset: field name `password`, and the token's form (we require at least one digit, 8 characters).
6. Email code: is `returnUri` `{APP_HOST}/?token={0}` allowed, and `redirectUri` `{APP_HOST}/`?
7. SMS: needs a verified phone on the account.
8. Profile: does `PUT /users/{id}` replace the record, and take `phone`?
9. Favorites and saved searches: answer shapes.
10. Change password: which call?
11. Lead: field names beyond `firstName, email, phone, hotLeadType, zipcode, cta, consent`; what `consent.profiles` must hold (sent empty); is a time zone needed?
