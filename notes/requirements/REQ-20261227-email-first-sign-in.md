# REQ-20261227-email-first-sign-in: one email-first dialog for sign-in and sign-up

| Field        | Value                                                                                                                                                                   |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Status       | in-progress                                                                                                                                                             |
| Owner (dev)  | application-developer                                                                                                                                                   |
| Requested by | user, 2026-12-27                                                                                                                                                        |
| Branch / PR  | master                                                                                                                                                                  |
| Release      |                                                                                                                                                                         |
| Related docs | `docs/api/user.md`, `docs/integration/account/design.md`, `docs/integration/api/endpoints.md`, `docs/integration/api/security.md`, `docs/integration/plan/decisions.md` |

## Why

Sign-in and sign-up are separate paths today. The user wants one path: ask for the email, look at the account, then show the right next step.

## Scope

- In: email check, password / email code / phone code, email-only sign-up, activation and reset by link, optional name and verified phone.
- Out: Google and Apple login; changing the email address; the link hosts inside the emails (set in the user service).

## Flow

1. **Email** + "Next" -> `POST /api/user/email/check`.
2. **Account exists** -> step `auth`: a radio group with the methods the account has, and one field.
   - Default: password if `hasPassword`, else email code if `emailVerified`, else phone code if `phoneVerified`.
   - A code is sent when its method is first shown, once per email. "Send again" sends another.
   - Phone shows the last 4 digits only.
   - No method at all: step `activate`.
3. **No account** -> `POST /api/user/signup` at once, no question -> "Check your email" (changed 2026-12-28).
4. **Activation link** (`?active=TOKEN`) -> step `setPassword` -> `POST /api/user/activate` -> signed in -> step `profile`: first name (filled with the name the service made from the email), last name (empty) and phone, all optional; the user can just close it. Submit saves the names, then texts a code to the phone -> step `phoneCode`. A phone is saved only after its SMS code.
5. **Forgot password** -> reset mail. **Reset link** (`?reset=TOKEN`) -> new password.

## Requirements

Our routes (all under `/api/user/`; the old `/api/login`, `/api/signup`, `/api/logout`, `/api/code/*`, `/api/password/*`, `/api/account/activate`, `/api/activation/send` are renamed, no aliases):

| Route                                  | Body              | Answer                                                              | User service                              |
| -------------------------------------- | ----------------- | ------------------------------------------------------------------- | ----------------------------------------- |
| `email/check`                          | `email`           | `{ exists, hasPassword, emailVerified, phoneVerified, phoneLast4 }` | `GET /users/email/{email}/info`           |
| `login`                                | `email, password` | `{ user }`                                                          | `POST /authentication`                    |
| `logout`                               | -                 | `ok`                                                                | -                                         |
| `otp/email`, `otp/phone`               | `email`           | `ok`                                                                | `POST /email/otp`, `/phone/otp`           |
| `otp/email/verify`, `otp/phone/verify` | `email, code`     | `{ user }`                                                          | the same + `/verify`                      |
| `otp/email/link`                       | `token`           | `{ user }`                                                          | `POST /email/otp/token/verify`            |
| `signup`                               | `email`           | `ok`                                                                | `POST /users`                             |
| `activate`                             | `token, password` | `{ user }`                                                          | `PUT /tokens/{token}/activation`          |
| `activation/send`                      | -                 | `ok`                                                                | `PUT /email/activation`                   |
| `password/forgot`, `reset`, `change`   | as today          | as today                                                            | as today                                  |
| `phone`, `phone/verify` (signed in)    | `phone`; `code`   | `ok`; `{ profile }`                                                 | `POST /users/{id}/phone`, `/phone/verify` |

- [ ] R1 The routes above. `/api/me` and `/api/profile/*` stay.
- [ ] R2 `profile/save` no longer takes `phone`: a phone changes only by code.
- [ ] R3 The dialog follows the flow above, one form, one style.
- [ ] R4 The account page changes the phone by code.
- [ ] R5 The browser never gets the user id, the full phone or the name of an account from `email/check`.
- [ ] R6 `Passcode.vue`: a library component for a 6-digit code, with "Send again" locked for 60 s after a send. Every code field uses it.
- [ ] R7 The lock is the send time in `localStorage`, keyed by the phone number (by the email address for sign-in codes, where the browser never has the full phone). It holds across tabs and reloads of one browser. Another device is held back by the service's own 60 s wait: its 429 starts the lock too.
- [ ] R8 Header: a signed-in user is a round button with the first letter of the first name; its dropdown has "Profile" (`/account`) and "Log out".
- [ ] R9 Token sign-in: `/?token=TOKEN` signs in on page load, in any browser, and the url ends without the token (other query values stay). A user already signed in clicks once. Codes still need the session that asked. Trade-off: the page's script uses the token, so a mail scanner that runs scripts could use it up; and whoever has the link can sign in.

## Facts from the user service (source read 2026-12-27)

- Unknown email: 404 (seen on stage).
- `hasPassword` = `passwordStatus === 'USER_SET'`; `emailVerified` = `activated`; `phoneVerified` = `phoneVerifiedAt` is set.
- Role `LEAD` (made by a lead form) cannot sign in; sign-up upgrades it. So `email/check` answers `exists: false` for it.
- Sign-up body: `email, userByEmail: true, needPasswordEmail: true, lastName: '', role: NORMAL`. The service fills the first name, sets a random password, and **sends the mail itself**: we must not send a second one.
- The answer of `POST /users` has `id` and `userType` only. An existing email answers **400**, not 409.
- `PUT /tokens/{token}/activation` takes `password`, activates and sets it in one call; answer `userId, isActivated`. The token then is gone. Only an activation token works there, only a reset token works on `/password`.
- A reset with the current password answers 400, the same as an old link.
- Phone update: 422 wrong or old code, 429 with a 60 s wait, US 10 digits only.
- `PUT /users/{id}` replaces name and phone: keep sending the current phone.

## Acceptance criteria

- [ ] AC1 Tests cover every row of the routes table, each default method, `LEAD`, and "no method".
- [ ] AC2 Sign-up asks the service once (no second mail).
- [ ] AC3 Activation signs in by a real `/authentication` with the new password; if that fails, nobody is signed in.
- [ ] AC4 No email, phone, code, password, token or id in logs.
- [ ] AC5 `rg` finds no old route path in code or docs.
- [ ] AC6 `npm test`, `npm run lint`, `npm run build:vite` pass.

For human verification:

- [ ] The five flows on stage, with a real inbox and phone.

## Design and decisions

- Extends `SignIn.vue`; reuses `Radio.vue`, `FormField.vue`, `useFormErrors`. New: `Passcode.vue` (R6), asked for by the user.
- Name and phone come after activation, not right after sign-up: until then nobody proved the email, and a verified phone could be used to sign in to someone else's account.
- `email/check` tells strangers whether an email has an account. Accepted by the user's flow; limited by the rate limit. "Forgot" and code send keep their quiet answers.

## Changelog

- 2026-12-27: created
- 2026-12-28: sign-up without a confirm step, `Passcode.vue` with a send lock, header user menu (R6 to R8)
- 2026-12-28: a sign-in link works in any browser, on page load (R9)
